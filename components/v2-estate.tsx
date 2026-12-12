"use client";
// V2 Real Estate overview (reference 08-Real Estate): listings from
// /api/crm/properties, viewings from /api/crm/viewings and the portal's own
// counts from /api/real-estate/status. Nothing is estimated; a figure the API
// does not give is shown as "—".
import { useEffect, useState } from "react";
import Link from "@/components/site-link";
import { BedDouble, Building2, CalendarClock, Home, KeyRound, Lightbulb, MapPin, PieChart, PlusCircle, Search, Sparkles, Upload, Users, Zap, Handshake, Eye, BarChart3 } from "lucide-react";
import { useShell } from "./live-shell-context";
import { V2Ask, V2Card, V2Empty, V2Hero, V2Kpi, V2Quick } from "./v2-kit";
import type { PropertyRow, ViewingRow } from "@/lib/crm";

type Status = { today: { leads: number; newLeads7d: number; properties: number; available: number; tasksDue: number | null; viewings7d: number | null } };
const json = (url: string) => fetch(url, { credentials: "include", cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
const LISTING: Record<string, [string, string]> = { sell: ["فروش", "For sale"], buy: ["خرید", "Wanted"], rent: ["اجاره", "For rent"], short_term_rent: ["اجاره روزانه", "Short stay"] };
const STATUS: Record<string, [string, string, string]> = {
  available: ["موجود", "Available", "good"], reserved: ["رزرو", "Reserved", "warn"], sold: ["فروخته‌شده", "Sold", "muted"], rented: ["اجاره‌رفته", "Rented", "muted"], draft: ["پیش‌نویس", "Draft", "info"],
};
const DONUT = ["#22c55e", "#ff8a32", "#3b82f6", "#8b5cf6", "#94a3b8"];
const firstImage = (raw: string | null) => { try { const a = raw ? JSON.parse(raw) : []; return Array.isArray(a) ? a.find((u: unknown): u is string => typeof u === "string" && /^https:\/\//.test(u)) ?? null : null; } catch { return null; } };

export function EstateV2Overview() {
  const shell = useShell()!;
  const fa = shell.lang === "fa";
  const t = (a: string, b: string) => (fa ? a : b);
  const loc = fa ? "fa-IR" : "en-US";
  const num = (n: number) => n.toLocaleString(loc, { maximumFractionDigits: 1 });
  const [props, setProps] = useState<PropertyRow[] | null>(null);
  const [views, setViews] = useState<ViewingRow[] | null>(null);
  const [status, setStatus] = useState<Status | null | "off">(null);

  useEffect(() => {
    json("/api/crm/properties").then((d) => setProps(d.properties ?? [])).catch(() => setProps([]));
    json("/api/crm/viewings").then((d) => setViews(d.viewings ?? [])).catch(() => setViews([]));
    json("/api/real-estate/status").then(setStatus).catch(() => setStatus("off"));
  }, []);

  const st = status && status !== "off" ? status.today : null;
  const list = props ?? [];
  const available = list.filter((p) => p.status === "available");
  const unit = (c: string) => (c === "IRT" ? t("تومان", "Toman") : c);
  const short = (n: number) => (n >= 1e9 ? `${num(Math.round(n / 1e8) / 10)} ${t("میلیارد", "B")}` : n >= 1e6 ? `${num(Math.round(n / 1e6))} ${t("میلیون", "M")}` : num(n));
  const now = Date.now();
  const upcoming = (views ?? []).filter((v) => v.status !== "cancelled" && +new Date(v.scheduledAt) >= now - 3600000).sort((a, b) => +new Date(a.scheduledAt) - +new Date(b.scheduledAt));
  const noFeedback = (views ?? []).filter((v) => +new Date(v.scheduledAt) < now && v.status !== "cancelled" && !v.feedback);
  const byType: Record<string, number> = {};
  list.forEach((p) => (byType[p.listingType] = (byType[p.listingType] ?? 0) + 1));
  const typeRows = Object.entries(byType).sort((a, b) => b[1] - a[1]);
  let acc = 0;
  const donut = typeRows.map(([, n], i) => { const s0 = acc; acc += list.length ? (n / list.length) * 100 : 0; return `${DONUT[i % 5]} ${s0}% ${acc}%`; }).join(",");
  const noPhoto = list.filter((p) => !firstImage(p.images));
  const noOwner = list.filter((p) => !p.ownerContactId && p.listingType !== "buy");
  const ending = list.filter((p) => p.representationEndDate && +new Date(p.representationEndDate) - now < 30 * 86400000 && +new Date(p.representationEndDate) > now);
  const tips = [
    noFeedback.length ? { icon: Eye, text: t(`${num(noFeedback.length)} بازدید انجام‌شده هنوز بازخورد ندارد.`, `${noFeedback.length} past viewings have no feedback.`), href: "/crm?tab=viewings" } : null,
    ending.length ? { icon: CalendarClock, text: t(`قرارداد واگذاری ${num(ending.length)} ملک تا ۳۰ روز دیگر تمام می‌شود.`, `${ending.length} listing agreements end within 30 days.`), href: "/crm?tab=owners" } : null,
    noPhoto.length ? { icon: Building2, text: t(`${num(noPhoto.length)} ملک عکس ندارد؛ آگهی با عکس بیشتر دیده می‌شود.`, `${noPhoto.length} listings have no photo.`), href: "/crm?tab=properties" } : null,
    noOwner.length ? { icon: KeyRound, text: t(`مالک ${num(noOwner.length)} ملک ثبت نشده است.`, `${noOwner.length} listings have no owner set.`), href: "/crm?tab=properties" } : null,
  ].filter(Boolean) as { icon: typeof Lightbulb; text: string; href: string }[];
  const when = (iso: string) => new Date(iso).toLocaleString(loc, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="v2-page v2-estate">
      <V2Hero icon={Home} title={t("املاک", "Real Estate")} subtitle={t("فایل‌ها، بازدیدها و مشتریان املاک در یک نگاه.", "Listings, viewings and buyers at a glance.")} />
      <div className="v2-split">
        <div className="v2-main">
          <div className="v2-kpis">
            {props === null ? <div className="skeleton" /> : (
              <>
                <V2Kpi icon={Building2} tone="green" label={t("ملک قابل عرضه", "Available listings")} value={num(available.length)} unit={t(`از ${num(list.length)}`, `of ${list.length}`)} />
                <V2Kpi icon={Users} tone="orange" label={t("لید جدید (۷ روز)", "New leads (7 days)")} value={st ? num(st.newLeads7d) : "—"} />
                <V2Kpi icon={CalendarClock} tone="blue" label={t("بازدید (۷ روز)", "Viewings (7 days)")} value={st?.viewings7d != null ? num(st.viewings7d) : "—"} />
                <V2Kpi icon={Handshake} tone="violet" label={t("کل لیدها", "All leads")} value={st ? num(st.leads) : "—"} />
              </>
            )}
          </div>

          <V2Card icon={Building2} title={t("فایل‌های ملک", "Listings")} action={{ href: "/crm?tab=properties", label: t("همهٔ املاک", "All listings") }}>
            {props === null ? <div className="skeleton" /> : list.length ? (
              <div className="v2-props">{list.slice(0, 6).map((p) => { const img = firstImage(p.images); const s = STATUS[p.status] ?? [p.status, p.status, "info"]; return (
                <Link key={p.id} href="/crm?tab=properties" className="v2-prop">
                  <div className="v2-prop-img">{img ? <img src={img} alt="" loading="lazy" /> : <Building2 size={30} aria-hidden="true" />}<span className={`v2-pill ${s[2]}`}>{s[fa ? 0 : 1]}</span></div>
                  <div className="v2-prop-body">
                    <b>{p.title}</b>
                    <small><MapPin size={13} aria-hidden="true" />{p.city || p.address || "—"}</small>
                    <div className="v2-prop-foot"><span>{(LISTING[p.listingType] ?? [p.listingType, p.listingType])[fa ? 0 : 1]}</span>{p.bedrooms != null && <span><BedDouble size={13} aria-hidden="true" />{num(p.bedrooms)}</span>}<strong>{p.price ? `${short(p.price)} ${unit(p.currency)}` : "—"}</strong></div>
                  </div>
                </Link>
              ); })}</div>
            ) : <V2Empty text={t("هنوز ملکی ثبت نکرده‌اید.", "No listings yet.")} action={{ href: "/crm?tab=properties", label: t("افزودن ملک", "Add a listing") }} />}
          </V2Card>

          <div className="v2-grid v2-acc-bottom">
            <V2Card icon={CalendarClock} title={t("بازدیدهای پیش رو", "Upcoming viewings")} action={{ href: "/crm?tab=viewings", label: t("همهٔ بازدیدها", "All viewings") }}>
              {views === null ? <div className="skeleton" /> : upcoming.length ? (
                <ul className="v2-tx">{upcoming.slice(0, 5).map((v) => (
                  <li key={v.id}><Link href="/crm?tab=viewings"><span><b>{v.property.title}</b><small>{v.contact?.name ?? "—"} · {when(v.scheduledAt)}</small></span><CalendarClock size={16} aria-hidden="true" /></Link></li>
                ))}</ul>
              ) : <V2Empty text={t("بازدید برنامه‌ریزی‌شده‌ای ندارید.", "No viewings scheduled.")} action={{ href: "/crm?tab=viewings", label: t("ثبت بازدید", "Schedule a viewing") }} />}
            </V2Card>
            <V2Card icon={PieChart} title={t("نوع فایل‌ها", "Listing types")}>
              {props === null ? <div className="skeleton" /> : list.length ? (
                <div className="v2-donut-wrap">
                  <div className="v2-donut" style={{ background: `conic-gradient(${donut})` }}><span><b>{num(list.length)}</b><small>{t("ملک", "listings")}</small></span></div>
                  <ul className="v2-legend">{typeRows.map(([k, n], i) => (
                    <li key={k}><i style={{ background: DONUT[i % 5] }} aria-hidden="true" /><span>{(LISTING[k] ?? [k, k])[fa ? 0 : 1]}</span><b>{num(n)}</b></li>
                  ))}</ul>
                </div>
              ) : <V2Empty text={t("داده‌ای نیست.", "No data yet.")} />}
            </V2Card>
          </div>

          <V2Card icon={Zap} title={t("دسترسی سریع", "Quick access")} className="v2-quick-card">
            <V2Quick items={[
              { href: "/crm?tab=properties", icon: PlusCircle, title: t("افزودن ملک", "Add listing"), body: t("فایل جدید", "New listing"), primary: true },
              { href: "/crm?tab=matches", icon: Search, title: t("تطبیق خریدار", "Buyer matching"), body: t("ملک مناسب هر مشتری", "Right home per buyer") },
              { href: "/crm?tab=viewings", icon: CalendarClock, title: t("بازدیدها", "Viewings"), body: t("برنامه و بازخورد", "Schedule and feedback") },
              { href: "/crm?tab=owners", icon: KeyRound, title: t("مالکان", "Owners"), body: t("قرارداد واگذاری", "Listing agreements") },
              { href: "/crm?tab=lead-import", icon: Upload, title: t("ورود لید", "Import leads"), body: t("از فایل اکسل", "From a spreadsheet") },
              { href: "/crm?tab=performance", icon: BarChart3, title: t("عملکرد مشاوران", "Agent performance"), body: t("گزارش تیم", "Team report") },
            ]} />
          </V2Card>
        </div>

        <aside className="v2-side">
          <V2Card icon={Sparkles} title={t("دستیار هوشمند املاک", "Real estate assistant")} className="v2-assist">
            <p className="v2-sub">{t("آگهی بنویسید، قیمت را بسنجید یا برای مشتری پیام آماده کنید.", "Write ads, check prices or draft buyer messages.")}</p>
            <V2Ask to="/chat" param="prompt" placeholder={t("سؤال یا درخواست خود را بنویسید…", "Ask about your listings…")} suggestions={[t("برای یک آپارتمان دوخوابه آگهی جذاب بنویس", "Write an ad for a 2-bed flat"), t("پیام پیگیری برای خریدار بعد از بازدید بنویس", "Draft a follow-up after a viewing")]} />
            <p className="v2-note">{t("هزینهٔ پاسخ پیش از ارسال در صفحهٔ گفتگو نمایش داده می‌شود.", "The cost is shown in the chat before sending.")}</p>
          </V2Card>
          <V2Card icon={Lightbulb} title={t("پیشنهادهای هوشمند", "Smart suggestions")}>
            {props === null || views === null ? <div className="skeleton" /> : tips.length ? (
              <ul className="v2-insights">{tips.map((x, i) => (
                <li key={i} className="warn"><x.icon size={16} aria-hidden="true" /><Link href={x.href}>{x.text}</Link></li>
              ))}</ul>
            ) : <V2Empty text={t("همه‌چیز مرتب است.", "All clear.")} />}
          </V2Card>
          {status === "off" && <V2Card icon={Home} title={t("پرتال املاک", "Real estate portal")}><V2Empty text={t("پرتال املاک برای این کسب‌وکار فعال نیست؛ آمار لید و بازدید از آن می‌آید.", "The real estate portal is not on for this business; lead and viewing counts come from it.")} action={{ href: "/crm?tab=estate", label: t("مشاهده", "Open") }} /></V2Card>}
        </aside>
      </div>
    </div>
  );
}
