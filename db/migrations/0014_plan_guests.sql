-- Who a journey was planned for. Asked on the website before planning; staff tests leave it empty.
alter table planner_plans
  add column guest_name text not null default '',
  add column guest_phone text not null default '',
  add column guest_email text not null default '';
