"use client";
import Link, { useHref, useSite } from "@/components/site-link";
import { LiveOnboarding } from "./live-onboarding";
import { useShell } from "./live-shell-context";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "./providers";
import { Button, Icon, Modal, SectionTitle, ToolCard } from "./ui";
import { tools, publicPages } from "@/mocks/catalog";
import { FAQ, Plans } from "./account";
import { CourseCards } from "./workspaces";
import { toast } from "sonner";
import { ProductDirectory, ProductPage } from "./product-pages";
import { EditorialPage } from "./editorial-pages";
export function Auth({ register = false }: { register?: boolean }) {
  const { fa, t, tl } = useApp();
  const router = useRouter();
  const [method, setMethod] = useState("phone");
  const [phase, setPhase] = useState(0);
  const [busy, setBusy] = useState(false);
  const [timer, setTimer] = useState(0);
  useEffect(() => {
    if (!timer) return;
    const id = setTimeout(() => setTimer((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [timer]);
  return (
    <div className="auth-layout">
      <div className="auth-form panel">
        <span className="eyebrow orange-text">
          {tl("یک فکر، هزار امکان", "ONE SPARK. A THOUSAND POSSIBILITIES.")}
        </span>
        <h1>
          {register ? t("welcome") : tl("خوش برگشتی!", "Welcome back.")}
        </h1>
        <p>
          {tl("به فضای فکرهای بزرگت وارد شو.", "Make yourself at home. Your ideas are waiting.")}
        </p>
        <div className="chips">
          {["phone", "email"].map((m) => (
            <button
              className={method === m ? "selected" : ""}
              onClick={() => {
                setMethod(m);
                setPhase(0);
              }}
              key={m}
            >
              {m === "phone" ? (tl("شماره موبایل", "Phone")) : t("email")}
            </button>
          ))}
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            await new Promise((r) => setTimeout(r, 650));
            setBusy(false);
            if (method === "phone" && phase === 0) {
              setPhase(1);
              setTimer(60);
              toast.info(tl("کد آزمایشی: ۱۲۳۴۵۶", "Demo code: 123456"));
            } else {if(register){const code=new URLSearchParams(location.search).get('ref');if(code&&/^[A-Za-z0-9_-]{1,64}$/.test(code)){const events=JSON.parse(localStorage.getItem('aifekr-referral-events')||'[]');if(!events.some((event:{code:string;type:string})=>event.code===code&&event.type==='signup'))localStorage.setItem('aifekr-referral-events',JSON.stringify([{id:crypto.randomUUID(),code,type:'signup',date:new Date().toISOString(),name:tl('ثبت‌نام نمونه', 'Demo signup')},...events]));}}router.push(register ? "/onboarding" : "/home");}
          }}
        >
          {phase === 0 ? (
            <>
              <label>
                {method === "phone"
                  ? tl("شماره موبایل", "Phone number")
                  : t("email")}
                <input
                  type={method === "phone" ? "tel" : "email"}
                  pattern={method === "phone" ? "[+0-9۰-۹ ]{10,15}" : undefined}
                  required
                  placeholder={
                    method === "phone" ? "0912 345 6789" : "you@example.com"
                  }
                  dir="ltr"
                />
              </label>
              {method === "email" && (
                <label>
                  {tl("گذرواژه", "Password")}
                  <input
                    type="password"
                    minLength={8}
                    required
                    autoComplete={
                      register ? "new-password" : "current-password"
                    }
                  />
                </label>
              )}
            </>
          ) : (
            <>
              <label>
                {tl("کد شش‌رقمی را وارد کن", "Enter the six-digit code")}
                <input
                  required
                  autoFocus
                  inputMode="numeric"
                  pattern="123456"
                  maxLength={6}
                  placeholder="123456"
                  className="otp-input"
                  aria-describedby="otp-help"
                />
              </label>
              <small id="otp-help">
                {tl("کد آزمایشی: 123456", "Demo code: 123456")}
              </small>
              <Button
                disabled={timer > 0}
                onClick={() => {
                  setTimer(60);
                  toast.info("123456");
                }}
              >
                {timer > 0 ? `${timer}s` : tl("ارسال دوباره", "Resend code")}
              </Button>
            </>
          )}
          <Button type="submit" variant="primary full" disabled={busy}>
            {busy
              ? t("loading")
              : phase === 0 && method === "phone"
                ? tl("دریافت کد ورود", "Send a code")
                : t("continue")}
          </Button>
        </form>
        <Button
          className="full"
          onClick={() => {
            toast.info(t("mock"));
            router.push("/home");
          }}
        >
          <Icon name="Chrome" size={17} />
          {tl("ادامه با گوگل (نمایشی)", "Continue with Google (demo)")}
        </Button>
        <p className="fine-print">
          {t("mock")} ·{" "}
          <Link href={register ? "/login" : "/register"}>
            {register ? t("login") : t("start")}
          </Link>
        </p>
      </div>
      <div className="auth-art">
        <img src="/art/orbit.svg" alt="" />
        <h2>
          {tl("جایی برای فکرهای تو.", "A little space for your big ideas.")}
        </h2>
        <p>{tl("بساز، یاد بگیر، جلو برو.", "Create. Learn. Keep moving.")}</p>
      </div>
    </div>
  );
}
export function Onboarding() {
  // aifekr.com: the account's real onboarding (answers saved on the main site).
  if (useShell()?.welcome) return <LiveOnboarding />;
  return <DemoOnboarding />;
}
function DemoOnboarding() {
  const { fa, t, tl } = useApp();
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const router = useRouter();
  return (
    <div className="onboarding panel">
      <span className="eyebrow orange-text">{t("welcome")}</span>
      <div className="stepper">
        {[0, 1, 2].map((s) => (
          <button
            key={s}
            className={step === s ? "current" : ""}
            onClick={() => setStep(s)}
          >
            <span>{s + 1}</span>
          </button>
        ))}
      </div>
      <h1>
        {fa
          ? [
              "دوست داری از کجا شروع کنی؟",
              "کسب‌وکارت در چه زمینه‌ای است؟",
              "اولین جرقه را با هم بزنیم.",
            ][step]
          : [
              "What brings you here?",
              "What’s your world?",
              "Let’s make your first little spark.",
            ][step]}
      </h1>
      <p>
        {tl("این انتخاب فقط فضای کارت را شخصی‌تر می‌کند.", "We’ll make your workspace feel a little more like you.")}
      </p>
      <div className="onboarding-options">
        {(step === 0
          ? ["Create", "Business", "Study", "Fitness", "Chat"]
          : step === 1
            ? ["Real estate", "Clinic", "Shop", "Agency", "Personal"]
            : ["Image", "Chat", "Learn"]
        ).map((s, i) => (
          <button
            className={selected.includes(s) ? "selected" : ""}
            key={s}
            onClick={() =>
              setSelected((a) =>
                a.includes(s) ? a.filter((x) => x !== s) : [...a, s],
              )
            }
          >
            <Icon
              name={
                [
                  "Sparkles",
                  "BriefcaseBusiness",
                  "BookOpen",
                  "Dumbbell",
                  "MessagesSquare",
                ][i % 5]
              }
              size={26}
            />
            {fa
              ? (step === 0
                  ? ["خلاقیت", "کسب‌وکار", "یادگیری", "تناسب اندام", "گفتگو"]
                  : step === 1
                    ? ["املاک", "کلینیک", "فروشگاه", "آژانس", "شخصی"]
                    : ["ساخت تصویر", "شروع گفتگو", "یادگیری"])[i]
              : s}
          </button>
        ))}
      </div>
      <Button
        variant="primary full"
        onClick={() =>
          step < 2
            ? setStep((s) => s + 1)
            : router.push(
                "/chat?prompt=" +
                  encodeURIComponent(
                    tl("برای شروع یک ایدهٔ خلاقانه بده", "Give me a creative first idea"),
                  ),
              )
        }
      >
        {step < 2
          ? t("next")
          : tl("اولین ایده‌ام را بساز", "Make my first idea")}
      </Button>
      <Link className="text-link" href="/home">
        {t("skip")}
      </Link>
    </div>
  );
}
export function PublicPage({ path }: { path: string }) {
  const { fa, t, tl } = useApp();
  const part = path.split("/")[1];
  if (
    ["about", "contact", "privacy", "security", "terms", "guides"].includes(
      part,
    )
  )
    return <EditorialPage path={path} />;
  if (["features", "solutions", "industry"].includes(part))
    return <ProductPage path={path} />;
  const page = publicPages.find((x) => x[0] === part);
  const title = page
    ? fa
      ? page[1]
      : page[2]
    : part === "solutions"
      ? tl("راهکاری برای دنیای تو", "Made for your world")
      : part === "features"
        ? tl("یک امکان تازه برای ایده‌هایت", "A new possibility for your ideas")
        : tl("با ای آی فکر، یک قدم جلوتر", "A little further with AIFekr");
  return (
    <div className="public-section public-article">
      <span className="eyebrow orange-text">AIFekr / {part.toUpperCase()}</span>
      <h1>{title}</h1>
      <p className="lead">
        {tl("فناوری وقتی ارزشمند است که زندگی را ساده‌تر کند. ما برای ساختن، یادگرفتن و رشد کردن، یک فضای یکپارچه طراحی کرده‌ایم.", "Technology matters when it makes life a little simpler. AIFekr brings creating, learning and growing into one thoughtful space.")}
      </p>
      {part === "contact" ? (
        <form
          className="panel contact-form"
          onSubmit={(e) => {
            e.preventDefault();
            toast.success(
              tl("پیام آزمایشی ثبت شد؛ پیامی ارسال نشده است.", "Demo message recorded; nothing was sent."),
            );
          }}
        >
          <label>
            {t("name")}
            <input required />
          </label>
          <label>
            {t("email")}
            <input type="email" required />
          </label>
          <label>
            {tl("پیام تو", "Your message")}
            <textarea required rows={5} />
          </label>
          <Button type="submit" variant="primary">
            {t("send")}
          </Button>
        </form>
      ) : ["privacy", "terms", "security"].includes(part) ? (
        <div className="panel prose">
          <h2>{tl("دربارهٔ این نسخه", "About this demo")}</h2>
          <p>
            {tl("این پروژه یک رابط کاربری آزمایشی است. هیچ سرویس هوش مصنوعی، پرداخت، انتشار یا اتصال حساب واقعی فعال نیست. اطلاعات پروفایل، تنظیمات و خروجی‌های نمونه در حافظهٔ مرورگر ذخیره می‌شوند.", "This project is an interactive interface demo. No live AI, payment, publishing or account connection is enabled. Preferences and sample outputs are stored in your browser.")}
          </p>
          <h2>{tl("کنترل داده‌ها", "Your data, your choice")}</h2>
          <p>
            {tl("از تنظیمات می‌توانی داده‌های آزمایشی را دریافت یا پاک کنی. اطلاعات حساس یا واقعی را در این نسخه وارد نکن.", "Export or clear your sample data from Settings. Use sample information when exploring this demo.")}
          </p>
          <Link href="/settings">{t("settings")}</Link>
        </div>
      ) : part === "guides" && path.split("/").length > 2 ? (
        <article className="panel prose">
          <h2>
            {tl("از یک سؤال خوب شروع کن", "Start with a good question")}
          </h2>
          <p>
            {tl("هدف، مخاطب و شکل خروجی را روشن بنویس. برای مثال: «برای یک فروشگاه کوچک، سه ایدهٔ پست با لحن دوستانه بنویس.»", "Describe your goal, audience and desired format. Try: “Write three friendly social post ideas for a small shop.”")}
          </p>
          <h2>{tl("قدم‌های کوچک", "Small steps")}</h2>
          <p>
            {tl("ابتدا یک نسخهٔ ساده بساز، نتیجه را ببین و جزئیات را بهتر کن. هزینهٔ هر عملیات کنار دکمهٔ ساخت نمایش داده می‌شود.", "Begin with a small version, review the result, and refine the details. Credit costs are visible before each action.")}
          </p>
          <Link href="/chat" className="btn primary">
            {t("start")}
          </Link>
        </article>
      ) : (
        <>
          <div className="tool-grid">
            {tools
              .slice(part === "guides" ? 0 : 4, part === "guides" ? 3 : 10)
              .map((tool) => (
                <ToolCard key={tool.slug} tool={tool} />
              ))}
          </div>
          <Link
            href={part === "guides" ? "/guides/getting-started" : "/register"}
            className="btn primary"
          >
            {part === "guides" ? t("read") : t("start")}
            <Icon name="ArrowLeft" size={17} />
          </Link>
        </>
      )}
    </div>
  );
}
