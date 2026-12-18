import { expect, it } from "vitest";
import { freshDb } from "./helpers";
import {
  listPublishedArticles,
  getPublishedArticle,
  listPublicTemples,
  getPublicTemple,
  listUpcomingFestivals,
  getPublicFestival,
} from "@/server/services/content";
import { sectionFor } from "@/lib/collections";
import { permissionsFor } from "@/lib/domain/rbac";
it("protects editorial drafts and unverified visitor information", async () => {
  const db = await freshDb();
  try {
    expect(permissionsFor(["content_editor"]).has("articles.approve")).toBe(
      false,
    );
    expect(await listPublishedArticles()).toHaveLength(0);
    expect(await getPublishedArticle("planning-nava-tirupati")).toBeNull();
    await db.exec(
      "insert into auth.users(id) values ('00000000-0000-4000-8000-000000000111'); insert into profiles(id,email) values ('00000000-0000-4000-8000-000000000111','review@example.org'); update articles set approved_by='00000000-0000-4000-8000-000000000111',status='published',approved_at=now(),published_at=now(),tamil_reviewed=true where slug='planning-nava-tirupati'; update article_sources set verified=true;",
    );
    const [a] = await listPublishedArticles();
    expect(sectionFor(a.category_slug)).toBe("pilgrimage-guides");
    expect(a.has_ta).toBe(true);
    await db.exec(
      "update temples set status='published',verification_status='verified',latitude=10,longitude=78 where slug='srivaikuntam-kallapiran'",
    );
    expect((await listPublicTemples())[0].latitude).toBeNull();
    expect(
      (await getPublicTemple("srivaikuntam-kallapiran"))?.longitude,
    ).toBeNull();
    await db.exec(
      "insert into festivals(slug,name_en,status,verification_status,verified_at,starts_on,ends_on) values('test-date','Test','published','verified',now(),current_date+2,current_date+3)",
    );
    expect(await listUpcomingFestivals()).toHaveLength(0);
    await db.exec(
      "update festivals set official_announcement_url='https://example.org/notice'",
    );
    expect((await getPublicFestival("test-date"))?.slug).toBe("test-date");
  } finally {
    await db.close();
  }
});
