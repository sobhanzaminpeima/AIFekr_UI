import { expect, test } from "@playwright/test";
import { crmSignupHref, trialTimeLeft } from "../lib/crm-trial";

test("the time left is written in the two largest units", () => {
  const h = 3600_000;
  expect(trialTimeLeft(2 * 24 * h + 5 * h + 1000, "fa")).toBe("۲ روز و ۵ ساعت");
  expect(trialTimeLeft(3 * h + 12 * 60_000, "en")).toBe("3 h 12 min");
  expect(trialTimeLeft(1000, "fa")).toBe("۱ دقیقه");
});
test("sign-up opens the CRM and keeps only campaign values", () => {
  expect(crmSignupHref("utm_source=instagram&utm_campaign=x&days=30&redirect=//evil.example")).toBe("/register?redirect=%2Fcrm&entry=crm&utm_source=instagram&utm_campaign=x");
});

// The page itself needs the main site behind it: AIFEKR_LIVE_ORIGIN=http://localhost:3080 (main site with this app as its new design).
const live = process.env.AIFEKR_LIVE_ORIGIN;
test.describe("/lp/crm", () => {
  test.skip(!live, "needs AIFEKR_LIVE_ORIGIN");
  test.use({ baseURL: live, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("a guest sees the whole page and nothing about other sections", async ({ page }) => {
    expect((await page.goto("/lp/crm"))!.status()).toBe(200);
    await expect(page.locator("h1")).toHaveText("هیچ مشتری‌ای دیگه یادت نمی‌ره");
    await expect(page.locator(".lpc-features > li")).toHaveCount(6);
    const links = await page.locator("a").evaluateAll((all) => [...new Set(all.map((a) => a.getAttribute("href")!.split("?")[0]))].sort());
    expect(links).toEqual(["#sample", "/contact", "/login", "/privacy", "/register", "/terms"]);
    expect(await page.locator("body").innerText()).not.toMatch(/دانشجو|بدنسازی|فیتنس|ترید|ساخت صدا|ویدیو/);
    expect(await page.locator('meta[property="og:image"]').getAttribute("content")).toMatch(/crm-og.*\.png$/);
  });
  test("the button leads to the short sign-up with the campaign", async ({ page }) => {
    await page.goto("/lp/crm?utm_source=instagram&utm_medium=reel&utm_campaign=c1");
    await page.locator(".lpc-cta").first().click();
    await expect(page).toHaveURL(/register\?redirect=%2Fcrm&entry=crm&utm_source=instagram&utm_medium=reel&utm_campaign=c1/);
    await expect(page.locator("h1")).toHaveText("یک قدم تا ۳ روز CRM رایگان");
    await expect(page.locator("form input:not([type=checkbox])")).toHaveCount(4);
    await expect(page.locator(".public-header")).toHaveCount(0);
  });
  test("prices are the ones on /pricing", async ({ page }) => {
    await page.goto("/lp/crm");
    const cards = await page.locator(".lpc-plans strong").allInnerTexts();
    expect(cards.length).toBeGreaterThan(0);
    const packages = (await (await page.request.get("/api/packages")).json()).packages as { planCode: string; price?: number }[];
    expect(packages.some((p) => p.planCode === "CRM_SOLO")).toBe(true);
    const latin = (s: string) => s.replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776)).replace(/[^\d]/g, "");
    await page.goto("/pricing");
    await page.getByRole("button", { name: "بیزنس" }).click();
    for (const c of cards) await expect.poll(async () => latin(await page.locator("main").innerText())).toContain(latin(c));
  });
  test("the sample works in the browser alone", async ({ page }) => {
    await page.goto("/lp/crm");
    const calls: string[] = [];
    page.on("request", (r) => { if (r.url().includes("/api/") && !r.url().includes("/api/growth")) calls.push(r.url()); });
    await page.getByRole("button", { name: "زنگ زدم" }).first().click();
    await expect(page.locator(".lpc-today li").filter({ hasText: "سارا محمدی" })).toHaveCount(0);
    await page.getByRole("button", { name: /ببر به «در تماس»/ }).first().click();
    await expect(page.locator(".lpc-cols section.active")).toContainText("در تماس");
    expect(calls).toEqual([]);
  });
  for (const width of [360, 390, 430])
    test(`nothing is cut at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/lp/crm");
      expect(await page.evaluate(() => [...document.querySelectorAll(".lpc *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).length)).toBe(0);
      await page.evaluate(() => scrollTo(0, 2000));
      await expect(page.locator(".lpc-bar.on .lpc-cta")).toBeVisible();
    });
});
