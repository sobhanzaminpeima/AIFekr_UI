"use client";
// Packages inside the signed-in frame on aifekr.com (/plans, also
// /plans?category=FITNESS|STUDENT|BUSINESS|... from an activation prompt):
// the main site's /api/packages offers priced in the visitor's currency, a
// price quote (/api/billing/quote) shown for confirmation, then checkout
// (/api/payment/create) - the same flow as the classic DynamicPlans.
import { useEffect, useMemo, useState } from "react";
import { useApp } from "./providers";
import { Button, Icon, Modal } from "./ui";
import { useSearchParams } from "next/navigation";
import { videoPurchasePath, videoSku, videoWorkspacePath, VIDEO_SKUS } from "@/lib/video-purchase";

type Offer = { period: string; minor: number; currency: string; credits: number; days: number; compareAtMinor?: number };
/** While the video API is not connected, Video Factory is sold as a done-for-you service. */
const TEAM_ORDER_HREF = "/contact?topic=video-factory";
type Pkg = { duration?: number; planCode: string; name: string; nameEn?: string | null; category: string; features?: string | null; featuresEn?: string | null; isFeatured?: boolean; offers?: Record<string, Offer>; purchaseAvailable?: boolean };
type Quote = { id: string; planCode: string; period: string; currency: string; amountMinor: number };

const CATEGORY: Record<string, [string, string, string]> = {
  CHAT_STARTER: ["صدا، چت و محتوا", "Voice, chat & content", "MessagesSquare"],
  BUSINESS: ["کسب‌وکار", "Business", "BriefcaseBusiness"],
  STUDENT: ["دانشجویی", "Student", "GraduationCap"],
  FITNESS: ["فیتنس", "Fitness", "Dumbbell"],
  VIDEO_FACTORY: ["تولید ویدیو", "Video", "Film"],
  TRADE: ["ترید و بازارها", "Trading", "TrendingUp"],
};
/** Shown first; every other category waits behind "بیشتر" (nothing is removed). */
const PRIMARY = ["CHAT_STARTER", "BUSINESS"];
const PERIOD: Record<string, [string, string]> = { monthly: ["یک ماه", "1 month"], quarterly: ["۳ ماه", "3 months"], semiannual: ["۶ ماه", "6 months"], annual: ["یک سال", "1 year"], custom: ["دورهٔ ویژه", "Special term"] };
const features = (raw?: string | null) => {
  if (!raw) return [];
  try { const v = JSON.parse(raw); if (Array.isArray(v)) return v.map(String); } catch { /* plain text */ }
  return raw.split(/\r?\n|•/).map((x) => x.trim()).filter(Boolean);
};

/** The length the buyer really gets: some packages keep a 3-month term under the "monthly" price key. */
const termKey = (o: Offer, duration = 0) => { const days = Math.max(o.days, o.period === "monthly" ? duration : 0); return days >= 350 ? "annual" : days >= 170 ? "semiannual" : days >= 85 ? "quarterly" : days >= 25 && days <= 35 ? "monthly" : o.period; };

export function LivePlans() {
  const { fa, locale, n, tl } = useApp();
  const search = useSearchParams();
  const selectedVideo = search.get("plan") === "GAMING_SHORTS_3" ? "GAMING_SHORTS_3" : videoSku(search.get("plan"));
  const gamingOrderId = search.get("gamingOrderId");
  const [packages, setPackages] = useState<Pkg[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [group, setGroup] = useState("");
  const [period, setPeriod] = useState("monthly");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  // The buyer's payment routes, decided by the main site (lib/payment/routing): currency and gateway.
  const [routes, setRoutes] = useState<{ options: { currency: string; gateway: string }[]; preferred: string | null; usdt?: boolean } | null>(null);
  const [payCurrency, setPayCurrency] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/payment/options", { credentials: "include", cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!d) { setRoutes({ options: [], preferred: null }); return; }
      setRoutes(d);
      setPayCurrency(d.preferred);
    }).catch(() => setRoutes({ options: [], preferred: null }));
  }, []);
  const ROUTE_LABEL: Record<string, [string, string]> = { IRT: ["تومان · زرین‌پال", "Toman · Zarinpal"], TRY: ["لیر ترکیه · حوالهٔ بانکی", "Turkish lira · bank transfer"], EUR: ["یورو · حوالهٔ بانکی", "Euro · bank transfer"], USD: ["دلار · حوالهٔ بانکی", "US dollar · bank transfer"] };
  const noRoute = !!routes && routes.options.length === 0;
  const tx = tl;
  const money = (minor: number, currency: string) => currency === "IRT" ? `${n(minor)} ${tl("تومان", "toman")}` : new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 2 }).format(minor / 100);

  useEffect(() => {
    fetch("/api/packages", { credentials: "include", cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => {
      const list = ((d.packages || []) as Pkg[]).filter((p) => p.offers && Object.keys(p.offers).length);
      setPackages(list);
      const q = new URLSearchParams(location.search);
      const chosen = list.find((p) => p.planCode === q.get("plan"));
      const asked = (q.get("category") || "").toUpperCase();
      const cheapest = list.reduce<Pkg | null>((best, p) => { const m = Math.min(...Object.values(p.offers ?? {}).map((o) => o.minor)); return !best || m < Math.min(...Object.values(best.offers ?? {}).map((o) => o.minor)) ? p : best; }, null);
      const primary = PRIMARY.find((c) => list.some((p) => p.category === c));
      setGroup(chosen?.category || (list.some((p) => p.category === asked) ? asked : primary || cheapest?.category || list[0]?.category || ""));
      if (q.get("period")) setPeriod(q.get("period")!);
    }).catch(() => setFailed(true));
  }, [attempt]);

  const groups = useMemo(() => [...new Set((packages ?? []).map((p) => p.category))], [packages]);
  const [showMore, setShowMore] = useState(false);
  const mainGroups = groups.filter((g) => PRIMARY.includes(g));
  const moreGroups = groups.filter((g) => !PRIMARY.includes(g));
  const visibleGroups = mainGroups.length && !showMore && !moreGroups.includes(group) ? mainGroups : groups;
  const rows = (packages ?? []).filter((p) => p.category === group);
  const periods = [...new Set(rows.flatMap((p) => Object.keys(p.offers ?? {})))];
  const activePeriod = periods.includes(period) ? period : periods[0] ?? "monthly";
  const selectedPackage = packages?.find(p => p.planCode === selectedVideo);
  const videoPeriod = Object.keys(selectedPackage?.offers || {})[0];
  const hasZarinpal = routes?.options.some(o => o.currency === "IRT" && o.gateway === "zarinpal");
  const [quoteRevision, setQuoteRevision] = useState(0);
  useEffect(() => {
    setQuote(null);
    if (!selectedVideo || !videoPeriod || !hasZarinpal || selectedPackage?.purchaseAvailable === false || selectedVideo === "GAMING_SHORTS_3" && !gamingOrderId) return;
    const controller = new AbortController();
    setError("");
    fetch("/api/billing/quote", { method: "POST", credentials: "include", signal: controller.signal,
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan: selectedVideo, period: videoPeriod, currency: "IRT", ...(selectedVideo === "GAMING_SHORTS_3" ? { gamingOrderId } : {}) }) })
      .then(async response => {
        if (!response.ok) throw Error();
        const { quote: current } = await response.json();
        if (current?.planCode !== selectedVideo || current.currency !== "IRT" || !current.id || !(current.amountMinor > 0)) throw Error();
        if (!controller.signal.aborted) setQuote(current);
      }).catch(() => { if (!controller.signal.aborted) setError(fa ? "قیمت در دسترس نیست. دوباره تلاش کنید." : "Could not load the price. Please try again."); });
    return () => controller.abort();
  }, [selectedVideo, videoPeriod, hasZarinpal, selectedPackage?.purchaseAvailable, quoteRevision, fa, gamingOrderId]);

  // Server error codes (UPPER_SNAKE) as a sentence; server sentences pass through.
  function readable(code: string) {
    if (code === "GAMING_UPLOAD_REQUIRED") return tx("ابتدا فایل گیم‌پلی خودتان را آپلود و بررسی کنید؛ پرداخت فقط برای همان فایل ساخته می‌شود.", "Upload and check your own gameplay first. Checkout is linked to that file.");
    if (code === "GAMING_EXISTING_CHECKOUT") return tx("یک پرداخت ناتمام دارید؛ از بخش پرداخت‌ها آن را ادامه یا لغو کنید.", "You have an unfinished checkout. Continue or cancel it in Payments.");
    if (code === "GAMING_CAPACITY_FULL" || code === "STORAGE_FULL") return tx("ظرفیت دریافت سفارش فعلاً تکمیل است؛ پرداختی شروع نشد. کمی بعد دوباره بررسی کنید.", "Order capacity is full. No payment was started. Please check again later.");
    if (code === "GAMING_UNUSED_PACKAGE") return tx("یک بستهٔ استفاده‌نشده دارید؛ ابتدا سفارش خود را در گیمینگ شورت ثبت کنید.", "You already have an unused package. Submit your Gaming Shorts order first.");
    if (code.startsWith("APPROVED_RATE_REQUIRED")) return tx("قیمت این پکیج به‌روز می‌شود؛ کمی بعد دوباره امتحان کنید.", "This package's price is being updated; please try again shortly.");
    if (code === "UNSUPPORTED_PERIOD") return tx("این دوره برای این پکیج موجود نیست؛ دورهٔ دیگری انتخاب کنید.", "This period isn't offered for this package; please pick another.");
    if (!code || /^[A-Z0-9_]+$/.test(code)) return tx("فعال‌سازی این پکیج الان ممکن نشد؛ کمی بعد دوباره امتحان کنید یا با پشتیبانی تماس بگیرید.", "This package couldn't be activated right now; please try again shortly or contact support.");
    return code;
  }
  async function choose(p: Pkg) {
    if (p.planCode === "GAMING_SHORTS_3") { location.href = "/video-factory?service=gaming"; return; }
    const sku = videoSku(p.planCode);
    if (sku) { location.assign(videoPurchasePath(sku)); return; }
    setBusy(p.planCode); setError("");
    try {
      const currency = payCurrency ?? (fa ? "IRT" : locale === "tr" ? "TRY" : "USD");
      const r = await fetch("/api/billing/quote", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan: p.planCode, period: activePeriod, currency }) });
      const b = await r.json().catch(() => ({}));
      if (b.error === "FITNESS_ONBOARDING_REQUIRED") { location.href = "/fitness?tab=profile"; return; }
      if (!r.ok) throw Error(readable(String(b.error || "")));
      setQuote(b.quote);
    } catch (e) { setError(e instanceof Error ? e.message : tx("خطا", "Error")); }
    finally { setBusy(""); }
  }
  async function pay(method?: "usdt") {
    if (!quote) return;
    setBusy(method || "pay"); setError("");
    try {
      const purchasedVideo = videoSku(quote.planCode);
      const r = await fetch("/api/payment/create", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan: quote.planCode, period: quote.period, currency: quote.currency === "IRT" ? "IRR" : quote.currency, quoteId: quote.id, method, selectStudentAccount: group === "STUDENT", returnPath: purchasedVideo ? videoWorkspacePath(purchasedVideo) : new URLSearchParams(location.search).get("returnTo") || undefined }) });
      const b = await r.json().catch(() => ({}));
      if (b.error === "FITNESS_ONBOARDING_REQUIRED") { location.href = "/fitness?tab=profile"; return; }
      if (!r.ok || !b.paymentUrl) throw Error(b.error ? readable(String(b.error)) : tx("شروع پرداخت ممکن نشد", "Could not start the payment"));
      location.href = b.paymentUrl;
    } catch (e) { setError(e instanceof Error ? e.message : tx("خطا", "Error")); setBusy(""); }
  }

  if (failed) return <section className="plans-page"><p role="alert">{tx("پکیج‌ها بارگذاری نشد.", "Packages could not be loaded.")}</p><Button onClick={() => { setFailed(false); setPackages(null); setAttempt((a) => a + 1); }}>{tx("تلاش دوباره", "Retry")}</Button></section>;
  if (selectedVideo) {
    if (selectedVideo === "GAMING_SHORTS_3" && !gamingOrderId) return <section className="panel"><h1>{tx("اول فایل گیم‌پلی را بررسی کنیم", "Let's check your gameplay first")}</h1><p>{tx("آپلود و بررسی اولیه رایگان است. پس از تأیید فنی فایل، مبلغ و شرایط را می‌بینید و پرداخت می‌کنید.", "Upload and technical checks are free. Review the price and pay after your file passes.")}</p><a className="btn primary" href="/video-factory?service=gaming">{tx("آپلود و بررسی فایل", "Upload and check your file")}</a></section>;
    const unavailable = packages && (!selectedPackage || selectedPackage.purchaseAvailable === false || !videoPeriod);
    return <section className="plans-page"><article className="panel plan-card">
      <h1>{selectedPackage ? tl(selectedPackage.name, selectedPackage.nameEn || selectedPackage.name) : selectedVideo === VIDEO_SKUS.main ? tx("بسته اصلی ویدیو", "Main video package") : tx("بسته اقتصادی ویدیو", "Economy video package")}</h1>
      {unavailable ? <><p role="status">{tx("خرید آنلاین این بسته هنوز باز نشده؛ تیم ما سفارش را مستقیم با شما هماهنگ می‌کند.", "Online purchase isn't open yet; our team will arrange the order with you.")}</p><a className="btn primary" href={TEAM_ORDER_HREF}>{tx("سفارش با تیم", "Order with our team")}</a></>
        : routes && !hasZarinpal ? <p role="status">{tx("پرداخت زرین‌پال برای این حساب در دسترس نیست.", "Zarinpal is unavailable for this account.")}</p>
        : quote?.planCode === selectedVideo ? <>
          <strong className="plan-price">{money(quote.amountMinor, quote.currency)}</strong>
          <p>{tx("پس از پرداخت به کارخانه ویدیو بازمی‌گردید.", "After payment, you’ll return to Video Factory.")}</p>
          <Button variant="primary" disabled={busy === "pay"} onClick={() => void pay()}>{busy === "pay" ? "…" : tx("پرداخت با زرین‌پال", "Pay with Zarinpal")}</Button>
          {routes?.usdt && <Button disabled={!!busy} onClick={() => void pay("usdt")}>{busy === "usdt" ? "…" : tx("پرداخت با تتر (USDT)", "Pay with USDT (crypto)")}</Button>}
        </> : !error && <p role="status">{tx("در حال دریافت قیمت…", "Loading price…")}</p>}
      {error && <><p role="alert">{error}</p><Button onClick={() => setQuoteRevision(i => i + 1)}>{tx("دریافت دوباره قیمت", "Refresh price")}</Button></>}
    </article></section>;
  }
  return (
    <section className="plans-page">
      <div className="center-heading">
        <span className="eyebrow orange-text">{tx("پکیج‌ها", "Packages")}</span>
        <h1>{tx("پکیج مناسب خود را انتخاب و فعال کنید", "Choose and activate your package")}</h1>
        <p>{tx("قیمت کل دوره و اعتبار هر پکیج را پیش از پرداخت ببینید.", "See each package's full price and credits before you pay.")}</p>
      </div>
      <ul className="check-list" aria-label={tx("خیالت راحت", "Good to know")}>
        <li><Icon name="ShieldCheck" size={16} />{tx("پرداخت امن با درگاه زرین‌پال", "Secure payment through Zarinpal")}</li>
        <li><Icon name="Coins" size={16} />{tx("کردیت خریداری‌شده تا مصرف کامل منقضی نمی‌شود", "Purchased credits don't expire until used")}</li>
        <li><Icon name="Wallet" size={16} />{tx("فقط کردیت می‌خواهی؟", "Only need credits?")} <a href="/credits">{tx("بسته‌های کردیت", "Credit packs")}</a> · <a href="/terms">{tx("قوانین و بازپرداخت", "Terms and refunds")}</a></li>
      </ul>
      {packages === null ? <div className="skeleton" /> : (
        <>
          {groups.length > 1 && (
            <div className="plans-tabs" role="tablist">
              {visibleGroups.map((g) => {
                const c = CATEGORY[g] ?? [g, g, "Sparkles"];
                return <button key={g} role="tab" aria-selected={g === group} className={g === group ? "selected" : ""} onClick={() => setGroup(g)}><Icon name={c[2]} size={15} />{tl(c[0], c[1])}</button>;
              })}
              {visibleGroups.length < groups.length && <button type="button" onClick={() => setShowMore(true)}><Icon name="Plus" size={15} />{tx("بیشتر", "More")}</button>}
            </div>
          )}
          {periods.length > 1 && (
            <div className="plans-periods" role="radiogroup">
              {periods.map((k) => <button key={k} role="radio" aria-checked={k === activePeriod} className={k === activePeriod ? "selected" : ""} onClick={() => setPeriod(k)}>{tl(...(PERIOD[k] ?? [k, k]))}</button>)}
            </div>
          )}
          {routes && routes.options.length > 1 && (
            <div className="plans-periods plans-pay" role="radiogroup" aria-label={tx("روش پرداخت", "Payment method")}>
              {routes.options.map((o) => <button key={o.currency} role="radio" aria-checked={o.currency === payCurrency} className={o.currency === payCurrency ? "selected" : ""} onClick={() => setPayCurrency(o.currency)}>{tl(...(ROUTE_LABEL[o.currency] ?? [o.currency, o.currency]))}</button>)}
            </div>
          )}
          {noRoute && <p role="alert" className="error-text">{tx("فعلاً روش پرداختی برای حساب شما فعال نیست؛ با پشتیبانی تماس بگیرید.", "No payment method is available for your account right now; please contact support.")}</p>}
          <div className="pricing-grid">
            {rows.filter((p) => p.offers?.[activePeriod]).sort((a, b) => a.offers![activePeriod].minor - b.offers![activePeriod].minor).map((p, index, shown) => {
              const o = p.offers?.[activePeriod];
              if (!o) return null;
              const list = (fa ? features(p.features) : features(p.featuresEn || p.features).map((f) => tl(f, f))).slice(0, 6);
              return (
                <article className={`panel plan-card ${p.isFeatured ? "recommended" : ""}`} key={p.planCode}>
                  <span className="icon-chip orange"><Icon name={(CATEGORY[p.category] ?? ["", "", "Sparkles"])[2]} size={24} /></span>
                  {index === 0 && shown.length > 1 && <span className="plan-start-badge"><Icon name="Sparkles" size={13} />{tx("کم‌هزینه‌ترین گزینه", "Lowest price")}</span>}
                  <h2>{tl(p.name, p.nameEn || p.name)}</h2>
                  {o.compareAtMinor != null && o.compareAtMinor > o.minor && <del>{money(o.compareAtMinor, o.currency)}</del>}
                  <strong className="plan-price">{money(o.minor, o.currency)}</strong>
                  <small className="muted">{p.planCode === "GAMING_SHORTS_3"
                    ? tx("سه شورت از یک فایل؛ مهلت ثبت سفارش ", "Three Shorts from one file; submit within ") + n(o.days) + tx(" روز پس از خرید", " days of purchase")
                    : <>{tl(...(PERIOD[termKey(o, p.duration)] ?? [o.period, o.period]))} · {n(o.credits)} {tx("اعتبار", "credits")}</>}</small>
                  <ul className="check-list">{list.map((f) => <li key={f}><Icon name="Check" size={16} />{f}</li>)}</ul>
                  {p.category === "VIDEO_FACTORY" && p.purchaseAvailable === false
                    ? <a className="btn primary full" href={TEAM_ORDER_HREF}>{tx("سفارش با تیم", "Order with our team")}</a>
                    : <Button variant="primary" className="full" disabled={!!busy || noRoute || p.purchaseAvailable === false} onClick={() => void choose(p)}>
                    {busy === p.planCode ? <Icon name="LoaderCircle" size={16} className="spin" /> : null}{tx("انتخاب و فعال‌سازی", "Choose and activate")}
                  </Button>}
                </article>
              );
            })}
          </div>
          {error && <p role="alert" className="error-text">{error}</p>}
        </>
      )}
      {quote && (
        <Modal title={tx("تأیید مبلغ پرداخت", "Confirm payment")} onClose={() => { if (busy !== "pay") setQuote(null); }}>
          <strong className="plan-price">{money(quote.amountMinor, quote.currency)}</strong>
          <p className="muted">{tx("این مبلغ تا ۱۵ دقیقه ثابت می‌ماند.", "This price is held for 15 minutes.")}</p>
          <p className="muted">{quote.currency === "IRT" ? tx("پرداخت با درگاه زرین‌پال.", "Payment with Zarinpal.") : tx("پرداخت با انتقال بانکی و ارسال رسید.", "Payment by bank transfer and receipt upload.")}</p>
          <Button variant="primary" className="full" disabled={busy === "pay"} onClick={() => void pay()}>{busy === "pay" ? "…" : tx("پرداخت", "Pay")}</Button>
          {routes?.usdt && <Button className="full" disabled={!!busy} onClick={() => void pay("usdt")}>{busy === "usdt" ? "…" : tx("پرداخت با تتر (USDT)", "Pay with USDT (crypto)")}</Button>}
        </Modal>
      )}
    </section>
  );
}
