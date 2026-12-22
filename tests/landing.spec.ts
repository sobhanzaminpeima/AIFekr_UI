import { expect, test } from "@playwright/test";

test("the landing is seven short sections with one main action", async ({ page }) => {
  await page.goto("/");
  const main = page.locator("main:visible");
  await expect(main.locator("h1")).toContainText("محتوا، کسب‌وکار و درس");
  await expect(main.locator(".ld > section")).toHaveCount(7);
  await expect(main.getByRole("button", { name: "رایگان شروع کن" })).toBeVisible();
});

test("each task opens its own tool and the text survives the way to sign-up", async ({ page }) => {
  await page.goto("/");
  await page.locator(".ld-examples").getByRole("button", { name: "تصویر" }).click();
  const text = await page.locator("#ld-text").inputValue();
  expect(text).toContain("کافه");
  await page.locator(".ld-try").getByRole("button", { name: "رایگان شروع کن" }).click();
  await expect(page).toHaveURL(/register\?redirect=%2Fimage%2Fgenerate/);
  const draft = await page.evaluate(() => JSON.parse(localStorage.getItem("aifekr-landing-draft") || "{}").value);
  expect(draft).toBe(`image:${text}`);
});

test("a door saves its goal", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /درس بخوانم/ }).click();
  await expect(page).toHaveURL(/register\?redirect=%2Fstudent/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("aifekr-landing-goal") || "{}").value)).toBe("education");
});

for (const width of [360, 375, 390, 414])
  test(`nothing is cut at ${width}px and the page stays under 8 screens`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    await page.route("**/api/credits/tiers/public", (r) => r.fulfill({ json: { voice: { credits: 50, seconds: 30 }, tiers: [
      { id: "a", creditsAmount: 200, priceToman: 118000, discountPercent: 0, badge: "starter" },
      { id: "b", creditsAmount: 1500, priceToman: 867300, discountPercent: 2, badge: null }] } }));
    await page.goto("/");
    const size = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, screens: document.documentElement.scrollHeight / innerHeight }));
    expect(size.over).toBeLessThanOrEqual(0);
    expect(size.screens).toBeLessThan(8);
    // Every line of a pack card, its button included, stays inside the card.
    await expect(page.locator(".ld-prices .plan-card")).toHaveCount(2);
    const spilled = await page.evaluate(() => [...document.querySelectorAll(".ld-prices .plan-card")].flatMap((card) => { const c = card.getBoundingClientRect(); return [...card.children].filter((el) => { const r = el.getBoundingClientRect(); return r.left < c.left - 1 || r.right > c.right + 1 || r.bottom > c.bottom + 1; }).map((el) => el.textContent); }));
    expect(spilled).toEqual([]);
  });

test("a first visit follows the device theme and a saved choice wins", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.evaluate(() => localStorage.setItem("theme", "dark"));
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("the full tool list has its own page", async ({ page }) => {
  await page.goto("/features");
  await expect(page.locator("main:visible .explorer-card").first()).toBeVisible();
});
