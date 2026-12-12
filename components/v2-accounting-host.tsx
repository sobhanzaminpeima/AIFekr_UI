"use client";
// V2 accounting home for the Airbnb-host mode (str_host): the same figures as
// the classic host home — /api/crm/str-portfolio for this month — in the
// reference layout. No ledger words; every tile links to a working tab.
import { useEffect, useState } from "react";
import Link from "@/components/site-link";
import { BedDouble, CalendarCheck, Coins, FileText, Home, Lightbulb, LogIn, LogOut, Receipt, Settings, Sparkles, TrendingUp, Wallet, Zap, Link2, BookOpen } from "lucide-react";
import { useAcc } from "./live-accounting-context";
import { CurrencySwitch } from "./v2-currency";
import { V2Ask, V2Card, V2Empty, V2Hero, V2Kpi, V2Quick } from "./v2-kit";

export type HostUnit = { id: string; title: string; currency: string | null; bookedNights: number; occupancyPercent: number; gross: number; expenseTotal: number; netProfit: number; managementFee: number; ownerShare: number; owner: { name: string } | null; icalConnected: boolean; bookings: { id: string; checkIn: string; checkOut: string; guestName: string | null; guestPhone: string | null; status: string }[] };

export function HostV2Overview({ ledger }: { ledger: React.ReactNode }) {
  const { lang, fmt, get, modeState } = useAcc();
  const fa = lang === "fa";
  const t = (a: string, b: string) => (fa ? a : b);
  const num = (n: number) => n.toLocaleString(fa ? "fa-IR" : "en-US");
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
  const unit = cur === "IRT" ? t("تومان", "Toman") : cur;
  const money = (n: number) => fmt(Math.round(n), cur);
  const today = new Date().toISOString().slice(0, 10);
  const day = (d: string) => String(d).slice(0, 10);
  const units = data?.units ?? [];
  const moves = units.flatMap((u) => u.bookings.filter((b) => b.status === "confirmed").flatMap((b) => [
    ...(day(b.checkIn) === today ? [{ kind: "in" as const, unit: u.title, b }] : []),
    ...(day(b.checkOut) === today ? [{ kind: "out" as const, unit: u.title, b }] : []),
  ]));
  const free = units.filter((u) => !u.bookings.some((b) => b.status === "confirmed" && day(b.checkIn) <= today && day(b.checkOut) > today));
  const noSync = units.filter((u) => !u.icalConnected).length;
  const tot = data?.totals;
  const tips = [
    noSync ? { icon: Link2, text: t(`${num(noSync)} واحد به تقویم Airbnb وصل نیست؛ لینک iCal را اضافه کنید تا رزروها خودکار بیایند.`, `${noSync} units aren't linked to the Airbnb calendar; add the iCal link so bookings arrive automatically.`), href: "/crm?tab=properties" } : null,
    { icon: Receipt, text: t("قبض‌ها، شارژ ساختمان، نظافت و اینترنت این ماه را با دستیار ثبت کنید.", "Record this month's bills, service charge, cleaning and internet with the assistant."), href: "/crm?tab=properties&assistant=1" },
    { icon: FileText, text: t("آخر ماه، صورت‌حساب هر مالک را بسازید و بفرستید.", "At month end, build and send each owner's statement."), href: "/accounting?tab=owner-statements" },
  ].filter(Boolean) as { icon: typeof Lightbulb; text: string; href: string }[];

  return (
    <div className="v2-page v2-host">
      <V2Hero icon={Home} title={t("حسابداری میزبانی", "Hosting accounts")} subtitle={t("درآمد رزروها، هزینهٔ واحدها و سهم مالکان این ماه، بدون اصطلاحات حسابداری.", "This month's booking income, unit costs and owners' shares — no ledger jargon.")}><CurrencySwitch /></V2Hero>
      {error && <V2Empty text={error} />}
      <div className="v2-split">
        <div className="v2-main">
          <div className="v2-kpis">
            {!tot ? <div className="skeleton" /> : (
              <>
                <V2Kpi icon={TrendingUp} tone="green" label={t("درآمد رزروهای این ماه", "Booking income")} value={money(tot.income)} unit={unit} delta={{ text: t(`اشغال ${num(tot.occupancyPercent ?? 0)}٪`, `${tot.occupancyPercent ?? 0}% occupied`), good: true }} />
                <V2Kpi icon={Receipt} tone="blue" label={t("هزینهٔ واحدها", "Unit costs")} value={money(tot.expenses)} unit={unit} />
                <V2Kpi icon={Coins} tone="orange" label={t("سهم شما (کارمزد)", "Your fee")} value={money(tot.managementFee)} unit={unit} />
                <V2Kpi icon={Wallet} tone="violet" label={t("سهم مالکان", "Owners' share")} value={money(tot.ownerShare)} unit={unit} />
              </>
            )}
          </div>

          <div className="v2-grid v2-acc-bottom">
            <V2Card icon={CalendarCheck} title={t("امروز", "Today")} action={{ href: "/crm?tab=calendar", label: t("تقویم رزرو", "Booking calendar") }}>
              {!data ? <div className="skeleton" /> : moves.length ? (
                <ul className="v2-tx">{moves.map((m) => (
                  <li key={m.kind + m.b.id}><span><b>{m.unit}</b><small>{m.kind === "in" ? t("ورود", "Check-in") : t("خروج", "Check-out")} · {m.b.guestName || t("مهمان", "Guest")}</small></span>{m.kind === "in" ? <LogIn size={16} aria-hidden="true" /> : <LogOut size={16} aria-hidden="true" />}</li>
                ))}</ul>
              ) : <V2Empty text={t("امروز ورود یا خروجی ثبت نشده است.", "No check-ins or check-outs today.")} />}
              {data && <p className="v2-funnel-total"><span>{t("واحد خالی امشب", "Free tonight")}</span><b>{num(free.length)} <small>{t(`از ${num(units.length)}`, `of ${units.length}`)}</small></b></p>}
            </V2Card>
            <V2Card icon={BedDouble} title={t("اشغال واحدها", "Unit occupancy")}>
              {!data ? <div className="skeleton" /> : units.length ? (
                <ul className="v2-bars">{units.slice(0, 6).map((u) => (
                  <li key={u.id}><span>{u.title}</span><div className="v2-progress"><i style={{ inlineSize: Math.min(100, u.occupancyPercent) + "%" }} /></div><b>{num(u.occupancyPercent)}٪</b></li>
                ))}</ul>
              ) : <V2Empty text={t("هنوز واحدی ثبت نشده است.", "No units yet.")} action={{ href: "/crm?tab=properties", label: t("افزودن واحد", "Add a unit") }} />}
            </V2Card>
          </div>

          <V2Card icon={TrendingUp} title={t("سود هر واحد در این ماه", "Profit per unit this month")} action={{ href: "/accounting?tab=owner-statements", label: t("صورت‌حساب مالکان", "Owner statements") }}>
            {!data ? <div className="skeleton" /> : units.length ? (
              <div className="v2-table-wrap"><table className="v2-table">
                <thead><tr><th>{t("واحد", "Unit")}</th><th>{t("مالک", "Owner")}</th><th>{t("شب رزرو", "Nights")}</th><th>{t("درآمد", "Income")}</th><th>{t("هزینه", "Costs")}</th><th>{t("سود خالص", "Net")}</th></tr></thead>
                <tbody>{units.map((u) => (
                  <tr key={u.id}><td>{u.title}</td><td>{u.owner?.name ?? "—"}</td><td>{num(u.bookedNights)}</td><td>{money(u.gross)}</td><td>{money(u.expenseTotal)}</td><td className={u.netProfit < 0 ? "bad" : "good"}>{money(u.netProfit)}</td></tr>
                ))}</tbody>
              </table></div>
            ) : <V2Empty text={t("هنوز رکوردی ثبت نشده است.", "Nothing recorded yet.")} />}
          </V2Card>

          <V2Card icon={Zap} title={t("دسترسی سریع", "Quick access")} className="v2-quick-card">
            <V2Quick items={[
              { href: "/crm?tab=properties&assistant=1", icon: Sparkles, title: t("ثبت با دستیار", "Record with assistant"), body: t("متن یا عکس رسید", "Text or receipt photo"), primary: true },
              { href: "/accounting?tab=owner-statements", icon: FileText, title: t("صورت‌حساب مالکان", "Owner statements"), body: t("ساخت و ارسال", "Build and send") },
              { href: "/accounting?tab=expenses", icon: Receipt, title: t("هزینه‌ها", "Expenses"), body: t("قبض و نظافت", "Bills and cleaning") },
              { href: "/crm?tab=properties", icon: Home, title: t("واحدها", "Units"), body: t("اتصال iCal", "iCal link") },
              { href: "/accounting?mode=choose", icon: Settings, title: t("حالت حسابداری", "Accounting mode"), body: t("تغییر نوع کسب‌وکار", "Change business type") },
            ]} />
          </V2Card>
          <details className="v2-card acc-full-books"><summary><BookOpen size={16} aria-hidden="true" /> {t("نمای کامل دفتر حسابداری (برای حسابدار)", "Full ledger view (for your accountant)")}</summary>{ledger}</details>
        </div>

        <aside className="v2-side">
          <V2Card icon={Sparkles} title={t("دستیار مالی میزبانی", "Hosting finance assistant")} className="v2-assist">
            <V2Ask to="/chat" param="prompt" placeholder={t("سؤال مالی خود را بپرسید…", "Ask about your hosting money…")} suggestions={[t("کدام واحد این ماه کمترین سود را داشته؟", "Which unit earned least this month?"), t("برای افزایش اشغال پیشنهاد بده", "How can I raise occupancy?")]} />
          </V2Card>
          <V2Card icon={Lightbulb} title={t("کارهای پیشنهادی", "Suggested next steps")}>
            <ul className="v2-insights">{tips.map((x, i) => (
              <li key={i} className={i === 0 && noSync ? "warn" : "info"}><x.icon size={16} aria-hidden="true" /><Link href={x.href}>{x.text}</Link></li>
            ))}</ul>
          </V2Card>
        </aside>
      </div>
    </div>
  );
}
