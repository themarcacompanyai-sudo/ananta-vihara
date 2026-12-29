-- WhatsApp Business (Meta Cloud API): message templates and their approval, and messages to and from guests.
create table whatsapp_templates (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  name text not null,
  language text not null default 'en',
  -- The wording in Meta's form, with {{name}}-style words.
  body text not null,
  status text not null default 'PENDING',
  category text not null default 'UTILITY',
  reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (name, language)
);
create trigger whatsapp_templates_updated before update on whatsapp_templates for each row execute function set_updated_at();
alter table whatsapp_templates enable row level security;

create table whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  wa_id text not null unique,
  -- The other person's number with country code, digits only.
  contact text not null,
  contact_name text not null default '',
  direction text not null check (direction in ('in','out')),
  kind text not null default 'text',
  body text not null default '',
  media_id text,
  status text not null default 'sent' check (status in ('received','sent','delivered','read','failed')),
  error text not null default '',
  booking_id uuid references bookings(id) on delete set null,
  activity_id uuid references booking_activity(id) on delete set null,
  sent_by uuid references profiles(id) on delete set null,
  sent_at timestamptz not null default now(),
  seen_at timestamptz
);
create index whatsapp_messages_contact_idx on whatsapp_messages (contact, sent_at desc);
create index whatsapp_messages_recent_idx on whatsapp_messages (sent_at desc);
create index whatsapp_messages_new_idx on whatsapp_messages (contact) where direction = 'in' and seen_at is null;
create index whatsapp_messages_activity_idx on whatsapp_messages (activity_id) where activity_id is not null;
alter table whatsapp_messages enable row level security;

insert into site_settings (key, value, description) values
  ('whatsapp', '{"alerts":{"on":false,"phones":[]}}'::jsonb, 'WhatsApp Business: which staff numbers hear about new booking requests.')
on conflict (key) do nothing;
