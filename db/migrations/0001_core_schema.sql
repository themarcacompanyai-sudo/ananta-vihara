-- Ananta Vihara — core schema
-- Conventions: UUID PKs, money in integer paise (INR * 100), timestamps in UTC,
-- stay dates as DATE interpreted in Asia/Kolkata, half-open [check_in, check_out).

create extension if not exists btree_gist;

create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- AUTHENTICATION
-- ---------------------------------------------------------------------------
create table roles (
  key text primary key check (key in ('super_admin','administrator','manager','receptionist','accountant','content_editor')),
  name text not null,
  description text not null default '',
  rank int not null
);

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text,
  preferred_language text not null default 'en' check (preferred_language in ('en','ta')),
  is_staff boolean not null default false,
  is_active boolean not null default true,
  mfa_required boolean not null default false,
  last_sign_in_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_email_key on profiles (lower(email));
create trigger profiles_updated before update on profiles for each row execute function set_updated_at();

create table user_roles (
  user_id uuid not null references profiles(id) on delete cascade,
  role_key text not null references roles(key),
  granted_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  primary key (user_id, role_key)
);

-- ---------------------------------------------------------------------------
-- PROPERTY
-- ---------------------------------------------------------------------------
create table rooms (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_en text not null,
  name_ta text not null default '',
  summary_en text not null default '',
  summary_ta text not null default '',
  description_en text not null default '',
  description_ta text not null default '',
  bed_configuration_en text not null default '',
  bed_configuration_ta text not null default '',
  max_adults int not null check (max_adults > 0),
  max_children int not null default 0 check (max_children >= 0),
  max_occupancy int not null check (max_occupancy > 0),
  base_occupancy int not null default 2 check (base_occupancy > 0),
  base_price_paise int not null check (base_price_paise > 0),
  extra_guest_price_paise int not null default 0 check (extra_guest_price_paise >= 0),
  amenities jsonb not null default '[]'::jsonb,
  size_sqft int,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  sort_order int not null default 0,
  is_demo boolean not null default false,
  data_source text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (max_occupancy >= base_occupancy)
);
create trigger rooms_updated before update on rooms for each row execute function set_updated_at();

create table room_images (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms(id) on delete cascade,
  url text not null,
  alt_en text not null default '',
  alt_ta text not null default '',
  sort_order int not null default 0,
  is_cover boolean not null default false,
  created_at timestamptz not null default now()
);
create index room_images_room_idx on room_images (room_id, sort_order);

-- Seasonal / special-date nightly rates. Highest priority wins on overlap.
create table room_rates (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms(id) on delete cascade,
  name text not null,
  starts_on date not null,
  ends_on date not null, -- exclusive
  price_paise int not null check (price_paise > 0),
  min_nights int not null default 1 check (min_nights >= 1),
  priority int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on > starts_on)
);
create index room_rates_lookup_idx on room_rates (room_id, starts_on, ends_on) where active;
create trigger room_rates_updated before update on room_rates for each row execute function set_updated_at();

-- Each physically bookable room. Bookings are allocated to a unit.
create table physical_room_units (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms(id) on delete restrict,
  code text not null unique,
  label text not null default '',
  status text not null default 'active' check (status in ('active','maintenance','retired')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index physical_room_units_room_idx on physical_room_units (room_id) where status = 'active';
create trigger physical_room_units_updated before update on physical_room_units for each row execute function set_updated_at();

create table room_blocks (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references physical_room_units(id) on delete cascade,
  starts_on date not null,
  ends_on date not null, -- exclusive
  kind text not null default 'other' check (kind in ('maintenance','owner_use','other')),
  reason text not null default '',
  created_by uuid references profiles(id),
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_on > starts_on)
);

-- ---------------------------------------------------------------------------
-- BOOKING
-- ---------------------------------------------------------------------------
create table guests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references profiles(id) on delete set null,
  full_name text not null,
  email text,
  phone text,
  city text,
  country text not null default 'India',
  preferred_language text not null default 'en' check (preferred_language in ('en','ta')),
  notes text not null default '',
  marketing_opt_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index guests_email_key on guests (lower(email)) where email is not null;
create index guests_phone_idx on guests (phone);
create trigger guests_updated before update on guests for each row execute function set_updated_at();

create table coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(code)),
  description text not null default '',
  kind text not null check (kind in ('percent','fixed')),
  value int not null check (value > 0),
  max_discount_paise int,
  min_nights int not null default 1,
  valid_from date,
  valid_to date,
  usage_limit int,
  used_count int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (kind <> 'percent' or value <= 100)
);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  guest_id uuid not null references guests(id) on delete restrict,
  room_id uuid not null references rooms(id) on delete restrict,
  unit_id uuid references physical_room_units(id) on delete restrict,
  check_in date not null,
  check_out date not null,
  nights int not null check (nights > 0),
  adults int not null check (adults > 0),
  children int not null default 0 check (children >= 0),
  status text not null check (status in ('pending_payment','requested','confirmed','checked_in','checked_out','cancelled','expired','no_show')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','partially_paid','paid','partially_refunded','refunded')),
  payment_mode text not null check (payment_mode in ('online_advance','online_full','pay_at_property','manual')),
  currency text not null default 'INR',
  subtotal_paise int not null check (subtotal_paise >= 0),
  discount_paise int not null default 0 check (discount_paise >= 0),
  tax_paise int not null default 0 check (tax_paise >= 0),
  total_paise int not null check (total_paise >= 0),
  amount_due_now_paise int not null default 0 check (amount_due_now_paise >= 0),
  amount_paid_paise int not null default 0 check (amount_paid_paise >= 0),
  amount_refunded_paise int not null default 0 check (amount_refunded_paise >= 0),
  price_breakdown jsonb not null default '{}'::jsonb,
  coupon_id uuid references coupons(id),
  special_requests text not null default '',
  source text not null default 'website' check (source in ('website','admin','walk_in','phone','whatsapp','ota')),
  access_token_hash text,
  hold_expires_at timestamptz,
  policies_accepted_at timestamptz,
  cancellation_reason text,
  cancelled_at timestamptz,
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  created_by uuid references profiles(id),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (check_out > check_in),
  check (nights = check_out - check_in)
);
create index bookings_dates_idx on bookings (check_in, check_out);
create index bookings_status_idx on bookings (status);
create index bookings_guest_idx on bookings (guest_id);
create index bookings_created_idx on bookings (created_at desc);
create index bookings_hold_idx on bookings (hold_expires_at) where status = 'pending_payment';
create trigger bookings_updated before update on bookings for each row execute function set_updated_at();

-- Occupancy ledger. The exclusion constraint is the hard guarantee that one
-- physical unit can never be held, booked or blocked twice for any night.
create table room_inventory (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references physical_room_units(id) on delete cascade,
  room_id uuid not null references rooms(id) on delete cascade,
  stay daterange not null,
  kind text not null check (kind in ('hold','booking','block')),
  booking_id uuid references bookings(id) on delete cascade,
  block_id uuid references room_blocks(id) on delete cascade,
  active boolean not null default true,
  hold_expires_at timestamptz,
  created_at timestamptz not null default now(),
  released_at timestamptz,
  check (not isempty(stay)),
  check ((kind = 'block') = (block_id is not null)),
  check (kind = 'block' or booking_id is not null),
  check (kind <> 'hold' or hold_expires_at is not null),
  constraint room_inventory_no_overlap exclude using gist (unit_id with =, stay with &&) where (active)
);
create index room_inventory_room_idx on room_inventory using gist (room_id, stay) where active;
create index room_inventory_booking_idx on room_inventory (booking_id);
create index room_inventory_hold_idx on room_inventory (hold_expires_at) where active and kind = 'hold';

create table booking_guests (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  full_name text not null,
  age_group text not null default 'adult' check (age_group in ('adult','child')),
  created_at timestamptz not null default now()
);

create table booking_status_history (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  from_status text,
  to_status text not null,
  changed_by uuid references profiles(id),
  note text not null default '',
  created_at timestamptz not null default now()
);
create index booking_status_history_booking_idx on booking_status_history (booking_id, created_at);

create table payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete restrict,
  provider text not null check (provider in ('razorpay','cash','upi_manual','bank_transfer','card_terminal')),
  purpose text not null check (purpose in ('advance','balance','full','other')),
  status text not null check (status in ('created','authorized','captured','failed','refunded','partially_refunded')),
  amount_paise int not null check (amount_paise > 0),
  amount_refunded_paise int not null default 0,
  currency text not null default 'INR',
  provider_order_id text unique,
  provider_payment_id text unique,
  method text,
  failure_reason text,
  raw jsonb,
  recorded_by uuid references profiles(id),
  captured_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payments_booking_idx on payments (booking_id);
create index payments_created_idx on payments (created_at desc);
create trigger payments_updated before update on payments for each row execute function set_updated_at();

create table refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references payments(id) on delete restrict,
  booking_id uuid not null references bookings(id) on delete restrict,
  amount_paise int not null check (amount_paise > 0),
  status text not null default 'pending' check (status in ('pending','processed','failed','manual')),
  provider_refund_id text unique,
  reason text not null default '',
  failure_reason text,
  created_by uuid references profiles(id),
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger refunds_updated before update on refunds for each row execute function set_updated_at();

create table webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  event_type text not null,
  payload jsonb not null,
  signature_valid boolean not null,
  processed_at timestamptz,
  processing_error text,
  received_at timestamptz not null default now(),
  unique (provider, event_id)
);

create sequence invoice_number_seq start 1001;
create table invoices (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete restrict,
  number text not null unique,
  issued_at timestamptz not null default now(),
  snapshot jsonb not null,
  voided_at timestamptz
);
create unique index invoices_one_active_per_booking on invoices (booking_id) where voided_at is null;

-- ---------------------------------------------------------------------------
-- SPIRITUAL TOURISM
-- ---------------------------------------------------------------------------
create table temples (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_en text not null,
  name_ta text not null default '',
  deity_en text not null default '',
  deity_ta text not null default '',
  category text not null default 'other' check (category in ('divya_desam','nava_tirupati','nava_kailayam','murugan','other')),
  circuits text[] not null default '{}',
  town text not null default '',
  district text not null default '',
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  coordinates_verified boolean not null default false,
  stated_distance_km numeric(6,1),
  stated_distance_source text,
  intro_en text not null default '',
  intro_ta text not null default '',
  history_en text not null default '',
  history_ta text not null default '',
  significance_en text not null default '',
  significance_ta text not null default '',
  travel_info_en text not null default '',
  travel_info_ta text not null default '',
  timings jsonb, -- [{label_en,label_ta,opens,closes}]
  timings_verified boolean not null default false,
  timings_verified_at timestamptz,
  cover_image_url text,
  cover_image_alt text not null default '',
  images jsonb not null default '[]'::jsonb,
  status text not null default 'draft' check (status in ('draft','pending_review','published','archived')),
  verification_status text not null default 'unverified' check (verification_status in ('unverified','verified','rejected')),
  verified_by uuid references profiles(id),
  verified_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'published' or verification_status = 'verified')
);
create index temples_status_idx on temples (status, category);
create trigger temples_updated before update on temples for each row execute function set_updated_at();

create table temple_sources (
  id uuid primary key default gen_random_uuid(),
  temple_id uuid not null references temples(id) on delete cascade,
  url text not null,
  title text not null default '',
  publisher text not null default '',
  is_official boolean not null default false,
  verified_on date,
  verified_by uuid references profiles(id),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table festivals (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  temple_id uuid references temples(id) on delete set null,
  name_en text not null,
  name_ta text not null default '',
  category text not null default 'temple_festival' check (category in ('temple_festival','brahmotsavam','garuda_sevai','ekadasi','car_festival','float_festival','seasonal','other')),
  starts_on date not null,
  ends_on date not null, -- inclusive last day of the festival
  timezone text not null default 'Asia/Kolkata',
  summary_en text not null default '',
  summary_ta text not null default '',
  description_en text not null default '',
  description_ta text not null default '',
  significance_en text not null default '',
  significance_ta text not null default '',
  celebration_en text not null default '',
  celebration_ta text not null default '',
  travel_guidance_en text not null default '',
  travel_guidance_ta text not null default '',
  official_announcement_url text,
  cover_image_url text,
  cover_image_alt text not null default '',
  status text not null default 'draft' check (status in ('draft','pending_review','published','archived')),
  verification_status text not null default 'unverified' check (verification_status in ('unverified','verified','rejected')),
  verified_by uuid references profiles(id),
  verified_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  check (status <> 'published' or verification_status = 'verified')
);
create index festivals_dates_idx on festivals (starts_on, ends_on) where status = 'published';
create index festivals_temple_idx on festivals (temple_id);
create trigger festivals_updated before update on festivals for each row execute function set_updated_at();

create table festival_sources (
  id uuid primary key default gen_random_uuid(),
  festival_id uuid not null references festivals(id) on delete cascade,
  url text not null,
  title text not null default '',
  publisher text not null default '',
  is_official boolean not null default false,
  verified_on date,
  verified_by uuid references profiles(id),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table pilgrimage_routes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_en text not null,
  name_ta text not null default '',
  description_en text not null default '',
  description_ta text not null default '',
  circuit text not null default '',
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger pilgrimage_routes_updated before update on pilgrimage_routes for each row execute function set_updated_at();

create table pilgrimage_stops (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references pilgrimage_routes(id) on delete cascade,
  temple_id uuid not null references temples(id) on delete cascade,
  position int not null,
  suggested_minutes int not null default 45,
  unique (route_id, position)
);

create table itineraries (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references profiles(id) on delete set null,
  share_token text not null unique,
  title text not null default '',
  travel_date date,
  travellers int not null default 1 check (travellers > 0),
  start_label text not null default '',
  start_lat double precision,
  start_lng double precision,
  transport_mode text not null default 'driving' check (transport_mode in ('driving','two_wheeler','walking')),
  available_hours numeric(4,1),
  preferences jsonb not null default '{}'::jsonb,
  summary jsonb not null default '{}'::jsonb,
  routing_provider text not null default 'none',
  created_at timestamptz not null default now()
);

create table itinerary_stops (
  id uuid primary key default gen_random_uuid(),
  itinerary_id uuid not null references itineraries(id) on delete cascade,
  temple_id uuid references temples(id) on delete set null,
  position int not null,
  label text not null default '',
  leg_distance_m int,
  leg_duration_s int,
  distance_kind text not null default 'unknown' check (distance_kind in ('routed','straight_line','stated','unknown')),
  visit_minutes int not null default 45,
  notes text not null default '',
  unique (itinerary_id, position)
);

create table saved_temples (
  profile_id uuid not null references profiles(id) on delete cascade,
  temple_id uuid not null references temples(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, temple_id)
);

-- ---------------------------------------------------------------------------
-- CONTENT
-- ---------------------------------------------------------------------------
create table article_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_en text not null,
  name_ta text not null default '',
  sort_order int not null default 0
);

create table articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category_id uuid references article_categories(id) on delete set null,
  status text not null default 'draft' check (status in ('draft','generated','pending_review','approved','scheduled','published','rejected','archived')),
  title_en text not null default '',
  title_ta text not null default '',
  excerpt_en text not null default '',
  excerpt_ta text not null default '',
  body_en text not null default '', -- markdown
  body_ta text not null default '',
  seo_title_en text not null default '',
  seo_title_ta text not null default '',
  meta_description_en text not null default '',
  meta_description_ta text not null default '',
  keywords text[] not null default '{}',
  cover_image_url text,
  cover_alt_en text not null default '',
  cover_alt_ta text not null default '',
  reading_minutes int not null default 1,
  temple_id uuid references temples(id) on delete set null,
  festival_id uuid references festivals(id) on delete set null,
  internal_link_suggestions jsonb not null default '[]'::jsonb,
  ai_generated boolean not null default false,
  tamil_reviewed boolean not null default false,
  review_notes text not null default '',
  author_id uuid references profiles(id),
  approved_by uuid references profiles(id),
  approved_at timestamptz,
  scheduled_for timestamptz,
  published_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'scheduled' or scheduled_for is not null),
  check (status not in ('published','scheduled','approved') or approved_at is not null),
  check (status <> 'published' or published_at is not null)
);
create index articles_public_idx on articles (published_at desc) where status = 'published';
create index articles_status_idx on articles (status, updated_at desc);
create trigger articles_updated before update on articles for each row execute function set_updated_at();

create table article_revisions (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references articles(id) on delete cascade,
  revision int not null,
  snapshot jsonb not null,
  change_note text not null default '',
  origin text not null default 'human' check (origin in ('human','ai')),
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  unique (article_id, revision)
);

create table article_sources (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references articles(id) on delete cascade,
  url text,
  title text not null,
  kind text not null default 'external' check (kind in ('external','temple_record','festival_record','property_record')),
  verified boolean not null default false,
  created_at timestamptz not null default now()
);

create table media_assets (
  id uuid primary key default gen_random_uuid(),
  bucket text not null,
  path text not null,
  public_url text,
  mime_type text not null,
  bytes int not null,
  width int,
  height int,
  alt_en text not null default '',
  alt_ta text not null default '',
  credit text not null default '',
  tags text[] not null default '{}',
  uploaded_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  unique (bucket, path)
);

create table ai_generations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('article','translation','concierge','insight')),
  model text not null,
  input jsonb not null,
  output jsonb,
  usage jsonb,
  status text not null check (status in ('succeeded','failed','refused')),
  error text,
  article_id uuid references articles(id) on delete set null,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- OPERATIONS
-- ---------------------------------------------------------------------------
create table notifications (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('email','whatsapp')),
  template text not null,
  recipient text not null,
  booking_id uuid references bookings(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued','sent','failed','not_configured')),
  attempts int not null default 0,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_status_idx on notifications (status, created_at);

create table notification_logs (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references notifications(id) on delete cascade,
  status text not null,
  provider_message_id text,
  response jsonb,
  created_at timestamptz not null default now()
);

create table housekeeping_tasks (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references physical_room_units(id) on delete cascade,
  booking_id uuid references bookings(id) on delete set null,
  kind text not null default 'turnover' check (kind in ('turnover','daily','deep_clean','inspection','other')),
  status text not null default 'open' check (status in ('open','in_progress','done','cancelled')),
  due_on date not null,
  assigned_to uuid references profiles(id),
  notes text not null default '',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index housekeeping_due_idx on housekeeping_tasks (due_on, status);
create trigger housekeeping_updated before update on housekeeping_tasks for each row execute function set_updated_at();

create table maintenance_requests (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references physical_room_units(id) on delete cascade,
  title text not null,
  description text not null default '',
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status text not null default 'open' check (status in ('open','in_progress','resolved','cancelled')),
  block_id uuid references room_blocks(id) on delete set null,
  reported_by uuid references profiles(id),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger maintenance_updated before update on maintenance_requests for each row execute function set_updated_at();

create table reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references bookings(id) on delete set null,
  guest_name text not null,
  rating smallint check (rating between 1 and 5),
  title text not null default '',
  body text not null,
  source text not null check (source in ('direct','google','airbnb','other')),
  source_url text,
  review_date date,
  verified boolean not null default false,
  status text not null default 'pending' check (status in ('pending','published','rejected')),
  published_at timestamptz,
  moderated_by uuid references profiles(id),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  check (status <> 'published' or verified)
);

create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references profiles(id) on delete set null,
  actor_email text,
  action text not null,
  entity_type text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  ip text,
  user_agent text,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on audit_logs (created_at desc);
create index audit_logs_entity_idx on audit_logs (entity_type, entity_id);

create table site_settings (
  key text primary key,
  value jsonb not null,
  description text not null default '',
  updated_by uuid references profiles(id),
  updated_at timestamptz not null default now()
);

create table admin_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  audience_roles text[] not null default '{}',
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create table contact_enquiries (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'general' check (kind in ('general','itinerary','festival','group')),
  name text not null,
  email text,
  phone text,
  message text not null default '',
  check_in date,
  check_out date,
  guests int,
  itinerary_id uuid references itineraries(id) on delete set null,
  status text not null default 'new' check (status in ('new','contacted','converted','closed')),
  created_at timestamptz not null default now()
);

create table support_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references profiles(id) on delete set null,
  booking_id uuid references bookings(id) on delete set null,
  kind text not null default 'general' check (kind in ('general','cancellation','special_request','invoice')),
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open','in_progress','resolved','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger support_requests_updated before update on support_requests for each row execute function set_updated_at();

-- First-party, cookieless analytics (no personal data stored).
create table analytics_events (
  id bigint generated always as identity primary key,
  event_type text not null check (event_type in ('page_view','room_view','availability_search','checkout_started','booking_created','payment_succeeded','payment_failed','article_view','temple_view','festival_view','concierge_message','planner_generated')),
  path text,
  session_id text,
  locale text,
  referrer_host text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  room_id uuid,
  temple_id uuid,
  festival_id uuid,
  article_id uuid,
  booking_id uuid,
  created_at timestamptz not null default now()
);
create index analytics_events_type_time_idx on analytics_events (event_type, created_at desc);

create table otp_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  purpose text not null check (purpose in ('booking_lookup')),
  code_hash text not null,
  attempts int not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index otp_codes_email_idx on otp_codes (lower(email), created_at desc);

create table rate_limits (
  bucket text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (bucket, window_start)
);
