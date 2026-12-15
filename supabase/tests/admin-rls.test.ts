import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';

const SQL = readFileSync(
  new URL('../../supabase/migrations/20261205120000_admin_console.sql', import.meta.url),
  'utf8'
);
const GRANTS = readFileSync(
  new URL('../../supabase/migrations/20261205180000_admin_function_grants.sql', import.meta.url),
  'utf8'
);
const HIDDEN = readFileSync(
  new URL('../../supabase/migrations/20261215120000_catalog_hidden_read.sql', import.meta.url),
  'utf8'
);

const ADMIN = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const UNCONFIRMED = '33333333-3333-4333-8333-333333333333';
const EMAIL_PROVIDER = '44444444-4444-4444-8444-444444444444';
const MIXED_CASE = '55555555-5555-4555-8555-555555555555';
const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);

function stripped(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--.*$/gm, '');
}

async function fails(run: () => Promise<unknown>) {
  await expect(run()).rejects.toThrow();
}

function tableRows(result: { rows: unknown[] }): Record<string, unknown>[] {
  return result.rows as Record<string, unknown>[];
}

describe('admin RLS', () => {
  it('rejects destructive migration text', () => {
    for (const text of [stripped(SQL), stripped(GRANTS), stripped(HIDDEN)]) {
      expect(text).not.toMatch(/\bDROP\b/i);
      expect(text).not.toMatch(/\bRENAME\b/i);
      expect(text).not.toMatch(/\bALTER\b[^;]*\bTYPE\b/i);
    }
  });

  it('lets only the confirmed Google owner change admin rows', async () => {
    const db = new PGlite();
    await db.exec(`
        create schema if not exists auth;
        create table auth.users (
          id uuid primary key,
          email text,
          email_confirmed_at timestamptz
        );
        create table auth.identities (
          user_id uuid,
          provider text
        );
        create or replace function auth.uid() returns uuid language sql stable as $$
          select nullif(current_setting('app.user_id', true), '')::uuid;
        $$;
        create role anon nologin;
        create role authenticated nologin;
        grant usage on schema auth to anon, authenticated;
        grant execute on function auth.uid() to anon, authenticated;
      `);
    await db.exec(SQL);
    // Supabase default privileges grant EXECUTE to anon directly. PUBLIC revoke does not remove it.
    await db.exec(`
        grant execute on function public.is_boardlog_admin() to public, anon, authenticated;
        grant execute on function public.admin_probe() to public, anon, authenticated;
        grant execute on function public.record_usage(text, integer, integer) to public, anon, authenticated;
        grant execute on function public.admin_usage_summary() to public, anon, authenticated;
      `);
    expect(
      tableRows(
        await db.query(`select has_function_privilege('anon', 'public.admin_usage_summary()', 'execute') as ok`)
      )[0]
    ).toMatchObject({ ok: true });
    await db.exec(GRANTS);
    await db.exec(HIDDEN);
    await db.exec(`
        insert into auth.users (id, email, email_confirmed_at) values
          ('${ADMIN}', 'pickjin777@gmail.com', now()),
          ('${OTHER}', 'other@gmail.com', now()),
          ('${UNCONFIRMED}', 'pickjin777@gmail.com', null),
          ('${EMAIL_PROVIDER}', 'pickjin777@gmail.com', now()),
          ('${MIXED_CASE}', 'Pickjin777@gmail.com', now());
        insert into auth.identities (user_id, provider) values
          ('${ADMIN}', 'google'),
          ('${OTHER}', 'google'),
          ('${UNCONFIRMED}', 'google'),
          ('${EMAIL_PROVIDER}', 'email'),
          ('${MIXED_CASE}', 'google');
      `);

    const asRole = async (role: 'anon' | 'authenticated', uid: string | null) => {
      await db.exec('reset role');
      await db.exec(`select set_config('app.user_id', '${uid ?? ''}', false)`);
      await db.exec(`set role ${role}`);
    };
    const asOwner = async () => {
      await db.exec('reset role');
    };

    await asRole('authenticated', ADMIN);
    expect((await db.query(`select public.admin_probe() as ok`)).rows[0]).toMatchObject({ ok: true });
    await db.exec(`
        insert into catalog_entries (id, title_mode, title, title_en)
        values ('cat-azul000001', 'en', 'Azul', 'Azul')
      `);
    await fails(() =>
      db.exec(`
          insert into catalog_entries (id, title_mode, title, title_en)
          values ('cat-bad00000001', 'en', '아줄', 'Azul')
        `)
    );
    await fails(() =>
      db.exec(`
          insert into catalog_entries (id, title_mode, title, title_en, image_url)
          values ('cat-img00000001', 'en', 'Brass', 'Brass', 'https://example.com/a.jpg')
        `)
    );
    await db.exec(`
        insert into catalog_entries (
          id, title_mode, title, title_en, image_url, image_source, image_license, image_credit
        ) values (
          'cat-img00000002', 'en', 'Brass', 'Brass',
          'https://upload.wikimedia.org/wikipedia/commons/a.jpg',
          'https://commons.wikimedia.org/wiki/File:A.jpg',
          'CC0',
          'Someone / CC0'
        )
      `);
    await db.exec(`
        insert into announcements (title, body, starts_at, published)
        values ('초안', '아직', now(), false)
      `);
    await db.exec(`
        insert into announcements (title, body, starts_at, published)
        values ('공개', '지금', now(), true)
      `);
    await db.exec(`
        insert into catalog_entries (id, title_mode, title, title_en, hidden)
        values ('cat-hidden00001', 'en', 'Secret', 'Secret', true)
      `);
    await fails(() =>
      db.exec(`
          insert into catalog_entries (id, title_mode, title, title_en, min_players, max_players)
          values ('cat-neg00000001', 'en', 'Nope', 'Nope', -1, 2)
        `)
    );
    await fails(() =>
      db.exec(`
          insert into catalog_entries (id, title_mode, title, title_en, play_time)
          values ('cat-time0000001', 'en', 'Nope', 'Nope', 0)
        `)
    );
    await fails(() =>
      db.exec(`
          insert into catalog_entries (id, title_mode, title, title_en, play_time)
          values ('cat-time0000002', 'en', 'Nope', 'Nope', 9999)
        `)
    );

    await asRole('anon', null);
    const catalog = await db.query(`select id from catalog_entries order by id`);
    expect(tableRows(catalog).map((row) => row.id)).toEqual(['cat-azul000001', 'cat-img00000002']);
    expect(tableRows(catalog).map((row) => row.id)).not.toContain('cat-hidden00001');
    await fails(() =>
      db.exec(
        `insert into catalog_entries (id, title_mode, title, title_en) values ('cat-anon0000001', 'en', 'Nope', 'Nope')`
      )
    );
    const notices = await db.query(`select title from announcements order by title`);
    expect(tableRows(notices).map((row) => row.title)).toEqual(['공개']);
    await db.exec(`
        insert into support_requests (kind, status, contact_email, message)
        values ('deletion', 'received', 'person@example.com', '지워 주세요')
      `);
    await fails(() =>
      db.exec(`
          insert into support_requests (kind, status, contact_email, message)
          values ('inquiry', 'done', 'person@example.com', '이미 완료')
        `)
    );
    await fails(() => db.query(`select contact_email from support_requests`));
    await db.exec(`select public.record_usage('${HASH_A}', 2, 3)`);
    await db.exec(`select public.record_usage('${HASH_A}', 4, 5)`);
    await db.exec(`select public.record_usage('${HASH_B}', 1, 1)`);
    await fails(() => db.exec(`select public.record_usage('zz', 1, 1)`));
    await fails(() => db.exec(`select public.record_usage('${HASH_A}', -1, 1)`));
    await fails(() => db.query(`select subject_hash from usage_accounts`));
    await fails(() => db.query(`select public.admin_probe()`));
    await fails(() => db.query(`select public.admin_usage_summary()`));
    await fails(() => db.query(`select public.is_boardlog_admin()`));

    await asRole('authenticated', OTHER);
    expect(tableRows(await db.query(`select id from catalog_entries where id = 'cat-hidden00001'`))).toEqual([]);
    await fails(() => db.exec(`select public.record_usage('${HASH_A}', 1, 1)`));
    expect((await db.query(`select public.admin_probe() as ok`)).rows[0]).toMatchObject({ ok: false });
    await fails(() => db.query(`select public.admin_usage_summary()`));
    await fails(() =>
      db.exec(`insert into announcements (title, body, starts_at, published) values ('침입', '안 됨', now(), true)`)
    );
    await db.exec(`update support_requests set status = 'done'`);
    const untouched = await db.query(`select status from support_requests`);
    expect(untouched.rows).toEqual([]);

    await asRole('authenticated', ADMIN);
    const summary = tableRows(await db.query(`select public.admin_usage_summary() as summary`))[0]?.summary as {
      signup_count: number;
      dau: number;
      play_count: number;
      collection_count: number;
    };
    expect(Number(summary.signup_count)).toBe(2);
    expect(Number(summary.dau)).toBe(2);
    expect(Number(summary.play_count)).toBe(5);
    expect(Number(summary.collection_count)).toBe(6);
    const requests = await db.query(`select contact_email, status from support_requests`);
    expect(requests.rows).toEqual([{ contact_email: 'person@example.com', status: 'received' }]);
    await db.exec(`update support_requests set status = 'in_progress'`);
    expect((await db.query(`select status from support_requests`)).rows).toEqual([{ status: 'in_progress' }]);
    const drafts = await db.query(`select title from announcements order by title`);
    expect(tableRows(drafts).map((row) => row.title)).toEqual(['공개', '초안']);
    expect(
      tableRows(await db.query(`select id from catalog_entries where hidden = true`)).map((row) => row.id)
    ).toEqual(['cat-hidden00001']);

    await asRole('authenticated', UNCONFIRMED);
    expect((await db.query(`select public.admin_probe() as ok`)).rows[0]).toMatchObject({ ok: false });
    await asRole('authenticated', EMAIL_PROVIDER);
    expect((await db.query(`select public.admin_probe() as ok`)).rows[0]).toMatchObject({ ok: false });
    await asRole('authenticated', MIXED_CASE);
    expect((await db.query(`select public.admin_probe() as ok`)).rows[0]).toMatchObject({ ok: true });

    await asRole('authenticated', OTHER);
    await db.exec(`delete from support_requests`);
    await asRole('authenticated', ADMIN);
    const kept = await db.query(`select count(*)::int as n from support_requests`);
    expect(Number(tableRows(kept)[0]?.n)).toBe(1);
    await asOwner();
    const privileges = tableRows(
      await db.query(`
        select
          has_function_privilege('anon', 'public.record_usage(text, integer, integer)', 'execute') as anon_usage,
          has_function_privilege('authenticated', 'public.record_usage(text, integer, integer)', 'execute') as auth_usage,
          has_function_privilege('anon', 'public.admin_probe()', 'execute') as anon_probe,
          has_function_privilege('authenticated', 'public.admin_probe()', 'execute') as auth_probe,
          has_function_privilege('anon', 'public.admin_usage_summary()', 'execute') as anon_summary,
          has_function_privilege('authenticated', 'public.admin_usage_summary()', 'execute') as auth_summary,
          has_function_privilege('anon', 'public.is_boardlog_admin()', 'execute') as anon_helper,
          has_function_privilege('authenticated', 'public.is_boardlog_admin()', 'execute') as auth_helper,
          (
            select p.prosecdef
            from pg_proc p
            join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname = 'admin_probe'
          ) as probe_definer
      `)
    )[0];
    expect(privileges).toMatchObject({
      anon_usage: true,
      auth_usage: false,
      anon_probe: false,
      auth_probe: true,
      anon_summary: false,
      auth_summary: true,
      anon_helper: false,
      auth_helper: true,
      probe_definer: false
    });
    await db.close();
  }, 120_000);
});
