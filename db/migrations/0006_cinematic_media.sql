-- Cinematic Media Studio: published background configurations.
--
-- Append-only. Every publish (or restore) inserts a new row; the newest row is
-- live. Older rows are the history an editor can restore from, so nothing is
-- ever overwritten. With no rows the site uses the built-in configuration in
-- src/lib/cinematic/defaults.ts.
--
-- The config is validated in the application (src/lib/cinematic/schema.ts):
-- scenes, slides, focal points, campaign dates and image sources (bundled
-- /images files or this project's Supabase Storage only — no hotlinks).

create table cinematic_versions (
  version integer generated always as identity primary key,
  config jsonb not null check (jsonb_typeof(config) = 'object'),
  note text not null default '',
  restored_from integer references cinematic_versions(version) on delete set null,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Server-only, like site_settings: the application reads it with its
-- privileged role. No policies, so the public Supabase APIs cannot read it.
alter table cinematic_versions enable row level security;
