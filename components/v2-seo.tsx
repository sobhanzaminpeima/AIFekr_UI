"use client";
// V2 SEO, Website & Social overview (reference 11): the selected site's real
// audit history (/api/seo/sites/:id/audits) and, when Google Search Console is
// connected, its real search figures (/api/seo/gsc/data). Nothing is estimated.
import { useEffect, useState } from "react";
import { BarChart3, FileSearch, Globe, KeyRound, Lightbulb, PenLine, Search, ShieldCheck, Sparkles, Tags, TrendingUp, Zap } from "lucide-react";
import { V2Area, V2Ask, V2Card, V2Empty, V2Hero, V2Kpi, V2Quick, V2Ring } from "./v2-kit";

type Audit = { id: string; score: number; mobileScore: number | null; pagesCrawled: number; failCount: number; warnCount: number; passCount: number; createdAt: string };
type Gsc = { siteUrl: string; totals: { clicks: number; impressions: number; avgCtr: number; avgPosition: number }; trend: { date: string; clicks: number; impressions: number }[]; topQueries: { query: string; clicks: number; impressions: number; ctr: number; position: number }[] };
const json = (url: string) => fetch(url, { credentials: "include", cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));

export function SeoV2Overview({ fa, site }: { fa: boolean; site: { id: string; url: string; name?: string | null; lastScore?: number | null } | null }) {
  const t = (a: string, b: string) => (fa ? a : b);
  const loc = fa ? "fa-IR" : "en-US";
  const num = (n: number, d = 0) => n.toLocaleString(loc, { maximumFractionDigits: d });
  const [audits, setAudits] = useState<Audit[] | null>(null);
  const [gsc, setGsc] = useState<Gsc | "off" | null>(null);

  useEffect(() => {
    setAudits(null);
    if (!site) { setAudits([]); return; }
    json(`/api/seo/sites/${encodeURIComponent(site.id)}/audits`).then((d) => setAudits(d.audits ?? [])).catch(() => setAudits([]));
  }, [site]);
  useEffect(() => {
    json("/api/seo/gsc/status").then((s) => (s?.connected && s.siteUrl ? json("/api/seo/gsc/data").then(setGsc) : setGsc("off"))).catch(() => setGsc("off"));
  }, []);

  const last = audits?.[0];
  const score = last?.score ?? site?.lastScore ?? null;
  const g = gsc && gsc !== "off" ? gsc : null;
  const day = (iso: string) => new Date(iso).toLocaleDateString(loc, { month: "short", day: "numeric" });
  const history = (audits ?? []).slice(0, 8).reverse();
  const prevA = audits && audits.length > 1 ? audits[1] : null;
  const delta = (d: number) => ({ text: `${d > 0 ? "+" : ""}${num(d)}`, good: d >= 0 });

  return (
    <div className="v2-page v2-seo">
      <V2Hero icon={TrendingUp} title={t("سئو و وب‌سایت", "SEO & Website")} subtitle={t("سلامت سایت، جایگاه در گوگل و کلیدواژه‌ها؛ با پیشنهادهای عملی هوش مصنوعی.", "Site health, Google rankings and keywords — with practical AI suggestions.")} />
      <div className="v2-split">
        <div className="v2-main">
          <div className="v2-kpis">
            {audits === null ? <div className="skeleton" /> : (
              <>
                <V2Kpi icon={ShieldCheck} tone="green" label={t("امتیاز سلامت", "Health score")} value={score == null ? "—" : num(score)} unit={score == null ? undefined : `/ ${num(100)}`} delta={last && prevA ? delta(last.score - prevA.score) : null} />
                <V2Kpi icon={Zap} tone="blue" label={t("امتیاز موبایل", "Mobile score")} value={last?.mobileScore != null ? num(last.mobileScore) : "—"} />
                <V2Kpi icon={FileSearch} tone="orange" label={t("خطاهای باز", "Open errors")} value={last ? num(last.failCount) : "—"} delta={last && prevA ? { text: `${last.failCount - prevA.failCount > 0 ? "+" : ""}${num(last.failCount - prevA.failCount)}`, good: last.failCount <= prevA.failCount } : null} />
                <V2Kpi icon={Globe} tone="violet" label={t("صفحات بررسی‌شده", "Pages crawled")} value={last ? num(last.pagesCrawled) : "—"} />
              </>
            )}
          </div>
          <V2Card icon={BarChart3} title={t("عملکرد در جستجو (Google · ۲۸ روز)", "Search performance (Google · 28 days)")}>
            {gsc === null ? <div className="skeleton" /> : g ? (
              <>
                <dl className="v2-dl v2-dl-row">
                  <div><dt>{t("کلیک", "Clicks")}</dt><dd>{num(g.totals.clicks)}</dd></div>
                  <div><dt>{t("نمایش", "Impressions")}</dt><dd>{num(g.totals.impressions)}</dd></div>
                  <div><dt>CTR</dt><dd>{num(g.totals.avgCtr, 1)}%</dd></div>
                  <div><dt>{t("میانگین رتبه", "Avg. position")}</dt><dd>{num(g.totals.avgPosition, 1)}</dd></div>
                </dl>
                {g.trend.length > 1 && <V2Area labels={g.trend.map((p) => day(p.date))} a={g.trend.map((p) => p.clicks)} aLabel={t("کلیک‌ها", "Clicks")} format={(n) => num(n)} />}
              </>
            ) : <V2Empty text={t("برای دیدن کلیک، نمایش و رتبهٔ واقعی، Google Search Console را وصل کنید.", "Connect Google Search Console to see real clicks, impressions and positions.")} action={{ href: "/seo?tab=rankings", label: t("اتصال سرچ کنسول", "Connect Search Console") }} />}
          </V2Card>
          <div className="v2-grid v2-seo-row2">
          <V2Card icon={KeyRound} title={t("فرصت‌های کلمات کلیدی (سئو)", "Keyword opportunities (SEO)")} action={{ href: "/seo?tab=keyword", label: t("پژوهش کلیدواژه", "Keyword research") }}>
            {g && g.topQueries.length ? (
              <div className="v2-table-wrap"><table className="v2-table">
                <thead><tr><th>{t("کلمهٔ کلیدی", "Keyword")}</th><th>{t("نمایش", "Impr.")}</th><th>{t("کلیک", "Clicks")}</th><th>CTR</th><th>{t("رتبه", "Position")}</th></tr></thead>
                <tbody>{g.topQueries.slice(0, 6).map((q) => (
                  <tr key={q.query}><td>{q.query}</td><td>{num(q.impressions)}</td><td>{num(q.clicks)}</td><td>{num(q.ctr, 1)}%</td><td><span className={`v2-pill ${q.position <= 10 ? "good" : q.position <= 20 ? "warn" : "muted"}`}>{num(q.position, 1)}</span></td></tr>
                ))}</tbody>
              </table></div>
            ) : <V2Empty text={t("کلیدواژه‌های واقعی سایت شما پس از اتصال سرچ کنسول اینجا می‌آیند؛ یا یک پژوهش کلیدواژه اجرا کنید.", "Your site's real queries appear here once Search Console is connected — or run a keyword research.")} action={{ href: "/seo?tab=keyword", label: t("پژوهش کلیدواژه", "Keyword research") }} />}
          </V2Card>
          <V2Card icon={ShieldCheck} title={t("روند امتیاز سلامت", "Health score trend")} action={{ href: "/seo?tab=url", label: t("بررسی جدید", "New audit") }}>
            {history.length > 1 ? <V2Area labels={history.map((a) => day(a.createdAt))} a={history.map((a) => a.score)} aLabel={t("امتیاز", "Score")} format={(n) => num(n)} /> : <V2Empty text={t("با بررسی‌های بعدی، روند امتیاز سایت اینجا رسم می‌شود.", "The score trend appears after more audits.")} />}
          </V2Card>
        </div>

          <V2Card icon={Zap} title={t("دسترسی سریع", "Quick access")} className="v2-quick-card">
          <V2Quick items={[
            { href: "/seo?tab=url", icon: FileSearch, title: t("تحلیل سئو سایت", "Site SEO audit"), body: t("بررسی صفحه و خطاها", "Page and error check"), primary: true },
            { href: "/seo?tab=keyword", icon: KeyRound, title: t("پژوهش کلمات کلیدی", "Keyword research"), body: t("فرصت‌های جستجو", "Search opportunities") },
            { href: "/seo?tab=content", icon: PenLine, title: t("تولید محتوا با AI", "AI content writer"), body: t("مقاله و متن صفحه", "Articles and page copy") },
            { href: "/seo?tab=meta", icon: Tags, title: t("عنوان و متا", "Title & meta"), body: t("بهینه‌سازی نتایج گوگل", "Better search snippets") },
            { href: "/seo?tab=intelligence", icon: Lightbulb, title: t("داده و رقابت", "Competition data"), body: t("بینش رقبا", "Competitor insight") },
            { href: "/website-designer", icon: Globe, title: t("طراحی وب‌سایت", "Website builder"), body: t("ساخت سایت با AI", "Build a site with AI") },
          ]} />
        </V2Card>
        </div>
        <aside className="v2-side">
          <V2Card icon={Sparkles} title={t("استراتژیست رشد هوشمند", "Growth strategist")} className="v2-assist">
            <p className="v2-sub">{t("هدف رشدتان را بگویید تا برنامهٔ عملی سئو و محتوا بسازد.", "Tell it your goal and it builds a practical SEO and content plan.")}</p>
            <V2Ask to="/chat" param="prompt" placeholder={t("مثلاً: ترافیک سایت را ۳ ماهه بیشتر کن…", "e.g. grow traffic over 3 months…")} suggestions={[t("چطور رتبهٔ گوگل را بهتر کنم؟", "How do I improve my Google rankings?"), t("برای سایتم ۱۰ ایدهٔ مقاله بده", "Give me 10 article ideas")]} />
          </V2Card>
          <V2Card icon={Globe} title={t("وضعیت وب‌سایت", "Website health")} action={{ href: "/seo?tab=sites", label: site ? site.url.replace(/^https?:\/\//, "").replace(/\/$/, "") : t("افزودن سایت", "Add a site") }}>
            {audits === null ? <div className="skeleton" /> : score == null ? (
              <V2Empty text={site ? t("هنوز بررسی‌ای برای این سایت انجام نشده است.", "This site hasn't been audited yet.") : t("برای دیدن سلامت سایت، ابتدا وب‌سایت خود را اضافه کنید.", "Add your website to see its health.")} action={{ href: site ? "/seo?tab=url" : "/seo?tab=sites", label: site ? t("بررسی سایت", "Audit the site") : t("افزودن سایت", "Add a site") }} />
            ) : (
              <div className="v2-health">
                <V2Ring value={score / 100} tone={score >= 70 ? "green" : "orange"} label={`${num(score)}/${num(100)}`} sub={t("سلامت سایت", "Site health")} />
                {last && (
                  <ul>
                    <li><span>{t("موارد سالم", "Passed")}</span><b className="good">{num(last.passCount)}</b></li>
                    <li><span>{t("هشدارها", "Warnings")}</span><b className="warn">{num(last.warnCount)}</b></li>
                    <li><span>{t("خطاها", "Errors")}</span><b className="bad">{num(last.failCount)}</b></li>
                  </ul>
                )}
              </div>
            )}
          </V2Card>
        </aside>
      </div>
    </div>
  );
}
