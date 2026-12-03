"use client";
// Real estate project showcase: search, category chips, company filter, photo cards, a full project page with
// gallery + lightbox, documents and a filterable unit table. Data: GET /api/real-estate/catalog (tenant-scoped).
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { EmptyText, FormError, Loading, useCrm } from "./live-crm-context";
import { useApp } from "./providers";
import { Icon } from "./ui";

type UnitStatus = "available" | "reserved" | "sold" | "unavailable" | "unknown";
type Unit = {
  sourceUnitKey: string; category: string | null; floor: number | null; bedrooms: number | null; bathrooms: number | null;
  area: number | null; areaUnit: string | null; priceAmount: string | null; currency: string | null;
  status: UnitStatus; listedStatus?: UnitStatus; confirmedAt: string | null; freshness: "fresh" | "stale" | "unconfirmed";
};
type Project = {
  id: string; name: string; developer: string; city: string | null; district: string | null; country: string | null;
  marketCategory: string | null; description: string | null; images: string[]; documents?: { name: string; url: string }[];
  constructionStatus: string | null; deliveryDate: string | null; lastSyncedAt: string | null; units: Unit[];
};

const CAT: Record<string, [string, string]> = { off_plan: ["پیش‌فروش", "Off-plan"], new_build: ["نوساز / آماده", "New-build"], resale: ["دست دوم", "Resale"], rental: ["اجاره", "Rental"] };
const BUILD: Record<string, [string, string]> = { planned: ["برنامه‌ریزی", "Planned"], under_construction: ["در حال ساخت", "Under construction"], ready: ["آماده تحویل", "Ready"], completed: ["تکمیل‌شده", "Completed"] };
const ST: Record<UnitStatus, [string, string]> = { available: ["موجود", "Available"], reserved: ["رزرو", "Reserved"], sold: ["فروخته‌شده", "Sold"], unavailable: ["ناموجود", "Unavailable"], unknown: ["استعلام", "Ask"] };

/** What we can honestly say about a unit: live status when fresh, otherwise the price-list status with its date. */
function shownStatus(u: Unit): UnitStatus { return u.status !== "unknown" ? u.status : (u.listedStatus ?? "unknown"); }

export function ShowcaseView() {
  const { lang } = useCrm();
  const fa = lang === "fa";
  const { tl } = useApp();
  const t = tl;
  const loc = fa ? "fa-IR" : lang || "en";
  const nf = useMemo(() => new Intl.NumberFormat(loc), [loc]);
  const df = (iso: string | null) => (iso ? new Intl.DateTimeFormat(loc, { dateStyle: "medium" }).format(new Date(iso)) : "—");
  const [data, setData] = useState<{ projects?: Project[]; off?: boolean; error?: string }>({});
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [company, setCompany] = useState("");
  const [beds, setBeds] = useState("");
  const [onlyAvail, setOnlyAvail] = useState(false);
  const [sort, setSort] = useState<"name" | "price_asc" | "price_desc">("name");
  // The open project lives in the URL (?project=<id>) so it is a real page: shareable, and the back button returns.
  const [openId, setOpenId] = useState<string | null>(() => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("project")));
  useEffect(() => {
    const pop = () => setOpenId(new URLSearchParams(window.location.search).get("project"));
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  const go = (id: string | null) => {
    const u = new URL(window.location.href);
    if (id) u.searchParams.set("project", id); else u.searchParams.delete("project");
    if (id) window.history.pushState({ sc: 1 }, "", u); else window.history.replaceState(null, "", u);
    setOpenId(id);
    window.scrollTo({ top: 0 });
  };
  const open = openId ? (data.projects ?? []).find((p) => p.id === openId) ?? null : null;

  useEffect(() => {
    fetch("/api/real-estate/catalog", { cache: "no-store" }).then(async (r) => {
      if (r.status === 404) return setData({ off: true });
      if (!r.ok) return setData({ error: String(r.status) });
      setData({ projects: (await r.json()).projects });
    }).catch((e: Error) => setData({ error: e.message }));
  }, []);

  const companies = useMemo(() => [...new Set((data.projects ?? []).map((p) => p.developer))].sort(), [data.projects]);
  const fromPrice = (p: Project) => {
    const prices = p.units.filter((u) => shownStatus(u) === "available" && u.priceAmount).map((u) => Number(u.priceAmount));
    return prices.length ? { v: Math.min(...prices), cur: p.units.find((u) => u.currency)?.currency ?? "" } : null;
  };
  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    const out = (data.projects ?? []).filter((p) =>
      (!cat || p.marketCategory === cat) && (!company || p.developer === company) &&
      (!term || [p.name, p.developer, p.city, p.district, p.description].some((x) => (x ?? "").toLowerCase().includes(term))) &&
      (!beds || p.units.some((u) => String(u.bedrooms) === beds || (beds === "4" && (u.bedrooms ?? 0) >= 4))) &&
      (!onlyAvail || p.units.some((u) => shownStatus(u) === "available")));
    const price = (p: Project) => fromPrice(p)?.v ?? Infinity;
    return out.sort((a, b) => sort === "name" ? a.name.localeCompare(b.name) : sort === "price_asc" ? price(a) - price(b) : (price(b) === Infinity ? -1 : price(b)) - (price(a) === Infinity ? -1 : price(a)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.projects, q, cat, company, beds, onlyAvail, sort]);

  if (data.off) return <section className="panel re-off"><strong>{t("کاتالوگ پروژه‌ها برای این کسب‌وکار فعال نیست.", "The project catalog is not enabled for this business.")}</strong></section>;
  if (data.error) return <FormError text={data.error} />;
  if (!data.projects) return <Loading />;

  if (open) return <ProjectPage p={open} onClose={() => (window.history.state?.sc ? window.history.back() : go(null))} fa={fa} t={t} nf={nf} df={df} />;

  return (
    <div className="sc">
      <header className="sc-hero">
        <div>
          <small>{t("ویترین پروژه‌ها", "Project showcase")}</small>
          <h2>{t(`${nf.format(data.projects.length)} پروژه از ${nf.format(companies.length)} سازنده`, `${nf.format(data.projects.length)} projects from ${nf.format(companies.length)} developers`)}</h2>
          <p>{t("پروژه را پیدا کنید، عکس‌ها و لیست قیمت را ببینید و واحد مناسب را به مشتری پیشنهاد دهید.", "Find a project, browse photos and price lists, and offer the right unit to your client.")}</p>
        </div>
        <input className="sc-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("جستجوی پروژه، شرکت یا منطقه…", "Search project, developer or area…")} />
      </header>

      <div className="pm-stats">
        {([
          ["Building2", data.projects.length, t("کل پروژه‌ها", "All projects")],
          ["House", data.projects.reduce((n, p) => n + p.units.filter((u) => shownStatus(u) === "available").length, 0), t("واحد موجود", "Available units")],
          ["Hammer", data.projects.filter((p) => p.constructionStatus === "under_construction" || p.marketCategory === "off_plan").length, t("در حال ساخت / پیش‌فروش", "Under construction / off-plan")],
          ["Users", companies.length, t("سازنده‌ها", "Developers")],
        ] as const).map(([icon, n, label]) => (
          <div key={label} className="pm-stat"><Icon name={icon} size={22} /><strong>{nf.format(n)}</strong><span>{label}</span></div>
        ))}
      </div>

      <div className="sc-filters">
        <div className="sc-chips" role="tablist">
          <button type="button" className={!cat ? "on" : ""} onClick={() => setCat("")}>{t("همه", "All")}</button>
          {Object.entries(CAT).map(([k, [a, b]]) => (
            <button type="button" key={k} className={cat === k ? "on" : ""} onClick={() => setCat(cat === k ? "" : k)}>{fa ? a : b}</button>
          ))}
        </div>
        <select value={company} onChange={(e) => setCompany(e.target.value)} aria-label={t("شرکت سازنده", "Developer")}>
          <option value="">{t("همهٔ سازنده‌ها", "All developers")}</option>
          {companies.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={beds} onChange={(e) => setBeds(e.target.value)} aria-label={t("تعداد خواب", "Bedrooms")}>
          <option value="">{t("همهٔ واحدها", "Any size")}</option>
          <option value="0">{t("استودیو", "Studio")}</option>
          <option value="1">{t("۱ خواب", "1 bed")}</option><option value="2">{t("۲ خواب", "2 beds")}</option>
          <option value="3">{t("۳ خواب", "3 beds")}</option><option value="4">{t("۴ خواب و بیشتر", "4+ beds")}</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label={t("مرتب‌سازی", "Sort")}>
          <option value="name">{t("نام پروژه", "Name")}</option>
          <option value="price_asc">{t("ارزان‌ترین", "Lowest price")}</option>
          <option value="price_desc">{t("گران‌ترین", "Highest price")}</option>
        </select>
        <label className="sc-toggle"><input type="checkbox" checked={onlyAvail} onChange={(e) => setOnlyAvail(e.target.checked)} /> {t("فقط با واحد موجود", "With available units")}</label>
      </div>

      {!list.length ? <EmptyText text={data.projects.length ? t("پروژه‌ای با این فیلترها پیدا نشد.", "No projects match these filters.") : t("هنوز پروژه‌ای منتشر نشده است.", "No projects published yet.")} /> : (
        <div className="sc-grid">
          {list.map((p) => {
            const avail = p.units.filter((u) => shownStatus(u) === "available").length;
            const sold = p.units.length > 0 && p.units.every((u) => shownStatus(u) === "sold");
            const fp = fromPrice(p);
            return (
              <button type="button" key={p.id} className="sc-card" onClick={() => go(p.id)}>
                <div className="sc-cover">
                  {p.images[0] ? <img src={p.images[0]} alt={p.name} loading="lazy" /> : <div className="sc-noimg">{p.name.slice(0, 1)}</div>}
                  {p.marketCategory && <span className="sc-badge">{CAT[p.marketCategory]?.[fa ? 0 : 1]}</span>}
                  {sold && <span className="sc-badge sc-sold">{t("تمام واحدها فروخته شده", "All sold")}</span>}
                  {p.images.length > 1 && <span className="sc-count">{nf.format(p.images.length)} 📷</span>}
                </div>
                <div className="sc-body">
                  <small>{p.developer}</small>
                  <strong>{p.name}</strong>
                  <span className="sc-meta">{[p.district, p.city].filter(Boolean).join("، ") || "—"}</span>
                  <div className="sc-foot">
                    <span>{fp ? t(`از ${nf.format(fp.v)} ${fp.cur}`, `From ${nf.format(fp.v)} ${fp.cur}`) : t("قیمت: استعلام", "Price on request")}</span>
                    {p.units.length > 0 && <span className={avail ? "sc-ok" : ""}>{t(`${nf.format(avail)} واحد موجود`, `${nf.format(avail)} available`)}</span>}
                  </div>
                  <span className="sc-cta"><Icon name="Eye" size={14} />{t("مشاهده پروژه", "View project")}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ProjectPage({ p, onClose, fa, t, nf, df }: { p: Project; onClose: () => void; fa: boolean; t: (a: string, b: string) => string; nf: Intl.NumberFormat; df: (s: string | null) => string }) {
  const [img, setImg] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [st, setSt] = useState<"" | UnitStatus>("");
  const [beds, setBeds] = useState("");
  const [adopt, setAdopt] = useState<"" | "busy" | "done" | "error">("");
  async function addToMine() {
    setAdopt("busy");
    const r = await fetch("/api/real-estate/catalog/adopt", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ projectId: p.id }) }).catch(() => null);
    setAdopt(r?.ok ? "done" : "error");
  }
  useEffect(() => {
    const k =(e: KeyboardEvent) => {
      if (e.key === "Escape" && zoom) setZoom(false);
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") setImg((i) => (i + (e.key === "ArrowRight" ? 1 : -1) + p.images.length) % Math.max(1, p.images.length));
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [zoom, onClose, p.images.length]);
  const units = p.units.filter((u) => (!st || shownStatus(u) === st) && (!beds || String(u.bedrooms) === beds));
  const counts = p.units.reduce<Record<string, number>>((m, u) => { const s = shownStatus(u); m[s] = (m[s] ?? 0) + 1; return m; }, {});
  const bedOpts = [...new Set(p.units.map((u) => u.bedrooms).filter((b): b is number => b !== null))].sort((a, b) => a - b);
  const listDate = p.units.find((u) => u.confirmedAt)?.confirmedAt ?? null;
  return (
    <article className="sc-detail" aria-label={p.name}>
      <div className="sc-page-inner">
        <button type="button" className="sc-back" onClick={onClose}>{t("→ بازگشت به پروژه‌ها", "← Back to projects")}</button>
        {p.images.length > 0 && (
          <div className="sc-gallery">
            <button type="button" className="sc-main" onClick={() => setZoom(true)}><img src={p.images[img]} alt={`${p.name} ${img + 1}`} /></button>
            {p.images.length > 1 && (
              <div className="sc-thumbs">
                {p.images.map((src, i) => (
                  <button type="button" key={src} className={i === img ? "on" : ""} onClick={() => setImg(i)}><img src={src} alt="" loading="lazy" /></button>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="sc-head">
          <small>{p.developer}</small>
          <h2>{p.name}</h2>
          <div className="sc-tags">
            {p.marketCategory && <span>{CAT[p.marketCategory]?.[fa ? 0 : 1]}</span>}
            {p.constructionStatus && <span>{BUILD[p.constructionStatus]?.[fa ? 0 : 1]}</span>}
            {(p.district || p.city) && <span>📍 {[p.district, p.city].filter(Boolean).join("، ")}</span>}
            {p.deliveryDate && <span>{t("تحویل: ", "Delivery: ")}{df(p.deliveryDate)}</span>}
          </div>
          <div className="sc-adopt">
            <button type="button" className="btn primary" disabled={adopt === "busy"} onClick={() => void addToMine()}>
              {adopt === "done" ? t("✓ در ملک‌های شما است", "✓ In your properties") : t("افزودن به ملک‌های من", "Add to my properties")}
            </button>
            {adopt === "done" && <a href="/crm?tab=properties">{t("مشاهده در ملک‌ها و انتشار در صفحهٔ مشاور ←", "Open in Properties and publish →")}</a>}
            {adopt === "error" && <span className="sc-err">{t("افزودن انجام نشد. دوباره تلاش کنید.", "Could not add. Try again.")}</span>}
          </div>
        </div>
        {p.description && <p className="sc-desc">{p.description}</p>}
        {!!p.documents?.length && (
          <section className="sc-docs">
            <h3>{t("فایل‌های پروژه", "Project files")}</h3>
            {p.documents.map((d) => <a key={d.url} href={d.url} target="_blank" rel="noreferrer">📄 {d.name}</a>)}
          </section>
        )}
        {p.units.length > 0 && (
          <section className="sc-units">
            <div className="sc-units-head">
              <h3>{t("واحدها", "Units")}</h3>
              <div className="sc-chips">
                <button type="button" className={!st ? "on" : ""} onClick={() => setSt("")}>{t("همه", "All")} ({nf.format(p.units.length)})</button>
                {(["available", "reserved", "sold"] as UnitStatus[]).filter((s) => counts[s]).map((s) => (
                  <button type="button" key={s} className={st === s ? "on" : ""} onClick={() => setSt(st === s ? "" : s)}>{ST[s][fa ? 0 : 1]} ({nf.format(counts[s])})</button>
                ))}
              </div>
              {bedOpts.length > 1 && (
                <select value={beds} onChange={(e) => setBeds(e.target.value)} aria-label={t("تعداد خواب", "Bedrooms")}>
                  <option value="">{t("همهٔ اندازه‌ها", "All sizes")}</option>
                  {bedOpts.map((b) => <option key={b} value={b}>{b === 0 ? t("استودیو", "Studio") : t(`${nf.format(b)} خواب`, `${b} bed`)}</option>)}
                </select>
              )}
            </div>
            {listDate && <p className="muted">{t(`وضعیت واحدها طبق لیست قیمت سازنده، تاریخ ${df(listDate)}. قبل از پیشنهاد قطعی، موجود بودن را با سازنده تأیید کنید.`, `Unit status per the developer's price list of ${df(listDate)}. Confirm availability with the developer before a firm offer.`)}</p>}
            <div className="re-table">
              <table>
                <thead><tr><th>{t("واحد", "Unit")}</th><th>{t("خواب", "Beds")}</th><th>{t("طبقه", "Floor")}</th><th>{t("متراژ", "Area")}</th><th>{t("قیمت", "Price")}</th><th>{t("وضعیت", "Status")}</th></tr></thead>
                <tbody>
                  {units.map((u) => {
                    const s = shownStatus(u);
                    return (
                      <tr key={u.sourceUnitKey} className={s === "sold" ? "sc-row-sold" : ""}>
                        <td>{u.sourceUnitKey}</td>
                        <td>{u.bedrooms === null ? "—" : u.bedrooms === 0 ? t("استودیو", "Studio") : nf.format(u.bedrooms)}</td>
                        <td>{u.floor === null ? "—" : nf.format(u.floor)}</td>
                        <td>{u.area === null ? "—" : `${nf.format(u.area)} m²`}</td>
                        <td>{u.priceAmount === null || s === "sold" ? "—" : `${nf.format(Number(u.priceAmount))} ${u.currency ?? ""}`}</td>
                        <td><span className={`sc-st sc-st-${s}`}>{ST[s][fa ? 0 : 1]}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
      {/* Lightbox goes to <body>: CRM panels use transforms/overflow that would clip a fixed overlay. */}
      {zoom && p.images[img] && createPortal(
        <button type="button" className="sc-lightbox" onClick={() => setZoom(false)} aria-label={t("بستن", "Close")}><img src={p.images[img]} alt={p.name} /></button>,
        document.body,
      )}
    </article>
  );
}
