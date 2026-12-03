"use client";
// Real Estate OS public pages: the agent site (/agent/{slug}) and an opaque share link (/s/{token}).
// Data from /api/public/real-estate/*; only allowlisted listing fields, never the street address.
// The enquiry form asks for explicit contact consent and offers marketing as a separate, unticked choice.
import { useEffect, useMemo, useState } from "react";
import { useApp } from "./providers";
import { Button, Icon } from "./ui";

type Agent = { slug: string; displayName: string; bio: string | null; phone: string | null; email: string | null; policyVersion: string };
type CatUnit = { key: string; category: string | null; floor: number | null; bedrooms: number | null; area: number | null; price: string | null; currency: string | null; status: string };
type Catalog = { developer: string; marketCategory: string | null; constructionStatus: string | null; deliveryDate: string | null; listedAt: string | null; documents: { name: string; url: string }[]; units: CatUnit[] };
type Listing = { id: string; title: string; listingType: string; propertyType: string; price: string | null; currency: string; city: string | null; bedrooms: number | null; bathrooms: number | null; areaSqm: number | null; description: string | null; images: string[]; marketCategory?: string | null; catalog?: Catalog | null };
const CATEGORY: Record<string, [string, string]> = { off_plan: ["پیش‌فروش", "Off-plan"], new_build: ["نوساز / آماده", "New-build"], resale: ["دست دوم", "Resale"], rental: ["اجاره", "Rental"] };
const UNIT_STATUS: Record<string, [string, string]> = { available: ["موجود", "Available"], reserved: ["رزرو", "Reserved"], sold: ["فروخته‌شده", "Sold"], unavailable: ["ناموجود", "Unavailable"], unknown: ["استعلام", "Ask"] };
const LISTING: Record<string, [string, string]> = { buy: ["خرید", "For purchase"], sell: ["فروش", "For sale"], rent: ["اجاره", "For rent"], short_term_rent: ["اجاره روزانه", "Short-term rental"] };
const ERRORS: Record<string, [string, string]> = {
  name_required: ["نام را وارد کنید.", "Please enter your name."],
  contact_required: ["شماره تماس یا ایمیل لازم است.", "A phone number or email is required."],
  invalid_phone: ["شماره تماس معتبر نیست.", "The phone number is not valid."],
  invalid_email: ["ایمیل معتبر نیست.", "The email is not valid."],
  consent_required: ["برای ارسال، اجازهٔ تماس را تأیید کنید.", "Please confirm we may contact you."],
  policy_outdated: ["متن رضایت تغییر کرده؛ صفحه را تازه کنید.", "The consent text changed; please refresh."],
  rate_limited: ["درخواست‌های زیادی فرستاده شد؛ کمی بعد دوباره تلاش کنید.", "Too many requests; please try again later."],
};

function useMoney() {
  const { fa } = useApp();
  return (l: Listing) => (l.price === null ? (fa ? "قیمت: استعلام" : "Price on request") : `${new Intl.NumberFormat(fa ? "fa-IR" : "en").format(Number(l.price))} ${l.currency}`);
}

function EnquiryForm({ agent, target }: { agent: Agent; target: { slug: string; propertyId?: string } | { token: string } }) {
  const { fa, tl } = useApp();
  const [f, setF] = useState({ name: "", phone: "", email: "", message: "", consentInquiry: false, consentMarketing: false, website: "" });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/public/real-estate/lead", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...target, ...f, policyVersion: agent.policyVersion }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw Error(ERRORS[j.code]?.[fa ? 0 : 1] ?? tl("ارسال انجام نشد.", "Could not send."));
      setSent(true);
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  if (sent) return <div className="form-done" role="status"><Icon name="CircleCheck" size={30} /><strong>{tl(`درخواست شما برای ${agent.displayName} ثبت شد.`, `Your request was sent to ${agent.displayName}.`)}</strong></div>;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((s) => ({ ...s, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));
  return (
    <form onSubmit={submit} noValidate>
      <h2>{tl("درخواست اطلاعات یا بازدید", "Ask for details or a viewing")}</h2>
      <div className="tool-field"><label htmlFor="ag-name">{tl("نام", "Name")}</label><input id="ag-name" autoComplete="name" value={f.name} onChange={set("name")} required /></div>
      <div className="tool-field"><label htmlFor="ag-phone">{tl("شماره تماس", "Phone number")}</label><input id="ag-phone" type="tel" autoComplete="tel" dir="ltr" value={f.phone} onChange={set("phone")} /></div>
      <div className="tool-field"><label htmlFor="ag-email">{tl("ایمیل (اختیاری)", "Email (optional)")}</label><input id="ag-email" type="email" autoComplete="email" dir="ltr" value={f.email} onChange={set("email")} /></div>
      <div className="tool-field"><label htmlFor="ag-msg">{tl("پیام (اختیاری)", "Message (optional)")}</label><textarea id="ag-msg" rows={2} value={f.message} onChange={set("message")} /></div>
      {/* Honeypot: hidden from people and assistive tech. */}
      <input className="ag-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={set("website")} name="website" />
      <label className="ag-consent"><input type="checkbox" checked={f.consentInquiry} onChange={set("consentInquiry")} /> <span>{tl(`اجازه می‌دهم ${agent.displayName} دربارهٔ همین درخواست با من تماس بگیرد.`, `I agree that ${agent.displayName} may contact me about this request.`)}</span></label>
      <label className="ag-consent"><input type="checkbox" checked={f.consentMarketing} onChange={set("consentMarketing")} /> <span>{tl("(اختیاری) پیشنهادهای ملک جدید هم برایم بفرستید.", "(Optional) Also send me new property offers.")}</span></label>
      {error && <p role="alert">{error}</p>}
      <Button type="submit" variant="primary" className="full" disabled={busy || !f.consentInquiry}>{busy ? tl("در حال ارسال…", "Sending…") : tl("ارسال درخواست", "Send request")}</Button>
    </form>
  );
}

const catOf = (l: Listing) => l.marketCategory ?? l.catalog?.marketCategory ?? null;

function Gallery({ l }: { l: Listing }) {
  const [i, setI] = useState(0);
  if (!l.images.length) return null;
  return (
    <div className="agl-gallery">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="agl-main" src={l.images[i]} alt={`${l.title} ${i + 1}`} />
      {l.images.length > 1 && (
        <div className="agl-thumbs">
          {l.images.map((url, k) => (
            <button type="button" key={url} className={k === i ? "on" : ""} onClick={() => setI(k)} aria-label={`${k + 1}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function PriceList({ c }: { c: Catalog }) {
  const { fa, tl } = useApp();
  const nf = new Intl.NumberFormat(fa ? "fa-IR" : "en");
  const [st, setSt] = useState("");
  const [beds, setBeds] = useState("");
  const counts = c.units.reduce<Record<string, number>>((m, u) => ((m[u.status] = (m[u.status] ?? 0) + 1), m), {});
  const bedOpts = [...new Set(c.units.map((u) => u.bedrooms).filter((b): b is number => b !== null))].sort((a, b) => a - b);
  const rows = c.units.filter((u) => (!st || u.status === st) && (!beds || String(u.bedrooms) === beds));
  const date = c.listedAt ? new Intl.DateTimeFormat(fa ? "fa-IR" : "en", { dateStyle: "medium" }).format(new Date(c.listedAt)) : null;
  return (
    <section className="agl-section">
      <div className="agl-section-head">
        <h2>{tl("لیست قیمت واحدها", "Unit price list")} <small>({nf.format(c.units.length)})</small></h2>
        <div className="agl-chips">
          <button type="button" className={!st ? "on" : ""} onClick={() => setSt("")}>{tl("همه", "All")}</button>
          {["available", "reserved", "sold"].filter((s) => counts[s]).map((s) => (
            <button type="button" key={s} className={st === s ? "on" : ""} onClick={() => setSt(st === s ? "" : s)}>{UNIT_STATUS[s][fa ? 0 : 1]} ({nf.format(counts[s])})</button>
          ))}
          {bedOpts.length > 1 && (
            <select value={beds} onChange={(e) => setBeds(e.target.value)} aria-label={tl("تعداد خواب", "Bedrooms")}>
              <option value="">{tl("همهٔ اندازه‌ها", "All sizes")}</option>
              {bedOpts.map((b) => <option key={b} value={b}>{b === 0 ? tl("استودیو", "Studio") : `${nf.format(b)} ${tl("خواب", "bed")}`}</option>)}
            </select>
          )}
        </div>
      </div>
      {date && <p className="agl-note">{tl(`طبق لیست قیمت سازنده، ${date}. موجود بودن را پیش از تصمیم با ما تأیید کنید.`, `Per the developer's price list of ${date}. Please confirm availability with us before deciding.`)}</p>}
      <div className="agl-table"><table>
        <thead><tr><th>{tl("واحد", "Unit")}</th><th>{tl("خواب", "Beds")}</th><th>{tl("طبقه", "Floor")}</th><th>{tl("متراژ", "Area")}</th><th>{tl("قیمت", "Price")}</th><th>{tl("وضعیت", "Status")}</th></tr></thead>
        <tbody>{rows.map((u) => (
          <tr key={u.key} className={u.status === "sold" ? "sold" : ""}>
            <td dir="ltr">{u.key}</td>
            <td>{u.bedrooms === null ? "—" : u.bedrooms === 0 ? tl("استودیو", "Studio") : nf.format(u.bedrooms)}</td>
            <td>{u.floor === null ? "—" : nf.format(u.floor)}</td>
            <td>{u.area === null ? "—" : `${nf.format(u.area)} m²`}</td>
            <td>{u.price === null ? "—" : `${nf.format(Number(u.price))} ${u.currency ?? ""}`}</td>
            <td><span className={`agl-st agl-st-${u.status}`}>{(UNIT_STATUS[u.status] ?? UNIT_STATUS.unknown)[fa ? 0 : 1]}</span></td>
          </tr>
        ))}</tbody>
      </table></div>
    </section>
  );
}

function ListingDetail({ l }: { l: Listing }) {
  const { fa, tl } = useApp();
  const money = useMoney();
  const label = LISTING[l.listingType];
  const cat = catOf(l);
  return (
    <article className="agl-detail">
      <Gallery l={l} />
      <div className="agl-section agl-head">
        <div className="agl-tags">
          {cat && CATEGORY[cat] && <span>{CATEGORY[cat][fa ? 0 : 1]}</span>}
          {label && <span>{fa ? label[0] : label[1]}</span>}
          {l.catalog?.deliveryDate && <span>{tl("تحویل: ", "Delivery: ")}{new Intl.DateTimeFormat(fa ? "fa-IR" : "en", { year: "numeric", month: "long" }).format(new Date(l.catalog.deliveryDate))}</span>}
        </div>
        <h1><bdi>{l.title}</bdi></h1>
        {l.city && <p className="agl-loc"><Icon name="MapPin" size={15} /> <bdi>{l.city}</bdi></p>}
        <div className="agl-price">{l.price === null ? tl("قیمت: استعلام", "Price on request") : `${tl("از ", "From ")}${money(l)}`}</div>
        <div className="agl-facts">
          {l.bedrooms != null && <span><Icon name="BedDouble" size={16} /> {l.bedrooms} {tl("خواب", "bedrooms")}</span>}
          {l.bathrooms != null && <span><Icon name="Bath" size={16} /> {l.bathrooms} {tl("سرویس", "bathrooms")}</span>}
          {l.areaSqm != null && <span><Icon name="Ruler" size={16} /> {l.areaSqm} {tl("متر", "m²")}</span>}
        </div>
      </div>
      {l.description && <div className="agl-section"><p className="agl-desc"><bdi>{l.description}</bdi></p></div>}
      {!!l.catalog?.documents.length && (
        <section className="agl-section">
          <h2>{tl("فایل‌های پروژه", "Project files")}</h2>
          <div className="agl-docs">{l.catalog.documents.map((d) => <a key={d.url} href={d.url} target="_blank" rel="noreferrer"><Icon name="FileText" size={16} /> {d.name}</a>)}</div>
        </section>
      )}
      {!!l.catalog?.units.length && <PriceList c={l.catalog} />}
    </article>
  );
}

function AgentHero({ agent, count, developers }: { agent: Agent; count: number; developers: number }) {
  const { fa, tl } = useApp();
  const nf = new Intl.NumberFormat(fa ? "fa-IR" : "en");
  const wa = agent.phone ? agent.phone.replace(/[^\d]/g, "") : "";
  return (
    <section className="agl-hero">
      <div className="agl-hero-id">
        <span className="agl-avatar">{agent.displayName.slice(0, 1)}</span>
        <div>
          <small>{tl("مشاور املاک", "Real estate advisor")}</small>
          <h1><bdi>{agent.displayName}</bdi></h1>
          {agent.bio && <p><bdi>{agent.bio}</bdi></p>}
        </div>
      </div>
      <div className="agl-hero-stats">
        <div><strong>{nf.format(count)}</strong><span>{tl("ملک و پروژه", "listings")}</span></div>
        {developers > 0 && <div><strong>{nf.format(developers)}</strong><span>{tl("سازنده", "developers")}</span></div>}
      </div>
      <div className="agl-hero-cta">
        {agent.phone && <a className="agl-btn primary" href={`tel:${agent.phone}`}><Icon name="Phone" size={16} /> {tl("تماس", "Call")}</a>}
        {wa.length >= 8 && <a className="agl-btn" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer"><Icon name="MessageCircle" size={16} /> WhatsApp</a>}
        {agent.email && <a className="agl-btn" href={`mailto:${agent.email}`}><Icon name="Mail" size={16} /> {tl("ایمیل", "Email")}</a>}
        <a className="agl-btn" href="#enquiry">{tl("درخواست مشاوره", "Ask for advice")}</a>
      </div>
    </section>
  );
}

function TopBar({ agent, onHome }: { agent: Agent; onHome?: () => void }) {
  const { tl } = useApp();
  return (
    <header className="agl-bar">
      <button type="button" className="agl-brand" onClick={onHome}><span className="agl-avatar sm">{agent.displayName.slice(0, 1)}</span><bdi>{agent.displayName}</bdi></button>
      <nav>
        {onHome && <button type="button" onClick={onHome}>{tl("ملک‌ها", "Properties")}</button>}
        <a href="#enquiry">{tl("تماس", "Contact")}</a>
        <a href="/login" className="agl-login">{tl("ورود به AIFekr", "Sign in to AIFekr")}</a>
        {agent.phone && <a className="agl-btn primary sm" href={`tel:${agent.phone}`} dir="ltr">{agent.phone}</a>}
      </nav>
    </header>
  );
}

/** Short, honest invite for visitors who want their own AIFekr account (no pricing or promises). */
function JoinAifekr() {
  const { tl } = useApp();
  return (
    <section className="agl-section agl-join" aria-labelledby="agl-join-h">
      <div>
        <strong id="agl-join-h">{tl("این صفحه با AIFekr ساخته شده است", "This page is built with AIFekr")}</strong>
        <p>{tl("AIFekr پلتفرم هوش مصنوعی برای کسب‌وکارهاست: CRM، مدیریت املاک، صفحهٔ اختصاصی مشاور، تولید محتوا و ویدیو در یک جا. اگر شما هم مشاور یا صاحب کسب‌وکار هستید، می‌توانید حساب خودتان را بسازید.", "AIFekr is an AI platform for businesses: CRM, property management, your own agent page, content and video in one place. If you are an agent or business owner too, you can create your own account.")}</p>
      </div>
      <div className="agl-join-actions">
        <a className="agl-btn primary" href="/register">{tl("ثبت‌نام در AIFekr", "Join AIFekr")}</a>
        <a className="agl-btn" href="/login">{tl("ورود", "Sign in")}</a>
      </div>
    </section>
  );
}

const Missing = ({ text }: { text: string }) => <div className="link-page link-center"><p>{text}</p></div>;

export function LiveAgentSite({ slug }: { slug: string }) {
  const { fa, tl } = useApp();
  const money = useMoney();
  const [data, setData] = useState<{ agent: Agent; properties: Listing[] } | null | undefined>();
  const [pickId, setPickId] = useState<string | null>(() => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("p")));
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [type, setType] = useState("");
  useEffect(() => {
    fetch(`/api/public/real-estate/site/${encodeURIComponent(slug)}`, { cache: "no-store" }).then(async (r) => setData(r.ok ? await r.json() : null)).catch(() => setData(null));
  }, [slug]);
  useEffect(() => {
    const pop = () => setPickId(new URLSearchParams(window.location.search).get("p"));
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  const open = (id: string | null) => {
    const u = new URL(window.location.href);
    if (id) { u.searchParams.set("p", id); window.history.pushState({ agl: 1 }, "", u); } else { u.searchParams.delete("p"); window.history.replaceState(null, "", u); }
    setPickId(id); window.scrollTo({ top: 0 });
  };
  const back = () => (window.history.state?.agl ? window.history.back() : open(null));
  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data?.properties ?? []).filter((l) => (!cat || catOf(l) === cat) && (!type || l.listingType === type) &&
      (!term || [l.title, l.city, l.description, l.catalog?.developer].some((x) => (x ?? "").toLowerCase().includes(term))));
  }, [data, q, cat, type]);
  if (data === undefined) return <div className="link-page link-center"><p role="status">{tl("در حال بارگذاری…", "Loading…")}</p></div>;
  if (!data) return <Missing text={tl("این صفحه پیدا نشد.", "This page was not found.")} />;
  const pick = pickId ? data.properties.find((l) => l.id === pickId) ?? null : null;
  const cats = [...new Set(data.properties.map(catOf).filter((c): c is string => !!c && !!CATEGORY[c]))];
  const types = [...new Set(data.properties.map((l) => l.listingType).filter((t) => LISTING[t]))];
  const developers = new Set(data.properties.map((l) => l.catalog?.developer).filter(Boolean)).size;
  return (
    <div className="link-page agl">
      <TopBar agent={data.agent} onHome={pick ? back : undefined} />
      <main className="agl-wrap" id="main">
        {pick ? (
          <>
            <button type="button" className="agl-back" onClick={back}><Icon name={fa ? "ArrowRight" : "ArrowLeft"} size={16} /> {tl("همهٔ ملک‌ها", "All properties")}</button>
            <ListingDetail l={pick} />
            <section className="agl-section" id="enquiry"><EnquiryForm agent={data.agent} target={{ slug, propertyId: pick.id }} /></section>
          </>
        ) : (
          <>
            <AgentHero agent={data.agent} count={data.properties.length} developers={developers} />
            <section className="agl-filters" aria-label={tl("جستجو و فیلتر", "Search and filter")}>
              <label className="agl-search"><Icon name="Search" size={18} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tl("جستجوی پروژه، منطقه یا سازنده…", "Search project, area or developer…")} /></label>
              {(cats.length > 1 || types.length > 1) && (
                <div className="agl-chips">
                  <button type="button" className={!cat && !type ? "on" : ""} onClick={() => { setCat(""); setType(""); }}>{tl("همه", "All")}</button>
                  {cats.map((c) => <button type="button" key={c} className={cat === c ? "on" : ""} onClick={() => setCat(cat === c ? "" : c)}>{CATEGORY[c][fa ? 0 : 1]}</button>)}
                  {types.length > 1 && types.map((t) => <button type="button" key={t} className={type === t ? "on" : ""} onClick={() => setType(type === t ? "" : t)}>{LISTING[t][fa ? 0 : 1]}</button>)}
                </div>
              )}
            </section>
            {!data.properties.length && <p className="agl-note">{tl("فعلاً ملکی منتشر نشده است.", "No properties are published yet.")}</p>}
            {!!data.properties.length && !list.length && <p className="agl-note">{tl("ملکی با این جستجو پیدا نشد.", "No properties match this search.")}</p>}
            <div className="agl-grid">
              {list.map((l) => {
                const c = catOf(l);
                const avail = l.catalog?.units.filter((u) => u.status === "available").length;
                return (
                  <button type="button" key={l.id} className="agl-card" onClick={() => open(l.id)}>
                    <div className="agl-cover">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {l.images[0] ? <img src={l.images[0]} alt="" loading="lazy" /> : <span className="agl-noimg"><Icon name="House" size={30} /></span>}
                      {c && CATEGORY[c] && <span className="agl-badge">{CATEGORY[c][fa ? 0 : 1]}</span>}
                    </div>
                    <div className="agl-card-body">
                      {l.catalog?.developer && <small>{l.catalog.developer}</small>}
                      <strong><bdi>{l.title.replace(/ — [^—]+$/, "")}</bdi></strong>
                      <span className="agl-meta">{[l.city, l.bedrooms != null ? `${l.bedrooms} ${tl("خواب", "bd")}` : null, l.areaSqm != null ? `${l.areaSqm} m²` : null].filter(Boolean).join(" · ")}</span>
                      <div className="agl-card-foot">
                        <span>{l.price === null ? tl("قیمت: استعلام", "Price on request") : `${tl("از ", "From ")}${money(l)}`}</span>
                        {avail ? <span className="agl-ok">{tl(`${avail} واحد موجود`, `${avail} available`)}</span> : null}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            <section className="agl-section" id="enquiry"><EnquiryForm agent={data.agent} target={{ slug }} /></section>
          </>
        )}
      </main>
      <JoinAifekr />
      <footer className="agl-foot"><bdi>{data.agent.displayName}</bdi> · {tl("ساخته‌شده با AIFekr", "Made with AIFekr")}</footer>
    </div>
  );
}

export function LiveSharedListing({ token }: { token: string }) {
  const { tl } = useApp();
  const [data, setData] = useState<{ agent: Agent; property: Listing } | null | undefined>();
  useEffect(() => {
    fetch(`/api/public/real-estate/share/${encodeURIComponent(token)}`, { cache: "no-store", referrerPolicy: "no-referrer" }).then(async (r) => setData(r.ok ? await r.json() : null)).catch(() => setData(null));
  }, [token]);
  if (data === undefined) return <div className="link-page link-center"><p role="status">{tl("در حال بارگذاری…", "Loading…")}</p></div>;
  if (!data) return <Missing text={tl("این لینک منقضی شده یا دیگر در دسترس نیست.", "This link has expired or is no longer available.")} />;
  return (
    <div className="link-page agl">
      <TopBar agent={data.agent} />
      <main className="agl-wrap" id="main">
        <ListingDetail l={data.property} />
        <section className="agl-section" id="enquiry"><EnquiryForm agent={data.agent} target={{ token }} /></section>
      </main>
      <JoinAifekr />
      <footer className="agl-foot"><bdi>{data.agent.displayName}</bdi> · {tl("ساخته‌شده با AIFekr", "Made with AIFekr")}</footer>
    </div>
  );
}
