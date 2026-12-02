-- EXGARASI 0045: allow server-side category administration under app_is_admin().
-- Source-only. Do not execute until managed migration history and schema_migrations
-- have been reconciled and the production impact review is approved.

begin;

revoke delete on public.categories from exgarasi_app, service_role;
grant insert, update on public.categories to exgarasi_app;
drop policy if exists categories_admin_delete on public.categories;

drop policy if exists categories_admin_insert on public.categories;
create policy categories_admin_insert
  on public.categories
  for insert to exgarasi_app
  with check (public.app_is_admin());

drop policy if exists categories_admin_update on public.categories;
create policy categories_admin_update
  on public.categories
  for update to exgarasi_app
  using (public.app_is_admin())
  with check (public.app_is_admin());

-- Categories are deactivated via is_active; permanent deletion is intentionally unavailable.

commit;
