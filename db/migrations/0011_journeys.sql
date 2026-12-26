-- The animated journey: roads measured by the routing engine are kept so each is asked for once,
-- and a plan carries its map, a private share link, and the guest account it was saved to.

create table road_legs (
  -- "lat,lng>lat,lng" to four decimals, smaller end first.
  key text primary key,
  provider text not null,
  distance_m int not null check (distance_m >= 0),
  duration_s int not null check (duration_s >= 0),
  -- Encoded polyline. © OpenStreetMap contributors, ODbL.
  line text not null,
  created_at timestamptz not null default now()
);
alter table road_legs enable row level security;

alter table planner_plans
  add column share_token text unique,
  add column profile_id uuid references profiles(id) on delete set null,
  add column journey jsonb;
create index planner_plans_profile_idx on planner_plans (profile_id, created_at desc) where profile_id is not null;
