import { test, expect, type Page } from "@playwright/test";
const root = "/api/v1/admin";
const headers = { Origin: "http://127.0.0.1:3487" };
async function login(page: Page, email = "superadmin@dev.local") {
  const result = await page.request.post(root + "/auth/login", {
    headers,
    data: { email },
  });
  expect(result.ok(), await result.text()).toBeTruthy();
}
for (const width of [1440, 390]) {
  test("Discovery and navigation at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      /Nava Tirupati/,
    );
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.screenshot({ path: info.outputPath("home.png") });
    if (width < 768) {
      await page.locator('button[aria-controls="mobile-nav"]').click();
      await page.locator('#mobile-nav a[href="/temples"]').click();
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
test("Living background follows the page", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const bg = page.locator("#cine-bg");
  for (const [path, scene] of [
    ["/temples", "temples"],
    ["/festivals", "festivals"],
    ["/accommodation", "accommodation"],
    ["/contact", "contact"],
    ["/", "hero"],
  ]) {
    await page.goto(path);
    await expect(bg, path).toHaveAttribute("data-scene", scene);
  }
  // Homepage chapters change the scene as they scroll into view.
  const stay = page.locator("#stay");
  if (await stay.count()) {
    await stay.scrollIntoViewIfNeeded();
    await expect(bg).toHaveAttribute("data-scene", "accommodation", { timeout: 10000 });
  }
  // Decorative layers stay out of the accessibility tree.
  await expect(bg).toHaveAttribute("aria-hidden", "true");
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
  await page.goto("/admin/planner");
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

test("Guest can request an available room and reach the private booking page", async ({
  page,
}) => {
  const date = (days: number) =>
    new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  await page.goto(
    `/book?checkIn=${date(27)}&checkOut=${date(28)}&adults=2&children=0`,
  );
  await page
    .getByRole("button", { name: "Select", exact: true })
    .first()
    .click();
  await page.locator('input[autocomplete="name"]').fill("Local Guest");
  await page.locator('input[autocomplete="email"]').fill("guest@example.test");
  await page.locator('input[autocomplete="tel"]').fill("9000000000");
  await page
    .locator("form")
    .filter({ has: page.locator('input[autocomplete="name"]') })
    .locator('button[type="submit"]')
    .click();
  await page.locator('main input[type="checkbox"]').first().check();
  await page
    .getByRole("button", { name: "Request booking", exact: true })
    .click();
  await expect(page).toHaveURL(/\/booking\/AV-.*token=/, { timeout: 15000 });
  await expect(page.locator("main")).toContainText("AV-");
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
