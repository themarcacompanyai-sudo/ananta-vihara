import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireStaffPage, requireStaff } from "@/server/auth/session";
import { db, q, isUniqueViolation } from "@/server/db";
import {
  fields,
  copySchema as schema,
  blogProvider,
  generateBlog,
} from "@/server/ai/blog";
import { BlogDraftForm } from "@/components/admin/BlogDraftForm";
import { AppError } from "@/server/errors";
import { rateLimit } from "@/server/services/rate-limit";
import { headers } from "next/headers";
import { listArticleCategories } from "@/server/services/content";
import { readingMinutes } from "@/lib/domain/article-workflow";
import { Card } from "@/components/admin/ui";

const input = "block w-full rounded border border-stone/30 bg-white p-3";
async function draft(data: FormData) {
  "use server";
  const staff = await requireStaff("articles.manage");
  try {
    const get = (k: string, max: number) =>
      z.string().trim().min(1).max(max).parse(data.get(k));
    if (data.get("checked") !== "on")
      return { error: "Check the facts against official sources first." };
    const slug = z
      .string()
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      .parse(get("slug", 100));
    const topic = get("topic", 180),
      facts = get("facts", 12000),
      category = get("category", 100);
    const image = z
      .string()
      .trim()
      .max(600)
      .parse(data.get("image") ?? "");
    const urls = [...new Set(get("sources", 8000).split(/\s+/))];
    if (
      urls.length > 20 ||
      urls.some((u) => !z.url({ protocol: /^https$/ }).safeParse(u).success)
    )
      return { error: "Enter up to 20 HTTPS source URLs, one per line." };
    if (!(await listArticleCategories()).some((c) => c.slug === category))
      return { error: "Select an article category." };
    if ((await q("select id from articles where slug=$1", [slug])).length)
      return { error: "This URL is taken. Choose another slug." };
    const ai = data.get("mode") === "ai";
    let copy: Record<string, string> = Object.fromEntries(
      fields.map((k) => [k, k === "title_en" ? topic : ""]),
    );
    let links: string[] = [];
    if (ai) {
      await requireStaff("ai.generate");
      const provider = blogProvider();
      if (provider === "Claude Code · local") {
        const h = await headers();
        if (
          !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(h.get("host") ?? "") ||
          h.get("origin") !== "http://" + h.get("host")
        )
          return {
            error: "Open the local studio on localhost to use Claude Code.",
          };
      }
      await rateLimit("blog:" + staff.id, 10, 3600);
      ({ copy, links } = await generateBlog({ topic, facts, category, image }));
    }
    await (
      await db()
    ).transaction(async (tx) => {
      const [row] = await tx.query<{ id: string }>(
        `insert into articles(slug,category_id,author_id,review_notes,ai_generated,status,internal_link_suggestions,${fields.join(",")}) values ($1,(select id from article_categories where slug=$2),$3,$4,$5,$6,$7,${fields.map((_, i) => "$" + (8 + i))}) returning id`,
        [
          slug,
          category,
          staff.id,
          image ? facts + "\n\nCover image: " + image : facts,
          ai,
          ai ? "generated" : "draft",
          JSON.stringify(links),
          ...fields.map((k) => copy[k]),
        ],
      );
      for (const url of urls)
        await tx.query(
          "insert into article_sources(article_id,title,url) values ($1,$2,$2)",
          [row.id, url],
        );
    });
    revalidatePath("/admin", "layout");
    return { slug };
  } catch (e) {
    if (isUniqueViolation(e)) return { error: "This URL is already in use." };
    if (e instanceof AppError) return { error: e.message };
    if (e instanceof z.ZodError)
      return { error: "Check your topic, URL slug and verified notes." };
    return { error: "Could not save your draft. Your notes have been kept." };
  }
}
async function review(data: FormData) {
  "use server";
  const action = z
    .enum(["submit", "approve", "publish", "reject", "withdraw"])
    .parse(data.get("action"));
  const staff = await requireStaff(
    action === "submit"
      ? "articles.manage"
      : action === "approve" || action === "reject"
        ? "articles.approve"
        : "articles.publish",
  );
  const id = z.uuid().parse(data.get("id"));
  await (
    await db()
  ).transaction(async (tx) => {
    const [row] = await tx.query<{ status: string }>(
      `select status from articles where id=$1 and updated_at::text=$2 and not is_demo for update`,
      [id, data.get("version")],
    );
    if (!row) throw Error("Reload before reviewing a changed draft");
    if (
      action === "submit" &&
      ["draft", "generated", "rejected"].includes(row.status)
    ) {
      const copy = schema.parse(Object.fromEntries(data));
      await tx.query(
        `update articles set status='pending_review',reading_minutes=$2,${fields.map((k, i) => k + "=$" + (i + 3))} where id=$1`,
        [id, readingMinutes(copy.body_en), ...fields.map((k) => copy[k])],
      );
    } else if (
      action === "approve" &&
      row.status === "pending_review" &&
      data.has("verified")
    ) {
      const sources = await tx.query(
        "update article_sources set verified=true where article_id=$1 and url like 'https://%' returning id",
        [id],
      );
      if (!sources.length) throw Error("A verified source is required");
      await tx.query(
        "update articles set status='approved',approved_by=$2,approved_at=now(),tamil_reviewed=true where id=$1",
        [id, staff.id],
      );
    } else if (action === "publish" && row.status === "approved") {
      await tx.query(
        "update articles set status='published',published_at=now() where id=$1 and approved_by is not null and exists(select 1 from article_sources where article_id=$1 and verified)",
        [id],
      );
    } else if (
      (action === "reject" &&
        ["pending_review", "approved"].includes(row.status)) ||
      (action === "withdraw" && row.status === "published")
    ) {
      await tx.query(
        "update articles set status='rejected',approved_by=null,approved_at=null,tamil_reviewed=false where id=$1",
        [id],
      );
      await tx.query(
        "update article_sources set verified=false where article_id=$1",
        [id],
      );
    } else throw Error("Invalid review step");
  });
  revalidatePath("/admin", "layout");
}
export default async function Studio() {
  const staff = await requireStaffPage("articles.manage");
  const categories = await listArticleCategories();
  const rows = await q<
    Record<(typeof fields)[number], string> & {
      id: string;
      version: string;
      status: string;
      review_notes: string;
      slug: string;
      urls: string[];
      internal_link_suggestions: string[];
    }
  >(
    "select a.*,updated_at::text version,array(select url from article_sources where article_id=a.id) urls from articles a where not a.is_demo order by updated_at desc",
  );
  return (
    <div className="space-y-6">
      <h1 className="font-display text-4xl">Editorial studio</h1>
      <Card title="New article">
        <BlogDraftForm
          categories={categories}
          canGenerate={staff.permissions.has("ai.generate")}
          provider={blogProvider()}
          action={draft}
        />
      </Card>
      {rows.map((r) => {
        const edit = ["draft", "generated", "rejected"].includes(r.status);
        return (
          <Card key={r.id + r.version}>
            <details id={"article-" + r.slug}>
              <summary className="cursor-pointer">
                {r.status.replaceAll("_", " ")} · {r.title_en || r.slug}
              </summary>
              <form action={review} className="mt-4 grid gap-3">
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="version" value={r.version} />
                <p className="whitespace-pre-wrap">{r.review_notes}</p>
                {r.urls.map((u) => (
                  <p className="break-all" key={u}>
                    {u}
                  </p>
                ))}
                {r.internal_link_suggestions.length > 0 && (
                  <div className="flex flex-wrap gap-3 text-sm">
                    Suggested links{" "}
                    {r.internal_link_suggestions.map((href) => (
                      <code className="rounded bg-cream px-2" key={href}>
                        {href}
                      </code>
                    ))}
                  </div>
                )}
                {fields.map((k) => (
                  <label key={k}>
                    {k.replaceAll("_", " ")}
                    <textarea
                      className={input}
                      rows={k.startsWith("body") ? 12 : 2}
                      name={k}
                      required={!k.startsWith("cover_alt")}
                      readOnly={!edit}
                      defaultValue={r[k]}
                    />
                  </label>
                ))}
                {r.status === "pending_review" && (
                  <label>
                    <input required type="checkbox" name="verified" /> I
                    verified every claim, link and source and reviewed both
                    languages.
                  </label>
                )}
                {(edit
                  ? ["submit"]
                  : r.status === "pending_review"
                    ? ["approve", "reject"]
                    : r.status === "approved"
                      ? ["publish", "reject"]
                      : r.status === "published"
                        ? ["withdraw"]
                        : []
                )
                  .filter(
                    (a) =>
                      a === "submit" ||
                      staff.permissions.has(
                        a === "withdraw" || a === "publish"
                          ? "articles.publish"
                          : "articles.approve",
                      ),
                  )
                  .map((a) => (
                    <button
                      className="btn btn-forest"
                      key={a}
                      name="action"
                      value={a}
                      formNoValidate={["reject", "withdraw"].includes(a)}
                    >
                      {a}
                    </button>
                  ))}
              </form>
            </details>
          </Card>
        );
      })}
    </div>
  );
}
