import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { createReview, listReviews, reviewSchema } from "@/server/services/admin-extras";

export const GET = adminRoute("reviews.manage", async () => ok(await listReviews()), { write: false });
export const POST = adminRoute("reviews.manage", async (req, { actor }) => ok(await createReview(await body(req, reviewSchema), actor), { status: 201 }));
