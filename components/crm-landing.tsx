"use client";
import "./crm-landing.css";
// /lp/crm: the page behind the CRM Reels (99% phones, mostly inside Instagram).
// One product, one action. No site menu, no full footer and no other section of
// AIFekr. The sample runs in the browser only: no AI request, nothing is saved.
// Prices come from the same published packages as /pricing (site.plans).
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import phone from "@/assets/crm-phone.webp";
import { crmSignupHref } from "@/lib/crm-trial";
import type { SiteData } from "@/lib/live";
import { ArrowDown, ArrowLeft, BellOff, Check, CircleHelp, MessageCircle, Phone, Plus, Sparkles } from "lucide-react";

// Its own route (app/lp/crm) and its own icons: the shared UI kit would bring the whole platform's code to a phone on mobile data.
const ICONS = { ArrowDown, ArrowLeft, BellOff, Check, CircleHelp, MessageCircle, Phone, Plus, Sparkles };
function Icon({ name, size }: { name: keyof typeof ICONS; size: number }) {
  const C = ICONS[name];
  return <C size={size} strokeWidth={1.75} aria-hidden="true" />;
}

const fa = (n: number) => n.toLocaleString("fa-IR");

const STAGES = ["لید جدید", "در تماس", "پیشنهاد", "برنده شد"];
type Deal = { id: number; name: string; what: string; value: number; stage: number; days: number; why: string; called?: boolean };
const DEALS: Deal[] = [
  { id: 1, name: "سارا محمدی", what: "سفارش هدیهٔ سازمانی", value: 18, stage: 2, days: 4, why: "پیش‌فاکتور گرفته و ۴ روزه جواب نداده" },
  { id: 2, name: "علی رضایی", what: "قرارداد سالانه", value: 48, stage: 1, days: 2, why: "قرار بود امروز بهش زنگ بزنی" },
  { id: 3, name: "کافه نارنج", what: "خرید ماهانه", value: 9, stage: 0, days: 1, why: "دیروز پیام داده و هنوز کسی جواب نداده" },
  { id: 4, name: "مینا کریمی", what: "سفارش اول", value: 6, stage: 0, days: 0, why: "لید جدید امروز" },
  { id: 5, name: "شرکت آوا", what: "تجهیز دفتر", value: 75, stage: 3, days: 0, why: "" },
];

/** The live sample: move a customer along the board, and the call list follows. */
function Demo() {
  const [deals, setDeals] = useState(DEALS);
  const [stage, setStage] = useState(0);
  const change = (id: number, next: Partial<Deal>) => setDeals((all) => all.map((d) => (d.id === id ? { ...d, ...next } : d)));
  const move = (d: Deal) => { change(d.id, { stage: d.stage + 1 }); setStage(d.stage + 1); };
  const today = useMemo(() => deals.filter((d) => d.stage < 3 && !d.called).sort((a, b) => b.days - a.days || b.value - a.value).slice(0, 3), [deals]);
  return (
    <div className="lpc-demo">
      <p className="lpc-tag">دادهٔ نمایشی</p>
      <div className="lpc-today">
        <h3><Icon name="Phone" size={20} />امروز به کی زنگ بزنم؟</h3>
        {today.length ? (
          <ol>
            {today.map((d, i) => (
              <li key={d.id}>
                <b>{fa(i + 1)}</b>
                <span>{d.name}<small>{d.why}</small></span>
                <button type="button" onClick={() => change(d.id, { called: true, stage: Math.max(1, d.stage) })}>زنگ زدم</button>
              </li>
            ))}
          </ol>
        ) : <p className="lpc-done"><Icon name="Check" size={18} />کار امروزت تموم شد.</p>}
      </div>
      <div className="lpc-board">
        <div className="lpc-tabs" role="group" aria-label="مرحله‌های فروش">
          {STAGES.map((s, i) => <button type="button" key={s} aria-pressed={stage === i} onClick={() => setStage(i)}>{s}<i>{fa(deals.filter((d) => d.stage === i).length)}</i></button>)}
        </div>
        <div className="lpc-cols">
          {STAGES.map((s, i) => (
            <section key={s} className={stage === i ? "active" : ""} aria-label={s}>
              <h4>{s}<i>{fa(deals.filter((d) => d.stage === i).length)}</i></h4>
              {deals.filter((d) => d.stage === i).map((d) => (
                <article key={d.id}>
                  <strong>{d.name}</strong>
                  <small>{d.what} · {fa(d.value)} میلیون تومان</small>
                  {i < 3 && <button type="button" onClick={() => move(d)}>ببر به «{STAGES[i + 1]}»<Icon name="ArrowLeft" size={15} /></button>}
                </article>
              ))}
              {!deals.some((d) => d.stage === i) && <p>خالیه</p>}
            </section>
          ))}
        </div>
      </div>
      <button type="button" className="lpc-reset" onClick={() => { setDeals(DEALS); setStage(0); }}>از اول</button>
    </div>
  );
}

const PROBLEMS: [keyof typeof ICONS, string][] = [
  ["BellOff", "مشتری زنگ زد، یادت رفت جواب بدی"],
  ["MessageCircle", "شماره‌ها توی واتساپ و دفتر گم شدن"],
  ["CircleHelp", "نمی‌دونی کدوم معامله کجاست"],
];
const Logo = () => <span className="lpc-brand"><span className="brand-mark"><Icon name="Sparkles" size={20} /></span>AI فکر</span>;
const Foot = () => <footer className="lpc-foot"><a href="/contact">تماس</a><a href="/privacy">حریم خصوصی</a><a href="/terms">شرایط</a></footer>;

/** Around the short sign-up that follows this page: same plain top and bottom. */
export function CrmSignupFrame({ children }: { children: React.ReactNode }) {
  return <div className="lpc lpc-signup"><header className="lpc-top"><Logo /></header>{children}<Foot /></div>;
}

/** Only what the CRM really does today (main site api/crm/*). */
const FEATURES: { title: string; text: string; art: React.ReactNode }[] = [
  { title: "مشتری‌ها", text: "شماره، یادداشت و سابقهٔ هر مشتری یه‌جاست و گم نمی‌شه.", art: <><span className="who">س</span><span className="lines"><i /><i /></span><span className="dot" /></> },
  { title: "تابلوی فروش", text: "با یه نگاه می‌بینی هر معامله توی کدوم مرحله‌ست.", art: <span className="cols"><i /><i /><i /><i /></span> },
  { title: "پیگیری روزانه", text: "هر روز می‌دونی اول سراغ کی بری.", art: <span className="checks"><i className="on" /><i /><i /></span> },
  { title: "فاکتور", text: "فاکتور و پیش‌فاکتور می‌سازی و لینکش رو برای مشتری می‌فرستی.", art: <span className="sheet"><i /><i /><b>جمع</b></span> },
  { title: "قرارداد", text: "از قالب آماده شروع می‌کنی و اسم و مبلغ خودش پر می‌شه.", art: <span className="sheet sign"><i /><i /><b>امضا</b></span> },
  { title: "تقویم کارها", text: "پیگیری‌ها و موعد معامله‌ها رو روزبه‌روز می‌بینی.", art: <span className="cal">{Array.from({ length: 12 }, (_, i) => <i key={i} className={i === 5 || i === 8 ? "on" : ""} />)}</span> },
];
const STEPS: [string, string][] = [
  ["ثبت‌نام", "اسم، ایمیل و موبایل. همین."],
  ["وارد کردن مشتری‌ها", "با اولین مشتریت شروع کن؛ چند ثانیه طول می‌کشه."],
  ["دیدن کارهای امروز", "CRM می‌گه امروز با کی کار داری."],
];
const FAQ: [string, string][] = [
  ["با گوشی کار می‌کنه؟", "آره. توی مرورگر گوشی باز می‌شه و لازم نیست چیزی نصب کنی. اگه بخوای می‌تونی به صفحهٔ اصلی گوشیت اضافه‌ش کنی."],
  ["اطلاعاتم کجا می‌ره و کی می‌بینه؟", "اطلاعات هر حساب از بقیه جداست و خودت می‌بینیش؛ توی پلن تیمی، هم‌تیمی‌هات هم طبق نقششون. ارتباطت با سایت رمزگذاری شده‌ست و هر وقت بخوای می‌تونی از مشتری‌ها و معامله‌ها خروجی بگیری."],
  ["چند نفر می‌تونن استفاده کنن؟", "۳ روز رایگان و پلن انفرادی برای یک نفره. پلن تیمی تا ۵ نفر جا داره."],
  ["از اکسل هم می‌شه وارد کرد؟", "فعلاً نه؛ مشتری‌ها رو داخل خود CRM اضافه می‌کنی. ولی خروجی CSV می‌گیری که توی اکسل باز می‌شه."],
  ["بعد از ۳ روز چی می‌شه؟", "هیچ پولی خودکار کم نمی‌شه و هیچ اطلاعاتی پاک نمی‌شه. می‌تونی ببینی و خروجی بگیری؛ برای ثبت و ویرایش باید یه پلن انتخاب کنی."],
];
/** Who each plan is for. Name and price are the published package's own. */
const PLAN_NOTE: Record<string, string> = { CRM_SOLO: "برای یک نفر", CRM_TEAM: "برای تیم، تا ۵ نفر" };

export function CrmLanding({ site }: { site: Pick<SiteData, "plans" | "signedIn"> }) {
  const search = useSearchParams().toString();
  const signedIn = !!site.signedIn;
  const href = signedIn ? "/crm" : crmSignupHref(search);
  const label = signedIn ? "ورود به CRM" : "۳ روز رایگان شروع کن";
  const plans = site.plans.filter((p) => PLAN_NOTE[p.code]);
  const hero = useRef<HTMLAnchorElement>(null), last = useRef<HTMLElement>(null);
  // The bar at the bottom steps in as soon as the page's own main button is out of sight.
  const [bar, setBar] = useState(false);
  useEffect(() => {
    if (!hero.current || !last.current || typeof IntersectionObserver === "undefined") return;
    const seen = new Set<Element>([hero.current]);
    const io = new IntersectionObserver((entries) => { entries.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target))); setBar(seen.size === 0); });
    io.observe(hero.current); io.observe(last.current);
    return () => io.disconnect();
  }, []);
  const price = (p: (typeof plans)[number]) => p.currency === "IRT" ? `${fa(p.minor)} تومان` : new Intl.NumberFormat("fa-IR", { style: "currency", currency: p.currency }).format(p.minor / 100);
  const terms = <p className="lpc-fine">بدون کارت بانکی · بدون پرداخت خودکار</p>;

  return (
    <div className="lpc">
      <header className="lpc-top">
        <Logo />
        {!signedIn && <a href="/login?redirect=/crm">ورود</a>}
      </header>
      <main id="main">
        <section className="lpc-hero">
          <div>
            <h1>هیچ مشتری‌ای دیگه یادت نمی‌ره</h1>
            <p>CRM فارسی AI فکر مشتری‌ها، پیگیری‌ها، فاکتور و قراردادت رو یه‌جا جمع می‌کنه و هر روز می‌گه اول سراغ کی بری.</p>
            <a ref={hero} className="lpc-cta" href={href}>{label}</a>
            {!signedIn && terms}
            <a className="lpc-second" href="#sample">نمونه‌ش رو ببین<Icon name="ArrowDown" size={17} /></a>
          </div>
          <div className="lpc-phone"><img src={phone.src} width={phone.width} height={phone.height} alt="صفحهٔ CRM روی گوشی، با دادهٔ نمایشی" fetchPriority="high" /></div>
        </section>

        <section className="lpc-problem" aria-label="مشکل">
          <ul>{PROBLEMS.map(([icon, text]) => <li key={text}><Icon name={icon} size={24} />{text}</li>)}</ul>
        </section>

        <section id="sample">
          <h2>خودت امتحانش کن</h2>
          <p>یه مشتری رو جابه‌جا کن و ببین لیست تماس امروزت چی می‌شه.</p>
          <Demo />
        </section>

        <section>
          <h2>هر روز چی به کارت میاد</h2>
          <ul className="lpc-features">
            {FEATURES.map((f) => <li key={f.title}><div className="lpc-art" aria-hidden="true">{f.art}</div><h3>{f.title}</h3><p>{f.text}</p></li>)}
          </ul>
        </section>

        <section>
          <h2>سه قدم تا اولین پیگیری</h2>
          <ol className="lpc-steps">{STEPS.map(([a, b], i) => <li key={a}><b>{fa(i + 1)}</b><div><h3>{a}</h3><p>{b}</p></div></li>)}</ol>
        </section>

        {plans.length > 0 && (
          <section>
            <h2>اول ۳ روز رایگان کار کن، بعد تصمیم بگیر.</h2>
            <div className="lpc-plans">
              {plans.map((p) => (
                <article key={p.code} data-plan={p.code}>
                  <h3>{p.name}</h3>
                  <p>{PLAN_NOTE[p.code]}</p>
                  <strong>{price(p)}</strong>
                  <small>{p.days === 30 ? "ماهانه" : `برای ${fa(p.days)} روز`}</small>
                </article>
              ))}
            </div>
          </section>
        )}

        <section className="lpc-faq">
          <h2>سؤال‌های قبل از شروع</h2>
          {FAQ.map(([q, a]) => <details key={q}><summary>{q}<Icon name="Plus" size={18} /></summary><p>{a}</p></details>)}
        </section>

        <section ref={last} className="lpc-final">
          <h2>از امروز هیچ پیگیری‌ای جا نمی‌مونه</h2>
          <a className="lpc-cta" href={href}>{label}</a>
          {!signedIn && terms}
          <a className="lpc-second" href="/contact">سؤال دارم</a>
        </section>
      </main>
      <Foot />
      <div className={"lpc-bar" + (bar ? " on" : "")} inert={!bar}><a className="lpc-cta" href={href}>{label}</a></div>
    </div>
  );
}
