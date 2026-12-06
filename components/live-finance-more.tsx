"use client";
// Finance phases 4-6: cheques, fixed assets, branch report, tax packs and Holoo/Sepidar import.
// Backend: /api/accounting/{cheques,fixed-assets,branches,tax-rates/pack,import}.
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useAcc } from "./live-accounting-context";
import { Button, Icon, Modal } from "./ui";

const CURRENCIES = ["IRT", "GBP", "EUR", "USD", "TRY"];

function useT() {
  const { lang, fmt, api, get, act } = useAcc();
  const fa = lang === "fa";
  const t = useCallback((f: string, e: string) => (fa ? f : e), [fa]);
  const dateText = useCallback((d: string | null) => (d ? new Date(d).toLocaleDateString(fa ? "fa-IR" : "en-GB") : "—"), [fa]);
  return { fa, t, fmt, api, get, act, dateText };
}

function useLoad<T>(url: string) {
  const { get } = useAcc();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => { setError(""); get<T>(url).then(setData).catch((e) => setError((e as Error).message)); }, [get, url]);
  useEffect(load, [load]);
  return { data, error, load };
}

const warn = (w?: string | null) => { if (w) toast.warning(w); };

// ───────────────────────────── Cheques ─────────────────────────────

type Cheque = { id: string; direction: "received" | "issued"; number: string; bankName: string | null; amount: number; currency: string; dueDate: string; partyName: string; status: string; note: string | null; daysLeft: number };
type ChequeData = { cheques: Cheque[]; summary: { totals: Record<string, { received: number; issued: number }>; dueSoon: number; overdue: number; bounced: number } };
const CHQ_STATUS: Record<string, [string, string]> = { pending: ["در انتظار", "Pending"], cleared: ["وصول / پاس شد", "Cleared"], bounced: ["برگشتی", "Bounced"], cancelled: ["باطل / عودت", "Cancelled"] };

export function ChequesView() {
  const { t, fmt, api, act, dateText } = useT();
  const { data, error, load } = useLoad<ChequeData>("/api/accounting/cheques");
  const [adding, setAdding] = useState(false);
  const [tab, setTab] = useState<"open" | "all">("open");
  if (error) return <p role="alert" className="panel">{error}</p>;
  if (!data) return <p className="panel" aria-busy="true">{t("در حال بارگذاری…", "Loading…")}</p>;
  const rows = data.cheques.filter((c) => tab === "all" || c.status === "pending" || c.status === "bounced");

  async function setStatus(c: Cheque, status: string) {
    let note: string | undefined;
    if (status === "cancelled" && c.direction === "received") {
      note = window.prompt(t("دلیل عودت چک؟", "Why is the cheque returned?")) || "";
      if (!note.trim()) return;
    }
    let w: string | null = null;
    const ok = await act(async () => { w = (await api<{ ledgerWarning: string | null }>(`/api/accounting/cheques/${encodeURIComponent(c.id)}`, { status, note }, "PATCH")).ledgerWarning; });
    if (ok) { toast.success(t("وضعیت چک ثبت شد", "Cheque updated")); warn(w); load(); }
  }

  return (
    <section className="panel stock-view">
      <div className="acc-chips">
        {Object.entries(data.summary.totals).map(([cur, v]) => (
          <span key={cur} className="inv-chip"><span>{t("چک‌های دریافتی باز", "Open received")} · {cur}</span><b><bdi>{fmt(v.received, cur)}</bdi></b>{v.issued > 0 && <em>{t("پرداختی", "Issued")}: <bdi>{fmt(v.issued, cur)}</bdi></em>}</span>
        ))}
        <span className="inv-chip"><span>{t("سررسید تا ۷ روز", "Due within 7 days")}</span><b>{data.summary.dueSoon}</b></span>
        <span className="inv-chip"><span>{t("سررسید گذشته", "Overdue")}</span><b>{data.summary.overdue}</b>{data.summary.bounced > 0 && <em>{t(`${data.summary.bounced} برگشتی`, `${data.summary.bounced} bounced`)}</em>}</span>
      </div>
      <div className="domain-toolbar">
        <select aria-label={t("نمایش", "Show")} value={tab} onChange={(e) => setTab(e.target.value as "open" | "all")}>
          <option value="open">{t("چک‌های باز", "Open cheques")}</option>
          <option value="all">{t("همه چک‌ها", "All cheques")}</option>
        </select>
        <Button variant="primary" onClick={() => setAdding(true)}><Icon name="Plus" size={16} />{t("ثبت چک", "Add cheque")}</Button>
      </div>
      {rows.length === 0 ? (
        <div className="empty-state stock-empty"><Icon name="FileCheck" size={28} /><p>{t("چکی ثبت نشده. چک‌های دریافتی و پرداختی را با تاریخ سررسید ثبت کنید تا یادآوری و سند حسابداری خودکار داشته باشید.", "No cheques yet. Record received and issued cheques with their due dates to get reminders and automatic ledger entries.")}</p></div>
      ) : (
        <div className="domain-list">
          {rows.map((c) => (
            <div key={c.id} className="domain-row">
              <div>
                <b>{c.direction === "received" ? t("دریافتی", "Received") : t("پرداختی", "Issued")} · {c.partyName}</b>
                <small>{t("شماره", "No.")} {c.number}{c.bankName ? ` · ${c.bankName}` : ""} · {t("سررسید", "Due")} {dateText(c.dueDate)}
                  {c.status === "pending" && <em className={c.daysLeft < 0 ? "danger-text" : ""}> · {c.daysLeft < 0 ? t(`${-c.daysLeft} روز گذشته`, `${-c.daysLeft} days overdue`) : t(`${c.daysLeft} روز مانده`, `${c.daysLeft} days left`)}</em>}
                </small>
              </div>
              <b><bdi>{fmt(c.amount, c.currency)}</bdi></b>
              <span className="inv-chip">{t(...CHQ_STATUS[c.status] ?? [c.status, c.status])}</span>
              <div className="flex-wrap">
                {(c.status === "pending" || c.status === "bounced") && <Button onClick={() => setStatus(c, "cleared")}><Icon name="Check" size={14} />{c.direction === "received" ? t("وصول شد", "Cleared") : t("پاس شد", "Paid")}</Button>}
                {c.status === "pending" && <Button onClick={() => setStatus(c, "bounced")}><Icon name="Undo2" size={14} />{t("برگشت خورد", "Bounced")}</Button>}
                {c.status === "pending" && <Button onClick={() => setStatus(c, "cancelled")}><Icon name="X" size={14} />{t("باطل / عودت", "Cancel")}</Button>}
              </div>
            </div>
          ))}
        </div>
      )}
      {adding && <ChequeForm onClose={() => setAdding(false)} onDone={() => { setAdding(false); load(); }} />}
    </section>
  );
}

function ChequeForm({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { fa, t, api, act } = useT();
  const [direction, setDirection] = useState<"received" | "issued">("received");
  const [f, setF] = useState({ number: "", bankName: "", amount: "", currency: fa ? "IRT" : "GBP", dueDate: "", partyName: "", note: "" });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const valid = f.number.trim() && f.partyName.trim() && Number(f.amount) > 0 && f.dueDate;
  async function save() {
    setBusy(true);
    let w: string | null = null;
    const ok = await act(async () => { w = (await api<{ ledgerWarning: string | null }>("/api/accounting/cheques", { direction, ...f, amount: Number(f.amount) })).ledgerWarning; });
    setBusy(false);
    if (ok) { toast.success(t("چک ثبت شد", "Cheque saved")); warn(w); onDone(); }
  }
  return (
    <Modal title={t("ثبت چک", "Add cheque")} onClose={onClose}>
      <div className="inv-editor-head">
        <label>{t("نوع", "Type")}<select value={direction} onChange={(e) => setDirection(e.target.value as "received" | "issued")}><option value="received">{t("دریافتی (از مشتری)", "Received (from a customer)")}</option><option value="issued">{t("پرداختی (به تأمین‌کننده)", "Issued (to a supplier)")}</option></select></label>
        <label>{direction === "received" ? t("از طرف", "From") : t("در وجه", "Payable to")}<input value={f.partyName} onChange={set("partyName")} autoFocus /></label>
        <label>{t("شمارهٔ چک (صیادی)", "Cheque number")}<input value={f.number} onChange={set("number")} /></label>
        <label>{t("بانک", "Bank")}<input value={f.bankName} onChange={set("bankName")} /></label>
        <label>{t("مبلغ", "Amount")}<input type="number" min={0} value={f.amount} onChange={set("amount")} /></label>
        <label>{t("ارز", "Currency")}<select value={f.currency} onChange={set("currency")}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>{t("تاریخ سررسید", "Due date")}<input type="date" value={f.dueDate} onChange={set("dueDate")} /></label>
        <label>{t("یادداشت", "Note")}<input value={f.note} onChange={set("note")} /></label>
      </div>
      <p className="fine-print">{direction === "received" ? t("تا وصول، مبلغ در «اسناد دریافتنی» می‌ماند و بعد از وصول به بانک منتقل می‌شود.", "Until it clears, the amount sits in Cheques Receivable, then moves to the bank.") : t("تا پاس شدن، مبلغ در «اسناد پرداختنی» می‌ماند.", "Until the bank pays it, the amount sits in Cheques Payable.")}</p>
      <div className="flex-wrap"><Button variant="primary" disabled={busy || !valid} onClick={save}><Icon name="Check" size={15} />{t("ذخیره", "Save")}</Button><Button onClick={onClose}>{t("انصراف", "Cancel")}</Button></div>
    </Modal>
  );
}

// ───────────────────────────── Fixed assets ─────────────────────────────

type Asset = { id: string; name: string; category: string; cost: number; salvageValue: number; purchaseDate: string; usefulLifeMonths: number; status: string; accumulated: number; bookValue: number; monthly: number; pendingMonths: number; fullyDepreciated: boolean; disposedAt: string | null; disposalAmount: number | null };
type AssetData = { currency: string; assets: Asset[]; totals: { cost: number; bookValue: number; monthly: number; pendingMonths: number } };
const CAT: Record<string, [string, string, number]> = { furniture: ["مبلمان", "Furniture", 84], appliance: ["لوازم خانگی", "Appliances", 60], vehicle: ["خودرو", "Vehicle", 60], equipment: ["تجهیزات", "Equipment", 60], computer: ["رایانه", "Computers", 36], building: ["ساختمان", "Building", 300], other: ["سایر", "Other", 60] };

export function AssetsView() {
  const { t, fmt, api, act, dateText } = useT();
  const { data, error, load } = useLoad<AssetData>("/api/accounting/fixed-assets");
  const [adding, setAdding] = useState(false);
  const [disposing, setDisposing] = useState<Asset | null>(null);
  if (error) return <p role="alert" className="panel">{error}</p>;
  if (!data) return <p className="panel" aria-busy="true">{t("در حال بارگذاری…", "Loading…")}</p>;
  const cur = data.currency;
  async function catchUp(a: Asset) {
    let w: string | null = null;
    const ok = await act(async () => { w = (await api<{ ledgerWarning: string | null }>(`/api/accounting/fixed-assets/${encodeURIComponent(a.id)}`, { action: "depreciate" })).ledgerWarning; });
    if (ok) { toast.success(t("استهلاک ثبت شد", "Depreciation posted")); warn(w); load(); }
  }
  return (
    <section className="panel stock-view">
      <div className="acc-chips">
        <span className="inv-chip"><span>{t("بهای تمام‌شده", "Cost")}</span><b><bdi>{fmt(data.totals.cost, cur)}</bdi></b></span>
        <span className="inv-chip"><span>{t("ارزش دفتری", "Book value")}</span><b><bdi>{fmt(data.totals.bookValue, cur)}</bdi></b></span>
        <span className="inv-chip"><span>{t("استهلاک ماهانه", "Monthly depreciation")}</span><b><bdi>{fmt(data.totals.monthly, cur)}</bdi></b>{data.totals.pendingMonths > 0 && <em>{t(`${data.totals.pendingMonths} ماه ثبت‌نشده`, `${data.totals.pendingMonths} months unposted`)}</em>}</span>
      </div>
      <div className="domain-toolbar"><Button variant="primary" onClick={() => setAdding(true)}><Icon name="Plus" size={16} />{t("افزودن دارایی", "Add asset")}</Button></div>
      {data.assets.length === 0 ? (
        <div className="empty-state stock-empty"><Icon name="Armchair" size={28} /><p>{t("مبلمان، لوازم، خودرو یا تجهیزات را ثبت کنید؛ استهلاک ماهانه خودکار در حساب‌ها ثبت می‌شود.", "Add furniture, appliances, vehicles or equipment; monthly depreciation is posted to the books automatically.")}</p></div>
      ) : (
        <div className="domain-list">
          {data.assets.map((a) => (
            <div key={a.id} className="domain-row">
              <div>
                <b>{a.name}</b>
                <small>{CAT[a.category] ? t(CAT[a.category][0], CAT[a.category][1]) : a.category} · {t("خرید", "Bought")} {dateText(a.purchaseDate)} · {t(`${a.usefulLifeMonths} ماه`, `${a.usefulLifeMonths} months`)}
                  {a.status === "disposed" ? ` · ${t("فروخته / کنار گذاشته شد", "Disposed")} ${dateText(a.disposedAt)}` : a.fullyDepreciated ? ` · ${t("کامل مستهلک شده", "Fully depreciated")}` : ` · ${t("ماهانه", "Monthly")} ${fmt(a.monthly, cur)}`}
                </small>
              </div>
              <b title={t("ارزش دفتری", "Book value")}><bdi>{fmt(a.bookValue, cur)}</bdi></b>
              <div className="flex-wrap">
                {a.status === "active" && a.pendingMonths > 0 && <Button onClick={() => catchUp(a)}><Icon name="RefreshCw" size={14} />{t(`ثبت ${a.pendingMonths} ماه استهلاک`, `Post ${a.pendingMonths} months`)}</Button>}
                {a.status === "active" && <Button onClick={() => setDisposing(a)}><Icon name="LogOut" size={14} />{t("فروش / کنار گذاشتن", "Sell / dispose")}</Button>}
              </div>
            </div>
          ))}
        </div>
      )}
      {adding && <AssetForm currency={cur} onClose={() => setAdding(false)} onDone={() => { setAdding(false); load(); }} />}
      {disposing && <DisposeForm asset={disposing} currency={cur} onClose={() => setDisposing(null)} onDone={() => { setDisposing(null); load(); }} />}
    </section>
  );
}

function AssetForm({ currency, onClose, onDone }: { currency: string; onClose: () => void; onDone: () => void }) {
  const { t, api, act } = useT();
  const [f, setF] = useState({ name: "", category: "furniture", cost: "", salvageValue: "", usefulLifeMonths: "84", purchaseDate: new Date().toISOString().slice(0, 10), paidWith: "cash" });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value, ...(k === "category" ? { usefulLifeMonths: String(CAT[e.target.value]?.[2] ?? 60) } : {}) });
  const valid = f.name.trim() && Number(f.cost) > 0 && Number(f.usefulLifeMonths) > 0 && f.purchaseDate;
  async function save() {
    setBusy(true);
    let w: string | null = null;
    const ok = await act(async () => { w = (await api<{ ledgerWarning: string | null }>("/api/accounting/fixed-assets", { ...f, cost: Number(f.cost), salvageValue: Number(f.salvageValue) || 0, usefulLifeMonths: Number(f.usefulLifeMonths) })).ledgerWarning; });
    setBusy(false);
    if (ok) { toast.success(t("دارایی ثبت شد", "Asset saved")); warn(w); onDone(); }
  }
  return (
    <Modal title={t("افزودن دارایی ثابت", "Add fixed asset")} onClose={onClose}>
      <div className="inv-editor-head">
        <label>{t("نام", "Name")}<input value={f.name} onChange={set("name")} autoFocus /></label>
        <label>{t("دسته", "Category")}<select value={f.category} onChange={set("category")}>{Object.entries(CAT).map(([k, v]) => <option key={k} value={k}>{t(v[0], v[1])}</option>)}</select></label>
        <label>{t(`بهای خرید (${currency})`, `Cost (${currency})`)}<input type="number" min={0} value={f.cost} onChange={set("cost")} /></label>
        <label>{t("ارزش اسقاط (اختیاری)", "Salvage value (optional)")}<input type="number" min={0} value={f.salvageValue} onChange={set("salvageValue")} /></label>
        <label>{t("عمر مفید (ماه)", "Useful life (months)")}<input type="number" min={1} value={f.usefulLifeMonths} onChange={set("usefulLifeMonths")} /></label>
        <label>{t("تاریخ خرید", "Purchase date")}<input type="date" value={f.purchaseDate} onChange={set("purchaseDate")} /></label>
        <label>{t("پرداخت با", "Paid with")}<select value={f.paidWith} onChange={set("paidWith")}><option value="cash">{t("نقد / بانک", "Cash / bank")}</option><option value="credit">{t("نسیه (بدهی به فروشنده)", "On credit")}</option><option value="opening">{t("از قبل داشتم (افتتاحیه)", "Owned before (opening)")}</option></select></label>
      </div>
      <p className="fine-print">{t("استهلاک خط مستقیم از ماه بعد از خرید؛ ماه‌های گذشته همین حالا ثبت می‌شوند.", "Straight-line depreciation from the month after purchase; past months are posted now.")}</p>
      <div className="flex-wrap"><Button variant="primary" disabled={busy || !valid} onClick={save}><Icon name="Check" size={15} />{t("ذخیره", "Save")}</Button><Button onClick={onClose}>{t("انصراف", "Cancel")}</Button></div>
    </Modal>
  );
}

function DisposeForm({ asset, currency, onClose, onDone }: { asset: Asset; currency: string; onClose: () => void; onDone: () => void }) {
  const { t, fmt, api, act } = useT();
  const [proceeds, setProceeds] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    let gain = 0;
    const ok = await act(async () => { gain = (await api<{ result: { gain: number } }>(`/api/accounting/fixed-assets/${encodeURIComponent(asset.id)}`, { action: "dispose", proceeds: Number(proceeds) || 0, date })).result.gain; });
    setBusy(false);
    if (ok) { toast.success(gain >= 0 ? t(`ثبت شد — سود فروش ${fmt(gain, currency)}`, `Done — gain ${fmt(gain, currency)}`) : t(`ثبت شد — زیان ${fmt(-gain, currency)}`, `Done — loss ${fmt(-gain, currency)}`)); onDone(); }
  }
  return (
    <Modal title={`${t("فروش / کنار گذاشتن", "Sell / dispose")} — ${asset.name}`} onClose={onClose}>
      <p>{t("ارزش دفتری فعلی", "Current book value")}: <b><bdi>{fmt(asset.bookValue, currency)}</bdi></b></p>
      <div className="inv-editor-head">
        <label>{t(`مبلغ فروش (${currency}) — صفر اگر دور ریخته شد`, `Sale amount (${currency}) — 0 if scrapped`)}<input type="number" min={0} value={proceeds} onChange={(e) => setProceeds(e.target.value)} autoFocus /></label>
        <label>{t("تاریخ", "Date")}<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      </div>
      <div className="flex-wrap"><Button variant="primary" disabled={busy || !date} onClick={save}><Icon name="Check" size={15} />{t("ثبت", "Confirm")}</Button><Button onClick={onClose}>{t("انصراف", "Cancel")}</Button></div>
    </Modal>
  );
}

// ───────────────────────────── Branches ─────────────────────────────

type Branch = { id: string; name: string; country: string | null; currency: string; revenue: number; expenses: number; profit: number; margin: number | null; inReport: { revenue: number; expenses: number; profit: number } | null; topCosts: { code: string; name: string; amount: number }[] };
type BranchData = { reportCurrency: string; branches: Branch[]; total: { revenue: number; expenses: number; profit: number }; missingRate: boolean };

export function BranchesView() {
  const { t, fmt } = useT();
  const year = new Date().getFullYear();
  const [from, setFrom] = useState(`${year}-01-01`);
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [currency, setCurrency] = useState("");
  const { data, error } = useLoad<BranchData>(`/api/accounting/branches?from=${from}&to=${to}${currency ? `&currency=${currency}` : ""}`);
  return (
    <section className="panel stock-view">
      <div className="domain-toolbar">
        <label>{t("از", "From")} <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>{t("تا", "To")} <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <label>{t("ارز گزارش", "Report currency")} <select value={currency || data?.reportCurrency || ""} onChange={(e) => setCurrency(e.target.value)}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
      </div>
      {error ? <p role="alert">{error}</p> : !data ? <p aria-busy="true">{t("در حال بارگذاری…", "Loading…")}</p> : data.branches.length === 0 ? (
        <div className="empty-state stock-empty"><Icon name="Building2" size={28} /><p>{t("هنوز شعبه یا کسب‌وکار دومی ندارید. از بخش کسب‌وکارها شعبه بسازید تا سود و زیان هر کدام کنار هم دیده شود.", "No branches yet. Create another business to see each one's profit side by side.")}</p></div>
      ) : (
        <>
          <div className="acc-chips">
            <span className="inv-chip"><span>{t("درآمد کل", "Total revenue")}</span><b><bdi>{fmt(data.total.revenue, data.reportCurrency)}</bdi></b></span>
            <span className="inv-chip"><span>{t("هزینهٔ کل", "Total expenses")}</span><b><bdi>{fmt(data.total.expenses, data.reportCurrency)}</bdi></b></span>
            <span className="inv-chip"><span>{t("سود خالص تجمیعی", "Consolidated profit")}</span><b><bdi>{fmt(data.total.profit, data.reportCurrency)}</bdi></b></span>
          </div>
          {data.missingRate && <p className="fine-print">{t("برای بعضی ارزها نرخ تبدیل نیست؛ آن شعبه‌ها در جمع کل حساب نشده‌اند.", "Some currencies have no exchange rate; those branches are left out of the total.")}</p>}
          <div className="domain-list">
            {data.branches.map((b) => (
              <div key={b.id} className="domain-row">
                <div><b>{b.name}</b><small>{b.country || ""} · {b.currency}{b.topCosts.length ? ` · ${t("بیشترین هزینه", "Top costs")}: ${b.topCosts.map((c) => c.name).join("، ")}` : ""}</small></div>
                <span><small>{t("درآمد", "Revenue")}</small> <bdi>{fmt(b.revenue, b.currency)}</bdi></span>
                <span><small>{t("هزینه", "Expenses")}</small> <bdi>{fmt(b.expenses, b.currency)}</bdi></span>
                <b><bdi>{fmt(b.profit, b.currency)}</bdi>{b.margin !== null && <small> ({b.margin}%)</small>}</b>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

// ───────────────────────────── Tax packs ─────────────────────────────

type Pack = { country: string; fa: string; en: string; currency: string; rates: { name: string; nameEn: string; ratePercent: number }[]; notesFa: string; notesEn: string };

export function TaxPackPicker({ onDone }: { onDone: () => void }) {
  const { fa, t, api, act } = useT();
  const { data } = useLoad<{ packs: Pack[] }>("/api/accounting/tax-rates/pack");
  const [country, setCountry] = useState("");
  const pack = data?.packs.find((p) => p.country === country);
  async function apply() {
    let added = 0;
    const ok = await act(async () => { added = (await api<{ added: number }>("/api/accounting/tax-rates/pack", { country })).added; });
    if (ok) { toast.success(added ? t(`${added} نرخ اضافه شد`, `${added} rates added`) : t("همهٔ نرخ‌ها از قبل بودند", "All rates already exist")); onDone(); }
  }
  if (!data) return null;
  return (
    <section className="panel">
      <h3>{t("بستهٔ مالیاتی کشور", "Country tax pack")}</h3>
      <div className="domain-toolbar">
        <select aria-label={t("کشور", "Country")} value={country} onChange={(e) => setCountry(e.target.value)}>
          <option value="">{t("— انتخاب کشور —", "— Choose a country —")}</option>
          {data.packs.map((p) => <option key={p.country} value={p.country}>{fa ? p.fa : p.en}</option>)}
        </select>
        <Button variant="primary" disabled={!pack} onClick={apply}><Icon name="Download" size={15} />{t("افزودن نرخ‌ها", "Add rates")}</Button>
      </div>
      {pack && <>
        <p>{pack.rates.map((r) => `${fa ? r.name : r.nameEn} ${r.ratePercent}%`).join(" · ")}</p>
        <p className="fine-print">{fa ? pack.notesFa : pack.notesEn}</p>
      </>}
    </section>
  );
}

// ───────────────────────────── Import ─────────────────────────────

type PreviewRow = Record<string, unknown> & { line: number };
type PreviewData = { rows: PreviewRow[]; skipped: { line: number; reason: string }[]; columns: Record<string, string> };
const KINDS: Record<string, [string, string]> = { accounts: ["مانده حساب‌ها (تراز افتتاحیه)", "Account balances (opening trial balance)"], parties: ["اشخاص (مشتری / تأمین‌کننده)", "Customers / suppliers"], items: ["کالاها و موجودی", "Products & stock"] };
const TYPES: Record<string, [string, string]> = { asset: ["دارایی", "Asset"], liability: ["بدهی", "Liability"], equity: ["سرمایه", "Equity"], revenue: ["درآمد", "Revenue"], expense: ["هزینه", "Expense"] };

export function ImportView() {
  const { fa, t, fmt, api, act } = useT();
  const [kind, setKind] = useState<"accounts" | "parties" | "items">("accounts");
  const [partyKind, setPartyKind] = useState("customer");
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [types, setTypes] = useState<Record<string, string>>({});
  const [postValue, setPostValue] = useState(true);
  const [busy, setBusy] = useState(false);

  async function readFile(file: File) {
    const buf = await file.arrayBuffer();
    let s = new TextDecoder("utf-8").decode(buf);
    if (s.includes("�")) s = new TextDecoder("windows-1256").decode(buf); // older Holoo/Sepidar exports
    setText(s); setPreview(null);
  }
  async function run(action: "preview" | "apply") {
    setBusy(true);
    let res: Record<string, unknown> = {};
    const ok = await act(async () => { res = await api<Record<string, unknown>>("/api/accounting/import", { kind, text, action, partyKind, types, postValue }); });
    setBusy(false);
    if (!ok) return;
    if (action === "preview") { setPreview(res as unknown as PreviewData); setTypes({}); return; }
    const msg = kind === "accounts" ? t(`${res.applied} حساب وارد شد (${res.accountsCreated} حساب جدید)`, `${res.applied} balances imported (${res.accountsCreated} new accounts)`)
      : kind === "parties" ? t(`${res.customers} مشتری و ${res.suppliers} تأمین‌کننده اضافه شد؛ ${res.existed} تکراری`, `${res.customers} customers and ${res.suppliers} suppliers added; ${res.existed} already existed`)
      : t(`${res.created} کالای جدید، ${res.updated} به‌روز شد`, `${res.created} new products, ${res.updated} updated`);
    toast.success(msg); warn(res.ledgerWarning ? t("موجودی ثبت شد ولی سند حسابداری آن نه", "Stock saved, but its ledger entry failed") : null);
    if (kind === "accounts" && Number(res.difference)) toast.info(t(`اختلاف تراز (${fmt(Number(res.difference))}) به «سرمایهٔ افتتاحیه» رفت`, `The imbalance (${fmt(Number(res.difference))}) went to Opening Balance Equity`));
    setPreview(null); setText("");
  }

  return (
    <section className="panel stock-view">
      <p>{t("از هلو، سپیدار، محک یا اکسل خروجی بگیرید (Excel → Save as CSV) یا جدول را کپی و این‌جا پیست کنید. سطر اول باید عنوان ستون‌ها باشد.", "Export from Holoo, Sepidar or Excel (Save as CSV), or copy the table and paste it here. The first row must be the column headers.")}</p>
      <div className="domain-toolbar">
        <select aria-label={t("نوع داده", "Data type")} value={kind} onChange={(e) => { setKind(e.target.value as typeof kind); setPreview(null); }}>
          {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{t(v[0], v[1])}</option>)}
        </select>
        {kind === "parties" && <select aria-label={t("پیش‌فرض", "Default")} value={partyKind} onChange={(e) => setPartyKind(e.target.value)}><option value="customer">{t("پیش‌فرض: مشتری", "Default: customer")}</option><option value="supplier">{t("پیش‌فرض: تأمین‌کننده", "Default: supplier")}</option></select>}
        <label className="button"><Icon name="Upload" size={15} />{t("انتخاب فایل CSV", "Choose CSV file")}<input type="file" accept=".csv,.txt,.tsv" hidden onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])} /></label>
      </div>
      <textarea aria-label={t("متن جدول", "Table text")} rows={8} dir="auto" value={text} onChange={(e) => { setText(e.target.value); setPreview(null); }} placeholder={kind === "accounts" ? "کد\tنام حساب\tبدهکار\tبستانکار" : kind === "parties" ? "نام\tتلفن\tنوع" : "کد کالا\tنام کالا\tموجودی\tفی خرید"} />
      <div className="flex-wrap"><Button disabled={busy || !text.trim()} onClick={() => run("preview")}><Icon name="Eye" size={15} />{t("پیش‌نمایش", "Preview")}</Button></div>

      {preview && (
        <>
          <p className="fine-print">{t("ستون‌های شناخته‌شده", "Detected columns")}: {Object.entries(preview.columns).map(([k, v]) => `${k} ← ${v}`).join(" · ") || "—"}</p>
          <div className="domain-list">
            {preview.rows.slice(0, 200).map((r) => (
              <div key={r.line} className="domain-row">
                <div><b>{String(r.name ?? "")}</b><small>{t("سطر", "Row")} {r.line}{r.code ? ` · ${r.code}` : ""}{r.phone ? ` · ${r.phone}` : ""}</small></div>
                {kind === "accounts" && <>
                  <select aria-label={t("نوع حساب", "Account type")} value={types[r.line] ?? String(r.type)} onChange={(e) => setTypes({ ...types, [r.line]: e.target.value })}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{t(v[0], v[1])}</option>)}</select>
                  <span><bdi>{Number(r.debit) ? fmt(Number(r.debit)) : ""}</bdi> {Number(r.credit) ? <bdi>({fmt(Number(r.credit))})</bdi> : ""}</span>
                </>}
                {kind === "parties" && <span className="inv-chip">{r.kind === "supplier" ? t("تأمین‌کننده", "Supplier") : t("مشتری", "Customer")}</span>}
                {kind === "items" && <span>{fa ? "موجودی" : "Qty"} {String(r.qty)} · {fa ? "فی" : "Cost"} <bdi>{fmt(Number(r.cost))}</bdi></span>}
              </div>
            ))}
          </div>
          {preview.rows.length > 200 && <p className="fine-print">{t(`و ${preview.rows.length - 200} سطر دیگر`, `and ${preview.rows.length - 200} more rows`)}</p>}
          {preview.skipped.length > 0 && <details><summary>{t(`${preview.skipped.length} سطر رد شد`, `${preview.skipped.length} rows skipped`)}</summary><ul>{preview.skipped.slice(0, 50).map((s) => <li key={s.line}>{t("سطر", "Row")} {s.line}: {s.reason}</li>)}</ul></details>}
          {kind === "items" && <label><input type="checkbox" checked={postValue} onChange={(e) => setPostValue(e.target.checked)} /> {t("ارزش موجودی را در حساب‌ها هم ثبت کن (اگر تراز افتتاحیه را وارد کرده‌اید، بردارید)", "Also post the stock value to the books (untick if you imported the opening trial balance)")}</label>}
          <div className="flex-wrap"><Button variant="primary" disabled={busy || preview.rows.length === 0} onClick={() => run("apply")}><Icon name="Check" size={15} />{t(`ورود ${preview.rows.length} سطر`, `Import ${preview.rows.length} rows`)}</Button></div>
        </>
      )}
    </section>
  );
}
