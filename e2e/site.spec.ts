import { type BrowserContext, test, expect, type Page } from "@playwright/test";
const root = "/api/v1/admin";
const headers = { Origin: "http://127.0.0.1:3487" };
type Cookies = Awaited<ReturnType<ReturnType<Page["context"]>["cookies"]>>;
const signedIn = new Map<string, Cookies>();
/** Signs in once per person and reuses it, because sign-in attempts are rate limited. */
async function login(page: Page, email = "superadmin@dev.local") {
  const saved = signedIn.get(email);
  if (saved) return page.context().addCookies(saved);
  const result = await page.request.post(root + "/auth/login", {
    headers,
    data: { email },
  });
  expect(result.ok(), await result.text()).toBeTruthy();
  signedIn.set(email, await page.context().cookies());
}
async function planner(page: Page) {
  await page.goto("/journey-planner");
  await page.locator("#trip-name").fill("Lakshmi Example");
  await page.locator("#trip-phone").fill("98765 43210");
  await page.locator("#trip-email").fill("lakshmi@example.com");
}
for (const width of [1440, 390]) {
  test("Discovery and navigation at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      /villa homestay near Vaithamanidhi/i,
    );
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.screenshot({ path: info.outputPath("home.png") });
    if (width < 768) {
      await page.locator('button[aria-controls="site-nav"]').click();
      await page.locator('#site-nav a[href="/temples"]').click();
    } else await page.locator('main a[href="/temples"]').first().click();
    await expect(page).toHaveURL(/\/temples$/);
    for (const path of [
      "/temples",
      "/festivals",
      "/journey-planner",
      "/journal",
      "/pilgrimage-guides",
      "/destinations",
      "/travel-guides",
      "/accommodation",
      "/book",
      "/contact",
      "/ta",
    ]) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(200);
      await expect(page.locator("h1").first()).toBeVisible();
      expect
        .soft(
          await page.evaluate(() => document.documentElement.scrollWidth),
          path,
        )
        .toBeLessThanOrEqual(width + 1);
    }
  });
}
test("Crawlers and protected routes", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml).toContain("pilgrimage-guides");
  expect(xml).not.toContain("planning-nava-tirupati");
  expect(
    (await request.get("/pilgrimage-guides/planning-nava-tirupati")).status(),
  ).toBe(404);
  expect((await request.get("/api/v1/cron/maintenance")).status()).toBe(401);
  expect(
    (
      await request.get("/api/v1/cron/maintenance", {
        headers: { authorization: "Bearer test-only" },
      })
    ).status(),
  ).toBe(200);
  expect((await request.get(root + "/reviews")).status()).toBe(401);
});
test("Staff console and role enforcement", async ({ page }) => {
  await login(page);
  for (const path of [
    "",
    "/media",
    "/cinematic",
    "/reviews",
    "/planner",
    "/circuits",
    "/today",
    "/automations",
    "/seo",
    "/website",
    "/content-calendar",
    "/editorial-calendar",
    "/ads",
    "/ads/meta",
    "/ads/google",
    "/leads",
    "/insights",
    "/settings/advanced",
    "/articles",
    "/analytics",
    "/reservations",
    "/calendar",
    "/inventory",
    "/accommodation",
    "/payments",
    "/guests",
    "/settings",
    "/staff",
    "/audit",
    "/notifications",
    "/housekeeping",
    "/pictures",
    "/home-ad",
    "/whatsapp",
    "/temples",
    "/festivals",
  ]) {
    const res = await page.goto("/admin" + path);
    expect.soft(res?.status(), path).toBe(200);
    await expect.soft(page.locator("h1").first(), path).toBeVisible();
  }
  await login(page, "reception@dev.local");
  expect((await page.request.get(root + "/reviews")).status()).toBe(403);
});
test("Hero and scroll reveals", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  // The hero shows a real photograph of the property, from the studio's plan.
  await expect(page.locator(".hero .stage img").first()).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-motion", /full|lite|calm|frugal/);
  // Sections reveal as they scroll into view, and the content is never left hidden.
  const story = page.locator("#about [data-av-reveal]").first();
  await story.scrollIntoViewIfNeeded();
  await expect(story).toBeVisible();
  await expect
    .poll(async () => story.evaluate((el) => el.classList.contains("is-in")), { timeout: 10000 })
    .toBe(true);
  // Inner pages open with a light masthead, not a dark full-screen background.
  await page.goto("/temples");
  await expect(page.locator("#cine-bg")).toHaveCount(0);
});

test("AI Blog Studio is staff-only and never publishes", async ({ page }) => {
  expect((await page.request.post(root + "/blog-studio", { headers, data: { action: "check" } })).status()).toBe(401);
  await login(page);
  await page.goto("/admin/ai-studio");
  await expect(page.getByRole("heading", { name: "AI Blog Studio" })).toBeVisible();
  // Without a Gemini key the studio says so instead of failing later.
  await expect(page.getByText("Gemini is not configured")).toBeVisible();
  const res = await page.request.post(root + "/blog-studio", {
    headers,
    data: { action: "research", brief: { category: "temple-guides", primaryKeyword: "nava tirupati", articleType: "temple-guide" } },
  });
  expect(res.status()).toBe(503);
});
test("Cinematic studio publishes only rights-confirmed images", async ({ page }) => {
  await login(page);
  const api = page.request;
  const url = root + "/cinematic";
  const { data } = await (await api.get(url)).json();
  expect(data.live.version).toBeNull();
  const config = data.live.config;
  const refused = await api.put(url, { headers, data: { baseVersion: null, note: "", config } });
  expect(refused.status()).toBe(422);
  expect(await refused.text()).toContain("rights");
  for (const scene of Object.values(config.scenes) as { slides: { rightsConfirmed: boolean }[] }[])
    for (const slide of scene.slides) slide.rightsConfirmed = true;
  const ok = await api.put(url, { headers, data: { baseVersion: null, note: "e2e", config } });
  expect(ok.status(), await ok.text()).toBe(200);
  const version = (await ok.json()).data.version;
  const stale = await api.put(url, { headers, data: { baseVersion: null, note: "", config } });
  expect(stale.status()).toBe(409);
  await page.goto("/admin/cinematic");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cinematic Media Studio");
  await expect(page.getByText("v" + version, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Festivals/ }).first().click();
  await expect(page.getByText(/No photographs: this scene shows its painted atmosphere/)).toBeVisible();
  await login(page, "reception@dev.local");
  expect((await page.request.get(url)).status()).toBe(403);
});
test("Library add, update and remove", async ({ page }) => {
  await login(page);
  const api = page.request;
  const data = {
    url: "/images/nearby/kazhugumalai.jpg",
    alt_en: "Kazhugumalai temple entrance",
    tags: ["temples"],
  };
  const res = await api.post(root + "/media/link", { headers, data });
  expect(res.status(), await res.text()).toBe(201);
  const url = root + "/media/" + (await res.json()).data.id;
  expect(
    (
      await api.put(url, {
        headers,
        data: { ...data, credit: "Local fixture" },
      })
    ).ok(),
  ).toBeTruthy();
  await page.goto("/admin/media");
  await expect(page.locator('[value="Local fixture"]').first()).toBeAttached();
  expect((await api.delete(url, { headers })).ok()).toBeTruthy();
});
test("Review verification and moderation", async ({ page }) => {
  await login(page);
  const api = page.request;
  const res = await api.post(root + "/reviews", {
    headers,
    data: {
      guest_name: "Test fixture",
      source: "google",
      source_url: "https://example.org/test",
      rating: 5,
      body: "Test review for the local database",
      review_date: "2025-01-03",
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  const url = root + "/reviews/" + (await res.json()).data.id;
  const change = (action: string) =>
    api.patch(url, { headers, data: { action } });
  expect((await change("publish")).status()).toBe(409);
  for (const step of ["verify", "publish", "unpublish", "reject"])
    expect((await change(step)).ok(), step).toBeTruthy();
});
test("Change a planner circuit and restore it", async ({ page }) => {
  await login(page);
  await page.goto("/admin/circuits");
  for (const name of ["Hide from planner", "Offer in planner"]) {
    const response = page.waitForResponse(
      (r) =>
        r.url().includes("/admin/circuits/") &&
        r.request().method() === "PATCH",
    );
    await page.getByRole("button", { name }).first().click();
    expect((await response).ok()).toBeTruthy();
  }
});

test("Approved temples open the public trip planner", async ({ page }) => {
  await login(page);
  await page.goto("/admin/planner");
  await page.getByRole("button", { name: "Knowledge base", exact: true }).click();
  for (let n = 1; n <= 3; n++) {
    const saved = page.waitForResponse((r) => r.url().includes("/console/planner.approve"));
    await page.getByRole("button", { name: "Approve", exact: true }).first().click();
    expect((await saved).ok()).toBeTruthy();
    await expect(page.getByRole("button", { name: "Unapprove" })).toHaveCount(n);
  }
  // Nothing is planned until the guest has said who they are.
  await page.goto("/journey-planner");
  let asked = 0;
  page.on("request", (r) => { if (r.url().includes("/api/v1/trip")) asked++; });
  await page.getByText("Airport", { exact: true }).click();
  await page.getByText("Madurai Airport").first().click();
  await page.locator("main form .btn--saffron").first().click();
  await page.locator("#trip-name").fill("Lakshmi Example");
  await page.locator("#trip-email").fill("lakshmi@example.com");
  await page.locator("#trip-phone").fill("12345");
  await page.locator("main form .btn--saffron").first().click();
  await expect(page.locator('main form [role="alert"]').first()).toContainText("valid mobile number");
  expect(asked).toBe(0);
  // Typed once, it is filled in in the planner below too.
  await expect(page.locator("#own-name")).toHaveValue("Lakshmi Example");
  await planner(page);
  await page.getByText("Airport", { exact: true }).click();
  await page.getByText("Madurai Airport").first().click();
  const plan = page.waitForResponse((r) => r.url().includes("/api/v1/trip") && r.request().method() === "POST");
  await page.locator("main form .btn--saffron").first().click();
  expect((await plan).ok()).toBeTruthy();
  await expect(page.getByRole("button", { name: /Book a room/ })).toBeVisible();
  const road = page.locator(".rmap__stop");
  await expect(road.first()).toContainText("Land at Madurai Airport");
  await expect(page.locator(".rmap__stop--temple").first()).toBeVisible();
  // Already at the villa: no arrival or check-in in the plan.
  await page.getByText("At Ananta Vihara", { exact: true }).click();
  await page.locator("main form .btn--saffron").first().click();
  await expect(road.first()).toContainText("Start from Ananta Vihara");
});

test("The satellite map changes between the two temple circuits by itself", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.locator(".nmap__stage").scrollIntoViewIfNeeded();
  const kailasam = page.locator(".nmap__tabs button").nth(1);
  await expect(kailasam).toHaveAttribute("aria-pressed", "false");
  await expect(kailasam).toHaveAttribute("aria-pressed", "true", { timeout: 14_000 });
  await page.getByRole("button", { name: /Murappanadu.* from Ananta Vihara/ }).click();
  await expect(page.locator(".nmap__card")).toContainText("Murappanadu");
  await expect(page.locator(".nmap__credit")).toContainText("OpenStreetMap contributors");
});

test("A temple page shows its photograph and five points, in both languages", async ({ page }) => {
  for (const path of ["/temples/srivaikuntam-kallapiran", "/ta/temples/murappanadu-kailasanathar"]) {
    await page.goto(path);
    const box = page.locator(".tpoints");
    await expect(box.locator("li")).toHaveCount(5);
    await expect(box.locator(".tpoints__photo :is(img, svg)")).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test("Ads pages say what is not connected instead of showing made-up numbers", async ({ page }) => {
  await login(page);
  await page.goto("/admin/ads/google");
  await expect(page.getByText("Google Ads · not connected")).toBeVisible();
  const res = await page.request.post(root + "/console/ads.report-google", { headers, data: { on: true } });
  expect(res.status()).toBe(503);
  await login(page, "reception@dev.local");
  expect((await page.request.post(root + "/console/ads.report-google", { headers, data: { on: true } })).status()).toBe(403);
});

const WHATSAPP = /^https:\/\/wa\.me\/91\d{10}\?text=/;
/** Stands in for WhatsApp, so no test ever reaches the real number. */
const fakeWhatsApp = (context: BrowserContext) =>
  context.route("https://wa.me/**", (r) => r.fulfill({ contentType: "text/html", body: "<title>WhatsApp</title>" }));

test("The booking pop-up sends the request to WhatsApp on a phone", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await fakeWhatsApp(context);
  const page = await context.newPage();
  const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  await page.goto("/ta");
  await expect(async () => {
    await page.locator("[data-book]:visible").first().click();
    await expect(page.locator(".bk.is-open")).toBeVisible({ timeout: 2000 });
  }).toPass();
  const bk = page.locator(".bk");
  await bk.locator('input[type="date"]').first().fill(day(41));
  await expect(bk.locator(".bk__total b")).toContainText("₹");
  const next = bk.locator(".bk__actions .btn--saffron");
  await next.click();
  await bk.locator("#bk-name").fill("Phone Guest");
  await bk.locator("#bk-phone").fill("9000000001");
  await bk.locator("#bk-email").fill("phone@example.test");
  await next.click();
  await bk.locator('input[type="checkbox"]').check();
  await next.click();
  await expect(page).toHaveURL(WHATSAPP, { timeout: 15000 });
  const text = new URL(page.url()).searchParams.get("text")!;
  expect(text).toMatch(/AV-/);
  expect(text).toContain("Phone Guest");
  expect(text).toContain("9000000001");
  expect(text).not.toContain("token");
  expect(context.pages()).toHaveLength(1);
  // Back from WhatsApp, the guest sees the booking.
  await page.goBack();
  await expect(page).toHaveURL(/\/ta\/booking\/AV-.*token=/);
  await expect(page.locator("main h1")).toBeInViewport();
  await expect(page.locator("main")).toContainText("AV-");
  await context.close();
});

test("Guest can request an available room on WhatsApp and reach the private booking page", async ({
  page,
  context,
}) => {
  await fakeWhatsApp(context);
  const date = (days: number) =>
    new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  await page.goto(
    `/book?checkIn=${date(27)}&checkOut=${date(28)}&adults=2&children=0`,
  );
  await page
    .getByRole("button", { name: "Select", exact: true })
    .first()
    .click();
  await page.locator('main input[autocomplete="name"]').fill("Local Guest");
  await page.locator('main input[autocomplete="email"]').fill("guest@example.test");
  await page.locator('main input[autocomplete="tel"]').fill("9000000000");
  await page
    .locator("main form")
    .filter({ has: page.locator('input[autocomplete="name"]') })
    .locator('button[type="submit"]')
    .click();
  await page.locator('main input[type="checkbox"]').first().check();
  const [chat] = await Promise.all([
    page.waitForEvent("popup"),
    page.getByRole("button", { name: "Send on WhatsApp", exact: true }).click(),
  ]);
  await expect(page).toHaveURL(/\/booking\/AV-.*token=/, { timeout: 15000 });
  await expect(page.locator("main")).toContainText("AV-");
  await expect(chat).toHaveURL(WHATSAPP);
  const reference = /AV-[A-Z0-9]+/.exec(page.url())![0];
  expect(new URL(chat.url()).searchParams.get("text")).toContain(reference);
  // The same message stays on the booking page, in case the guest closed WhatsApp.
  const again = page.getByRole("link", { name: "Open WhatsApp", exact: true });
  await expect(again).toHaveAttribute("href", WHATSAPP);
  expect(new URL((await again.getAttribute("href"))!).searchParams.get("text")).toContain(reference);
  // Where the browser blocked the new tab, the booking page opens WhatsApp itself, once.
  await chat.close();
  await page.goto(page.url() + "&send=1");
  await expect(page).toHaveURL(WHATSAPP);
  await page.goBack();
  await expect(page).toHaveURL(/\/booking\/AV-(?!.*send=)/);
});

test("A reviewed guide has one canonical section and can be withdrawn", async ({
  page,
}) => {
  await login(page);
  await page.goto("/admin/articles");
  const item = page
    .locator("details")
    .filter({ hasText: "How to plan a Nava Tirupati pilgrimage" });
  const url = "/pilgrimage-guides/planning-nava-tirupati";
  for (const [action, next] of [
    ["submit", "pending review"],
    ["approve", "approved"],
    ["publish", "published"],
    ["withdraw", "rejected"],
  ]) {
    if (action === "withdraw") {
      const live = await page.request.get(url);
      expect(live.status()).toBe(200);
      expect(await live.text()).toContain(
        'rel="canonical" href="' + headers.Origin + url + '"',
      );
      expect((await page.request.get("/ta" + url)).status()).toBe(200);
      expect(
        (
          await page.request.get("/journal/planning-nava-tirupati", {
            maxRedirects: 0,
          })
        ).status(),
      ).toBe(308);
    }
    if (!(await item.evaluate((el) => el.hasAttribute("open"))))
      await item.locator("summary").click();
    if (action === "approve") await item.getByRole("checkbox").check();
    await item.getByRole("button", { name: action, exact: true }).click();
    await expect(item.locator("summary")).toContainText(next, {
      timeout: 10000,
    });
  }
  expect((await page.request.get(url)).status()).toBe(404);
});

test("A planned journey plays on the map, prints, and is kept in the guest's account", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page);
  await page.goto("/admin/planner");
  await page.getByRole("button", { name: "Knowledge base", exact: true }).click();
  const approve = page.getByRole("button", { name: "Approve", exact: true });
  while ((await page.getByRole("button", { name: "Unapprove" }).count()) < 3) {
    const saved = page.waitForResponse((r) => r.url().includes("/console/planner.approve"));
    await approve.first().click();
    await saved;
    await page.waitForTimeout(300);
  }
  await page.context().clearCookies();
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));

  await planner(page);
  await page.getByText("Railway station", { exact: true }).click();
  await page.getByLabel(/Budget for the whole group/).fill("30000");
  await page.getByRole("button", { name: "Plan my trip" }).click();
  const journey = page.locator(".jx");
  // Roads that aren't known yet are asked for from the routing service.
  await expect(journey.getByRole("heading", { name: "Estimated cost" })).toBeVisible({ timeout: 40_000 });
  await expect(journey).toContainText("Within your budget of ₹30,000");
  for (const detail of ["Lakshmi Example", "98765 43210", "lakshmi@example.com"]) await expect(journey.locator(".jx__who")).toContainText(detail);
  const chat = new URL((await journey.getByRole("link", { name: "Get it on WhatsApp" }).getAttribute("href"))!);
  expect(chat.host).toBe("wa.me");
  expect(chat.searchParams.get("text")).toMatch(/Lakshmi Example[\s\S]*Day 1[\s\S]*\/journey-planner\/j\//);

  const link = await journey.getByRole("link", { name: "Download PDF" }).getAttribute("href");
  const pdf = await page.request.get(link!);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

  await journey.getByRole("button", { name: "Preview my journey" }).click();
  const map = page.getByRole("region", { name: "Animated map of your journey" });
  await expect(map.locator("canvas")).toBeVisible();
  await expect(map).toContainText("Lakshmi Example’s journey");
  const pause = map.getByRole("button", { name: "Pause", exact: true });
  await expect(pause).toBeVisible({ timeout: 30_000 });
  await pause.click();
  const plan = map.getByRole("button", { name: "Plan", exact: true });
  if ((await plan.getAttribute("aria-expanded")) === "false") await plan.click();
  await map.locator(".jmap__side li button", { has: page.locator(".jdot--temple") }).first().click();
  await expect(map.locator(".jmap__card h4")).toBeVisible();
  await expect(map.getByRole("link", { name: "Directions" })).toHaveAttribute("href", /google\.com\/maps\/dir/);
  for (const name of ["Satellite", "Cinematic"]) {
    await map.getByRole("button", { name }).click();
    await expect(map.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
  }
  await page.keyboard.press("Escape");
  await expect(page.locator(".jmap.is-full")).toHaveCount(0);

  // Saving asks for a sign-in, then keeps the journey and lists it.
  await journey.getByRole("button", { name: "Save to my account" }).click();
  await page.waitForURL(/\/account\?next=/);
  await page.locator("form", { has: page.locator('input[type="email"]') }).last().locator('input[type="email"]').fill("pilgrim@example.com");
  await page.getByRole("button", { name: /sign in|link/i }).last().click();
  await page.waitForURL(/\/journey-planner\/j\//);
  await expect(page.getByRole("button", { name: "Saved in your account" })).toBeVisible();
  // Whoever has the link sees the name, never the phone or email.
  await expect(page.locator(".jx__who")).toContainText("Lakshmi Example");
  expect(await page.content()).not.toMatch(/98765|lakshmi@/);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.goto("/account");
  await expect(page.locator('a[href*="/journey-planner/j/"]')).toHaveCount(1);
  expect(problems).toEqual([]);
});

for (const width of [1440, 390]) {
  test("The language button keeps the page, both ways, at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const press = async (lang: "ta" | "en") => {
      const button = page.locator(`#site-nav .nav__lang[lang="${lang}"]`);
      if (!(await button.isVisible())) await page.locator('button[aria-controls="site-nav"]').click();
      await button.click();
    };
    for (const path of ["/", "/temples", "/journey-planner"]) {
      await page.goto(path);
      await press("ta");
      await expect(page).toHaveURL(new RegExp(`/ta${path === "/" ? "" : path}$`));
      await expect(page.locator("html")).toHaveAttribute("lang", "ta");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(/[\u0B80-\u0BFF]/);
      await press("en");
      await expect(page).toHaveURL(new RegExp(`:3487${path}$`));
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
    }
    // An article nobody has translated yet stays in the Tamil site.
    await page.goto("/journal");
    await page.locator('main a[href*="/demo-planning-a-nava-tirupati-visit"]').first().click();
    await expect(page).toHaveURL(/demo-planning/);
    const article = new URL(page.url()).pathname;
    await press("ta");
    await expect(page).toHaveURL(new RegExp(`/ta${article}$`));
    await expect(page.getByText("இந்தக் கட்டுரை தற்போது ஆங்கிலத்தில் மட்டுமே உள்ளது.")).toBeVisible();
  });
}
test("A homepage ad shows only while it is on, and a picture changed in the admin is on the site", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page);
  const run = async (action: string, data: object) => {
    const r = await page.request.post(`${root}/console/${action}`, { headers, data });
    expect(r.ok(), await r.text()).toBeTruthy();
  };
  await page.goto("/");
  await expect(page.locator(".hads-home")).toHaveCount(0);

  await page.goto("/admin/home-ad");
  await page.getByRole("button", { name: "New ad" }).click();
  const form = page.getByRole("dialog");
  await form.getByRole("button", { name: "Choose from library" }).click();
  await form.locator(".picker__lib button").first().click();
  await form.getByLabel("What the picture shows").fill("Lamps in the courtyard");
  await form.getByLabel("Heading").fill("Test offer for two nights");
  await form.getByLabel("Where it leads").fill("/accommodation");
  await form.getByRole("button", { name: "Add ad" }).click();
  await expect(page.getByText("On the homepage now", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".hads-home")).toContainText("Test offer for two nights");
  await expect(page.locator(".hads-home a")).toHaveAttribute("href", "/accommodation");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.goto("/admin/home-ad");
  await page.locator(".hads .toggle").click();
  await expect(page.getByText("The ad is off the homepage")).toBeVisible();
  await page.goto("/");
  await expect(page.locator(".hads-home")).toHaveCount(0);

  await run("pictures.slot", { slot: "places.0", url: "/images/banners/devotees.webp" });
  await page.goto("/");
  await expect(page.locator("#nearby .place__img img").first()).toHaveAttribute("src", /devotees/);
  await run("pictures.slot", { slot: "places.0", url: null });
});
test("Only the admin can be installed as an app", async ({ page }) => {
  await login(page);
  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
  await page.goto("/admin");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/admin-app/manifest.json");
  const app = await (await page.request.get("/admin-app/manifest.json")).json();
  expect([app.scope, app.start_url, app.display]).toEqual(["/admin", "/admin", "standalone"]);
  for (const i of app.icons) expect((await page.request.get(i.src)).ok()).toBeTruthy();
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  expect(new URL(scope).pathname).toBe("/admin");
  // Without a connection it says so, instead of showing old bookings.
  await page.context().setOffline(true);
  await page.goto("/admin/reservations").catch(() => null);
  await expect(page.getByRole("heading", { name: "No internet connection" })).toBeVisible();
  await page.context().setOffline(false);
});
