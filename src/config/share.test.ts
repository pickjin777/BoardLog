import { describe, expect, it } from 'vitest';
import { APP_ID } from './appIdentity';
import { appInstallUrl, DEFAULT_APP_INSTALL_URL, SHARE_ORIGIN } from './share';

describe('share config', () => {
  it('points native links at the public share origin', () => {
    expect(SHARE_ORIGIN).toBe('https://boardlog-app.vercel.app');
  });

  it('defaults the install button to the Play listing', () => {
    expect(DEFAULT_APP_INSTALL_URL).toBe(`https://play.google.com/store/apps/details?id=${APP_ID}`);
    expect(appInstallUrl(undefined)).toBe(DEFAULT_APP_INSTALL_URL);
    expect(appInstallUrl('')).toBe(DEFAULT_APP_INSTALL_URL);
    expect(appInstallUrl('http://evil.example/apk')).toBe(DEFAULT_APP_INSTALL_URL);
  });

  it('accepts an https override for a beta APK page', () => {
    expect(appInstallUrl(' https://example.com/boardlog.apk ')).toBe('https://example.com/boardlog.apk');
  });
});
