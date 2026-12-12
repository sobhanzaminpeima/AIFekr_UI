// One screenshot of a page against the local preview: node scripts/design/v2-shot.mjs <path> <file> [w] [h] [theme] [full] [lang]
import { chromium } from "@playwright/test";
const [,, path, file, w = "1448", h = "1086", theme = "dark", full = "", lang = "fa"] = process.argv;
const b = await chromium.launch({ channel: "msedge" }); const ctx = await b.newContext({ viewport: { width: +w, height: +h } });
await ctx.addInitScript((t) => { localStorage.setItem("aifekr-announce-live-v1", "1"); localStorage.setItem("theme", t); }, theme);
await ctx.addCookies([{ name: "lang", value: lang, url: "http://localhost:3150" }]);
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.goto("http://localhost:3150" + path, { waitUntil: "networkidle" }); await p.waitForTimeout(800);
console.log(JSON.stringify({ ...(await p.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth, crashed: /صفحه آماده نشد|didn.t load/.test(document.body.innerText) }))), errs }));
await p.screenshot({ path: file, fullPage: full === "full" }); await b.close();
