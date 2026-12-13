"use client";
// Brand memory (content studio): what the business sells, who it talks to, how it sounds, sample posts
// and the next step to ask for. Saved to /api/social/brand-profile (only these fields are sent, so the
// classic brand form keeps its own); the main site adds it to every social generation server-side.
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Brain, ChevronDown, Save } from "lucide-react";
import { useApp } from "./providers";

type Memory = { offer: string; audience: string; tone: string; voiceDo: string; voiceDont: string; pillars: string; avoidTopics: string; primaryCta: string; ctaLink: string; examples: [string, string, string] };
const EMPTY: Memory = { offer: "", audience: "", tone: "", voiceDo: "", voiceDont: "", pillars: "", avoidTopics: "", primaryCta: "", ctaLink: "", examples: ["", "", ""] };
const KEYS: (keyof Memory)[] = ["offer", "audience", "tone", "voiceDo", "voiceDont", "pillars", "avoidTopics", "primaryCta", "examples"];

/** How much of the memory is filled, 0..1. */
export function memoryScore(m: Memory) {
  return KEYS.filter((k) => (k === "examples" ? m.examples.some((e) => e.trim()) : String(m[k]).trim())).length / KEYS.length;
}

export function BrandMemoryV2({ onChange }: { onChange?: (score: number) => void }) {
  const { fa, n } = useApp();
  const t = (a: string, b: string) => (fa ? a : b);
  const [m, setM] = useState<Memory | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState(false);

  useEffect(() => {
    fetch("/api/social/brand-profile", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)).then((d) => {
      const p = d?.profile; if (!p) return setM(EMPTY);
      const ex = Array.isArray(p.examples) ? p.examples : [];
      const next: Memory = { offer: p.offer ?? p.specialty ?? "", audience: p.audience ?? "", tone: p.tone ?? "", voiceDo: p.voiceDo ?? "", voiceDont: p.voiceDont ?? "",
        pillars: Array.isArray(p.contentPillars) ? p.contentPillars.join("، ") : "", avoidTopics: p.avoidTopics ?? "", primaryCta: p.primaryCta ?? "", ctaLink: p.ctaLink ?? "",
        examples: [ex[0] ?? "", ex[1] ?? "", ex[2] ?? ""] };
      setDraft(!!p.isDraft); setM(next); onChange?.(memoryScore(next));
      if (memoryScore(next) < 0.5) setOpen(true);
    }).catch(() => setM(null));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!m) return null;
  const score = memoryScore(m);
  const set = (patch: Partial<Memory>) => setM({ ...m, ...patch });

  async function save() {
    if (!m) return;
    if (m.ctaLink.trim() && !/^https?:\/\//i.test(m.ctaLink.trim())) { toast.error(t("لینک باید با https:// شروع شود.", "The link must start with https://")); return; }
    setSaving(true);
    try {
      const r = await fetch("/api/social/brand-profile", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        offer: m.offer, audience: m.audience, tone: m.tone, voiceDo: m.voiceDo, voiceDont: m.voiceDont, avoidTopics: m.avoidTopics, primaryCta: m.primaryCta, ctaLink: m.ctaLink,
        contentPillars: m.pillars.split(/[،,\n]/).map((x) => x.trim()).filter(Boolean), examples: m.examples.map((e) => e.trim()).filter(Boolean),
      }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || String(r.status));
      setDraft(false); onChange?.(score);
      toast.success(t("حافظهٔ برند ذخیره شد و از این به بعد در همهٔ متن‌ها به کار می‌رود.", "Brand memory saved; every new text will use it."));
    } catch (e) { toast.error((e as Error).message || t("ذخیره نشد", "Not saved")); }
    finally { setSaving(false); }
  }

  const field = (k: keyof Omit<Memory, "examples">, label: string, hint: string, rows = 2) => (
    <label key={k}>{label}<textarea rows={rows} value={m[k]} placeholder={hint} onChange={(e) => set({ [k]: e.target.value } as Partial<Memory>)} /></label>
  );

  return (
    <section className={`v2-card v2-bm ${open ? "open" : ""}`}>
      <button type="button" className="v2-bm-head" onClick={() => setOpen((x) => !x)} aria-expanded={open}>
        <Brain size={18} />
        <strong>{t("حافظهٔ برند", "Brand memory")}</strong>
        <span className="v2-bm-meter" aria-label={t("میزان تکمیل", "Completeness")}><i style={{ inlineSize: `${Math.round(score * 100)}%` }} /></span>
        <em>{n(Math.round(score * 100))}٪</em>
        {draft && <small>{t("پیش‌نویس از اطلاعات کسب‌وکار", "Draft from your business info")}</small>}
        <ChevronDown size={16} className="v2-bm-chev" />
      </button>
      {open && (
        <div className="v2-bm-body">
          <p>{t("هر چه این‌ها دقیق‌تر باشد، متن‌ها بیشتر شبیه خود شما می‌شود. هوش مصنوعی جای خالی را با حدس پر نمی‌کند.", "The more precise this is, the more the texts sound like you. Empty fields are not guessed.")}</p>
          <div className="v2-bm-grid">
            {field("offer", t("چه می‌فروشید؟", "What do you sell?"), t("محصول‌ها یا خدمات، قیمت یا بازهٔ قیمت، تفاوت شما", "Products or services, prices, what makes you different"), 3)}
            {field("audience", t("مخاطب شما کیست؟", "Who is your audience?"), t("سن، شهر، دغدغه، چرا از شما می‌خرند", "Age, city, worries, why they buy from you"), 3)}
            {field("tone", t("لحن برند", "Brand tone"), t("مثلاً: صمیمی ولی حرفه‌ای، بدون اغراق", "e.g. friendly but professional, no hype"))}
            {field("pillars", t("ستون‌های محتوا (با ویرگول)", "Content pillars (comma-separated)"), t("آموزش، پشت صحنه، نظر مشتری، پیشنهاد ویژه", "Tips, behind the scenes, reviews, offers"))}
            {field("voiceDo", t("کلمه‌ها و عبارت‌هایی که به کار می‌برید", "Words you use"), t("مثلاً: «ما کنارتان هستیم»، «بی‌دردسر»", "e.g. \"we've got you\", \"hassle-free\""))}
            {field("voiceDont", t("کلمه‌هایی که هرگز به کار نمی‌برید", "Words you never use"), t("مثلاً: «ارزان‌ترین»، «فوری فوری»", "e.g. \"cheapest\", \"act now!!!\""))}
            {field("avoidTopics", t("موضوع‌های ممنوع", "Topics to avoid"), t("چیزهایی که نباید درباره‌شان پست بگذارید", "Things you never post about"))}
            {field("primaryCta", t("قدم بعدی که از مخاطب می‌خواهید", "The next step you want"), t("مثلاً: دایرکت بدهید، وقت بازدید بگیرید", "e.g. send a DM, book a viewing"), 1)}
            <label>{t("لینک قدم بعدی (اختیاری)", "Next-step link (optional)")}<input dir="ltr" value={m.ctaLink} placeholder="https://" onChange={(e) => set({ ctaLink: e.target.value })} /></label>
          </div>
          <fieldset className="v2-bm-examples">
            <legend>{t("تا سه نمونه پستی که دوستش دارید (برای یادگرفتن لحن، نه کپی)", "Up to three posts you like (to learn the voice, not to copy)")}</legend>
            {m.examples.map((e, i) => <textarea key={i} rows={3} value={e} placeholder={t(`نمونهٔ ${n(i + 1)}`, `Sample ${i + 1}`)} onChange={(ev) => { const ex = [...m.examples] as Memory["examples"]; ex[i] = ev.target.value; set({ examples: ex }); }} />)}
          </fieldset>
          <div className="v2-cs-actions"><button className="btn primary" disabled={saving} onClick={save}><Save size={16} />{saving ? t("در حال ذخیره…", "Saving…") : t("ذخیرهٔ حافظهٔ برند", "Save brand memory")}</button></div>
        </div>
      )}
    </section>
  );
}
