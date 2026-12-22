"use client";
// The landing page: seven short sections, one job each. Prices come from the
// live credit packs; every claim here must match the terms and the product.
import { useState } from "react";
import Link, { useHref, useSite } from "./site-link";
import { useApp } from "./providers";
import { Icon } from "./ui";
import { CreditPacks } from "./live-public";
import { landingEvent, saveDraft, saveLandingGoal, type DraftTool, type LandingGoal } from "@/lib/landing-intent";

type Tx = [fa: string, en: string, de: string, tr: string];

// Each task opens the tool that does it, so the first screen shows the range of the product.
const TASKS: { id: string; tool: DraftTool; href: string; goal: LandingGoal; icon: string; label: Tx; text: Tx }[] = [
  { id: "post", tool: "chat", href: "/chat", goal: "content", icon: "PenLine", label: ["پست و متن", "Post & text", "Beitrag & Text", "Gönderi ve metin"], text: [
    "برای کفش‌های پاییزی فروشگاهم یک کپشن کوتاه و سه ایدهٔ ریلز بنویس.",
    "Write a short caption and three Reels ideas for my shop's autumn shoes.",
    "Schreib eine kurze Bildunterschrift und drei Reels-Ideen für die Herbstschuhe in meinem Shop.",
    "Mağazamın sonbahar ayakkabıları için kısa bir açıklama ve üç Reels fikri yaz."] },
  { id: "business", tool: "chat", href: "/chat", goal: "business", icon: "BriefcaseBusiness", label: ["کسب‌وکار", "Business", "Geschäft", "İş"], text: [
    "برای مشتری‌ای که دو هفته جواب نداده یک پیام پیگیری محترمانه بنویس.",
    "Write a polite follow-up to a customer who has not replied for two weeks.",
    "Schreib eine höfliche Nachfrage an einen Kunden, der seit zwei Wochen nicht antwortet.",
    "İki haftadır yanıt vermeyen bir müşteriye kibar bir takip mesajı yaz."] },
  { id: "image", tool: "image", href: "/image/generate", goal: "content", icon: "Image", label: ["تصویر", "Image", "Bild", "Görsel"], text: [
    "یک کافهٔ دنج در شب بارانی، نور گرم، نمای سینمایی",
    "A cosy café on a rainy night, warm light, cinematic view",
    "Ein gemütliches Café in einer Regennacht, warmes Licht, filmisch",
    "Yağmurlu gecede sıcak ışıklı bir kafe, sinematik görünüm"] },
  { id: "voice", tool: "voice", href: "/voice", goal: "content", icon: "AudioLines", label: ["صدا", "Voice", "Stimme", "Ses"], text: [
    "سلام! این هفته همهٔ کفش‌های پاییزی ما با بیست درصد تخفیف منتظر شماست.",
    "Hi! This week every autumn shoe in our shop is twenty percent off.",
    "Hallo! Diese Woche sind alle Herbstschuhe um zwanzig Prozent reduziert.",
    "Merhaba! Bu hafta tüm sonbahar ayakkabılarında yüzde yirmi indirim var."] },
  { id: "study", tool: "chat", href: "/chat", goal: "education", icon: "GraduationCap", label: ["درس", "Study", "Lernen", "Ders"], text: [
    "فتوسنتز را ساده توضیح بده و سه سؤال تمرینی بساز.",
    "Explain photosynthesis simply and make three practice questions.",
    "Erkläre Photosynthese einfach und erstelle drei Übungsfragen.",
    "Fotosentezi basitçe açıkla ve üç alıştırma sorusu hazırla."] },
];

const DOORS: { goal: LandingGoal; icon: string; color: string; href: string; title: Tx; line: Tx; cta: Tx }[] = [
  { goal: "content", icon: "Sparkles", color: "orange", href: "/create", title: ["محتوا بسازم", "Make content", "Inhalte erstellen", "İçerik üret"], line: ["متن پست، تصویر، ویدیو، موسیقی و صدا از چند خط فارسی.", "Posts, images, video, music and voice from a few lines.", "Beiträge, Bilder, Video, Musik und Stimme aus wenigen Zeilen.", "Birkaç satırdan gönderi, görsel, video, müzik ve ses."], cta: ["شروع محتوا", "Start creating", "Loslegen", "Üretmeye başla"] },
  { goal: "business", icon: "BriefcaseBusiness", color: "amber", href: "/crm", title: ["کسب‌وکارم را اداره کنم", "Run my business", "Mein Geschäft führen", "İşimi yönet"], line: ["مشتری، پیگیری فروش، فاکتور و حساب‌ها در یک‌جا.", "Customers, follow-ups, invoices and books in one place.", "Kunden, Nachfassen, Rechnungen und Buchhaltung an einem Ort.", "Müşteri, takip, fatura ve hesaplar tek yerde."], cta: ["دیدن فضای کسب‌وکار", "Open the workspace", "Arbeitsbereich öffnen", "Çalışma alanını aç"] },
  { goal: "education", icon: "GraduationCap", color: "blue", href: "/student", title: ["درس بخوانم", "Study", "Lernen", "Ders çalış"], line: ["خلاصهٔ جزوه، برنامهٔ مطالعه و آزمون تمرینی.", "Summaries, study plans and practice quizzes.", "Zusammenfassungen, Lernpläne und Übungstests.", "Özetler, çalışma planı ve deneme sınavları."], cta: ["شروع درس", "Start studying", "Lernen starten", "Çalışmaya başla"] },
];

const STEPS: { title: Tx; line: Tx }[] = [
  { title: ["کارت را به فارسی بگو", "Say what you need", "Sag, was du brauchst", "Ne istediğini söyle"], line: ["متن، تصویر، صدا، مشتری یا درس.", "Text, image, voice, customers or study.", "Text, Bild, Stimme, Kunden oder Lernen.", "Metin, görsel, ses, müşteri veya ders."] },
  { title: ["هزینه را ببین", "See the cost", "Kosten sehen", "Maliyeti gör"], line: ["یک کردیت برای همهٔ ابزارها.", "One credit balance for every tool.", "Ein Guthaben für alle Werkzeuge.", "Tüm araçlar için tek kredi."] },
  { title: ["نتیجه را بگیر", "Get the result", "Ergebnis erhalten", "Sonucu al"], line: ["ویرایش کن، دانلود کن یا در کارت به‌کار ببر.", "Edit it, download it or put it to work.", "Bearbeiten, laden oder direkt nutzen.", "Düzenle, indir veya işinde kullan."] },
];

const FAQ_ITEMS: { q: Tx; a: Tx }[] = [
  { q: ["با AIFekr چه کارهایی می‌شود کرد؟", "What can I do with AIFekr?", "Was kann ich mit AIFekr machen?", "AIFekr ile neler yapabilirim?"], a: ["گفتگو و نوشتن، ساخت تصویر، ویدیو، موسیقی و صدا، مدیریت مشتری و حسابداری، سئو و ابزارهای درس. همه با یک حساب.", "Chat and writing, images, video, music and voice, customers and accounting, SEO and study tools. All with one account.", "Chat und Texte, Bilder, Video, Musik und Stimme, Kunden und Buchhaltung, SEO und Lernwerkzeuge. Alles mit einem Konto.", "Sohbet ve yazı, görsel, video, müzik ve ses, müşteri ve muhasebe, SEO ve ders araçları. Hepsi tek hesapla."] },
  { q: ["رایگان شروع می‌شود؟", "Is it free to start?", "Ist der Start kostenlos?", "Başlamak ücretsiz mi?"], a: ["بله. حساب تازه کردیت هدیه دارد و برای ثبت‌نام پرداختی لازم نیست.", "Yes. A new account comes with gift credits, and signing up needs no payment.", "Ja. Ein neues Konto hat Gratis-Credits, die Anmeldung kostet nichts.", "Evet. Yeni hesap hediye krediyle gelir, kayıt için ödeme gerekmez."] },
  { q: ["کردیت منقضی می‌شود؟", "Do credits expire?", "Verfallen Credits?", "Kredilerin süresi doluyor mu?"], a: ["کردیتی که می‌خری تا وقتی مصرف نشده باقی می‌ماند. کردیت هدیهٔ شروع مهلت محدود دارد.", "Credits you buy stay until you use them. The welcome gift credits have a time limit.", "Gekaufte Credits bleiben, bis du sie nutzt. Willkommens-Credits sind befristet.", "Satın aldığın krediler kullanılana kadar kalır. Hoş geldin kredisinin süresi sınırlıdır."] },
  { q: ["اگر ساخت ناموفق شد چه می‌شود؟", "What if it fails?", "Was, wenn es fehlschlägt?", "Başarısız olursa?"], a: ["اگر خروجی ساخته نشود، کردیت آن به حسابت برمی‌گردد.", "If nothing is produced, its credits go back to your account.", "Entsteht kein Ergebnis, gehen die Credits zurück.", "Sonuç üretilmezse kredisi hesabına geri döner."] },
  { q: ["چطور پرداخت کنم؟", "How do I pay?", "Wie bezahle ich?", "Nasıl öderim?"], a: ["از درگاه زرین‌پال. خرید یک‌باره است و تمدید خودکار ندارد.", "Through the Zarinpal gateway. It is a one-time purchase with no automatic renewal.", "Über das Zarinpal-Portal. Einmaliger Kauf ohne automatische Verlängerung.", "Zarinpal ödeme sayfasıyla. Tek seferliktir, otomatik yenilenmez."] },
  { q: ["پشتیبانی کجاست؟", "Where is support?", "Wo ist der Support?", "Destek nerede?"], a: ["در صفحهٔ «تماس با ما» و دکمهٔ گفتگوی پشتیبانی داخل برنامه.", "On the Contact page and in the support chat inside the app.", "Auf der Kontaktseite und im Support-Chat in der App.", "İletişim sayfasında ve uygulama içi destek sohbetinde."] },
];

export function Landing() {
  const { locale, n } = useApp();
  const tx = (c: Tx) => c[{ fa: 0, en: 1, de: 2, tr: 3 }[locale]];
  const live = useSite();
  const href = useHref();
  const [text, setText] = useState("");
  const [task, setTask] = useState(TASKS[0]);
  const signedIn = !!live?.signedIn;
  // A visitor signs up first and lands on the page they chose; a member goes straight there.
  const entry = (path: string) => (signedIn ? path : `/register?redirect=${encodeURIComponent(path)}`);
  const arrow = locale === "fa" ? "ArrowLeft" : "ArrowRight";
  const heroCta = tx(["رایگان شروع کن", "Start free", "Kostenlos starten", "Ücretsiz başla"]);
  // Switching task swaps an untouched example, never the visitor's own words.
  const pickTask = (next: (typeof TASKS)[number]) => {
    if (!text.trim() || TASKS.some((x) => tx(x.text) === text)) setText(tx(next.text));
    setTask(next);
    landingEvent("landing_task_click", next.id);
  };

  return (
    <div className="ld">
      <section className="ld-hero" aria-labelledby="ld-title">
        <div className="ld-hero-copy">
          <h1 id="ld-title">{tx(["محتوا، کسب‌وکار و درس،", "Content, business and study,", "Inhalte, Geschäft und Lernen,", "İçerik, iş ve ders,"])} <em>{tx(["با یک هوش مصنوعی فارسی", "with one AI workspace", "mit einem KI-Arbeitsplatz", "tek yapay zekâ alanında"])}</em></h1>
          <p>{tx(["بنویس، تصویر و صدا بساز، مشتری‌ها و حساب‌هایت را مرتب کن و درس بخوان. همه در یک حساب.", "Write, make images and voice, keep customers and books in order, and study. All in one account.", "Schreiben, Bilder und Stimme erstellen, Kunden und Buchhaltung ordnen, lernen. Alles in einem Konto.", "Yaz, görsel ve ses üret, müşteri ve hesaplarını düzenle, ders çalış. Hepsi tek hesapta."])}</p>
        </div>
        <form className="ld-try" onSubmit={(e) => { e.preventDefault(); saveDraft(task.tool, text.trim() || tx(task.text)); saveLandingGoal(task.goal); landingEvent("landing_hero_click", task.id); location.assign(href(entry(task.href))); }}>
          <label htmlFor="ld-text">{tx(["امروز چه کاری داری؟", "What do you need today?", "Was steht heute an?", "Bugün ne yapacaksın?"])}</label>
          <div className="ld-examples" role="group" aria-label={tx(["نوع کار", "Type of task", "Art der Aufgabe", "Görev türü"])}>
            {TASKS.map((x) => <button type="button" key={x.id} aria-pressed={task.id === x.id} onClick={() => pickTask(x)}><Icon name={x.icon} size={16} />{tx(x.label)}</button>)}
          </div>
          <textarea id="ld-text" rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder={tx(task.text)} />
          <div className="ld-actions">
            <button type="submit" className="btn primary large">{heroCta}<Icon name={arrow} size={18} /></button>
            <Link href="/pricing" className="btn large">{tx(["قیمت‌ها", "Prices", "Preise", "Fiyatlar"])}</Link>
          </div>
        </form>
      </section>

      <section className="ld-section" aria-labelledby="ld-doors">
        <h2 id="ld-doors">{tx(["از کجا شروع کنیم؟", "Where shall we start?", "Womit fangen wir an?", "Nereden başlayalım?"])}</h2>
        <div className="ld-doors">
          {DOORS.map((d) => (
            <Link key={d.goal} href={entry(d.href)} className="ld-door" onClick={() => { saveLandingGoal(d.goal); landingEvent("landing_door_click", d.goal); }}>
              <span className={`icon-chip ${d.color}`} aria-hidden="true"><Icon name={d.icon} size={26} /></span>
              <h3>{tx(d.title)}</h3>
              <p>{tx(d.line)}</p>
              <span className="ld-more">{tx(d.cta)}<Icon name={arrow} size={16} /></span>
            </Link>
          ))}
        </div>
      </section>

      <section className="ld-section" aria-labelledby="ld-steps">
        <h2 id="ld-steps">{tx(["همهٔ ابزارها، با همین سه قدم", "Every tool, the same three steps", "Jedes Werkzeug, dieselben drei Schritte", "Her araç, aynı üç adım"])}</h2>
        <ol className="ld-steps">
          {STEPS.map((s, i) => <li key={i}><b aria-hidden="true">{n(i + 1)}</b><div><h3>{tx(s.title)}</h3><p>{tx(s.line)}</p></div></li>)}
        </ol>
      </section>

      <section className="ld-section ld-business" aria-labelledby="ld-business">
        <div>
          <h2 id="ld-business">{tx(["محتوا و مشتری، در یک میز کار", "Content and customers on one desk", "Inhalte und Kunden an einem Platz", "İçerik ve müşteri tek masada"])}</h2>
          <p>{tx(["پست را بساز، مشتری را ثبت کن و پیگیری بعدی را گم نکن.", "Create the post, record the customer and never lose the next follow-up.", "Beitrag erstellen, Kunden erfassen, kein Nachfassen vergessen.", "Gönderiyi hazırla, müşteriyi kaydet, takibi kaçırma."])}</p>
          <Link href="/features/crm" className="btn">{tx(["آشنایی با CRM", "See the CRM", "CRM ansehen", "CRM'i gör"])}<Icon name={arrow} size={16} /></Link>
        </div>
        <ul>
          <li><Icon name="Users" size={20} />{tx(["مشتری‌ها و مسیر فروش", "Customers and sales pipeline", "Kunden und Vertriebspipeline", "Müşteriler ve satış hattı"])}</li>
          <li><Icon name="Receipt" size={20} />{tx(["فاکتور و حسابداری", "Invoices and accounting", "Rechnungen und Buchhaltung", "Fatura ve muhasebe"])}</li>
          <li><Icon name="CalendarDays" size={20} />{tx(["تقویم و متن پست‌ها", "Post calendar and captions", "Beitragskalender und Texte", "Gönderi takvimi ve metinleri"])}</li>
          <li className="needs"><Icon name="Share2" size={20} /><span>{tx(["انتشار و آمار اینستاگرام", "Instagram publishing and stats", "Instagram-Veröffentlichung und Statistik", "Instagram yayını ve istatistikleri"])}<small>{tx(["نیاز به اتصال حساب حرفه‌ای خودت دارد", "Needs your own professional account connected", "Benötigt dein verbundenes Profi-Konto", "Kendi profesyonel hesabını bağlaman gerekir"])}</small></span></li>
        </ul>
      </section>

      <section className="ld-section ld-prices" id="pricing" aria-labelledby="ld-prices">
        <h2 id="ld-prices">{tx(["با یک بستهٔ کوچک شروع کن", "Start with a small pack", "Klein anfangen", "Küçük bir paketle başla"])}</h2>
        {live && <CreditPacks preview />}
        <Link href="/pricing" className="ld-more">{tx(["همهٔ بسته‌ها و پکیج‌ها", "All packs and plans", "Alle Pakete", "Tüm paketler"])}<Icon name={arrow} size={16} /></Link>
      </section>

      <section className="ld-section ld-faq" aria-labelledby="ld-faq">
        <h2 id="ld-faq">{tx(["پرسش‌های رایج", "Common questions", "Häufige Fragen", "Sık sorulanlar"])}</h2>
        {FAQ_ITEMS.map((f, i) => <details key={i}><summary>{tx(f.q)}<Icon name="Plus" size={18} /></summary><p>{tx(f.a)}</p></details>)}
      </section>

      <section className="ld-final" aria-labelledby="ld-final">
        <h2 id="ld-final">{tx(["اولین کارت را همین حالا بسپار.", "Hand over your first task now.", "Gib jetzt deine erste Aufgabe ab.", "İlk işini şimdi devret."])}</h2>
        <Link href={signedIn ? "/home" : "/register"} className="btn primary large" onClick={() => landingEvent("landing_final_click")}>{heroCta}<Icon name={arrow} size={18} /></Link>
        <Link href="/features" className="ld-more">{tx(["دیدن همهٔ ابزارها", "See all tools", "Alle Werkzeuge", "Tüm araçlar"])}</Link>
      </section>
    </div>
  );
}
