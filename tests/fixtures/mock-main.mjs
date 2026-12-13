// Synthetic stand-in for the main site's server-side endpoints the UI server
// calls (/api/app/shell, /api/public/site). Test data only; no real accounts.
// Usage: node tests/fixtures/mock-main.mjs <port>
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
// The CRM page wording (crmCopy from the main site), exported once for local runs.
// Studio wording (chatCopy/createCopy/voiceCopy/factoryCopy), exported once for local runs; only sent on studio pages.
const studio = JSON.parse(readFileSync(new URL("./studio-copy.json", import.meta.url), "utf8"));
const crmCopy = JSON.parse(readFileSync(new URL("./crm-copy.json", import.meta.url), "utf8"));

const port = Number(process.argv[2] || 3199);
const copy = {
  nav: { home: "Home", chat: "Chat", settings: "Settings", credits: "Credits", projects: "Projects", logout: "Log out" },
  notifications: { bellTooltip: "Notifications", empty: "Nothing new", markAllRead: "Mark all read", justNow: "now", minutesAgo: "{n}m", hoursAgo: "{n}h", daysAgo: "{n}d" },
  tools: [], assistants: [{ href: "/assistants/teacher", label: "Teacher" }, { href: "/assistants/translator", label: "Translator" }, { href: "/assistants/code-expert", label: "Code expert" }, { href: "/assistants/travel-agent", label: "Travel agent" }, { href: "/assistants/fitness-coach", label: "Fitness coach" }], planNames: { PRO: "Pro" }, untitledChat: "Untitled chat",
  support: { title: "Support", launcherLabel: "Support", placeholder: "", greeting: "", starters: [], unavailable: "", rateLimited: "", genericError: "", sourcesLabel: "", send: "Send", close: "Close", expand: "", collapse: "", initial: "A", color: "#ea580c", tint: "#ea580c22" },
};
const shell = (lang) => ({
  lang, metadata: { title: "AIFekr" },
  user: { name: lang === "fa" ? "سارا آزمایشی" : "Test User", plan: "PRO", planName: "Pro", role: process.env.MOCK_ROLE || "USER", accountType: null, credits: 1240, pendingPaymentCount: 0, studentWorkspaceEnabled: false, showFitness: false },
  proTools: [{ key: "crm", href: "/crm", icon: "Users", label: lang === "fa" ? "CRM" : "CRM", unlocked: true, requiredPlan: null, highlight: null, recommended: true }],
  access: { crmPlanActive: true, hasPack: false, hasBusinessAccess: true, fitnessOnly: false, hideBusiness: false },
  banners: { expired: false, expiresAt: null, trial: null },
  conversations: [{ id: "conv-test-1", title: lang === "fa" ? "ایده‌های تبلیغ ملک" : "Property ad ideas", updatedAt: "2026-12-11T10:00:00.000Z", projectId: null }],
  accountingAccess: { allowed: true, restricted: false }, accounting: {}, crm: crmCopy[lang === "fa" ? "fa" : "en"],
  copy, model: { destinations: [] }, chat: null, voice: null, factory: null, personal: null,
});
const site = (lang) => ({ lang, growthModule: null, seo: { metadata: { title: "AIFekr" }, jsonLd: [] }, copy: { hero: "", intro: "", noPromise: "", credits: "", creditsDesc: "" }, plans: [], features: [], solutions: [], guides: [], guidesUpdatedAt: "", faq: [], costs: { imageStandard: 0, imageHd: 0, video5s: 0, video10s: 0 }, contact: { email: "", phone: "", address: "", telegram: "" }, auth: null });

createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  const lang = /lang=en/.test(req.headers.cookie || "") ? "en" : url.searchParams.get("lang") || "fa";
  const body = url.pathname === "/api/app/shell" ? shell(lang) : url.pathname === "/api/public/site" ? site(lang) : null;
  const page = (url.searchParams.get("path") || "").split("?")[0];
  if (body && url.pathname === "/api/app/shell") {
    const L = lang === "fa" ? "fa" : "en";
    if (["/image/generate", "/music/generate", "/video/generate", "/create"].includes(page) || (process.env.MOCK_CHAT === "1" && (page === "/chat" || page.startsWith("/chat/")))) body.chat = { ...studio.chat[L], create: studio.create[L], industrySlug: null, characters: null, musicGenres: studio.chat[L].musicGenres ?? ["Pop", "Ambient"] };
    if (page === "/voice-studio") body.voice = studio.voice[L];
    if (page === "/video-factory") body.factory = studio.factory[L];
  }
  res.writeHead(body ? 200 : 404, { "content-type": "application/json" });
  res.end(JSON.stringify(body ?? { error: "not mocked" }));
}).listen(port, () => console.log(`mock main on ${port}`));
