import type { Permission } from "@/lib/domain/rbac";
import type { IconName } from "@/components/avx/Icon";

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  permission: Permission;
  group: string;
  /** Which count from consoleBadges() to show beside it. */
  badge?: BadgeKey;
}

export type BadgeKey = "bookings" | "housekeeping" | "seo" | "social" | "leads" | "whatsapp";
export type Badges = Record<BadgeKey, number>;

/** The approved console menu. People without access see these greyed out. */
export const CONSOLE_NAV: NavItem[] = [
  { group: "Overview", href: "/admin", label: "Business analytics", icon: "chart", permission: "analytics.view" },
  { group: "Operations", href: "/admin/reservations", label: "Bookings", icon: "book", permission: "bookings.view", badge: "bookings" },
  { group: "Operations", href: "/admin/calendar", label: "Calendar", icon: "cal", permission: "calendar.view" },
  { group: "Operations", href: "/admin/accommodation", label: "Rooms & pricing", icon: "bed", permission: "rooms.manage" },
  { group: "Operations", href: "/admin/guests", label: "Guests", icon: "users", permission: "guests.view" },
  { group: "Operations", href: "/admin/payments", label: "Payments", icon: "card", permission: "payments.view" },
  { group: "Operations", href: "/admin/automations", label: "Automations", icon: "bolt", permission: "automations.manage" },
  { group: "Operations", href: "/admin/housekeeping", label: "Housekeeping", icon: "broom", permission: "housekeeping.manage", badge: "housekeeping" },
  { group: "Growth", href: "/admin/seo", label: "SEO & AI blog", icon: "spark", permission: "seo.manage", badge: "seo" },
  { group: "Growth", href: "/admin/website", label: "Website content", icon: "edit", permission: "website.manage" },
  { group: "Growth", href: "/admin/content-calendar", label: "Content calendar", icon: "grid", permission: "social.manage", badge: "social" },
  { group: "Growth", href: "/admin/planner", label: "Journey planner", icon: "map", permission: "planner.manage" },
  { group: "Ads", href: "/admin/ads", label: "All ads", icon: "chart", permission: "ads.view" },
  { group: "Ads", href: "/admin/ads/meta", label: "Meta Ads", icon: "meta", permission: "ads.meta" },
  { group: "Ads", href: "/admin/ads/google", label: "Google Ads", icon: "google", permission: "ads.google" },
  { group: "Ads", href: "/admin/leads", label: "Leads pipeline", icon: "funnel", permission: "leads.manage", badge: "leads" },
  { group: "Admin", href: "/admin/staff", label: "Staff & roles", icon: "shield", permission: "staff.manage" },
  { group: "Admin", href: "/admin/audit", label: "Audit log", icon: "log", permission: "audit.view" },
  { group: "Admin", href: "/admin/settings", label: "Settings", icon: "gear", permission: "settings.manage" },
];

/** Tools the site already had that the design doesn't show. Hidden from people without access. */
export const MORE_NAV: NavItem[] = [
  { group: "Messages", href: "/admin/whatsapp", label: "WhatsApp", icon: "wa", permission: "automations.manage", badge: "whatsapp" },
  { group: "Pictures & ad", href: "/admin/pictures", label: "Website pictures", icon: "upload", permission: "website.manage" },
  { group: "Pictures & ad", href: "/admin/home-ad", label: "Homepage ad", icon: "star", permission: "website.manage" },
  { group: "More tools", href: "/admin/today", label: "Today", icon: "home", permission: "dashboard.view" },
  { group: "More tools", href: "/admin/inventory", label: "Room inventory", icon: "bed", permission: "rooms.view" },
  { group: "More tools", href: "/admin/temples", label: "Temples", icon: "temple", permission: "temples.manage" },
  { group: "More tools", href: "/admin/festivals", label: "Festivals", icon: "star", permission: "festivals.manage" },
  { group: "More tools", href: "/admin/articles", label: "Articles", icon: "edit", permission: "articles.manage" },
  { group: "More tools", href: "/admin/ai-studio", label: "AI Blog Studio", icon: "spark", permission: "ai.generate" },
  { group: "More tools", href: "/admin/editorial-calendar", label: "Editorial calendar", icon: "cal", permission: "articles.manage" },
  { group: "More tools", href: "/admin/circuits", label: "Temple circuits", icon: "map", permission: "planner.manage" },
  { group: "More tools", href: "/admin/media", label: "Media library", icon: "upload", permission: "media.manage" },
  { group: "More tools", href: "/admin/cinematic", label: "Cinematic Media Studio", icon: "play", permission: "cinematic.manage" },
  { group: "More tools", href: "/admin/reviews", label: "Reviews", icon: "star", permission: "reviews.manage" },
  { group: "More tools", href: "/admin/insights", label: "Finance reports", icon: "rupee", permission: "analytics.view" },
  { group: "More tools", href: "/admin/analytics", label: "Search & content", icon: "search", permission: "analytics.view" },
  { group: "More tools", href: "/admin/notifications", label: "Notifications", icon: "bell", permission: "notifications.view" },
];

export const ADMIN_NAV: NavItem[] = [...CONSOLE_NAV, ...MORE_NAV];

/** The first page these permissions can open. `denied` is explained to the person on arrival. */
export function homeFor(permissions: ReadonlySet<Permission>, denied?: string): string {
  const first = ADMIN_NAV.find((i) => permissions.has(i.permission) && i.permission !== denied)?.href ?? "/admin/no-access";
  return denied && first !== "/admin/no-access" ? `${first}?denied=${encodeURIComponent(denied)}` : first;
}
