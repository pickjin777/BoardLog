-- Admin console (D-061). Additive. Applied by the owner with supabase db push.
-- Notices, catalog overlay, support requests, and anonymous usage counts.
-- Writes that change those rows require the confirmed Google mailbox
-- pickjin777@gmail.com. Play records are not stored here.

create or replace function public.is_boardlog_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from auth.users as u
    where u.id = auth.uid()
      and lower(btrim(u.email)) = 'pickjin777@gmail.com'
      and u.email_confirmed_at is not null
      and exists (
        select 1
        from auth.identities as i
        where i.user_id = u.id
          and i.provider = 'google'
      )
  );
$$;

revoke all on function public.is_boardlog_admin() from public;
grant execute on function public.is_boardlog_admin() to anon, authenticated;

create or replace function public.admin_probe()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_boardlog_admin();
$$;

revoke all on function public.admin_probe() from public;
grant execute on function public.admin_probe() to anon, authenticated;

create table public.catalog_entries (
  id text primary key,
  title_mode text not null,
  title text not null,
  title_en text not null,
  aliases text[] not null default '{}',
  min_players integer,
  max_players integer,
  play_time integer,
  weight numeric(4, 2),
  tags text[] not null default '{}',
  image_url text not null default '',
  image_source text not null default '',
  image_license text not null default '',
  image_credit text not null default '',
  hidden boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint catalog_id_shape check (id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  constraint catalog_title_len check (char_length(btrim(title)) between 1 and 40),
  constraint catalog_title_en_len check (char_length(btrim(title_en)) between 1 and 80),
  constraint catalog_mode check (title_mode in ('ko', 'en'))
);

create or replace function public.catalog_entry_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.title_mode = 'en' then
    if new.title <> new.title_en or new.title ~ '[가-힣]' or new.title_en ~ '[가-힣]' or new.title_en !~ '[A-Za-z]' then
      raise exception 'english title required' using errcode = '23514';
    end if;
    if exists (select 1 from unnest(new.aliases) as alias where alias ~ '[가-힣]') then
      raise exception 'korean alias is not allowed' using errcode = '23514';
    end if;
  elsif new.title_mode = 'ko' then
    if new.title !~ '[가-힣]' or new.title_en !~ '[A-Za-z]' or new.title_en ~ '[가-힣]' then
      raise exception 'korean edition title required' using errcode = '23514';
    end if;
  else
    raise exception 'title mode' using errcode = '23514';
  end if;

  if cardinality(new.aliases) > 8 or cardinality(new.tags) > 8 then
    raise exception 'too many labels' using errcode = '23514';
  end if;
  if exists (
    select 1 from unnest(new.aliases) as alias
    where char_length(btrim(alias)) < 1 or char_length(alias) > 80
  ) then
    raise exception 'alias length' using errcode = '23514';
  end if;
  if exists (
    select 1 from unnest(new.tags) as tag
    where char_length(btrim(tag)) < 1 or char_length(tag) > 16 or tag like '%,%'
  ) then
    raise exception 'tag length' using errcode = '23514';
  end if;

  if not (new.min_players is null and new.max_players is null)
    and (
      new.min_players is null
      or new.max_players is null
      or new.min_players < 1
      or new.max_players > 20
      or new.min_players > new.max_players
    )
  then
    raise exception 'players' using errcode = '23514';
  end if;

  if new.play_time is not null and (new.play_time < 1 or new.play_time > 600) then
    raise exception 'play time' using errcode = '23514';
  end if;
  if new.weight is not null and (new.weight < 1 or new.weight > 5) then
    raise exception 'weight' using errcode = '23514';
  end if;

  if not (new.image_url = '' and new.image_source = '' and new.image_license = '' and new.image_credit = '')
    and (
      new.image_url !~ '^https://(upload\.wikimedia\.org|commons\.wikimedia\.org)/'
      or new.image_source !~ '^https://commons\.wikimedia\.org/'
      or new.image_license not in ('CC0', 'CC-BY', 'CC-BY-SA', 'PD')
      or char_length(btrim(new.image_credit)) < 1
      or char_length(new.image_credit) > 200
    )
  then
    raise exception 'commons image' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger catalog_entries_guard
  before insert or update on public.catalog_entries
  for each row execute function public.catalog_entry_guard();

revoke all on function public.catalog_entry_guard() from public, anon, authenticated;

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint announcements_title_len check (char_length(btrim(title)) between 1 and 80),
  constraint announcements_body_len check (char_length(btrim(body)) between 1 and 2000),
  constraint announcements_window check (ends_at is null or ends_at > starts_at)
);

create table public.support_requests (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  status text not null default 'received',
  contact_email text not null,
  message text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint support_kind check (kind in ('inquiry', 'deletion')),
  constraint support_status check (status in ('received', 'in_progress', 'done')),
  constraint support_email_len check (char_length(btrim(contact_email)) between 3 and 200),
  constraint support_email_shape check (contact_email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  constraint support_message_len check (char_length(btrim(message)) between 1 and 2000)
);

create table public.usage_accounts (
  subject_hash text primary key,
  play_count integer not null,
  collection_count integer not null,
  first_seen date not null,
  last_seen date not null,
  constraint usage_hash check (subject_hash ~ '^[0-9a-f]{64}$'),
  constraint usage_play_count check (play_count between 0 and 1000000),
  constraint usage_collection_count check (collection_count between 0 and 1000000)
);

create table public.usage_days (
  subject_hash text not null,
  day date not null,
  primary key (subject_hash, day),
  constraint usage_day_hash check (subject_hash ~ '^[0-9a-f]{64}$')
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger catalog_entries_updated
  before update on public.catalog_entries
  for each row execute function public.set_updated_at();

create trigger announcements_updated
  before update on public.announcements
  for each row execute function public.set_updated_at();

create trigger support_requests_updated
  before update on public.support_requests
  for each row execute function public.set_updated_at();

revoke all on function public.set_updated_at() from public, anon, authenticated;

create or replace function public.record_usage(
  p_hash text,
  p_play_count integer,
  p_collection_count integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  today date := (timezone('utc', now()))::date;
begin
  if p_hash !~ '^[0-9a-f]{64}$'
    or p_play_count < 0
    or p_play_count > 1000000
    or p_collection_count < 0
    or p_collection_count > 1000000
  then
    raise exception 'invalid usage' using errcode = '22023';
  end if;
  insert into public.usage_accounts (
    subject_hash, play_count, collection_count, first_seen, last_seen
  ) values (
    p_hash, p_play_count, p_collection_count, today, today
  )
  on conflict (subject_hash) do update
    set play_count = excluded.play_count,
        collection_count = excluded.collection_count,
        last_seen = excluded.last_seen;
  insert into public.usage_days (subject_hash, day)
  values (p_hash, today)
  on conflict do nothing;
end;
$$;

revoke all on function public.record_usage(text, integer, integer) from public;
grant execute on function public.record_usage(text, integer, integer) to anon, authenticated;

create or replace function public.admin_usage_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_boardlog_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'signup_count', (select count(*) from public.usage_accounts),
    'dau', (select count(*) from public.usage_days where day = (timezone('utc', now()))::date),
    'play_count', (select coalesce(sum(play_count), 0) from public.usage_accounts),
    'collection_count', (select coalesce(sum(collection_count), 0) from public.usage_accounts)
  );
end;
$$;

revoke all on function public.admin_usage_summary() from public;
grant execute on function public.admin_usage_summary() to authenticated;

alter table public.catalog_entries enable row level security;
alter table public.catalog_entries force row level security;
alter table public.announcements enable row level security;
alter table public.announcements force row level security;
alter table public.support_requests enable row level security;
alter table public.support_requests force row level security;
alter table public.usage_accounts enable row level security;
alter table public.usage_accounts force row level security;
alter table public.usage_days enable row level security;
alter table public.usage_days force row level security;

grant usage on schema public to anon, authenticated;

grant select on public.catalog_entries to anon, authenticated;
grant insert, update, delete on public.catalog_entries to authenticated;

grant select on public.announcements to anon, authenticated;
grant insert, update, delete on public.announcements to authenticated;

grant insert on public.support_requests to anon, authenticated;
grant select, update, delete on public.support_requests to authenticated;

create policy catalog_read on public.catalog_entries
  for select to anon, authenticated
  using (true);

create policy catalog_write on public.catalog_entries
  for all to authenticated
  using (public.is_boardlog_admin())
  with check (public.is_boardlog_admin());

create policy announcements_public_read on public.announcements
  for select to anon, authenticated
  using (
    published = true
    and starts_at <= now()
    and (ends_at is null or ends_at > now())
  );

create policy announcements_admin on public.announcements
  for all to authenticated
  using (public.is_boardlog_admin())
  with check (public.is_boardlog_admin());

create policy support_submit on public.support_requests
  for insert to anon, authenticated
  with check (
    kind in ('inquiry', 'deletion')
    and status = 'received'
  );

create policy support_admin on public.support_requests
  for all to authenticated
  using (public.is_boardlog_admin())
  with check (
    public.is_boardlog_admin()
    and status in ('received', 'in_progress', 'done')
  );
