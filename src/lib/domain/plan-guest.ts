import { z } from "zod";

/** Who a journey is planned for. All three are needed before a plan is made on the website. */
export const planGuestSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(120),
  phone: z.string().trim().max(20).regex(/^\+?[0-9 ()-]+$/, "Please enter a valid mobile number")
    .refine((p) => { const n = p.replace(/\D/g, "").length; return n >= 10 && n <= 15; }, "Please enter a valid mobile number"),
  email: z.string().trim().toLowerCase().max(200).pipe(z.email("Please enter a valid email address")),
}, { error: "Please enter your name, mobile number and email" });
export type PlanGuest = z.infer<typeof planGuestSchema>;

/** The first detail that is missing or can't be right. */
export function guestProblem(g: PlanGuest): keyof PlanGuest | null {
  const r = planGuestSchema.safeParse(g);
  return r.success ? null : ((r.error.issues[0].path[0] as keyof PlanGuest) ?? "name");
}
