import { connection } from "next/server";
import { requireStaffPage } from "@/server/auth/session";
import { seoBoard } from "@/server/console/seo";
import { SeoPanel } from "@/components/avx/SeoPanel";

export const metadata = { title: "SEO & AI blog" };

export default async function SeoPage() {
  const staff = await requireStaffPage("seo.manage");
  await connection();
  const has = (p: "articles.manage" | "articles.approve" | "articles.publish" | "ai.generate") => staff.permissions.has(p);
  return <SeoPanel b={await seoBoard()} can={{ write: has("articles.manage"), generate: has("ai.generate") && has("articles.manage"), approve: has("articles.approve"), publish: has("articles.publish") }} />;
}
