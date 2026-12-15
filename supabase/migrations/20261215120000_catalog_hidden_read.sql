-- Follow-up to 20261205120000_admin_console.sql.
-- catalog_read used `true`, so a hidden draft was returned to anyone with the
-- anon key. The app only hides those rows after the response arrives.
-- Admin SELECT still matches catalog_write, which requires is_boardlog_admin().

alter policy catalog_read on public.catalog_entries
  using (hidden = false);
