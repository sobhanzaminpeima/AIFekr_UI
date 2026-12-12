// Local preview only: serves the browser-side /api/* calls with synthetic data
// and forwards everything else to the UI server. No real accounts or backend.
// Usage: node tests/fixtures/preview-proxy.mjs <listenPort> <uiPort>
import { createServer, request } from "node:http";

const [port, ui] = [Number(process.argv[2] || 3150), Number(process.argv[3] || 3148)];
const json = {
  "/api/credits/costs": { costs: { chat: 2 } },
  "/api/app/dashboard": { firstName: null, recent: [], usage: { days: [3, 5, 2, 8, 4, 6, 9], thisWeek: 28, lastWeek: 19 }, commissionPercent: 0 },
  "/api/credits/usage-summary": { wallets: { aiCredits: 1240, mediaCredits: 300, voiceMinutes: 12 }, breakdown: [{ type: "voice_studio", count: 14, creditsSpent: 700 }, { type: "chat", count: 40, creditsSpent: 80 }], totalCreditsSpent30d: 780, sinceIso: "2026-11-12T00:00:00.000Z" },
  "/api/crm/contacts": { contacts: [
    { id: "t1", name: "Test Lead One", phone: "+90 555 000 0001", email: null, company: "Example Realty", status: "lead", lastContact: null, totalSpent: 0 },
    { id: "t2", name: "مشتری آزمایشی", phone: null, email: "demo@example.test", company: null, status: "customer", lastContact: null, totalSpent: 0 },
  ] },
  "/api/accounting/dashboard": { cashBalance: 48000000, receivablesOutstanding: 12000000, payablesOutstanding: 3500000, monthRevenue: 26000000, monthExpense: 9400000, monthNetProfit: 16600000, trend: [{ label: "Oct", revenue: 18000000, expense: 8000000 }, { label: "Nov", revenue: 22000000, expense: 9100000 }, { label: "Dec", revenue: 26000000, expense: 9400000 }], expenseByCategory: [], pendingCommissions: [], bankUnreconciledCount: 0, shortTermRental: { activeUnits: 0, monthManagementFeeTotal: 0, pendingStatements: 0 }, overdueInvoices: [{ id: "i1", invoiceNumber: "INV-TEST-7", total: 4200000, dueDate: null, contactName: "Example Client" }] },
  "/api/crm/properties": { properties: [
    { id: "p1", title: "Test 2-bed flat", listingType: "sell", propertyType: "apartment", price: 4500000000, currency: "IRT", city: "Sample City", bedrooms: 2, status: "available" },
    { id: "p2", title: "Synthetic studio", listingType: "rent", propertyType: "apartment", price: 25000000, currency: "IRT", city: null, bedrooms: 1, status: "rented" },
  ] },
  "/api/voice-studio": { projects: [{ id: "v1", name: "Test ad voice-over", language: "fa", archivedAt: null, updatedAt: "2026-12-10T09:00:00.000Z" }], credits: 1240 },
  "/api/projects": { projects: [] },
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

createServer((req, res) => {
  const path = (req.url || "/").split("?")[0];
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
