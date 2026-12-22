"use client";
// Live-mode versions of the public pages: same design, real aifekr.com content
// from the main site (see lib/live.ts). Purchases continue on the site's
// existing checkout pages.
import { useEffect, useState } from "react";
import { Mail, MapPin, Phone, Send } from "lucide-react";
import Link, { useSite } from "./site-link";
import { useApp } from "./providers";
import { Icon } from "./ui";
import type { Locale } from "@/lib/i18n";
import type { SiteData, SiteFeature } from "@/lib/live";

const pick = (l: Locale, fa: string, en: string, de: string, tr: string) => ({ fa, en, de, tr })[l];
const site = (s: SiteData | null) => s!;

const FEATURE_ICON: Record<string, string> = {
  "video-factory": "Clapperboard", trade: "TrendingUp", seo: "Search", startup: "Rocket", websites: "Globe", meetings: "Users", assistant: "MessagesSquare", agents: "Bot",
  crm: "Users", leads: "Magnet", social: "Share2", content: "Feather", "voice-studio": "AudioLines", images: "Image", video: "Clapperboard",
  voice: "Phone", accounting: "BookOpen", property: "Building2", education: "GraduationCap",
};
const CATEGORY_ACCENT = { work: "amber", create: "purple", learn: "blue" } as const;
export const featureIcon = (slug: string) => FEATURE_ICON[slug] ?? "Sparkles";

function money(locale: Locale, minor: number, currency: string) {
  const value = (minor / (currency === "IRT" ? 1 : 100)).toLocaleString(locale === "fa" ? "fa-IR" : locale);
  const unit = currency === "IRT" ? pick(locale, "تومان", "Toman", "Toman", "Toman") : currency === "TRY" ? pick(locale, "لیر", "TRY", "TRY", "TL") : currency;
  return `${value} ${unit}`;
}

/** Published packages at the site's real prices; choosing one continues on /choose-plan. */
export function LivePlans({ embedded = false }: { embedded?: boolean } = {}) {
  const { locale, n } = useApp();
  const data = site(useSite());
  // Voice is what most people use first, so its credit packs open the page.
  const [group, setGroup] = useState("CREDITS");
  const categories=[{ code: "CREDITS", label: pick(locale, "صدا و کردیت", "Voice & credits", "Stimme & Credits", "Ses ve kredi") }, ...(data.packageCategories||[])];

  const rows = data.plans.filter((p) => p.category === group);
  // The package itself goes along, so /choose-plan opens with it marked.
  const choose = (code: string,period="monthly") => group==="VIDEO_FACTORY"?`/plans?plan=${encodeURIComponent(code)}&period=${encodeURIComponent(period)}`:`/choose-plan?group=${group==="CHAT_STARTER"?"CHAT":group}&plan=${encodeURIComponent(code)}&period=${encodeURIComponent(period)}`;
  return (
    <div className="plans-page">
      <div className="center-heading">
        <span className="eyebrow orange-text">{pick(locale, "پکیج‌ها و قیمت", "PLANS & PRICING", "PAKETE & PREISE", "PAKETLER VE FİYATLAR")}</span>
        {embedded
          ? <h2>{pick(locale, "فضای بیشتر، برای فکرهای بزرگ‌تر.", "More room for your big ideas.", "Mehr Raum für große Ideen.", "Büyük fikirlerin için daha fazla alan.")}</h2>
          : <h1>{pick(locale, "پکیج‌ها و قیمت‌های AIFekr", "AIFekr plans and prices", "AIFekr Pakete und Preise", "AIFekr paketleri ve fiyatları")}</h1>}
        <p>{pick(locale, "یک دسته را انتخاب کن، امکانات و قیمت را ببین و شروع کن. خرید یک‌باره است و تمدید خودکار ندارد.", "Choose a category, review the price and start. Purchases are one-time with no automatic renewal.", "Kategorie wählen, Preis ansehen und starten. Einmaliger Kauf ohne automatische Verlängerung.", "Bir kategori seçin, fiyatı inceleyin ve başlayın. Tek seferlik satın alma, otomatik yenileme yok.")}</p>
        <div className="chips" role="group" aria-label={pick(locale, "دستهٔ پکیج", "Package category", "Paketkategorie", "Paket kategorisi")}>
          {categories.map(category => <button key={category.code} className={group === category.code ? "selected" : ""} aria-pressed={group === category.code} onClick={() => setGroup(category.code)}>{category.label}</button>)}
        </div>
      </div>
      {group === "CREDITS" ? <CreditPacks /> : <div className="pricing-grid">
        {group === "CHAT_STARTER" && (
          <article className="panel plan-card">
            <span className="icon-chip blue"><Icon name="Feather" size={27} /></span>
            <h2>{pick(locale, "رایگان", "Free", "Kostenlos", "Ücretsiz")}</h2>
            <p>{pick(locale, "شروع با سهمیهٔ رایگان روزانه؛ بدون پرداخت", "Start with a daily free allowance. No payment.", "Mit täglichem Freikontingent starten. Ohne Zahlung.", "Günlük ücretsiz hakla başlayın. Ödeme yok.")}</p>
            <strong className="plan-price">{n(0)}</strong>
            <Link href="/register" className="btn full">{pick(locale, "رایگان شروع کن", "Start free", "Kostenlos starten", "Ücretsiz başlayın")}<Icon name="ArrowLeft" size={17} /></Link>
          </article>
        )}
        {rows.map((p) => (
          <article key={p.code} className={`panel plan-card ${p.featured ? "recommended" : ""}`}>
            {p.featured && <span className="recommended-tag">{pick(locale, "پیشنهاد ای آی فکر", "RECOMMENDED", "EMPFOHLEN", "ÖNERİLEN")}</span>}
            <span className="icon-chip orange"><Icon name={group === "FITNESS" ? "Dumbbell" : group === "STUDENT" ? "GraduationCap" : group === "BUSINESS" ? "Building2" : "Sparkles"} size={27} /></span>
            <h2>{p.name}</h2>
            {p.compareAtMinor && p.compareAtMinor>p.minor ? <del>{money(locale,p.compareAtMinor,p.currency)}</del>:null}
            <strong className="plan-price">{money(locale, p.minor, p.currency)}</strong>
            <small>{n(p.days)} {pick(locale, "روز", "days", "Tage", "gün")} · {n(p.credits)} {pick(locale, "کردیت", "credits", "Credits", "kredi")}</small>
            <a href={choose(p.code,p.period)} className={`btn full ${p.featured ? "primary" : ""}`}>{pick(locale, "انتخاب و ادامه", "Choose and continue", "Wählen und weiter", "Seçin ve devam edin")}<Icon name="ArrowLeft" size={17} /></a>
            <ul>
              {p.features.concat(pick(locale, "خرید یک‌باره؛ بدون تمدید خودکار", "One-time purchase; no automatic renewal", "Einmaliger Kauf; keine automatische Verlängerung", "Tek seferlik satın alma; otomatik yenileme yok")).map((f) => <li key={f}><Icon name="Check" size={16} />{f}</li>)}
            </ul>
          </article>
        ))}
      </div>}
      {!rows.length && group !== "CHAT_STARTER" && group !== "CREDITS" && <p className="explorer-empty" role="status">{pick(locale, "پکیج منتشرشده‌ای در این بخش موجود نیست.", "No published package in this category.", "Keine veröffentlichten Pakete in dieser Kategorie.", "Bu kategoride yayınlanmış paket yok.")}</p>}
      <LiveFAQ />
    </div>
  );
}

type CreditTier = { id: string; creditsAmount: number; priceToman: number; discountPercent: number; badge: string | null };
/**
 * Credit packs, readable before signing in, each with roughly how many voice clips it makes
 * (the voice price comes from the live Voice Studio settings). Buying continues on /credits,
 * which asks a visitor to sign in first.
 */
/** The live credit packs. `preview` is the landing's short form: the three smallest, without the intro and feature list. */
export function CreditPacks({ preview = false }: { preview?: boolean } = {}) {
  const { locale, n } = useApp();
  const imageCost = useSite()?.costs.imageStandard ?? 0;
  const [state, setState] = useState<{ tiers: CreditTier[]; voice: { credits: number; seconds: number } | null } | null | "error">(null);
  useEffect(() => {
    let live = true;
    fetch("/api/credits/tiers/public", { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => live && setState(d)).catch(() => live && setState("error"));
    return () => { live = false; };
  }, []);
  if (state === null) return <p className="explorer-empty" role="status">{pick(locale, "در حال دریافت بسته‌ها…", "Loading packs…", "Pakete werden geladen…", "Paketler yükleniyor…")}</p>;
  if (state === "error" || !state.tiers.length) return <p className="explorer-empty" role="status">{pick(locale, "بسته‌های کردیت الان در دسترس نیست. بعد از ورود از بخش «کردیت» خرید کنید.", "Credit packs are unavailable right now. Sign in and buy from Credits.", "Credit-Pakete sind gerade nicht verfügbar.", "Kredi paketleri şu anda kullanılamıyor.")}</p>;
  const voice = state.voice;
  const best = state.tiers.find((t) => t.badge === "best_value")?.id;
  return (
    <>
      {!preview && <p className="center-heading" style={{ marginTop: 0 }}>{pick(locale,
        `کردیت برای همهٔ ابزارها است: صدا، چت، تصویر و موسیقی.${voice ? ` هر صدای تا ${n(voice.seconds)} ثانیه‌ای ${n(voice.credits)} کردیت مصرف می‌کند.` : ""} خرید یک‌باره است و تمدید خودکار ندارد.`,
        `Credits work across every tool: voice, chat, images and music.${voice ? ` Each voice clip up to ${voice.seconds}s uses ${voice.credits} credits.` : ""} One-time purchase, no auto-renewal.`,
        `Credits gelten für alle Werkzeuge.${voice ? ` Ein Sprachclip bis ${voice.seconds}s kostet ${voice.credits} Credits.` : ""}`,
        `Krediler tüm araçlarda geçerlidir.${voice ? ` ${voice.seconds} sn'ye kadar her ses ${voice.credits} kredi kullanır.` : ""}`)}</p>}
      <div className="pricing-grid">
        {(preview ? [...state.tiers].sort((a, b) => a.creditsAmount - b.creditsAmount).slice(0, 3) : state.tiers).map((t) => {
          const images = imageCost > 0 ? Math.floor(t.creditsAmount / imageCost) : 0;
          const clips = voice ? Math.floor(t.creditsAmount / voice.credits) : 0;
          const list = t.discountPercent > 0 ? Math.round(t.priceToman / (1 - t.discountPercent / 100)) : null;
          return (
            <article key={t.id} className={`panel plan-card ${t.id === best ? "recommended" : ""}`}>
              {t.id === best && <span className="recommended-tag">{pick(locale, "به‌صرفه‌ترین", "BEST VALUE", "BESTER WERT", "EN AVANTAJLI")}</span>}
              {!preview && <span className="icon-chip orange"><Icon name="AudioLines" size={27} /></span>}
              {preview ? <h3>{n(t.creditsAmount)} {pick(locale, "کردیت", "credits", "Credits", "kredi")}</h3> : <h2>{n(t.creditsAmount)} {pick(locale, "کردیت", "credits", "Credits", "kredi")}</h2>}
              {list && <del>{n(list)} {pick(locale, "تومان", "Toman", "Toman", "Toman")}</del>}
              <strong className="plan-price">{n(t.priceToman)} {pick(locale, "تومان", "Toman", "Toman", "Toman")}</strong>
              {preview
                ? images > 0 && <small>{pick(locale, `حدود ${n(images)} تصویر${clips > 0 ? ` یا ${n(clips)} صدای کوتاه` : ""}`, `About ${images} images${clips > 0 ? ` or ${clips} short voice clips` : ""}`, `Etwa ${images} Bilder${clips > 0 ? ` oder ${clips} kurze Sprachclips` : ""}`, `Yaklaşık ${images} görsel${clips > 0 ? ` veya ${clips} kısa ses` : ""}`)}</small>
                : clips > 0 && <small>{pick(locale, `حدود ${n(clips)} صدای ${n(voice!.seconds)} ثانیه‌ای`, `About ${clips} voice clips of ${voice!.seconds}s`, `Etwa ${clips} Sprachclips à ${voice!.seconds}s`, `Yaklaşık ${clips} adet ${voice!.seconds} sn ses`)}</small>}
              <Link href="/credits" className={`btn full ${t.id === best ? "primary" : ""}`}>{pick(locale, "خرید کردیت", "Buy credits", "Credits kaufen", "Kredi satın al")}<Icon name={locale === "fa" ? "ArrowLeft" : "ArrowRight"} size={17} /></Link>
              {!preview && <ul>
                {t.discountPercent > 0 && <li><Icon name="Check" size={16} />{pick(locale, `${n(t.discountPercent)}٪ تخفیف`, `${t.discountPercent}% off`, `${t.discountPercent}% Rabatt`, `%${t.discountPercent} indirim`)}</li>}
                <li><Icon name="Check" size={16} />{pick(locale, "قابل استفاده در صدا، چت، تصویر و موسیقی", "Use for voice, chat, images and music", "Für Stimme, Chat, Bilder und Musik", "Ses, sohbet, görsel ve müzikte kullanılır")}</li>
                <li><Icon name="Check" size={16} />{pick(locale, "خرید یک‌باره؛ بدون تمدید خودکار", "One-time purchase; no automatic renewal", "Einmaliger Kauf; keine automatische Verlängerung", "Tek seferlik satın alma; otomatik yenileme yok")}</li>
              </ul>}
            </article>
          );
        })}
      </div>
    </>
  );
}

export function LiveFAQ() {
  const { locale } = useApp();
  const data = site(useSite());
  return (
    <section className="faq">
      <h2>{pick(locale, "شاید سؤال تو هم باشد", "A few things you might be wondering", "Häufige Fragen", "Sık sorulan sorular")}</h2>
      {data.faq.map((f) => <details key={f.q}><summary>{f.q}<Icon name="Plus" size={17} /></summary><p>{f.a}</p></details>)}
    </section>
  );
}

/** "Know before you create" with the site's configured credit costs. */
export function LiveCreditCalculator() {
  const { locale, n, t } = useApp();
  const data = site(useSite());
  const [credits, setCredits] = useState(100);
  const { imageStandard, video5s } = data.costs;
  return (
    <div className="panel calculator">
      <div>
        <span className="eyebrow orange-text">{data.copy.credits}</span>
        <h2>{pick(locale, "قبل از ساخت، بدان.", "Know before you create.", "Vor dem Erstellen wissen.", "Oluşturmadan önce bil.")}</h2>
        <p>{data.copy.creditsDesc}</p>
      </div>
      <div>
        <label>
          {n(credits)} {t("credits")}
          <input type="range" min="100" max="2000" step="100" value={credits} onChange={(e) => setCredits(Number(e.target.value))} />
        </label>
        <p>≈ {n(imageStandard > 0 ? Math.floor(credits / imageStandard) : 0)} {pick(locale, "تصویر استاندارد", "standard images", "Standardbilder", "standart görsel")} {pick(locale, "یا", "or", "oder", "veya")} {n(video5s > 0 ? Math.floor(credits / video5s) : 0)} {pick(locale, "ویدیوی ۵ ثانیه‌ای", "5-second videos", "5-Sekunden-Videos", "5 saniyelik video")}</p>
      </div>
    </div>
  );
}

function FeatureCard({ f }: { f: SiteFeature }) {
  const { locale, n } = useApp();
  return (
    <Link href={`/features/${f.slug}`} className="explorer-card">
      <span className={`icon-chip ${CATEGORY_ACCENT[f.category]}`}><Icon name={featureIcon(f.slug)} size={25} /></span>
      <h3>{f.title}</h3>
      <p>{f.desc}</p>
      <div><span>{n(f.items.length)} {pick(locale, "قابلیت", "capabilities", "Funktionen", "özellik")}</span><Icon name="ArrowUpLeft" size={17} /></div>
    </Link>
  );
}

/** The site's real feature catalog, searchable, by category. */
export function LiveModuleExplorer() {
  const { locale } = useApp();
  const data = site(useSite());
  const [group, setGroup] = useState<SiteFeature["category"]>("work");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const visible = data.features.filter((f) => f.category === group && (f.title + " " + f.desc).toLowerCase().includes(q));
  return (
    <section className="public-section landing-explorer" id="all-tools">
      <div className="explorer-heading">
        <div>
          <span className="eyebrow orange-text">AIFekr / {pick(locale, "ابزارها", "TOOLKIT", "WERKZEUGE", "ARAÇLAR")}</span>
          <h2>{pick(locale, "فضای مناسب کارت را پیدا کن.", "Find the right workspace for your work.", "Den passenden Arbeitsbereich finden.", "İşin için doğru alanı bul.")}</h2>
          <p>{pick(locale, "هر ماژول، ابزارها و شرایط استفادهٔ خودش را دارد.", "Every module has its own tools and requirements.", "Jedes Modul hat eigene Werkzeuge und Voraussetzungen.", "Her modülün kendi araçları ve gereksinimleri vardır.")}</p>
        </div>
        <label className="explorer-search">
          <Icon name="Search" size={17} />
          <input aria-label={pick(locale, "جستجوی ماژول‌ها", "Search modules", "Module suchen", "Modül ara")} placeholder={pick(locale, "دنبال چه ابزاری هستی؟", "What tool are you looking for?", "Welches Werkzeug suchen Sie?", "Hangi aracı arıyorsun?")} value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>
      <div className="chips">
        {(["work", "create", "learn"] as const).map((g) => <button key={g} className={group === g ? "selected" : ""} aria-pressed={group === g} onClick={() => { setGroup(g); setQuery(""); }}>{g === "work" ? pick(locale, "کار و کسب‌وکار", "Work & business", "Arbeit & Business", "İş ve işletme") : g === "create" ? pick(locale, "خلاقیت", "Create", "Erstellen", "Üret") : pick(locale, "یادگیری", "Learn", "Lernen", "Öğren")}</button>)}
      </div>
      <div className="explorer-grid">{visible.map((f) => <FeatureCard key={f.slug} f={f} />)}</div>
      {!visible.length && <p className="explorer-empty" role="status">{pick(locale, "ابزاری با این نام در این دسته پیدا نشد.", "No matching tools in this category.", "Keine passenden Werkzeuge in dieser Kategorie.", "Bu kategoride eşleşen araç yok.")}</p>}
    </section>
  );
}

/** Three real guides for the landing page. */
export function LiveLandingGuides() {
  const { locale } = useApp();
  const data = site(useSite());
  return (
    <section className="public-section landing-guides" id="practical-guides">
      <div className="row-between">
        <div>
          <span className="eyebrow orange-text">AIFekr / {pick(locale, "راهنما", "PRACTICAL GUIDES", "LEITFÄDEN", "REHBERLER")}</span>
          <h2>{pick(locale, "از ابزار تا نتیجه، قدم‌به‌قدم.", "From tools to outcomes, step by step.", "Vom Werkzeug zum Ergebnis, Schritt für Schritt.", "Araçtan sonuca, adım adım.")}</h2>
        </div>
        <Link href="/guides" className="text-link">{pick(locale, "همه راهنماها", "All guides", "Alle Leitfäden", "Tüm rehberler")} ←</Link>
      </div>
      <div className="three-cols">
        {data.guides.slice(0, 3).map((g, i) => (
          <Link className="landing-guide-card" href={`/guides/${g.slug}`} key={g.slug}>
            <div><span>0{i + 1}</span><Icon name="BookOpen" size={26} /></div>
            <h3>{g.title}</h3>
            <p>{g.description}</p>
            <span className="text-link">{pick(locale, "خواندن راهنما", "Read guide", "Leitfaden lesen", "Rehberi oku")} ↗</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function LiveFeaturePage({ slug }: { slug: string }) {
  const { locale } = useApp();
  const data = site(useSite());
  const f = data.features.find((x) => x.slug === slug)!;
  const related = data.guides.filter((g) => g.related.includes(f.slug)).slice(0, 3);
  return (
    <div className="public-section">
      <section className="module-hero">
        <span className="eyebrow">AIFekr / {pick(locale, "امکانات", "FEATURES", "FUNKTIONEN", "ÖZELLİKLER")}</span>
        <h1>{f.title}</h1>
        <p>{f.desc}</p>
        <div className="domain-actions">
          <Link className="btn primary" href={f.route}>{pick(locale, "شروع استفاده", "Get started", "Loslegen", "Başla")} <Icon name="ArrowLeft" size={16} /></Link>
          <Link className="btn" href="/pricing">{pick(locale, "پکیج‌ها و قیمت", "Plans & pricing", "Pakete & Preise", "Paketler ve fiyatlar")}</Link>
        </div>
      </section>
      <section className="public-module-links">
        <h2>{pick(locale, "چه کارهایی می‌توانی انجام بدهی", "What you can do", "Was Sie tun können", "Neler yapabilirsin")}</h2>
        <div className="tool-grid">
          {f.items.map((item) => <div className="panel" key={item}><span className={`icon-chip ${CATEGORY_ACCENT[f.category]}`}><Icon name={featureIcon(f.slug)} /></span><h3>{item}</h3></div>)}
        </div>
      </section>
      <section className="panel prose">
        <h2>{pick(locale, "پیش‌نیازها و محدودیت‌ها", "Requirements and limits", "Voraussetzungen und Grenzen", "Gereksinimler ve sınırlar")}</h2>
        <p>{f.requirement}</p>
      </section>
      {related.length > 0 && <section className="public-module-links"><h2>{pick(locale, "راهنماهای مرتبط", "Related guides", "Passende Leitfäden", "İlgili rehberler")}</h2><div className="tool-grid">{related.map((g) => <Link className="panel guide-card" href={`/guides/${g.slug}`} key={g.slug}><span className="icon-chip blue"><Icon name="BookOpen" size={26} /></span><h3>{g.title}</h3><p>{g.description}</p></Link>)}</div></section>}
    </div>
  );
}

export function LiveSolutionPage({ slug }: { slug: string }) {
  const { locale } = useApp();
  const data = site(useSite());
  const s = data.solutions.find((x) => x.slug === slug)!;
  const selected = data.features.filter((f) => s.modules.includes(f.slug));
  const guide = data.guides.find((g) => g.slug === s.guide);
  return (
    <div className="public-section">
      <section className="module-hero">
        <span className="eyebrow">AIFekr / {pick(locale, "راهکارها", "SOLUTIONS", "LÖSUNGEN", "ÇÖZÜMLER")}</span>
        <h1>{s.title}</h1>
        <p>{s.description}</p>
        <div className="domain-actions">
          <Link className="btn primary" href="/register">{pick(locale, "رایگان شروع کن", "Start free", "Kostenlos starten", "Ücretsiz başlayın")} <Icon name="ArrowLeft" size={16} /></Link>
          <Link className="btn" href="/pricing">{pick(locale, "پکیج‌ها و قیمت", "Plans & pricing", "Pakete & Preise", "Paketler ve fiyatlar")}</Link>
        </div>
      </section>
      <section className="public-section steps-section">
        <h2>{pick(locale, "نمونهٔ یک جریان کاری", "A practical workflow", "Ein praktischer Arbeitsablauf", "Pratik bir iş akışı")}</h2>
        <div className="three-cols">{s.steps.map((step, i) => <div key={step.title}><b>{(i + 1).toLocaleString(locale === "fa" ? "fa-IR" : locale).padStart(2, locale === "fa" ? "۰" : "0")}</b><h3>{step.title}</h3><p>{step.body}</p></div>)}</div>
      </section>
      <section className="public-module-links"><h2>{pick(locale, "ابزارهای این راهکار", "Tools in this solution", "Werkzeuge dieser Lösung", "Bu çözümdeki araçlar")}</h2><div className="explorer-grid">{selected.map((f) => <FeatureCard key={f.slug} f={f} />)}</div></section>
      {guide && <Link className="contact-guide-link" href={`/guides/${guide.slug}`}><Icon name="BookOpen" /><span>{guide.title}</span><Icon name="ArrowUpLeft" size={18} /></Link>}
    </div>
  );
}

export function LiveGuides({ slug }: { slug?: string }) {
  const { locale } = useApp();
  const data = site(useSite());
  const [query, setQuery] = useState("");
  const guide = slug ? data.guides.find((g) => g.slug === slug)! : null;
  const updated = new Date(data.guidesUpdatedAt).toLocaleDateString(locale === "fa" ? "fa-IR" : locale, { dateStyle: "medium" });
  if (guide) {
    const tools = data.features.filter((f) => guide.related.includes(f.slug));
    return (
      <div className="public-section editorial-page">
        <Link className="text-link" href="/guides">{pick(locale, "همهٔ راهنماها", "All guides", "Alle Leitfäden", "Tüm rehberler")}</Link>
        <header className="editorial-hero">
          <span className="icon-chip blue"><Icon name="BookOpen" size={32} /></span>
          <h1>{guide.title}</h1>
          <p>{guide.description}</p>
          <small>{pick(locale, "به‌روزرسانی:", "Updated:", "Aktualisiert:", "Güncellendi:")} {updated}</small>
        </header>
        <div className="editorial-layout">
          <nav className="panel editorial-toc" aria-label={pick(locale, "فهرست راهنما", "Guide contents", "Inhaltsverzeichnis", "Rehber içeriği")}>
            <strong>{pick(locale, "در این راهنما", "In this guide", "In diesem Leitfaden", "Bu rehberde")}</strong>
            {guide.sections.map((s, i) => <a key={i} href={`#step-${i + 1}`}><span>0{i + 1}</span>{s.title}</a>)}
          </nav>
          <article className="panel editorial-document">
            {guide.sections.map((s, i) => <section id={`step-${i + 1}`} key={i}><span className="eyebrow">0{i + 1}</span><h2>{s.title}</h2><p>{s.body}</p></section>)}
          </article>
        </div>
        {tools.length > 0 && <section className="public-module-links"><h2>{pick(locale, "ابزارهای این مسیر", "Tools for this workflow", "Tools für diesen Ablauf", "Bu akışın araçları")}</h2><div className="explorer-grid">{tools.map((f) => <FeatureCard key={f.slug} f={f} />)}</div></section>}
      </div>
    );
  }
  const q = query.trim().toLowerCase();
  return (
    <div className="public-section editorial-page">
      <header className="editorial-hero center">
        <span className="eyebrow">AIFekr / {pick(locale, "راهنما", "GUIDES", "LEITFÄDEN", "REHBERLER")}</span>
        <h1>{pick(locale, "راهنمای کاربردی هوش مصنوعی برای کار و مطالعه", "Practical AI guides for work and study", "Praktische KI-Leitfäden für Arbeit und Studium", "İş ve öğrenim için uygulamalı yapay zekâ rehberleri")}</h1>
        <input className="guide-search" aria-label={pick(locale, "جستجوی راهنما", "Search guides", "Leitfäden suchen", "Rehber ara")} placeholder={pick(locale, "دنبال چه چیزی هستی؟", "What are you looking for?", "Wonach suchen Sie?", "Ne arıyorsun?")} value={query} onChange={(e) => setQuery(e.target.value)} />
      </header>
      <div className="tool-grid">
        {data.guides.filter((g) => (g.title + " " + g.description).toLowerCase().includes(q)).map((g) => (
          <Link className="panel guide-card" href={`/guides/${g.slug}`} key={g.slug}>
            <span className="icon-chip blue"><Icon name="BookOpen" size={26} /></span>
            <h2>{g.title}</h2>
            <p>{g.description}</p>
            <span className="text-link">{pick(locale, "خواندن راهنما", "Read guide", "Leitfaden lesen", "Rehberi oku")} <Icon name="ArrowLeft" size={16} /></span>
          </Link>
        ))}
      </div>
    </div>
  );
}

/** Real contact details; the site has no contact form, so none is shown. */
export function LiveContact() {
  const { locale } = useApp();
  const { contact } = site(useSite());
  const items = [
    { icon: Mail, label: pick(locale, "ایمیل", "Email", "E-Mail", "E-posta"), value: contact.email, href: `mailto:${contact.email}` },
    { icon: Phone, label: pick(locale, "تلفن / واتساپ", "Phone / WhatsApp", "Telefon / WhatsApp", "Telefon / WhatsApp"), value: contact.phone, href: `tel:${contact.phone}` },
    contact.telegram ? { icon: Send, label: "Telegram", value: contact.telegram, href: `https://t.me/${contact.telegram.replace("@", "")}` } : null,
    { icon: MapPin, label: pick(locale, "آدرس", "Address", "Adresse", "Adres"), value: contact.address, href: "" },
  ].filter((x): x is NonNullable<typeof x> => !!x);
  return (
    <div className="public-section editorial-page">
      <header className="editorial-hero">
        <span className="eyebrow">AIFekr / {pick(locale, "تماس", "CONTACT", "KONTAKT", "İLETİŞİM")}</span>
        <h1>{pick(locale, "گفتگو، شروع\nیک امکان تازه است.", "A conversation starts\na new possibility.", "Ein Gespräch eröffnet\nneue Möglichkeiten.", "Bir sohbet\nyeni bir olanak başlatır.")}</h1>
        <p>{pick(locale, "برای پشتیبانی، همکاری یا سؤال دربارهٔ پکیج‌ها با ما در ارتباط باش.", "Reach us for support, partnerships or questions about plans.", "Kontaktieren Sie uns für Support, Partnerschaften oder Fragen zu Paketen.", "Destek, iş birliği veya paketler hakkında sorular için bize ulaşın.")}</p>
      </header>
      <div className="contact-layout">
        <div className="tool-grid">
          {items.map(({ icon: I, label, value, href }) => {
            const body = <><span className="icon-chip orange"><I size={26} strokeWidth={1.75} /></span><h3>{label}</h3><p dir="ltr">{value}</p></>;
            return href ? <a key={label} className="panel" href={href} target={href.startsWith("https:") ? "_blank" : undefined} rel={href.startsWith("https:") ? "noopener noreferrer" : undefined}>{body}</a> : <div key={label} className="panel">{body}</div>;
          })}
        </div>
        <Link className="contact-guide-link" href="/guides"><Icon name="BookOpen" /><span>{pick(locale, "پاسخ را در راهنماها جستجو کن", "Find answers in the guides", "Antworten in den Leitfäden finden", "Cevapları rehberlerde bul")}</span><Icon name="ArrowUpLeft" size={18} /></Link>
      </div>
    </div>
  );
}
