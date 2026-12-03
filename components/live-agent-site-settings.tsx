"use client";
// CRM tab "agent-site": set up the public agent page and create/revoke opaque share links.
// /api/real-estate/site and /api/real-estate/share-links (flag realestate.site, server-scoped business).
import { useCallback, useEffect, useState } from "react";
import { Button, Icon } from "./ui";
import { useApp } from "./providers";
import { FormError, Loading, useCrm } from "./live-crm-context";

type Site = { slug: string; displayName: string; bio: string | null; publicPhone: string | null; publicEmail: string | null; published: boolean };
type ListingRef = { id: string; title: string; city: string | null };
type Link = { id: string; state: "active" | "revoked" | "expired"; viewCount: number; lastViewedAt: string | null; expiresAt: string | null; createdAt: string };
const ERR: Record<string, [string, string]> = {
  invalid_slug: ["آدرس باید ۳ تا ۴۰ حرف انگلیسی کوچک، عدد یا خط تیره باشد.", "Address must be 3–40 lowercase letters, digits or dashes."],
  reserved_slug: ["این آدرس رزرو شده است.", "This address is reserved."],
  slug_taken: ["این آدرس قبلاً گرفته شده است.", "This address is already taken."],
  displayName_required: ["نام نمایشی لازم است.", "Display name is required."],
  invalid_email: ["ایمیل معتبر نیست.", "Email is not valid."],
  not_public: ["فقط ملک منتشرشده و موجود قابل اشتراک است.", "Only published, available listings can be shared."],
  site_required: ["اول صفحهٔ مشاور را ذخیره کنید.", "Save your agent page first."],
};

export function AgentSiteView() {
  const { lang } = useCrm();
  const fa = lang === "fa";
  const { tl: t } = useApp();
  const [state, setState] = useState<{ off?: boolean; error?: string; listings?: ListingRef[] }>({});
  const [form, setForm] = useState<Site>({ slug: "", displayName: "", bio: "", publicPhone: "", publicEmail: "", published: false });
  const [saved, setSaved] = useState<Site | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [prop, setProp] = useState("");
  const [days, setDays] = useState("30");
  const [links, setLinks] = useState<Link[]>([]);
  const [fresh, setFresh] = useState<string | null>(null);
  const errText = (code: string) => ERR[code]?.[fa ? 0 : 1] ?? code;
  const [catalog, setCatalog] = useState<{ id: string; name: string; developer: string; city: string | null; district: string | null; images: string[] }[] | null>(null);
  const [catQ, setCatQ] = useState("");
  const [catDev, setCatDev] = useState("");
  const [catPick, setCatPick] = useState<Set<string>>(new Set());

  const loadSite = useCallback(() => {
    fetch("/api/real-estate/site", { cache: "no-store" }).then(async (r) => {
      if (r.status === 404) return setState({ off: true });
      if (!r.ok) return setState({ error: String(r.status) });
      const j = await r.json();
      if (j.site) { setSaved(j.site); setForm({ ...j.site, bio: j.site.bio ?? "", publicPhone: j.site.publicPhone ?? "", publicEmail: j.site.publicEmail ?? "" }); }
      setState({ listings: j.listings });
    }).catch((e: Error) => setState({ error: e.message }));
  }, []);
  useEffect(loadSite, [loadSite]);
  // Developer catalog is optional (its own flag); hidden when off.
  useEffect(() => {
    fetch("/api/real-estate/catalog", { cache: "no-store" }).then(async (r) => setCatalog(r.ok ? (await r.json()).projects : null)).catch(() => setCatalog(null));
  }, []);

  /** Copies the picked catalog projects into Properties; they then show on the agent page and can be shared. */
  async function addFromCatalog() {
    setBusy(true); setMsg(null);
    let ok = 0, failed = 0;
    for (const id of catPick) {
      const r = await fetch("/api/real-estate/catalog/adopt", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ projectId: id }) }).catch(() => null);
      if (r?.ok) ok++; else failed++;
    }
    setBusy(false); setCatPick(new Set()); loadSite();
    setMsg({ ok: !failed, text: t(`${ok} پروژه به ملک‌ها و صفحهٔ شما اضافه شد.`, `${ok} projects added to your listings and page.`) + (failed ? t(` ${failed} مورد ناموفق.`, ` ${failed} failed.`) : "") });
  }

  const loadLinks = useCallback((id: string) => {
    if (!id) return setLinks([]);
    fetch(`/api/real-estate/share-links?propertyId=${encodeURIComponent(id)}`, { cache: "no-store" }).then((r) => r.json()).then((j) => setLinks(j.links ?? [])).catch(() => setLinks([]));
  }, []);
  useEffect(() => { setFresh(null); loadLinks(prop); }, [prop, loadLinks]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/real-estate/site", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(form) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setMsg({ ok: false, text: errText(j.code || String(r.status)) });
      setSaved(j.site); setMsg({ ok: true, text: t("ذخیره شد.", "Saved.") });
    } finally { setBusy(false); }
  }
  async function createLink() {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/real-estate/share-links", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ propertyId: prop, expiresInDays: days ? Number(days) : undefined }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setMsg({ ok: false, text: errText(j.code || String(r.status)) });
      setFresh(`${window.location.origin}${j.path}`); loadLinks(prop);
    } finally { setBusy(false); }
  }
  async function revoke(id: string) {
    setBusy(true);
    try { await fetch(`/api/real-estate/share-links/${id}`, { method: "DELETE" }); loadLinks(prop); } finally { setBusy(false); }
  }

  if (state.off) return <section className="panel re-off"><strong>{t("صفحهٔ عمومی مشاور برای این کسب‌وکار فعال نیست.", "The public agent page is not enabled for this business.")}</strong></section>;
  if (state.error) return <FormError text={state.error} />;
  if (!state.listings) return <Loading />;
  const publicUrl = saved ? `${typeof window !== "undefined" ? window.location.origin : ""}/agent/${saved.slug}` : null;
  const set = (k: keyof Site) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((s) => ({ ...s, [k]: k === "published" ? (e.target as HTMLInputElement).checked : e.target.value }));
  const date = (iso: string | null) => (iso ? new Intl.DateTimeFormat(fa ? "fa-IR" : lang, { dateStyle: "medium" }).format(new Date(iso)) : "—");
  const STATE: Record<Link["state"], string> = { active: t("فعال", "Active"), revoked: t("لغوشده", "Revoked"), expired: t("منقضی", "Expired") };

  return (
    <div className="re-home">
      <header className="pm-hero ag-hero">
        <div className="pm-hero-text">
          <span className="pm-chip">{t("لینک ایجنت", "Agent link")}</span>
          <h2>{t("لینک اختصاصی ایجنت", "Your agent link")}</h2>
          <p>{t("پروفایل و کاتالوگ املاک اختصاصی خود را بسازید و با یک لینک حرفه‌ای با مشتریان به اشتراک بگذارید.", "Build your profile and property catalog and share it with clients through one professional link.")}</p>
          <div className="pm-hero-actions">
            <Button variant="primary" onClick={() => document.getElementById("ag-form")?.scrollIntoView({ behavior: "smooth" })}><Icon name="Link2" size={16} />{saved ? t("ویرایش صفحه", "Edit page") : t("ساخت لینک جدید", "Create your link")}</Button>
          </div>
        </div>
      </header>
      {saved && (
        <section className="panel ag-profile">
          <div className="ag-id">
            <span className="ag-avatar">{(saved.displayName || "?").slice(0, 1).toUpperCase()}</span>
            <div><strong>{saved.displayName}</strong><small dir="ltr">/agent/{saved.slug}</small>
              <span className={`pm-pill ${saved.published ? "st-available" : ""}`}>{saved.published ? t("منتشر شده", "Published") : t("منتشر نشده", "Not published")}</span></div>
          </div>
          <div className="ag-kpis">
            <div className="pm-stat"><Icon name="House" size={20} /><strong>{new Intl.NumberFormat(fa ? "fa-IR" : lang).format(state.listings.length)}</strong><span>{t("ملک فعال در صفحه", "Listings on page")}</span></div>
          </div>
          <div className="pm-hero-actions">
            {publicUrl && saved.published && <a className="btn" href={publicUrl} target="_blank" rel="noopener"><Icon name="Eye" size={15} />{t("پیش‌نمایش", "Preview")}</a>}
            {publicUrl && <Button onClick={() => { void navigator.clipboard?.writeText(publicUrl); setMsg({ ok: true, text: t("لینک کپی شد.", "Link copied.") }); }}><Icon name="Copy" size={15} />{t("کپی لینک", "Copy link")}</Button>}
            <Button onClick={() => document.getElementById("ag-form")?.scrollIntoView({ behavior: "smooth" })}><Icon name="PenLine" size={15} />{t("ویرایش پروفایل", "Edit profile")}</Button>
          </div>
        </section>
      )}
      {msg && <p className="fine-print" role={msg.ok ? "status" : "alert"} style={{ color: msg.ok ? undefined : "#d64545" }}>{msg.text}</p>}
      <section className="panel" id="ag-form">
        <h2>{t("صفحهٔ عمومی مشاور", "Public agent page")}</h2>
        <p className="muted">{t("فقط ملک‌های منتشرشده و موجود نمایش داده می‌شوند. آدرس دقیق ملک هرگز عمومی نمی‌شود.", "Only published, available listings are shown. The exact street address is never public.")}</p>
        <form className="re-form" onSubmit={save}>
          <label>{t("آدرس صفحه", "Page address")}<span className="re-slug" dir="ltr">/agent/<input value={form.slug} onChange={set("slug")} required pattern="[a-z0-9-]{3,40}" /></span></label>
          <label>{t("نام نمایشی", "Display name")}<input value={form.displayName} onChange={set("displayName")} required maxLength={120} /></label>
          <label>{t("معرفی کوتاه", "Short bio")}<textarea rows={2} value={form.bio ?? ""} onChange={set("bio")} maxLength={1000} /></label>
          <label>{t("تلفن عمومی (اختیاری)", "Public phone (optional)")}<input dir="ltr" value={form.publicPhone ?? ""} onChange={set("publicPhone")} /></label>
          <label>{t("ایمیل عمومی (اختیاری)", "Public email (optional)")}<input dir="ltr" type="email" value={form.publicEmail ?? ""} onChange={set("publicEmail")} /></label>
          <label className="re-check"><input type="checkbox" checked={form.published} onChange={set("published")} /> {t("صفحه منتشر شود", "Publish the page")}</label>
          <div className="re-actions">
            <Button type="submit" variant="primary" disabled={busy}>{t("ذخیره", "Save")}</Button>
            {saved?.published && publicUrl && <a className="btn" href={publicUrl} target="_blank" rel="noopener">{t("مشاهدهٔ صفحه", "View page")}</a>}
          </div>
        </form>
        {saved && publicUrl && (
          <div className={`re-publink ${saved.published ? "live" : ""}`}>
            <strong>{saved.published ? t("لینک انتشار صفحهٔ شما — این را برای مشتریان بفرستید:", "Your published page link — send this to clients:") : t("صفحه ذخیره شده ولی هنوز منتشر نشده. «صفحه منتشر شود» را بزنید و ذخیره کنید تا این لینک فعال شود:", "Saved but not published yet. Tick “Publish the page” and save to make this link live:")}</strong>
            <div className="re-actions">
              <input readOnly value={publicUrl} dir="ltr" onFocus={(e) => e.currentTarget.select()} style={{ flex: 1, minWidth: 220 }} />
              <Button onClick={() => { void navigator.clipboard?.writeText(publicUrl); setMsg({ ok: true, text: t("لینک کپی شد.", "Link copied.") }); }}>{t("کپی لینک", "Copy link")}</Button>
              {saved.published && <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(publicUrl)}`} target="_blank" rel="noreferrer">{t("ارسال در واتساپ", "Send on WhatsApp")}</a>}
            </div>
          </div>
        )}
      </section>

      {catalog && catalog.length > 0 && (() => {
        const added = new Set((state.listings ?? []).map((l) => l.title));
        const devs = [...new Set(catalog.map((c) => c.developer))].sort();
        const term = catQ.trim().toLowerCase();
        const shown = catalog.filter((c) => (!catDev || c.developer === catDev) && (!term || `${c.name} ${c.developer} ${c.city ?? ""} ${c.district ?? ""}`.toLowerCase().includes(term)));
        return (
          <section className="panel re-form">
            <h2>{t("افزودن از کاتالوگ سازنده‌ها", "Add from the developer catalog")}</h2>
            <p className="muted">{t("پروژه‌ها با عکس، توضیحات و قیمت شروع به ملک‌های شما اضافه و در صفحهٔ عمومی‌تان نمایش داده می‌شوند. بعداً می‌توانید در «ملک‌ها» ویرایش یا بایگانی کنید.", "Projects are copied to your listings with photos, description and starting price, and appear on your public page. Edit or archive them later in Properties.")}</p>
            <div className="re-actions">
              <input type="search" placeholder={t("جستجوی پروژه…", "Search projects…")} value={catQ} onChange={(e) => setCatQ(e.target.value)} />
              <select value={catDev} onChange={(e) => setCatDev(e.target.value)} aria-label={t("سازنده", "Developer")}>
                <option value="">{t("همهٔ سازنده‌ها", "All developers")}</option>
                {devs.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              {(() => {
                const free = shown.filter((c) => !added.has(`${c.name} — ${c.developer}`.slice(0, 200)));
                const all = free.length > 0 && free.every((c) => catPick.has(c.id));
                return (
                  <label className="re-check">
                    <input type="checkbox" checked={all} disabled={!free.length} onChange={() => setCatPick((s) => { const n = new Set(s); free.forEach((c) => (all ? n.delete(c.id) : n.add(c.id))); return n; })} />
                    {t(`انتخاب همه (${free.length})`, `Select all (${free.length})`)}
                  </label>
                );
              })()}
              <Button variant="primary" disabled={busy || !catPick.size} onClick={() => void addFromCatalog()}>{t(`افزودن انتخاب‌شده‌ها (${catPick.size})`, `Add selected (${catPick.size})`)}</Button>
            </div>
            <div className="re-cat-pick">
              {shown.map((c) => {
                const isAdded = added.has(`${c.name} — ${c.developer}`.slice(0, 200));
                return (
                  <label key={c.id} className={isAdded ? "done" : catPick.has(c.id) ? "on" : ""}>
                    <input type="checkbox" disabled={isAdded} checked={isAdded || catPick.has(c.id)} onChange={() => setCatPick((s) => { const n = new Set(s); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })} />
                    {c.images[0] ? <img src={c.images[0]} alt="" loading="lazy" /> : <span className="re-cat-noimg" />}
                    <span><strong>{c.name}</strong><small>{c.developer}{isAdded ? t(" · اضافه شده", " · added") : ""}</small></span>
                  </label>
                );
              })}
            </div>
          </section>
        );
      })()}

      <section className="panel re-form">
        <h2>{t("لینک اشتراک ملک", "Property share link")}</h2>
        <p className="muted">{t("هر لینک یک کد غیرقابل‌حدس دارد و هر وقت بخواهید لغو می‌شود. لینک فقط یک‌بار نمایش داده می‌شود.", "Each link has an unguessable code and can be revoked any time. The link is shown only once.")}</p>
        <div className="re-actions">
          <select value={prop} onChange={(e) => setProp(e.target.value)}>
            <option value="">{t("انتخاب ملک", "Choose a listing")}</option>
            {state.listings.map((l) => <option key={l.id} value={l.id}>{l.title}{l.city ? ` · ${l.city}` : ""}</option>)}
          </select>
          <select value={days} onChange={(e) => setDays(e.target.value)} aria-label={t("اعتبار", "Valid for")}>
            <option value="7">{t("۷ روز", "7 days")}</option><option value="30">{t("۳۰ روز", "30 days")}</option><option value="90">{t("۹۰ روز", "90 days")}</option><option value="">{t("بدون انقضا", "No expiry")}</option>
          </select>
          <Button variant="primary" disabled={busy || !prop || !saved} onClick={() => void createLink()}>{t("ساخت لینک", "Create link")}</Button>
        </div>
        {!state.listings.length && <p className="muted">{t("ملک منتشرشده و موجودی ندارید.", "You have no published, available listings.")}</p>}
        {fresh && (
          <div className="re-confirm">
            <p>{t("لینک را الان کپی کنید؛ دوباره نمایش داده نمی‌شود:", "Copy the link now; it will not be shown again:")}</p>
            <input readOnly value={fresh} dir="ltr" style={{ flex: 1, minWidth: 220 }} onFocus={(e) => e.currentTarget.select()} />
            <Button onClick={() => void navigator.clipboard?.writeText(fresh)}>{t("کپی", "Copy")}</Button>
          </div>
        )}
        {!!links.length && (
          <div className="re-table"><table>
            <thead><tr><th>{t("ساخته‌شده", "Created")}</th><th>{t("وضعیت", "State")}</th><th>{t("بازدید", "Views")}</th><th>{t("انقضا", "Expires")}</th><th /></tr></thead>
            <tbody>{links.map((l) => (
              <tr key={l.id} className={l.state === "active" ? "" : "skip"}>
                <td>{date(l.createdAt)}</td><td>{STATE[l.state]}</td><td>{l.viewCount}</td><td>{date(l.expiresAt)}</td>
                <td>{l.state === "active" && <Button disabled={busy} onClick={() => void revoke(l.id)}>{t("لغو", "Revoke")}</Button>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </div>
  );
}
