"use client";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useApp } from "./providers";
import { Button, Empty, Icon } from "./ui";
import { SeoImport } from "./live-admin-seo-import";

/**
 * SEO & AI visibility (/admin/ai-visibility) on GET /api/admin/ai-visibility:
 * bot policy from robots.txt, crawler counts from the web-server log (no IPs), AI-assistant
 * referrals from first-party attribution (first-touch), and IndexNow submissions.
 * A crawler visit is not an indexed page and not a citation; the page says so.
 */
type Tx = [string, string, string, string];
type Bot = { bot: string; operator: string; purpose: string; hits: number; lastSeen: string; status: Record<string, number>; routes: Record<string, number> };
type Source = { source: string; visits: number; signups: number; activated: number; paidUsers: number; paidOrders: number; gross: Record<string, number> };
type Report = {
  robots: { searchAgents: string[]; trainingAgents: string[]; privateDisallowCount: number; indexNowKeyFile: string; llmsTxt: string };
  crawlers: { available: boolean; files: number; bots: Bot[]; days: string[] };
  referrals: { days: number; listVersion: string; hosts: string[]; sources: Source[]; topLanding: { path: string; visits: number }[] };
  indexNow: { at: string; urls?: number; status?: number; ok?: boolean; meaning?: string; attempts?: number }[];
  searchConsole?: Gsc;
};
type GscRow = { key: string; clicks: number; impressions: number; ctr: number; position: number };
type Gsc = { status: "ok"; siteUrl: string; start: string; end: string; totals: { clicks: number; impressions: number; ctr: number; position: number }; queries: GscRow[]; pages: GscRow[] }
  | { status: "other_site"; siteUrl: string }
  | { status: "not_connected" | "no_site" | "reconnect" | "unavailable" | "error" };

const PURPOSE: Record<string, Tx> = {
  search: ["جست‌وجو", "Search", "Suche", "Arama"],
  training: ["آموزش مدل", "AI training", "KI-Training", "AI eğitimi"],
  user_fetch: ["درخواست کاربر", "User request", "Nutzeranfrage", "Kullanıcı isteği"],
  seo_tool: ["ابزار سئو", "SEO tool", "SEO-Tool", "SEO aracı"],
  other: ["نامشخص", "Unidentified", "Unbekannt", "Belirsiz"],
};

export function LiveAiVisibility() {
  const { locale, n } = useApp();
  const tx = (c: Tx) => c[locale === "fa" ? 0 : locale === "de" ? 2 : locale === "tr" ? 3 : 1];
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Report | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError(false);
    fetch(`/api/admin/ai-visibility?days=${days}`, { credentials: "include", cache: "no-store" })
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() => setError(true));
  }, [days]);
  useEffect(() => { load(); }, [load]);

  async function submitIndexNow() {
    setBusy(true);
    try {
      const r = await fetch("/api/admin/ai-visibility/indexnow", { method: "POST", credentials: "include" });
      const d = await r.json().catch(() => ({}));
      if (r.status === 429) toast.error(tx(["به‌تازگی ارسال شده؛ بعداً دوباره امتحان کنید", "Submitted recently; try again later", "Kürzlich gesendet; später erneut", "Yakın zamanda gönderildi; sonra tekrar deneyin"]));
      else if (!r.ok || !d.ok) toast.error(`${tx(["ارسال پذیرفته نشد", "Submission not accepted", "Nicht angenommen", "Kabul edilmedi"])}: ${d.meaning || d.status || r.status}`);
      else toast.success(`${n(d.urls)} ${tx(["نشانی ارسال شد", "URLs submitted", "URLs gesendet", "URL gönderildi"])}`);
      load();
    } finally { setBusy(false); }
  }

  if (error) return <section className="panel"><Empty /><Button onClick={load}>{tx(["تلاش دوباره", "Try again", "Erneut versuchen", "Tekrar dene"])}</Button></section>;
  if (!data) return <section className="panel"><p className="fine-print">{tx(["در حال بارگذاری…", "Loading…", "Wird geladen…", "Yükleniyor…"])}</p></section>;

  const ai = data.crawlers.bots.filter(b => ["OpenAI", "Anthropic", "Perplexity"].includes(b.operator));
  const visits = data.referrals.sources.reduce((s, r) => s + r.visits, 0);
  const signups = data.referrals.sources.reduce((s, r) => s + r.signups, 0);
  const paid = data.referrals.sources.reduce((s, r) => s + r.paidOrders, 0);
  const last = data.indexNow[0];

  return (
    <div className="admin-ai-visibility">
      <div className="row-between">
        <div>
          <span className="eyebrow">SEO · AEO · GEO</span>
          <h1>{tx(["دیده‌شدن در جست‌وجو و هوش مصنوعی", "Search & AI visibility", "Sichtbarkeit in Suche & KI", "Arama ve AI görünürlüğü"])}</h1>
        </div>
        <div className="chips" role="group">
          {[7, 30, 90].map(d => <button key={d} className={days === d ? "selected" : ""} aria-pressed={days === d} onClick={() => setDays(d)}>{n(d)} {tx(["روز", "days", "Tage", "gün"])}</button>)}
        </div>
      </div>

      <div className="stats-grid">
        <div className="panel stat"><span>{tx(["بازدید از دستیارهای AI", "Visits from AI assistants", "Besuche von KI-Assistenten", "AI asistan ziyaretleri"])}</span><strong>{n(visits)}</strong></div>
        <div className="panel stat"><span>{tx(["ثبت‌نام (اولین ورود از AI)", "Sign-ups (first touch AI)", "Registrierungen (Erstkontakt KI)", "Kayıt (ilk temas AI)"])}</span><strong>{n(signups)}</strong></div>
        <div className="panel stat"><span>{tx(["سفارش پرداخت‌شده", "Paid orders", "Bezahlte Bestellungen", "Ödenmiş sipariş"])}</span><strong>{n(paid)}</strong></div>
        <div className="panel stat"><span>{tx(["بازدید ربات‌های AI (لاگ)", "AI crawler hits (log)", "KI-Crawler-Zugriffe (Log)", "AI tarayıcı istekleri (log)"])}</span><strong>{data.crawlers.available ? n(ai.reduce((s, b) => s + b.hits, 0)) : "—"}</strong></div>
      </div>

      <SearchConsole gsc={data.searchConsole} tx={tx} n={n} />
      <SeoImport tx={tx} n={n} />

      <section className="panel">
        <h2>{tx(["ورود از دستیارهای هوش مصنوعی", "Arrivals from AI assistants", "Zugänge von KI-Assistenten", "AI asistanlarından gelenler"])}</h2>
        <p className="fine-print">{tx([
          "فقط وقتی مرورگر دامنهٔ ارجاع‌دهنده را بفرستد شمرده می‌شود؛ بازدید بدون ارجاع «مستقیم/نامشخص» است و AI حساب نمی‌شود. ثبت‌نام، فعال‌شدن و پرداخت با مدل «اولین تماس» به منبع نسبت داده می‌شوند. مبلغ به واحد ثبت‌شدهٔ هر درگاه است؛ برگشت وجه جداگانه ثبت نمی‌شود.",
          "Counted only when the browser sends the referring host; visits without a referrer are direct/unknown, never AI. Sign-ups, activation and payments use the first-touch model. Amounts are in each gateway's recorded unit; refunds are not tracked separately.",
          "Nur gezählt, wenn der Browser den verweisenden Host sendet; ohne Referrer gilt der Besuch als direkt/unbekannt. Registrierung, Aktivierung und Zahlung nach Erstkontakt-Modell. Beträge in der Einheit des Gateways; Erstattungen werden nicht separat erfasst.",
          "Yalnızca tarayıcı yönlendiren alan adını gönderirse sayılır; yönlendiricisiz ziyaret doğrudan/belirsizdir. Kayıt, aktivasyon ve ödeme ilk temas modeline göre. Tutarlar ağ geçidinin birimindedir; iadeler ayrı izlenmez."])}</p>
        {data.referrals.sources.length ? (
          <table className="domain-table">
            <thead><tr><th>{tx(["منبع", "Source", "Quelle", "Kaynak"])}</th><th>{tx(["بازدید", "Visits", "Besuche", "Ziyaret"])}</th><th>{tx(["ثبت‌نام", "Sign-ups", "Registrierungen", "Kayıt"])}</th><th>{tx(["فعال‌شده", "Activated", "Aktiviert", "Aktif"])}</th><th>{tx(["پرداخت", "Paid", "Bezahlt", "Ödeme"])}</th><th>{tx(["مبلغ ناخالص", "Gross", "Brutto", "Brüt"])}</th></tr></thead>
            <tbody>{data.referrals.sources.map(s => (
              <tr key={s.source}><td>{s.source}</td><td>{n(s.visits)}</td><td>{n(s.signups)}</td><td>{n(s.activated)}</td><td>{n(s.paidOrders)}</td><td dir="ltr">{Object.entries(s.gross).map(([g, v]) => `${g}: ${v.toLocaleString()}`).join(" · ") || "—"}</td></tr>
            ))}</tbody>
          </table>
        ) : <p>{tx(["در این بازه ورودی از دستیارهای AI ثبت نشده.", "No arrivals from AI assistants in this period.", "Keine Zugänge von KI-Assistenten in diesem Zeitraum.", "Bu dönemde AI asistanlarından giriş yok."])}</p>}
        {data.referrals.topLanding.length > 0 && <p className="fine-print" dir="ltr">{data.referrals.topLanding.map(l => `${l.path} (${l.visits})`).join(" · ")}</p>}
        <p className="fine-print" dir="ltr">{data.referrals.hosts.join(", ")} · v{data.referrals.listVersion}</p>
      </section>

      <section className="panel">
        <h2>{tx(["بازدید ربات‌ها", "Crawler visits", "Crawler-Zugriffe", "Tarayıcı ziyaretleri"])}</h2>
        <p className="fine-print">{tx([
          "از لاگ وب‌سرور، فقط دو روز اخیر؛ بدون IP و بدون پارامتر نشانی. نام ربات ادعای خودِ درخواست است و تأیید IP انجام نمی‌شود. بازدید ربات به معنی ایندکس‌شدن یا معرفی در جواب AI نیست.",
          "From the web-server log, last two days only; no IPs, no query strings. The bot name is what the request claims; IPs are not verified. A crawl is not an indexed page or an AI citation.",
          "Aus dem Webserver-Log, nur die letzten zwei Tage; ohne IPs und Query-Strings. Der Bot-Name ist eine Behauptung der Anfrage; IPs werden nicht geprüft. Ein Crawl ist keine Indexierung und kein KI-Zitat.",
          "Web sunucusu logundan, yalnızca son iki gün; IP ve sorgu dizesi yok. Bot adı isteğin iddiasıdır; IP doğrulanmaz. Tarama, dizinlenme veya AI alıntısı değildir."])}</p>
        {!data.crawlers.available ? <p>{tx(["لاگ وب‌سرور در دسترس نیست.", "The web-server log is not available.", "Webserver-Log nicht verfügbar.", "Web sunucusu logu kullanılamıyor."])}</p>
          : data.crawlers.bots.length ? (
          <table className="domain-table">
            <thead><tr><th>{tx(["ربات", "Bot", "Bot", "Bot"])}</th><th>{tx(["هدف", "Purpose", "Zweck", "Amaç"])}</th><th>{tx(["تعداد", "Hits", "Zugriffe", "İstek"])}</th><th>{tx(["آخرین روز", "Last seen", "Zuletzt", "Son görülme"])}</th><th>{tx(["وضعیت پاسخ", "Responses", "Antworten", "Yanıtlar"])}</th></tr></thead>
            <tbody>{data.crawlers.bots.map(b => (
              <tr key={b.bot}><td>{b.bot} <small className="fine-print">{b.operator}</small></td><td><span className={"badge " + (b.purpose === "training" ? "red" : b.purpose === "search" ? "green" : "")}>{tx(PURPOSE[b.purpose] ?? PURPOSE.other)}</span></td><td>{n(b.hits)}</td><td dir="ltr">{b.lastSeen}</td><td dir="ltr">{Object.entries(b.status).map(([k, v]) => `${k}: ${v}`).join(" · ")}</td></tr>
            ))}</tbody>
          </table>) : <Empty />}
      </section>

      <section className="panel">
        <h2>{tx(["سیاست ربات‌ها (robots.txt)", "Bot policy (robots.txt)", "Bot-Richtlinie (robots.txt)", "Bot politikası (robots.txt)"])}</h2>
        <dl className="domain-detail">
          <div><dt>{tx(["مجاز برای صفحات عمومی", "Allowed on public pages", "Erlaubt auf öffentlichen Seiten", "Herkese açık sayfalarda izinli"])}</dt><dd dir="ltr">{data.robots.searchAgents.join(", ")}</dd></div>
          <div><dt>{tx(["بسته برای آموزش مدل", "Blocked for AI training", "Für KI-Training gesperrt", "AI eğitimine kapalı"])}</dt><dd dir="ltr">{data.robots.trainingAgents.join(", ")}</dd></div>
          <div><dt>{tx(["بخش‌های خصوصی بسته", "Private areas disallowed", "Private Bereiche gesperrt", "Kapalı özel alanlar"])}</dt><dd>{n(data.robots.privateDisallowCount)}</dd></div>
          <div><dt>llms.txt · IndexNow</dt><dd dir="ltr"><a className="text-link" href={data.robots.llmsTxt} target="_blank" rel="noreferrer">{data.robots.llmsTxt}</a> · <a className="text-link" href="/robots.txt" target="_blank" rel="noreferrer">/robots.txt</a> · <a className="text-link" href="/sitemap.xml" target="_blank" rel="noreferrer">/sitemap.xml</a></dd></div>
        </dl>
      </section>

      <section className="panel">
        <div className="row-between">
          <h2>IndexNow</h2>
          <Button variant="primary" disabled={busy} onClick={() => void submitIndexNow()}><Icon name="Send" size={16} />{tx(["ارسال نقشهٔ سایت", "Submit sitemap URLs", "Sitemap-URLs senden", "Site haritasını gönder"])}</Button>
        </div>
        <p className="fine-print">{tx([
          "نشانی‌های عمومی نقشهٔ سایت را به Bing و موتورهای همکار IndexNow اعلام می‌کند (حداکثر هر ۳۰ دقیقه یک بار). گوگل از IndexNow استفاده نمی‌کند و sitemap را می‌خواند. پذیرش درخواست به معنی ایندکس‌شدن نیست.",
          "Tells Bing and other IndexNow engines about the sitemap's public URLs (at most every 30 minutes). Google does not use IndexNow; it reads the sitemap. An accepted request is not a promise of indexing.",
          "Meldet die öffentlichen Sitemap-URLs an Bing und andere IndexNow-Suchmaschinen (höchstens alle 30 Minuten). Google nutzt IndexNow nicht. Annahme heißt nicht Indexierung.",
          "Site haritasındaki herkese açık URL'leri Bing ve diğer IndexNow motorlarına bildirir (en fazla 30 dakikada bir). Google IndexNow kullanmaz. Kabul, dizinlenme demek değildir."])}</p>
        {last ? <p dir="ltr">{new Date(last.at).toLocaleString()} · {last.urls ?? "—"} URLs · HTTP {last.status} · {last.meaning}</p>
          : <p>{tx(["هنوز ارسالی انجام نشده.", "Nothing submitted yet.", "Noch nichts gesendet.", "Henüz gönderim yok."])}</p>}
      </section>
    </div>
  );
}

function SearchConsole({ gsc, tx, n }: { gsc?: Gsc; tx: (c: Tx) => string; n: (v: number) => string }) {
  const [tab, setTab] = useState<"queries" | "pages">("queries");
  const title = tx(["کلمه‌هایی که در گوگل سرچ می‌کنند", "What people search on Google", "Wonach bei Google gesucht wird", "Google'da ne aranıyor"]);
  if (!gsc || gsc.status !== "ok") {
    const msg: Record<string, Tx> = {
      not_connected: ["حساب Google Search Console شما وصل نیست. در ابزار سئو (/seo) آن را وصل کنید.", "Your Google Search Console account is not connected. Connect it in the SEO tool (/seo).", "Ihr Google Search Console-Konto ist nicht verbunden. Im SEO-Tool (/seo) verbinden.", "Google Search Console hesabınız bağlı değil. SEO aracında (/seo) bağlayın."],
      no_site: ["Search Console وصل است ولی سایتی انتخاب نشده. در ابزار سئو (/seo) سایت aifekr.com را انتخاب کنید.", "Search Console is connected but no site is selected. Choose aifekr.com in the SEO tool (/seo).", "Search Console ist verbunden, aber keine Website gewählt. Wählen Sie aifekr.com im SEO-Tool (/seo).", "Search Console bağlı ama site seçilmedi. SEO aracında (/seo) aifekr.com'u seçin."],
      other_site: ["سایت انتخاب‌شده در Search Console شما aifekr.com نیست. در ابزار سئو (/seo) aifekr.com را انتخاب کنید.", "The site selected in your Search Console is not aifekr.com. Choose aifekr.com in the SEO tool (/seo).", "Die gewählte Website ist nicht aifekr.com. Im SEO-Tool (/seo) aifekr.com wählen.", "Seçili site aifekr.com değil. SEO aracında (/seo) aifekr.com'u seçin."],
      reconnect: ["دسترسی Google منقضی شده؛ در ابزار سئو (/seo) دوباره وصل کنید.", "Google access expired; reconnect in the SEO tool (/seo).", "Google-Zugriff abgelaufen; im SEO-Tool (/seo) neu verbinden.", "Google erişimi sona erdi; SEO aracında (/seo) yeniden bağlayın."],
      unavailable: ["سرویس Search Console گوگل الان در دسترس نیست؛ بعداً دوباره نگاه کنید.", "Google's Search Console service is unavailable right now; check again later.", "Der Search Console-Dienst ist gerade nicht erreichbar.", "Search Console hizmeti şu anda kullanılamıyor."],
      error: ["دریافت داده از Search Console انجام نشد.", "Could not load Search Console data.", "Search Console-Daten konnten nicht geladen werden.", "Search Console verileri alınamadı."],
    };
    return (
      <section className="panel">
        <h2>{title}</h2>
        <p>{tx(msg[gsc?.status ?? "error"] ?? msg.error)}</p>
        <a className="btn" href="/seo">{tx(["رفتن به ابزار سئو", "Open the SEO tool", "SEO-Tool öffnen", "SEO aracını aç"])}</a>
      </section>
    );
  }
  const rows = tab === "queries" ? gsc.queries : gsc.pages;
  const pct = (v: number) => `${v.toFixed(1)}%`;
  return (
    <section className="panel">
      <div className="row-between">
        <h2>{title}</h2>
        <div className="chips" role="group">
          <button className={tab === "queries" ? "selected" : ""} aria-pressed={tab === "queries"} onClick={() => setTab("queries")}>{tx(["کلمه‌ها", "Queries", "Suchanfragen", "Sorgular"])}</button>
          <button className={tab === "pages" ? "selected" : ""} aria-pressed={tab === "pages"} onClick={() => setTab("pages")}>{tx(["صفحه‌ها", "Pages", "Seiten", "Sayfalar"])}</button>
        </div>
      </div>
      <p className="fine-print" dir="ltr">{gsc.siteUrl} · {gsc.start} → {gsc.end}</p>
      <div className="stats-grid">
        <div className="panel stat"><span>{tx(["کلیک", "Clicks", "Klicks", "Tıklama"])}</span><strong>{n(gsc.totals.clicks)}</strong></div>
        <div className="panel stat"><span>{tx(["نمایش در نتایج", "Impressions", "Impressionen", "Gösterim"])}</span><strong>{n(gsc.totals.impressions)}</strong></div>
        <div className="panel stat"><span>{tx(["نرخ کلیک", "CTR", "CTR", "TO"])}</span><strong dir="ltr">{pct(gsc.totals.ctr)}</strong></div>
        <div className="panel stat"><span>{tx(["میانگین جایگاه", "Avg. position", "Ø Position", "Ort. sıra"])}</span><strong>{gsc.totals.position ? gsc.totals.position.toFixed(1) : "—"}</strong></div>
      </div>
      {rows.length ? (
        <table className="domain-table">
          <thead><tr><th>{tab === "queries" ? tx(["عبارت جست‌وجو", "Search query", "Suchanfrage", "Arama sorgusu"]) : tx(["صفحه", "Page", "Seite", "Sayfa"])}</th><th>{tx(["کلیک", "Clicks", "Klicks", "Tıklama"])}</th><th>{tx(["نمایش", "Impressions", "Impressionen", "Gösterim"])}</th><th>CTR</th><th>{tx(["جایگاه", "Position", "Position", "Sıra"])}</th></tr></thead>
          <tbody>{rows.map(r => (
            <tr key={r.key}><td dir="auto">{tab === "pages" ? r.key.replace(/^https?:\/\/(www\.)?aifekr\.com/, "") || "/" : r.key}</td><td>{n(r.clicks)}</td><td>{n(r.impressions)}</td><td dir="ltr">{pct(r.ctr)}</td><td>{r.position.toFixed(1)}</td></tr>
          ))}</tbody>
        </table>
      ) : <p>{tx(["در این بازه داده‌ای نیست.", "No data in this period.", "Keine Daten in diesem Zeitraum.", "Bu dönemde veri yok."])}</p>}
      <p className="fine-print">{tx(["از Google Search Console حساب خودتان؛ داده حدود ۲ روز تأخیر دارد. گوگل عبارت‌های کم‌تکرار را برای حفظ حریم خصوصی نشان نمی‌دهد.", "From your own Google Search Console; data lags about 2 days. Google hides rare queries for privacy.", "Aus Ihrer Google Search Console; ca. 2 Tage Verzögerung. Seltene Anfragen blendet Google aus.", "Kendi Google Search Console'unuzdan; veri yaklaşık 2 gün gecikmeli. Google nadir sorguları gizler."])}</p>
    </section>
  );
}
