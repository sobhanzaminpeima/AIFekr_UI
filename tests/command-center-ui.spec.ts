import { expect, test, type Page } from "@playwright/test";

// Browser checks for the V2 AI Command Center. Needs a UI server started with
// UI_MAIN_ORIGIN pointing at tests/fixtures/mock-main.mjs and
// AIFEKR_COMMAND_CENTER=all (see docs/v2/implementation-plan.md); skipped otherwise.
// Every same-origin API the page calls is answered here with synthetic data.
const SHOTS = "screenshots/v2-command-center";

async function mockApis(page: Page, opts: { chat?: "ok" | "slow" | "fail"; crm?: number } = {}) {
  // The existing "Live" announcement dialog is not part of this test.
  await page.addInitScript(() => localStorage.setItem("aifekr-announce-live-v1", "1"));
  await page.route("**/api/credits/costs", (r) => r.fulfill({ json: { costs: { chat: 2 } } }));
  await page.route("**/api/credits/usage-summary", (r) => r.fulfill({ json: { wallets: { aiCredits: 1240, mediaCredits: 300, voiceMinutes: 12 }, breakdown: [{ type: "voice_studio", count: 14, creditsSpent: 700, estimatedCostUsd: 0 }, { type: "chat", count: 40, creditsSpent: 80, estimatedCostUsd: 0 }], totalCreditsSpent30d: 780, sinceIso: "2026-11-12T00:00:00.000Z" } }));
  await page.route(/\/api\/crm\/contacts(\?.*)?$/, (r) => opts.crm ? r.fulfill({ status: opts.crm, json: { error: "x" } }) : r.fulfill({ json: { contacts: [
    { id: "t1", name: "Test Lead One", phone: "+90 555 000 0001", email: null, company: "Example Realty", status: "lead", lastContact: null, totalSpent: 0 },
    { id: "t2", name: "مشتری آزمایشی", phone: null, email: "demo@example.test", company: null, status: "customer", lastContact: null, totalSpent: 0 },
  ] } }));
  await page.route("**/api/chat", async (r) => {
    if (opts.chat === "fail") return r.fulfill({ status: 402, json: { error: "Not enough credits" } });
    const body = ['data: {"provider":"test"}', 'data: {"text":"Here is a **synthetic** answer"}', 'data: {"text":" from the test stream."}', "data: [DONE]", ""].join("\n\n");
    if (opts.chat === "slow") await new Promise((res) => setTimeout(res, 4000));
    return r.fulfill({ status: 200, headers: { "content-type": "text/event-stream", "X-Conversation-Id": "conv-synthetic" }, body });
  });
  await page.route("**/api/accounting/dashboard", (r) => r.fulfill({ json: { cashBalance: 48000000, receivablesOutstanding: 12000000, payablesOutstanding: 3500000, monthRevenue: 26000000, monthExpense: 9400000, monthNetProfit: 16600000, trend: [{ label: "Oct", revenue: 18000000, expense: 8000000 }, { label: "Nov", revenue: 22000000, expense: 9100000 }, { label: "Dec", revenue: 26000000, expense: 9400000 }], expenseByCategory: [], overdueInvoices: [{ id: "i1", invoiceNumber: "INV-TEST-7", total: 4200000, dueDate: null, contactName: "Example Client" }], pendingCommissions: [], bankUnreconciledCount: 0, shortTermRental: { activeUnits: 0, monthManagementFeeTotal: 0, pendingStatements: 0 } } }));
  await page.route(/\/api\/crm\/properties(\?.*)?$/, (r) => r.fulfill({ json: { properties: [
    { id: "p1", title: "Test 2-bed flat", listingType: "sell", propertyType: "apartment", price: 4500000000, currency: "IRT", city: "Sample City", bedrooms: 2, status: "available" },
    { id: "p2", title: "Synthetic studio", listingType: "rent", propertyType: "apartment", price: 25000000, currency: "IRT", city: null, bedrooms: 1, status: "rented" },
  ] } }));
  await page.route(/\/api\/voice-studio$/, (r) => r.fulfill({ json: { projects: [{ id: "v1", name: "Test ad voice-over", language: "fa", archivedAt: null, updatedAt: "2026-12-10T09:00:00.000Z" }], credits: 1240 } }));
  await page.route("**/api/app/dashboard", (r) => r.fulfill({ json: { firstName: null, recent: [], usage: { days: [0, 0, 0, 0, 0, 0, 0], thisWeek: 0, lastWeek: 0 }, commissionPercent: 0 } }));
  await page.route(/\/api\/(?!chat$|app\/dashboard$|credits\/|crm\/contacts|crm\/properties|accounting\/dashboard$|voice-studio$|orchestrator\/).*/, (r) => r.fulfill({ json: {} }));
}

test.beforeEach(async ({ page }) => {
  const res = await page.request.get("/home").catch(() => null);
  test.skip(!res || !(await res.text()).includes("cc-composer"), "Command Center harness not running");
});

for (const lang of ["fa", "en"] as const) {
  test(`AI Home renders and opens a real-shaped canvas (${lang})`, async ({ page, context }) => {
    await context.addCookies([{ name: "lang", value: lang, url: page.url() === "about:blank" ? "http://localhost:" + (process.env.PLAYWRIGHT_PORT || "3100") : page.url() }]);
    await mockApis(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/home");
    await expect(page.locator("html")).toHaveAttribute("dir", lang === "fa" ? "rtl" : "ltr");
    await expect(page.locator(".cc-composer textarea")).toBeVisible();
    await expect(page.locator(".cc-card strong")).toContainText(lang === "fa" ? "۱٬۲۴۰" : "1,240");
    await page.screenshot({ path: `${SHOTS}/home-desktop-${lang}.png`, fullPage: true });

    // Four chips are visible; the rest (credits first) sit behind "more".
    await expect(page.locator(".cc-chips > li:not(.cc-more-wrap)")).toHaveCount(4);
    await page.locator(".cc-more").click();
    await page.locator(".cc-more-pop button").first().click();
    await expect(page.locator(".cc-canvas")).toBeVisible();
    await expect(page.locator(".cc-stats")).toContainText(lang === "fa" ? "۷۸۰" : "780");
    await expect(page.locator(".cc-msg.note")).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/canvas-credits-desktop-${lang}.png`, fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator(".cc-switch")).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/canvas-credits-mobile-${lang}.png`, fullPage: true });
    await page.getByRole("tab").first().click();
    await expect(page.locator(".cc-canvas")).toBeHidden();
    await page.goto("/home");
    await page.screenshot({ path: `${SHOTS}/home-mobile-${lang}.png`, fullPage: true });
  });
}

test("chat streams through /api/chat and links to the full conversation", async ({ page }) => {
  await mockApis(page);
  await page.goto("/home");
  await page.locator(".cc-composer textarea").fill("Give me three taglines for a bakery");
  await page.keyboard.press("Enter");
  await expect(page.locator(".cc-msg.assistant")).toContainText("synthetic answer from the test stream");
  await expect(page.locator(`.cc-meta a[href="/chat/conv-synthetic"]`)).toBeVisible();
  await expect(page.locator(".cc-canvas")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/chat-desktop.png`, fullPage: true });
});

test("errors are shown, not hidden: chat 402 and CRM 403", async ({ page }) => {
  await mockApis(page, { chat: "fail", crm: 403 });
  await page.goto("/home");
  await page.locator(".cc-composer textarea").fill("Hello");
  await page.keyboard.press("Enter");
  await expect(page.locator(".cc-msg.note").last()).toContainText("Not enough credits");
  await page.locator(".cc-composer textarea").fill("Show my CRM leads");
  await page.keyboard.press("Enter");
  await expect(page.locator(".cc-canvas [role=alert]")).toBeVisible();
  await expect(page.locator(`.cc-canvas a[href="/plans"]`)).toBeVisible();
});

test("stop cancels a streaming answer", async ({ page }) => {
  await mockApis(page, { chat: "slow" });
  await page.goto("/home");
  await page.locator(".cc-composer textarea").fill("Long question");
  await page.keyboard.press("Enter");
  await page.locator(".cc-send.stop").click();
  await expect(page.locator(".cc-msg.note").last()).toBeVisible();
  await expect(page.locator(".cc-send.stop")).toHaveCount(0);
});

test("classic workspace choice persists and can be undone", async ({ page }) => {
  await mockApis(page);
  await page.goto("/home");
  await page.locator(".cc-classic").click();
  await expect(page.locator(".cc-offer")).toBeVisible();
  await expect(page.locator(".cc-composer")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/classic-with-offer.png` });
  await page.locator(".cc-offer button").click();
  await expect(page.locator(".cc-composer")).toBeVisible();
});

for (const [chip, shot, expectText] of [["Show this month's income and expenses", "accounting", "INV-TEST-7"], ["Show my property listings", "properties", "Test 2-bed flat"], ["Open my voice studio projects", "voice", "Test ad voice-over"]] as const) {
  test(`step 3 canvas: ${shot}`, async ({ page }) => {
    await mockApis(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/home");
    await page.locator(".cc-composer textarea").fill(chip);
    await page.keyboard.press("Enter");
    await expect(page.locator(".cc-canvas")).toContainText(expectText);
    await page.screenshot({ path: `${SHOTS}/canvas-${shot}-desktop.png`, fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: `${SHOTS}/canvas-${shot}-mobile.png`, fullPage: true });
  });
}

test("a proposed action runs only after confirm, once; cancel and expiry change nothing", async ({ page }) => {
  await mockApis(page);
  const future = new Date(Date.now() + 600000).toISOString(), past = new Date(Date.now() - 1000).toISOString();
  const actions = [
    { id: "act_ok", summary: "Create a follow-up task for Test Lead One tomorrow", expiresAt: future },
    { id: "act_cancel", summary: "Add a note to Synthetic studio", expiresAt: future },
    { id: "act_old", summary: "Old proposal", expiresAt: past },
  ];
  await page.route("**/api/chat", (r) => r.fulfill({ status: 200, headers: { "content-type": "text/event-stream", "X-Conversation-Id": "conv-actions" },
    body: ['data: {"text":"I can set that up for you."}', `data: ${JSON.stringify({ actions })}`, "data: [DONE]", ""].join("\n\n") }));
  const calls: string[] = [];
  await page.route("**/api/orchestrator/action/**", (r) => {
    calls.push(`${r.request().method()} ${new URL(r.request().url()).pathname}`);
    const id = new URL(r.request().url()).pathname.split("/").pop();
    if (r.request().method() === "DELETE") return r.fulfill({ json: { status: "REJECTED" } });
    return calls.filter((c) => c.endsWith(id!)).length > 1 ? r.fulfill({ status: 409, json: { error: "already_resolved", status: "EXECUTED" } }) : r.fulfill({ json: { status: "EXECUTED" } });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/home");
  await page.locator(".cc-composer textarea").fill("Remind me to follow up with Test Lead One");
  await page.keyboard.press("Enter");
  const cards = page.locator(".cc-action");
  await expect(cards).toHaveCount(3);
  expect(calls).toEqual([]);
  await expect(cards.nth(2)).toHaveClass(/state-expired/);
  await expect(cards.nth(2).locator("button")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/action-proposed-desktop.png`, fullPage: true });
  await cards.nth(0).locator("button.confirm").click();
  await expect(cards.nth(0)).toHaveClass(/state-executed/);
  await cards.nth(1).locator("button:not(.confirm)").click();
  await expect(cards.nth(1)).toHaveClass(/state-rejected/);
  expect(calls).toEqual(["POST /api/orchestrator/action/act_ok", "DELETE /api/orchestrator/action/act_cancel"]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${SHOTS}/action-resolved-mobile.png`, fullPage: true });
});

test("telemetry: real milestones only, and no prompt text or record data", async ({ page }) => {
  // The page's own GA snippet defines gtag() as a dataLayer push; read that, and keep Google off the network.
  await page.route(/googletagmanager\.com|google-analytics\.com/, (r) => r.abort());
  await mockApis(page);
  await page.goto("/home");
  await page.locator(".cc-composer textarea").fill("Give me three taglines for my secret bakery");
  await page.keyboard.press("Enter");
  await expect(page.locator(".cc-msg.assistant")).toContainText("synthetic answer");
  await page.locator(".cc-composer textarea").fill("Show my CRM leads");
  await page.keyboard.press("Enter");
  await expect(page.locator(".cc-canvas")).toContainText("Test Lead One");
  const events = await page.evaluate(() => ((window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? []).map((a) => Array.from(a as ArrayLike<unknown>)).filter((a) => a[0] === "event").map((a) => [a[1], a[2]]));
  const names = events.map((e) => e[0]);
  expect(names).toEqual(["v2_home_view", "intent_submitted", "first_task_completed", "intent_submitted", "canvas_opened"]);
  const blob = JSON.stringify(events);
  for (const leak of ["secret", "bakery", "Test Lead", "Example Realty", "conv-synthetic", "1240", "1,240"]) expect(blob).not.toContain(leak);
});

test("V2 frame on module pages: unified sidebar, active entry, real figures only", async ({ page }) => {
  await mockApis(page);
  await page.route("**/api/accounting/workspace-mode", (r) => r.fulfill({ json: { mode: "service", baseCurrency: "IRT", suggested: "service", canChange: true } }));
  // The existing overview sections below the V2 block read these lists.
  await page.route("**/api/accounting/commissions", (r) => r.fulfill({ json: { records: [] } }));
  await page.route("**/api/accounting/reports/cash-flow-forecast", (r) => r.fulfill({ json: { forecast: [] } }));
  await page.route(/\/api\/learn\/courses(\?.*)?$/, (r) => r.fulfill({ json: { courses: [], profile: null, majors: [] } }));
  await page.route("**/api/seo/sites", (r) => r.fulfill({ json: { sites: [], limit: 1 } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/accounting");
  await expect(page.locator(".ccx-page")).toBeVisible();
  await expect(page.locator('.ccx-rail a[aria-current="page"]')).toHaveAttribute("href", "/accounting");
  await expect(page.locator(".ccx-home")).not.toHaveAttribute("aria-current", "page");
  // The KPI shows the dashboard's real revenue; no month-on-month figure is invented when the trend has no previous month.
  await expect(page.locator(".v2-kpi").first()).toContainText(/26,000,000|۲۶٬۰۰۰٬۰۰۰|۲۶,۰۰۰,۰۰۰/);
  // The assistant composer hands the question to the real assistant tab (cost shown there).
  await page.locator(".v2-ask input").fill("Test question");
  await page.locator(".v2-send").click();
  await expect(page).toHaveURL(/\/accounting\?tab=assistant&q=Test%20question/);
  for (const path of ["/learn", "/seo"]) {
    await page.goto(path);
    await expect(page.locator(".ccx-page")).toBeVisible();
    await expect(page.locator(`.ccx-rail a[aria-current="page"][href="${path}"]`)).toBeVisible();
  }
});

test("conversations: New conversation is always reachable, recent chats listed, mobile entry, no classic shell", async ({ page }) => {
  await mockApis(page);
  await page.route(/\/api\/learn\/courses(\?.*)?$/, (r) => r.fulfill({ json: { courses: [], profile: null, majors: [] } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/learn");
  const rail = page.locator(".ccx-rail");
  await expect(rail.locator(".ccx-newchat")).toBeVisible();
  await expect(rail.locator(".ccx-conv-head")).toHaveAttribute("aria-expanded", "true");
  await expect(rail.locator(".ccx-chats a.ccx-all")).toHaveAttribute("href", "/chat");
  await expect(page.locator(".app-shell")).toHaveCount(0);
  await rail.locator(".ccx-newchat").click();
  await expect(page).toHaveURL(/\/chat\?new=\d+/);
  // Mobile: the bottom bar's centre AI button opens a new chat without opening the drawer.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/learn");
  await expect(page.locator(".ccx-tabbar .ccx-tab-ai")).toBeVisible();
  await page.locator(".ccx-tabbar .ccx-tab-ai").click();
  await expect(page).toHaveURL(/\/chat\?new=\d+/);
});
