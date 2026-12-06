// Accounting modes (backend: src/lib/accounting/workspaceMode.ts). Every mode writes the same
// double-entry books; the mode only decides which sections the menu shows and what the home
// page is, so a holiday-let host is never handed payroll or period-closing screens.
export type AccountingMode = "str_host" | "real_estate" | "service" | "retail" | "freelancer" | "professional";

export const MODE_INFO: { id: AccountingMode; icon: string; fa: string; en: string; faBody: string; enBody: string }[] = [
  { id: "str_host", icon: "House", fa: "میزبان Airbnb / اجاره کوتاه‌مدت", en: "Airbnb / holiday-let host", faBody: "رزروها، هزینهٔ هر واحد، سهم مالک و کارمزد شما. بدون اصطلاحات حسابداری.", enBody: "Bookings, costs per unit, owner share and your fee. No accounting jargon." },
  { id: "real_estate", icon: "Building2", fa: "مشاور املاک", en: "Real-estate agency", faBody: "کمیسیون معاملات، هزینه‌ها، صورت‌حساب مالکان و مالیات.", enBody: "Deal commissions, expenses, owner statements and tax." },
  { id: "freelancer", icon: "User", fa: "فریلنسر / کسب‌وکار یک‌نفره", en: "Freelancer / solo", faBody: "درآمد، هزینه، بانک و مالیات؛ ساده و سریع.", enBody: "Income, expenses, bank and tax; simple and fast." },
  { id: "service", icon: "BriefcaseBusiness", fa: "شرکت خدماتی", en: "Service company", faBody: "فاکتور، هزینه، بانک، حقوق کارکنان، بودجه و مالیات.", enBody: "Invoices, expenses, bank, payroll, budgets and tax." },
  { id: "retail", icon: "Store", fa: "فروشگاه", en: "Shop / retail", faBody: "فروش، هزینه، بانک و صندوق، حقوق، مالیات و بستن دوره.", enBody: "Sales, expenses, bank & cash, payroll, tax and period close." },
  { id: "professional", icon: "BookOpen", fa: "حرفه‌ای (همه بخش‌ها)", en: "Professional (everything)", faBody: "برای حسابدار: کدینگ، اسناد، دفتر کل، تراز و همه گزارش‌ها.", enBody: "For accountants: chart of accounts, journals, ledger and every report." },
];

const ALL = ["overview", "journal", "accounts", "ledger-setup", "expenses", "purchases", "inventory", "cheques", "assets", "bank", "payroll", "owner-statements", "budgets", "tax", "branches", "close-period", "import", "automation", "assistant"];

export const MODE_VIEWS: Record<AccountingMode, string[]> = {
  str_host: ["overview", "expenses", "owner-statements", "bank", "assets", "assistant"],
  real_estate: ["overview", "expenses", "owner-statements", "bank", "cheques", "assets", "tax", "journal", "import", "assistant"],
  freelancer: ["overview", "expenses", "bank", "tax", "assistant"],
  service: ["overview", "expenses", "purchases", "cheques", "assets", "bank", "payroll", "budgets", "tax", "branches", "journal", "accounts", "import", "assistant"],
  retail: ["overview", "expenses", "purchases", "inventory", "cheques", "assets", "bank", "payroll", "budgets", "tax", "branches", "close-period", "journal", "accounts", "import", "assistant"],
  professional: ALL,
};

/** Whether a section shows in the menu; with no mode chosen yet everything shows. */
export const viewInMode = (mode: AccountingMode | null | undefined, view: string) => !mode || MODE_VIEWS[mode].includes(view);
