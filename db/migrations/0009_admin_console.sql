-- Admin console from the client's approved design ("Ananta Vihara admin (prototype) Final").
--
-- Adds storage for: editable role permissions, booking advances / activity / links / ID proofs,
-- guest-sheet imports, leads, ad results, the social content calendar, SEO questions and keywords,
-- the journey planner's knowledge base and log, website text versions and crawler visits.
--
-- No sample guests, bookings, leads or ad figures are added. Settings that need the owner's own
-- details (Wi-Fi name and password, review link) start empty.

-- ---------------------------------------------------------------------------
-- Roles
-- ---------------------------------------------------------------------------
alter table roles drop constraint if exists roles_key_check;
alter table roles add constraint roles_key_check
  check (key in ('super_admin','administrator','manager','receptionist','accountant','content_editor','housekeeping'));
insert into roles (key, name, description, rank) values
  ('housekeeping', 'Housekeeping', 'Housekeeping board only', 20)
on conflict (key) do nothing;
update roles set name = 'Front desk' where key = 'receptionist' and name = 'Receptionist';

-- Changes a super admin makes in the permission table. A missing row means the built-in default.
create table role_permissions (
  role_key text not null references roles(key) on delete cascade,
  permission text not null,
  allowed boolean not null,
  updated_by uuid references profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (role_key, permission),
  check (role_key not in ('super_admin','administrator'))
);

-- ---------------------------------------------------------------------------
-- Rooms and housekeeping
-- ---------------------------------------------------------------------------
alter table rooms
  add column label_en text not null default '',
  add column weekend_price_paise int check (weekend_price_paise is null or weekend_price_paise > 0),
  add column min_nights int not null default 1 check (min_nights between 1 and 30);

alter table housekeeping_tasks add column title text not null default '';
alter table housekeeping_tasks drop constraint if exists housekeeping_tasks_status_check;
alter table housekeeping_tasks add constraint housekeeping_tasks_status_check
  check (status in ('open','in_progress','done','inspected','cancelled'));

-- ---------------------------------------------------------------------------
-- Guests, imports and bookings
-- ---------------------------------------------------------------------------
-- Last ten digits, so "+91 98765 43210" and "9876543210" find the same guest.
alter table guests add column phone_key text
  generated always as (nullif(right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10), '')) stored;
create index guests_phone_key_idx on guests (phone_key) where phone_key is not null;

create table import_batches (
  id uuid primary key default gen_random_uuid(),
  file_name text not null default '',
  rows_total int not null default 0,
  rows_imported int not null default 0,
  created_guest_ids uuid[] not null default '{}',
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  undone_at timestamptz
);

alter table bookings
  add column purpose text not null default '',
  add column advance_mode text not null default 'pct' check (advance_mode in ('pct','amt')),
  add column advance_value int not null default 0 check (advance_value >= 0),
  add column internal_note text not null default '',
  add column external_ref text,
  add column ad_click jsonb,
  add column ad_reported_at timestamptz,
  add column import_batch_id uuid references import_batches(id) on delete set null;
create index bookings_import_idx on bookings (import_batch_id) where import_batch_id is not null;

alter table bookings drop constraint if exists bookings_source_check;
alter table bookings add constraint bookings_source_check
  check (source in ('website','website_enquiry','admin','link','walk_in','phone','whatsapp','ota','meta_ads','google_ads','import'));

-- What was sent, scheduled or noted for a booking, newest last. Rows with a run_at are pending work.
create table booking_activity (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  channel text not null check (channel in ('whatsapp','email','payment','schedule','alert','note','system')),
  kind text not null default 'note',
  body text not null,
  status text not null default 'sent'
    check (status in ('sent','failed','not_connected','ready','scheduled','cancelled','done','alert')),
  message text not null default '',
  run_at timestamptz,
  ran_at timestamptz,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (status <> 'scheduled' or run_at is not null)
);
create index booking_activity_booking_idx on booking_activity (booking_id, created_at);
create index booking_activity_due_idx on booking_activity (run_at) where status = 'scheduled';

-- A request for money: advance, balance or a custom amount, paid on the guest's /pay page.
create table payment_links (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  purpose text not null check (purpose in ('advance','balance','full','other')),
  amount_paise int not null check (amount_paise > 0),
  status text not null default 'open' check (status in ('open','paid','cancelled','expired')),
  expires_at timestamptz,
  note text not null default '',
  payment_id uuid references payments(id) on delete set null,
  created_by uuid references profiles(id) on delete set null,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index payment_links_booking_idx on payment_links (booking_id, created_at desc);
create unique index payment_links_one_open on payment_links (booking_id) where status = 'open';

-- Guests' identity documents. Files live in the private "id-proofs" bucket and are deleted on schedule.
create table id_documents (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  guest_id uuid references guests(id) on delete cascade,
  doc_type text not null default 'Other',
  last4 text not null default '' check (last4 ~ '^[A-Za-z0-9]{0,4}$'),
  bucket text not null default 'id-proofs',
  path text,
  file_name text not null default '',
  mime_type text not null default '',
  source text not null default 'guest' check (source in ('guest','staff','import')),
  uploaded_by uuid references profiles(id) on delete set null,
  delete_after date not null,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index id_documents_booking_idx on id_documents (booking_id) where deleted_at is null;
create index id_documents_due_idx on id_documents (delete_after) where deleted_at is null;

-- ---------------------------------------------------------------------------
-- Leads and ads
-- ---------------------------------------------------------------------------
create table leads (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null default '',
  phone_key text generated always as (nullif(right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10), '')) stored,
  email text not null default '',
  source text not null check (source in ('meta_form','whatsapp_ad','google_form','google_call','website','phone','walk_in','other')),
  campaign text not null default '',
  stage text not null default 'new' check (stage in ('new','qualified','hot','warm','converted','lost')),
  check_in date,
  check_out date,
  guests_count int check (guests_count is null or guests_count between 1 and 60),
  purpose text not null default '',
  answers jsonb not null default '{}'::jsonb,
  follow_up_on date,
  lost_reason text not null default '',
  first_contact_at timestamptz,
  booking_id uuid references bookings(id) on delete set null,
  external_id text unique,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (check_out is null or check_in is null or check_out > check_in)
);
create index leads_stage_idx on leads (stage, created_at desc);
create trigger leads_updated before update on leads for each row execute function set_updated_at();

create table lead_notes (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  body text not null,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index lead_notes_lead_idx on lead_notes (lead_id, created_at);

create table ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('meta','google')),
  external_id text not null,
  name text not null,
  objective text not null default '',
  status text not null default 'active',
  synced_at timestamptz not null default now(),
  unique (platform, external_id)
);

create table ad_daily (
  campaign_id uuid not null references ad_campaigns(id) on delete cascade,
  day date not null,
  spend_paise bigint not null default 0,
  impressions int not null default 0,
  reach int not null default 0,
  clicks int not null default 0,
  leads int not null default 0,
  primary key (campaign_id, day)
);
create index ad_daily_day_idx on ad_daily (day);

create table ad_search_terms (
  id uuid primary key default gen_random_uuid(),
  term text not null,
  campaign_ref text not null default '',
  day date not null,
  impressions int not null default 0,
  clicks int not null default 0,
  conversions int not null default 0,
  spend_paise bigint not null default 0,
  negative boolean not null default false,
  unique (term, campaign_ref, day)
);

-- ---------------------------------------------------------------------------
-- Social content calendar
-- ---------------------------------------------------------------------------
create table content_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  post_on date not null,
  post_time time not null default '08:00',
  platform text not null default 'Instagram',
  content_type text not null default 'Poster' check (content_type in ('Poster','Reel','Carousel','Story')),
  assignee text not null default '',
  status text not null default 'Idea'
    check (status in ('Idea','Brief','In production','Ready for review','Changes needed','Approved','Scheduled','Posted')),
  brief text not null default '',
  caption text not null default '',
  hashtags text not null default '',
  media_url text not null default '',
  media_mime text not null default '',
  post_link text not null default '',
  approved_by uuid references profiles(id) on delete set null,
  approved_at timestamptz,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index content_items_day_idx on content_items (post_on);
create trigger content_items_updated before update on content_items for each row execute function set_updated_at();

create table content_comments (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references content_items(id) on delete cascade,
  kind text not null default 'note' check (kind in ('note','approve','changes')),
  body text not null,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index content_comments_item_idx on content_comments (item_id, created_at);

create table content_key_dates (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  title text not null,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (day, title)
);

-- ---------------------------------------------------------------------------
-- SEO & AI blog
-- ---------------------------------------------------------------------------
create table seo_questions (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  source text not null default 'Added by staff',
  seen int not null default 0 check (seen >= 0),
  status text not null default 'open' check (status in ('open','drafted','dismissed')),
  article_id uuid references articles(id) on delete set null,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index seo_questions_text_key on seo_questions (lower(question));

create table seo_keywords (
  id uuid primary key default gen_random_uuid(),
  keyword text not null,
  intent text not null default 'Temple info',
  monthly_searches int check (monthly_searches is null or monthly_searches >= 0),
  rank int check (rank is null or rank > 0),
  previous_rank int check (previous_rank is null or previous_rank > 0),
  checked_on date,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index seo_keywords_text_key on seo_keywords (lower(keyword));

create table crawler_visits (
  bot text not null,
  day date not null,
  hits int not null default 0,
  last_path text not null default '',
  last_seen_at timestamptz not null default now(),
  primary key (bot, day)
);

-- ---------------------------------------------------------------------------
-- Website text
-- ---------------------------------------------------------------------------
create table site_content_versions (
  id uuid primary key default gen_random_uuid(),
  content jsonb not null,
  summary text not null default '',
  published_by uuid references profiles(id) on delete set null,
  published_at timestamptz not null default now()
);
create index site_content_versions_recent_idx on site_content_versions (published_at desc);

-- ---------------------------------------------------------------------------
-- Journey planner
-- ---------------------------------------------------------------------------
create table planner_kb (
  id uuid primary key default gen_random_uuid(),
  temple_id uuid unique references temples(id) on delete cascade,
  title text not null,
  kind text not null default 'temple' check (kind in ('temple','place','restaurant','driver','priest','vendor')),
  details text not null default '',
  opening text not null default '',
  distance_km numeric(6,1) check (distance_km is null or distance_km >= 0),
  phone text not null default '',
  contact_consent boolean not null default false,
  circuit text not null default '',
  position int not null default 0,
  drive_minutes int check (drive_minutes is null or drive_minutes between 0 and 600),
  visit_minutes int not null default 35 check (visit_minutes between 5 and 480),
  steps text not null default 'unknown' check (steps in ('none','few','many','unknown')),
  note text not null default '',
  source text not null default '',
  status text not null default 'needs_approval' check (status in ('needs_approval','approved')),
  approved_by uuid references profiles(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger planner_kb_updated before update on planner_kb for each row execute function set_updated_at();

-- One entry per circuit temple. The driving minutes are an estimate from the stated distance and
-- stay out of the public planner until someone approves them.
insert into planner_kb (temple_id, title, kind, details, circuit, position, distance_km, drive_minutes, visit_minutes, source)
select id, name_en, 'temple', graha_en, category, coalesce(circuit_order, 0), stated_distance_km,
       case when stated_distance_km is null then null else greatest(2, least(600, round(stated_distance_km * 2)))::int end,
       35,
       case when stated_distance_km is null then '' else 'Estimated from the stated distance (' || trim(to_char(stated_distance_km, 'FM999990.9'), '.') || ' km)' end
  from temples
 where category in ('nava_tirupati','nava_kailayam') and circuit_order is not null
on conflict (temple_id) do nothing;

create table planner_plans (
  id uuid primary key default gen_random_uuid(),
  number int generated by default as identity (start with 2001) unique,
  staff boolean not null default false,
  session_id text not null default '',
  locale text not null default 'en',
  request jsonb not null default '{}'::jsonb,
  free_text text not null default '',
  answers jsonb not null default '{}'::jsonb,
  result jsonb not null default '{}'::jsonb,
  outcome text not null default 'planned' check (outcome in ('planned','enquiry','booked')),
  voice boolean not null default false,
  booking_id uuid references bookings(id) on delete set null,
  created_at timestamptz not null default now()
);
create index planner_plans_recent_idx on planner_plans (created_at desc);

create table planner_packages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  details text not null default '',
  price_paise int check (price_paise is null or price_paise > 0),
  active boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Analytics, AI log and settings
-- ---------------------------------------------------------------------------
alter table analytics_events drop constraint analytics_events_event_type_check;
alter table analytics_events add constraint analytics_events_event_type_check check (event_type in (
  'page_view','room_view','availability_search','checkout_started','booking_started','booking_created','payment_succeeded','payment_failed',
  'article_view','temple_view','festival_view','concierge_message','planner_generated','internal_click','engaged','enquiry','reservation','return_visit'));

insert into site_settings (key, value, description) values
  ('desk', '{"booking_mode":"both","hold_hours":2,"id_delete_days":30,"id_delete_days_imported":365}'::jsonb,
   'Booking pop-up choices, how long a shared link holds a room, and when ID proofs are deleted.'),
  ('automations', '{
     "welcome":{"on":true,"whatsapp":true,"email":true,"text":"Welcome to Ananta Vihara, {name}! We hope you have a peaceful stay and a blessed darshan. The temple is a 2-minute walk away. Need anything? Call {phone}."},
     "wifi":{"on":false,"ssid":"","pass":"","text":"Wi-Fi for your stay\nNetwork: {ssid}\nPassword: {pass}"},
     "balance":{"on":true,"text":"Hi {name}, the balance for your stay in the {room} is {balance}. You can pay securely here: {link}"},
     "reminders":{"on":true,"evening_before":true,"morning":true,"after":"staff","text":"Hi {name}, a gentle reminder: the balance for your stay is {balance}. Pay here: {link}"},
     "thanks":{"on":true,"text":"Thank you, {name}! We have received {amount}. Your stay is now fully paid."},
     "checkout":{"on":false,"review_link":"","text":"Thank you for staying with us, {name}. If you enjoyed your stay, a Google review would mean a lot to us: {review_link}"}
   }'::jsonb, 'Messages sent to guests around check-in, payment and check-out.'),
  ('seo_engine', '{"cadence":"3_per_week","fact_check":true}'::jsonb, 'How far apart approved articles are scheduled, and the AI readiness marks. Drafts always wait for approval.'),
  ('planner_setup', '{"sources":{"inputs":true,"db":true,"web":false},"style":"timeline","contacts":"after"}'::jsonb,
   'Journey planner: data sources, plan layout, when contacts are shown, and any changed questions.'),
  ('ads', '{"capi":false,"offline":false}'::jsonb, 'Whether confirmed bookings that came from an ad are reported back to Meta and Google.'),
  ('site_copy', '{}'::jsonb, 'Published changes to the website text. Empty means the built-in text.')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Row level security: like every other table, only the server may read or write.
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['role_permissions','import_batches','booking_activity','payment_links','id_documents','leads','lead_notes',
    'ad_campaigns','ad_daily','ad_search_terms','content_items','content_comments','content_key_dates','seo_questions','seo_keywords',
    'crawler_visits','site_content_versions','planner_kb','planner_plans','planner_packages'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
