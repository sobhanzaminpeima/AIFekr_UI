import { chromium } from "@playwright/test";
const base="http://localhost:3150", out=process.argv[2];
const b=await chromium.launch({channel:"msedge"});
for (const [w,h] of [[640,800],[390,844],[1440,900]]) for (const theme of ["light","dark"]) {
  const ctx=await b.newContext({viewport:{width:w,height:h}});
  await ctx.addInitScript(t=>{localStorage.setItem("aifekr-announce-live-v1","1");localStorage.setItem("theme",t)},theme);
  await ctx.addCookies([{name:"lang",value:"fa",url:base}]);
  const p=await ctx.newPage();
  for (const path of ["/crm?tab=calendar","/crm?tab=properties","/accounting","/student","/fitness","/learn"]) {
    await p.goto(base+path,{waitUntil:"networkidle"}); await p.waitForTimeout(700);
    const r=await p.evaluate(()=>{const n=document.querySelector(".ccx-page :is(.suite-sidebar,.module-tabs,.sq-nav)");const sel=document.querySelector(".ccx-page :is(.suite-sidebar a.selected,.module-tabs a[aria-current=page],.module-tabs a.selected)");const nr=n?.getBoundingClientRect(),sr=sel?.getBoundingClientRect();const m=document.querySelector(".ccx-page")?.getBoundingClientRect();return {menu:n?.className.split(" ")[0]||null,menuW:nr&&Math.round(nr.width),pageW:m&&Math.round(m.width),selVisible:sr?sr.left>=nr.left-1&&sr.right<=nr.right+1:null,overflow:document.documentElement.scrollWidth-innerWidth,oldShell:!!document.querySelector(".app-shell")}});
    console.log(w,theme,path,JSON.stringify(r));
    await p.screenshot({path:`${out}/${path.slice(1).replace(/[/?=]/g,"_")}-${w}-${theme}.png`});
  }
  await ctx.close();
}
await b.close();
