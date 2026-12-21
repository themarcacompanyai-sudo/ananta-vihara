import type { Permission } from "@/lib/domain/rbac";

export interface NavItem {
  href: string;
  label: string;
  icon: string;
  permission: Permission;
  group: string;
}

export const ADMIN_NAV: NavItem[] = [
  { group: "Operations", href: "/admin", label: "Overview", icon: "LayoutDashboard", permission: "dashboard.view" },
  { group: "Operations", href: "/admin/reservations", label: "Reservations", icon: "BookOpenCheck", permission: "bookings.view" },
  { group: "Operations", href: "/admin/calendar", label: "Booking Calendar", icon: "CalendarRange", permission: "bookings.view" },
  { group: "Operations", href: "/admin/accommodation", label: "Accommodation", icon: "BedDouble", permission: "rooms.view" },
  { group: "Operations", href: "/admin/inventory", label: "Room Inventory", icon: "KeyRound", permission: "rooms.view" },
  { group: "Operations", href: "/admin/guests", label: "Guests", icon: "Users", permission: "guests.view" },
  { group: "Operations", href: "/admin/payments", label: "Payments", icon: "IndianRupee", permission: "payments.view" },
  { group: "Operations", href: "/admin/housekeeping", label: "Housekeeping", icon: "Sparkles", permission: "housekeeping.manage" },
  { group: "Spiritual tourism", href: "/admin/temples", label: "Temples", icon: "Landmark", permission: "temples.manage" },
  { group: "Spiritual tourism", href: "/admin/festivals", label: "Festival Calendar", icon: "CalendarHeart", permission: "festivals.manage" },
  { group: "Spiritual tourism", href: "/admin/ai-studio", label: "AI Travel Studio", icon: "Wand2", permission: "ai.generate" },
  { group: "Spiritual tourism", href: "/admin/articles", label: "Articles", icon: "Newspaper", permission: "articles.manage" },
  { group: "Spiritual tourism", href: "/admin/content-calendar", label: "Content Calendar", icon: "CalendarDays", permission: "articles.manage" },
  { group: "Spiritual tourism", href: "/admin/media", label: "Media Library", icon: "Images", permission: "media.manage" },
  { group: "Spiritual tourism", href: "/admin/cinematic", label: "Cinematic Media Studio", icon: "Clapperboard", permission: "cinematic.manage" },
  { group: "Spiritual tourism", href: "/admin/planner", label: "Journey Planner", icon: "Route", permission: "planner.manage" },
  { group: "Spiritual tourism", href: "/admin/reviews", label: "Reviews", icon: "MessageSquareQuote", permission: "reviews.manage" },
  { group: "Business", href: "/admin/insights", label: "Business Analytics", icon: "BarChart3", permission: "analytics.view" },
  { group: "Business", href: "/admin/analytics", label: "Search & content", icon: "LineChart", permission: "analytics.view" },
  { group: "Business", href: "/admin/staff", label: "Staff & Permissions", icon: "ShieldCheck", permission: "staff.manage" },
  { group: "Business", href: "/admin/notifications", label: "Notifications", icon: "Bell", permission: "notifications.view" },
  { group: "Business", href: "/admin/settings", label: "Website Settings", icon: "Settings2", permission: "settings.manage" },
  { group: "Business", href: "/admin/audit", label: "Audit Logs", icon: "ScrollText", permission: "audit.view" },
];
