"use client";
import { useEffect, useState } from "react";
import { useShell } from "./live-shell-context";
import { Button } from "./ui";
import { consumeToolStream } from "@/lib/live-stream";
import {
  newIdempotencyKey,
  LiveLoad,
  LiveModuleFrame,
  useLiveData,
  liveRows,
  type LiveRow,
} from "./live-module-kit";
import type { ModuleSpec, ViewSpec } from "@/lib/upstream/registry";

const SECTION_OPTIONS = [
  { id: "hero", fa: "هیرو (صفحه اول)", en: "Hero" },
  { id: "about", fa: "درباره ما", en: "About" },
  { id: "services", fa: "خدمات و امکانات", en: "Services / Features" },
  { id: "products", fa: "محصولات / منو", en: "Products / Menu" },
  { id: "pricing", fa: "پکیج‌ها و قیمت", en: "Pricing" },
  { id: "portfolio", fa: "نمونه‌کار و گالری", en: "Portfolio / Gallery" },
  { id: "stats", fa: "آمار و دستاوردها", en: "Stats" },
  { id: "testimonials", fa: "نظرات مشتریان", en: "Testimonials" },
  { id: "faq", fa: "سوالات متداول (FAQ)", en: "FAQ" },
  { id: "team", fa: "تیم ما", en: "Team" },
  { id: "booking", fa: "فرم رزرو / مشاوره", en: "Booking / Contact form" },
  { id: "location", fa: "آدرس و نقشه تماس", en: "Location & contact info" },
  { id: "cta", fa: "بنر اقدام پایانی", en: "Final CTA banner" },
];

const STYLES = [
  { id: "Minimal & airy", fa: "مینیمال و خلوت", en: "Minimal" },
  { id: "Modern SaaS & crisp", fa: "مدرن استارتاپی", en: "Modern SaaS" },
  { id: "Luxury & editorial", fa: "لوکس و پرستیژ", en: "Luxury" },
  { id: "Corporate & trustworthy", fa: "شرکتی و رسمی", en: "Corporate" },
  { id: "Creative & bold", fa: "خلاقانه و متفاوت", en: "Creative" },
  { id: "Calm medical & trustworthy", fa: "پزشکی و آرامش‌بخش", en: "Medical" },
  { id: "High-converting e-commerce", fa: "فروشگاهی پرفروش", en: "E-commerce" },
  { id: "Warm hospitality & lifestyle", fa: "گرم و صمیمی", en: "Hospitality" },
];

const PALETTES = [
  { id: "auto", fa: "هوشمند (بر اساس صنعت)", en: "Auto by industry", p: "#64748b", s: "#94a3b8" },
  { id: "Trust Blue & Sky", fa: "آبی اعتماد", en: "Trust Blue", p: "#2563eb", s: "#0ea5e9" },
  { id: "Medical Emerald & Mint", fa: "سبز طبیعی / پزشکی", en: "Emerald Green", p: "#059669", s: "#10b981" },
  { id: "Navy & Gold Luxury", fa: "سرمه‌ای و طلایی", en: "Navy & Gold", p: "#1e293b", s: "#d4af37" },
  { id: "Modern Violet & Cyan", fa: "بنفش مدرن SaaS", en: "Violet & Cyan", p: "#7c3aed", s: "#06b6d4" },
  { id: "Rose & Warm Amber", fa: "مرجانی و گرم", en: "Rose & Warm", p: "#e11d48", s: "#f59e0b" },
  { id: "Monochrome Minimal", fa: "مینیمال سیاه‌وسفید", en: "Monochrome", p: "#111827", s: "#6b7280" },
  { id: "Energetic Orange", fa: "نارنجی پرانرژی", en: "Energetic Orange", p: "#ea580c", s: "#f59e0b" },
];

const PRESETS = [
  {
    fa: "کلینیک و پزشکی",
    en: "Clinic",
    industry: "کلینیک تخصصی پزشکی / دندانپزشکی",
    style: "Calm medical & trustworthy",
    themeMode: "light",
    colorId: "Medical Emerald & Mint",
    ctaText: "رزرو نوبت آنلاین",
    sections: ["hero", "services", "team", "stats", "testimonials", "faq", "booking", "location"],
    goal: "دریافت نوبت و مشاوره اولیه از بیماران",
  },
  {
    fa: "فروشگاه آنلاین",
    en: "E-commerce",
    industry: "فروشگاه اینترنتی محصولات تخصصی",
    style: "High-converting e-commerce",
    themeMode: "light",
    colorId: "Monochrome Minimal",
    ctaText: "مشاهده محصولات",
    sections: ["hero", "products", "stats", "testimonials", "faq", "cta"],
    goal: "نمایش پرفروش‌ترین محصولات و افزایش سفارش",
  },
  {
    fa: "آژانس و مشاوره",
    en: "Agency",
    industry: "آژانس دیجیتال مارکتینگ و مشاوره کسب‌وکار",
    style: "Corporate & trustworthy",
    themeMode: "dark",
    colorId: "Modern Violet & Cyan",
    ctaText: "درخواست مشاوره رایگان",
    sections: ["hero", "services", "portfolio", "stats", "pricing", "testimonials", "booking"],
    goal: "جذب سرنخ B2B و رزرو جلسه شناخت",
  },
  {
    fa: "رستوران و کافه",
    en: "Café",
    industry: "کافه و رستوران بوتیک",
    style: "Warm hospitality & lifestyle",
    themeMode: "light",
    colorId: "Navy & Gold Luxury",
    ctaText: "مشاهده منو و رزرو میز",
    sections: ["hero", "about", "products", "portfolio", "testimonials", "location"],
    goal: "نمایش فضا، منو و رزرو میز",
  },
  {
    fa: "املاک و اقامتگاه",
    en: "Real Estate",
    industry: "مشاور املاک و اجاره اقامتگاه / ویلا",
    style: "Luxury & editorial",
    themeMode: "light",
    colorId: "Navy & Gold Luxury",
    ctaText: "مشاهده فایل‌های ویژه",
    sections: ["hero", "products", "services", "stats", "testimonials", "booking", "location"],
    goal: "معرفی ملک‌های برگزیده و ثبت درخواست بازدید",
  },
  {
    fa: "استارتاپ SaaS",
    en: "SaaS",
    industry: "نرم‌افزار ابری / اپلیکیشن آنلاین",
    style: "Modern SaaS & crisp",
    themeMode: "dark",
    colorId: "Trust Blue & Sky",
    ctaText: "شروع رایگان",
    sections: ["hero", "services", "stats", "pricing", "faq", "cta"],
    goal: "ثبت‌نام کاربران جدید در پلن رایگان",
  },
  {
    fa: "آکادمی و دوره",
    en: "Academy",
    industry: "آموزشگاه آنلاین و فروش دوره‌های تخصصی",
    style: "Modern SaaS & crisp",
    themeMode: "light",
    colorId: "Trust Blue & Sky",
    ctaText: "ثبت‌نام در دوره",
    sections: ["hero", "about", "services", "pricing", "testimonials", "faq", "cta"],
    goal: "ثبت‌نام دانشجو و نمایش سرفصل‌ها",
  },
  {
    fa: "برند شخصی",
    en: "Portfolio",
    industry: "نمونه‌کار و برند شخصی متخصص / فریلنسر",
    style: "Minimal & airy",
    themeMode: "auto",
    colorId: "auto",
    ctaText: "شروع همکاری",
    sections: ["hero", "about", "portfolio", "services", "testimonials", "booking"],
    goal: "معرفی تخصص، نمونه‌کارها و دریافت پروژه",
  },
];

export function LiveWebsite({
  module,
  view,
}: {
  module: ModuleSpec;
  view: ViewSpec;
}) {
  const fa = useShell()!.lang === "fa";
  const r = useLiveData("/api/website-designer/list");
  const costs = useLiveData("/api/credits/costs");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Brief state — defaults to "auto" palette/theme so we NEVER force orange!
  const [businessName, setBusinessName] = useState("");
  const [tagline, setTagline] = useState("");
  const [industry, setIndustry] = useState("");
  const [audience, setAudience] = useState("");
  const [goal, setGoal] = useState("");
  const [prompt, setPrompt] = useState("");
  const [themeMode, setThemeMode] = useState<"auto" | "light" | "dark">("auto");
  const [language, setLanguage] = useState<"fa" | "en" | "bilingual">(fa ? "fa" : "en");
  const [style, setStyle] = useState("Minimal & airy");
  const [colorId, setColorId] = useState("auto");
  const [customPrimary, setCustomPrimary] = useState("#2563eb");
  const [customSecondary, setCustomSecondary] = useState("#0ea5e9");
  const [useCustomHex, setUseCustomHex] = useState(false);
  const [pickedSections, setPickedSections] = useState<string[]>([
    "hero",
    "about",
    "services",
    "stats",
    "testimonials",
    "faq",
    "booking",
  ]);
  const [ctaText, setCtaText] = useState("");
  const [ctaUrl, setCtaUrl] = useState("");
  const [offers, setOffers] = useState("");
  const [phone, setPhone] = useState("");
  const [instagram, setInstagram] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [referenceNotes, setReferenceNotes] = useState("");

  // Stream generation state
  const [genState, setGenState] = useState<"idle" | "running" | "complete" | "failed">("idle");
  const [genChars, setGenChars] = useState(0);
  const [genError, setGenError] = useState("");
  const [idempKey, setIdempKey] = useState(() => newIdempotencyKey());

  const rates = costs.data?.costs as LiveRow | undefined;
  const creditCost =
    typeof rates?.tool_website_designer === "number"
      ? rates.tool_website_designer
      : typeof rates?.tool === "number"
        ? rates.tool
        : 10;

  function applyPreset(p: (typeof PRESETS)[number]) {
    setIndustry(p.industry);
    setStyle(p.style);
    setThemeMode(p.themeMode as "auto" | "light" | "dark");
    setColorId(p.colorId);
    setUseCustomHex(false);
    setCtaText(p.ctaText);
    setGoal(p.goal);
    setPickedSections(p.sections);
  }

  function toggleSection(id: string) {
    setPickedSections((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function runGenerate(payload: Record<string, unknown>) {
    setGenError("");
    setGenChars(0);
    setGenState("running");
    try {
      let createdId: string | null = null;
      let count = 0;
      const response = await fetch("/api/website-designer/generate", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempKey,
        },
        body: JSON.stringify(payload),
      });
      await consumeToolStream(response, (e) => {
        if (typeof e.text === "string") {
          count += e.text.length;
          setGenChars(count);
        }
        if (typeof e.siteId === "string") {
          createdId = e.siteId;
        }
      });
      setGenState("complete");
      setIdempKey(newIdempotencyKey());
      r.reload();
      if (createdId) setSelectedId(createdId);
    } catch (e) {
      setGenState("failed");
      setGenError(e instanceof Error ? e.message : fa ? "خطا در ساخت وب‌سایت" : "Generation failed");
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!businessName.trim() || !industry.trim()) {
      setGenError(fa ? "لطفاً نام کسب‌وکار و حوزهٔ فعالیت را وارد کن." : "Please enter business name and industry.");
      return;
    }
    const chosenPalette = PALETTES.find((p) => p.id === colorId);
    const sectionLabels = pickedSections.map((id) => {
      const s = SECTION_OPTIONS.find((x) => x.id === id);
      return s ? (language === "en" ? s.en : s.fa) : id;
    });
    void runGenerate({
      businessName: businessName.trim(),
      tagline: tagline.trim(),
      industry: industry.trim(),
      audience: audience.trim(),
      goal: goal.trim(),
      prompt: prompt.trim(),
      themeMode,
      language,
      style,
      colorPref: useCustomHex ? "Custom brand colors" : colorId,
      primaryColor: useCustomHex
        ? customPrimary
        : chosenPalette && chosenPalette.id !== "auto"
          ? chosenPalette.p
          : "",
      secondaryColor: useCustomHex
        ? customSecondary
        : chosenPalette && chosenPalette.id !== "auto"
          ? chosenPalette.s
          : "",
      sections: sectionLabels,
      ctaText: ctaText.trim(),
      ctaUrl: ctaUrl.trim(),
      offers: offers.trim(),
      phone: phone.trim(),
      instagram: instagram.trim(),
      email: email.trim(),
      address: address.trim(),
      referenceNotes: referenceNotes.trim(),
    });
  }

  const sites = liveRows(r.data?.sites);

  return (
    <LiveModuleFrame module={module} view={view}>
      {view.id === "brief" && (
        <form className="panel" onSubmit={handleSubmit} style={{ display: "grid", gap: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
            <div>
              <h3 style={{ marginBottom: 4 }}>
                {fa ? "استودیو طراحی وب‌سایت با هوش مصنوعی" : "AI Website Design Studio"}
              </h3>
              <p style={{ fontSize: 13 }}>
                {fa
                  ? "هر رنگ، سبک، زبان و بخشی که می‌خواهی انتخاب کن — سایت دقیقاً بر اساس برند خودت ساخته می‌شود."
                  : "Pick any colors, style, language, and sections — generated strictly for your brand."}
              </p>
            </div>
            <div
              style={{
                display: "flex",
                gap: 8,
                alignItems: "center",
                padding: "6px 12px",
                borderRadius: 999,
                background: "var(--surface-2)",
                border: "1px solid var(--border-strong)",
                fontSize: 13,
              }}
            >
              <LiveLoad {...costs} />
              <strong>
                {fa ? `هزینه: ${creditCost} کردیت` : `Cost: ${creditCost} credits`}
              </strong>
            </div>
          </div>

          {/* 1-Click Industry Presets */}
          <div>
            <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 8 }}>
              {fa ? "شروع سریع با الگوی آماده (اختیاری):" : "Quick-start presets (optional):"}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {PRESETS.map((p) => (
                <button
                  key={p.en}
                  type="button"
                  onClick={() => applyPreset(p)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 999,
                    background: "var(--surface-2)",
                    border: "1px solid var(--border-strong)",
                    fontSize: 12,
                  }}
                >
                  {fa ? p.fa : p.en}
                </button>
              ))}
            </div>
          </div>

          {/* Core Brand Fields */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
            <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
              <span>{fa ? "نام برند یا کسب‌وکار *" : "Business name *"}</span>
              <input
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder={fa ? "مثلاً کلینیک دندانپزشکی مهر" : "e.g. Mehr Dental Clinic"}
                style={inputStyle}
              />
            </label>
            <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
              <span>{fa ? "حوزهٔ فعالیت / صنعت *" : "Industry *"}</span>
              <input
                required
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder={fa ? "مثلاً دندانپزشکی، کافه، فروشگاه لباس" : "e.g. Dental clinic, Café, Apparel"}
                style={inputStyle}
              />
            </label>
            <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
              <span>{fa ? "شعار یا توضیح کوتاه" : "Tagline"}</span>
              <input
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder={fa ? "مثلاً لبخندی مطمئن با تجهیزات روز" : "e.g. Modern care with confidence"}
                style={inputStyle}
              />
            </label>
          </div>

          {/* Freeform Vision Prompt */}
          <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
            <span>
              {fa
                ? "توضیح آزاد (هر چه دربارهٔ کسب‌وکار، حس‌وحال یا امکانات می‌خواهی بنویس)"
                : "Describe your dream website in your own words"}
            </span>
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                fa
                  ? "مثلاً: یک سایت روشن، شیک و قابل اعتماد برای کلینیک زیبایی می‌خواهم با فرم نوبت‌دهی در بالای صفحه، معرفی خدمات، گالری قبل/بعد و سوالات متداول..."
                  : "e.g. A calm, trustworthy light website with an above-the-fold booking form, services showcase, testimonials, and FAQ..."
              }
              style={{ ...inputStyle, resize: "vertical" }}
            />
          </label>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
            <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
              <span>{fa ? "مخاطب هدف" : "Target audience"}</span>
              <input
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                placeholder={fa ? "مثلاً خانواده‌ها و جوانان ساکن تهران" : "e.g. Young professionals"}
                style={inputStyle}
              />
            </label>
            <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
              <span>{fa ? "هدف اصلی سایت (Conversion)" : "Primary goal"}</span>
              <input
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder={fa ? "مثلاً رزرو مشاوره، فروش محصول یا تماس" : "e.g. Book calls, sell products"}
                style={inputStyle}
              />
            </label>
          </div>

          {/* Theme Mode + Language */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
            <div>
              <div style={{ fontSize: 13, marginBottom: 8 }}>
                {fa ? "روشنایی قالب (Theme):" : "Theme polarity:"}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {(
                  [
                    ["auto", "انتخاب هوشمند", "Auto"],
                    ["light", "روشن (Light)", "Light"],
                    ["dark", "تیره (Dark)", "Dark"],
                  ] as const
                ).map(([v, faL, enL]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setThemeMode(v)}
                    style={chipStyle(themeMode === v)}
                  >
                    {fa ? faL : enL}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 13, marginBottom: 8 }}>
                {fa ? "زبان و جهت صفحه:" : "Language & direction:"}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {(
                  [
                    ["fa", "فارسی (RTL)", "Persian (RTL)"],
                    ["en", "انگلیسی (LTR)", "English (LTR)"],
                    ["bilingual", "دوزبانه", "Bilingual"],
                  ] as const
                ).map(([v, faL, enL]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setLanguage(v)}
                    style={chipStyle(language === v)}
                  >
                    {fa ? faL : enL}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Color Palette Picker (Never forces orange!) */}
          <div>
            <div style={{ fontSize: 13, marginBottom: 8 }}>
              {fa ? "پالت رنگ برند (کاملاً انتخابی):" : "Brand color palette (your choice):"}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              {PALETTES.map((pal) => {
                const active = !useCustomHex && colorId === pal.id;
                return (
                  <button
                    key={pal.id}
                    type="button"
                    onClick={() => {
                      setUseCustomHex(false);
                      setColorId(pal.id);
                    }}
                    style={{
                      ...chipStyle(active),
                      display: "flex",
                      alignItems: "center",
                      gap: 7,
                    }}
                  >
                    <span
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: 999,
                        background: `linear-gradient(135deg, ${pal.p} 50%, ${pal.s} 50%)`,
                        border: "1px solid rgba(255,255,255,0.25)",
                      }}
                    />
                    {fa ? pal.fa : pal.en}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setUseCustomHex(true)}
                style={chipStyle(useCustomHex)}
              >
                {fa ? "رنگ دلخواه من" : "Custom hex"}
              </button>
            </div>
            {useCustomHex && (
              <div style={{ display: "flex", gap: 16, marginTop: 10, flexWrap: "wrap", fontSize: 13 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span>{fa ? "رنگ اصلی:" : "Primary:"}</span>
                  <input type="color" value={customPrimary} onChange={(e) => setCustomPrimary(e.target.value)} />
                  <code dir="ltr">{customPrimary}</code>
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span>{fa ? "رنگ مکمل:" : "Accent:"}</span>
                  <input type="color" value={customSecondary} onChange={(e) => setCustomSecondary(e.target.value)} />
                  <code dir="ltr">{customSecondary}</code>
                </label>
              </div>
            )}
          </div>

          {/* Style Selector */}
          <div>
            <div style={{ fontSize: 13, marginBottom: 8 }}>
              {fa ? "سبک و حس‌وحال طراحی:" : "Visual design style:"}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {STYLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStyle(s.id)}
                  style={chipStyle(style === s.id)}
                >
                  {fa ? s.fa : s.en}
                </button>
              ))}
            </div>
          </div>

          {/* Clickable Section Chips */}
          <div>
            <div style={{ fontSize: 13, marginBottom: 8 }}>
              {fa
                ? `بخش‌های صفحه (${pickedSections.length} انتخاب شده):`
                : `Page sections (${pickedSections.length} selected):`}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {SECTION_OPTIONS.map((sec) => {
                const active = pickedSections.includes(sec.id);
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => toggleSection(sec.id)}
                    style={chipStyle(active)}
                  >
                    {active ? "✓ " : "+ "}
                    {fa ? sec.fa : sec.en}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Collapsible Advanced Contact & Content Details */}
          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              style={{ fontSize: 13, color: "var(--primary)", fontWeight: 600 }}
            >
              {showAdvanced
                ? fa
                  ? "− بستن اطلاعات تماس، دکمه اقدام و جزئیات پیشرفته"
                  : "− Hide contact info, CTA & advanced notes"
                : fa
                  ? "+ افزودن اطلاعات تماس واقعی، محصولات/قیمت‌ها و دکمه CTA (توصیه‌شده)"
                  : "+ Add real contact info, offers & CTA notes (recommended)"}
            </button>
            {showAdvanced && (
              <div style={{ display: "grid", gap: 12, marginTop: 12 }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
                  <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
                    <span>{fa ? "متن دکمه اصلی (CTA)" : "Primary CTA label"}</span>
                    <input
                      value={ctaText}
                      onChange={(e) => setCtaText(e.target.value)}
                      placeholder={fa ? "مثلاً رزرو مشاوره رایگان" : "e.g. Book a call"}
                      style={inputStyle}
                    />
                  </label>
                  <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
                    <span>{fa ? "لینک دکمه اصلی (اختیاری)" : "CTA link (optional)"}</span>
                    <input
                      dir="ltr"
                      value={ctaUrl}
                      onChange={(e) => setCtaUrl(e.target.value)}
                      placeholder="https://..."
                      style={inputStyle}
                    />
                  </label>
                </div>
                <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
                  <span>{fa ? "خدمات / محصولات / قیمت‌ها (اختیاری)" : "Key services / products / pricing"}</span>
                  <textarea
                    rows={2}
                    value={offers}
                    onChange={(e) => setOffers(e.target.value)}
                    placeholder={fa ? "مثلاً: ویزیت اولیه، طراحی سایت شرکتی (۱۵ میلیون)، سئو ماهانه" : "e.g. Starter $29, Pro $79..."}
                    style={{ ...inputStyle, resize: "vertical" }}
                  />
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
                  <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
                    <span>{fa ? "تلفن / واتس‌اپ واقعی" : "Phone / WhatsApp"}</span>
                    <input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} style={inputStyle} />
                  </label>
                  <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
                    <span>{fa ? "آیدی اینستاگرام" : "Instagram"}</span>
                    <input dir="ltr" value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@yourbrand" style={inputStyle} />
                  </label>
                  <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
                    <span>{fa ? "ایمیل" : "Email"}</span>
                    <input dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} style={inputStyle} />
                  </label>
                  <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
                    <span>{fa ? "شهر / آدرس" : "City / Address"}</span>
                    <input value={address} onChange={(e) => setAddress(e.target.value)} style={inputStyle} />
                  </label>
                </div>
                <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
                  <span>{fa ? "الهام و نکات ویژه طراحی (اختیاری)" : "Reference vibe / extra notes"}</span>
                  <textarea
                    rows={2}
                    value={referenceNotes}
                    onChange={(e) => setReferenceNotes(e.target.value)}
                    placeholder={fa ? "مثلاً: شبیه طراحی Apple، بسیار تمیز، بدون انیمیشن شلوغ" : "e.g. Clean like Apple/Stripe, minimal motion"}
                    style={{ ...inputStyle, resize: "vertical" }}
                  />
                </label>
              </div>
            )}
          </div>

          {/* Submit bar */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <Button type="submit" variant="primary" disabled={genState === "running"}>
              {genState === "running"
                ? fa
                  ? "در حال طراحی وب‌سایت…"
                  : "Designing website…"
                : fa
                  ? `ساخت وب‌سایت (${creditCost} کردیت)`
                  : `Generate website (${creditCost} credits)`}
            </Button>
            {genState === "running" && (
              <span role="status" style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                {fa
                  ? `کد دریافت‌شده: ${genChars.toLocaleString("fa-IR")} نویسه`
                  : `Received: ${genChars.toLocaleString()} chars`}
              </span>
            )}
            {genState === "complete" && (
              <span role="status" style={{ fontSize: 13, color: "var(--success)" }}>
                {fa ? "وب‌سایت ساخته شد و پیش‌نمایش آن باز شد!" : "Website created and preview opened!"}
              </span>
            )}
            {genError && (
              <span role="alert" style={{ fontSize: 13, color: "var(--danger)" }}>
                {genError}
              </span>
            )}
          </div>
        </form>
      )}

      {/* Selected Site Live Preview & AI Refinement Studio */}
      {selectedId && (
        <PreviewStudio
          key={selectedId}
          id={selectedId}
          creditCost={creditCost}
          onClose={() => setSelectedId(null)}
          onDeleted={() => {
            setSelectedId(null);
            r.reload();
          }}
          onEditSubmit={async (editInstructions, bizName) => {
            await runGenerate({
              previousSiteId: selectedId,
              editInstructions,
              businessName: bizName,
            });
          }}
          isEditing={genState === "running"}
        />
      )}

      {/* Saved Websites Library */}
      <section className="panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
          <h3>{fa ? "وب‌سایت‌های ساخته‌شده" : "Saved websites"}</h3>
          <a href="/seo" className="btn" style={{ fontSize: 12 }}>
            {fa ? "مدیریت و ممیزی سئو ←" : "Manage SEO →"}
          </a>
        </div>
        <LiveLoad {...r} />
        {r.data && sites.length === 0 && (
          <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
            {fa ? "هنوز وب‌سایتی نساخته‌ای؛ فرم بالا را پر کن و اولین سایتت را تحویل بگیر." : "No websites yet. Fill out the brief above to create your first site."}
          </p>
        )}
        {sites.length > 0 && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(270px, 1fr))", gap: 12 }}>
            {sites.map((site) => {
              const sid = String(site.id);
              const active = sid === selectedId;
              return (
                <article
                  key={sid}
                  style={{
                    padding: 14,
                    borderRadius: 14,
                    background: "var(--surface-2)",
                    border: active ? "1px solid var(--primary)" : "1px solid var(--border)",
                    display: "grid",
                    gap: 8,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                    <strong style={{ fontSize: 14 }}>{String(site.businessName || "")}</strong>
                    <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                      {String(site.sizeKB ?? "")} KB
                    </span>
                  </div>
                  {Boolean(site.industry || site.themeMode || site.language) && (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", fontSize: 11, color: "var(--text-secondary)" }}>
                      {site.industry ? <span style={tagStyle}>{String(site.industry)}</span> : null}
                      {site.themeMode ? <span style={tagStyle}>{String(site.themeMode)}</span> : null}
                      {site.language ? <span style={tagStyle}>{String(site.language).toUpperCase()}</span> : null}
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                    <Button variant={active ? "primary" : undefined} onClick={() => setSelectedId(sid)}>
                      {fa ? "پیش‌نمایش و ویرایش" : "Preview & edit"}
                    </Button>
                    <a
                      className="btn"
                      href={`/api/website-designer/${encodeURIComponent(sid)}?download=1`}
                      download
                    >
                      {fa ? "دانلود HTML" : "Download"}
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </LiveModuleFrame>
  );
}

function PreviewStudio({
  id,
  creditCost,
  onClose,
  onDeleted,
  onEditSubmit,
  isEditing,
}: {
  id: string;
  creditCost: number;
  onClose: () => void;
  onDeleted: () => void;
  onEditSubmit: (instructions: string, businessName: string) => Promise<void>;
  isEditing: boolean;
}) {
  const fa = useShell()!.lang === "fa";
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [device, setDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const [copied, setCopied] = useState(false);
  const [editText, setEditText] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    void fetch("/api/website-designer/" + encodeURIComponent(id), {
      credentials: "include",
      cache: "no-store",
      signal: abort.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then(setHtml)
      .catch((e) => {
        if (!abort.signal.aborted) setError(e.message);
      });
    return () => abort.abort();
  }, [id]);

  const width = device === "mobile" ? 390 : device === "tablet" ? 768 : "100%";

  return (
    <section className="panel" style={{ display: "grid", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" onClick={() => setTab("preview")} style={chipStyle(tab === "preview")}>
            {fa ? "پیش‌نمایش زنده" : "Live preview"}
          </button>
          <button type="button" onClick={() => setTab("code")} style={chipStyle(tab === "code")}>
            {fa ? "کد HTML" : "HTML code"}
          </button>
          {tab === "preview" && (
            <>
              <button type="button" onClick={() => setDevice("desktop")} style={chipStyle(device === "desktop")}>
                {fa ? "دسکتاپ" : "Desktop"}
              </button>
              <button type="button" onClick={() => setDevice("tablet")} style={chipStyle(device === "tablet")}>
                {fa ? "تبلت" : "Tablet"}
              </button>
              <button type="button" onClick={() => setDevice("mobile")} style={chipStyle(device === "mobile")}>
                {fa ? "موبایل" : "Mobile"}
              </button>
            </>
          )}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {html && (
            <Button
              onClick={() => {
                navigator.clipboard.writeText(html).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                });
              }}
            >
              {copied ? (fa ? "کپی شد ✓" : "Copied ✓") : fa ? "کپی HTML" : "Copy HTML"}
            </Button>
          )}
          <a
            className="btn"
            href={`/api/website-designer/${encodeURIComponent(id)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {fa ? "باز کردن تمام‌صفحه" : "Open full"}
          </a>
          <a
            className="btn"
            href={`/api/website-designer/${encodeURIComponent(id)}?download=1`}
            download
          >
            {fa ? "دانلود HTML" : "Download HTML"}
          </a>
          <Button
            onClick={async () => {
              if (!window.confirm(fa ? "این وب‌سایت حذف شود؟" : "Delete this website?")) return;
              const res = await fetch("/api/website-designer/" + encodeURIComponent(id), {
                method: "DELETE",
                credentials: "include",
              });
              if (res.ok) onDeleted();
            }}
          >
            {fa ? "حذف" : "Delete"}
          </Button>
          <Button onClick={onClose}>{fa ? "بستن" : "Close"}</Button>
        </div>
      </div>

      {error ? (
        <p role="alert">{error}</p>
      ) : html === null ? (
        <p role="status">{fa ? "در حال دریافت پیش‌نمایش…" : "Loading preview…"}</p>
      ) : tab === "code" ? (
        <textarea
          readOnly
          dir="ltr"
          value={html}
          rows={20}
          style={{ ...inputStyle, fontFamily: "ui-monospace, monospace", fontSize: 12 }}
        />
      ) : (
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            background: "var(--surface-0)",
            border: "1px solid var(--border)",
            borderRadius: 12,
            padding: device === "desktop" ? 0 : 16,
            overflowX: "auto",
          }}
        >
          <iframe
            title={fa ? "پیش‌نمایش سایت" : "Website preview"}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            srcDoc={html}
            style={{
              width,
              maxWidth: "100%",
              height: 680,
              border: 0,
              borderRadius: device === "desktop" ? 12 : 16,
              background: "#fff",
            }}
          />
        </div>
      )}

      {/* Iterative AI refinement bar */}
      {html && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!editText.trim()) return;
            void onEditSubmit(editText.trim(), "");
            setEditText("");
          }}
          style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", paddingTop: 6 }}
        >
          <input
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            placeholder={
              fa
                ? "می‌خواهی چیزی تغییر کند؟ مثلاً: رنگ دکمه‌ها را آبی‌تر کن و بخش قیمت‌گذاری اضافه کن…"
                : "Want a change? e.g. Make buttons teal, add a pricing table…"
            }
            style={{ ...inputStyle, flex: "1 1 280px" }}
          />
          <Button type="submit" variant="primary" disabled={isEditing || !editText.trim()}>
            {fa ? `ویرایش با هوش مصنوعی (${creditCost} کردیت)` : `Refine with AI (${creditCost} cr)`}
          </Button>
        </form>
      )}
    </section>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 12px",
  borderRadius: 10,
  background: "var(--surface-2)",
  border: "1px solid var(--border-strong)",
  color: "var(--text-primary)",
  fontSize: 13,
};

function chipStyle(active: boolean): React.CSSProperties {
  return {
    padding: "6px 12px",
    borderRadius: 999,
    fontSize: 12,
    border: active ? "1px solid var(--primary)" : "1px solid var(--border-strong)",
    background: active ? "rgba(234,88,12,0.16)" : "var(--surface-2)",
    color: active ? "var(--text-primary)" : "var(--text-secondary)",
    fontWeight: active ? 600 : 400,
  };
}

const tagStyle: React.CSSProperties = {
  padding: "2px 8px",
  borderRadius: 999,
  background: "var(--surface-3)",
};
