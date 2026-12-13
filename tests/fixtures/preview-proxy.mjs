// Local preview only: serves the browser-side /api/* calls with synthetic data
// and forwards everything else to the UI server. No real accounts or backend.
// Usage: node tests/fixtures/preview-proxy.mjs <listenPort> <uiPort>
import { createServer, request } from "node:http";

const [port, ui] = [Number(process.argv[2] || 3150), Number(process.argv[3] || 3148)];
const json = {
  "/api/credits/costs": { costs: { chat: 2, image_standard: 5, image_hd: 10 } },
  "/api/app/dashboard": { firstName: null, recent: [], usage: { days: [3, 5, 2, 8, 4, 6, 9], thisWeek: 28, lastWeek: 19 }, commissionPercent: 0 },
  "/api/credits/usage-summary": { wallets: { aiCredits: 1240, mediaCredits: 300, voiceMinutes: 12 }, breakdown: [{ type: "voice_studio", count: 14, creditsSpent: 700 }, { type: "chat", count: 40, creditsSpent: 80 }], totalCreditsSpent30d: 780, sinceIso: "2026-11-12T00:00:00.000Z" },
  "/api/crm/contacts": { contacts: [
    { id: "t1", name: "Test Lead One", phone: "+90 555 000 0001", email: null, company: "Example Realty", status: "lead", source: "instagram", createdAt: "2026-12-05T10:00:00Z", lastContact: null, totalSpent: 0 },
    { id: "t3", name: "Test Lead Three", phone: null, email: null, company: null, status: "lead", source: "website", createdAt: "2026-12-09T10:00:00Z", lastContact: null, totalSpent: 0 },
    { id: "t4", name: "Test Customer Four", phone: null, email: null, company: null, status: "customer", source: "referral", createdAt: "2026-10-20T10:00:00Z", lastContact: null, totalSpent: 0 },
    { id: "t2", name: "مشتری آزمایشی", phone: null, email: "demo@example.test", company: null, status: "customer", source: "instagram", createdAt: "2026-11-02T10:00:00Z", lastContact: null, totalSpent: 0 },
  ] },
  "/api/crm/module-access": { access: { "crm.property": true, "crm.owner": true, "crm.viewingScheduler": true, "crm.matchView": true, "crm.performanceReport": true } },
  "/api/crm/viewings": { viewings: [
    { id: "w1", propertyId: "p1", contactId: "t1", assignedToId: null, scheduledAt: "2026-12-30T10:00:00Z", durationMin: 30, status: "scheduled", feedback: null, feedbackRating: null, property: { id: "p1", title: "Test 2-bed flat", address: "Sample street" }, contact: { id: "t1", name: "Test Lead One", phone: null }, assignedTo: null },
    { id: "w2", propertyId: "p2", contactId: "t2", assignedToId: null, scheduledAt: "2026-12-08T10:00:00Z", durationMin: 30, status: "done", feedback: null, feedbackRating: null, property: { id: "p2", title: "Synthetic studio", address: "Sample street" }, contact: { id: "t2", name: "مشتری آزمایشی", phone: null }, assignedTo: null }] },
  "/api/real-estate/status": { business: { name: "Test Realty", realEstateType: null }, role: "OWNER", flags: {}, today: { leads: 4, newLeads7d: 2, properties: 2, available: 1, tasksDue: 1, viewings7d: 1 }, lastImport: null },
  "/api/crm/pipelines": { pipelines: [{ id: "pl1", name: "فروش", stages: [{ id: "st1", name: "سرنخ جدید", nameEn: "New lead", order: 1 }, { id: "st2", name: "در تماس", nameEn: "Contacted", order: 2 }, { id: "st3", name: "مذاکره", nameEn: "Negotiation", order: 3 }, { id: "st4", name: "پیشنهاد", nameEn: "Proposal", order: 4 }, { id: "st5", name: "برنده", nameEn: "Won", order: 5, isWon: true }, { id: "st6", name: "از دست رفته", nameEn: "Lost", order: 6, isLost: true }] }] },
  "/api/crm/deals": { deals: [
    { id: "d1", title: "Synthetic deal A", value: 12000000, currency: "IRT", stageId: "st1", status: "open", createdAt: "2026-12-02T10:00:00Z", updatedAt: "2026-12-10T10:00:00Z", contactId: "t1", contact: { name: "Test Lead One" } },
    { id: "d2", title: "Synthetic deal B", value: 30000000, currency: "IRT", stageId: "st3", status: "open", createdAt: "2026-11-10T10:00:00Z", updatedAt: "2026-11-15T10:00:00Z", contactId: "t2", contact: { name: "مشتری آزمایشی" } },
    { id: "d3", title: "Synthetic deal C", value: 18000000, currency: "IRT", stageId: "st5", status: "won", wonAt: "2026-12-06T10:00:00Z", createdAt: "2026-11-01T10:00:00Z", updatedAt: "2026-12-06T10:00:00Z", contactId: "t4" },
    { id: "d4", title: "Synthetic deal D", value: 9000000, currency: "IRT", stageId: "st5", status: "won", wonAt: "2026-11-12T10:00:00Z", createdAt: "2026-10-12T10:00:00Z", updatedAt: "2026-11-12T10:00:00Z", contactId: "t2" },
    { id: "d5", title: "Synthetic deal E", value: 7000000, currency: "IRT", stageId: "st6", status: "lost", createdAt: "2026-10-05T10:00:00Z", updatedAt: "2026-10-25T10:00:00Z", contactId: "t2" }] },
  "/api/crm/tasks": { tasks: [
    { id: "k1", title: "Call back about the synthetic offer", dueDate: "2026-12-10T10:00:00Z", status: "pending", contact: { id: "t1", name: "Test Lead One" } },
    { id: "k2", title: "Send synthetic proposal", dueDate: "2026-12-20T10:00:00Z", status: "pending", contact: { id: "t2", name: "مشتری آزمایشی" } },
    { id: "k3", title: "Prepare monthly test report", dueDate: null, status: "pending", contact: null }] },
  "/api/accounting/dashboard": { cashBalance: 48000000, receivablesOutstanding: 12000000, payablesOutstanding: 3500000, monthRevenue: 26000000, monthExpense: 9400000, monthNetProfit: 16600000, trend: [{ label: "Oct", revenue: 18000000, expense: 8000000 }, { label: "Nov", revenue: 22000000, expense: 9100000 }, { label: "Dec", revenue: 26000000, expense: 9400000 }], expenseByCategory: [], pendingCommissions: [], bankUnreconciledCount: 0, shortTermRental: { activeUnits: 0, monthManagementFeeTotal: 0, pendingStatements: 0 }, overdueInvoices: [{ id: "i1", invoiceNumber: "INV-TEST-7", total: 4200000, dueDate: null, contactName: "Example Client" }] },
  "/api/crm/projects": { projects: [{ id: "pj1", name: "Synthetic tower project", status: "active", startDate: "2026-11-01T00:00:00Z", endDate: "2027-02-01T00:00:00Z", property: { city: "Sample City", address: "Sample street" } }, { id: "pj2", name: "Test project without dates", status: "on_hold", startDate: null, endDate: null, property: null }] },
  "/api/crm/properties": { properties: [
    { id: "p1", title: "Test 2-bed flat", listingType: "sell", propertyType: "apartment", price: 4500000000, currency: "IRT", city: "Sample City", bedrooms: 2, areaSqm: 95, status: "available" },
    { id: "p3", title: "Synthetic villa", listingType: "sell", propertyType: "villa", price: 12000000000, currency: "IRT", city: "Sample City", bedrooms: 4, areaSqm: 320, status: "available" },
    { id: "p4", title: "Synthetic office", listingType: "rent", propertyType: "office", price: 60000000, currency: "IRT", city: "Test District", bedrooms: null, areaSqm: 120, status: "available" },
    { id: "p2", title: "Synthetic studio", listingType: "rent", propertyType: "apartment", price: 25000000, currency: "IRT", city: null, bedrooms: 1, status: "rented" },
  ] },
  "/api/social/content-ideas": { ideas: [{ title: "سه اشتباه رایج هنگام خرید خانه", format: "carousel", why: "test" }, { title: "پشت صحنهٔ یک روز کاری", format: "reel", why: "test" }] },
  "/api/social/brand-profile": { profile: { businessName: "برند آزمایشی", industry: "real_estate" } },
  "/api/video-factory/catalog": { capabilities: { silentOnly: false, musicAvailable: true }, templates: [], packages: [] },
  "/api/video-factory/economy": { quote: null, orders: [] },
  "/api/voice-studio": {
    access: { planAllowed: true, storageReady: true },
    policy: { enabled: true, paidAccess: true, version: 1, maxCharacters: 5000, maxDurationSeconds: 300, creditsPerInterval: 50, billingInterval: 30, allowedModels: ["test_model"], allowedVoices: ["v-a", "v-b"] },
    catalog: { models: [{ id: "test_model", name: "Test multilingual model", languages: [{ id: "fa", name: "فارسی" }, { id: "en", name: "English" }], maxCharacters: 5000, style: true, speakerBoost: true }], voices: [{ id: "v-a", name: "Test voice A", preview: null, labels: { gender: "female" } }, { id: "v-b", name: "Test voice B", preview: null, labels: { gender: "male" } }] },
    catalogError: null, credits: 1240, presets: [],
    projects: [{ id: "v1", name: "Test ad voice-over", text: "این یک متن آزمایشی است.", language: "fa", archivedAt: null, updatedAt: "2026-12-10T09:00:00.000Z" }] },
  "/api/projects": { projects: [] },
  "/api/social/instagram/status": { connected: true, igUsername: "example.test.shop", posts: [{ id: "q1", caption: "Synthetic test post: new studio flat tour", scheduledFor: "2026-12-15T09:00:00Z", status: "scheduled" }, { id: "q2", caption: "Synthetic test post: 3 tips for buyers", scheduledFor: "2026-12-17T15:30:00Z", status: "scheduled" }] },
  "/api/social/instagram/analytics": { igUsername: "example.test.shop", current: { followersCount: 1418, mediaCount: 46 }, analysis: { followerDelta: 38, daysTracked: 28, growthRatePct: 33.3, engagementRatePct: 4.2 }, trend: [{ date: "2026-11-13T00:00:00Z", followersCount: 1295, mediaCount: 42 }, { date: "2026-11-14T00:00:00Z", followersCount: 1306, mediaCount: 42 }, { date: "2026-11-15T00:00:00Z", followersCount: 1305, mediaCount: 43 }, { date: "2026-11-16T00:00:00Z", followersCount: 1316, mediaCount: 43 }, { date: "2026-11-17T00:00:00Z", followersCount: 1327, mediaCount: 43 }, { date: "2026-11-18T00:00:00Z", followersCount: 1326, mediaCount: 43 }, { date: "2026-11-19T00:00:00Z", followersCount: 1337, mediaCount: 43 }, { date: "2026-11-20T00:00:00Z", followersCount: 1348, mediaCount: 44 }, { date: "2026-11-21T00:00:00Z", followersCount: 1347, mediaCount: 44 }, { date: "2026-11-22T00:00:00Z", followersCount: 1358, mediaCount: 44 }, { date: "2026-11-23T00:00:00Z", followersCount: 1369, mediaCount: 44 }, { date: "2026-11-24T00:00:00Z", followersCount: 1368, mediaCount: 44 }, { date: "2026-11-25T00:00:00Z", followersCount: 1379, mediaCount: 45 }, { date: "2026-11-26T00:00:00Z", followersCount: 1390, mediaCount: 45 }, { date: "2026-11-27T00:00:00Z", followersCount: 1389, mediaCount: 45 }, { date: "2026-11-28T00:00:00Z", followersCount: 1400, mediaCount: 45 }, { date: "2026-11-29T00:00:00Z", followersCount: 1411, mediaCount: 45 }, { date: "2026-11-30T00:00:00Z", followersCount: 1410, mediaCount: 46 }], recentMedia: [
    { id: "m1", caption: "Synthetic reel one", mediaType: "VIDEO", mediaProductType: "REELS", mediaUrl: null, thumbnailUrl: null, permalink: "https://example.test/p/1", timestamp: "2026-12-10T10:00:00Z", likeCount: 120, commentsCount: 14, views: 2300, reach: 1900, saved: 9 },
    { id: "m2", caption: "Synthetic carousel", mediaType: "CAROUSEL_ALBUM", mediaProductType: "FEED", mediaUrl: null, thumbnailUrl: null, permalink: "https://example.test/p/2", timestamp: "2026-12-08T10:00:00Z", likeCount: 64, commentsCount: 6, views: null, reach: 800, saved: 3 },
    { id: "m3", caption: "Synthetic image post", mediaType: "IMAGE", mediaProductType: "FEED", mediaUrl: null, thumbnailUrl: null, permalink: "https://example.test/p/3", timestamp: "2026-12-05T10:00:00Z", likeCount: 41, commentsCount: 2, views: null, reach: 610, saved: 1 }],
    mediaBreakdown: {}, analysis: { dataConfidence: "ok", totalFollowers: 1418, followerDelta: 126, daysTracked: 18, buckets: { weekly: [], monthly: [] }, growthRatePct: 4.2, engagementRatePct: 7.9, audienceQualityPct: 38.5, correlations: [{ type: "REELS", posts: 1, avgViews: 2300, avgEngagement: 143 }, { type: "CAROUSEL_ALBUM", posts: 1, avgViews: 0, avgEngagement: 73 }, { type: "IMAGE", posts: 1, avgViews: 0, avgEngagement: 44 }], insights: [{ code: "reels_outperform_static", severity: "info", facts: {} }, { code: "healthy_growth", severity: "info", facts: {} }] }, mediaError: null },
  "/api/social/content-ideas": { ideas: [{ title: "Behind the scenes of a viewing", format: "Reel", why: "Synthetic idea for testing" }, { title: "Buyer checklist", format: "Carousel", why: "Synthetic idea for testing" }], isGeneric: true },
  "/api/seo/sites": { sites: [{ id: "s1", url: "https://example.test/", name: "Example Test Site", lastScore: 82, autoAudit: true, frequency: "weekly" }], limit: 3 },
  "/api/seo/sites/s1/audits": { site: { id: "s1" }, audits: [
    { id: "a3", score: 82, mobileScore: 76, pagesCrawled: 24, failCount: 2, warnCount: 7, passCount: 41, source: "auto", createdAt: "2026-12-10T08:00:00.000Z" },
    { id: "a2", score: 74, mobileScore: 70, pagesCrawled: 22, failCount: 4, warnCount: 9, passCount: 36, source: "auto", createdAt: "2026-12-03T08:00:00.000Z" },
    { id: "a1", score: 68, mobileScore: 61, pagesCrawled: 20, failCount: 6, warnCount: 10, passCount: 30, source: "manual", createdAt: "2026-11-26T08:00:00.000Z" },
  ] },
  "/api/seo/gsc/status": { connected: false, siteUrl: null },
  "/api/learn/courses": { courses: [
    { id: "c1", title: "دورهٔ آزمایشی هوش مصنوعی کاربردی", description: "", coverUrl: null, durationMinutes: 300, moduleCount: 5, recommended: true, progress: [{ id: "p1", state: "IN_PROGRESS", progressPercent: 55, certificateId: null }] },
    { id: "c2", title: "Test Course: Prompt Basics", description: "", coverUrl: null, durationMinutes: 120, moduleCount: 3, recommended: true, progress: [{ id: "p2", state: "COMPLETED", progressPercent: 100, certificateId: "cert1" }] },
    { id: "c3", title: "دورهٔ نمونهٔ تحلیل داده", description: "", coverUrl: null, durationMinutes: 240, moduleCount: 4, recommended: true, progress: [] },
  ], nextCursor: null, profile: null, majors: [] },
  "/api/accounting/commissions": { records: [] },
  "/api/accounting/reports/cash-flow-forecast": { forecast: [] },
  "/api/accounting/expenses": { expenses: [] },
  "/api/accounting/fiscal-periods": { periods: [] },
  "/api/accounting/workspace-mode": { mode: "service", baseCurrency: "IRT", suggested: "service", canChange: true },
  "/api/crm/invoices": { invoices: [
    { id: "inv1", invoiceNumber: "INV-T-104", status: "paid", total: 18000000, currency: "IRT", issueDate: "2026-12-10T08:00:00.000Z", dueDate: null, contact: { id: "t1", name: "Test Lead One" }, subtotal: 18000000, taxTotal: 0, discount: 0, notes: null, items: [] },
    { id: "inv2", invoiceNumber: "INV-T-103", status: "sent", total: 25000000, currency: "IRT", issueDate: "2026-12-08T08:00:00.000Z", dueDate: "2026-12-01T00:00:00.000Z", contact: { id: "t2", name: "مشتری آزمایشی" }, subtotal: 25000000, taxTotal: 0, discount: 0, notes: null, items: [] },
    { id: "inv3", invoiceNumber: "INV-T-102", status: "partial", total: 9000000, currency: "IRT", issueDate: "2026-12-02T08:00:00.000Z", dueDate: null, contact: { id: "t1", name: "Test Lead One" }, subtotal: 9000000, taxTotal: 0, discount: 0, notes: null, items: [] },
  ] },
  "/api/accounting/journal-entries": { entries: [
    { id: "j1", entryDate: "2026-12-11T09:00:00.000Z", memo: "دریافت از مشتری آزمایشی", sourceRef: null, postedBy: "u", isReversed: false, reversesEntryId: null, lines: [{ id: "l1", debit: 18000000, credit: 0, memo: null, account: { code: "1100", name: "بانک", nameEn: "Bank", nameDe: null, nameTr: null } }] },
    { id: "j2", entryDate: "2026-12-10T09:00:00.000Z", memo: "Test ad spend", sourceRef: null, postedBy: "u", isReversed: false, reversesEntryId: null, lines: [{ id: "l2", debit: 4200000, credit: 0, memo: null, account: { code: "5200", name: "تبلیغات", nameEn: "Ads", nameDe: null, nameTr: null } }] },
  ] },
};

const csProjects = new Map();
createServer((req, res) => {
  const path = (req.url || "/").split("?")[0];
  // MOCK_HOST=1: an Airbnb-host account (str_host) with two synthetic units.
  if (process.env.MOCK_HOST === "1" && path === "/api/accounting/workspace-mode") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify({ mode: "str_host", suggested: "str_host", baseCurrency: "IRT" })); }
  if (path === "/api/crm/str-portfolio") {
    const d = (n) => new Date(Date.now() + n * 86400000).toISOString();
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ totals: { income: 42000000, expenses: 6500000, managementFee: 8400000, ownerShare: 27100000, occupancyPercent: 64 }, units: [
      { id: "u1", title: "Test loft A", currency: "IRT", bookedNights: 21, occupancyPercent: 70, gross: 30000000, expenseTotal: 4000000, netProfit: 26000000, managementFee: 6000000, ownerShare: 20000000, owner: { name: "Test Owner" }, icalConnected: true, bookings: [{ id: "b1", checkIn: d(0), checkOut: d(3), guestName: "Synthetic Guest", guestPhone: null, status: "confirmed" }] },
      { id: "u2", title: "Synthetic studio B", currency: "IRT", bookedNights: 17, occupancyPercent: 57, gross: 12000000, expenseTotal: 2500000, netProfit: 9500000, managementFee: 2400000, ownerShare: 7100000, owner: null, icalConnected: false, bookings: [] }] }));
  }
  // Synthetic image generation (returns a bundled picture) and brand-memory save.
  if (path === "/api/crm/tasks" && req.method === "PUT") { req.resume(); res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify({ task: { status: "done" } })); }
  if (path === "/api/image/generate" && req.method === "POST") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify({ images: [{ id: "img1", url: `http://${req.headers.host}/art/student-hero.webp` }], credits_used: 5 })); }
  if (path === "/api/voice-studio" && req.method === "POST") { let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => { const b = JSON.parse(raw || "{}"); res.writeHead(200, { "content-type": "application/json" }); if (b.action === "save") return res.end(JSON.stringify({ project: { id: b.id || "v1", name: b.name, text: b.text, language: b.language, archivedAt: null, updatedAt: new Date().toISOString() } })); if (b.action === "generate") return res.end(JSON.stringify({ generation: { id: "g1", status: "READY", segmentIndex: b.segmentIndex, durationMs: 6200, chargedCredits: 50, reservedCredits: 50, refundedCredits: 0, waveform: JSON.stringify(Array.from({ length: 80 }, (_, i) => 0.2 + Math.abs(Math.sin(i / 3)) * 0.7)), createdAt: new Date().toISOString(), errorCode: null } })); res.end(JSON.stringify({ ok: true })); }); return; }
  if (path === "/api/social/brand-profile" && req.method === "POST") { req.resume(); res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify({ ok: true })); }
  // Synthetic content-studio projects, kept in memory for this proxy run.
  if (path.startsWith("/api/social/content-projects") || path === "/api/social/source-extract") {
    let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => {
      const body = raw ? JSON.parse(raw) : {}; const send = (code, d) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(d)); };
      if (path === "/api/social/source-extract") return send(200, { url: body.url, title: "صفحهٔ آزمایشی", text: "این متن آزمایشی از یک صفحهٔ وب خوانده شده است. ".repeat(8) });
      const id = path.split("/")[4];
      const now = new Date().toISOString();
      if (!id && req.method === "GET") return send(200, { projects: [...csProjects.values()].filter((p) => p.status !== "archived").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) });
      if (!id && req.method === "POST") { const p = { id: "cp" + (csProjects.size + 1), mode: "idea", title: String(body.topic || "Untitled").slice(0, 60), topic: "", sourceUrl: null, sourceText: null, tone: "", stage: "idea", status: "draft", angles: [], pickedAngle: null, script: "", hashtags: "", versions: {}, reviews: {}, campaign: null, createdAt: now, ...body, updatedAt: now }; csProjects.set(p.id, p); return send(201, { project: p }); }
      const p = csProjects.get(id); if (!p) return send(404, { error: "Not found" });
      if (req.method === "PATCH") { Object.assign(p, body, { updatedAt: now }); return send(200, { project: p }); }
      if (req.method === "DELETE") { csProjects.delete(id); return send(200, { ok: true }); }
      return send(200, { project: p });
    });
    return;
  }
  // Synthetic social generator (SSE like the main site): three angle sections or a 7-day plan.
  if (path === "/api/social/generate" && req.method === "POST") {
    let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => {
      const body = JSON.parse(raw || "{}");
      const md = body.type === "calendar"
        ? [1, 2, 3, 4, 5, 6, 7].map((d) => `## روز ${d}\n- نوع: آموزشی\n- هوک: متن آزمایشی روز ${d}\n- ایدهٔ اصلی: محتوای آزمایشی`).join("\n\n")
        : ["آموزشی", "داستانی", "ترویجی"].map((k, i) => `## پست ${i + 1} — ${k}\n**متن:**\nاین یک متن آزمایشی ${k} برای «${String(body.topic).slice(0, 40)}» است که برای نمایش ساخته شده.\n**بهترین زمان:** شنبه ۱۹\n**هشتگ‌ها:** #آزمایشی #نمونه`).join("\n\n") + "\n\n## استراتژی کمپین\nمتن آزمایشی.";
      res.writeHead(200, { "content-type": "text/event-stream" });
      for (let i = 0; i < md.length; i += 40) res.write(`data: ${JSON.stringify({ text: md.slice(i, i + 40) })}\n\n`);
      res.end("data: [DONE]\n\n");
    });
    return;
  }
  if (path === "/api/social/quality" && req.method === "POST") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify({ score: 78, band: "good", findings: [{ code: "cta", message: "یک دعوت به اقدام روشن اضافه کنید." }] })); }
  if (path === "/api/chat" && req.method === "POST") {
    res.writeHead(200, { "content-type": "text/event-stream", "X-Conversation-Id": "conv-preview" });
    const chunks = ["این یک ", "پاسخ **نمایشی** ", "از سرور پیش‌نمایش محلی است؛ ", "مدل واقعی صدا زده نشد."];
    let i = 0;
    const t = setInterval(() => {
      if (i < chunks.length) res.write(`data: ${JSON.stringify({ text: chunks[i++] })}\n\n`);
      else if (i++ === chunks.length) res.write(`data: ${JSON.stringify({ actions: [{ id: "act_preview", summary: "ساخت تسک پیگیری برای Test Lead One (نمایشی)", expiresAt: new Date(Date.now() + 600000).toISOString() }] })}\n\n`);
      else { res.end("data: [DONE]\n\n"); clearInterval(t); }
    }, 250);
    return;
  }
  if (path.startsWith("/api/orchestrator/action/")) {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ status: req.method === "DELETE" ? "REJECTED" : "EXECUTED" }));
  }
  if (path.startsWith("/api/seo/audits/")) {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ audit: { id: "a3", score: 82, createdAt: "2026-12-10T08:00:00.000Z" }, pages: [], siteIssues: [], diff: null }));
  }
  if (path.startsWith("/api/")) {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify(json[path] ?? {}));
  }
  const fwd = request({ host: "localhost", port: ui, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode || 502, r.headers); r.pipe(res); });
  fwd.on("error", () => { res.writeHead(502); res.end("UI server not running"); });
  req.pipe(fwd);
}).listen(port, () => console.log(`preview on http://localhost:${port}/home`));
