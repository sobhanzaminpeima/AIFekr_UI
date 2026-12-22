// Persian (and en/de/tr) names for codes the backend stores: plan codes and
// the module/feature code written on each credit charge. Raw codes such as
// STUDENT_QUARTERLY or crm.agent-run must never reach a user's screen.
type Four = readonly [string, string, string, string];
const COL = { fa: 0, en: 1, de: 2, tr: 3 } as const;
const col = (lang: string) => COL[(lang in COL ? lang : "en") as keyof typeof COL];

const PLANS: Record<string, Four> = {
  FREE: ["رایگان", "Free", "Kostenlos", "Ücretsiz"],
  BASIC: ["پایه", "Basic", "Basis", "Temel"],
  ECHO: ["اکو", "Echo", "Echo", "Echo"],
  PLUS: ["پلاس", "Plus", "Plus", "Plus"],
  PRO: ["حرفه‌ای", "Pro", "Pro", "Pro"],
  ALPHA: ["آلفا", "Alpha", "Alpha", "Alpha"],
  TEAM: ["تیمی", "Team", "Team", "Takım"],
  BUSINESS: ["کسب‌وکار", "Business", "Business", "İşletme"],
  STARTER_USD: ["استارتر", "Starter", "Starter", "Starter"],
  PLUS_USD: ["پلاس", "Plus", "Plus", "Plus"],
  PRO_USD: ["حرفه‌ای", "Pro", "Pro", "Pro"],
  ULTRA_USD: ["اولترا", "Ultra", "Ultra", "Ultra"],
  STUDENT_MONTHLY: ["دانشجویی ماهانه", "Student monthly", "Studierende monatlich", "Öğrenci aylık"],
  STUDENT_QUARTERLY: ["دانشجویی سه‌ماهه", "Student 3 months", "Studierende 3 Monate", "Öğrenci 3 aylık"],
  STUDENT_FIRST_THREE_MONTHS: ["دانشجویی سه ماه اول", "Student first 3 months", "Studierende erste 3 Monate", "Öğrenci ilk 3 ay"],
  STUDENT: ["دانشجویی", "Student", "Studierende", "Öğrenci"],
};
const PLAN_WORDS: Record<string, Four> = {
  STUDENT: ["دانشجویی", "Student", "Studierende", "Öğrenci"], MONTHLY: ["ماهانه", "monthly", "monatlich", "aylık"],
  QUARTERLY: ["سه‌ماهه", "3 months", "3 Monate", "3 aylık"], YEARLY: ["سالانه", "yearly", "jährlich", "yıllık"],
  ANNUAL: ["سالانه", "annual", "jährlich", "yıllık"], USD: ["", "", "", ""],
};

/** A plan code as words: "STUDENT_QUARTERLY" → "دانشجویی سه‌ماهه". Names that are already words pass through. */
export function planName(code: string | null | undefined, lang: string): string {
  if (!code) return "—";
  const known = PLANS[code.toUpperCase()];
  if (known) return known[col(lang)];
  if (!/^[A-Z0-9]+(_[A-Z0-9]+)*$/.test(code)) return code;
  return code.split("_").map((w) => PLAN_WORDS[w]?.[col(lang)] ?? PLANS[w]?.[col(lang)] ?? w.charAt(0) + w.slice(1).toLowerCase()).filter(Boolean).join(" ");
}

const MODULES: Record<string, Four> = {
  chat: ["چت", "Chat", "Chat", "Sohbet"], image: ["ساخت تصویر", "Image", "Bild", "Görsel"], video: ["ساخت ویدیو", "Video", "Video", "Video"],
  "video-factory": ["کارخانهٔ ویدیو", "Video Factory", "Video Factory", "Video Fabrikası"], music: ["ساخت موسیقی", "Music", "Musik", "Müzik"],
  voice: ["دستیار صوتی", "Voice agent", "Sprachassistent", "Sesli asistan"], voice_agent: ["دستیار صوتی", "Voice agent", "Sprachassistent", "Sesli asistan"],
  voice_studio: ["ساخت صدا", "Voice generation", "Sprachgenerierung", "Ses üretimi"], live: ["گفت‌وگوی زنده", "Live conversation", "Live-Gespräch", "Canlı sohbet"],
  "live.realtime": ["گفت‌وگوی زنده", "Live conversation", "Live-Gespräch", "Canlı sohbet"], video_factory: ["کارخانهٔ ویدیو", "Video Factory", "Video Factory", "Video Fabrikası"],
  starter: ["بستهٔ شروع", "Starter pack", "Starterpaket", "Başlangıç paketi"],
  CHAT: ["چت", "Chat", "Chat", "Sohbet"], FITNESS: ["فیت", "Fit", "Fit", "Fit"],
  settlement: ["تسویهٔ هزینه", "Settlement", "Abrechnung", "Mutabakat"], "voice_studio.settle": ["ساخت صدا", "Voice generation", "Sprachgenerierung", "Ses üretimi"],
  fitness: ["فیت", "Fit", "Fit", "Fit"], student: ["دانشجو", "Student", "Studium", "Öğrenci"], startup: ["استارتاپ", "Startup", "Startup", "Girişim"],
  "startup.generate": ["ایدهٔ استارتاپ", "Startup ideas", "Startup-Ideen", "Girişim fikirleri"], referral: ["پاداش دعوت", "Referral bonus", "Empfehlungsbonus", "Davet ödülü"],
  activation_bonus: ["هدیهٔ فعال‌سازی", "Activation bonus", "Aktivierungsbonus", "Aktivasyon hediyesi"], seo: ["سئو", "SEO", "SEO", "SEO"],
  "seo.analyze": ["تحلیل سئو", "SEO analysis", "SEO-Analyse", "SEO analizi"], "seo.audit-fix": ["اصلاح سئو", "SEO fix", "SEO-Korrektur", "SEO düzeltme"],
  "seo.improve": ["بهبود سئو", "SEO improvement", "SEO-Verbesserung", "SEO iyileştirme"], "seo.pipeline": ["تولید محتوای سئو", "SEO content", "SEO-Inhalte", "SEO içeriği"],
  "seo.suggest": ["پیشنهاد سئو", "SEO suggestions", "SEO-Vorschläge", "SEO önerileri"], social: ["شبکه‌های اجتماعی", "Social", "Social", "Sosyal"],
  "social.generate": ["تولید پست", "Post writing", "Beitrag schreiben", "Gönderi yazma"], "social.competitors": ["تحلیل رقبا", "Competitor analysis", "Wettbewerbsanalyse", "Rakip analizi"],
  "social.ig-image": ["تصویر اینستاگرام", "Instagram image", "Instagram-Bild", "Instagram görseli"], "social.ig-report": ["گزارش اینستاگرام", "Instagram report", "Instagram-Bericht", "Instagram raporu"],
  "social.instagram-auto-reply": ["پاسخ خودکار اینستاگرام", "Instagram auto reply", "Instagram-Autoantwort", "Instagram otomatik yanıt"],
  "business-doctor": ["دکتر کسب‌وکار", "Business Doctor", "Business Doctor", "İşletme Doktoru"], meeting: ["اتاق جلسه", "Meeting room", "Besprechungsraum", "Toplantı odası"],
  ceo: ["مشاور مدیرعامل", "CEO advisor", "CEO-Berater", "CEO danışmanı"], "ceo.auto-run": ["مشاور مدیرعامل", "CEO advisor", "CEO-Berater", "CEO danışmanı"],
  "ceo.boardroom": ["اتاق هیئت‌مدیره", "Boardroom", "Vorstandsraum", "Yönetim kurulu"], "ceo.followup-drafts": ["پیش‌نویس پیگیری", "Follow-up drafts", "Follow-up-Entwürfe", "Takip taslakları"],
  "ceo.orchestrator-run": ["مشاور مدیرعامل", "CEO advisor", "CEO-Berater", "CEO danışmanı"], "ceo.question": ["پرسش از مشاور", "Advisor question", "Beraterfrage", "Danışman sorusu"],
  "crm.agency-report": ["گزارش آژانس", "Agency report", "Agenturbericht", "Ajans raporu"], "crm.agent-run": ["دستیار CRM", "CRM assistant", "CRM-Assistent", "CRM asistanı"],
  "crm.host-assistant": ["دستیار میزبان", "Host assistant", "Gastgeber-Assistent", "Ev sahibi asistanı"], "crm.lead-matcher": ["تطبیق سرنخ", "Lead matching", "Lead-Abgleich", "Potansiyel eşleştirme"],
  "crm.listing-copy": ["متن آگهی", "Listing copy", "Inseratstext", "İlan metni"], "crm.pricing-advice": ["مشاورهٔ قیمت", "Pricing advice", "Preisberatung", "Fiyat önerisi"],
  "sales.agent": ["دستیار فروش", "Sales assistant", "Vertriebsassistent", "Satış asistanı"], "sales.followup-drafts": ["پیش‌نویس پیگیری فروش", "Sales follow-ups", "Vertriebs-Follow-ups", "Satış takipleri"],
  "accounting.ask": ["پرسش حسابداری", "Accounting question", "Buchhaltungsfrage", "Muhasebe sorusu"], "accounting.cash-flow-narrative": ["گزارش جریان نقد", "Cash-flow report", "Cashflow-Bericht", "Nakit akışı raporu"],
  "accounting.owner-statement-assist": ["صورت‌حساب مالک", "Owner statement", "Eigentümerabrechnung", "Mal sahibi ekstresi"], "accounting.propose": ["پیشنهاد سند", "Entry suggestion", "Buchungsvorschlag", "Kayıt önerisi"],
  "accounting.voice": ["حسابداری صوتی", "Voice accounting", "Sprachbuchhaltung", "Sesli muhasebe"], "image.translate": ["ترجمهٔ تصویر", "Image translation", "Bildübersetzung", "Görsel çevirisi"],
  "text.translate": ["ترجمهٔ متن", "Text translation", "Textübersetzung", "Metin çevirisi"], "student.ocr": ["خواندن جزوه", "Notes scan", "Notizen-Scan", "Not tarama"],
  "student.transcribe": ["تبدیل صوت به متن", "Transcription", "Transkription", "Transkripsiyon"], "website-designer": ["طراح سایت", "Website designer", "Website-Designer", "Web sitesi tasarımcısı"],
  "public.generate-1980s": ["ساخت تصویر", "Image", "Bild", "Görsel"],
};

/** A credit-charge module code as words; unknown codes become a generic label rather than the code itself. */
export function creditModuleName(code: string | null | undefined, lang: string): string | null {
  if (!code) return null;
  // "voice_studio_refund" is a step of "voice_studio"; without this it fell back to "voice", the phone assistant.
  const k = code.trim().replace(/_(refund|settlement|trial)$/, "");
  const hit = MODULES[k] ?? MODULES[k.toLowerCase()];
  if (hit) return hit[col(lang)];
  if (PLANS[k.toUpperCase()] || /^[A-Z0-9]+(_[A-Z0-9]+)+$/.test(k)) return planName(k, lang);
  const head = MODULES[k.split(/[._]/)[0].toLowerCase()];
  return head ? head[col(lang)] : (["ابزار هوش مصنوعی", "AI tool", "KI-Tool", "Yapay zekâ aracı"] as const)[col(lang)];
}

const RE_RULES: Record<string, Four> = {
  "re.viewing_followup": ["پیگیری بعد از بازدید", "Follow up after a viewing", "Nachfassen nach Besichtigung", "Gezi sonrası takip"],
  "re.lead_first_contact": ["اولین تماس با سرنخ", "First contact with a new lead", "Erstkontakt mit neuem Lead", "Yeni potansiyelle ilk temas"],
  "re.stale_listing": ["آگهی قدیمی", "Stale listing", "Veraltetes Inserat", "Eski ilan"],
  "re.deal_no_activity": ["معاملهٔ بی‌حرکت", "Deal with no activity", "Deal ohne Aktivität", "Hareketsiz anlaşma"],
  "re.price_changed": ["تغییر قیمت ملک", "Listing price changed", "Preis geändert", "Fiyat değişti"],
};
/** Real-estate automation rule: the name for its template code, or null when it is not one. */
export function reRuleName(code: string | null | undefined, lang: string): string | null {
  return code && RE_RULES[code] ? RE_RULES[code][col(lang)] : null;
}
/** A stored rule name that is just a template's English default is replaced by the localized one. */
export function automationName(name: string, trigger: string, lang: string): string {
  const tpl = RE_RULES[trigger];
  if (!tpl) return name;
  return !name || tpl.includes(name) || name === trigger ? tpl[col(lang)] : name;
}

const CHANNELS: Record<string, Four> = {
  manual: ["ثبت دستی", "Manual", "Manuell", "Manuel"], referral: ["معرفی", "Referral", "Empfehlung", "Tavsiye"],
  website: ["وب‌سایت", "Website", "Website", "Web sitesi"], website_form: ["فرم سایت", "Website form", "Website-Formular", "Web formu"],
  instagram_dm: ["دایرکت اینستاگرام", "Instagram DM", "Instagram-DM", "Instagram DM"], instagram: ["اینستاگرام", "Instagram", "Instagram", "Instagram"],
  instagram_comment: ["کامنت اینستاگرام", "Instagram comment", "Instagram-Kommentar", "Instagram yorumu"], walk_in: ["مراجعهٔ حضوری", "Walk-in", "Laufkundschaft", "Yüz yüze"],
  phone: ["تماس تلفنی", "Phone", "Telefon", "Telefon"], whatsapp: ["واتس‌اپ", "WhatsApp", "WhatsApp", "WhatsApp"], telegram: ["تلگرام", "Telegram", "Telegram", "Telegram"],
  form: ["فرم", "Form", "Formular", "Form"], lead_form: ["فرم جذب سرنخ", "Lead form", "Lead-Formular", "Potansiyel formu"], import: ["ورود از فایل", "Import", "Import", "İçe aktarma"],
  organic: ["ورودی طبیعی", "Organic", "Organisch", "Organik"], ads: ["تبلیغات", "Ads", "Anzeigen", "Reklam"], email: ["ایمیل", "Email", "E-Mail", "E-posta"],
  other: ["سایر", "Other", "Sonstiges", "Diğer"],
};
/** Lead / contact source channel as words. */
export function channelName(code: string | null | undefined, lang: string): string {
  if (!code) return CHANNELS.other[col(lang)];
  return CHANNELS[code] ? CHANNELS[code][col(lang)] : CHANNELS[code.toLowerCase()]?.[col(lang)] ?? code.replace(/_/g, " ");
}

const CONTACT_STATUS: Record<string, Four> = {
  lead: ["سرنخ", "Lead", "Lead", "Potansiyel"], customer: ["مشتری", "Customer", "Kunde", "Müşteri"],
  qualified: ["واجد شرایط", "Qualified", "Qualifiziert", "Nitelikli"], prospect: ["مشتری بالقوه", "Prospect", "Interessent", "Aday"],
  lost: ["از دست‌رفته", "Lost", "Verloren", "Kaybedildi"], inactive: ["غیرفعال", "Inactive", "Inaktiv", "Pasif"],
  owner: ["مالک", "Owner", "Eigentümer", "Mal sahibi"], partner: ["همکار", "Partner", "Partner", "Ortak"],
};
export function contactStatusName(code: string | null | undefined, lang: string): string {
  if (!code) return "—";
  return CONTACT_STATUS[code]?.[col(lang)] ?? code;
}
