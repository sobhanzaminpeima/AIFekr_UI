"use client";
// V2 frame for the creative studios (image, voice, video factory): hero, a prompt bar that hands the
// text to the studio's own form, suggestion chips and an assistant column. Nothing here generates:
// the studio below does, with its own price confirmation.
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AudioLines, Clapperboard, Image as ImageIcon, Lightbulb, MessageSquareText, Send, Sparkles, type LucideIcon } from "lucide-react";
import { useApp } from "./providers";
import { useCreations } from "./live-create";

import { STUDIO_PROMPT_EVENT, type StudioKind, type StudioPromptDetail as PromptDetail } from "@/lib/studio-prompt";

type Copy = { icon: LucideIcon; badge: string; title: string; sub: string; ask: string; placeholder: string; route: string; chips: [string, string][]; help: [string, string][]; tip: string };
const COPY: Record<StudioKind, { fa: Copy; en: Copy }> = {
  image: {
    fa: { icon: ImageIcon, badge: "هوش مصنوعی تصویر", title: "استودیوی تصویر", sub: "تولید و ویرایش تصویر با هوش مصنوعی", ask: "چه تصویری می‌خواهی بسازی؟", placeholder: "مثلاً: ویلای مدرن در دل کوهستان با نور غروب، سبک سینمایی و جزئیات بالا…", route: "/image/generate",
      chips: [["نمای داخلی مدرن", "نمای داخلی یک آپارتمان مدرن با نور طبیعی، مبلمان مینیمال و رنگ‌های گرم"], ["محصول در استودیو", "عکس محصول روی پس‌زمینهٔ ساده در استودیو با نور نرم و سایهٔ ملایم"], ["پرترهٔ حرفه‌ای", "پرترهٔ حرفه‌ای کاری با نور استودیویی و پس‌زمینهٔ محو"], ["منظرهٔ طبیعی", "منظرهٔ کوهستان و دریاچه هنگام طلوع آفتاب با مه ملایم"], ["تصویر تبلیغاتی", "تصویر تبلیغاتی مینیمال برای شبکه‌های اجتماعی با فضای خالی برای متن"]],
      help: [["نوشتن پرامپت حرفه‌ای", "برای ساخت تصویر یک پرامپت دقیق و حرفه‌ای بنویس. موضوع من: "], ["بهبود ترکیب‌بندی", "برای این ایدهٔ تصویر پیشنهاد ترکیب‌بندی، زاویهٔ دوربین و نورپردازی بده: "]],
      tip: "برای نتیجهٔ بهتر، موضوع، سبک، نور و زاویهٔ دوربین را در متن بنویس." },
    en: { icon: ImageIcon, badge: "AI imaging", title: "Image studio", sub: "Create and edit images with AI", ask: "What image do you want to make?", placeholder: "e.g. A modern villa in the mountains at sunset, cinematic, highly detailed…", route: "/image/generate",
      chips: [["Modern interior", "A modern apartment interior with natural light, minimal furniture and warm colours"], ["Product shot", "A product photo on a plain studio background with soft light and gentle shadow"], ["Professional portrait", "A professional business portrait with studio lighting and a blurred background"], ["Landscape", "Mountains and a lake at sunrise with light mist"], ["Ad visual", "A minimal advertising visual for social media with space for text"]],
      help: [["Write a pro prompt", "Write a precise, professional image prompt. My subject: "], ["Improve composition", "Suggest composition, camera angle and lighting for this image idea: "]],
      tip: "Describe subject, style, light and camera angle for better results." },
  },
  voice: {
    fa: { icon: AudioLines, badge: "تولید صدا با هوش مصنوعی", title: "استودیوی صدا", sub: "ساخت صدا، روایت و محتوای صوتی حرفه‌ای با هوش مصنوعی", ask: "چه صدایی می‌خواهی بسازی؟", placeholder: "متنی که باید خوانده شود را بنویس؛ یک پروژهٔ صوتی تازه با آن ساخته می‌شود…", route: "/voice-studio?tab=text",
      chips: [["تیزر تبلیغاتی", "به AIFekr خوش آمدید؛ جایی که ایده‌های شما با هوش مصنوعی به محتوای حرفه‌ای تبدیل می‌شود."], ["معرفی محصول", "با محصول جدید ما آشنا شوید؛ ساده، سریع و ساخته‌شده برای کار روزانهٔ شما."], ["پیام خوشامد", "سلام، از تماس شما سپاسگزاریم. همکاران ما به‌زودی پاسخگوی شما خواهند بود."], ["مقدمهٔ پادکست", "به قسمت تازهٔ پادکست ما خوش آمدید. امروز دربارهٔ موضوعی حرف می‌زنیم که…"]],
      help: [["نوشتن متن (اسکریپت)", "یک متن کوتاه و روان برای خوانده‌شدن با صدا بنویس، حدود ۳۰ ثانیه، دربارهٔ: "], ["بهبود لحن متن", "لحن این متن را برای گویندگی گرم و حرفه‌ای کن: "]],
      tip: "هزینه بر اساس طول صدای ساخته‌شده است؛ پیش از ساخت، مبلغ دقیق نشان داده می‌شود." },
    en: { icon: AudioLines, badge: "AI voice", title: "Voice studio", sub: "Narration and professional audio with AI", ask: "What do you want to hear?", placeholder: "Write the text to be read; a new voice project is created with it…", route: "/voice-studio?tab=text",
      chips: [["Ad teaser", "Welcome to AIFekr, where your ideas become professional content with AI."], ["Product intro", "Meet our new product: simple, fast and built for your everyday work."], ["Welcome message", "Hello, thank you for calling. Our team will be with you shortly."], ["Podcast intro", "Welcome to a new episode of our podcast. Today we talk about…"]],
      help: [["Write a script", "Write a short, natural script to be read aloud, about 30 seconds, about: "], ["Improve the tone", "Make this text warm and professional for narration: "]],
      tip: "Price follows the generated length; the exact amount is shown before you generate." },
  },
  factory: {
    fa: { icon: Clapperboard, badge: "استودیوی هوشمند ویدیو", title: "کارخانهٔ ویدیو", sub: "ایده‌ات را به ویدیوی حرفه‌ای و آمادهٔ انتشار تبدیل کن", ask: "چه ویدیویی می‌خواهی بسازی؟", placeholder: "مثلاً: یک ویدیوی معرفی برای پروژهٔ مسکونی لوکس با لحن حرفه‌ای…", route: "/video-factory?new=1",
      chips: [["تیزر املاک", "یک ویدیوی تبلیغاتی کوتاه برای معرفی یک پروژهٔ مسکونی لوکس، با تمرکز بر امکانات و موقعیت"], ["ریل شبکهٔ اجتماعی", "یک ریل جذاب و کوتاه برای اینستاگرام دربارهٔ چند نکتهٔ کاربردی در کسب‌وکار"], ["ویدیوی آموزشی کوتاه", "یک ویدیوی آموزشی کوتاه که یک مفهوم ساده را قدم‌به‌قدم توضیح می‌دهد"], ["تبلیغ کسب‌وکار", "یک ویدیوی معرفی برای یک کسب‌وکار کوچک با تأکید بر خدمات و راه تماس"]],
      help: [["نوشتن سناریو", "برای یک ویدیوی کوتاه سناریو و نماهای پیشنهادی بنویس. موضوع: "], ["ایدهٔ ویدیو", "پنج ایدهٔ ویدیوی کوتاه و جذاب برای این کسب‌وکار پیشنهاد بده: "]],
      tip: "قبل از شروع ساخت، مبلغ اعتبار نشان داده می‌شود و تا تأیید شما چیزی کسر نمی‌شود." },
    en: { icon: Clapperboard, badge: "AI video studio", title: "Video factory", sub: "Turn your idea into a professional, ready-to-publish video", ask: "What video do you want to make?", placeholder: "e.g. An intro video for a luxury residential project, professional tone…", route: "/video-factory?new=1",
      chips: [["Property teaser", "A short promo video for a luxury residential project, focused on amenities and location"], ["Social reel", "A short, catchy Instagram reel with practical business tips"], ["Short tutorial", "A short tutorial that explains a simple idea step by step"], ["Business promo", "An intro video for a small business, highlighting services and contact"]],
      help: [["Write a script", "Write a script and suggested shots for a short video. Topic: "], ["Video ideas", "Suggest five short, engaging video ideas for this business: "]],
      tip: "The credit amount is shown before production starts; nothing is charged until you approve." },
  },
};

export function StudioV2Frame({ kind, children }: { kind: StudioKind; children: React.ReactNode }) {
  const { fa } = useApp();
  const router = useRouter();
  const c = COPY[kind][fa ? "fa" : "en"];
  const [text, setText] = useState("");
  const Icon = c.icon;

  function send(value: string) {
    const t = value.trim();
    if (!t) return;
    const detail: PromptDetail = { kind, text: t, handled: false };
    window.dispatchEvent(new CustomEvent(STUDIO_PROMPT_EVENT, { detail }));
    // The studio form isn't on screen (another tab or step): open it with the text.
    if (!detail.handled) {
      const url = new URL(c.route, window.location.origin);
      url.searchParams.set("new", "1");
      url.searchParams.set("prompt", t);
      router.push(url.pathname + url.search);
    }
    setText("");
    requestAnimationFrame(() => document.querySelector(".v2-studio-work")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  return (
    <div className={`v2-studio v2-studio-${kind}`}>
      <header className="v2-hero v2-studio-hero">
        <div className="v2-hero-text">
          <span className="v2-studio-badge"><Sparkles size={14} />{c.badge}</span>
          <h1><span className="v2-hero-icon" aria-hidden="true"><Icon size={26} /></span>{c.title}</h1>
          <p>{c.sub}</p>
        </div>
        <div className="v2-hero-orb" aria-hidden="true"><i /><Icon size={56} strokeWidth={1.4} /></div>
      </header>

      <form className="v2-studio-ask" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <h2>{c.ask}</h2>
        <div className="v2-studio-bar">
          <textarea rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder={c.placeholder} aria-label={c.ask}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }} />
          <button type="submit" className="v2-studio-send" disabled={!text.trim()} aria-label={fa ? "ارسال به استودیو" : "Send to studio"}><Send size={18} /></button>
        </div>
        <div className="v2-studio-chips">
          <span><Sparkles size={14} />{fa ? "پیشنهادها:" : "Suggestions:"}</span>
          {c.chips.map(([label, value]) => <button type="button" key={label} onClick={() => setText(value)}>{label}</button>)}
        </div>
      </form>

      <div className="v2-split v2-studio-split">
        <div className="v2-main v2-studio-work">{children}</div>
        <aside className="v2-side">
          <section className="v2-card v2-studio-help">
            <h3><Sparkles size={16} />{fa ? "دستیار هوشمند" : "Smart assistant"}</h3>
            <p>{fa ? "در گفتگو کمک بگیر و نتیجه را اینجا استفاده کن." : "Get help in chat, then use the result here."}</p>
            {c.help.map(([label, prompt]) => (
              <Link key={label} href={`/chat?prompt=${encodeURIComponent(prompt + (text.trim() || ""))}`}><MessageSquareText size={16} />{label}</Link>
            ))}
          </section>
          {kind === "image" && <RecentImages />}
          <section className="v2-card v2-studio-tip"><h3><Lightbulb size={16} />{fa ? "نکته" : "Tip"}</h3><p>{c.tip}</p></section>
        </aside>
      </div>
    </div>
  );
}

function RecentImages() {
  const { fa } = useApp();
  const { items } = useCreations(["image"]);
  const recent = (items ?? []).slice(0, 4);
  if (!recent.length) return null;
  return (
    <section className="v2-card v2-studio-recent">
      <h3><ImageIcon size={16} />{fa ? "تصاویر اخیر" : "Recent images"}</h3>
      <div>{recent.map((i) => <a key={i.id} href={i.url} target="_blank" rel="noreferrer"><img src={i.url} alt={i.prompt} /></a>)}</div>
      <Link href="/image/gallery">{fa ? "همهٔ تصاویر" : "All images"}</Link>
    </section>
  );
}
