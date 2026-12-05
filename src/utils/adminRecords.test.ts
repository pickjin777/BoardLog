import { describe, expect, it } from 'vitest';
import { blankCatalogEntry } from './catalogDraft';
import {
  announcementFromRow,
  catalogRowFromEntry,
  entryFromCatalogRow,
  fromDatetimeLocalValue,
  isNoticeActive,
  isUuid,
  supportDraftIssues,
  supportInsertBody,
  supportRequestFromRow,
  toDatetimeLocalValue,
  usageSummaryFromRow
} from './adminRecords';

const id = '11111111-1111-4111-8111-111111111111';

describe('admin records', () => {
  it('reads a notice and ignores extra fields', () => {
    const row = announcementFromRow({
      id,
      title: '  점검  ',
      body: '잠시',
      starts_at: '2026-12-01T00:00:00.000Z',
      ends_at: null,
      published: true,
      email: 'nope@example.com'
    });
    expect(row).toMatchObject({ id, title: '점검', body: '잠시', endsAt: null, published: true });
    expect(row).not.toHaveProperty('email');
    expect(
      announcementFromRow({
        id,
        title: 'a',
        body: 'b',
        starts_at: '2026-12-01T00:00:00.000Z',
        ends_at: '2026-12-02T00:00:00.000Z',
        published: true
      })?.endsAt
    ).toBe('2026-12-02T00:00:00.000Z');
    expect(
      announcementFromRow({
        id,
        title: 1,
        body: 'b',
        starts_at: '2026-12-01T00:00:00.000Z',
        published: true
      })
    ).toBeNull();
    expect(announcementFromRow(null)).toBeNull();
    expect(announcementFromRow({ ...row, id: 'nope' })).toBeNull();
    expect(
      announcementFromRow({ id, title: '', body: 'a', starts_at: '2026-12-01T00:00:00.000Z', published: true })
    ).toBeNull();
    expect(
      announcementFromRow({
        id,
        title: 'a',
        body: 'b',
        starts_at: 'nope',
        published: true
      })
    ).toBeNull();
    expect(
      announcementFromRow({
        id,
        title: 'a',
        body: 'b',
        starts_at: '2026-12-01T00:00:00.000Z',
        ends_at: 'nope',
        published: true
      })
    ).toBeNull();
    expect(
      announcementFromRow({
        id,
        title: 'a',
        body: 'b',
        starts_at: '2026-12-01T00:00:00.000Z',
        published: 'yes'
      })
    ).toBeNull();
    expect(isUuid(id)).toBe(true);
    expect(isUuid('11111111-1111-4111-8111-11111111111')).toBe(false);
  });

  it('shows a notice only inside its window', () => {
    const base = { published: true, startsAt: '2026-12-01T00:00:00.000Z', endsAt: null as string | null };
    const now = Date.parse('2026-12-05T00:00:00.000Z');
    expect(isNoticeActive({ ...base, published: false }, now)).toBe(false);
    expect(isNoticeActive({ ...base, startsAt: 'nope' }, now)).toBe(false);
    expect(isNoticeActive({ ...base, startsAt: '2026-12-06T00:00:00.000Z' }, now)).toBe(false);
    expect(isNoticeActive(base, now)).toBe(true);
    expect(isNoticeActive({ ...base, endsAt: 'nope' }, now)).toBe(false);
    expect(isNoticeActive({ ...base, endsAt: '2026-12-04T00:00:00.000Z' }, now)).toBe(false);
    expect(isNoticeActive({ ...base, endsAt: '2026-12-06T00:00:00.000Z' }, now)).toBe(true);
  });

  it('converts local datetimes', () => {
    expect(toDatetimeLocalValue('nope')).toBe('');
    const iso = '2026-12-05T03:04:00.000Z';
    const local = toDatetimeLocalValue(iso);
    expect(local).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(fromDatetimeLocalValue(local)).toBe(new Date(local).toISOString());
    expect(fromDatetimeLocalValue('2026-12-05')).toBeNull();
    expect(fromDatetimeLocalValue('2026-99-99T99:99')).toBeNull();
  });

  it('checks a support draft and always marks it received', () => {
    expect(supportDraftIssues({ kind: 'inquiry', email: 'a@b.co', message: '안녕' })).toEqual([]);
    expect(supportDraftIssues({ kind: 'other', email: 'nope', message: '' }).length).toBeGreaterThan(0);
    expect(
      supportDraftIssues({ kind: 'deletion', email: `${'a'.repeat(190)}@b.co`, message: 'a'.repeat(2001) })
    ).toContain('내용은 2000자 이하로 적으세요.');
    const body = supportInsertBody({ kind: 'deletion', email: '  a@b.co ', message: ' 지워 주세요 ' });
    expect(body).toEqual({ kind: 'deletion', status: 'received', contact_email: 'a@b.co', message: '지워 주세요' });
    expect(body).not.toHaveProperty('userId');
    const request = supportRequestFromRow({
      id,
      kind: 'inquiry',
      status: 'in_progress',
      contact_email: 'a@b.co',
      message: '안녕',
      created_at: '2026-12-05T00:00:00.000Z',
      note: 'extra'
    });
    expect(request).toMatchObject({ kind: 'inquiry', status: 'in_progress', contactEmail: 'a@b.co' });
    expect(request).not.toHaveProperty('note');
    expect(
      supportRequestFromRow({
        id,
        kind: 'nope',
        status: 'received',
        contact_email: 'a@b.co',
        message: 'a',
        created_at: '2026-12-05T00:00:00.000Z'
      })
    ).toBeNull();
    expect(supportRequestFromRow(null)).toBeNull();
    expect(supportRequestFromRow([])).toBeNull();
    expect(
      supportRequestFromRow({
        id: 4,
        kind: 'inquiry',
        status: 'received',
        contact_email: 'a@b.co',
        message: 'a',
        created_at: '2026-12-05T00:00:00.000Z'
      })
    ).toBeNull();
    expect(
      supportRequestFromRow({
        id,
        kind: 1,
        status: 'received',
        contact_email: 2,
        message: 3,
        created_at: '2026-12-05T00:00:00.000Z'
      })
    ).toBeNull();
    expect(
      supportRequestFromRow({
        id,
        kind: 'inquiry',
        status: 'received',
        contact_email: 'a@b.co',
        message: 'a'.repeat(2001),
        created_at: '2026-12-05T00:00:00.000Z'
      })
    ).toBeNull();
    expect(
      supportRequestFromRow({
        id,
        kind: 'inquiry',
        status: 'received',
        contact_email: 2,
        message: 'a',
        created_at: '2026-12-05T00:00:00.000Z'
      })
    ).toBeNull();
    expect(
      supportRequestFromRow({
        id,
        kind: 'inquiry',
        status: 'later',
        contact_email: 'a@b.co',
        message: 'a',
        created_at: '2026-12-05T00:00:00.000Z'
      })
    ).toBeNull();
    expect(
      supportRequestFromRow({
        id,
        kind: 'inquiry',
        status: 'done',
        contact_email: '',
        message: 'a',
        created_at: 'nope'
      })
    ).toBeNull();
  });

  it('reads counts and catalog rows without copying unknown fields', () => {
    expect(usageSummaryFromRow({ signup_count: 2, dau: '3', play_count: 4, collection_count: 5 })).toEqual({
      signupCount: 2,
      dau: 3,
      playCount: 4,
      collectionCount: 5
    });
    expect(usageSummaryFromRow({ signup_count: -1, dau: 0, play_count: 0, collection_count: 0 })).toBeNull();
    expect(usageSummaryFromRow(null)).toBeNull();
    const entry = {
      ...blankCatalogEntry('cat-azul000001', 'en'),
      title: 'Azul',
      titleEn: 'Azul',
      aliases: ['AZUL'],
      tags: ['tile'],
      hidden: true
    };
    const row = { ...catalogRowFromEntry(entry), publisher: 'nope' };
    expect(entryFromCatalogRow(row)).toMatchObject({
      id: 'cat-azul000001',
      titleMode: 'en',
      hidden: true,
      aliases: ['AZUL']
    });
    expect(entryFromCatalogRow(row)).not.toHaveProperty('publisher');
    expect(entryFromCatalogRow({ aliases: ['ok', 1], tags: [2, 'tag'], image_license: 'nope' })?.aliases).toEqual([
      'ok'
    ]);
    expect(
      entryFromCatalogRow({ id: 1, title_mode: 'ko', aliases: 'no', tags: 'no', image_license: 'CC0' })?.imageLicense
    ).toBe('CC0');
    expect(entryFromCatalogRow({ image_license: 'CC-BY' })?.imageLicense).toBe('CC-BY');
    expect(entryFromCatalogRow({ image_license: 'CC-BY-SA' })?.imageLicense).toBe('CC-BY-SA');
    expect(
      entryFromCatalogRow({ image_license: 'PD', min_players: 2, max_players: 4, play_time: 10, weight: 1 })?.weight
    ).toBe(1);
    expect(entryFromCatalogRow(null)).toBeNull();
  });
});
