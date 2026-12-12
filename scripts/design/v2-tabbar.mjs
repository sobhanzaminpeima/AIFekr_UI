// Mobile bottom navigation: screenshots and checks (overlap, tap targets, active state).
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] || "http://localhost:3150", out = "screenshots/v2-tabbar";
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "msedge" });
let bad = 0;
for (const [lang, theme, w] of [["fa", "dark", 390], ["fa", "light", 390], ["en", "dark", 390], ["fa", "dark", 320], ["fa", "dark", 768]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: 844 }, hasTouch: true });
  await ctx.addInitScript((t) => { localStorage.setItem("aifekr-announce-live-v1", "1"); localStorage.setItem("theme", t); }, theme);
  await ctx.addCookies([{ name: "lang", value: lang, url: base }]);
  const p = await ctx.newPage();
  for (const path of ["/home", "/accounting", "/learn"]) {
    await p.goto(base + path, { waitUntil: "networkidle" }); await p.waitForTimeout(600);
    const r = await p.evaluate(() => { const n = document.querySelector(".ccx-tabbar"); const items = [...(n?.children || [])].map((e) => { const b = e.getBoundingClientRect(); return { h: Math.round(b.height), w: Math.round(b.width), cur: e.getAttribute("aria-current") }; }); return { shown: !!n && getComputedStyle(n).display !== "none", items: items.length, minTap: Math.min(...items.map((i) => Math.min(i.h, i.w))), active: items.findIndex((i) => i.cur === "page"), overflow: document.documentElement.scrollWidth - innerWidth }; });
    const ok = r.shown && r.items === 5 && r.minTap >= 44 && r.overflow <= 0 && r.active >= 0;
    if (!ok) bad++;
    console.log(ok ? "ok " : "BAD", lang, theme, w, path, JSON.stringify(r));
    await p.screenshot({ path: `${out}/${path.slice(1)}-${lang}-${theme}-${w}.png` });
  }
  await ctx.close();
}
await b.close(); console.log(bad ? bad + " problem(s)" : "all clean"); process.exit(bad ? 1 : 0);
