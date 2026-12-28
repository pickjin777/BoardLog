import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';

const SQL = readFileSync(new URL('../migrations/20261215170000_scan_daily_quota.sql', import.meta.url), 'utf8');

const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);
const RAW_IP = '203.0.113.5';

function stripped(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--.*$/gm, '');
}

function rows(result: { rows: unknown[] }): Record<string, unknown>[] {
  return result.rows as Record<string, unknown>[];
}

function dayOf(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

async function fails(run: () => Promise<unknown>) {
  await expect(run()).rejects.toThrow();
}

describe('scan quota migration', () => {
  it('rejects destructive migration text and counts Seoul midnights', () => {
    const text = stripped(SQL);
    expect(text).not.toMatch(/\bDROP\b/i);
    expect(text).not.toMatch(/\bRENAME\b/i);
    expect(text).not.toMatch(/\bALTER\b[^;]*\bTYPE\b/i);
    expect(text).toContain("at time zone 'Asia/Seoul'");
    expect(text).toContain('security definer');
    expect(text).toContain('set search_path = pg_catalog');
  });

  it('blocks direct reads and resets the count on the next Seoul day', async () => {
    const db = new PGlite();
    await db.exec(`
        create role anon nologin;
        create role authenticated nologin;
        create role service_role nologin bypassrls;
        grant usage on schema public to anon, authenticated, service_role;
      `);
    await db.exec(SQL);

    expect(
      dayOf(
        rows(await db.query(`select (timestamptz '2026-12-15 14:59:59+00' at time zone 'Asia/Seoul')::date as day`))[0]
          ?.day
      )
    ).toBe('2026-12-15');
    expect(
      dayOf(
        rows(await db.query(`select (timestamptz '2026-12-15 15:00:00+00' at time zone 'Asia/Seoul')::date as day`))[0]
          ?.day
      )
    ).toBe('2026-12-16');

    const privileges = rows(
      await db.query(`
          select
            has_table_privilege('anon', 'public.scan_quota', 'select') as anon_read,
            has_table_privilege('authenticated', 'public.scan_quota', 'insert') as auth_write,
            has_table_privilege('service_role', 'public.scan_quota', 'select') as service_read,
            has_function_privilege('anon', 'public.consume_scan_quota(text)', 'execute') as anon_fn,
            has_function_privilege('authenticated', 'public.consume_scan_quota(text)', 'execute') as auth_fn,
            has_function_privilege('service_role', 'public.consume_scan_quota(text)', 'execute') as service_fn,
            (select relrowsecurity from pg_class where relname = 'scan_quota') as rls,
            (select count(*) from pg_policies where tablename = 'scan_quota') as policies
        `)
    )[0];
    expect(privileges).toMatchObject({
      anon_read: false,
      auth_write: false,
      service_read: false,
      anon_fn: false,
      auth_fn: false,
      service_fn: true,
      rls: true,
      policies: 0
    });

    await db.exec('grant select on public.scan_quota to anon');
    await db.exec('set role anon');
    expect(rows(await db.query('select * from public.scan_quota'))).toEqual([]);
    await fails(() => db.query(`select public.consume_scan_quota('${HASH_A}')`));
    await db.exec('reset role');
    await db.exec('revoke select on public.scan_quota from anon');
    await db.exec('set role anon');
    await fails(() => db.query('select * from public.scan_quota'));
    await db.exec('reset role');
    await db.exec('set role authenticated');
    await fails(() => db.query(`select public.consume_scan_quota('${HASH_A}')`));
    await db.exec('reset role');

    await db.exec(`
        create or replace function public.scan_quota_today()
        returns date language sql stable as $$ select date '2026-12-15' $$;
      `);
    await db.exec('set role service_role');
    for (let n = 1; n <= 10; n += 1) {
      expect(Number(rows(await db.query(`select public.consume_scan_quota('${HASH_A}') as used`))[0]?.used)).toBe(n);
    }
    expect(Number(rows(await db.query(`select public.consume_scan_quota('${HASH_B}') as used`))[0]?.used)).toBe(1);
    expect(Number(rows(await db.query(`select public.consume_scan_quota('${HASH_A}') as used`))[0]?.used)).toBe(11);
    await fails(() => db.query(`select public.consume_scan_quota('${RAW_IP}')`));
    await db.exec('reset role');

    await db.exec(`
        insert into public.scan_quota (subject_hash, day, used)
        values ('${'c'.repeat(64)}', date '2026-12-12', 3)
      `);
    await db.exec('set role service_role');
    expect(Number(rows(await db.query(`select public.consume_scan_quota('${HASH_A}') as used`))[0]?.used)).toBe(12);
    await db.exec('reset role');
    const stored = rows(await db.query('select subject_hash, day, used from public.scan_quota order by subject_hash'));
    expect(stored.map((row) => row.subject_hash)).not.toContain(RAW_IP);
    expect(stored.some((row) => row.subject_hash === 'c'.repeat(64))).toBe(false);
    expect(stored.map((row) => `${row.subject_hash}:${dayOf(row.day)}:${row.used}`)).toEqual([
      `${HASH_A}:2026-12-15:12`,
      `${HASH_B}:2026-12-15:1`
    ]);

    await db.exec(`
        create or replace function public.scan_quota_today()
        returns date language sql stable as $$ select date '2026-12-16' $$;
      `);
    await db.exec('set role service_role');
    expect(Number(rows(await db.query(`select public.consume_scan_quota('${HASH_A}') as used`))[0]?.used)).toBe(1);
    expect(Number(rows(await db.query(`select public.consume_scan_quota('${HASH_B}') as used`))[0]?.used)).toBe(1);
    await db.exec('reset role');
    const nextDay = rows(
      await db.query(`select day from public.scan_quota where subject_hash = '${HASH_A}' order by day`)
    );
    expect(nextDay.map((row) => dayOf(row.day))).toEqual(['2026-12-15', '2026-12-16']);
  });
});
