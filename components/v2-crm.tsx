"use client";
// V2 Business & CRM overview (reference 07-CRM): every figure is computed from
// the workspace's own deals, contacts, tasks and pipeline stages
// (/api/crm/deals, /contacts, /tasks, /pipelines). Suggestions are rules over
// those records (overdue tasks, stale open deals, leads without a deal).
import { useEffect, useMemo, useState } from "react";
import { useCrm } from "./live-crm-context";
import Link from "@/components/site-link";
import { AlertTriangle, BarChart3, Bell, CalendarClock, CheckSquare, Filter, Lightbulb, MessageSquare, PieChart, PlusCircle, Sparkles, Target, TrendingUp, UserPlus, Users, Zap, Briefcase, Megaphone } from "lucide-react";
import { useShell } from "./live-shell-context";
import { V2Area, V2Ask, V2Card, V2Empty, V2Hero, V2Kpi, V2Quick } from "./v2-kit";

type Deal = { id: string; title: string; value: number; currency: string; stageId: string; status: string; wonAt?: string | null; createdAt: string; updatedAt: string; contactId: string; contact?: { name: string } | null };
type Contact = { id: string; name: string; status: string; source?: string | null; createdAt?: string };
type Task = { id: string; title: string; dueDate: string | null; status: string; contact?: { id: string; name: string } | null; contactId?: string | null };
type Pipeline = { id: string; name: string; stages: { id: string; name: string; nameEn?: string | null; order: number; isWon?: boolean; isLost?: boolean }[] };

const json = (url: string) => fetch(url, { credentials: "include", cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
const DAY = 86400000;
const SOURCE: Record<string, [string, string]> = {
  organic: ["ارگانیک", "Organic"], instagram: ["اینستاگرام", "Instagram"], website: ["وب‌سایت", "Website"], referral: ["معرفی", "Referral"],
  ads: ["تبلیغات", "Ads"], import: ["ورود فایل", "Import"], form: ["فرم", "Form"], whatsapp: ["واتس‌اپ", "WhatsApp"], telegram: ["تلگرام", "Telegram"], manual: ["دستی", "Manual"], sample: ["نمونه", "Sample"],
};
const DONUT = ["#ff8a32", "#8b5cf6", "#3b82f6", "#22c55e", "#94a3b8"];

export function CrmV2Overview() {
  const shell = useShell()!;
  const fa = shell.lang === "fa";
  const t = (a: string, b: string) => (fa ? a : b);
  const loc = fa ? "fa-IR" : "en-US";
  const num = (n: number, d = 0) => n.toLocaleString(loc, { maximumFractionDigits: d });
  const { revision } = useCrm();
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [pipes, setPipes] = useState<Pipeline[] | null>(null);
  const [failed, setFailed] = useState(false);
  // The account currency chosen in Accounting; deals in other currencies are not converted.
  const [base, setBase] = useState<string | null>(null);

  useEffect(() => {
    json("/api/crm/deals").then((d) => setDeals(d.deals ?? [])).catch(() => { setDeals([]); setFailed(true); });
    json("/api/crm/contacts").then((d) => setContacts(d.contacts ?? [])).catch(() => setContacts([]));
    json("/api/crm/tasks").then((d) => setTasks(d.tasks ?? [])).catch(() => setTasks([]));
    json("/api/accounting/workspace-mode").then((d) => setBase(d?.baseCurrency ?? null)).catch(() => {});
    json("/api/crm/pipelines").then((d) => setPipes(d.pipelines ?? [])).catch(() => setPipes([]));
  }, [revision]);

  const s = useMemo(() => {
    if (!deals || !contacts) return null;
    const now = Date.now();
    // Money is summed in the currency most deals use; other currencies are not converted.
    const counts: Record<string, number> = {};
    deals.forEach((d) => (counts[d.currency] = (counts[d.currency] ?? 0) + 1));
    const cur = base ?? Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "IRT";
    const inCur = deals.filter((d) => d.currency === cur);
    const won = inCur.filter((d) => d.status === "won");
    const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
    const prevMonth = new Date(month); prevMonth.setMonth(prevMonth.getMonth() - 1);
    const wonAt = (d: Deal) => +new Date(d.wonAt ?? d.updatedAt);
    const revenue = won.filter((d) => wonAt(d) >= +month).reduce((a, d) => a + d.value, 0);
    const revenuePrev = won.filter((d) => wonAt(d) >= +prevMonth && wonAt(d) < +month).reduce((a, d) => a + d.value, 0);
    const closed = deals.filter((d) => d.status === "won" || d.status === "lost");
    const conv = closed.length ? (deals.filter((d) => d.status === "won").length / closed.length) * 100 : null;
    const created = (c: Contact) => (c.createdAt ? +new Date(c.createdAt) : 0);
    const leads30 = contacts.filter((c) => created(c) >= now - 30 * DAY).length;
    const leadsPrev = contacts.filter((c) => created(c) >= now - 60 * DAY && created(c) < now - 30 * DAY).length;
    const customers = contacts.filter((c) => c.status === "customer").length;
    // Won value per month, last 6 months.
    const months = Array.from({ length: 6 }, (_, i) => { const m = new Date(month); m.setMonth(m.getMonth() - 5 + i); return m; });
    const series = months.map((m, i) => { const end = i < 5 ? +months[i + 1] : Infinity; return won.filter((d) => wonAt(d) >= +m && wonAt(d) < end).reduce((a, d) => a + d.value, 0); });
    const dealsPerMonth = months.map((m, i) => { const end = i < 5 ? +months[i + 1] : Infinity; return deals.filter((d) => +new Date(d.createdAt) >= +m && +new Date(d.createdAt) < end).length; });
    const sources: Record<string, number> = {};
    contacts.forEach((c) => (sources[c.source || "organic"] = (sources[c.source || "organic"] ?? 0) + 1));
    const open = deals.filter((d) => d.status === "open");
    const stale = open.filter((d) => now - +new Date(d.updatedAt) > 14 * DAY);
    const withDeal = new Set(deals.map((d) => d.contactId));
    const idleLeads = contacts.filter((c) => c.status === "lead" && !withDeal.has(c.id));
    const pipeline = inCur.filter((d) => d.status === "open").reduce((a, d) => a + d.value, 0);
    return { cur, revenue, revenuePrev, conv, leads30, leadsPrev, customers, months, series, dealsPerMonth, sources, open, stale, idleLeads, pipeline };
  }, [deals, contacts, base]);

  const unit = (c: string) => (c === "IRT" ? t("تومان", "Toman") : c);
  const pct = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : null);
  const delta = (p: number | null) => (p == null ? null : { text: `${p > 0 ? "+" : ""}${num(p)}%`, good: p >= 0 });
  const pipe = pipes?.[0];
  const funnel = pipe && deals ? pipe.stages.filter((st) => !st.isLost).map((st) => ({ name: fa ? st.name : st.nameEn || st.name, n: deals.filter((d) => d.stageId === st.id && (d.status === "open" || (st.isWon && d.status === "won"))).length })) : [];
  const due = (tasks ?? []).filter((x) => x.status !== "done").sort((a, b) => (a.dueDate ? +new Date(a.dueDate) : Infinity) - (b.dueDate ? +new Date(b.dueDate) : Infinity));
  const late = due.filter((x) => x.dueDate && +new Date(x.dueDate) < Date.now());
  const when = (iso: string | null) => {
    if (!iso) return t("بدون مهلت", "No due date");
    const d = new Date(iso), today = new Date(); today.setHours(0, 0, 0, 0);
    const diff = Math.round((+new Date(d.getFullYear(), d.getMonth(), d.getDate()) - +today) / DAY);
    return diff < 0 ? t("گذشته", "Overdue") : diff === 0 ? t("امروز", "Today") : diff === 1 ? t("فردا", "Tomorrow") : t(`${num(diff)} روز دیگر`, `In ${diff} days`);
  };
  const srcRows = s ? Object.entries(s.sources).sort((a, b) => b[1] - a[1]) : [];
  const srcTop = [...srcRows.slice(0, 4), ...(srcRows.length > 4 ? [["other", srcRows.slice(4).reduce((a, r) => a + r[1], 0)] as [string, number]] : [])];
  const total = contacts?.length ?? 0;
  let acc = 0;
  const donut = srcTop.map(([k, n], i) => { const start = acc; acc += total ? (n / total) * 100 : 0; return `${DONUT[i]} ${start}% ${acc}%`; }).join(",");
  const recent = shell.conversations.filter((c) => !c.projectId).slice(0, 4);
  const tips = s ? [
    late.length ? { icon: AlertTriangle, text: t(`${num(late.length)} پیگیری از موعدش گذشته است.`, `${late.length} follow-ups are overdue.`), href: "/crm?tab=calendar" } : null,
    s.stale.length ? { icon: CalendarClock, text: t(`${num(s.stale.length)} معامله باز بیش از ۱۴ روز به‌روز نشده است.`, `${s.stale.length} open deals have had no update for 14+ days.`), href: "/crm" } : null,
    s.idleLeads.length ? { icon: UserPlus, text: t(`${num(s.idleLeads.length)} سرنخ هنوز معامله‌ای ندارند؛ برایشان فرصت فروش بسازید.`, `${s.idleLeads.length} leads have no deal yet — open an opportunity.`), href: "/crm?tab=contacts" } : null,
    s.conv != null && s.conv < 20 ? { icon: Filter, text: t("نرخ تبدیل زیر ۲۰٪ است؛ مرحلهٔ ریزش قیف را بررسی کنید.", "Conversion is under 20% — check where the funnel drops."), href: "/crm?tab=analytics" } : null,
  ].filter(Boolean) as { icon: typeof Lightbulb; text: string; href: string }[] : [];

  return (
    <div className="v2-page v2-crm">
      <V2Hero icon={Briefcase} title={t("کسب‌وکار و CRM", "Business & CRM")} subtitle={t("مدیریت مشتریان، فروش و رشد کسب‌وکار با هوش مصنوعی AIFekr.", "Customers, sales and growth, managed with AIFekr.")} />
      {failed && <V2Empty text={t("خواندن داده‌های CRM انجام نشد.", "Could not load CRM data.")} />}
      <div className="v2-split">
        <div className="v2-main">
          <div className="v2-kpis">
            {!s ? <div className="skeleton" /> : (
              <>
                <V2Kpi icon={TrendingUp} tone="orange" label={t("سرنخ جدید (۳۰ روز)", "New leads (30 days)")} value={num(s.leads30)} delta={delta(pct(s.leads30, s.leadsPrev))} />
                <V2Kpi icon={Target} tone="green" label={t("درآمد ماه جاری", "Revenue this month")} value={num(s.revenue)} unit={unit(s.cur)} delta={delta(pct(s.revenue, s.revenuePrev))} />
                <V2Kpi icon={Filter} tone="blue" label={t("نرخ تبدیل", "Win rate")} value={s.conv == null ? "—" : `${num(s.conv, 1)}%`} />
                <V2Kpi icon={Users} tone="violet" label={t("مشتری فعال", "Active customers")} value={num(s.customers)} />
              </>
            )}
          </div>

          <div className="v2-grid v2-acc-mid">
            <V2Card icon={BarChart3} title={t("روند فروش و معاملات", "Sales and deals")} action={{ href: "/crm?tab=analytics", label: t("تحلیل کامل", "Full analytics") }}>
              {s && s.series.some(Boolean) ? (
                <V2Area labels={s.months.map((m) => m.toLocaleDateString(loc, { month: "short" }))} a={s.series} aLabel={t(`فروش برنده (${unit(s.cur)})`, `Won (${unit(s.cur)})`)} format={(n) => num(n)} />
              ) : <V2Empty text={t("هنوز معامله‌ای ثبت نشده است.", "No deals yet.")} action={{ href: "/crm", label: t("ثبت فرصت فروش", "Add an opportunity") }} />}
            </V2Card>
            <V2Card icon={Filter} title={t("قیف فروش", "Sales funnel")} className="v2-funnel-card">
              {!pipe ? <div className="skeleton" /> : funnel.length ? (
                <ol className="v2-funnel">{funnel.map((f, i) => (
                  <li key={i} style={{ "--w": `${100 - (i * 40) / Math.max(1, funnel.length - 1)}%`, "--h": `${265 - i * 38}` } as React.CSSProperties}><span>{f.name}</span><b>{num(f.n)}</b></li>
                ))}</ol>
              ) : <V2Empty text={t("مرحله‌ای تعریف نشده است.", "No stages yet.")} />}
              {s && <p className="v2-funnel-total"><span>{t("ارزش معاملات باز", "Open pipeline value")}</span><b>{num(s.pipeline)} <small>{unit(s.cur)}</small></b></p>}
            </V2Card>
          </div>

          <div className="v2-grid v2-acc-bottom">
            <V2Card icon={Bell} title={t("پیگیری‌های در انتظار", "Pending follow-ups")} action={{ href: "/crm?tab=calendar", label: t("تقویم تیم", "Team calendar") }}>
              {tasks === null ? <div className="skeleton" /> : due.length ? (
                <div className="v2-table-wrap"><table className="v2-table">
                  <thead><tr><th>{t("موضوع", "Task")}</th><th>{t("مشتری", "Customer")}</th><th>{t("مهلت", "Due")}</th></tr></thead>
                  <tbody>{due.slice(0, 5).map((x) => { const l = !!x.dueDate && +new Date(x.dueDate) < Date.now(); return (
                    <tr key={x.id}><td>{x.title}</td><td>{x.contact?.name ?? "—"}</td><td><span className={`v2-pill ${l ? "bad" : when(x.dueDate) === t("امروز", "Today") ? "warn" : "info"}`}>{when(x.dueDate)}</span></td></tr>
                  ); })}</tbody>
                </table></div>
              ) : <V2Empty text={t("پیگیری بازی ندارید.", "No open follow-ups.")} action={{ href: "/crm?tab=calendar", label: t("افزودن پیگیری", "Add a follow-up") }} />}
            </V2Card>
            <V2Card icon={CheckSquare} title={t("خلاصهٔ معاملات", "Deals summary")}>
              {s ? (
                <dl className="v2-dl">
                  <div><dt>{t("معاملات باز", "Open deals")}</dt><dd>{num(s.open.length)}</dd></div>
                  <div><dt>{t("برنده (کل)", "Won (all time)")}</dt><dd className="good">{num(deals!.filter((d) => d.status === "won").length)}</dd></div>
                  <div><dt>{t("ازدست‌رفته", "Lost")}</dt><dd className="bad">{num(deals!.filter((d) => d.status === "lost").length)}</dd></div>
                  <div><dt>{t("کل مخاطبان", "All contacts")}</dt><dd>{num(total)}</dd></div>
                </dl>
              ) : <div className="skeleton" />}
            </V2Card>
          </div>

          <V2Card icon={Zap} title={t("دسترسی سریع", "Quick access")} className="v2-quick-card">
            <V2Quick items={[
              { href: "/crm", icon: PlusCircle, title: t("فرصت فروش جدید", "New opportunity"), body: t("مسیر فروش", "Sales pipeline"), primary: true },
              { href: "/crm?tab=contacts", icon: Users, title: t("مخاطبان", "Contacts"), body: t("مشتریان و سرنخ‌ها", "Customers and leads") },
              { href: "/crm?tab=calendar", icon: CalendarClock, title: t("تقویم تیم", "Team calendar"), body: t("پیگیری و جلسه", "Follow-ups and meetings") },
              { href: "/crm?tab=analytics", icon: BarChart3, title: t("تحلیل فروش", "Sales analytics"), body: t("گزارش عملکرد", "Performance") },
              { href: "/crm?tab=automation", icon: Zap, title: t("اتوماسیون", "Automation"), body: t("قانون‌های خودکار", "Automatic rules") },
              { href: "/social", icon: Megaphone, title: t("کمپین بازاریابی", "Marketing"), body: t("شبکه‌های اجتماعی", "Social media") },
            ]} />
          </V2Card>
        </div>

        <aside className="v2-side">
          <V2Card icon={Sparkles} title={t("دستیار هوشمند کسب‌وکار", "Business assistant")} className="v2-assist">
            <p className="v2-sub">{t("دستیار AI برای فروش، مشتریان و رشد.", "AI help for sales, customers and growth.")}</p>
            <V2Ask to="/chat" param="prompt" placeholder={t("سؤال یا درخواست خود را بنویسید…", "Ask about your sales or customers…")} suggestions={[t("عملکرد فروش این ماه را تحلیل کن", "Analyse this month's sales"), t("کدام مشتری‌ها را امروز پیگیری کنم؟", "Who should I follow up today?")]} />
            <p className="v2-note">{t("هزینهٔ پاسخ پیش از ارسال در صفحهٔ گفتگو نمایش داده می‌شود.", "The cost is shown in the chat before sending.")}</p>
          </V2Card>
          <V2Card icon={MessageSquare} title={t("گفتگوهای اخیر", "Recent conversations")} action={{ href: "/chat", label: t("همهٔ گفتگوها", "All chats") }}>
            {recent.length ? <ul className="v2-tx">{recent.map((c) => (
              <li key={c.id}><Link href={`/chat/${c.id}`}><span><b>{c.title || shell.copy.untitledChat}</b></span><MessageSquare size={16} aria-hidden="true" /></Link></li>
            ))}</ul> : <V2Empty text={t("هنوز گفتگویی ندارید.", "No conversations yet.")} action={{ href: "/chat", label: t("گفتگوی جدید", "New conversation") }} />}
          </V2Card>
          <V2Card icon={PieChart} title={t("منبع مشتریان", "Customer sources")}>
            {!contacts ? <div className="skeleton" /> : total ? (
              <div className="v2-donut-wrap">
                <div className="v2-donut" style={{ background: `conic-gradient(${donut})` }}><span><b>{num(total)}</b><small>{t("مخاطب", "contacts")}</small></span></div>
                <ul className="v2-legend">{srcTop.map(([k, n], i) => (
                  <li key={k}><i style={{ background: DONUT[i] }} aria-hidden="true" /><span>{k === "other" ? t("سایر", "Other") : (SOURCE[k] ?? [k, k])[fa ? 0 : 1]}</span><b>{num(Math.round((n / total) * 100))}%</b></li>
                ))}</ul>
              </div>
            ) : <V2Empty text={t("هنوز مخاطبی ندارید.", "No contacts yet.")} action={{ href: "/crm?tab=contacts", label: t("افزودن مخاطب", "Add a contact") }} />}
          </V2Card>
          <V2Card icon={Lightbulb} title={t("پیشنهادهای هوشمند", "Smart suggestions")}>
            {!s ? <div className="skeleton" /> : tips.length ? (
              <ul className="v2-insights">{tips.map((x, i) => (
                <li key={i} className="warn"><x.icon size={16} aria-hidden="true" /><Link href={x.href}>{x.text}</Link></li>
              ))}</ul>
            ) : <V2Empty text={t("همه‌چیز مرتب است؛ پیگیری معوقی ندارید.", "All clear — nothing overdue.")} />}
          </V2Card>
        </aside>
      </div>
    </div>
  );
}
