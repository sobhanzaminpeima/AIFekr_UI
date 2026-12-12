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
  "/api/accounting/dashboard": { cashBalance: 48000000, receivablesOutstanding: 12000000, payablesOutstanding: 3500000, monthRevenue: 26000000, monthExpense: 9400000, monthNetProfit: 16600000, trend: [{ label: "Oct", revenue: 18000000, expense: 8000000 }, { label: "Nov", revenue: 22000000, expense: 9100000 }, { label: "Dec", revenue: 26000000, expense: 9400000 }], expenseByCategory: [], overdueInvoices: [{ id: "i1", invoiceNumber: "INV-TEST-7", total: 4200000, dueDate: null, contactName: "Example Client" }] },
  "/api/crm/properties": { properties: [
    { id: "p1", title: "Test 2-bed flat", listingType: "sell", propertyType: "apartment", price: 4500000000, currency: "IRT", city: "Sample City", bedrooms: 2, status: "available" },
    { id: "p2", title: "Synthetic studio", listingType: "rent", propertyType: "apartment", price: 25000000, currency: "IRT", city: null, bedrooms: 1, status: "rented" },
  ] },
  "/api/voice-studio": { projects: [{ id: "v1", name: "Test ad voice-over", language: "fa", archivedAt: null, updatedAt: "2026-12-10T09:00:00.000Z" }], credits: 1240 },
  "/api/projects": { projects: [] },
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
  if (path.startsWith("/api/")) {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify(json[path] ?? {}));
  }
  const fwd = request({ host: "localhost", port: ui, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode || 502, r.headers); r.pipe(res); });
  fwd.on("error", () => { res.writeHead(502); res.end("UI server not running"); });
  req.pipe(fwd);
}).listen(port, () => console.log(`preview on http://localhost:${port}/home`));
