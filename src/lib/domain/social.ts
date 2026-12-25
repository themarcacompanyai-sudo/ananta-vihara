/** The content calendar's fixed lists, from the approved design. */
export const SOCIAL_STAGES = ["Idea", "Brief", "In production", "Ready for review", "Changes needed", "Approved", "Scheduled", "Posted"] as const;
export type SocialStage = (typeof SOCIAL_STAGES)[number];
export const SOCIAL_TYPES = ["Poster", "Reel", "Carousel", "Story"] as const;
export const SOCIAL_PLATFORMS = ["Instagram", "Facebook", "YouTube Shorts", "Google Business Profile", "WhatsApp status"] as const;
/** Roles work can be given to, beside the people with a staff login. */
export const SOCIAL_ROLES = ["Designer (TMC)", "Video editor (TMC)", "Social media manager (TMC)", "Front desk (Ananta)"] as const;

/** Only an approver may move work into these stages. Scheduling and posting need an approved item. */
export function stageProblem(from: SocialStage, to: SocialStage, canApprove: boolean): string | null {
  if (from === to) return null;
  if (to === "Approved" || to === "Changes needed") return canApprove ? null : "Only Super admin or Manager can approve.";
  if ((to === "Scheduled" || to === "Posted") && !["Approved", "Scheduled", "Posted"].includes(from)) return "Approve it first, then schedule or post it.";
  return null;
}
