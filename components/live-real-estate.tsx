"use client";
// Real Estate OS portal inside the CRM workspace: Home (Today, shortcuts, matches) and the
// lead import wizard (upload → review → commit → report with undo). All data comes from the
// main site's /api/real-estate/* routes, scoped server-side to the caller's own business.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Icon } from "./ui";
import { EmptyText, FormError, Loading, useCrm } from "./live-crm-context";

type Status = {
  business: { name: string; realEstateType: string | null };
  role: string;
  flags: Record<string, boolean>;
  today: { leads: number; newLeads7d: number; properties: number; available: number; tasksDue: number | null; viewings7d: number | null };
  lastImport: { id: string; status: string; createdCount: number; createdAt: string } | null;
};
type MatchReason = { code: string; values?: Record<string, string | number> };
type Match = { propertyId: string; title?: string; score: number; reasons: MatchReason[]; mismatches: MatchReason[]; uncertain: MatchReason[]; updatedAt: string };
type PreviewRow = { rowNumber: number; action: "create" | "update" | "skip" | "error"; reason?: string; lead?: { name: string; phone: string | null; email: string | null } };
type Preview = { mapping: Record<string, string>; unmapped: string[]; counts: Record<PreviewRow["action"], number>; totalRows: number; rows: PreviewRow[] };

function useT() {
  const { lang } = useCrm();
  const fa = lang === "fa";
  return { fa, t: (faText: string, en: string) => (fa ? faText : en), n: (v: number) => new Intl.NumberFormat(fa ? "fa-IR" : lang).format(v) };
}

/** Localizes a structured match explanation from the API ({code, values}); unknown codes fall back to the code itself. */
function matchText(r: MatchReason, t: (fa: string, en: string) => string, n: (v: number) => string): string {
  const v = r.values ?? {};
  const num = (k: string) => (typeof v[k] === "number" ? n(v[k] as number) : String(v[k] ?? ""));
  const money = (k: string) => `${num(k)} ${v.currency ?? ""}`.trim();
  switch (r.code) {
    case "price_within_budget": return t(`قیمت ${money("price")} در بودجه`, `Price ${money("price")} within budget`);
    case "price_above_budget": return t(`قیمت ${money("price")} کمی بالاتر از بودجه ${num("budgetMax")}`, `Price ${money("price")} slightly above budget ${num("budgetMax")}`);
    case "price_below_range": return t(`قیمت ${money("price")} خیلی پایین‌تر از حداقل ${num("budgetMin")}`, `Price ${money("price")} well below minimum ${num("budgetMin")}`);
    case "city_match": return t(`شهر ${v.city}`, `City ${v.city}`);
    case "city_mismatch": return t(`شهر ${v.city} (درخواست: ${v.wanted})`, `City ${v.city} (wanted ${v.wanted})`);
    case "type_match": return t(`نوع ${v.type}`, `Type ${v.type}`);
    case "type_mismatch": return t(`نوع ${v.type} (درخواست: ${v.wanted})`, `Type ${v.type} (wanted ${v.wanted})`);
    case "bedrooms_match": return t(`${num("bedrooms")} خواب`, `${num("bedrooms")} bedrooms`);
    case "bedrooms_mismatch": return t(`${num("bedrooms")} خواب (درخواست: ${num("wanted")})`, `${num("bedrooms")} bedrooms (wanted ${num("wanted")})`);
    case "currency_mismatch": return t(`ارز متفاوت (${v.currency} به‌جای ${v.wanted || "؟"})؛ تبدیل نشده`, `Different currency (${v.currency} vs ${v.wanted || "?"}); not converted`);
    case "price_unknown": return t("قیمت ثبت نشده", "Price not set");
    case "city_unknown": return t("شهر ملک ثبت نشده", "Listing city not set");
    case "bedrooms_unknown": return t("تعداد خواب ثبت نشده", "Bedrooms not set");
    default: return r.code;
  }
}

/** Loads the portal status; 404 means the feature is not enabled for this organization. */
function useStatus() {
  const [state, setState] = useState<{ status?: Status; off?: boolean; error?: string }>({});
  const load = useCallback(() => {
    fetch("/api/real-estate/status", { cache: "no-store" })
      .then(async (r) => (r.status === 404 ? setState({ off: true }) : r.ok ? setState({ status: await r.json() }) : setState({ error: (await r.json().catch(() => ({}))).error || String(r.status) })))
      .catch((e: Error) => setState({ error: e.message }));
  }, []);
  useEffect(load, [load]);
  return { ...state, reload: load };
}

function NotEnabled() {
  const { t } = useT();
  return (
    <section className="panel re-off">
      <Icon name="Building2" size={22} />
      <div>
        <strong>{t("پرتال املاک هنوز برای این کسب‌وکار فعال نشده است", "The Real Estate Portal is not enabled for this business yet")}</strong>
        <p className="muted">{t("بخش‌های فعلی ملک‌ها، بازدیدها و تطبیق مثل قبل کار می‌کنند.", "Your existing properties, viewings and matching keep working as before.")}</p>
      </div>
      <Link className="btn" href="/crm?tab=properties">{t("رفتن به ملک‌ها", "Go to properties")}</Link>
    </section>
  );
}

const KPI = ({ label, value, hint, href }: { label: string; value: string; hint: string; href: string }) => (
  <Link className="re-kpi" href={href} title={hint}>
    <small>{label}</small>
    <strong>{value}</strong>
  </Link>
);

export function EstateHomeView() {
  const { t, n } = useT();
  const { contacts } = useCrm();
  const { status, off, error } = useStatus();
  if (off) return <NotEnabled />;
  if (error) return <FormError text={error} />;
  if (!status) return <Loading />;
  const d = status.today;
  const dash = "—";
  return (
    <div className="re-home">
      <header className="panel re-welcome">
        <div>
          <small className="muted">{t("پرتال املاک", "Real Estate Portal")}</small>
          <h2>{status.business.name || t("فضای کاری املاک", "Real estate workspace")}</h2>
        </div>
        <div className="re-actions">
          <Link className="btn primary" href="/crm?tab=contacts"><Icon name="Users" size={16} />{t("افزودن لید", "Add lead")}</Link>
          <Link className="btn primary" href="/crm?tab=properties"><Icon name="Building2" size={16} />{t("افزودن ملک", "Add property")}</Link>
          {status.flags["realestate.import"] && <Link className="btn" href="/crm?tab=lead-import"><Icon name="Upload" size={16} />{t("ورود لید از فایل", "Import leads")}</Link>}
        </div>
      </header>

      <section className="re-kpis" aria-label={t("امروز", "Today")}>
        <KPI label={t("لیدها", "Leads")} value={n(d.leads)} hint={t("همه مخاطبان این کسب‌وکار که به شما دسترسی دارند", "All contacts in this business you can access")} href="/crm?tab=contacts" />
        <KPI label={t("لید جدید ۷ روز", "New leads (7 days)")} value={n(d.newLeads7d)} hint={t("مخاطبانی که در ۷ روز گذشته ساخته شده‌اند", "Contacts created in the last 7 days")} href="/crm?tab=contacts" />
        <KPI label={t("ملک‌های قابل عرضه", "Available listings")} value={`${n(d.available)} / ${n(d.properties)}`} hint={t("موجود و منتشرشده از کل ملک‌ها", "Available and published out of all listings")} href="/crm?tab=properties" />
        <KPI label={t("کارهای سررسید", "Tasks due")} value={d.tasksDue === null ? dash : n(d.tasksDue)} hint={t("کارهای انجام‌نشده تا ۲۴ ساعت آینده", "Open tasks due within 24 hours")} href="/crm?tab=calendar" />
        <KPI label={t("بازدیدهای ۷ روز آینده", "Viewings next 7 days")} value={d.viewings7d === null ? dash : n(d.viewings7d)} hint={t("بازدیدهای زمان‌بندی‌شده", "Scheduled viewings")} href="/crm?tab=viewings" />
      </section>

      {d.leads === 0 && d.properties === 0 && (
        <section className="panel re-start">
          <strong>{t("از کجا شروع کنیم؟", "Where to start?")}</strong>
          <ol>
            <li>{t("لیدهای فعلی را از فایل CSV وارد کنید یا یکی دستی اضافه کنید.", "Import your current leads from CSV or add one by hand.")}</li>
            <li>{t("اولین ملک را ثبت کنید.", "Add your first property.")}</li>
            <li>{t("برای هر لید، ملک‌های مناسب را با دلیل ببینید.", "See matching properties for each lead, with reasons.")}</li>
          </ol>
        </section>
      )}

      <DailyBriefing />
      <LeadMatches contacts={contacts} />
    </div>
  );
}

type Insight = { code: string; priority: "high" | "medium" | "low"; count: number; range: { from: string | null; to: string }; source: string; href: string; action: string };
const INSIGHT: Record<string, [string, string, string, string]> = {
  unanswered_messages: ["گفتگوی بی‌پاسخ", "Unanswered conversations", "پاسخ بدهید", "Reply"],
  overdue_followups: ["پیگیری عقب‌افتاده", "Overdue follow-ups", "بررسی کارها", "Review tasks"],
  new_public_leads: ["لید تازه از صفحهٔ عمومی (۷ روز)", "New leads from your public page (7 days)", "دیدن لیدها", "Open leads"],
  unassigned_leads: ["لید بدون مسئول", "Leads without an assignee", "تعیین مسئول", "Assign"],
  strong_matches: ["لید تازه با ملک خیلی مناسب (۸۰٪+)", "New leads with a strong (80%+) match", "دیدن تطبیق", "See matches"],
  upcoming_visits: ["بازدید در ۴۸ ساعت آینده", "Viewings in the next 48 hours", "آماده‌سازی", "Prepare"],
  stale_inventory: ["ملک منتشرشده‌ای که ۳۰ روز به‌روز نشده", "Published listings not updated in 30 days", "به‌روزرسانی", "Refresh"],
};
const SETUP: Record<string, [string, string, string]> = {
  add_property: ["اولین ملک را ثبت کنید", "Add your first property", "/crm?tab=properties"],
  import_leads: ["لیدهایتان را وارد کنید", "Import your leads", "/crm?tab=lead-import"],
  publish_site: ["صفحهٔ عمومی مشاور را منتشر کنید", "Publish your agent page", "/crm?tab=agent-site"],
};

/** Business Doctor: today's prioritized, sourced insights from the business's own data (no AI cost, no automatic action). */
function DailyBriefing() {
  const { fa, t, n } = useT();
  const [b, setB] = useState<{ insights: Insight[]; setup: string[]; generatedAt: string } | null>(null);
  useEffect(() => { fetch("/api/real-estate/briefing", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then(setB).catch(() => setB(null)); }, []);
  if (!b) return null;
  const time = new Intl.DateTimeFormat(fa ? "fa-IR" : "en", { timeStyle: "short" }).format(new Date(b.generatedAt));
  return (
    <section className="panel re-brief" aria-labelledby="re-brief-h">
      <div className="re-welcome">
        <h2 id="re-brief-h">{t("دکتر کسب‌وکار — امروز", "Business Doctor — today")}</h2>
        <small className="muted">{t(`از داده‌های خودتان، ساعت ${time}`, `From your own data, at ${time}`)}</small>
      </div>
      {!b.insights.length && !b.setup.length && <p className="muted">{t("امروز مورد فوری‌ای نیست.", "Nothing urgent today.")}</p>}
      <ul className="re-brief-list">
        {b.insights.map((i) => {
          const c = INSIGHT[i.code];
          return (
            <li key={i.code} className={`re-brief-item ${i.priority}`}>
              <strong>{n(i.count)}</strong>
              <span title={i.source}>{c ? c[fa ? 0 : 1] : i.code}{i.range.from && <small className="muted">{t("از ", "since ")}{new Intl.DateTimeFormat(fa ? "fa-IR" : "en", { dateStyle: "medium" }).format(new Date(i.range.from))}</small>}</span>
              <Link className="btn" href={i.href}>{c ? c[fa ? 2 : 3] : t("باز کردن", "Open")}</Link>
            </li>
          );
        })}
        {b.setup.map((s) => SETUP[s] && (
          <li key={s} className="re-brief-item setup">
            <strong>＋</strong><span>{SETUP[s][fa ? 0 : 1]}</span><Link className="btn" href={SETUP[s][2]}>{t("شروع", "Start")}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function LeadMatches({ contacts }: { contacts: { id: string; name: string }[] }) {
  const { t, n } = useT();
  const [id, setId] = useState("");
  const [state, setState] = useState<{ loading?: boolean; matches?: Match[]; error?: string }>({});
  useEffect(() => {
    if (!id) return setState({});
    setState({ loading: true });
    fetch(`/api/real-estate/match?contactId=${encodeURIComponent(id)}`, { cache: "no-store" })
      .then(async (r) => { const b = await r.json().catch(() => ({})); return r.ok ? setState({ matches: b.matches || [] }) : setState({ error: b.error || String(r.status) }); })
      .catch((e: Error) => setState({ error: e.message }));
  }, [id]);
  return (
    <section className="panel re-matches">
      <div className="row-between">
        <strong>{t("ملک‌های مناسب برای یک لید", "Matching properties for a lead")}</strong>
        <select aria-label={t("انتخاب لید", "Choose a lead")} value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">{t("انتخاب لید…", "Choose a lead…")}</option>
          {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      {state.loading && <Loading />}
      <FormError text={state.error ?? ""} />
      {state.matches && !state.matches.length && <EmptyText text={t("ملک موجود و منتشرشده‌ای با ترجیحات ثبت‌شده این لید پیدا نشد. اگر بودجه، شهر یا نوع ملک ثبت نشده، اول آن را کامل کنید.", "No available, published listing fits this lead's stated preferences. If budget, city or type is missing, add it first.")} />}
      {state.matches?.map((m) => (
        <article className="domain-card re-match" key={m.propertyId}>
          <div className="row-between"><strong>{m.title}</strong><span className="badge green">{n(m.score)}%</span></div>
          {!!m.reasons.length && <p>✓ {m.reasons.map((r) => matchText(r, t, n)).join(" · ")}</p>}
          {!!m.mismatches.length && <p className="muted">≠ {m.mismatches.map((r) => matchText(r, t, n)).join(" · ")}</p>}
          {!!m.uncertain.length && <p className="muted">? {m.uncertain.map((r) => matchText(r, t, n)).join(" · ")}</p>}
          <small className="muted">{t("آخرین تغییر ملک:", "Listing last changed:")} {new Date(m.updatedAt).toLocaleDateString()}</small>
        </article>
      ))}
    </section>
  );
}

const REASONS: Record<string, [string, string]> = {
  missing_name: ["نام ندارد", "Missing name"],
  missing_contact: ["تلفن یا ایمیل ندارد", "No phone or email"],
  invalid_contact: ["تلفن/ایمیل نامعتبر", "Invalid phone/email"],
  unknown_currency: ["ارز ناشناخته", "Unknown currency"],
  budget_without_currency: ["بودجه بدون ارز", "Budget without currency"],
  existing_contact: ["در CRM وجود دارد", "Already in CRM"],
};

export function LeadImportView() {
  const { t, n, fa } = useT();
  const { loadContacts } = useCrm();
  const { status, off } = useStatus();
  const [file, setFile] = useState<File | null>(null);
  const [country, setCountry] = useState("IR");
  const [onDuplicate, setOnDuplicate] = useState<"skip" | "update">("skip");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<{ batchId: string; counts?: Record<string, number>; replayed?: boolean } | null>(null);
  const [undo, setUndo] = useState<{ removed: number; restored: number; kept: { rowNumber: number; reason: string }[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmUndo, setConfirmUndo] = useState(false);
  const [error, setError] = useState("");
  // One key per reviewed preview: a double click or retry replays, a fresh review after an undo imports again.
  const [reviewedAt, setReviewedAt] = useState(0);
  const key = useMemo(() => (file ? `${file.name}:${file.size}:${file.lastModified}:${country}:${onDuplicate}:${reviewedAt}` : ""), [file, country, onDuplicate, reviewedAt]);

  const send = async (mode: "preview" | "commit") => {
    if (!file) return;
    setBusy(true); setError("");
    const fd = new FormData();
    fd.set("file", file); fd.set("country", country); fd.set("onDuplicate", onDuplicate); fd.set("mode", mode);
    if (mode === "commit") fd.set("idempotencyKey", key);
    try {
      const r = await fetch("/api/real-estate/leads/import", { method: "POST", body: fd });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(b.error || String(r.status));
      if (mode === "preview") { setPreview(b); setReviewedAt(Date.now()); } else { setResult(b); await loadContacts(); }
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const rollback = async () => {
    if (!result) return;
    setConfirmUndo(false);
    setBusy(true); setError("");
    try {
      const r = await fetch(`/api/real-estate/imports/${result.batchId}/rollback`, { method: "POST" });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(b.error || String(r.status));
      setUndo(b); await loadContacts();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  if (off || (status && !status.flags["realestate.import"])) return <NotEnabled />;
  const step = result ? 3 : preview ? 2 : 1;
  return (
    <div className="re-import">
      <ol className="re-steps" aria-label={t("مراحل", "Steps")}>
        {[t("فایل", "File"), t("بررسی", "Review"), t("گزارش", "Report")].map((s, i) => <li key={s} className={step === i + 1 ? "selected" : step > i + 1 ? "done" : ""} aria-current={step === i + 1 ? "step" : undefined}>{s}</li>)}
      </ol>
      <FormError text={error} />

      {step === 1 && (
        <section className="panel re-form">
          <label>{t("فایل CSV لیدها", "Leads CSV file")}
            <input type="file" accept=".csv,text/csv" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); }} />
          </label>
          <p className="muted">{t("ستون‌هایی مثل نام، موبایل، ایمیل، شهر، بودجه، ارز و تعداد خواب خودکار شناخته می‌شوند. حداکثر ۲٬۰۰۰ ردیف و ۲ مگابایت.", "Columns like name, mobile, email, city, budget, currency and bedrooms are recognized automatically. Up to 2,000 rows and 2 MB.")}</p>
          <label>{t("کشور پیش‌فرض برای شماره‌های بدون کد", "Default country for numbers without a code")}
            <select value={country} onChange={(e) => setCountry(e.target.value)}>
              {[["IR", "ایران", "Iran"], ["TR", "ترکیه", "Türkiye"], ["CY", "قبرس", "Cyprus"], ["AE", "امارات", "UAE"], ["DE", "آلمان", "Germany"], ["GB", "بریتانیا", "UK"], ["US", "آمریکا", "USA"]].map(([c, f, e]) => <option key={c} value={c}>{fa ? f : e}</option>)}
            </select>
          </label>
          <fieldset>
            <legend>{t("اگر لید از قبل در CRM بود", "If a lead already exists in the CRM")}</legend>
            <label><input type="radio" checked={onDuplicate === "skip"} onChange={() => setOnDuplicate("skip")} /> {t("رد شود", "Skip it")}</label>
            <label><input type="radio" checked={onDuplicate === "update"} onChange={() => setOnDuplicate("update")} /> {t("ترجیحات و فیلدهای خالی به‌روز شوند", "Update preferences and empty fields")}</label>
          </fieldset>
          <p className="muted">{t("وارد کردن لید به معنای رضایت برای پیام تبلیغاتی نیست و هیچ پیامی ارسال نمی‌شود.", "Importing does not mean consent to marketing, and no message is sent.")}</p>
          <Button variant="primary" disabled={!file || busy} onClick={() => send("preview")}>{busy ? "…" : t("بررسی فایل", "Review file")}</Button>
        </section>
      )}

      {step === 2 && preview && (
        <section className="panel">
          <div className="re-kpis">
            {(["create", "update", "skip", "error"] as const).map((a) => (
              <div className="re-kpi" key={a}><small>{{ create: t("جدید", "New"), update: t("به‌روزرسانی", "Update"), skip: t("رد", "Skip"), error: t("خطا", "Error") }[a]}</small><strong>{n(preview.counts[a])}</strong></div>
            ))}
          </div>
          <p className="muted">{t("ستون‌های شناخته‌شده:", "Recognized columns:")} {Object.keys(preview.mapping).join("، ") || "—"}{preview.unmapped.length ? ` · ${t("نادیده:", "Ignored:")} ${preview.unmapped.join("، ")}` : ""}</p>
          <div className="re-table" role="region" aria-label={t("ردیف‌ها", "Rows")} tabIndex={0}>
            <table>
              <thead><tr><th>#</th><th>{t("نام", "Name")}</th><th>{t("تلفن", "Phone")}</th><th>{t("نتیجه", "Result")}</th></tr></thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.rowNumber} className={r.action}>
                    <td>{r.rowNumber}</td><td>{r.lead?.name ?? "—"}</td><td dir="ltr">{r.lead?.phone ?? r.lead?.email ?? "—"}</td>
                    <td>{{ create: t("جدید", "New"), update: t("به‌روزرسانی", "Update"), skip: t("رد", "Skip"), error: t("خطا", "Error") }[r.action]}{r.reason ? ` · ${REASONS[r.reason]?.[fa ? 0 : 1] ?? (r.reason.startsWith("duplicate_in_file") ? t(`تکراری ردیف ${r.reason.split(":")[1]}`, `duplicate of row ${r.reason.split(":")[1]}`) : r.reason)}` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {preview.totalRows > preview.rows.length && <p className="muted">{t(`${n(preview.rows.length)} ردیف اول نمایش داده شده است.`, `Showing the first ${n(preview.rows.length)} rows.`)}</p>}
          <div className="domain-actions">
            <Button onClick={() => setPreview(null)}>{t("فایل دیگر", "Choose another file")}</Button>
            <Button variant="primary" disabled={busy || preview.counts.create + preview.counts.update === 0} onClick={() => send("commit")}>
              {busy ? "…" : t(`ثبت ${n(preview.counts.create + preview.counts.update)} لید`, `Import ${n(preview.counts.create + preview.counts.update)} leads`)}
            </Button>
          </div>
        </section>
      )}

      {step === 3 && result && (
        <section className="panel">
          {result.replayed ? <p>{t("این فایل قبلاً با همین تنظیمات وارد شده بود؛ چیزی تکرار نشد.", "This file was already imported with these settings; nothing was duplicated.")}</p> : (
            <p>{t("انجام شد:", "Done:")} {n(result.counts?.create ?? 0)} {t("جدید", "new")} · {n(result.counts?.update ?? 0)} {t("به‌روز", "updated")} · {n(result.counts?.skip ?? 0)} {t("رد", "skipped")} · {n(result.counts?.error ?? 0)} {t("خطا", "errors")}</p>
          )}
          {undo ? (
            <p>{t("برگردانده شد:", "Undone:")} {n(undo.removed)} {t("حذف", "removed")} · {n(undo.restored)} {t("بازگردانی", "restored")} · {n(undo.kept.length)} {t("نگه داشته شد (کار شده بعد از ورود)", "kept (worked on after import)")}</p>
          ) : (
            <div className="domain-actions">
              <Link className="btn primary" href="/crm?tab=contacts">{t("دیدن لیدها", "View leads")}</Link>
              {!result.replayed && !confirmUndo && <Button disabled={busy} onClick={() => setConfirmUndo(true)}>{t("برگرداندن این ورود", "Undo this import")}</Button>}
              {confirmUndo && (
                <div className="re-confirm" role="group" aria-label={t("تأیید برگرداندن", "Confirm undo")}>
                  <p>{t("لیدهایی که این فایل ساخته حذف شوند؟ لیدهایی که از آن موقع رویشان کار شده نگه داشته می‌شوند.", "Remove the leads this file created? Leads worked on since then are kept.")}</p>
                  <Button variant="primary" disabled={busy} onClick={rollback}>{t("بله، برگردان", "Yes, undo")}</Button>
                  <Button onClick={() => setConfirmUndo(false)}>{t("انصراف", "Cancel")}</Button>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

type CatalogUnitView = {
  sourceUnitKey: string; category: string | null; floor: number | null; bedrooms: number | null; bathrooms: number | null;
  area: number | null; areaUnit: string | null; priceAmount: string | null; currency: string | null;
  status: "available" | "reserved" | "sold" | "unavailable" | "unknown"; confirmedAt: string | null; freshness: "fresh" | "stale" | "unconfirmed";
};
type CatalogProject = {
  id: string; name: string; developer: string; city: string | null; district: string | null; country: string | null;
  constructionStatus: string | null; deliveryDate: string | null; lastSyncedAt: string | null; units: CatalogUnitView[];
  marketCategory: string | null; description: string | null; images: string[];
};
const MARKET: Record<string, [string, string]> = { off_plan: ["پیش‌فروش / در حال ساخت", "Off-plan"], new_build: ["نوساز / آماده", "New-build"], resale: ["دست دوم (ری‌سل)", "Resale"], rental: ["اجاره", "Rental"] };

const UNIT_STATUS: Record<CatalogUnitView["status"], [string, string]> = {
  available: ["موجود", "Available"], reserved: ["رزرو", "Reserved"], sold: ["فروخته‌شده", "Sold"], unavailable: ["ناموجود", "Unavailable"],
  unknown: ["نامعلوم — قبل از پیشنهاد استعلام کنید", "Unknown — confirm before offering"],
};
const FRESHNESS: Record<CatalogUnitView["freshness"], [string, string]> = { fresh: ["تأییدشده", "Confirmed"], stale: ["قدیمی", "Stale"], unconfirmed: ["تأییدنشده", "Unconfirmed"] };
const CONSTRUCTION: Record<string, [string, string]> = { planned: ["برنامه‌ریزی", "Planned"], under_construction: ["در حال ساخت", "Under construction"], ready: ["آماده", "Ready"], completed: ["تکمیل‌شده", "Completed"] };

/** Developer catalog: approved projects the platform granted to this business. Availability is shown only when freshly confirmed. */
export function CatalogView() {
  const { fa, t, n } = useT();
  const [state, setState] = useState<{ projects?: CatalogProject[]; developers?: string[]; off?: boolean; error?: string }>({});
  const [open, setOpen] = useState<string | null>(null);
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [company, setCompany] = useState("");
  const [category, setCategory] = useState("");
  useEffect(() => {
    const q = new URLSearchParams();
    if (company) q.set("developer", company);
    if (category) q.set("category", category);
    fetch(`/api/real-estate/catalog?${q}`, { cache: "no-store" })
      .then(async (r) => {
        if (r.status === 404) return setState({ off: true });
        if (!r.ok) return setState({ error: (await r.json().catch(() => ({}))).error || String(r.status) });
        const j = await r.json();
        setState({ projects: j.projects, developers: j.developers ?? [] });
      })
      .catch((e: Error) => setState({ error: e.message }));
  }, [company, category]);
  const date = (iso: string | null) => (iso ? new Intl.DateTimeFormat(fa ? "fa-IR" : "en", { dateStyle: "medium" }).format(new Date(iso)) : t("نامشخص", "Unknown"));

  if (state.off) return <NotEnabled />;
  if (state.error) return <FormError text={state.error} />;
  if (!state.projects) return <Loading />;
  return (
    <div className="re-home">
      <section className="panel re-welcome">
        <div>
          <small className="muted">{t("کاتالوگ سازنده‌ها", "Developer catalog")}</small>
          <h2>{t(`${n(state.projects.length)} پروژه در دسترس شما`, `${n(state.projects.length)} projects available to you`)}</h2>
          <p className="muted">{t("وضعیت «موجود» فقط وقتی نمایش داده می‌شود که سازنده اخیراً تأیید کرده باشد.", "\"Available\" is shown only when recently confirmed by the developer.")}</p>
        </div>
        <div className="re-cat-filters">
          <label>{t("شرکت سازنده", "Company")}
            <select value={company} onChange={(e) => setCompany(e.target.value)}>
              <option value="">{t("همه", "All")}</option>
              {(state.developers ?? []).map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label>{t("دسته‌بندی", "Category")}
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">{t("همه", "All")}</option>
              {Object.entries(MARKET).map(([v, [a, b]]) => <option key={v} value={v}>{fa ? a : b}</option>)}
            </select>
          </label>
          <label className="re-check"><input type="checkbox" checked={onlyAvailable} onChange={(e) => setOnlyAvailable(e.target.checked)} /> {t("فقط واحدهای موجود", "Available units only")}</label>
        </div>
      </section>
      {!state.projects.length && <EmptyText text={t("هنوز پروژه‌ای برای کسب‌وکار شما فعال نشده است.", "No projects have been shared with your business yet.")} />}
      {state.projects.map((p) => {
        const units = onlyAvailable ? p.units.filter((u) => u.status === "available") : p.units;
        const avail = p.units.filter((u) => u.status === "available").length;
        const isOpen = open === p.id;
        return (
          <section key={p.id} className="panel re-project">
            <button type="button" className="re-project-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.id)}>
              <div>
                <strong>{p.name}</strong>
                <small className="muted">{[p.developer, p.city, p.district].filter(Boolean).join(" · ")}</small>
              </div>
              <div className="re-project-meta">
                <span>{t(`${n(avail)} از ${n(p.units.length)} موجود`, `${n(avail)} of ${n(p.units.length)} available`)}</span>
                {p.marketCategory && <span className="re-ops-pill">{MARKET[p.marketCategory]?.[fa ? 0 : 1] ?? p.marketCategory}</span>}
                {p.constructionStatus && <span>{CONSTRUCTION[p.constructionStatus]?.[fa ? 0 : 1] ?? p.constructionStatus}</span>}
                <span>{t("تحویل: ", "Delivery: ")}{date(p.deliveryDate)}</span>
              </div>
            </button>
            {isOpen && (
              <>
                {p.images.length > 0 && (
                  <div className="re-cat-gallery">
                    {p.images.map((src, i) => <a key={src} href={src} target="_blank" rel="noreferrer"><img src={src} alt={`${p.name} ${i + 1}`} loading="lazy" /></a>)}
                  </div>
                )}
                {p.description && <p className="re-cat-desc">{p.description}</p>}
                <p className="muted re-sync">{t("آخرین به‌روزرسانی: ", "Last updated: ")}{date(p.lastSyncedAt)}</p>
                {!units.length ? <EmptyText text={t("واحدی برای نمایش نیست.", "No units to show.")} /> : (
                  <div className="re-table">
                    <table>
                      <thead><tr>
                        <th>{t("واحد", "Unit")}</th><th>{t("طبقه", "Floor")}</th><th>{t("خواب", "Beds")}</th><th>{t("متراژ", "Area")}</th>
                        <th>{t("قیمت", "Price")}</th><th>{t("وضعیت", "Status")}</th><th>{t("اعتبار", "Freshness")}</th>
                      </tr></thead>
                      <tbody>
                        {units.map((u) => (
                          <tr key={u.sourceUnitKey} className={u.status === "unknown" || u.status === "sold" ? "skip" : ""}>
                            <td>{u.sourceUnitKey}</td>
                            <td>{u.floor === null ? "—" : n(u.floor)}</td>
                            <td>{u.bedrooms === null ? "—" : n(u.bedrooms)}</td>
                            <td>{u.area === null ? "—" : `${n(u.area)} ${u.areaUnit === "sqft" ? "ft²" : "m²"}`}</td>
                            <td>{u.priceAmount === null ? t("استعلام", "On request") : `${n(Number(u.priceAmount))} ${u.currency ?? ""}`}</td>
                            <td>{UNIT_STATUS[u.status][fa ? 0 : 1]}</td>
                            <td title={u.confirmedAt ? date(u.confirmedAt) : undefined}>{FRESHNESS[u.freshness][fa ? 0 : 1]}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
