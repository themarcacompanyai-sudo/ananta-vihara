-- Pictures that staff can change from the admin, with the photographer's credit, and the homepage advertisement.
alter table articles add column cover_credit text not null default '', add column cover_credit_url text;
alter table temples add column cover_credit text not null default '', add column cover_credit_url text;
alter table festivals add column cover_credit text not null default '', add column cover_credit_url text;

insert into site_settings (key, value, description) values
  ('site_pictures', '{}'::jsonb, 'Homepage pictures changed in the admin. Empty means the built-in pictures.')
on conflict (key) do nothing;

create table home_ads (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  image_width int not null check (image_width between 1 and 20000),
  image_height int not null check (image_height between 1 and 20000),
  image_alt text not null,
  title_en text not null default '',
  title_ta text not null default '',
  text_en text not null default '',
  text_ta text not null default '',
  button_en text not null default '',
  button_ta text not null default '',
  link_url text,
  sponsored boolean not null default false,
  starts_on date,
  ends_on date,
  is_on boolean not null default false,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (starts_on is null or ends_on is null or ends_on >= starts_on)
);
create trigger home_ads_updated before update on home_ads for each row execute function set_updated_at();
create index home_ads_live_idx on home_ads (updated_at desc) where is_on;
alter table home_ads enable row level security;
