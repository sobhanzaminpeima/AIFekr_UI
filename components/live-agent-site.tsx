"use client";
// Real Estate OS public pages: the agent site (/agent/{slug}) and an opaque share link (/s/{token}).
// Data from /api/public/real-estate/*; only allowlisted listing fields, never the street address.
// The enquiry form asks for explicit contact consent and offers marketing as a separate, unticked choice.
import { useEffect, useState } from "react";
import { useApp } from "./providers";
import { Button, Icon } from "./ui";

type Agent = { slug: string; displayName: string; bio: string | null; phone: string | null; email: string | null; policyVersion: string };
type Listing = { id: string; title: string; listingType: string; propertyType: string; price: string | null; currency: string; city: string | null; bedrooms: number | null; bathrooms: number | null; areaSqm: number | null; description: string | null; images: string[] };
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

function ListingDetail({ l }: { l: Listing }) {
  const { fa, tl } = useApp();
  const money = useMoney();
  const label = LISTING[l.listingType];
  return (
    <>
      {l.images.length > 0 && (
        <div className="listing-gallery">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {l.images.map((url, i) => <img key={url} src={url} alt={`${l.title} ${i + 1}`} />)}
        </div>
      )}
      {label && <span className="link-badge">{fa ? label[0] : label[1]}</span>}
      <h1><bdi>{l.title}</bdi></h1>
      {l.city && <p className="link-sub"><Icon name="MapPin" size={15} /> <bdi>{l.city}</bdi></p>}
      <div className="listing-price">{money(l)}</div>
      <div className="listing-facts">
        {l.bedrooms != null && <span>{l.bedrooms} {tl("خواب", "bedrooms")}</span>}
        {l.bathrooms != null && <span>{l.bathrooms} {tl("سرویس", "bathrooms")}</span>}
        {l.areaSqm != null && <span>{l.areaSqm} {tl("متر", "sqm")}</span>}
      </div>
      {l.description && <p><bdi>{l.description}</bdi></p>}
    </>
  );
}

function AgentCard({ agent }: { agent: Agent }) {
  return (
    <div className="ag-card">
      <span className="avatar">{agent.displayName.slice(0, 1)}</span>
      <div>
        <strong>{agent.displayName}</strong>
        {agent.bio && <p className="muted">{agent.bio}</p>}
        <p className="ag-contact" dir="ltr">
          {agent.phone && <a href={`tel:${agent.phone}`}>{agent.phone}</a>}
          {agent.email && <a href={`mailto:${agent.email}`}>{agent.email}</a>}
        </p>
      </div>
    </div>
  );
}

const Missing = ({ text }: { text: string }) => <div className="link-page link-center"><p>{text}</p></div>;

export function LiveAgentSite({ slug }: { slug: string }) {
  const { tl } = useApp();
  const money = useMoney();
  const [data, setData] = useState<{ agent: Agent; properties: Listing[] } | null | undefined>();
  const [pick, setPick] = useState<Listing | null>(null);
  useEffect(() => {
    fetch(`/api/public/real-estate/site/${encodeURIComponent(slug)}`, { cache: "no-store" }).then(async (r) => setData(r.ok ? await r.json() : null)).catch(() => setData(null));
  }, [slug]);
  if (data === undefined) return <div className="link-page link-center"><p role="status">{tl("در حال بارگذاری…", "Loading…")}</p></div>;
  if (!data) return <Missing text={tl("این صفحه پیدا نشد.", "This page was not found.")} />;
  return (
    <div className="link-page">
      <main className="listing" id="main">
        <div className="listing-body">
          <AgentCard agent={data.agent} />
          {pick ? (
            <>
              <button type="button" className="btn" onClick={() => setPick(null)}>{tl("← همهٔ ملک‌ها", "← All properties")}</button>
              <ListingDetail l={pick} />
              <EnquiryForm agent={data.agent} target={{ slug, propertyId: pick.id }} />
            </>
          ) : (
            <>
              <h2>{tl("ملک‌های موجود", "Available properties")}</h2>
              {!data.properties.length && <p className="muted">{tl("فعلاً ملکی منتشر نشده است.", "No properties are published yet.")}</p>}
              <div className="ag-grid">
                {data.properties.map((l) => (
                  <button type="button" key={l.id} className="ag-tile" onClick={() => { setPick(l); window.scrollTo({ top: 0 }); }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {l.images[0] ? <img src={l.images[0]} alt="" /> : <span className="ag-noimg"><Icon name="House" size={28} /></span>}
                    <strong><bdi>{l.title}</bdi></strong>
                    <small className="muted">{[l.city, l.bedrooms != null ? `${l.bedrooms} ${tl("خواب", "bd")}` : null].filter(Boolean).join(" · ")}</small>
                    <span>{money(l)}</span>
                  </button>
                ))}
              </div>
              <EnquiryForm agent={data.agent} target={{ slug }} />
            </>
          )}
        </div>
      </main>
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
    <div className="link-page">
      <main className="listing" id="main">
        <div className="listing-body">
          <ListingDetail l={data.property} />
          <AgentCard agent={data.agent} />
          <EnquiryForm agent={data.agent} target={{ token }} />
        </div>
      </main>
    </div>
  );
}
