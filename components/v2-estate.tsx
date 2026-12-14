"use client";
// V2 Real Estate dashboard (user reference "املاک", 2026-12-14). Every block
// reads a live CRM API: contacts, deals + pipelines, properties, viewings,
// tasks and projects. Nothing is estimated; when an API has no rows the block
// shows an honest empty state with a link to where the data is entered.
import { useEffect, useState } from "react";
import { toast } from "sonner";
import Link from "@/components/site-link";
import {
  ArrowUpRight, BedDouble, Building2, CalendarClock, ClipboardList, Coins, Filter, Handshake, Home, LineChart, ListChecks, MapPin, Megaphone,
  PenLine, PieChart, Plus, Ruler, Search, Sparkles, Tag, UserCheck, Users, Wand2,
} from "lucide-react";
import { useShell } from "./live-shell-context";
import { V2Ask, V2Empty } from "./v2-kit";
import type { PropertyRow, ViewingRow } from "@/lib/crm";
import { byKey, funnel, kpis, projectProgress, type EDStage } from "@/lib/estate-dashboard";

type Contact = { id: string; status: string; createdAt?: string | null; name?: string | null; source?: string | null; phone?: string | null };
type Deal = { id: string; stageId: string; pipelineId?: string; status: string; value: number; currency?: string; wonAt?: string | null };
type Pipeline = { id: string; name: string; stages: EDStage[] };
type Task = { id: string; title: string; status: string; dueDate: string | null; contact?: { id: string; name: string } | null };
type Project = { id: string; name: string; status: string; startDate?: string | null; endDate?: string | null; property?: { city: string | null; address: string } | null };
type Prop = PropertyRow & { propertyType?: string | null; areaSqm?: number | null };

const json = (url: string) => fetch(url, { credentials: "include", cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
const PTYPE: Record<string, [string, string]> = {
  apartment: ["آپارتمان", "Apartment"], villa: ["ویلایی", "Villa"], house: ["خانه", "House"], office: ["اداری", "Office"],
  commercial: ["تجاری", "Commercial"], retail: ["تجاری", "Retail"], land: ["زمین", "Land"],
};
const DONUT = ["#ff8a32", "#8b5cf6", "#3b82f6", "#22c55e", "#94a3b8"];
const PSTATUS: Record<string, [string, string]> = { active: ["فعال", "Active"], on_hold: ["متوقف", "On hold"], completed: ["تکمیل", "Completed"], cancelled: ["لغو", "Cancelled"] };
const firstImage = (raw: string | null) => { try { const a = raw ? JSON.parse(raw) : []; return Array.isArray(a) ? a.find((u: unknown): u is string => typeof u === "string" && /^https:\/\//.test(u)) ?? null : null; } catch { return null; } };
const chat = (p: string) => `/chat?prompt=${encodeURIComponent(p)}`;

function DomeArt() {
  // Original SVG illustration: a lit house under a glass dome.
  return (
    <svg className="re2-dome" viewBox="0 0 320 220" aria-hidden="true">
      <defs>
        <radialGradient id="re2g" cx="50%" cy="45%" r="55%"><stop offset="0" stopColor="#ffb066" stopOpacity=".55" /><stop offset="1" stopColor="#ff7a1a" stopOpacity="0" /></radialGradient>
        <linearGradient id="re2w" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#ffd08a" /><stop offset="1" stopColor="#ff8a32" /></linearGradient>
      </defs>
      <ellipse cx="160" cy="186" rx="150" ry="22" fill="none" stroke="#ff8a32" strokeOpacity=".7" strokeWidth="2" />
      <ellipse cx="160" cy="186" rx="118" ry="14" fill="#ff8a32" fillOpacity=".18" />
      <path d="M62 186 A98 98 0 0 1 258 186" fill="url(#re2g)" stroke="#ffb066" strokeOpacity=".55" strokeWidth="1.5" />
      <rect x="104" y="112" width="112" height="62" rx="3" fill="#1d1a22" stroke="#ffb066" strokeOpacity=".5" />
      <path d="M96 114 L160 78 L224 114 Z" fill="#2a2430" stroke="#ffb066" strokeOpacity=".6" />
      <rect x="116" y="124" width="26" height="20" fill="url(#re2w)" /><rect x="178" y="124" width="26" height="20" fill="url(#re2w)" />
      <rect x="148" y="140" width="24" height="34" fill="url(#re2w)" />
      <circle cx="92" cy="166" r="12" fill="#2f5a2a" /><circle cx="230" cy="164" r="14" fill="#2f5a2a" />
    </svg>
  );
}

export function EstateV2Overview() {
  const shell = useShell()!;
  const fa = shell.lang === "fa";
  const t = (a: string, b: string) => (fa ? a : b);
  const loc = fa ? "fa-IR" : "en-US";
  const num = (n: number) => n.toLocaleString(loc, { maximumFractionDigits: 1 });
  const [props, setProps] = useState<Prop[] | null>(null);
  const [views, setViews] = useState<ViewingRow[] | null>(null);
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [pipes, setPipes] = useState<Pipeline[] | null>(null);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [slide, setSlide] = useState(0);

  useEffect(() => {
    json("/api/crm/properties").then((d) => setProps(d.properties ?? [])).catch(() => setProps([]));
    json("/api/crm/viewings").then((d) => setViews(d.viewings ?? [])).catch(() => setViews([]));
    json("/api/crm/contacts").then((d) => setContacts(d.contacts ?? [])).catch(() => setContacts([]));
    json("/api/crm/deals").then((d) => setDeals(d.deals ?? [])).catch(() => setDeals([]));
    json("/api/crm/pipelines").then((d) => setPipes(d.pipelines ?? [])).catch(() => setPipes([]));
    json("/api/crm/tasks").then((d) => setTasks(d.tasks ?? [])).catch(() => setTasks([]));
    json("/api/crm/projects").then((d) => setProjects(d.projects ?? [])).catch(() => setProjects([]));
  }, []);

  const list = props ?? [];
  const unit = (c: string) => (c === "IRT" ? t("تومان", "Toman") : c);
  const short = (n: number) => (n >= 1e9 ? `${num(Math.round(n / 1e8) / 10)} ${t("میلیارد", "B")}` : n >= 1e6 ? `${num(Math.round(n / 1e6))} ${t("میلیون", "M")}` : num(n));
  const k = props && contacts && deals ? kpis(contacts, deals, list) : null;
  const pipe = pipes?.[0];
  const f = pipe && deals ? funnel(pipe.stages, deals.filter((d) => !d.pipelineId || d.pipelineId === pipe.id)) : null;
  const types = byKey(list, (p) => p.propertyType ?? null, "other");
  let acc = 0;
  const donut = types.map(([, n], i) => { const s0 = acc; acc += list.length ? (n / list.length) * 100 : 0; return `${DONUT[Math.min(i, 4)]} ${s0}% ${acc}%`; }).join(",");
  const areas = byKey(list, (p) => p.city, t("بدون منطقه", "No area")).slice(0, 5);
  const areaMax = areas[0]?.[1] ?? 1;
  const avail = list.filter((p) => p.status === "available");
  const now = Date.now();
  const openTasks = (tasks ?? []).filter((x) => x.status !== "done").slice(0, 5);
  const agenda = [
    ...(views ?? []).filter((v) => v.status !== "cancelled" && v.status !== "done" && +new Date(v.scheduledAt) >= now - 3600000).map((v) => ({ id: `v${v.id}`, at: v.scheduledAt, title: t("بازدید ملک", "Viewing"), sub: `${v.property.title}${v.contact ? ` · ${v.contact.name}` : ""}`, href: "/crm?tab=viewings", icon: Users })),
    ...(tasks ?? []).filter((x) => x.status !== "done" && x.dueDate).map((x) => ({ id: `t${x.id}`, at: x.dueDate!, title: x.title, sub: x.contact?.name ?? "", href: "/crm?tab=calendar", icon: ClipboardList })),
  ].sort((a, b) => +new Date(a.at) - +new Date(b.at)).slice(0, 3);
  const when = (iso: string) => new Date(iso).toLocaleString(loc, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const finish = async (task: Task) => {
    setBusy(task.id);
    try {
      const r = await fetch("/api/crm/tasks", { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: task.id, status: "done" }) });
      if (!r.ok) throw new Error(String(r.status));
      setTasks((ts) => (ts ?? []).map((x) => (x.id === task.id ? { ...x, status: "done" } : x)));
      toast.success(t("انجام شد", "Done"));
    } catch { toast.error(t("ذخیره نشد؛ دوباره تلاش کنید.", "Could not save; try again.")); } finally { setBusy(null); }
  };

  const chips = [
    { href: "/crm?tab=properties", icon: Plus, label: t("ثبت ملک جدید", "New listing") },
    { href: "/crm?tab=matches", icon: Search, label: t("جستجوی ملک", "Property search") },
    { href: chat(t("برای یکی از فایل‌های ملکی من یک آگهی جذاب و حرفه‌ای بنویس.", "Write a compelling ad for one of my listings.")), icon: Wand2, label: t("تولید آگهی هوشمند", "Smart ad") },
    { href: chat(t("قیمت منصفانهٔ یک ملک را با توجه به منطقه، متراژ و امکانات تحلیل کن.", "Analyse a fair price for a property by area, size and features.")), icon: Tag, label: t("تحلیل قیمت", "Price analysis") },
    { href: "/crm?tab=matches", icon: UserCheck, label: t("پیشنهاد به مشتری", "Suggest to client") },
  ];
  const tools = [
    { icon: Coins, title: t("ارزیابی قیمت ملک", "Property valuation"), body: t("برآورد قیمت با داده‌های بازار", "Price estimate from market data"), p: t("به من کمک کن قیمت یک ملک را ارزیابی کنم.", "Help me value a property.") },
    { icon: LineChart, title: t("مشاوره سرمایه‌گذاری", "Investment advice"), body: t("تحلیل بازده و فرصت‌های منطقه", "Yield and area opportunities"), p: t("برای سرمایه‌گذاری ملکی در یک منطقه مشاوره بده.", "Advise on a property investment in an area.") },
    { icon: PenLine, title: t("تولید محتوای ملکی", "Property content"), body: t("آگهی، کپشن، ویدیوی معرفی", "Ads, captions, intro video"), p: t("برای معرفی یک ملک کپشن و متن آگهی بنویس.", "Write a caption and ad text for a property.") },
    { icon: MapPin, title: t("تحلیل بازار و منطقه", "Market analysis"), body: t("روند قیمت، تقاضا و رقبا", "Price trend, demand, rivals"), p: t("بازار املاک یک منطقه را تحلیل کن.", "Analyse the property market of an area.") },
  ];
  const car = list.slice(0, 9);
  const pages = Math.max(1, Math.ceil(car.length / 3));
  const sl = Math.min(slide, pages - 1);
  const kpiRows = k ? ([
    [Users, t("سرنخ‌های جدید (۷ روز)", "New leads (7 days)"), num(k.newLeads7d), ""],
    [UserCheck, t("مشتریان فعال", "Active clients"), num(k.activeClients), ""],
    [Building2, t("فایل‌های ملکی", "Listings"), num(k.listings), ""],
    [Handshake, t("معاملات موفق", "Successful deals"), num(k.wonDeals), ""],
    [Coins, t("ارزش معاملات موفق", "Won deal value"), k.wonValue ? short(k.wonValue) : num(0), k.wonValue ? unit(k.currency) : ""],
  ] as const) : [];

  return (
    <div className="v2-page re2">
      <header className="re2-hero">
        <div className="re2-hero-text">
          <h1><span className="re2-hero-icon" aria-hidden="true"><Home size={30} /></span>{t("املاک", "Real Estate")}</h1>
          <h2>{t("دستیار هوشمند املاک AIFekr", "AIFekr real estate assistant")}</h2>
          <p>{t("جذب سرنخ، مدیریت فایل‌ها، بازاریابی، مشاوره و افزایش فروش واحدهای ملکی.", "Lead capture, listings, marketing, advice and more property sales.")}</p>
        </div>
        <DomeArt />
      </header>

      <div className="re2-grid">
        <div className="re2-main">
          <div className="re2-ask">
            <V2Ask to="/chat" param="prompt" placeholder={t("امروز در حوزه املاک چه کاری را با هوش مصنوعی پیش ببریم؟", "What real estate work shall we move forward with AI today?")} />
          </div>
          <nav className="re2-chips" aria-label={t("اقدام‌های سریع", "Quick actions")}>
            {chips.map((c) => <Link key={c.label} href={c.href} className="re2-chip"><c.icon size={16} aria-hidden="true" />{c.label}</Link>)}
          </nav>

          <div className="re2-kpis">
            {!k ? <div className="skeleton" /> : kpiRows.map(([Icon, label, v, u]) => (
              <div className="re2-kpi" key={label}><span><b>{label}</b><Icon size={20} aria-hidden="true" /></span><strong>{v}{u && <small>{u}</small>}</strong></div>
            ))}
          </div>

          <div className="re2-row3">
            <section className="v2-card re2-card">
              <header><h2><PieChart size={18} aria-hidden="true" />{t("وضعیت فایل‌ها", "Listings status")} <small>{t("(موجودی املاک)", "(inventory)")}</small></h2></header>
              {props === null ? <div className="skeleton" /> : list.length ? (
                <div className="v2-donut-wrap">
                  <div className="v2-donut" style={{ background: `conic-gradient(${donut})` }}><span><b>{num(list.length)}</b><small>{t("فایل ملکی", "listings")}</small></span></div>
                  <ul className="v2-legend">{types.map(([key, n], i) => (
                    <li key={key}><i style={{ background: DONUT[Math.min(i, 4)] }} aria-hidden="true" /><span>{key === "other" ? t("سایر", "Other") : (PTYPE[key] ?? [key, key])[fa ? 0 : 1]}</span><b>{num(n)}</b></li>
                  ))}</ul>
                </div>
              ) : <V2Empty text={t("هنوز ملکی ثبت نشده.", "No listings yet.")} action={{ href: "/crm?tab=properties", label: t("ثبت ملک", "Add listing") }} />}
            </section>

            <section className="v2-card re2-card">
              <header><h2><Filter size={18} aria-hidden="true" />{t("قیف فروش", "Sales funnel")} <small>{t("(فرآیند معامله)", "(deal stages)")}</small></h2></header>
              {deals === null || pipes === null ? <div className="skeleton" /> : f && f.rows[0]?.count ? (
                <>
                  <ol className="re2-funnel">{f.rows.map((r, i) => (
                    <li key={r.id}><span>{fa ? r.name : r.nameEn}</span><b style={{ inlineSize: `${100 - i * (55 / Math.max(1, f.rows.length - 1))}%` }}>{num(r.count)}</b></li>
                  ))}</ol>
                  <div className="re2-conv"><small>{t("نرخ تبدیل کل (سرنخ تا معامله)", "Overall conversion")}</small><strong>{f.conversion == null ? "—" : `${num(Math.round(f.conversion * 10) / 10)}٪`}</strong></div>
                </>
              ) : <V2Empty text={t("هنوز معامله‌ای در قیف فروش ثبت نشده.", "No deals in the pipeline yet.")} action={{ href: "/crm", label: t("ثبت معامله", "Add a deal") }} />}
            </section>

            <section className="v2-card re2-card">
              <header><h2><MapPin size={18} aria-hidden="true" />{t("عملکرد مناطق", "Area performance")} <small>{t("(بر اساس تعداد فایل)", "(by listings)")}</small></h2></header>
              {props === null ? <div className="skeleton" /> : areas.length ? (
                <ol className="re2-areas">{areas.map(([a, n], i) => (
                  <li key={a}><i>{num(i + 1)}</i><span>{a}</span><em><s style={{ inlineSize: `${(n / areaMax) * 100}%` }} /></em><b>{num(n)} {t("فایل", "")}</b></li>
                ))}</ol>
              ) : <V2Empty text={t("منطقهٔ فایل‌ها هنوز ثبت نشده.", "No listing areas yet.")} />}
            </section>
          </div>

          <div className="re2-row2">
            <section className="v2-card re2-card re2-carousel">
              <header>
                <h2><Sparkles size={18} aria-hidden="true" />{t("نمونه فایل‌های پیشنهادی", "Suggested listings")}</h2>
                {pages > 1 && <span className="re2-nav">
                  <button type="button" onClick={() => setSlide((sl + pages - 1) % pages)} aria-label={t("قبلی", "Previous")}>‹</button>
                  <button type="button" onClick={() => setSlide((sl + 1) % pages)} aria-label={t("بعدی", "Next")}>›</button>
                </span>}
              </header>
              {props === null ? <div className="skeleton" /> : car.length ? (
                <div className="re2-props">{car.slice(sl * 3, sl * 3 + 3).map((p) => { const img = firstImage(p.images); return (
                  <Link key={p.id} href="/crm?tab=properties" className="re2-prop">
                    <div className="re2-prop-img">{img ? <img src={img} alt="" loading="lazy" /> : <Building2 size={30} aria-hidden="true" />}</div>
                    <b>{p.title}</b>
                    <small>{p.city ? <><MapPin size={12} aria-hidden="true" />{p.city}</> : "—"}</small>
                    <div className="re2-prop-foot">{p.bedrooms != null && <span><BedDouble size={13} aria-hidden="true" />{num(p.bedrooms)}</span>}{p.areaSqm != null && <span><Ruler size={13} aria-hidden="true" />{num(p.areaSqm)} m²</span>}</div>
                    <strong>{p.price ? `${short(p.price)} ${unit(p.currency)}` : t("بدون قیمت", "No price")}</strong>
                  </Link>
                ); })}</div>
              ) : <V2Empty text={t("فایلی برای نمایش نیست.", "No listings to show.")} action={{ href: "/crm?tab=properties", label: t("افزودن ملک", "Add listing") }} />}
              {avail.length > 0 && <p className="v2-note">{t(`${num(avail.length)} فایل قابل عرضه`, `${avail.length} available`)}</p>}
            </section>

            <section className="v2-card re2-card">
              <header><h2><Building2 size={18} aria-hidden="true" />{t("نمای کلی پروژه‌ها", "Projects overview")}</h2><Link href="/crm?tab=projects" className="v2-link">{t("همه", "All")}<ArrowUpRight size={14} aria-hidden="true" /></Link></header>
              {projects === null ? <div className="skeleton" /> : projects.length ? (
                <ul className="re2-projects">{projects.slice(0, 3).map((p) => { const pr = projectProgress(p, now); return (
                  <li key={p.id}>
                    <div><b>{p.name}</b><small>{(PSTATUS[p.status] ?? [p.status, p.status])[fa ? 0 : 1]}{p.property?.city ? ` · ${p.property.city}` : ""}</small></div>
                    {pr == null ? <small className="re2-muted">{t("بازهٔ زمانی ثبت نشده", "No timeline set")}</small> : <>
                      <em title={t("زمان سپری‌شده از بازهٔ پروژه", "Share of project timeline passed")}><s style={{ inlineSize: `${pr}%` }} /></em><span>{num(pr)}٪ {t("زمان", "time")}</span>
                    </>}
                  </li>
                ); })}</ul>
              ) : <V2Empty text={t("پروژه‌ای ثبت نشده.", "No projects yet.")} action={{ href: "/crm?tab=projects", label: t("افزودن پروژه", "Add project") }} />}
            </section>
          </div>
          <section className="v2-card re2-card">
            <header><h2><Users size={18} aria-hidden="true" />{t("سرنخ‌ها و مشتریان اخیر", "Recent leads & clients")}</h2><Link href="/crm" className="v2-link">{t("همه", "All")}<ArrowUpRight size={14} aria-hidden="true" /></Link></header>
            {contacts === null ? <div className="skeleton" /> : contacts.length ? (
              <ul className="re2-leads">{[...contacts].sort((a, b) => +new Date(b.createdAt ?? 0) - +new Date(a.createdAt ?? 0)).slice(0, 6).map((c) => (
                <li key={c.id}><Link href="/crm"><i aria-hidden="true">{(c.name || "?").trim().charAt(0)}</i><span><b>{c.name || t("بدون نام", "Unnamed")}</b><small>{[c.source, c.status && (fa ? ({ lead: "سرنخ", prospect: "مشتری بالقوه", customer: "مشتری", active: "فعال", inactive: "غیرفعال", lost: "ازدست‌رفته" } as Record<string, string>)[c.status] ?? c.status : c.status)].filter(Boolean).join(" · ")}</small></span>{c.createdAt && <time>{new Date(c.createdAt).toLocaleDateString(loc, { day: "numeric", month: "short" })}</time>}</Link></li>
              ))}</ul>
            ) : <V2Empty text={t("هنوز سرنخی ثبت نشده.", "No leads yet.")} action={{ href: "/crm", label: t("افزودن سرنخ", "Add a lead") }} />}
          </section>
        </div>

        <aside className="re2-side">
          <section className="v2-card re2-card">
            <header><h2><Sparkles size={18} aria-hidden="true" />{t("دستیار هوش مصنوعی املاک", "Real estate AI assistant")}</h2></header>
            <p className="v2-sub">{t("مشاور تخصصی معاملات ملکی شما", "Your property deals advisor")}</p>
            <ul className="re2-tools">{tools.map((x) => (
              <li key={x.title}><Link href={chat(x.p)}><i aria-hidden="true"><x.icon size={18} /></i><span><b>{x.title}</b><small>{x.body}</small></span></Link></li>
            ))}</ul>
            <p className="v2-note">{t("هزینهٔ پاسخ پیش از ارسال در صفحهٔ گفتگو نمایش داده می‌شود.", "The cost is shown in the chat before sending.")}</p>
          </section>

          <section className="v2-card re2-card">
            <header><h2><Megaphone size={18} aria-hidden="true" />{t("وظایف بازاریابی و فروش", "Marketing & sales tasks")}</h2></header>
            {tasks === null ? <div className="skeleton" /> : openTasks.length ? (
              <ul className="re2-check">{openTasks.map((x) => (
                <li key={x.id}><label><input type="checkbox" checked={false} disabled={busy === x.id} onChange={() => finish(x)} /><span>{x.title}</span></label></li>
              ))}</ul>
            ) : <V2Empty text={t("کار بازی ندارید.", "No open tasks.")} />}
            <Link href="/crm?tab=calendar" className="re2-more"><ListChecks size={15} aria-hidden="true" />{t("مدیریت کامل وظایف", "Manage all tasks")}</Link>
          </section>

          <section className="v2-card re2-card">
            <header><h2><CalendarClock size={18} aria-hidden="true" />{t("جلسات و پیگیری‌ها", "Meetings & follow-ups")}</h2></header>
            {views === null || tasks === null ? <div className="skeleton" /> : agenda.length ? (
              <ul className="re2-agenda">{agenda.map((a) => (
                <li key={a.id}><Link href={a.href}><i aria-hidden="true"><a.icon size={17} /></i><span><b>{a.title}</b><small>{a.sub}</small><time>{when(a.at)}</time></span></Link></li>
              ))}</ul>
            ) : <V2Empty text={t("جلسه یا پیگیری زمان‌داری ندارید.", "Nothing scheduled.")} action={{ href: "/crm?tab=viewings", label: t("ثبت بازدید", "Schedule a viewing") }} />}
            <Link href="/crm?tab=calendar" className="re2-more"><CalendarClock size={15} aria-hidden="true" />{t("تقویم و همه پیگیری‌ها", "Calendar and follow-ups")}</Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
