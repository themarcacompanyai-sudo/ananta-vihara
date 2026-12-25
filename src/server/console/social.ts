import "server-only";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { isUniqueViolation, q, q1 } from "../db";
import { AppError, forbidden, notConfigured, notFound } from "../errors";
import { env, integrations } from "../env";
import { audit } from "../services/audit";
import { action, type ConsoleContext } from "./action";
import { isIsoDate } from "@/lib/dates";
import { SOCIAL_PLATFORMS, SOCIAL_STAGES, SOCIAL_TYPES, stageProblem, type SocialStage } from "@/lib/domain/social";

const BUCKET = "social-drafts";
const MAX = 50 * 1024 * 1024;
const MIME: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" };
const storage = () => createClient(env().NEXT_PUBLIC_SUPABASE_URL!, env().SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } }).storage;

let ready = false;
async function ensureBucket() {
  if (ready) return;
  const { data } = await storage().getBucket(BUCKET);
  if (!data) {
    const { error } = await storage().createBucket(BUCKET, { public: false, fileSizeLimit: MAX, allowedMimeTypes: Object.keys(MIME) });
    if (error && !/exist/i.test(error.message)) throw new AppError("upload_failed", "Storage for posters and videos could not be set up.", 502);
  }
  ready = true;
}

export interface SocialItem {
  id: string; title: string; on: string; time: string; platform: string; type: string; assignee: string; status: SocialStage; brief: string; caption: string; hashtags: string; link: string;
  mime: string; url: string; comments: { id: string; who: string; body: string; kind: "note" | "approve" | "changes"; at: string }[];
}

/** Everything the calendar shows for a month, plus all work that isn't finished. */
export async function socialBoard(from: string, to: string) {
  const rows = await q<Omit<SocialItem, "url" | "comments"> & { path: string }>(
    `select id, title, post_on::text as on, to_char(post_time, 'HH24:MI') as time, platform, content_type as type, assignee, status, brief, caption, hashtags, post_link as link, media_mime as mime, media_url as path
       from content_items where post_on between $1 and $2 or status <> 'Posted' or post_on > current_date - 60 order by post_on, post_time limit 600`, [from, to]);
  const comments = rows.length
    ? await q<{ id: string; item_id: string; who: string; body: string; kind: "note" | "approve" | "changes"; at: Date }>(
        `select c.id, c.item_id, coalesce(nullif(p.full_name,''), p.email, 'Staff') as who, c.body, c.kind, c.created_at as at from content_comments c left join profiles p on p.id = c.created_by where c.item_id = any($1::uuid[]) order by c.created_at`, [rows.map((r) => r.id)])
    : [];
  const urls = new Map<string, string>();
  const paths = rows.map((r) => r.path).filter(Boolean);
  if (paths.length && integrations.storage()) {
    // Drafts are private, so each page load gets links that work for two hours.
    const { data } = await storage().from(BUCKET).createSignedUrls(paths, 7200);
    for (const d of data ?? []) if (d.path && d.signedUrl) urls.set(d.path, d.signedUrl);
  }
  const keyDates = await q<{ id: string | null; day: string; title: string }>(
    `select id, day::text, title from content_key_dates where day between $1 and $2
      union all select null, starts_on::text, name_en from festivals where status = 'published' and verification_status = 'verified' and not is_demo and starts_on between $1 and $2 order by 2`, [from, to]);
  const blogs = await q<{ id: string; day: string; title: string }>(
    `select id, to_char(coalesce(scheduled_for, published_at) at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as day, title_en as title from articles
      where not is_demo and status in ('scheduled','published') and (coalesce(scheduled_for, published_at) at time zone 'Asia/Kolkata')::date between $1 and $2 order by 2`, [from, to]);
  const people = await q<{ name: string }>(`select distinct coalesce(nullif(full_name,''), email) as name from profiles where is_staff and is_active order by 1`);
  return {
    items: rows.map(({ path, ...r }) => ({ ...r, url: urls.get(path) ?? "", comments: comments.filter((c) => c.item_id === r.id).map((c) => ({ id: c.id, who: c.who, body: c.body, kind: c.kind, at: new Date(c.at).toISOString() })) })) as SocialItem[],
    keyDates, blogs, people: people.map((p) => p.name),
  };
}
export type SocialBoard = Awaited<ReturnType<typeof socialBoard>>;

const id = z.object({ id: z.string().uuid() });
const date = z.string().refine(isIsoDate, "Choose a date");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a time");
const base = { title: z.string().trim().min(2, "Add a title").max(160), on: date, time, platform: z.enum(SOCIAL_PLATFORMS), type: z.enum(SOCIAL_TYPES), assignee: z.string().trim().max(120).default("") };

const item = async (itemId: string) => {
  const r = await q1<{ title: string; status: SocialStage; media_url: string }>(`select title, status, media_url from content_items where id = $1`, [itemId]);
  if (!r) throw notFound("Content item");
  return r;
};
const approver = ({ staff }: ConsoleContext) => staff.permissions.has("content.approve");
const say = (itemId: string, kind: "note" | "approve" | "changes", body: string, by: string | null) => q(`insert into content_comments (item_id, kind, body, created_by) values ($1,$2,$3,$4)`, [itemId, kind, body, by]);
const removeFile = async (path: string) => {
  if (path && integrations.storage()) await storage().from(BUCKET).remove([path]);
};

async function move(itemId: string, to: SocialStage, ctx: ConsoleContext) {
  const c = await item(itemId);
  const problem = stageProblem(c.status, to, approver(ctx));
  if (problem) throw new AppError("stage", problem, 409);
  if (c.status === to) return;
  const r = await q(`update content_items set status = $2, approved_by = case when $2 = 'Approved' then $3::uuid when $2 in ('Scheduled','Posted') then approved_by end, approved_at = case when $2 = 'Approved' then now() when $2 in ('Scheduled','Posted') then approved_at end where id = $1 and status = $4 returning id`, [itemId, to, ctx.actor.id, c.status]);
  if (!r.length) throw new AppError("changed", "Someone else just moved this. The board has been refreshed.", 409);
  await audit(ctx.actor, "social.moved", "content_item", itemId, { before: { title: c.title, status: c.status }, after: { title: c.title, status: to } });
}

export const socialActions = {
  "social.add": action("social.manage", z.object(base), async (i, { actor }) => {
    const r = await q1<{ id: string }>(`insert into content_items (title, post_on, post_time, platform, content_type, assignee, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [i.title, i.on, i.time, i.platform, i.type, i.assignee, actor.id]);
    await audit(actor, "social.added", "content_item", r!.id, { after: { title: i.title, on: i.on, platform: i.platform } });
    return r;
  }),
  "social.save": action("social.manage", id.extend({ ...base, status: z.enum(SOCIAL_STAGES), brief: z.string().trim().max(5000), caption: z.string().trim().max(5000), hashtags: z.string().trim().max(600), link: z.union([z.literal(""), z.url({ protocol: /^https$/, error: "Paste the full https:// link to the post" })]) }), async (i, ctx) => {
    await move(i.id, i.status, ctx);
    await q(`update content_items set title=$2, post_on=$3, post_time=$4, platform=$5, content_type=$6, assignee=$7, brief=$8, caption=$9, hashtags=$10, post_link=$11 where id=$1`, [i.id, i.title, i.on, i.time, i.platform, i.type, i.assignee, i.brief, i.caption, i.hashtags, i.link]);
    await audit(ctx.actor, "social.edited", "content_item", i.id, { after: { title: i.title, on: i.on } });
  }),
  "social.move": action("social.manage", id.extend({ status: z.enum(SOCIAL_STAGES) }), async (i, ctx) => move(i.id, i.status, ctx)),
  "social.approve": action("content.approve", id.extend({ text: z.string().trim().max(2000).default("") }), async (i, ctx) => {
    await move(i.id, "Approved", ctx);
    await say(i.id, "approve", i.text || "Approved", ctx.actor.id);
  }),
  "social.changes": action("content.approve", id.extend({ text: z.string().trim().min(1, "Write what needs to change first").max(2000) }), async (i, ctx) => {
    await move(i.id, "Changes needed", ctx);
    await say(i.id, "changes", i.text, ctx.actor.id);
  }),
  "social.comment": action("social.manage", id.extend({ text: z.string().trim().min(1, "Write a comment first").max(2000) }), async (i, { actor }) => {
    await item(i.id);
    await say(i.id, "note", i.text, actor.id);
  }),
  "social.delete": action("social.manage", id, async (i, { actor }) => {
    const c = await item(i.id);
    await q(`delete from content_items where id = $1`, [i.id]);
    await removeFile(c.media_url);
    await audit(actor, "social.deleted", "content_item", i.id, { before: { title: c.title, status: c.status } });
  }),
  /** A one-time address the browser uploads to directly, because videos are too large to pass through the website. */
  "social.upload": action("social.manage", id.extend({ mime: z.string().max(60), size: z.number().int().positive() }), async (i) => {
    if (!integrations.storage()) throw notConfigured("File storage");
    if (!(i.mime in MIME)) throw new AppError("bad_type", "Upload a JPG, PNG or WebP image, or an MP4, MOV or WebM video.", 415);
    if (i.size > MAX) throw new AppError("too_large", "The file must be 50 MB or smaller.", 413);
    await item(i.id);
    await ensureBucket();
    const path = `${i.id}/${randomUUID()}.${MIME[i.mime]}`;
    const { data, error } = await storage().from(BUCKET).createSignedUploadUrl(path);
    if (error || !data) throw new AppError("upload_failed", "The upload could not be started. Please try again.", 502);
    return { path, url: data.signedUrl };
  }),
  "social.uploaded": action("social.manage", id.extend({ path: z.string().max(200) }), async (i, ctx) => {
    const c = await item(i.id);
    const [folder, name] = i.path.split("/");
    if (folder !== i.id || !name) throw forbidden();
    const { data } = await storage().from(BUCKET).list(i.id, { search: name });
    const mime = (data?.find((f) => f.name === name)?.metadata as { mimetype?: string } | undefined)?.mimetype;
    if (!mime || !(mime in MIME)) throw new AppError("upload_failed", "The file didn't arrive. Please upload it again.", 422);
    // A new version of approved work has to be looked at again.
    const status: SocialStage = ["Idea", "Brief"].includes(c.status) ? "In production" : ["Approved", "Scheduled"].includes(c.status) ? "Ready for review" : c.status;
    await q(`update content_items set media_url = $2, media_mime = $3, status = $4, approved_by = case when $4 = status then approved_by end, approved_at = case when $4 = status then approved_at end where id = $1`, [i.id, i.path, mime, status]);
    if (c.media_url !== i.path) await removeFile(c.media_url);
    await audit(ctx.actor, "social.uploaded", "content_item", i.id, { after: { title: c.title, type: mime } });
    return { review: status !== c.status && status === "Ready for review" };
  }),
  "social.key-date": action("social.manage", z.object({ name: z.string().trim().min(2, "Add a name").max(120), on: date }), async (i, { actor }) => {
    try {
      await q(`insert into content_key_dates (day, title, created_by) values ($1,$2,$3)`, [i.on, i.name, actor.id]);
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppError("exists", "That key date is already on the calendar", 409);
      throw e;
    }
  }),
  "social.key-date-remove": action("social.manage", id, async (i) => {
    await q(`delete from content_key_dates where id = $1`, [i.id]);
  }),
};
