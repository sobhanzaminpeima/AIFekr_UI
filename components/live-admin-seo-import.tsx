"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Icon } from "./ui";
import { useApp } from "./providers";

/**
 * GA4 / Search Console CSV import. Admin (/admin/ai-visibility) posts to /api/admin/seo-import with
 * AIFekr's brand; customers (/seo overview) post to /api/seo/import with their own brand terms.
 * The browser reads the file and the server which parses it and returns the report; nothing is stored.
 * Each report shows where its numbers came from (file, property, dates, sha256).
 */
type Tx = [string, string, string, string];
type Opp = { key: string; reason: "striking_distance" | "low_ctr" | "zero_click"; clicks: number; impressions: number; position: number };
type Report = {
  kind: "gsc_landing" | "gsc_queries" | "ga_pages" | "ga_events" | "ai_landing";
  provenance: { fileName: string; sha256: string; property: string | null; start: string | null; end: string | null; rows: number };
  totals: Record<string, number>;
  rows: Record<string, string | number>[];
  brand?: { clicks: number; impressions: number; nonBrandClicks: number; nonBrandImpressions: number };
  opportunities?: Opp[];
};

const KIND: Record<Report["kind"], Tx> = {
  gsc_landing: ["صفحه‌های ورودی از جست‌وجوی گوگل", "Google search landing pages", "Google-Einstiegsseiten", "Google arama giriş sayfaları"],
  gsc_queries: ["کلمه‌های جست‌وجوی گوگل", "Google search queries", "Google-Suchanfragen", "Google arama sorguları"],
  ga_pages: ["صفحه‌ها و بازدیدها (GA4)", "Pages and views (GA4)", "Seiten und Aufrufe (GA4)", "Sayfalar ve görüntülemeler (GA4)"],
  ga_events: ["رویدادها (GA4)", "Events (GA4)", "Ereignisse (GA4)", "Etkinlikler (GA4)"],
  ai_landing: ["نمایش در پاسخ‌های هوش مصنوعی گوگل", "Google AI features landing pages", "Google-KI-Funktionen", "Google yapay zekâ özellikleri"],
};
const REASON: Record<Opp["reason"], Tx> = {
  striking_distance: ["نزدیک صفحهٔ اول (جایگاه ۴ تا ۲۰)", "Near page one (position 4–20)", "Nahe Seite 1 (Position 4–20)", "İlk sayfaya yakın (4–20)"],
  low_ctr: ["جایگاه خوب، کلیک کم؛ عنوان و توضیح را بهتر کنید", "Ranks well, few clicks: improve title and description", "Gute Position, wenige Klicks", "İyi sıra, az tıklama"],
  zero_click: ["دیده شده ولی هیچ کلیکی نگرفته", "Seen but never clicked", "Gesehen, nie geklickt", "Görüldü, hiç tıklanmadı"],
};
const ERR: Record<string, Tx> = {
  UNKNOWN_FORMAT: ["این فایل را نمی‌شناسیم. خروجی CSV از GA4 یا Search Console بدهید.", "Unrecognised file. Upload a CSV export from GA4 or Search Console.", "Unbekannte Datei. Bitte GA4- oder Search-Console-CSV.", "Tanınmayan dosya. GA4 veya Search Console CSV yükleyin."],
  TOO_LARGE: ["فایل بزرگ‌تر از ۲ مگابایت است.", "The file is larger than 2 MB.", "Datei größer als 2 MB.", "Dosya 2 MB'tan büyük."],
};

export function SeoImport({ customer = false }: { customer?: boolean }) {
  const { locale, n } = useApp();
  const tx = (c: Tx) => c[locale === "fa" ? 0 : locale === "de" ? 2 : locale === "tr" ? 3 : 1];
  const [brand, setBrand] = useState("");
  const [reports, setReports] = useState<Report[]>([]);
  const [busy, setBusy] = useState(false);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    const next: Report[] = [];
    for (const file of Array.from(files)) {
      if (file.size > 2_000_000) { toast.error(`${file.name}: ${tx(ERR.TOO_LARGE)}`); continue; }
      try {
        const r = await fetch(customer ? "/api/seo/import" : "/api/admin/seo-import", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fileName: file.name, text: await file.text(), ...(customer ? { brand } : {}) }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) toast.error(`${file.name}: ${tx(ERR[d.code] ?? ["خواندن فایل انجام نشد.", "Could not read the file.", "Datei nicht lesbar.", "Dosya okunamadı."])}`);
        else next.push(d as Report);
      } catch { toast.error(`${file.name}: ${tx(["ارتباط با سرور برقرار نشد.", "Could not reach the server.", "Server nicht erreichbar.", "Sunucuya ulaşılamadı."])}`); }
    }
    setReports(prev => [...next, ...prev.filter(p => !next.some(x => x.provenance.sha256 === p.provenance.sha256))]);
    setBusy(false);
  }

  return (
    <section className="panel">
      <div className="row-between">
        <h2>{tx(["ورود داده از GA4 و Search Console", "Import GA4 and Search Console data", "GA4- und Search-Console-Daten importieren", "GA4 ve Search Console verisi içe aktar"])}</h2>
        <label className="btn primary" aria-disabled={busy}>
          <Icon name="Upload" size={16} />{tx(["انتخاب فایل CSV", "Choose CSV files", "CSV-Dateien wählen", "CSV dosyaları seç"])}
          <input type="file" accept=".csv,text/csv" multiple hidden disabled={busy} onChange={e => { void upload(e.target.files); e.target.value = ""; }} />
        </label>
      </div>
      <p className="fine-print">{tx([
        "خروجی CSV گزارش‌های GA4 (صفحه‌ها، رویدادها، جست‌وجوی ارگانیک گوگل) یا Search Console را بدهید. فایل فقط خوانده و تحلیل می‌شود و در سرور ذخیره نمی‌شود.",
        "Upload CSV exports of GA4 reports (pages, events, organic Google search) or Search Console. Files are only read and analysed; nothing is stored on the server.",
        "Laden Sie CSV-Exporte aus GA4 oder Search Console hoch. Dateien werden nur gelesen, nichts wird gespeichert.",
        "GA4 veya Search Console CSV dışa aktarımlarını yükleyin. Dosyalar yalnızca okunur, hiçbir şey saklanmaz."])}</p>
      {customer && <label className="field">{tx(["نام برند شما (برای جدا کردن جست‌وجوهای برند؛ با ویرگول جدا کنید)", "Your brand names (to separate brand searches; comma-separated)", "Ihre Markennamen (kommagetrennt)", "Marka adlarınız (virgülle ayırın)"])}<input value={brand} maxLength={300} placeholder="acme, آکمه" onChange={e => setBrand(e.target.value)} /></label>}
      {reports.map(r => <ReportView key={r.provenance.sha256} r={r} tx={tx} n={n} />)}
    </section>
  );
}

function ReportView({ r, tx, n }: { r: Report; tx: (c: Tx) => string; n: (v: number) => string }) {
  const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
  const p = r.provenance;
  const search = r.kind === "gsc_landing" || r.kind === "gsc_queries";
  const stat = (label: Tx, value: string) => <div className="panel stat"><span>{tx(label)}</span><strong dir="ltr">{value}</strong></div>;
  const cols: [string, Tx][] = search ? [["clicks", ["کلیک", "Clicks", "Klicks", "Tıklama"]], ["impressions", ["نمایش", "Impressions", "Impressionen", "Gösterim"]], ["ctr", ["CTR", "CTR", "CTR", "TO"]], ["position", ["جایگاه", "Position", "Position", "Sıra"]]]
    : r.kind === "ga_pages" ? [["views", ["بازدید", "Views", "Aufrufe", "Görüntüleme"]], ["users", ["کاربر", "Users", "Nutzer", "Kullanıcı"]], ["keyEvents", ["رویداد کلیدی", "Key events", "Schlüsselereignisse", "Temel etkinlik"]]]
    : r.kind === "ga_events" ? [["count", ["تعداد", "Count", "Anzahl", "Sayı"]], ["users", ["کاربر", "Users", "Nutzer", "Kullanıcı"]], ["revenue", ["درآمد", "Revenue", "Umsatz", "Gelir"]]]
    : [["impressions", ["نمایش", "Impressions", "Impressionen", "Gösterim"]], ["clicks", ["کلیک", "Clicks", "Klicks", "Tıklama"]]];
  const cell = (k: string, v: string | number | undefined) => typeof v !== "number" ? "—" : k === "ctr" ? pct(v) : k === "position" ? v.toFixed(1) : n(v);
  return (
    <details className="panel" open>
      <summary><strong>{tx(KIND[r.kind])}</strong> · <span dir="ltr">{p.fileName}</span></summary>
      <p className="fine-print" dir="ltr">{p.property ?? "—"} · {p.start ?? "?"} → {p.end ?? "?"} · {n(p.rows)} rows · sha256 {p.sha256.slice(0, 12)}</p>
      <div className="stats-grid">
        {search && <>{stat(["کلیک", "Clicks", "Klicks", "Tıklama"], n(r.totals.clicks))}{stat(["نمایش", "Impressions", "Impressionen", "Gösterim"], n(r.totals.impressions))}{stat(["نرخ کلیک", "CTR", "CTR", "TO"], pct(r.totals.ctr))}{stat(["میانگین وزنی جایگاه", "Weighted avg. position", "Gewichtete Ø-Position", "Ağırlıklı ort. sıra"], r.totals.position ? r.totals.position.toFixed(1) : "—")}</>}
        {r.brand && <>{stat(["کلیک غیربرند", "Non-brand clicks", "Klicks ohne Marke", "Marka dışı tıklama"], n(r.brand.nonBrandClicks))}{stat(["نمایش غیربرند", "Non-brand impressions", "Impressionen ohne Marke", "Marka dışı gösterim"], n(r.brand.nonBrandImpressions))}</>}
        {r.kind === "ga_pages" && <>{stat(["بازدید", "Views", "Aufrufe", "Görüntüleme"], n(r.totals.views))}{stat(["صفحه", "Pages", "Seiten", "Sayfa"], n(r.totals.pages))}</>}
        {r.kind === "ga_events" && <>{stat(["ثبت‌نام", "Sign-ups", "Registrierungen", "Kayıt"], n(r.totals.signUps))}{stat(["خرید", "Purchases", "Käufe", "Satın alma"], n(r.totals.purchases))}{stat(["درآمد خرید", "Purchase revenue", "Kaufumsatz", "Satın alma geliri"], n(r.totals.purchaseRevenue))}</>}
        {r.kind === "ai_landing" && <>{stat(["نمایش", "Impressions", "Impressionen", "Gösterim"], n(r.totals.impressions))}{stat(["کلیک", "Clicks", "Klicks", "Tıklama"], n(r.totals.clicks))}</>}
      </div>
      {r.kind === "ga_events" && r.totals.purchases > 0 && r.totals.purchaseRevenue === 0 && <p role="alert">{tx(["خرید ثبت شده ولی درآمدش صفر است؛ رویداد purchase باید value و currency داشته باشد.", "Purchases are recorded with zero revenue: the purchase event needs value and currency.", "Käufe ohne Umsatz: purchase braucht value und currency.", "Satın almalar sıfır gelirle kaydedilmiş: purchase etkinliğine value ve currency gerekir."])}</p>}
      {!!r.opportunities?.length && (<>
        <h3>{tx(["فرصت‌ها", "Opportunities", "Chancen", "Fırsatlar"])}</h3>
        <table className="domain-table">
          <thead><tr><th>{r.kind === "gsc_queries" ? tx(["عبارت", "Query", "Anfrage", "Sorgu"]) : tx(["صفحه", "Page", "Seite", "Sayfa"])}</th><th>{tx(["چرا", "Why", "Warum", "Neden"])}</th><th>{tx(["نمایش", "Impressions", "Impressionen", "Gösterim"])}</th><th>{tx(["کلیک", "Clicks", "Klicks", "Tıklama"])}</th><th>{tx(["جایگاه", "Position", "Position", "Sıra"])}</th></tr></thead>
          <tbody>{r.opportunities.map(o => <tr key={o.key}><td dir="auto">{o.key}</td><td>{tx(REASON[o.reason])}</td><td>{n(o.impressions)}</td><td>{n(o.clicks)}</td><td>{o.position.toFixed(1)}</td></tr>)}</tbody>
        </table>
      </>)}
      <h3>{r.kind === "gsc_queries" ? tx(["کلمه‌ها", "Keywords", "Keywords", "Anahtar kelimeler"]) : r.kind === "ga_events" ? tx(["رویدادها", "Events", "Ereignisse", "Etkinlikler"]) : tx(["فهرست نشانی‌ها", "URL inventory", "URL-Inventar", "URL envanteri"])}</h3>
      <table className="domain-table">
        <thead><tr><th>{tx(["مورد", "Item", "Eintrag", "Öğe"])}</th>{cols.map(([k, l]) => <th key={k}>{tx(l)}</th>)}</tr></thead>
        <tbody>{r.rows.slice(0, 100).map(row => <tr key={String(row.key)}><td dir="auto">{String(row.key)}</td>{cols.map(([k]) => <td key={k} dir="ltr">{cell(k, row[k])}</td>)}</tr>)}</tbody>
      </table>
      {r.rows.length > 100 && <p className="fine-print">{tx(["۱۰۰ ردیف اول نشان داده شده.", "Showing the first 100 rows.", "Erste 100 Zeilen.", "İlk 100 satır."])}</p>}
    </details>
  );
}
