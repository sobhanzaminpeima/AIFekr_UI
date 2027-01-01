"use client";
import Link from "@/components/site-link";
import { useEffect, useState } from "react";
import { ModuleSpec, ViewSpec, moduleViewHref } from "@/lib/upstream/registry";
import { useApp } from "./providers";
import { Button, Icon } from "./ui";
import { useLocalState } from "@/lib/use-local-state";
import { FinanceState, initialFinance, journalTotals } from "@/lib/finance";
import { GATED_TABS } from "@/lib/crm";
import { useCrmPulse, useLiveCrm } from "./live-crm-context";
import { useAccountingPulse, useLiveAccounting } from "./live-accounting-context";
import { ScrollBarNav } from "./scroll-bar-nav";
import { MODE_INFO, viewInMode } from "@/lib/accounting-modes";
const crmGroups = [
  [
    "فروش و ارتباطات",
    "Sales & relationships",
    ["board", "contacts", "lead-forms", "calendar", "analytics", "performance"],
  ],
  [
    "عملیات تجاری",
    "Commercial operations",
    ["products", "invoices", "contracts", "projects"],
  ],
  [
    "املاک و دارایی‌ها",
    "Properties & assets",
    ["estate", "inbox", "re-automation", "commission", "lead-import", "smart-import", "catalog", "agent-site", "properties", "owners", "viewings", "matches"],
  ],
  ["هوشمندی و اتوماسیون", "Intelligence & automation", ["agent", "automation"]],
] as const;
const financeGroups = [
  [
    "دفتر و اسناد",
    "Books & journals",
    ["overview", "journal", "accounts", "ledger-setup"],
  ],
  [
    "دریافت و پرداخت",
    "Cash & payments",
    ["expenses", "purchases", "inventory", "cheques", "assets", "bank", "payroll", "owner-statements"],
  ],
  [
    "کنترل و گزارش",
    "Control & reporting",
    ["budgets", "tax", "branches", "close-period", "import", "automation"],
  ],
  ["همکار هوشمند", "Intelligent assistant", ["assistant"]],
] as const;
const icons: Record<string, string> = {
  board: "Layers",
  contacts: "Users",
  "lead-forms": "Magnet",
  calendar: "CalendarDays",
  analytics: "ChartNoAxesCombined",
  performance: "TrendingUp",
  products: "Package",
  invoices: "Receipt",
  contracts: "FileText",
  projects: "FolderOpen",
  estate: "House",
  "lead-import": "Upload",
  "smart-import": "FileText",
  catalog: "Building2",
  "agent-site": "Globe",
  inbox: "MessageSquare",
  "re-automation": "Workflow",
  commission: "Receipt",
  properties: "Building2",
  owners: "UserRound",
  viewings: "CalendarDays",
  matches: "Search",
  agent: "Sparkles",
  automation: "Workflow",
  overview: "LayoutDashboard",
  journal: "BookOpen",
  accounts: "ListChecks",
  "ledger-setup": "SlidersHorizontal",
  expenses: "Wallet",
  inventory: "Package",
  purchases: "ShoppingCart",
  cheques: "FileCheck",
  assets: "Armchair",
  branches: "Building2",
  import: "Upload",
  bank: "Landmark",
  payroll: "Users",
  "owner-statements": "Receipt",
  budgets: "ChartNoAxesCombined",
  tax: "Percent",
  "close-period": "LockKeyhole",
  assistant: "Sparkles",
};
type Deal = {
  id: string;
  title: string;
  value: number;
  probability: number;
  status: string;
  expectedCloseDate: string;
};
type Task = { id: string; title: string; dueDate: string; done: boolean };
export function BusinessShell({
  module,
  view,
  children,
}: {
  module: ModuleSpec;
  view: ViewSpec;
  children: React.ReactNode;
}) {
  const { fa, n, price } = useApp();
  const crm = module.id === "crm";
  const [copilot, setCopilot] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => { setMenu(false); }, [view.id, module.id]);
  useEffect(() => {
    if (!menu) return;
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setMenu(false); };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [menu]);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  // On aifekr.com the CRM reads the account's real deals and follow-ups.
  const live = useLiveCrm();
  const accounting = useLiveAccounting();
  const accountingPulse = useAccountingPulse(!!accounting && !crm);
  const pulse = useCrmPulse(!!live && crm);
  const [localDeals] = useLocalState<Deal[]>("aifekr-domain:CrmDeal", []);
  const [tasks] = useLocalState<Task[]>("aifekr-crm-tasks", []);
  const [finance] = useLocalState<FinanceState>(
    "aifekr-finance-v2",
    initialFinance,
  );
  const openDeals = live
    ? (pulse?.open ?? []).map((d) => ({ value: d.value, probability: 0 }))
    : localDeals.filter((d) => !["completed", "lost"].includes(d.status));
  const won = live
    ? pulse?.wonValue ?? 0
    : localDeals
        .filter((d) => d.status === "completed")
        .reduce((s, d) => s + Number(d.value), 0);
  const overdue = live
    ? pulse?.overdue ?? []
    : tasks.filter((t) => !t.done && new Date(t.dueDate) < new Date());
  const unmatched = accounting ? Array.from({ length: accountingPulse?.unmatched ?? 0 }) : finance.bank.filter((b) => !b.match);
  const pending = accounting ? accountingPulse?.pending ?? [] : finance.expenses.filter((e) => e.status === "pending");
  const groups = crm ? crmGroups : financeGroups;
  useEffect(() => {
    setMenu(false);
    setAnswer("");
  }, [view.id]);
  const insights = crm
    ? [
        {
          title: fa ? "فرصت‌های باز" : "Open opportunities",
          value: n(openDeals.length),
          body: fa
            ? `${price(openDeals.reduce((s, d) => s + Number(d.value), 0))} در قیف فروش قرار دارد.`
            : `${price(openDeals.reduce((s, d) => s + Number(d.value), 0))} remains in your pipeline.`,
          tab: "board",
          icon: "TrendingUp",
        },
        {
          title: fa ? "پیگیری‌های عقب‌افتاده" : "Overdue follow-ups",
          value: n(overdue.length),
          body: overdue.length
            ? fa
              ? "برای حفظ ارتباط، پیگیری‌های امروز را اولویت‌بندی کن."
              : "Prioritize outstanding follow-ups to keep relationships moving."
            : fa
              ? "پیگیری عقب‌افتاده‌ای در داده‌های ثبت‌شده نیست."
              : "No overdue follow-ups in your recorded data.",
          tab: "calendar",
          icon: "CalendarDays",
        },
        live ? {
          title: fa ? "فروش قطعی" : "Won revenue",
          value: price(won),
          body: fa
            ? "مجموع ارزش فرصت‌های برنده‌شده در قیف‌های فروش."
            : "The total value of won opportunities across your pipelines.",
          tab: "analytics",
          icon: "ChartNoAxesCombined",
        } : {
          title: fa ? "پیش‌بینی وزنی فروش" : "Weighted sales forecast",
          value: price(
            openDeals.reduce(
              (s, d) => s + (d.value * (d.probability || 0)) / 100,
              0,
            ),
          ),
          body: fa
            ? "بر اساس ارزش و احتمال ثبت‌شدهٔ هر فرصت؛ نه پیش‌بینی مدل."
            : "Calculated from recorded opportunity values and probabilities.",
          tab: "analytics",
          icon: "ChartNoAxesCombined",
        },
      ]
    : [
        {
          title: fa ? "تراکنش‌های تطبیق‌نشده" : "Unmatched bank entries",
          value: accounting && !accountingPulse ? "—" : n(unmatched.length),
          body: fa
            ? "پیش از بستن دوره، ارتباط تراکنش‌های بانکی و اسناد دفتر را بررسی کن."
            : "Review bank-to-journal matches before closing the period.",
          tab: "bank",
          icon: "Landmark",
        },
        {
          title: fa ? "هزینه‌های منتظر تأیید" : "Expenses awaiting approval",
          value: accounting && !accountingPulse ? "—" : n(pending.length),
          body: accounting ? (fa ? "تعداد هزینه‌های ثبت‌شده در انتظار تأیید" : "Recorded expenses awaiting approval") : price(pending.reduce((s, e) => s + e.amount, 0)),
          tab: "expenses",
          icon: "Receipt",
        },
        {
          title: fa ? "دوره‌های قفل‌شده" : "Locked fiscal periods",
          value: accounting ? accountingPulse ? n(accountingPulse.locked) : "—" : n(finance.closedPeriods.length),
          body: fa
            ? "ثبت سند در دوره‌های بسته محدود شده است."
            : "Posting is restricted in closed periods.",
          tab: "close-period",
          icon: "LockKeyhole",
        },
      ];
  function analyze() {
    // The live ledger is analyzed by the finance assistant: carry the question there, where the
    // cost is shown and nothing runs until the user submits.
    if (accounting) { const q = question.trim() || (fa ? "وضعیت مالی من را خلاصه کن و بگو اول چه کاری انجام بدهم." : "Summarize my finances and tell me what to do first."); window.location.assign(`/accounting?tab=assistant&q=${encodeURIComponent(q)}`); return; }
    setAnswer(
      crm
        ? fa
          ? `از داده‌های ثبت‌شده: ${n(openDeals.length)} فرصت باز، ${price(won)} فروش قطعی و ${n(overdue.length)} پیگیری عقب‌افتاده داری. ${overdue.length ? "ابتدا پیگیری‌های عقب‌افتاده را مرور کن." : live ? "قدم بعدی، بازبینی تاریخ بستن فرصت‌های باز است." : "قدم بعدی، بازبینی تاریخ و احتمال فرصت‌های باز است."}`
          : `Your recorded data contains ${openDeals.length} open opportunities, ${price(won)} won revenue and ${overdue.length} overdue follow-ups. Review follow-ups and expected close dates next.`
        : fa
          ? `در دفتر محلی ${n(finance.journals.length)} سند ثبت شده، ${n(unmatched.length)} تراکنش بانکی تطبیق نشده و ${n(pending.length)} هزینه در انتظار تأیید است. پیش از بستن دوره، موارد باز را بررسی کن.`
          : `Your local books contain ${finance.journals.length} journals, ${unmatched.length} unmatched bank entries and ${pending.length} expenses awaiting approval. Review these before closing a period.`,
    );
  }
  return (
    <div className={`business-suite ${crm ? "crm-suite" : "accounting-suite"}`}>
      {menu && <button type="button" className="suite-menu-overlay" aria-label={fa ? "بستن منوی ماژول" : "Close module menu"} onClick={() => setMenu(false)} />}
      <ScrollBarNav>
      <aside id="suite-navigation" className={`suite-sidebar ${menu ? "is-open" : ""}`}>
        <div className="suite-identity">
          <span className="suite-mark">
            <Icon name={crm ? "Users" : "BookOpen"} size={24} />
          </span>
          <div>
            <strong>
              {crm ? "AIFekr CRM" : fa ? "دفتر مالی ای آی فکر" : "AIFekr BOOKS"}
            </strong>
            <small>{fa ? "فضای کسب‌وکار من" : "My business workspace"}</small>
          </div>
          <Button
            label={fa ? "بستن منوی ماژول" : "Close module menu"}
            className="suite-close"
            onClick={() => setMenu(false)}
          >
            ×
          </Button>
        </div>
        <div className="suite-workspace">
          <span className="suite-workspace-avatar">{live || accounting ? ((live ?? accounting)?.shell?.user.name || "·").trim().slice(0, 1).toUpperCase() : "N"}</span>
          <div>
            <strong>{fa ? "فضای کاری من" : "My workspace"}</strong>
            <small>{live || accounting ? (live ?? accounting)?.shell?.user.planName : fa ? "نسخه نمایشی محلی" : "Local preview"}</small>
          </div>
          <Icon name="ChevronDown" size={15} />
        </div>
        <nav
          aria-label={
            fa ? "ناوبری تخصصی ماژول" : "Specialist module navigation"
          }
        >
          {groups.map(([a, b, all]) => {
            // Accounting shows only the sections of the workspace's chosen mode (Airbnb host, agency…).
            const ids = !crm && accounting ? all.filter((id) => viewInMode(accounting.modeState?.mode, id)) : all;
            return !ids.length || ids.every((id) => live && GATED_TABS[id] && !live.access[GATED_TABS[id]]) ? null : (
            <section key={b}>
              <span className="suite-nav-label">{fa ? a : b}</span>
              {ids.map((id) => {
                const v = module.views.find((v) => v.id === id);
                if (!v) return null;
                // Real-estate tabs exist only where that module is enabled, as in the classic CRM.
                if (live && GATED_TABS[id] && !live.access[GATED_TABS[id]]) return null;
                return (
                  <Link
                    key={id}
                    href={moduleViewHref(module, v)}
                    className={view.id === id ? "selected" : ""}
                    aria-current={view.id === id ? "page" : undefined}
                    onClick={() => setMenu(false)}
                  >
                    <Icon name={icons[id] || module.icon} size={17} />
                    <span>{v.title[fa ? 0 : 1]}</span>
                    {id === (crm ? "calendar" : "bank") && (
                      <small>
                        {n(crm ? overdue.length : unmatched.length)}
                      </small>
                    )}
                    {["agent", "assistant"].includes(id) && (
                      <small className="suite-ai-label">AI</small>
                    )}
                  </Link>
                );
              })}
            </section>
          );})}
          {!crm && accounting?.modeState?.mode && (
            <section>
              <Link href="/accounting?mode=choose" className="suite-mode-link" onClick={() => setMenu(false)}>
                <Icon name="SlidersHorizontal" size={17} />
                <span>{fa ? "حالت: " : "Mode: "}{(() => { const m = MODE_INFO.find((x) => x.id === accounting.modeState?.mode); return m ? (fa ? m.fa : m.en) : ""; })()}</span>
              </Link>
            </section>
          )}
        </nav>
        <button
          className="suite-copilot-launch"
          onClick={() => setCopilot(true)}
        >
          <Icon name="Sparkles" size={22} />
          <div>
            <strong>
              {fa ? "همکار هوشمند تو" : "Your intelligent copilot"}
            </strong>
            <small>
              {fa ? "بینش از اطلاعات همین فضا" : "Insights from this workspace"}
            </small>
          </div>
          <Icon name="ArrowUpLeft" size={16} />
        </button>
      </aside>
      </ScrollBarNav>
      <div className="suite-main">
        <header className="suite-topbar">
          <div>
            <button
              className="suite-menu-button icon-btn"
              aria-label={fa ? "منوی ماژول" : "Module menu"}
              aria-expanded={menu}
              aria-controls="suite-navigation"
              onClick={() => setMenu(!menu)}
            >
              <Icon name="Menu" size={20} />
            </button>
            <span className="suite-breadcrumb">
              {crm ? "CRM" : fa ? "حسابداری" : "Accounting"} <span>/</span>{" "}
              {view.title[fa ? 0 : 1]}
            </span>
          </div>
          <div>
            <span className="suite-live">
              <i />
              {live || accounting ? (fa ? "اطلاعات زنده" : "Live data") : fa ? "اطلاعات محلی" : "Local data"}
            </span>
            <button
              className={"suite-ai-button " + (copilot ? "selected" : "")}
              onClick={() => setCopilot(!copilot)}
            >
              <Icon name="Sparkles" size={16} />
              {fa ? "همکار هوشمند" : "AI copilot"}
            </button>
          </div>
        </header>
        <div className="suite-page-heading">
          <div>
            <span className="eyebrow">
              {crm ? "RELATIONSHIP INTELLIGENCE" : "FINANCIAL INTELLIGENCE"}
            </span>
            <h1>{view.title[fa ? 0 : 1]}</h1>
            <p>
              {crm
                ? fa
                  ? "هر ارتباط، یک قدم نزدیک‌تر به رشد."
                  : "Every relationship, a step toward growth."
                : fa
                  ? "تصویر روشن کسب‌وکار، از دل هر ثبت مالی."
                  : "A clear business picture, built from every entry."}
            </p>
          </div>
          <span className="suite-heading-symbol" aria-hidden="true">
            <Icon name={icons[view.id] || module.icon} size={35} />
          </span>
        </div>
        <div className="suite-intelligence-strip">
          <span>
            <Icon name="Sparkles" size={17} />
            <strong>{fa ? "نبض فضای کاری" : "Workspace pulse"}</strong>
          </span>
          <p>
            {crm && live && !pulse
              ? fa
                ? "در حال خواندن فرصت‌ها و پیگیری‌ها…"
                : "Reading opportunities and follow-ups…"
              : crm
              ? fa
                ? `${n(openDeals.length)} فرصت باز · ${n(overdue.length)} پیگیری نیازمند توجه`
                : `${openDeals.length} open opportunities · ${overdue.length} follow-ups need attention`
              : fa
                ? `${n(unmatched.length)} تطبیق بانکی باز · ${n(pending.length)} هزینه منتظر تأیید`
                : `${unmatched.length} unmatched bank entries · ${pending.length} expenses awaiting approval`}
          </p>
          <button
            onClick={() => {
              setCopilot(true);
              analyze();
            }}
          >
            {fa ? "بررسی وضعیت" : "Review status"}{" "}
            <Icon name="ArrowLeft" size={15} />
          </button>
        </div>
        <div className="suite-work-area">
          <div className="suite-content" key={view.id}>
            {children}
          </div>
          {copilot && (
            <aside className="suite-copilot">
              <header>
                <span className="suite-ai-orb">
                  <Icon name="Sparkles" size={24} />
                </span>
                <div>
                  <strong>{crm ? "CRM COPILOT" : "FINANCE COPILOT"}</strong>
                  <small>
                    {fa
                      ? "همراه تصمیم‌های روزانه"
                      : "Your daily decision companion"}
                  </small>
                </div>
                <button
                  className="icon-btn"
                  aria-label={fa ? "بستن همکار" : "Close copilot"}
                  onClick={() => setCopilot(false)}
                >
                  ×
                </button>
              </header>
              <p className="suite-copilot-intro">
                {fa
                  ? "چه چیزی در فضای کاری تو نیاز به توجه دارد؟"
                  : "What needs your attention in this workspace?"}
              </p>
              {insights.map((insight) => (
                <Link
                  className="suite-insight"
                  href={module.base + "?tab=" + insight.tab}
                  key={insight.tab}
                >
                  <div>
                    <Icon name={insight.icon} size={16} />
                    <span>{insight.title}</span>
                  </div>
                  <strong>{insight.value}</strong>
                  <p>{insight.body}</p>
                  <small>{fa ? "بررسی جزئیات" : "Review details"} ↗</small>
                </Link>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  analyze();
                }}
              >
                <label>
                  {fa
                    ? "خلاصه وضعیت و قدم بعدی"
                    : "Status summary and next step"}
                  <textarea
                    rows={3}
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder={
                      fa
                        ? "چه مواردی را اول بررسی کنم؟"
                        : "What should I review first?"
                    }
                  />
                </label>
                <Button type="submit" variant="primary">
                  <Icon name="Sparkles" size={15} />
                  {fa ? "خلاصه داده‌های من" : "Summarize my data"}
                </Button>
              </form>
              {answer && (
                <div className="suite-answer" role="status">
                  {answer}
                </div>
              )}
              <p className="suite-ai-disclosure">
                {accounting
                  ? fa
                    ? "این کارت‌ها با قواعد ثابت از دفتر واقعی تو محاسبه می‌شوند و رایگان‌اند. «خلاصه داده‌های من» سؤال را به دستیار مالی می‌برد؛ آنجا هزینه را می‌بینی و فقط با تأیید تو اجرا می‌شود."
                    : "These cards are calculated from your real ledger with fixed rules, free of charge. \"Summarize my data\" takes your question to the finance assistant, where you see the cost and it runs only when you confirm."
                  : live
                  ? fa
                    ? "این بینش‌ها با قواعد ثابت از داده‌های ثبت‌شدهٔ تو محاسبه می‌شوند. برای تحلیل هوش مصنوعی، بخش ایجنت CRM را باز کن."
                    : "These insights are calculated from your recorded data with fixed rules. For an AI analysis, open the CRM Agent tab."
                  : fa
                    ? "بینش‌ها از داده‌های ثبت‌شده و قواعد محلی محاسبه می‌شوند. مدل هوش مصنوعی زنده متصل نیست."
                    : "Insights are calculated from recorded data using local rules. A live AI model is not connected."}
              </p>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
