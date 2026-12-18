export const ARTICLE_STATUSES = [
  "draft",
  "generated",
  "pending_review",
  "approved",
  "scheduled",
  "published",
  "rejected",
  "archived",
] as const;
export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];

export type ArticleAction =
  | "submit"
  | "approve"
  | "reject"
  | "schedule"
  | "publish"
  | "unpublish"
  | "archive"
  | "reopen";

/**
 * Editorial workflow: DRAFT → GENERATED → PENDING REVIEW → APPROVED → SCHEDULED → PUBLISHED.
 * Nothing reaches "published" without passing through "approved".
 */
const table: Record<ArticleAction, { from: ArticleStatus[]; to: ArticleStatus }> = {
  submit: { from: ["draft", "generated", "rejected"], to: "pending_review" },
  approve: { from: ["pending_review"], to: "approved" },
  reject: { from: ["pending_review", "approved", "scheduled"], to: "rejected" },
  schedule: { from: ["approved"], to: "scheduled" },
  publish: { from: ["approved", "scheduled"], to: "published" },
  unpublish: { from: ["published"], to: "approved" },
  archive: { from: ["draft", "generated", "rejected", "approved", "published", "scheduled"], to: "archived" },
  reopen: { from: ["archived", "rejected", "approved"], to: "draft" },
};

export function articleTransition(from: ArticleStatus, action: ArticleAction): ArticleStatus | null {
  const t = table[action];
  return t.from.includes(from) ? t.to : null;
}

export function availableActions(from: ArticleStatus): ArticleAction[] {
  return (Object.keys(table) as ArticleAction[]).filter((a) => table[a].from.includes(from));
}

/** Editing content after approval sends it back for review. */
export function statusAfterEdit(from: ArticleStatus): ArticleStatus {
  return from === "approved" || from === "scheduled" ? "pending_review" : from === "published" ? "published" : from;
}

export function readingMinutes(markdown: string): number {
  const words = markdown.replace(/[#*_>`\-\[\]()]/g, " ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
