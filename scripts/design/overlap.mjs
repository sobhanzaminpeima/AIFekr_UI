// Checks at several widths that no stage element overlaps the right panel and there is no page overflow.
import { chromium } from "@playwright/test";
const b = await chromium.launch({ channel: "msedge" });
for (const [w, h] of [[1920,1080],[1672,941],[1440,900],[1366,1019],[1366,768],[1280,800],[1024,768],[768,1024],[390,844],[320,700]]) {
  for (const lang of ["fa", "en"]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: lang === "en" ? "en-US" : "fa-IR" });
    await ctx.addInitScript(() => localStorage.setItem("aifekr-announce-live-v1", "1"));
    const p = await ctx.newPage(); await p.goto(process.argv[2], { waitUntil: "networkidle" });
    const r = await p.evaluate(() => {
      const box = (s) => document.querySelector(s)?.getBoundingClientRect();
      const a = box(".cc-aside"); const hits = [];
      for (const s of [".cc-composer", ".cc-chips", ".cc-stage-wrap", ".cc-hero h1"]) {
        const e = box(s); if (a && e && a.width && getComputedStyle(document.querySelector(".cc-aside")).display !== "none" && e.right > a.left + 1 && e.left < a.right - 1 && e.bottom > a.top && e.top < a.bottom) hits.push(s);
      }
      return { overflow: document.documentElement.scrollWidth - innerWidth, hits };
    });
    console.log(w + "x" + h, lang, JSON.stringify(r));
    if (w === 1366 && h === 1019) await p.screenshot({ path: `design/compare/w1366-${lang}.png` });
    await ctx.close();
  }
}
await b.close();
