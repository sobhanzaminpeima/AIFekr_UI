// Captures /home at the reference size from the local preview (synthetic data).
import { chromium } from "@playwright/test";
const [url, out, lang] = process.argv.slice(2);
const b = await chromium.launch({ channel: "msedge" });
const ctx = await b.newContext({ viewport: { width: 1672, height: 941 }, colorScheme: "dark", locale: lang === "en" ? "en-US" : "fa-IR" });
await ctx.addInitScript(() => localStorage.setItem("aifekr-announce-live-v1", "1"));
if (lang) await ctx.addCookies([{ name: "aifekr_lang", value: lang, url }, { name: "lang", value: lang, url }, { name: "NEXT_LOCALE", value: lang, url }]);
const p = await ctx.newPage();
await p.goto(url, { waitUntil: "networkidle" });
await p.addStyleTag({ content: "*{animation:none!important;transition:none!important}" });
await p.waitForTimeout(800);
await p.screenshot({ path: out });
await b.close();
