// V2 module pages: screenshots (dark/light, fa/en, desktop/mobile) and an overflow check,
// against the local preview with synthetic data. Usage: node scripts/design/v2-pages.mjs http://localhost:3150
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] || "http://localhost:3150";
const out = "screenshots/v2-modules";
mkdirSync(out, { recursive: true });
// Every sidebar and "More apps" destination (process.argv[3] === "all"), or the main workspaces.
const ALL = ["/home", "/chat", "/create", "/crm", "/crm?tab=properties", "/learn", "/accounting", "/seo", "/agents", "/organization/onboarding", "/settings", "/credits", "/plans", "/social", "/lead-gen", "/business-doctor", "/meeting", "/ceo", "/voice-agent", "/video-factory", "/voice-studio", "/image/generate", "/student", "/fitness", "/seo/intelligence", "/website-designer"];
const pages = process.argv[3] === "all" ? ALL : ["/accounting", "/learn", "/seo", "/crm", "/create", "/settings"];
const b = await chromium.launch({ channel: "msedge" });
let bad = 0;
for (const [w, h, tag] of [[1440, 900, "desktop"], [1024, 768, "tablet"], [390, 844, "mobile"]]) {
  for (const lang of ["fa", "en"]) {
    for (const theme of tag === "tablet" ? ["dark"] : ["dark", "light"]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: lang === "en" ? "en-US" : "fa-IR" });
      await ctx.addInitScript((t) => { localStorage.setItem("aifekr-announce-live-v1", "1"); localStorage.setItem("theme", t); }, theme);
      await ctx.addCookies([{ name: "lang", value: lang, url: base }]);
      const p = await ctx.newPage();
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      for (const path of pages) {
        await p.goto(base + path, { waitUntil: "networkidle" });
        await p.addStyleTag({ content: "*{animation:none!important;transition:none!important}" });
        await p.waitForTimeout(500);
        const r = await p.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth, frame: !!document.querySelector(".ccx-page, .ccx .cc"), active: document.querySelector('.ccx-rail [aria-current="page"]')?.textContent?.trim() || null, oldShell: !!document.querySelector(".app-shell"), crashed: !!document.querySelector("main") && /صفحه آماده نشد|didn.t load/i.test(document.body.innerText.slice(0, 400)) }));
        const ok = r.overflow <= 0 && r.frame && !r.oldShell && !r.crashed && !errors.length;
        if (!ok) bad++;
        console.log(`${ok ? "ok " : "BAD"} ${tag} ${lang} ${theme} ${path} ${JSON.stringify(r)}${errors.length ? " errors=" + errors.join(" | ").slice(0, 200) : ""}`);
        errors.length = 0;
        if (tag !== "tablet") await p.screenshot({ path: `${out}/${path.slice(1).replace(/[/?=]/g, "_")}-${tag}-${lang}-${theme}.png`, fullPage: tag === "desktop" && lang === "fa" && theme === "dark" });
      }
      await ctx.close();
    }
  }
}
await b.close();
console.log(bad ? `${bad} problem(s)` : "all clean");
process.exit(bad ? 1 : 0);
