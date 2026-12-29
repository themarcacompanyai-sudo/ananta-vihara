import "server-only";
import type { Permission } from "@/lib/domain/rbac";
import type { Badges } from "@/components/admin/nav";
import { q1 } from "../db";

/** The counts beside the menu items. Someone without access to a module gets 0 for it. */
export async function consoleBadges(permissions: ReadonlySet<Permission>): Promise<Badges> {
  const row = await q1<Badges>(
    `select (select count(*)::int from bookings where status = 'requested') as bookings,
            (select count(*)::int from housekeeping_tasks where status = 'open') as housekeeping,
            (select count(*)::int from articles where status in ('generated','pending_review')) as seo,
            (select count(*)::int from content_items where status = 'Ready for review') as social,
            (select count(*)::int from leads where stage = 'new') as leads,
            (select count(distinct contact)::int from whatsapp_messages where direction = 'in' and seen_at is null) as whatsapp`,
  );
  const show = (p: Permission, n = 0) => (permissions.has(p) ? n : 0);
  return {
    bookings: show("bookings.view", row?.bookings),
    housekeeping: show("housekeeping.manage", row?.housekeeping),
    seo: show("seo.manage", row?.seo),
    social: show("social.manage", row?.social),
    leads: show("leads.manage", row?.leads),
    whatsapp: show("automations.manage", row?.whatsapp),
  };
}
