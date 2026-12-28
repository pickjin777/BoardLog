import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  bearerToken,
  clientIpFromHeaders,
  isScanUserId,
  normalizeClientIp,
  quotaDecision,
  SCAN_DAILY_LIMIT,
  scanQuotaSubject,
  scanSubjectHash
} from './scanQuota';

const USER = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

describe('scan quota subject', () => {
  it('accepts only a uuid', () => {
    expect(isScanUserId(null)).toBe(false);
    expect(isScanUserId(undefined)).toBe(false);
    expect(isScanUserId('not-a-user')).toBe(false);
    expect(isScanUserId(` ${USER.toUpperCase()} `)).toBe(true);
  });

  it('prefers a verified user id over the network address', () => {
    expect(scanQuotaSubject({ userId: USER.toUpperCase(), ip: '203.0.113.5' })).toBe(`user:${USER}`);
    expect(scanQuotaSubject({ userId: 'guest-local', ip: '203.0.113.5' })).toBe('ip:203.0.113.5');
    expect(scanQuotaSubject({ userId: null, ip: null })).toBeNull();
    expect(scanQuotaSubject({})).toBeNull();
  });

  it('canonicalizes the client address and ignores a spoofed second header', () => {
    expect(normalizeClientIp(null)).toBeNull();
    expect(normalizeClientIp(undefined)).toBeNull();
    expect(normalizeClientIp('')).toBeNull();
    expect(normalizeClientIp('   ')).toBeNull();
    expect(normalizeClientIp(',203.0.113.5')).toBeNull();
    expect(normalizeClientIp('203.0.113.5, 10.0.0.1')).toBe('203.0.113.5');
    expect(normalizeClientIp('203.0.113.05')).toBeNull();
    expect(normalizeClientIp('203.0.113.256')).toBeNull();
    expect(normalizeClientIp('203.0.113')).toBeNull();
    expect(normalizeClientIp('203.0.113.a')).toBeNull();
    expect(normalizeClientIp('not-an-ip')).toBeNull();
    expect(normalizeClientIp('::ffff:198.51.100.7')).toBe('198.51.100.7');
    expect(normalizeClientIp('::ffff:198.51.100.999')).toBeNull();
    expect(normalizeClientIp('[2001:db8::1]')).toBe('2001:db8::1');
    expect(normalizeClientIp('2001:db8::1')).toBe('2001:db8::1');
    expect(normalizeClientIp('::1')).toBe('::1');
    expect(normalizeClientIp('::')).toBe('::');
    expect(normalizeClientIp('1:2:3:4:5:6:7:8')).toBe('1:2:3:4:5:6:7:8');
    expect(normalizeClientIp('1:2:3:4:5:6:7')).toBeNull();
    expect(normalizeClientIp('1::2::3')).toBeNull();
    expect(normalizeClientIp(':::1')).toBeNull();
    expect(normalizeClientIp('zzzz::1')).toBeNull();
    expect(normalizeClientIp('1:2:3:4:5:6:7:8::')).toBeNull();

    expect(
      clientIpFromHeaders({
        'x-vercel-forwarded-for': '203.0.113.9',
        'x-forwarded-for': '198.51.100.1'
      })
    ).toBe('203.0.113.9');
    expect(clientIpFromHeaders({ 'x-vercel-forwarded-for': 'nope', 'x-real-ip': '198.51.100.20' })).toBe(
      '198.51.100.20'
    );
    expect(clientIpFromHeaders({ 'X-Forwarded-For': ['203.0.113.8', '10.0.0.1'] })).toBe('203.0.113.8');
    expect(clientIpFromHeaders({ 'x-vercel-forwarded-for': ['nope'], 'x-real-ip': '203.0.113.4' })).toBe('203.0.113.4');
    expect(clientIpFromHeaders({ 'x-forwarded-for': 5 as unknown as string })).toBeNull();
    expect(clientIpFromHeaders({ 'x-forwarded-for': [1 as unknown as string] })).toBeNull();
    expect(clientIpFromHeaders(undefined)).toBeNull();
    expect(clientIpFromHeaders({})).toBeNull();
  });

  it('reads a bearer token and ignores anything else', () => {
    expect(bearerToken(undefined)).toBeNull();
    expect(bearerToken({})).toBeNull();
    expect(bearerToken({ authorization: 'Bearer abcdef' })).toBe('abcdef');
    expect(bearerToken({ Authorization: 'bearer abcdef' })).toBe('abcdef');
    expect(bearerToken({ authorization: 'Bearer   abcdef' })).toBe('abcdef');
    expect(bearerToken({ authorization: 'Token abcdef' })).toBeNull();
    expect(bearerToken({ authorization: 'Bearer' })).toBeNull();
    expect(bearerToken({ authorization: `Bearer ${'a'.repeat(8000)}` })).toBe('a'.repeat(8000));
    expect(bearerToken({ authorization: `Bearer ${'a'.repeat(8001)}` })).toBeNull();
    expect(bearerToken({ authorization: ['Bearer from-array'] })).toBe('from-array');
  });

  it('allows the first ten counts and stops after that', () => {
    expect(quotaDecision(1)).toBe('allow');
    expect(quotaDecision(SCAN_DAILY_LIMIT)).toBe('allow');
    expect(quotaDecision(SCAN_DAILY_LIMIT + 1)).toBe('limit');
    expect(quotaDecision(0)).toBe('unavailable');
    expect(quotaDecision(-1)).toBe('unavailable');
    expect(quotaDecision(1.5)).toBe('unavailable');
    expect(quotaDecision(Number.NaN)).toBe('unavailable');
  });

  it('hashes the subject with the pepper and does not keep the address', async () => {
    const pepper = 'test-pepper';
    const subject = 'ip:203.0.113.5';
    const hash = await scanSubjectHash(subject, pepper);
    const expected = createHmac('sha256', pepper).update(subject).digest('hex');
    expect(hash).toBe(expected);
    expect(hash).toHaveLength(64);
    expect(hash).not.toContain('203.0.113.5');
    expect(await scanSubjectHash(subject, pepper)).toBe(hash);
    expect(await scanSubjectHash('ip:203.0.113.6', pepper)).not.toBe(hash);
    expect(await scanSubjectHash(subject, 'other-pepper')).not.toBe(hash);
    await expect(scanSubjectHash(subject, '')).rejects.toThrow('missing pepper');
  });
});
