"use client";
import { DocumentProfile } from "./document-profile";
// The design's accounting workspace, backed by the existing tenant-scoped APIs.
import { liveMonthText } from "@/lib/live-format";
import { toast } from "sonner";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "@/components/site-link";
import type { ModuleSpec, ViewSpec } from "@/lib/upstream/registry";
import {
  accountName,
  readStream,
  type Account,
  type Dashboard,
  type JournalEntry,
} from "@/lib/accounting";
import { AccountingProvider, useAcc } from "./live-accounting-context";
import { AccountingDocumentForm } from "./accounting-document-form";
import { BusinessShell } from "./business-shell";
import { useV2 } from "./v2-kit";
import { AccountingV2Overview } from "./v2-accounting";
import { HostV2Overview } from "./v2-accounting-host";
import { Button, Icon, Modal } from "./ui";
import { AiShortcuts, BarChart, Donut, KpiGrid, LineChart } from "./accounting-visuals";
import { MODE_INFO, type AccountingMode } from "@/lib/accounting-modes";
import { InventoryView, PurchasesView } from "./live-inventory";
import { AssetsView, BranchesView, ChequesView, ImportView, TaxPackPicker } from "./live-finance-more";
import { VoiceAccounting } from "./live-voice-accounting";

type Row = Record<string, unknown> & { id?: string };
type Field = {
  key: string;
  fa: string;
  en: string;
  type?: string;
  options?: string[];
  choices?: { value: string; label: string }[];
  optional?: boolean;
};
const field = (
  key: string,
  fa: string,
  en: string,
  type = "text",
  options?: string[],
  optional = false,
): Field => ({ key, fa, en, type, options, optional });
const base = "/api/accounting/";
const enc = encodeURIComponent;
const today = () => new Date().toISOString().slice(0, 10);
const month = () => today().slice(0, 7);
const money = field("amount", "مبلغ", "Amount", "number");
const name = field("name", "نام", "Name");
const code = field("accountCode", "کد حساب", "Account code");
const description = field("description", "شرح", "Description");
const currency = field("currency", "واحد پول", "Currency", "select", [
  "IRT",
  "IRR",
  "USD",
  "EUR",
  "GBP",
  "TRY",
]);
const period = field("period", "ماه", "Month", "month");

/** No demo fallback, and stale requests cannot overwrite a different view. */
function useRemote<T>(url: string) {
  const { get } = useAcc();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  useEffect(() => {
    let active = true;
    setData(null);
    setError("");
    void get<T>(url)
      .then((d) => {
        if (active) setData(d);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [url, get, version]);
  return { data, error, reload };
}

function Notice({ error, loading }: { error: string; loading: boolean }) {
  return error ? (
    <p role="alert" className="plan-notice">
      {error}
    </p>
  ) : loading ? (
    <div className="skeleton" aria-busy="true" />
  ) : null;
}
function Cell({ value }: { value: unknown }) {
  const { fmt, date } = useAcc();
  if (value === null || value === undefined) return <>—</>;
  if (typeof value === "number") return <bdi>{fmt(value)}</bdi>;
  if (typeof value === "boolean") return <>{value ? "✓" : "—"}</>;
  if (typeof value === "string")
    return <bdi>{/^\d{4}-\d\d-\d\dT/.test(value) ? date(value) : value}</bdi>;
  return <>—</>;
}
function Table({
  rows,
  columns,
  actions,
}: {
  rows: Row[];
  columns: Field[];
  actions?: (r: Row) => React.ReactNode;
}) {
  const { lang } = useAcc();
  const fa = lang === "fa";
  return rows?.length ? (
    <div className="domain-table-wrap">
      <table className="domain-table">
        <thead>
          <tr>
            {columns.map((f) => (
              <th key={f.key}>{fa ? f.fa : f.en}</th>
            ))}
            {actions && <th>{fa ? "عملیات" : "Actions"}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id ?? i}>
              {columns.map((f) => (
                <td key={f.key}>
                  <Cell
                    value={f.key
                      .split(".")
                      .reduce<unknown>(
                        (v, k) =>
                          v && typeof v === "object" ? (v as Row)[k] : null,
                        r,
                      )}
                  />
                </td>
              ))}
              {actions && (
                <td>
                  <div className="domain-actions">{actions(r)}</div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p className="crm-empty">
      {fa ? "هنوز رکوردی ثبت نشده است." : "No records yet."}
    </p>
  );
}

/** A single explicit request, followed by a server reload; no automatic paid retries. */
function Action({
  label,
  url,
  body,
  method = "PUT",
  onDone,
  caution,
}: {
  label: string;
  url: string;
  body?: unknown;
  method?: string;
  onDone: () => void;
  caution?: string;
}) {
  const { api, lang, canWrite } = useAcc();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false);
  if (!canWrite) return null;
  return (
    <>
      <Button onClick={() => setOpen(true)}>{label}</Button>
      {open && (
        <Modal
          title={label}
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          <p>
            {caution ||
              (lang === "fa"
                ? "این تغییر روی اطلاعات واقعی همین فضای کاری ثبت می‌شود. ادامه می‌دهید؟"
                : "This changes the records in this workspace. Continue?")}
          </p>
          {error && <p role="alert">{error}</p>}
          <Button
            variant="primary"
            disabled={busy}
            onClick={async () => {
              if (lock.current) return;
              lock.current = true;
              setBusy(true);
              setError("");
              try {
                await api(url, body, method);
                setOpen(false);
                onDone();
              } catch (e) {
                setError((e as Error).message);
              } finally {
                lock.current = false;
                setBusy(false);
              }
            }}
          >
            {busy ? (lang === "fa" ? "در حال ثبت…" : "Saving…") : label}
          </Button>
        </Modal>
      )}
    </>
  );
}

function Create({
  title,
  url,
  fields,
  onDone,
  defaults = {},
  map,
  method = "POST",
}: {
  title: string;
  url: string;
  fields: Field[];
  onDone: () => void;
  defaults?: Row;
  map?: (data: Row) => Row;
  method?: string;
}) {
  const { api, lang, canWrite } = useAcc();
  const fa = lang === "fa";
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false);
  if (!canWrite) return null;
  return (
    <>
      <Button onClick={() => setOpen(true)}>{title}</Button>
      {open && (
        <Modal
          title={title}
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          <form
            className="form-grid"
            onSubmit={async (e) => {
              e.preventDefault();
              if (lock.current) return;
              const form = new FormData(e.currentTarget),
                values: Row = {};
              for (const f of fields) {
                const v = String(form.get(f.key) ?? "");
                if (!v && f.optional) continue;
                values[f.key] =
                  f.type === "number"
                    ? Number(v)
                    : f.type === "month"
                      ? v + "-01"
                      : v;
              }
              lock.current = true;
              setBusy(true);
              setError("");
              try {
                await api(url, map ? map(values) : values, method);
                setOpen(false);
                onDone();
              } catch (e) {
                setError((e as Error).message);
              } finally {
                lock.current = false;
                setBusy(false);
              }
            }}
          >
            {fields.map((f) => (
              <label key={f.key}>
                {fa ? f.fa : f.en}
                {f.options || f.choices ? (
                  <select
                    name={f.key}
                    defaultValue={String(
                      defaults[f.key] ??
                        f.choices?.[0]?.value ??
                        f.options?.[0] ??
                        "",
                    )}
                  >
                    {(
                      f.choices ??
                      f.options!.map((o) => ({ value: o, label: o }))
                    ).map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : f.type === "textarea" ? (
                  <textarea
                    name={f.key}
                    required={!f.optional}
                    rows={6}
                    defaultValue={String(defaults[f.key] ?? "")}
                  />
                ) : (
                  <input
                    name={f.key}
                    type={f.type ?? "text"}
                    step={f.type === "number" ? "any" : undefined}
                    required={!f.optional}
                    defaultValue={String(
                      defaults[f.key] ??
                        (f.type === "month"
                          ? month()
                          : f.type === "date"
                            ? today()
                            : ""),
                    )}
                  />
                )}
              </label>
            ))}
            {error && <p role="alert">{error}</p>}
            <Button variant="primary" disabled={busy} type="submit">
              {busy ? (fa ? "در حال ثبت…" : "Saving…") : fa ? "ذخیره" : "Save"}
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function LiveAccounting({
  module,
  view,
}: {
  module: ModuleSpec;
  view: ViewSpec;
}) {
  return (
    <AccountingProvider>
      <AccountingGate module={module} view={view} />
    </AccountingProvider>
  );
}
function AccountingGate({
  module,
  view,
}: {
  module: ModuleSpec;
  view: ViewSpec;
}) {
  const { shell, lang, canWrite, modeState } = useAcc();
  const fa = lang === "fa";
  const search = useSearchParams();
  const pathname = usePathname();
  const [picking, setPicking] = useState(false);
  useEffect(() => { if (search.get("mode") === "choose") setPicking(true); }, [search]);
  // First visit: an owner chooses a mode before seeing the books; members with read-only access never get stuck here.
  const choosing = !!modeState?.canChange && canWrite && (picking || !modeState.mode);
  if (!shell?.accountingAccess?.allowed)
    return (
      <section className="panel plan-notice">
        <p>
          {fa
            ? "حسابداری به دسترسی CRM فعال نیاز دارد."
            : "Accounting requires active CRM access."}
        </p>
        <Link href="/plans" className="btn primary">
          {fa ? "بررسی پکیج‌ها" : "Review packages"}
        </Link>
      </section>
    );
  return (
    <BusinessShell module={module} view={view}>
      {!canWrite && (
        <p className="plan-notice">
          {fa
            ? "دسترسی شما به این دفتر فقط خواندنی است."
            : "Your access to these books is read-only."}
        </p>
      )}
      {choosing ? <ModePicker onDone={() => { setPicking(false); if (search.get("mode") === "choose") window.history.replaceState(null, "", pathname); }} /> : (
        <>
          <AiShortcuts view={view.id} fa={lang === "fa"} assistantHref="/accounting?tab=assistant" />
          <AccountingView key={view.id} view={view.id} />
        </>
      )}
    </BusinessShell>
  );
}

function AccountingView({ view }: { view: string }) {
  const { lang, modeState, modeLoaded } = useAcc();
  const v2 = useV2();
  const mode = modeState?.mode;
  const fa = lang === "fa";
  // Wait for the account's mode so the page doesn't flash one layout and swap to another.
  if (view === "overview" && v2 && !modeLoaded) return <div className="v2-page"><div className="skeleton" style={{ blockSize: 420 }} /></div>;
  if (view === "overview" && mode === "str_host" && v2) return <HostV2Overview ledger={<Overview />} />;
  // Deal commissions are a real-estate thing; other businesses see income, expenses and profit only.
  const commissions = mode === "real_estate" ? <Commissions /> : null;
  if (view === "overview" && mode !== "str_host" && v2) return <AccountingV2Overview reports={<><Reports /><CashFlow />{commissions}</>} />;
  if (view === "overview") return mode === "str_host" ? <HostHome /> : <><Overview /><Reports /><CashFlow />{commissions}</>;
  if (["accounts", "ledger-setup"].includes(view))
    return <Accounts setup={view === "ledger-setup"} />;
  if (view === "journal") return <Journal />;
  if (view === "expenses") return <Expenses />;
  if (view === "inventory") return <InventoryView />;
  if (view === "purchases") return <PurchasesView />;
  if (view === "cheques") return <ChequesView />;
  if (view === "assets") return <AssetsView />;
  if (view === "branches") return <BranchesView />;
  if (view === "import") return <ImportView />;
  if (view === "bank") return <Bank />;
  if (view === "payroll") return <Payroll />;
  if (view === "budgets") return <Budgets />;
  if (view === "tax") return <Tax />;
  if (view === "close-period") return <Periods />;
  if (view === "owner-statements") return <><Statements /><ManagementFees /></>;
  if (view === "assistant")
    return (
      <>
        <VoiceAccounting />
        <Assistant />
        <FinancialIntelligence />
      </>
    );
  if (view === "automation")
    return (
      <>
        <Automation />
        <BiAccess />
      </>
    );
  return (
    <p role="alert">
      {fa
        ? "این بخش هنوز متصل نشده است."
        : "This section is not connected yet."}
    </p>
  );
}

// ── Accounting modes: pick once, the books show only what this kind of business needs ──
function ModePicker({ onDone }: { onDone: () => void }) {
  const { lang, api, modeState, reloadMode } = useAcc();
  const fa = lang === "fa";
  const [mode, setMode] = useState<AccountingMode>(modeState?.mode ?? modeState?.suggested ?? "freelancer");
  const [currency, setCurrency] = useState(modeState?.baseCurrency ?? "IRT");
  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    try { await api(base + "workspace-mode", { mode, baseCurrency: currency }, "PUT"); reloadMode(); onDone(); }
    catch (e) { if ((e as Error).message) toast.error((e as Error).message); }
    finally { setSaving(false); }
  }
  return (
    <section className="panel acc-mode-picker">
      <h2>{fa ? "حسابداری را برای کار خودتان تنظیم کنید" : "Set up the books for your kind of business"}</h2>
      <p className="crm-empty">{fa ? "فقط بخش‌هایی که لازم دارید نمایش داده می‌شود. همهٔ حالت‌ها روی یک دفتر حسابداری دوبل واقعی کار می‌کنند و هر وقت بخواهید حالت را عوض می‌کنید؛ هیچ اطلاعاتی پاک نمی‌شود." : "Only the sections you need are shown. Every mode runs on the same real double-entry books, and you can switch any time without losing data."}</p>
      <div className="acc-mode-grid" role="radiogroup">
        {MODE_INFO.map((m) => (
          <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} className={`acc-mode-card ${mode === m.id ? "selected" : ""}`} onClick={() => setMode(m.id)}>
            <Icon name={m.icon} size={24} />
            <strong>{fa ? m.fa : m.en}{modeState?.suggested === m.id && !modeState?.mode && <em>{fa ? " · پیشنهاد" : " · suggested"}</em>}</strong>
            <small>{fa ? m.faBody : m.enBody}</small>
          </button>
        ))}
      </div>
      <div className="domain-actions">
        <label>{fa ? "ارز اصلی دفتر" : "Main currency"}{" "}
          <select value={currency} onChange={(e) => setCurrency(e.target.value)}>{["IRT", "GBP", "EUR", "USD", "TRY"].map((c) => <option key={c} value={c}>{c === "IRT" ? (fa ? "تومان" : "Toman") : c}</option>)}</select>
        </label>
        <Button variant="primary" disabled={saving} onClick={save}><Icon name="Check" size={15} />{fa ? "شروع با این حالت" : "Start with this mode"}</Button>
        {modeState?.mode && <Button onClick={onDone}>{fa ? "انصراف" : "Cancel"}</Button>}
      </div>
    </section>
  );
}

type HostUnit = { id: string; title: string; currency: string | null; bookedNights: number; occupancyPercent: number; gross: number; expenseTotal: number; netProfit: number; managementFee: number; ownerShare: number; owner: { name: string } | null; icalConnected: boolean; bookings: { id: string; checkIn: string; checkOut: string; guestName: string | null; guestPhone: string | null; status: string }[] };

/** Home for the Airbnb-host mode: today, this month's money per unit, and the next step — no ledger words. */
function HostHome() {
  const { lang, fmt, get, modeState } = useAcc();
  const fa = lang === "fa";
  const [month] = useState(() => new Date().toISOString().slice(0, 7));
  const [data, setData] = useState<{ units: HostUnit[]; totals: Record<string, number> } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    get<{ units: HostUnit[]; totals: Record<string, number> }>(`/api/crm/str-portfolio?month=${month}`)
      .then((d) => live && setData(d)).catch((e) => live && setError((e as Error).message));
    return () => { live = false; };
  }, [get, month]);
  const cur = modeState?.baseCurrency ?? "IRT";
  const money = (n: number) => fmt(Math.round(n), cur);
  const today = new Date().toISOString().slice(0, 10);
  const day = (d: string) => String(d).slice(0, 10);
  const moves = (data?.units ?? []).flatMap((u) => u.bookings.filter((b) => b.status === "confirmed").flatMap((b) => [
    ...(day(b.checkIn) === today ? [{ kind: "in" as const, unit: u.title, b }] : []),
    ...(day(b.checkOut) === today ? [{ kind: "out" as const, unit: u.title, b }] : []),
  ]));
  const empty = (data?.units ?? []).filter((u) => !u.bookings.some((b) => b.status === "confirmed" && day(b.checkIn) <= today && day(b.checkOut) > today));
  const noSync = (data?.units ?? []).filter((u) => !u.icalConnected).length;
  return (
    <>
      <DocumentProfile fa={fa} />
      <div className="domain-toolbar acc-toolbar">
        <span className="acc-toolbar-note"><Icon name="House" size={16} />{fa ? `میزبانی · ${liveMonthText(month, "fa")}` : `Hosting · ${liveMonthText(month, "en")}`}</span>
        <div className="domain-actions">
          <Link className="btn primary" href="/crm?tab=properties&assistant=1"><Icon name="Sparkles" size={15} />{fa ? "ثبت با دستیار (متن یا عکس رسید)" : "Record with the assistant"}</Link>
          <Link className="btn" href="/accounting?tab=owner-statements"><Icon name="FileText" size={15} />{fa ? "صورت‌حساب مالکان" : "Owner statements"}</Link>
        </div>
      </div>
      <Notice error={error} loading={!data && !error} />
      {data && (
        <>
          <KpiGrid items={[
            { label: fa ? "درآمد رزروهای این ماه" : "Booking income this month", value: money(data.totals.income), icon: "TrendingUp", tone: "green", note: fa ? `اشغال ${data.totals.occupancyPercent}%` : `${data.totals.occupancyPercent}% occupied` },
            { label: fa ? "هزینه‌های واحدها" : "Unit costs", value: money(data.totals.expenses), icon: "Receipt", tone: "blue", href: "/accounting?tab=expenses" },
            { label: fa ? "سهم شما (کارمزد مدیریت)" : "Your management fee", value: money(data.totals.managementFee), icon: "Coins", tone: "orange" },
            { label: fa ? "سهم مالکان" : "Owners' share", value: money(data.totals.ownerShare), icon: "Wallet", tone: "purple", href: "/accounting?tab=owner-statements" },
          ]} />
          <div className="acc-chart-grid">
            <section className="panel">
              <h3>{fa ? "امروز" : "Today"}</h3>
              {moves.length ? moves.map((m) => (
                <p key={m.kind + m.b.id}><b>{m.kind === "in" ? (fa ? "ورود" : "Check-in") : (fa ? "خروج" : "Check-out")}</b> · {m.unit} · {m.b.guestName || (fa ? "مهمان" : "Guest")}{m.b.guestPhone ? <> · <bdi dir="ltr">{m.b.guestPhone}</bdi></> : null}{m.kind === "out" && <small> — {fa ? "نظافت را هماهنگ کنید" : "arrange cleaning"}</small>}</p>
              )) : <p className="crm-empty">{fa ? "امروز ورود یا خروجی ثبت نشده است." : "No check-ins or check-outs today."}</p>}
              <p className="crm-empty">{fa ? `${empty.length} واحد امشب خالی است.` : `${empty.length} units are free tonight.`}</p>
            </section>
            <section className="panel">
              <h3>{fa ? "کارهای پیشنهادی" : "Suggested next steps"}</h3>
              {noSync > 0 && <p>· <Link href="/crm?tab=properties">{fa ? `${noSync} واحد به تقویم Airbnb وصل نیست؛ لینک iCal را اضافه کنید تا رزروها خودکار بیایند.` : `${noSync} units are not linked to the Airbnb calendar; add the iCal link.`}</Link></p>}
              <p>· <Link href="/crm?tab=properties&assistant=1">{fa ? "قبض‌ها، شارژ ساختمان، نظافت و اینترنت این ماه را با دستیار ثبت کنید." : "Record this month's bills, service charge, cleaning and internet with the assistant."}</Link></p>
              <p>· <Link href="/accounting?tab=owner-statements">{fa ? "آخر ماه، صورت‌حساب هر مالک را بسازید و بفرستید." : "At month end, build and send each owner's statement."}</Link></p>
            </section>
          </div>
          <section className="panel">
            <h3>{fa ? "سود هر واحد در این ماه" : "Profit per unit this month"}</h3>
            <Table rows={data.units.map((u) => ({ id: u.id, unit: u.title, owner: u.owner?.name ?? "—", nights: `${u.bookedNights} (${u.occupancyPercent}%)`, gross: money(u.gross), costs: money(u.expenseTotal), net: money(u.netProfit), fee: money(u.managementFee), ownerShare: money(u.ownerShare) })) as Row[]}
              columns={[field("unit", "واحد", "Unit"), field("owner", "مالک", "Owner"), field("nights", "شب رزرو", "Nights"), field("gross", "درآمد", "Income"), field("costs", "هزینه", "Costs"), field("net", "سود خالص", "Net"), field("fee", "سهم شما", "Your fee"), field("ownerShare", "سهم مالک", "Owner share")]} />
          </section>
        </>
      )}
      <details className="panel acc-full-books">
        <summary>{fa ? "نمای کامل دفتر حسابداری (برای حسابدار)" : "Full ledger view (for your accountant)"}</summary>
        <Overview />
      </details>
    </>
  );
}

function Commissions() {
  const { lang } = useAcc(); const fa = lang === "fa";
  const { data, error, reload } = useRemote<{ records: Row[] }>(base + "commissions");
  return <section className="panel"><h3>{fa ? "کمیسیون‌های معاملات" : "Deal commissions"}</h3><Link className="btn" href="/crm?tab=owners">{fa ? "مدیریت معاملات و سهم‌ها در CRM" : "Manage deals and splits in CRM"}</Link><Notice error={error} loading={!data} />{data?.records.map(record => <article key={record.id}><h4><Cell value={(record.deal as Row)?.title} /></h4><Table rows={record.splits as Row[]} columns={[field("agentUserId", "شناسه همکار", "Agent ID"), field("percent", "درصد سهم", "Split %"), field("amount", "مبلغ", "Amount"), field("status", "وضعیت", "Status")]} actions={split => split.status !== "paid" && <Action label={fa ? "ثبت پرداخت سهم" : "Record split payment"} url={base + `commissions/splits/${enc(split.id!)}`} body={{ action: "pay" }} onDone={reload} caution={fa ? "این گزینه فقط پرداخت انجام‌شده را در دفتر ثبت می‌کند و انتقال بانکی ندارد." : "This records an already completed payment; it does not transfer money."} />} /></article>)}</section>;
}

function CashFlow() {
  const { lang, canWrite } = useAcc(); const fa = lang === "fa";
  const forecast = useRemote<{ forecast: Row[] }>(base + "reports/cash-flow-forecast");
  const costs = useRemote<{ costs: Record<string, number> }>("/api/credits/costs");
  const rate = costs.data?.costs.tool_accounting_cash_flow_narrative ?? costs.data?.costs.tool;
  const [text, setText] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const lock = useRef(false);
  return <section className="panel"><h3>{fa ? "پیش‌بینی جریان نقدی" : "Cash-flow forecast"}</h3><p>{fa ? "برآورد ساده بر پایهٔ فاکتورهای سررسیدشده و میانگین هزینه‌های قبلی؛ تضمین درآمد نیست." : "A heuristic from due invoices and historical expenses; not guaranteed income."}</p><Notice error={forecast.error} loading={!forecast.data} />{forecast.data && <Table rows={forecast.data.forecast.map((r: Record<string, unknown>) => ({ ...r, month: liveMonthText(String(r.month), fa ? "fa" : "en") }))} columns={[field("month", "ماه", "Month"), field("expectedInflow", "ورودی مورد انتظار", "Expected inflow"), field("expectedOutflow", "خروجی مورد انتظار", "Expected outflow")]} />}{canWrite && <Button disabled={busy || rate == null} onClick={async () => { if (lock.current || rate == null) return; lock.current = true; setBusy(true); setText(""); setError(""); try { const r = await fetch(base + "ai/cash-flow-narrative", { method: "POST", credentials: "include" }); if (!r.ok) { const d = await r.json(); throw Error(d.error); } await readStream(r, chunk => setText(t => t + chunk)); } catch (e) { setError((e as Error).message); } finally { lock.current = false; setBusy(false); } }}>{busy ? (fa ? "در حال تولید…" : "Generating…") : `${fa ? "خلاصهٔ هوشمند" : "AI summary"} · ${rate ?? "—"} ${fa ? "کردیت" : "credits"}`}</Button>}{error && <p role="alert">{error}</p>}{text && <p style={{ whiteSpace: "pre-wrap" }} aria-live="polite">{text}</p>}</section>;
}

function ManagementFees() {
  const { lang } = useAcc(); const fa = lang === "fa";
  const { data, error, reload } = useRemote<{ rules: Row[] }>(base + "management-fee-rules");
  const properties = useRemote<{ properties: Row[] }>("/api/crm/properties");
  return <section className="panel"><h3>{fa ? "کارمزد مدیریت ملک" : "Property management fees"}</h3><Create title={fa ? "ثبت درصد کارمزد" : "Set management fee"} url={base + "management-fee-rules"} fields={[{ ...field("propertyId", "ملک یا پیش‌فرض فضا", "Property or workspace default", "select", undefined, true), choices: [{ value: "", label: fa ? "پیش‌فرض فضا" : "Workspace default" }, ...(properties.data?.properties ?? []).map(p => ({ value: p.id!, label: String(p.title) }))] }, field("feePercent", "درصد", "Fee percent", "number")]} onDone={reload} /><Notice error={error || properties.error} loading={!data} />{data && <Table rows={data.rules} columns={[field("propertyId", "ملک (خالی: پیش‌فرض)", "Property (empty: default)"), field("feePercent", "درصد کارمزد", "Fee percent")]} />}</section>;
}

/** Suggestions never change a record until a manager explicitly approves. */
function FinancialIntelligence() {
  const { lang, api, canWrite } = useAcc();
  const fa = lang === "fa";
  const anomalies = useRemote<{ alerts: Row[] }>(base + "ai/anomalies");
  const proposals = useRemote<{ proposals: Row[] }>(base + "ai/proposals");
  const expenses = useRemote<{ expenses: Row[] }>(base + "expenses");
  const costs = useRemote<{ costs: Record<string, number> }>(
    "/api/credits/costs",
  );
  const [expense, setExpense] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false);
  const rate =
    costs.data?.costs.tool_accounting_propose ?? costs.data?.costs.tool;
  return (
    <>
      <section className="panel">
        <h3>{fa ? "ناهنجاری‌های دفتر" : "Ledger anomalies"}</h3>
        <Notice error={anomalies.error} loading={!anomalies.data} />
        {anomalies.data && (
          <Table
            rows={anomalies.data.alerts}
            columns={[
              field("accountCode", "کد حساب", "Account code"),
              field("accountName", "حساب", "Account"),
              field("currentMonthAmount", "مبلغ ماه", "Current month"),
              field("trailingAverage", "میانگین قبلی", "Trailing average"),
              field("deviationPercent", "درصد انحراف", "Deviation %"),
            ]}
          />
        )}
      </section>
      <section className="panel">
        <h3>
          {fa ? "پیشنهاد دسته‌بندی هزینه" : "Expense categorization proposals"}
        </h3>
        {canWrite && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (lock.current || !expense || rate == null) return;
              lock.current = true;
              setBusy(true);
              setError("");
              try {
                await api(base + "ai/proposals", { expenseId: expense });
                proposals.reload();
              } catch (e) {
                setError((e as Error).message);
              } finally {
                lock.current = false;
                setBusy(false);
              }
            }}
          >
            <label>
              {fa ? "هزینه" : "Expense"}
              <select
                value={expense}
                onChange={(e) => setExpense(e.target.value)}
                required
              >
                <option value="">—</option>
                {expenses.data?.expenses.map((r) => (
                  <option value={r.id} key={r.id}>
                    {String(r.description)}
                  </option>
                ))}
              </select>
            </label>
            <p>
              {rate == null
                ? fa
                  ? "تعرفه در دسترس نیست"
                  : "Cost unavailable"
                : `${rate} ${fa ? "کردیت" : "credits"}`}
            </p>
            <Button disabled={busy || rate == null || !expense} type="submit">
              {busy
                ? fa
                  ? "در حال بررسی…"
                  : "Analyzing…"
                : fa
                  ? "دریافت پیشنهاد"
                  : "Request proposal"}
            </Button>
          </form>
        )}
        <Notice error={error || proposals.error} loading={!proposals.data} />
        {proposals.data && (
          <Table
            rows={proposals.data.proposals.map((r) => {
              let payload: Row = {};
              try {
                payload = JSON.parse(String(r.payload));
              } catch {}
              return { ...payload, ...r };
            })}
            columns={[
              field("suggestedAccountCode", "کد پیشنهادی", "Suggested account"),
              field("reasoning", "دلیل پیشنهاد", "Reasoning"),
              field("status", "وضعیت", "Status"),
            ]}
            actions={(r) =>
              r.status === "pending" && (
                <>
                  {["approve", "reject"].map((action) => (
                    <Action
                      key={action}
                      label={
                        fa
                          ? action === "approve"
                            ? "تأیید پیشنهاد"
                            : "رد پیشنهاد"
                          : action === "approve"
                            ? "Approve proposal"
                            : "Reject proposal"
                      }
                      url={base + `ai/proposals/${enc(r.id!)}`}
                      body={{ action }}
                      onDone={proposals.reload}
                    />
                  ))}
                </>
              )
            }
          />
        )}
      </section>
    </>
  );
}

function BiAccess() {
  const { lang, api, canWrite } = useAcc();
  const fa = lang === "fa";
  const { data, error, reload } = useRemote<{ tokens: Row[] }>(
    base + "bi-tokens",
  );
  const [token, setToken] = useState(""),
    [failure, setFailure] = useState(""),
    [busy, setBusy] = useState(false);
  const lock = useRef(false);
  return (
    <section className="panel">
      <h3>{fa ? "دسترسی گزارش‌گیری BI" : "BI reporting access"}</h3>
      <p>
        {fa
          ? "توکن فقط یک بار نمایش داده می‌شود؛ آن را در محل امن نگه دارید."
          : "The token is shown once. Store it securely."}
      </p>
      {canWrite && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (lock.current) return;
            const label = String(
              new FormData(e.currentTarget).get("label") ?? "",
            );
            lock.current = true;
            setBusy(true);
            setFailure("");
            try {
              const d = await api<{ token: string }>(base + "bi-tokens", {
                label,
              });
              setToken(d.token);
              reload();
            } catch (e) {
              setFailure((e as Error).message);
            } finally {
              lock.current = false;
              setBusy(false);
            }
          }}
        >
          <label>
            {fa ? "عنوان اتصال" : "Connection label"}
            <input name="label" required />
          </label>
          <Button type="submit" disabled={busy}>
            {fa ? "ساخت توکن گزارش‌گیری" : "Create reporting token"}
          </Button>
        </form>
      )}
      <Notice error={error || failure} loading={!data} />
      {data && (
        <Table
          rows={data.tokens}
          columns={[
            field("label", "عنوان", "Label"),
            field("createdAt", "ساخته‌شده", "Created"),
            field("lastUsedAt", "آخرین استفاده", "Last used"),
            field("revokedAt", "لغوشده", "Revoked"),
          ]}
          actions={(r) =>
            !r.revokedAt && (
              <Action
                label={fa ? "لغو دسترسی" : "Revoke access"}
                url={base + `bi-tokens/${enc(r.id!)}`}
                method="DELETE"
                onDone={reload}
              />
            )
          }
        />
      )}
      {token && (
        <Modal
          title={fa ? "ذخیرهٔ امن توکن" : "Save your token securely"}
          onClose={() => setToken("")}
        >
          <input
            readOnly
            value={token}
            aria-label={fa ? "توکن گزارش‌گیری" : "Reporting token"}
            autoComplete="off"
          />
          <p>
            {fa
              ? "با بستن این پنجره دوباره قابل نمایش نیست."
              : "It cannot be displayed again after closing this window."}
          </p>
        </Modal>
      )}
    </section>
  );
}

function Overview() {
  const { lang, fmt, canWrite, modeState } = useAcc();
  const cur = modeState?.baseCurrency ?? "IRT";
  const fa = lang === "fa";
  const { data, error, reload } = useRemote<Dashboard>(base + "dashboard");
  const name = (r: { name: string; nameEn: string | null }) => (!fa && r.nameEn ? r.nameEn : r.name);
  const top = data ? [...data.expenseByCategory].sort((a, b) => b.amount - a.amount) : [];
  const donut = top.slice(0, 4).map((r) => ({ label: name(r), value: r.amount }));
  const rest = top.slice(4).reduce((t, r) => t + r.amount, 0);
  if (rest > 0) donut.push({ label: fa ? "سایر" : "Other", value: rest });
  const trend = data?.trend ?? [];
  const str = data?.shortTermRental;
  return (
    <>
      <DocumentProfile fa={fa} />
      <div className="domain-toolbar acc-toolbar">
        <span className="acc-toolbar-note"><Icon name="Coins" size={16} />{cur === "IRT" ? (fa ? "ارقام دفتر به تومان" : "Ledger figures in Toman") : (fa ? `ارقام دفتر به ${cur}` : `Ledger figures in ${cur}`)}</span>
        <div className="domain-actions">
          {canWrite && <Link className="btn primary" href="/accounting?tab=expenses"><Icon name="Plus" size={15} />{fa ? "ثبت هزینه" : "Record expense"}</Link>}
          {canWrite && <Link className="btn" href="/accounting?tab=journal"><Icon name="SquarePen" size={15} />{fa ? "سند جدید" : "New journal"}</Link>}
          <Button onClick={reload}><Icon name="RefreshCw" size={15} />{fa ? "تازه‌سازی" : "Refresh"}</Button>
        </div>
      </div>
      <Notice error={error} loading={!data} />
      {data && (
        <>
          <KpiGrid
            items={[
              { label: fa ? "مانده نقد و بانک" : "Cash & bank", value: fmt(data.cashBalance, cur), icon: "Wallet", tone: "orange", href: "/accounting?tab=bank", note: data.bankUnreconciledCount ? (fa ? `${data.bankUnreconciledCount} تراکنش تطبیق‌نشده` : `${data.bankUnreconciledCount} unmatched`) : undefined },
              { label: fa ? "درآمد این ماه" : "Revenue this month", value: fmt(data.monthRevenue, cur), icon: "TrendingUp", tone: "green" },
              { label: fa ? "هزینهٔ این ماه" : "Expenses this month", value: fmt(data.monthExpense, cur), icon: "Receipt", tone: "blue", href: "/accounting?tab=expenses" },
              { label: fa ? "سود خالص این ماه" : "Net profit this month", value: fmt(data.monthNetProfit, cur), icon: "Coins", tone: "purple" },
            ]}
          />
          <div className="acc-chips">
            <Link href="/crm?tab=invoices"><span>{fa ? "مطالبات (طلب از مشتری)" : "Receivables"}</span><b><bdi>{fmt(data.receivablesOutstanding, cur)}</bdi></b></Link>
            <Link href="/accounting?tab=expenses"><span>{fa ? "بدهی به تأمین‌کننده" : "Payables"}</span><b><bdi>{fmt(data.payablesOutstanding, cur)}</bdi></b></Link>
            {str && (str.activeUnits > 0 || str.pendingStatements > 0) && (
              <Link href="/accounting?tab=owner-statements"><span>{fa ? `اجارهٔ کوتاه‌مدت · ${str.activeUnits} واحد` : `Short-term rentals · ${str.activeUnits} units`}</span><b>{fa ? `${str.pendingStatements} تسویهٔ باز` : `${str.pendingStatements} open statements`}</b></Link>
            )}
          </div>
          <div className="acc-chart-grid">
            <section className="panel acc-chart-panel wide">
              <h3>{fa ? "روند درآمد و هزینه" : "Revenue and expense trend"}</h3>
              {trend.length ? (
                <LineChart
                  title={fa ? "روند درآمد و هزینه" : "Revenue and expense trend"}
                  labels={trend.map((t) => t.label)}
                  series={[
                    { label: fa ? "درآمد" : "Revenue", color: "#22c55e", values: trend.map((t) => t.revenue) },
                    { label: fa ? "هزینه" : "Expense", color: "#f97316", values: trend.map((t) => t.expense) },
                  ]}
                />
              ) : <p className="crm-empty">{fa ? "هنوز سندی برای رسم روند ثبت نشده است." : "No entries to chart yet."}</p>}
            </section>
            <section className="panel acc-chart-panel">
              <h3>{fa ? "روند سود خالص" : "Net profit trend"}</h3>
              {trend.length ? <BarChart title={fa ? "روند سود خالص" : "Net profit trend"} labels={trend.map((t) => t.label)} values={trend.map((t) => t.revenue - t.expense)} /> : <p className="crm-empty">—</p>}
            </section>
            <section className="panel acc-chart-panel">
              <h3>{fa ? "ترکیب هزینه‌ها" : "Expense mix"}</h3>
              {donut.length ? <Donut items={donut} total={fmt(data.monthExpense, cur)} caption={fa ? "هزینهٔ ماه" : "This month"} /> : <p className="crm-empty">{fa ? "هنوز هزینه‌ای ثبت نشده است." : "No expenses recorded yet."}</p>}
            </section>
          </div>
          <section className="panel">
            <h3>{fa ? "فاکتورهای سررسیدگذشته" : "Overdue invoices"}</h3>
            <Table
              rows={data.overdueInvoices as unknown as Row[]}
              columns={[
                field("invoiceNumber", "شماره", "Number"),
                field("contactName", "مخاطب", "Contact"),
                field("total", "مبلغ", "Amount"),
                field("dueDate", "سررسید", "Due date"),
              ]}
            />
          </section>
        </>
      )}
    </>
  );
}

/** Profit & loss for any date range, plus a custom account report. Read-only. */
function Reports() {
  const { lang, fmt, get, api, modeState } = useAcc();
  const fa = lang === "fa";
  const first = today().slice(0, 8) + "01";
  const [from, setFrom] = useState(first), [to, setTo] = useState(today());
  const [pl, setPl] = useState<{ revenueTotal: number; expenseTotal: number; netProfit: number; revenueByAccount: Row[]; expenseByAccount: Row[] } | null>(null);
  const [custom, setCustom] = useState<Row[] | null>(null);
  const [codes, setCodes] = useState("");
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const run = async (kind: "pl" | "custom") => {
    setBusy(true); setError("");
    try {
      if (kind === "pl") setPl(await get(base + `reports/profit-loss?from=${enc(from)}&to=${enc(to + "T23:59:59")}`));
      else { const d = await api<{ rows: Row[] }>(base + "reports/custom", { from, to: to + "T23:59:59", accountCodes: codes.split(/[,،\s]+/).filter(Boolean) }); setCustom(d.rows); }
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <section className="panel acc-reports">
      <h3><Icon name="ChartNoAxesCombined" size={18} />{fa ? "گزارش سود و زیان و گزارش دلخواه" : "Profit & loss and custom reports"}</h3>
      <div className="domain-toolbar">
        <label>{fa ? "از" : "From"}<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>{fa ? "تا" : "To"}<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <Button variant="primary" disabled={busy} onClick={() => run("pl")}>{fa ? "سود و زیان" : "Profit & loss"}</Button>
        <label className="acc-grow">{fa ? "کد حساب‌ها (خالی = همه)" : "Account codes (empty = all)"}<input value={codes} onChange={(e) => setCodes(e.target.value)} placeholder="4000, 5100" dir="ltr" /></label>
        <Button disabled={busy} onClick={() => run("custom")}>{fa ? "گزارش دلخواه" : "Custom report"}</Button>
        {(pl || custom) && <Button onClick={() => window.print()}><Icon name="Printer" size={15} />{fa ? "چاپ / PDF" : "Print / PDF"}</Button>}
      </div>
      {error && <p role="alert" className="plan-notice">{error}</p>}
      {pl && (
        <>
          <KpiGrid items={[
            { label: fa ? "کل درآمد" : "Total revenue", value: fmt(pl.revenueTotal, modeState?.baseCurrency ?? "IRT"), icon: "TrendingUp", tone: "green" },
            { label: fa ? "کل هزینه" : "Total expenses", value: fmt(pl.expenseTotal, modeState?.baseCurrency ?? "IRT"), icon: "Receipt", tone: "blue" },
            { label: fa ? "سود خالص" : "Net profit", value: fmt(pl.netProfit, modeState?.baseCurrency ?? "IRT"), icon: "Coins", tone: "purple" },
          ]} />
          <div className="acc-two">
            <Table rows={pl.revenueByAccount.map((r) => ({ ...r, name: !fa && r.nameEn ? r.nameEn : r.name }))} columns={[field("code", "کد", "Code"), field("name", "درآمد", "Revenue"), field("amount", "مبلغ", "Amount")]} />
            <Table rows={pl.expenseByAccount.map((r) => ({ ...r, name: !fa && r.nameEn ? r.nameEn : r.name }))} columns={[field("code", "کد", "Code"), field("name", "هزینه", "Expense"), field("amount", "مبلغ", "Amount")]} />
          </div>
        </>
      )}
      {custom && <Table rows={custom.map((r) => ({ ...r, name: !fa && r.nameEn ? r.nameEn : r.name }))} columns={[field("code", "کد", "Code"), field("name", "حساب", "Account"), field("type", "نوع", "Type"), field("debitTotal", "بدهکار", "Debit"), field("creditTotal", "بستانکار", "Credit")]} />}
    </section>
  );
}

function Accounts({ setup }: { setup: boolean }) {
  const { lang } = useAcc();
  const fa = lang === "fa";
  const path = usePathname();
  const accountCode = /^\/accounting\/accounts\/([^/]+)$/.exec(path)?.[1];
  const accounts = useRemote<{ accounts: Account[] }>(base + "accounts");
  const balance = useRemote<{ rows: Row[] }>(base + "reports/trial-balance");
  const [selected, setSelected] = useState(
    accountCode ? decodeURIComponent(accountCode) : "",
  );
  const columns = [
    field("code", "کد", "Code"),
    name,
    field("typeLabel", "نوع", "Type"),
  ];
  const [type, setType] = useState("all"), [q, setQ] = useState(""), [page, setPage] = useState(0);
  const TYPES: [string, string, string, string, "orange" | "green" | "blue" | "purple", string][] = [
    ["asset", "دارایی‌ها", "Assets", "Wallet", "orange", "دارایی"],
    ["liability", "بدهی‌ها", "Liabilities", "Scale", "green", "بدهی"],
    ["equity", "حقوق صاحبان سهام", "Equity", "Shapes", "blue", "سرمایه"],
    ["revenue", "درآمدها", "Revenue", "TrendingUp", "blue", "درآمد"],
    ["expense", "هزینه‌ها", "Expenses", "Receipt", "purple", "هزینه"],
  ];
  const all = accounts.data?.accounts ?? [];
  const shown = all.filter((a) => (type === "all" || a.type === type) && (!q.trim() || `${a.code} ${a.name} ${a.nameEn ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())));
  const PAGE = 25, pages = Math.max(1, Math.ceil(shown.length / PAGE)), at = Math.min(page, pages - 1);
  return (
    <section className="panel">
      {accounts.data && (
        <KpiGrid items={TYPES.filter((t) => t[0] !== "equity").map(([t, , b, icon, tone, one]) => ({ label: fa ? `حساب‌های ${one}` : `${b} accounts`, value: all.filter((x) => x.type === t).length, icon, tone, note: fa ? "فعال" : "Active" }))} />
      )}
      <div className="acc-pills" role="tablist" aria-label={fa ? "نوع حساب" : "Account type"}>
        {[["all", "همهٔ حساب‌ها", "All accounts"] as const, ...TYPES.map(([t, a, b]) => [t, a, b] as const)].map(([t, a, b]) => (
          <button key={t} role="tab" aria-selected={type === t} className={type === t ? "selected" : ""} onClick={() => { setType(t); setPage(0); }}>{fa ? a : b}</button>
        ))}
      </div>
      <div className="domain-toolbar">
        <Create
          title={fa ? "حساب جدید" : "New account"}
          url={base + "accounts"}
          fields={[
            field("code", "کد", "Code"),
            name,
            field(
              "nameEn",
              "نام انگلیسی",
              "English name",
              "text",
              undefined,
              true,
            ),
            field("type", "نوع", "Type", "select", [
              "asset",
              "liability",
              "equity",
              "revenue",
              "expense",
            ]),
          ]}
          onDone={accounts.reload}
        />
        <Button
          onClick={() => {
            accounts.reload();
            balance.reload();
          }}
        >
          {fa ? "تازه‌سازی" : "Refresh"}
        </Button>
        <input className="acc-search" type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder={fa ? "جست‌وجو در حساب‌ها…" : "Search accounts…"} aria-label={fa ? "جست‌وجو در حساب‌ها" : "Search accounts"} />
      </div>
      <Notice error={accounts.error} loading={!accounts.data} />
      {accounts.data && (
        <Table
          rows={shown.slice(at * PAGE, at * PAGE + PAGE).map((a) => ({
            ...a,
            name: accountName(a, lang),
            typeLabel: (() => { const t = TYPES.find((x) => x[0] === a.type); return t ? (fa ? t[1] : t[2]) : a.type; })(),
          }))}
          columns={columns}
          actions={(r) => (
            <Button onClick={() => setSelected(String(r.code))}>
              <Icon name="RefreshCw" size={14} />{fa ? "گردش حساب" : "Account entries"}
            </Button>
          )}
        />
      )}
      {accounts.data && shown.length > PAGE && (
        <nav className="acc-pager" aria-label={fa ? "صفحه‌ها" : "Pages"}>
          <span>{fa ? `نمایش ${at * PAGE + 1} تا ${Math.min(shown.length, at * PAGE + PAGE)} از ${shown.length}` : `${at * PAGE + 1}–${Math.min(shown.length, at * PAGE + PAGE)} of ${shown.length}`}</span>
          <div>{Array.from({ length: pages }, (_, i) => <button key={i} className={i === at ? "selected" : ""} aria-current={i === at ? "page" : undefined} onClick={() => setPage(i)}>{i + 1}</button>)}</div>
        </nav>
      )}
      {!setup && (
        <>
          <h3>{fa ? "تراز آزمایشی" : "Trial balance"}</h3>
          <Notice error={balance.error} loading={!balance.data} />
          {balance.data && (
            <Table
              rows={balance.data.rows}
              columns={[
                field("code", "کد", "Code"),
                name,
                field("debitTotal", "بدهکار", "Debit"),
                field("creditTotal", "بستانکار", "Credit"),
                field("balance", "مانده", "Balance"),
              ]}
            />
          )}
        </>
      )}
      {selected && (
        <Modal
          title={(fa ? "گردش حساب " : "Account entries ") + selected}
          onClose={() => setSelected("")}
        >
          <AccountEntries code={selected} />
        </Modal>
      )}
    </section>
  );
}
function AccountEntries({ code }: { code: string }) {
  const { data, error } = useRemote<{ lines: Row[] }>(
    base + `accounts/${enc(code)}/entries`,
  );
  return (
    <>
      <Notice error={error} loading={!data} />
      {data && (
        <Table
          rows={data.lines}
          columns={[
            field("entry.entryDate", "تاریخ", "Date"),
            field("entry.memo", "شرح", "Memo"),
            field("debit", "بدهکار", "Debit"),
            field("credit", "بستانکار", "Credit"),
          ]}
        />
      )}
    </>
  );
}
function Journal() {
  const { lang } = useAcc();
  const fa = lang === "fa";
  const { data, error, reload } = useRemote<{ entries: JournalEntry[] }>(
    base + "journal-entries",
  );
  const [selected, setSelected] = useState<JournalEntry | null>(null);
  return (
    <section className="panel">
      <div className="domain-toolbar">
        <AccountingDocumentForm kind="journal" onDone={reload} />
        <Button onClick={reload}>{fa ? "تازه‌سازی" : "Refresh"}</Button>
      </div>
      <Notice error={error} loading={!data} />
      {data && (
        <Table
          rows={data.entries as unknown as Row[]}
          columns={[
            field("entryDate", "تاریخ", "Date"),
            field("memo", "شرح", "Memo"),
            field("isReversed", "برگشت‌خورده", "Reversed"),
          ]}
          actions={(r) => (
            <>
              <Button onClick={() => setSelected(r as unknown as JournalEntry)}>
                {fa ? "ردیف‌ها" : "Lines"}
              </Button>
              {!r.isReversed && (
                <Action
                  label={fa ? "برگشت سند" : "Reverse entry"}
                  url={base + `journal-entries/${enc(r.id!)}`}
                  method="POST"
                  body={{ action: "reverse" }}
                  onDone={reload}
                />
              )}
            </>
          )}
        />
      )}
      {selected && (
        <Modal
          title={selected.memo ?? (fa ? "سند" : "Journal")}
          onClose={() => setSelected(null)}
        >
          <Table
            rows={selected.lines as unknown as Row[]}
            columns={[
              field("account.code", "کد حساب", "Account code"),
              field("debit", "بدهکار", "Debit"),
              field("credit", "بستانکار", "Credit"),
              field("memo", "شرح", "Memo"),
            ]}
          />
        </Modal>
      )}
    </section>
  );
}

function Expenses() {
  const { lang } = useAcc();
  const fa = lang === "fa";
  const { data, error, reload } = useRemote<{ expenses: Row[] }>(
    base + "expenses",
  );
  const vendors = useRemote<{ vendors: Row[] }>(base + "vendors");
  const properties = useRemote<{ properties: Row[] }>("/api/crm/properties");
  return (
    <section className="panel">
      <Create
        title={fa ? "ثبت هزینه" : "Record expense"}
        url={base + "expenses"}
        fields={[
          code,
          money,
          currency,
          description,
          field("kind", "نوع", "Kind", "select", ["cash_expense", "bill"]),
          field("expenseDate", "تاریخ", "Date", "date"),
          {
            ...field(
              "vendorId",
              "تأمین‌کننده",
              "Vendor",
              "select",
              undefined,
              true,
            ),
            choices: [
              { value: "", label: "—" },
              ...(vendors.data?.vendors ?? []).map((v) => ({
                value: v.id!,
                label: String(v.name),
              })),
            ],
          },
          {
            ...field(
              "propertyId",
              "ملک (برای شارژ، قبض، نظافت و… یک واحد)",
              "Property (for a unit's service charge, bills, cleaning…)",
              "select",
              undefined,
              true,
            ),
            choices: [
              { value: "", label: fa ? "— هزینهٔ عمومی دفتر —" : "— General office expense —" },
              ...(properties.data?.properties ?? []).map((p) => ({
                value: p.id!,
                label: String(p.title),
              })),
            ],
          },
        ]}
        onDone={reload}
      />
      <Create
        title={fa ? "تأمین‌کننده جدید" : "New vendor"}
        url={base + "vendors"}
        fields={[
          name,
          field("phone", "تلفن", "Phone", "tel", undefined, true),
          field("email", "ایمیل", "Email", "email", undefined, true),
        ]}
        onDone={vendors.reload}
      />
      <Notice error={vendors.error} loading={!vendors.data} />
      {vendors.data && (
        <details>
          <summary>{fa ? "تأمین‌کنندگان" : "Vendors"}</summary>
          <Table
            rows={vendors.data.vendors}
            columns={[
              name,
              field("phone", "تلفن", "Phone"),
              field("email", "ایمیل", "Email"),
            ]}
          />
        </details>
      )}
      <Notice error={error} loading={!data} />
      {data && (
        <Table
          rows={data.expenses}
          columns={[
            description,
            field("accountCode", "کد حساب", "Account code"),
            money,
            currency,
            field("status", "وضعیت", "Status"),
            field("vendor.name", "تأمین‌کننده", "Vendor"),
            field("property.title", "ملک", "Property"),
          ]}
          actions={(r) => (
            <>
              {(r.status === "pending_approval"
                ? ["approve", "reject"]
                : r.status === "approved"
                  ? ["pay"]
                  : []
              ).map((action) => (
                <Action
                  key={action}
                  label={
                    fa
                      ? { approve: "تأیید", reject: "رد", pay: "ثبت پرداخت" }[
                          action
                        ]!
                      : {
                          approve: "Approve",
                          reject: "Reject",
                          pay: "Record payment",
                        }[action]!
                  }
                  url={base + `expenses/${enc(r.id!)}`}
                  body={{ action }}
                  onDone={reload}
                  caution={
                    action === "pay"
                      ? fa
                        ? "این گزینه پرداخت بانکی انجام نمی‌دهد؛ فقط پرداخت انجام‌شده را در دفتر ثبت می‌کند."
                        : "This records an already completed payment in the ledger; it does not make a bank transfer."
                      : undefined
                  }
                />
              ))}
            </>
          )}
        />
      )}
    </section>
  );
}

function Bank() {
  const { lang, get } = useAcc();
  const fa = lang === "fa";
  const accounts = useRemote<{ bankAccounts: Row[] }>(base + "bank-accounts");
  const tx = useRemote<{ transactions: Row[] }>(base + "bank-transactions");
  const [candidates, setCandidates] = useState<{
      id: string;
      rows: Row[];
    } | null>(null),
    [error, setError] = useState("");
  return (
    <>
      <section className="panel">
        <Create
          title={fa ? "حساب بانکی جدید" : "New bank account"}
          url={base + "bank-accounts"}
          fields={[
            name,
            field(
              "accountNumber",
              "شماره حساب",
              "Account number",
              "text",
              undefined,
              true,
            ),
            currency,
            field(
              "openingBalance",
              "مانده افتتاحیه",
              "Opening balance",
              "number",
            ),
          ]}
          defaults={{ openingBalance: 0 }}
          onDone={accounts.reload}
        />
        <Notice error={accounts.error} loading={!accounts.data} />
        {accounts.data && (
          <Table
            rows={accounts.data.bankAccounts}
            columns={[
              field("id", "شناسه", "ID"),
              name,
              currency,
              field("accountNumber", "شماره حساب", "Account number"),
            ]}
          />
        )}
      </section>
      <section className="panel">
        <Create
          title={fa ? "ورود گردش CSV" : "Import CSV transactions"}
          url={base + "bank-transactions/import"}
          fields={[
            field("bankAccountId", "شناسه حساب بانکی", "Bank account ID"),
            field(
              "csv",
              "CSV با ستون‌های date,description,amount",
              "CSV: date,description,amount",
              "textarea",
            ),
          ]}
          onDone={tx.reload}
        />
        <Notice error={tx.error || error} loading={!tx.data} />
        {tx.data && (
          <Table
            rows={tx.data.transactions}
            columns={[
              field("date", "تاریخ", "Date"),
              description,
              money,
              field("status", "وضعیت", "Status"),
            ]}
            actions={(r) =>
              r.status === "unmatched" && (
                <>
                  <Button
                    onClick={async () => {
                      try {
                        const d = await get<{ candidates: Row[] }>(
                          base + `bank-transactions/${enc(r.id!)}`,
                        );
                        setCandidates({ id: r.id!, rows: d.candidates });
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  >
                    {fa ? "پیشنهادهای تطبیق" : "Match candidates"}
                  </Button>
                  <Action
                    label={fa ? "نادیده گرفتن" : "Ignore"}
                    url={base + `bank-transactions/${enc(r.id!)}`}
                    body={{ action: "ignore" }}
                    onDone={tx.reload}
                  />
                </>
              )
            }
          />
        )}
        {candidates && (
          <Modal
            title={fa ? "تطبیق با انتخاب شما" : "Choose a match"}
            onClose={() => setCandidates(null)}
          >
            <Table
              rows={candidates.rows}
              columns={[description, money, field("type", "نوع", "Type")]}
              actions={(r) => (
                <Action
                  label={fa ? "تطبیق" : "Match"}
                  url={base + `bank-transactions/${enc(candidates.id)}`}
                  body={{
                    action: "match",
                    matchedType: r.type,
                    matchedId: r.id,
                  }}
                  onDone={() => {
                    setCandidates(null);
                    tx.reload();
                  }}
                />
              )}
            />
          </Modal>
        )}
      </section>
    </>
  );
}

function Payroll() {
  const { lang } = useAcc();
  const fa = lang === "fa";
  const people = useRemote<{ employees: Row[] }>(base + "employees");
  const runs = useRemote<{ runs: Row[] }>(base + "payroll-runs");
  return (
    <>
      <section className="panel">
        <Create
          title={fa ? "کارمند جدید" : "New employee"}
          url={base + "employees"}
          fields={[
            name,
            field("baseSalary", "حقوق پایه", "Base salary", "number"),
          ]}
          onDone={people.reload}
        />
        <Notice error={people.error} loading={!people.data} />
        {people.data && (
          <Table
            rows={people.data.employees}
            columns={[
              name,
              field("baseSalary", "حقوق پایه", "Base salary"),
              field("isActive", "فعال", "Active"),
            ]}
          />
        )}
      </section>
      <section className="panel">
        <Create
          title={fa ? "ساخت پیش‌نویس حقوق" : "Generate draft payroll"}
          url={base + "payroll-runs"}
          fields={[period]}
          onDone={runs.reload}
        />
        <Notice error={runs.error} loading={!runs.data} />
        {runs.data?.runs.map((r) => (
          <article key={r.id}>
            <h3>
              <Cell value={r.period} /> · <Cell value={r.status} />
            </h3>
            <Table
              rows={r.payslips as Row[]}
              columns={[
                field("employee.name", "کارمند", "Employee"),
                field("baseSalary", "حقوق پایه", "Base salary"),
                field("bonus", "پاداش", "Bonus"),
                field("deductions", "کسورات", "Deductions"),
                field("netPay", "خالص", "Net pay"),
              ]}
              actions={(slip) =>
                r.status === "draft" && (
                  <Create
                    title={
                      fa ? "ویرایش پاداش و کسورات" : "Edit bonus and deductions"
                    }
                    url={base + `payslips/${enc(slip.id!)}`}
                    method="PUT"
                    fields={[
                      field("bonus", "پاداش", "Bonus", "number"),
                      field("deductions", "کسورات", "Deductions", "number"),
                    ]}
                    defaults={slip}
                    onDone={runs.reload}
                  />
                )
              }
            />
            {r.status !== "paid" && (
              <Action
                label={
                  r.status === "draft"
                    ? fa
                      ? "تأیید حقوق"
                      : "Approve payroll"
                    : fa
                      ? "ثبت پرداخت حقوق"
                      : "Record payroll payment"
                }
                url={base + `payroll-runs/${enc(r.id!)}`}
                body={{ action: r.status === "draft" ? "approve" : "pay" }}
                onDone={runs.reload}
                caution={
                  fa
                    ? "این تغییر فقط در دفتر مالی ثبت می‌شود و انتقال بانکی انجام نمی‌دهد."
                    : "This updates the ledger only; it does not make a bank transfer."
                }
              />
            )}
          </article>
        ))}
      </section>
    </>
  );
}

function Budgets() {
  const { lang } = useAcc();
  const fa = lang === "fa";
  const [date, setDate] = useState(month());
  const { data, error, reload } = useRemote<{ rows: Row[] }>(
    base + "budgets?period=" + date + "-01",
  );
  return (
    <section className="panel">
      <div className="domain-toolbar">
        <label>
          {fa ? "ماه" : "Month"}
          <input
            type="month"
            value={date}
            onChange={(e) => {
              if (e.target.value) setDate(e.target.value);
            }}
          />
        </label>
        <Create
          title={fa ? "بودجه حساب" : "Account budget"}
          url={base + "budgets"}
          fields={[code, period, money]}
          defaults={{ period: date }}
          onDone={reload}
        />
      </div>
      <Notice error={error} loading={!data} />
      {data && (
        <Table
          rows={data.rows}
          columns={[
            code,
            field("accountName", "حساب", "Account"),
            field("budgeted", "بودجه", "Budget"),
            field("actual", "واقعی", "Actual"),
            field("variance", "انحراف", "Variance"),
            field("variancePercent", "درصد انحراف", "Variance %"),
          ]}
        />
      )}
    </section>
  );
}

function Tax() {
  const { lang, fmt } = useAcc();
  const fa = lang === "fa";
  const rates = useRemote<{ taxRates: Row[] }>(base + "tax-rates");
  const vat = useRemote<{
    inputTax: number;
    outputTax: number;
    netPayable: number;
  }>(base + "reports/vat");
  return (
    <>
      <TaxPackPicker onDone={rates.reload} />
      <section className="panel">
        <Create
          title={fa ? "نرخ مالیات جدید" : "New tax rate"}
          url={base + "tax-rates"}
          fields={[name, field("ratePercent", "درصد", "Rate %", "number")]}
          onDone={rates.reload}
        />
        <Notice error={rates.error} loading={!rates.data} />
        {rates.data && (
          <Table
            rows={rates.data.taxRates}
            columns={[
              name,
              field("ratePercent", "درصد", "Rate %"),
              field("isDefault", "پیش‌فرض", "Default"),
            ]}
          />
        )}
      </section>
      <section className="panel">
        <h3>{fa ? "ارزش افزودهٔ ماه جاری" : "Current-month VAT"}</h3>
        <Notice error={vat.error} loading={!vat.data} />
        {vat.data && (
          <dl className="cost-summary">
            {["outputTax", "inputTax", "netPayable"].map((k) => (
              <div key={k}>
                <dt>
                  {fa
                    ? {
                        outputTax: "مالیات فروش",
                        inputTax: "مالیات خرید",
                        netPayable: "خالص پرداختنی",
                      }[k]
                    : k}
                </dt>
                <dd>{fmt(vat.data![k as keyof typeof vat.data], "IRT")}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>
    </>
  );
}

function Periods() {
  const { lang, api } = useAcc();
  const fa = lang === "fa";
  const { data, error, reload } = useRemote<{ periods: Row[] }>(
    base + "fiscal-periods",
  );
  const [audit, setAudit] = useState<Row | null>(null),
    [auditError, setAuditError] = useState("");
  return (
    <section className="panel">
      <Create
        title={fa ? "دوره مالی جدید" : "New fiscal period"}
        url={base + "fiscal-periods"}
        fields={[
          field("startDate", "شروع", "Start", "date"),
          field("endDate", "پایان", "End", "date"),
        ]}
        onDone={reload}
      />
      <Notice error={error || auditError} loading={!data} />
      {data && (
        <Table
          rows={data.periods}
          columns={[
            field("startDate", "شروع", "Start"),
            field("endDate", "پایان", "End"),
            field("isLocked", "بسته", "Locked"),
          ]}
          actions={(r) => (
            <>
              <Button
                onClick={async () => {
                  setAuditError("");
                  try {
                    const d = await api<{ report: Row }>(
                      base + "ai/audit-copilot",
                      { from: r.startDate, to: r.endDate },
                    );
                    setAudit(d.report);
                  } catch (e) {
                    setAuditError((e as Error).message);
                  }
                }}
              >
                {fa ? "بررسی پیش از بستن" : "Pre-close review"}
              </Button>
              <Action
                label={
                  r.isLocked
                    ? fa
                      ? "بازگشایی دوره"
                      : "Reopen period"
                    : fa
                      ? "بستن دوره"
                      : "Close period"
                }
                url={base + `fiscal-periods/${enc(r.id!)}`}
                body={{ action: r.isLocked ? "reopen" : "close" }}
                onDone={reload}
              />
            </>
          )}
        />
      )}
      {audit && (
        <Modal
          title={fa ? "بررسی دوره" : "Period review"}
          onClose={() => setAudit(null)}
        >
          <p>
            {fa ? "تراز بودن دفتر" : "Ledger balanced"}:{" "}
            <Cell value={audit.ledgerBalanced} />
          </p>
          <p>
            {fa ? "آمادهٔ بستن" : "Ready to close"}:{" "}
            <Cell value={audit.readyToClose} />
          </p>
          <Table
            rows={audit.findings as Row[]}
            columns={[
              field("category", "دسته", "Category"),
              field("count", "تعداد", "Count"),
              field("detail", "جزئیات", "Detail"),
            ]}
          />
        </Modal>
      )}
    </section>
  );
}

type Owner = { id: string; name: string; phone: string | null; email: string | null };
type RentalUnit = { id: string; title: string; ownerContactId: string | null; ownerContact: Owner | null };

/** The unit's owner, editable in place: the statement can only be emailed to a recorded owner,
 *  and the owner signs in to the portal with this email. Writes go through the CRM's own APIs. */
function OwnerPanel() {
  const { lang, api, get, canWrite } = useAcc();
  const fa = lang === "fa";
  const units = useRemote<{ properties: RentalUnit[] }>("/api/crm/properties?listingType=short_term_rent");
  const [unitId, setUnitId] = useState("");
  const [contacts, setContacts] = useState<Owner[]>([]);
  const [email, setEmail] = useState<string | null>(null);
  const [newName, setNewName] = useState(""), [newEmail, setNewEmail] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState("");
  const list = units.data?.properties ?? [];
  const unit = list.find((u) => u.id === unitId) ?? list[0];
  const owner = unit?.ownerContact ?? null;
  useEffect(() => {
    if (!canWrite || !unit || owner) return;
    let on = true;
    void get<{ contacts: Owner[] }>("/api/crm/contacts").then((d) => on && setContacts(d.contacts)).catch(() => {});
    return () => { on = false; };
  }, [canWrite, unit, owner, get]);
  const run = async (work: () => Promise<unknown>, ok: string) => {
    if (busy) return;
    setBusy(true); setError(""); setDone("");
    try { await work(); setDone(ok); setEmail(null); units.reload(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  if (!list.length) return units.error ? <Notice error={units.error} loading={false} /> : null;
  return (
    <section className="panel acc-owner">
      <div className="acc-owner-head">
        <h3><Icon name="UserRound" size={18} />{fa ? "مالک واحد" : "Unit owner"}</h3>
        <select value={unit?.id ?? ""} onChange={(e) => { setUnitId(e.target.value); setEmail(null); setDone(""); setError(""); }} aria-label={fa ? "واحد اجاره" : "Rental unit"}>
          {list.map((u) => <option key={u.id} value={u.id}>{u.title}</option>)}
        </select>
      </div>
      {owner ? (
        <div className="acc-owner-row">
          <strong>{owner.name}</strong>
          {owner.phone && <bdi dir="ltr">{owner.phone}</bdi>}
          {email !== null ? (
            <form className="domain-actions" onSubmit={(e) => { e.preventDefault(); void run(() => api(`/api/crm/contacts/${enc(owner.id)}`, { email: email.trim() || null }, "PATCH"), fa ? "ایمیل مالک ذخیره شد." : "Owner email saved."); }}>
              <input type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="owner@example.com" aria-label={fa ? "ایمیل مالک" : "Owner email"} autoFocus />
              <Button type="submit" variant="primary" disabled={busy}>{fa ? "ذخیره" : "Save"}</Button>
              <Button onClick={() => setEmail(null)}>{fa ? "لغو" : "Cancel"}</Button>
            </form>
          ) : owner.email ? (
            <span className="domain-actions"><bdi dir="ltr">{owner.email}</bdi>{canWrite && <Button onClick={() => setEmail(owner.email ?? "")}><Icon name="Pencil" size={14} />{fa ? "ویرایش ایمیل" : "Edit email"}</Button>}</span>
          ) : canWrite ? (
            <Button className="acc-warn" onClick={() => setEmail("")}><Icon name="Plus" size={14} />{fa ? "افزودن ایمیل (لازم برای ارسال و ورود مالک به پنل)" : "Add email (needed to send and for portal sign-in)"}</Button>
          ) : null}
        </div>
      ) : (
        <div className="acc-owner-missing">
          <p>{fa ? "این واحد هنوز مالک ثبت‌شده ندارد و تسویه بدون مالک ارسال نمی‌شود. یک مخاطب را انتخاب کنید یا همین‌جا بسازید." : "This unit has no owner yet, so statements cannot be sent. Pick a contact or create one here."}</p>
          {canWrite && (
            <div className="domain-toolbar">
              <select defaultValue="" disabled={busy} onChange={(e) => { const id = e.target.value; if (id && unit) void run(() => api(`/api/crm/properties/${enc(unit.id)}`, { ownerContactId: id }, "PATCH"), fa ? "مالک ثبت شد." : "Owner set."); }} aria-label={fa ? "انتخاب از مخاطبین" : "Choose a contact"}>
                <option value="">{fa ? "انتخاب از مخاطبین" : "Choose an existing contact"}</option>
                {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={fa ? "نام مالک جدید" : "New owner's name"} aria-label={fa ? "نام مالک جدید" : "New owner's name"} />
              <input type="email" dir="ltr" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder={fa ? "ایمیل (برای ورود به پنل مالک)" : "Email (for portal sign-in)"} aria-label={fa ? "ایمیل مالک جدید" : "New owner's email"} />
              <Button variant="primary" disabled={busy || !newName.trim() || !unit} onClick={() => void run(async () => {
                const d = await api<{ contact: { id: string } }>("/api/crm/contacts", { name: newName.trim(), email: newEmail.trim() || undefined, status: "customer" });
                await api(`/api/crm/properties/${enc(unit!.id)}`, { ownerContactId: d.contact.id }, "PATCH");
                setNewName(""); setNewEmail("");
              }, fa ? "مالک ساخته و ثبت شد." : "Owner created and set.")}>{fa ? "ساخت و ثبت مالک" : "Create and set owner"}</Button>
            </div>
          )}
        </div>
      )}
      {error && <p role="alert" className="plan-notice">{error}</p>}
      {done && <p role="status" className="acc-ok">{done}</p>}
    </section>
  );
}

const EMAIL_LANGS: [string, string][] = [["fa", "فارسی"], ["en", "English"], ["de", "Deutsch"], ["tr", "Türkçe"]];

function Statements() {
  const { lang, get } = useAcc();
  const fa = lang === "fa";
  const [sendLang, setSendLang] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState("");
  const { data, error, reload } = useRemote<{ statements: Row[] }>(
    base + "owner-statements",
  );
  const [detail, setDetail] = useState<Row | null>(null),
    [detailError, setDetailError] = useState("");
  return (
    <>
    <OwnerPanel />
    <section className="panel">
      <AccountingDocumentForm kind="statement" onDone={reload} />
      <Notice error={error || detailError} loading={!data} />
      {data && (
        <Table
          rows={data.statements}
          columns={[
            field("property.title", "ملک", "Property"),
            field("month", "ماه", "Month"),
            field("netProfit", "سود", "Net profit"),
            field("ownerShare", "سهم مالک", "Owner share"),
            currency,
            field("status", "وضعیت", "Status"),
          ]}
          actions={(r) => (
            <>
              <Button
                onClick={async () => {
                  try {
                    const d = await get<{ statement: Row }>(
                      base + `owner-statements/${enc(r.id!)}`,
                    );
                    setDetail(d.statement);
                  } catch (e) {
                    setDetailError((e as Error).message);
                  }
                }}
              >
                {fa ? "جزئیات" : "Details"}
              </Button>
              {r.status !== "draft" && (
                <select className="acc-mini-select" value={sendLang[r.id!] ?? lang} onChange={(e) => setSendLang((m) => ({ ...m, [r.id!]: e.target.value }))} aria-label={fa ? "زبان ایمیل و گزارش ارسالی" : "Language of the sent email and statement"} title={fa ? "زبان ایمیل و گزارش ارسالی" : "Language of the sent email and statement"}>
                  {EMAIL_LANGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              )}
              {r.status === "sent" && typeof r.shareToken === "string" && r.shareToken && (
                <Button onClick={async () => { try { await navigator.clipboard.writeText(`${window.location.origin}/o/${r.shareToken}`); setCopied(r.id!); } catch { window.prompt(fa ? "لینک صفحهٔ مالک" : "Owner page link", `${window.location.origin}/o/${r.shareToken}`); } }}>
                  <Icon name={copied === r.id ? "Check" : "Link2"} size={14} />{copied === r.id ? (fa ? "کپی شد" : "Copied") : fa ? "کپی لینک مالک" : "Copy owner link"}
                </Button>
              )}
              {(r.status === "draft" ? ["approve"] : ["reopen", "send"]).map(
                (action) => (
                  <Action
                    key={action}
                    label={
                      fa
                        ? {
                            approve: "تأیید و ثبت سند",
                            reopen: "بازگشایی",
                            send: "ارسال ایمیل به مالک",
                          }[action]!
                        : {
                            approve: "Approve and post",
                            reopen: "Reopen",
                            send: "Email owner",
                          }[action]!
                    }
                    url={base + `owner-statements/${enc(r.id!)}`}
                    body={{ action, emailLang: sendLang[r.id!] ?? lang }}
                    onDone={reload}
                    caution={
                      action === "send"
                        ? fa
                          ? "این گزارش به ایمیل مالک ثبت‌شدهٔ ملک ارسال می‌شود."
                          : "This emails the statement to the property's recorded owner."
                        : undefined
                    }
                  />
                ),
              )}
            </>
          )}
        />
      )}
      {detail && (
        <Modal
          title={fa ? "ردیف‌های تسویه" : "Statement lines"}
          onClose={() => setDetail(null)}
        >
          <div className="domain-actions acc-print-hide">
            <Button onClick={() => window.print()}><Icon name="Printer" size={15} />{fa ? "چاپ / PDF" : "Print / PDF"}</Button>
          </div>
          <Table
            rows={detail.entries as Row[]}
            columns={[
              field("date", "تاریخ", "Date"),
              description,
              field("income", "درآمد", "Income"),
              field("expense", "هزینه", "Expense"),
            ]}
          />
        </Modal>
      )}
    </section>
    </>
  );
}

function Assistant() {
  const { lang } = useAcc();
  const fa = lang === "fa";
  const asked = useSearchParams()?.get("q") ?? "";
  const [question, setQuestion] = useState(asked.slice(0, 1000)),
    [answer, setAnswer] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const costs = useRemote<{ costs: Record<string, number> }>(
    "/api/credits/costs",
  );
  const rate = costs.data?.costs.tool_accounting_ask ?? costs.data?.costs.tool;
  const lock = useRef(false);
  return (
    <section className="panel">
      <h3>{fa ? "پرسش از دفتر مالی" : "Ask your ledger"}</h3>
      <p>
        {fa
          ? "پاسخ از اطلاعات همین فضای کاری؛ بدون ثبت خودکار سند."
          : "Answers from this workspace; no automatic journal posting."}
      </p>
      {asked && <p className="acc-prefill"><Icon name="Sparkles" size={15} />{fa ? "سؤال آماده شد. هزینه را ببینید و اگر خواستید «دریافت پاسخ» را بزنید." : "Your question is ready. Check the cost, then press Get answer."}</p>}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (lock.current || rate == null) return;
          lock.current = true;
          setBusy(true);
          setError("");
          setAnswer("");
          try {
            const r = await fetch(base + "ai/ask", {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ question }),
            });
            if (!r.ok) {
              const d = await r.json();
              throw Error(d.error);
            }
            await readStream(r, (text) => setAnswer((a) => a + text));
          } catch (e) {
            setError((e as Error).message);
          } finally {
            lock.current = false;
            setBusy(false);
          }
        }}
      >
        <label>
          {fa ? "سؤال شما" : "Your question"}
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            required
            rows={4}
          />
        </label>
        <p>
          {rate == null
            ? fa
              ? "تعرفه هنوز دریافت نشده است."
              : "Cost not loaded yet."
            : `${rate} ${fa ? "کردیت" : "credits"}`}
        </p>
        <Button
          variant="primary"
          type="submit"
          disabled={busy || !question.trim() || rate == null}
        >
          {busy
            ? fa
              ? "در حال پاسخ…"
              : "Answering…"
            : fa
              ? "دریافت پاسخ"
              : "Get answer"}
        </Button>
      </form>
      {error && <p role="alert">{error}</p>}
      {answer && (
        <div
          className="panel"
          aria-live="polite"
          style={{ whiteSpace: "pre-wrap" }}
        >
          {answer}
        </div>
      )}
    </section>
  );
}

function Automation() {
  const { lang } = useAcc();
  const fa = lang === "fa";
  const { data, error, reload } = useRemote<{ reports: Row[] }>(
    base + "scheduled-reports",
  );
  return (
    <section className="panel">
      <h3>{fa ? "گزارش‌های زمان‌بندی‌شده" : "Scheduled reports"}</h3>
      <p>
        {fa
          ? "ارسال پس از بررسی و تأیید اولین گزارش انجام می‌شود."
          : "Delivery requires review and approval of the first report."}
      </p>
      <Create
        title={fa ? "گزارش جدید" : "New report"}
        url={base + "scheduled-reports"}
        fields={[
          field("reportType", "نوع گزارش", "Report type", "select", [
            "weekly_summary",
            "monthly_pl",
            "monthly_vat",
          ]),
          field("frequency", "تناوب", "Frequency", "select", [
            "weekly",
            "monthly",
          ]),
          field("recipientEmail", "ایمیل گیرنده", "Recipient email", "email"),
          currency,
        ]}
        map={(d) => ({ ...d, lang })}
        onDone={reload}
      />
      <Notice error={error} loading={!data} />
      {data && (
        <Table
          rows={data.reports}
          columns={[
            field("reportType", "نوع", "Type"),
            field("frequency", "تناوب", "Frequency"),
            field("recipientEmail", "گیرنده", "Recipient"),
            field("status", "وضعیت", "Status"),
            field("lastRunAt", "آخرین اجرا", "Last run"),
          ]}
          actions={(r) => (
            <>
              <ReportPreview row={r} />
              {(r.status === "awaiting_approval"
                ? ["approve-first-run"]
                : r.status === "active"
                  ? ["pause"]
                  : r.status === "paused"
                    ? ["resume"]
                    : []
              ).map((action) => (
                <Action
                  key={action}
                  label={
                    fa
                      ? {
                          "approve-first-run": "تأیید اولین گزارش",
                          pause: "توقف",
                          resume: "ادامه",
                        }[action]!
                      : {
                          "approve-first-run": "Approve first report",
                          pause: "Pause",
                          resume: "Resume",
                        }[action]!
                  }
                  url={base + `scheduled-reports/${enc(r.id!)}`}
                  body={{ action }}
                  onDone={reload}
                />
              ))}
            </>
          )}
        />
      )}
    </section>
  );
}
function ReportPreview({ row }: { row: Row }) {
  const { lang } = useAcc();
  const [open, setOpen] = useState(false);
  return row.firstRunPreview ? (
    <>
      <Button onClick={() => setOpen(true)}>
        {lang === "fa" ? "پیش‌نمایش" : "Preview"}
      </Button>
      {open && (
        <Modal
          title={lang === "fa" ? "پیش‌نمایش گزارش" : "Report preview"}
          onClose={() => setOpen(false)}
        >
          <div style={{ whiteSpace: "pre-wrap" }}>
            {String(row.firstRunPreview)}
          </div>
        </Modal>
      )}
    </>
  ) : null;
}
