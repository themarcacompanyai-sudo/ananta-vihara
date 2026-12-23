import Link from "next/link";
import { requireStaffPage } from "@/server/auth/session";
import { integrations } from "@/server/env";
import { geminiModel } from "@/server/ai/gemini";
import { studioContext } from "@/server/services/blog-studio";
import { PageHeader } from "@/components/admin/ui";
import { BlogStudio } from "@/components/admin/BlogStudio";

export const metadata = { title: "AI Blog Studio" };

export default async function AiBlogStudioPage() {
  const staff = await requireStaffPage("ai.generate");
  const { categories, titles } = await studioContext();
  return (
    <>
      <PageHeader
        eyebrow="Spiritual tourism"
        title="AI Blog Studio"
        actions={
          <Link href="/admin/articles" className="adm-btn adm-btn-secondary">
            Editorial studio
          </Link>
        }
      >
        Research, outline and draft journal articles with Google Gemini. Drafts are saved for review only: an approver verifies every fact and source before
        anything is published or scheduled.
      </PageHeader>
      <BlogStudio
        categories={categories}
        titles={titles}
        configured={integrations.gemini()}
        model={geminiModel()}
        canSave={staff.permissions.has("articles.manage")}
      />
    </>
  );
}
