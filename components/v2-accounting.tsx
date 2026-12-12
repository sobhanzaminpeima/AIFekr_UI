"use client";
// V2 Accounting overview (reference 09-Accounting): the account's real ledger
// figures from /api/accounting/dashboard, invoices from /api/crm/invoices and the
// latest journal entries. Every tile links to the existing working tab.
import { useEffect, useState } from "react";
import Link from "@/components/site-link";
import { ArrowDownRight, ArrowUpRight, BarChart3, Calculator, Clock, FileText, Layers, MinusCircle, PlusCircle, Receipt, Settings, Sparkles, Target, TrendingUp, Users, Wallet, Zap } from "lucide-react";
import { useAcc } from "./live-accounting-context";
import { CurrencySwitch } from "./v2-currency";
import { V2Area, V2Ask, V2Card, V2Empty, V2Hero, V2Kpi, V2Quick, V2Ring } from "./v2-kit";
import type { Dashboard, JournalEntry } from "@/lib/accounting";
import type { CrmInvoice } from "@/lib/crm";

const STATUS: Record<string, [string, string, string]> = {
  paid: ["پرداخت‌شده", "Paid", "good"], partial: ["پرداخت ناقص", "Part paid", "warn"], sent: ["ارسال‌شده", "Sent", "info"],
  draft: ["پیش‌نویس", "Draft", "muted"], overdue: ["معوق", "Overdue", "bad"], cancelled: ["لغوشده", "Cancelled", "muted"],
};

export function AccountingV2Overview({ reports }: { reports: React.ReactNode }) {
  const { lang, fmt, date, get, modeState } = useAcc();
  const fa = lang === "fa";
  const t = (a: string, b: string) => (fa ? a : b);
  const cur = modeState?.baseCurrency ?? "IRT";
  const unit = cur === "IRT" ? t("تومان", "Toman") : cur;
  const [dash, setDash] = useState<Dashboard | null | "error">(null);
  const [invoices, setInvoices] = useState<CrmInvoice[] | null>(null);
  const [entries, setEntries] = useState<JournalEntry[] | null>(null);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    const load = () => {
      get<Dashboard>("/api/accounting/dashboard").then(setDash).catch(() => setDash("error"));
      get<{ invoices: CrmInvoice[] }>("/api/crm/invoices").then((d) => setInvoices(d.invoices ?? [])).catch(() => setInvoices([]));
      get<{ entries: JournalEntry[] }>("/api/accounting/journal-entries").then((d) => setEntries(d.entries ?? [])).catch(() => setEntries([]));
    };
    load();
    addEventListener("aifekr:accounting-updated", load);
    return () => removeEventListener("aifekr:accounting-updated", load);
  }, [get]);

  const d = dash && dash !== "error" ? dash : null;
  const money = (n: number) => fmt(n, cur);
  // Month-on-month change only when the trend really has a previous month.
  const prev = d && d.trend.length >= 2 ? d.trend[d.trend.length - 2] : null;
  const pct = (now: number, before: number | undefined) => (before ? Math.round(((now - before) / Math.abs(before)) * 100) : null);
  const revGrowth = d && prev ? pct(d.monthRevenue, prev.revenue) : null;
  const expGrowth = d && prev ? pct(d.monthExpense, prev.expense) : null;
  const deltaText = (p: number | null) => (p == null ? null : `${p > 0 ? "+" : ""}${fa ? p.toLocaleString("fa-IR") : p}%`);
  const margin = d && d.monthRevenue > 0 ? d.monthNetProfit / d.monthRevenue : null;
  const ratio = d && d.monthExpense > 0 ? d.monthRevenue / d.monthExpense : null;
  const shown = (invoices ?? []).filter((i) => filter === "all" || (filter === "paid" ? i.status === "paid" : filter === "open" ? ["sent", "partial"].includes(i.status) : i.status === "overdue" || (!!i.dueDate && new Date(i.dueDate) < new Date() && i.status !== "paid"))).slice(0, 5);
  const num = (n: number) => (fa ? n.toLocaleString("fa-IR") : n.toLocaleString());

  return (
    <div className="v2-page v2-accounting">
      <V2Hero icon={Calculator} title={t("حسابداری", "Accounting")} subtitle={t("مرکز کنترل مالی هوشمند کسب‌وکار شما در AIFekr؛ دید کامل از درآمد، هزینه، سود و جریان نقدی.", "Your business's smart finance control centre in AIFekr: a full view of revenue, expenses, profit and cash flow.")} ><CurrencySwitch /></V2Hero>

      <div className="v2-split">
        <div className="v2-main">
          <div className="v2-kpis">
            {dash === null ? <div className="skeleton" /> : dash === "error" ? <V2Empty text={t("خواندن خلاصهٔ مالی انجام نشد.", "Could not load the finance summary.")} /> : (
              <>
                <V2Kpi icon={Wallet} tone="orange" label={t("درآمد این ماه", "Revenue this month")} value={money(d!.monthRevenue)} unit={unit} delta={revGrowth == null ? null : { text: deltaText(revGrowth)!, good: revGrowth >= 0 }} />
                <V2Kpi icon={Receipt} tone="red" label={t("هزینه‌ها", "Expenses")} value={money(d!.monthExpense)} unit={unit} delta={expGrowth == null ? null : { text: deltaText(expGrowth)!, good: expGrowth <= 0 }} />
                <V2Kpi icon={Target} tone="green" label={t("سود خالص", "Net profit")} value={money(d!.monthNetProfit)} unit={unit} />
                <V2Kpi icon={TrendingUp} tone="blue" label={t("موجودی نقد", "Cash balance")} value={money(d!.cashBalance)} unit={unit} />
              </>
            )}
          </div>

        {d && (
          <div className="v2-grid v2-acc-mid">
            <V2Card icon={BarChart3} title={t("جریان نقدی (درآمد و هزینه)", "Cash flow (revenue and expenses)")}>
              {d.trend.length ? <V2Area labels={d.trend.map((p) => p.label)} a={d.trend.map((p) => p.revenue)} b={d.trend.map((p) => p.expense)} aLabel={t("درآمد", "Revenue")} bLabel={t("هزینه", "Expenses")} format={money} /> : <V2Empty text={t("هنوز سندی برای نمودار ثبت نشده است.", "No entries yet to chart.")} />}
            </V2Card>
            <V2Card icon={Sparkles} title={t("نمای کلی سود", "Profit overview")} className="v2-profit">
              <V2Ring value={margin} tone="orange" label={money(d.monthNetProfit)} sub={`${t("سود خالص", "Net profit")} · ${unit}`} />
              <dl>
                <div><dt>{t("حاشیهٔ سود", "Profit margin")}</dt><dd className="good">{margin == null ? "—" : `${num(Math.round(margin * 1000) / 10)}%`}</dd></div>
                <div><dt>{t("نسبت درآمد به هزینه", "Revenue / expense")}</dt><dd>{ratio == null ? "—" : `${num(Math.round(ratio * 10) / 10)}×`}</dd></div>
                <div><dt>{t("مطالبات باز", "Receivables")}</dt><dd>{money(d.receivablesOutstanding)}</dd></div>
              </dl>
            </V2Card>
          </div>
        )}

          <div className="v2-grid v2-acc-bottom">
          <V2Card icon={FileText} title={t("فاکتورها", "Invoices")} action={{ href: "/crm?tab=invoices", label: t("مشاهدهٔ همهٔ فاکتورها", "All invoices") }}>
            <div className="v2-seg" role="group" aria-label={t("فیلتر فاکتورها", "Invoice filter")}>
              {[["all", t("همه", "All")], ["open", t("صادرشده", "Issued")], ["paid", t("دریافتی", "Paid")], ["overdue", t("معوق", "Overdue")]].map(([k, l]) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>)}
            </div>
            {invoices === null ? <div className="skeleton" /> : shown.length ? (
              <div className="v2-table-wrap"><table className="v2-table">
                <thead><tr><th>{t("شمارهٔ فاکتور", "Invoice")}</th><th>{t("طرف حساب", "Customer")}</th><th>{t("مبلغ", "Amount")}</th><th>{t("وضعیت", "Status")}</th><th>{t("تاریخ", "Date")}</th></tr></thead>
                <tbody>{shown.map((i) => { const s = STATUS[i.status] ?? [i.status, i.status, "muted"]; return (
                  <tr key={i.id}><td>{i.invoiceNumber}</td><td>{i.contact?.name}</td><td>{fmt(i.total, i.currency)}</td><td><span className={`v2-pill ${s[2]}`}>{fa ? s[0] : s[1]}</span></td><td>{date(i.issueDate)}</td></tr>
                ); })}</tbody>
              </table></div>
            ) : <V2Empty text={t("فاکتوری در این فیلتر نیست.", "No invoices in this filter.")} />}
            <Link href="/crm?tab=invoices" className="v2-btn primary"><PlusCircle size={16} aria-hidden="true" />{t("صدور فاکتور جدید", "New invoice")}</Link>
          </V2Card>

          <V2Card icon={Layers} title={t("پرداخت‌های معوق", "Overdue & payables")}>
            {d ? (
              <ul className="v2-dues">
                <li className="in"><ArrowDownRight size={18} aria-hidden="true" /><span><b>{t("دریافتی از مشتریان", "Due from customers")}</b><small>{t(`${num(d.overdueInvoices.length)} فاکتور معوق`, `${d.overdueInvoices.length} overdue invoices`)}</small></span><strong>{money(d.receivablesOutstanding)}</strong></li>
                <li className="out"><ArrowUpRight size={18} aria-hidden="true" /><span><b>{t("پرداخت به تأمین‌کنندگان", "Owed to suppliers")}</b><small>{t("بدهی‌های باز", "Open payables")}</small></span><strong>{money(d.payablesOutstanding)}</strong></li>
              </ul>
            ) : <div className="skeleton" />}
            <Link href="/accounting?tab=expenses" className="v2-btn">{t("مدیریت مطالبات و بدهی‌ها", "Manage receivables and payables")}</Link>
          </V2Card>

          </div>
          <V2Card icon={Zap} title={t("دسترسی سریع", "Quick access")} className="v2-quick-card">
            <V2Quick items={[
              { href: "/crm?tab=invoices", icon: FileText, title: t("صدور فاکتور", "Issue invoice"), body: t("فاکتور فروش و خرید", "Sales and purchase invoices"), primary: true },
              { href: "/accounting?tab=expenses", icon: MinusCircle, title: t("ثبت هزینه", "Record expense"), body: t("هزینه‌های جاری و عملیاتی", "Running costs"), },
              { href: "/accounting?tab=journal", icon: PlusCircle, title: t("ثبت درآمد", "Record income"), body: t("سند دریافت و فروش", "Receipts and sales") },
              { href: "/crm?tab=contacts", icon: Users, title: t("طرف حساب‌ها", "Customers & suppliers"), body: t("مشتریان و تأمین‌کنندگان", "Contacts") },
              { href: "/accounting?tab=tax", icon: BarChart3, title: t("مالیات", "Tax"), body: t("گزارش و نرخ‌های مالیات", "Tax rates and report") },
              { href: "/accounting?tab=ledger-setup", icon: Settings, title: t("تنظیمات مالی", "Ledger settings"), body: t("سرفصل‌ها و حساب‌ها", "Chart of accounts") },
            ]} />
          </V2Card>

        </div>
        <aside className="v2-side">
          <V2Card icon={Sparkles} title={t("دستیار مالی هوشمند AIFekr", "AIFekr finance assistant")} className="v2-assist">
            <p className="v2-sub">{t("تحلیل، گزارش و پیشنهادهای مالی بر اساس داده‌های واقعی کسب‌وکار شما.", "Analysis, reports and suggestions from your real business data.")}</p>
            <V2Ask to="/accounting?tab=assistant" placeholder={t("سؤال مالی خود را بپرسید…", "Ask a finance question…")} suggestions={[t("وضعیت مالی این ماه چطور است؟", "How are this month's finances?"), t("کدام هزینه‌ها بیشترین رشد را داشته‌اند؟", "Which expenses grew the most?")]} />
            <p className="v2-note">{t("هزینهٔ پاسخ پیش از اجرا در صفحهٔ دستیار نمایش داده می‌شود.", "The answer's cost is shown on the assistant page before it runs.")}</p>
          </V2Card>

          <V2Card icon={Clock} title={t("آخرین تراکنش‌ها", "Latest transactions")} action={{ href: "/accounting?tab=journal", label: t("همهٔ تراکنش‌ها", "All transactions") }}>
            {entries === null ? <div className="skeleton" /> : entries.length ? (
              <ul className="v2-tx">{entries.slice(0, 5).map((e) => { const total = e.lines.reduce((s, l) => s + l.debit, 0); return (
                <li key={e.id}><span><b>{e.memo || e.sourceRef || t("سند حسابداری", "Journal entry")}</b><small>{date(e.entryDate)}</small></span><strong>{money(total)}</strong></li>
              ); })}</ul>
            ) : <V2Empty text={t("هنوز تراکنشی ثبت نشده است.", "No transactions yet.")} action={{ href: "/accounting?tab=journal", label: t("ثبت سند", "Add an entry") }} />}
          </V2Card>

        <V2Card icon={BarChart3} title={t("گزارش‌های مالی", "Finance reports")} action={{ href: "#v2-reports", label: t("مشاهدهٔ گزارش‌ها", "View reports") }}>
          <ul className="v2-tx v2-reports">
            <li><a href="#v2-reports"><span><b>{t("سود و زیان و ترازنامه", "Profit & loss, balance sheet")}</b><small>{t("از اسناد ثبت‌شدهٔ شما", "From your posted entries")}</small></span><BarChart3 size={18} aria-hidden="true" /></a></li>
            <li><Link href="/accounting?tab=tax"><span><b>{t("گزارش مالیات", "Tax report")}</b><small>{t("نرخ‌ها و مبالغ مالیات", "Rates and amounts")}</small></span><FileText size={18} aria-hidden="true" /></Link></li>
            <li><Link href="/accounting?tab=close-period"><span><b>{t("بستن دوره", "Close a period")}</b><small>{t("قفل دوره و گزارش پایانی", "Lock and final report")}</small></span><Clock size={18} aria-hidden="true" /></Link></li>
          </ul>
        </V2Card>
        </aside>
      </div>

      <div className="v2-legacy" id="v2-reports">{reports}</div>
    </div>
  );
}
