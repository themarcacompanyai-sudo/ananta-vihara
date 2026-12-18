-- Row Level Security.
-- The application server connects with a privileged role and enforces RBAC in
-- code (src/server/auth/rbac.ts). RLS is defence in depth: it guarantees that
-- the Supabase public REST/GraphQL APIs (anon key) can only ever read content
-- that is published and verified, and nothing else.

do $$
declare t text;
begin
  for t in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Public, read-only catalogue data ------------------------------------------
create policy rooms_public_read on rooms
  for select to anon, authenticated
  using (status = 'published' and deleted_at is null);

create policy room_images_public_read on room_images
  for select to anon, authenticated
  using (exists (select 1 from rooms r where r.id = room_id and r.status = 'published' and r.deleted_at is null));

create policy temples_public_read on temples
  for select to anon, authenticated
  using (status = 'published' and verification_status = 'verified');

create policy temple_sources_public_read on temple_sources
  for select to anon, authenticated
  using (exists (select 1 from temples t where t.id = temple_id and t.status = 'published'));

create policy festivals_public_read on festivals
  for select to anon, authenticated
  using (status = 'published' and verification_status = 'verified');

create policy festival_sources_public_read on festival_sources
  for select to anon, authenticated
  using (exists (select 1 from festivals f where f.id = festival_id and f.status = 'published'));

create policy articles_public_read on articles
  for select to anon, authenticated
  using (status = 'published' and published_at <= now());

create policy article_categories_public_read on article_categories
  for select to anon, authenticated using (true);

create policy reviews_public_read on reviews
  for select to anon, authenticated
  using (status = 'published' and verified);

create policy pilgrimage_routes_public_read on pilgrimage_routes
  for select to anon, authenticated using (status = 'published');

-- Signed-in users can read their own profile.
create policy profiles_self_read on profiles
  for select to authenticated using (id = auth.uid());

-- Every other table (bookings, guests, payments, refunds, webhook_events,
-- room_inventory, audit_logs, settings, ...) has RLS enabled with NO policy,
-- which denies all access through the anon/authenticated roles.
