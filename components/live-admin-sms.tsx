"use client";
/**
 * Admin SMS on aifekr.com (/admin/sms), backed by /api/admin/sms:
 * provider settings (the key is write-only), a live key check, the mobile
 * sign-up switch with a test code, and sending to one user, picked users,
 * typed numbers or a customer segment, always previewed and confirmed first.
 */
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useApp } from "./providers";
import { Button, Modal } from "./ui";
import { CRM_STATES, CrmTrialSms, type CrmState } from "./live-admin-sms-crm";

type Tx = [string, string, string, string];
type Row = Record<string, unknown>;
type Config = { provider?: "smsir" | "onesms"; configured: boolean; keyHint: string | null; lineNumber: string; otpTemplateId: string; otpParam: string; source: string };
type Broadcast = { id: string; text: string; audience: string; recipients: number; sent: number; failed: number; cost: number | null; status: string; error: string | null; createdAt: string };
type State = { config: Config; phoneSignup: boolean; broadcasts: Broadcast[]; stats: Stats; quota: Quota };
type Audience = { type: "users"; userIds: string[] } | { type: "phones"; phones: string[] } | { type: "segment"; segment: Row };

const API = "/api/admin/sms";

function useT() {
  const { locale } = useApp();
  const i = { fa: 0, en: 1, de: 2, tr: 3 }[locale] ?? 1;
  const tag = ["fa-IR", "en-GB", "de-DE", "tr-TR"][i];
  return { i, fa: i === 0, tx: (c: Tx) => c[i], num: (v: number) => v.toLocaleString(tag), when: (v: string) => new Date(v).toLocaleString(tag, { dateStyle: "medium", timeStyle: "short" }) };
}

async function call(url: string, method: string, body?: unknown): Promise<Row> {
  const res = await fetch(url, { method, credentials: "include", cache: "no-store", headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as Row;
  if (!res.ok) throw Object.assign(new Error(String(data.error ?? data.code ?? `HTTP ${res.status}`)), { data });
  return data;
}

export function LiveAdminSms() {
  const { tx } = useT();
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    setError("");
    call(API, "GET").then((d) => setState(d as unknown as State)).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  if (error) return <p className="plan-notice" role="alert">{error}</p>;
  if (!state) return <section className="panel" aria-busy="true" />;
  return (
    <div className="admin-sms">
      <header className="panel">
        <h1>{tx(["پیامک", "SMS", "SMS", "SMS"])}</h1>
        <p className="muted">{tx(["تنظیم سامانهٔ پیامک (onesms یا sms.ir)، ثبت‌نام با موبایل و ارسال پیامک به کاربران.", "SMS provider settings (sms.ir), mobile sign-up, and messages to users.", "SMS-Anbieter (sms.ir), Registrierung per Handy und Nachrichten an Nutzer.", "SMS sağlayıcısı (sms.ir), cep telefonuyla kayıt ve kullanıcılara mesaj."])}</p>
      </header>
      <Settings config={state.config} onSaved={load} />
      <WelcomeSms />
      <CrmTrialSms />
      <PhoneSignup enabled={state.phoneSignup} configured={state.config.configured && !!state.config.otpTemplateId} onChanged={load} />
      <AudienceCard stats={state.stats} quota={state.quota} />
      <Composer configured={state.config.configured && !!state.config.lineNumber} quota={state.quota} onSent={load} />
      <History rows={state.broadcasts} />
    </div>
  );
}

function Settings({ config, onSaved }: { config: Config; onSaved: () => void }) {
  const { tx, num } = useT();
  const [form, setForm] = useState({ provider: config.provider ?? "smsir", apiKey: "", lineNumber: config.lineNumber, otpTemplateId: config.otpTemplateId, otpParam: config.otpParam || "CODE" });
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<Row | null>(null);
  const [templates, setTemplates] = useState<unknown>(null);
  const run = async (work: () => Promise<void>) => { setBusy(true); try { await work(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } };
  return (
    <section className="panel">
      <h2>{tx(["سامانهٔ پیامک", "SMS provider", "SMS-Anbieter", "SMS sağlayıcısı"])}</h2>
      <p role="status">
        {config.configured
          ? tx(["کلید ثبت شده است", "A key is saved", "Ein Schlüssel ist gespeichert", "Bir anahtar kayıtlı"]) + ` (${config.keyHint})` + (config.source === "env" ? tx([" — از تنظیمات سرور", " — from server settings", " — aus der Serverkonfiguration", " — sunucu ayarlarından"]) : "")
          : tx(["هنوز کلیدی ثبت نشده است.", "No key is saved yet.", "Noch kein Schlüssel gespeichert.", "Henüz anahtar kaydedilmedi."])}
      </p>
      <form className="domain-fields" onSubmit={(e) => { e.preventDefault(); void run(async () => { await call(API, "PUT", form); setForm((f) => ({ ...f, apiKey: "" })); toast.success(tx(["ذخیره شد", "Saved", "Gespeichert", "Kaydedildi"])); onSaved(); }); }}>
        <label>{tx(["سامانهٔ پیامک", "SMS provider", "SMS-Anbieter", "SMS sağlayıcısı"])}
          <select value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value as "smsir" | "onesms", otpParam: e.target.value === "onesms" ? "1" : "CODE" })}>
            <option value="onesms">onesms.ir</option>
            <option value="smsir">sms.ir</option>
          </select>
          <small>{form.provider === "onesms" ? tx(["شناسهٔ الگو همان «شناسه الگو» در پنل onesms است؛ نام متغیر، عدد داخل آکولاد متن الگو است (مثلاً 1 برای {1}). خط ارسال به شکل 98… است.", "The template id is the pattern id from the onesms panel; the variable is the number inside the braces (e.g. 1 for {1}). The sender line looks like 98….", "Vorlagen-ID aus dem onesms-Panel; Variable = Zahl in den Klammern (z. B. 1 für {1}). Absender beginnt mit 98….", "Şablon kimliği onesms panelinden; değişken parantez içindeki sayıdır (ör. {1} için 1). Gönderici hat 98… biçimindedir."]) : tx(["شناسهٔ الگو در sms.ir عددی است؛ با «فهرست الگوها» آن را ببینید.", "sms.ir template ids are numeric; use “List templates” to see them.", "sms.ir-Vorlagen-IDs sind numerisch; siehe „Vorlagen anzeigen“.", "sms.ir şablon kimlikleri sayısaldır; “Şablonları listele” ile görün."])}</small>
        </label>
        <label>{tx(["کلید API (مقدار کامل از پنل سامانه)", "API key (the full value from the provider panel)", "API-Schlüssel (vollständiger Wert aus dem Panel)", "API anahtarı (paneldeki tam değer)"])}
          <input type="password" autoComplete="off" dir="ltr" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} placeholder={config.configured ? tx(["برای تغییر، کلید تازه را وارد کنید", "Enter a new key to replace it", "Neuen Schlüssel eingeben, um ihn zu ersetzen", "Değiştirmek için yeni anahtarı girin"]) : ""} />
                  </label>
        <label>{tx(["شمارهٔ خط ارسال", "Sender line number", "Absendernummer", "Gönderici hat numarası"])}<input dir="ltr" inputMode="numeric" value={form.lineNumber} onChange={(e) => setForm({ ...form, lineNumber: e.target.value.replace(/[^\d+]/g, "") })} /></label>
        <label>{tx(["شناسهٔ الگوی کد ورود", "Sign-in code template id", "Vorlagen-ID für den Anmeldecode", "Giriş kodu şablon kimliği"])}<input dir="ltr" value={form.otpTemplateId} onChange={(e) => setForm({ ...form, otpTemplateId: e.target.value.trim() })} /></label>
        <label>{tx(["نام متغیر کد در الگو", "Code placeholder in the template", "Platzhalter für den Code", "Şablondaki kod değişkeni"])}<input dir="ltr" value={form.otpParam} onChange={(e) => setForm({ ...form, otpParam: e.target.value.trim() })} /></label>
        <div className="span-2 domain-actions">
          <Button type="submit" variant="primary" disabled={busy}>{tx(["ذخیره", "Save", "Speichern", "Kaydet"])}</Button>
          <Button type="button" disabled={busy || !config.configured} onClick={() => void run(async () => setCheck(await call(API, "POST", { action: "check" })))}>{tx(["بررسی کلید و اعتبار", "Check key and credit", "Schlüssel und Guthaben prüfen", "Anahtarı ve krediyi kontrol et"])}</Button>
          {form.provider !== "onesms" && <Button type="button" disabled={busy || !config.configured} onClick={() => void run(async () => setTemplates((await call(API, "POST", { action: "templates" })).templates))}>{tx(["فهرست الگوها", "List templates", "Vorlagen anzeigen", "Şablonları listele"])}</Button>}
        </div>
      </form>
      {check && (
        <dl className="domain-detail" role="status">
          <dt>{tx(["اعتبار پنل", "Panel credit", "Guthaben", "Panel kredisi"])}</dt><dd>{typeof check.credit === "number" ? num(check.credit) : String(check.credit)}</dd>
          <dt>{tx(["خطوط مجاز", "Allowed lines", "Erlaubte Nummern", "İzinli hatlar"])}</dt><dd dir="ltr">{((check.lines as string[]) ?? []).join(", ") || "—"}</dd>
          <dt>{tx(["خط ذخیره‌شده", "Saved line", "Gespeicherte Nummer", "Kayıtlı hat"])}</dt><dd>{check.lineConfigured ? tx(["درست است", "Valid", "Gültig", "Geçerli"]) : tx(["در فهرست خطوط مجاز نیست", "Not among the allowed lines", "Nicht unter den erlaubten Nummern", "İzinli hatlar arasında değil"])}</dd>
        </dl>
      )}
      {templates != null && <pre className="fine-print" dir="ltr" style={{ whiteSpace: "pre-wrap", maxHeight: 280, overflow: "auto" }}>{JSON.stringify(templates, null, 2)}</pre>}
    </section>
  );
}

function PhoneSignup({ enabled, configured, onChanged }: { enabled: boolean; configured: boolean; onChanged: () => void }) {
  const { tx } = useT();
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<void>) => { setBusy(true); try { await work(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } };
  return (
    <section className="panel">
      <h2>{tx(["ثبت‌نام و ورود با موبایل", "Mobile sign-up and sign-in", "Registrierung und Anmeldung per Handy", "Cep telefonuyla kayıt ve giriş"])}</h2>
      <p role="status">{enabled ? tx(["روشن: کاربران تازه می‌توانند با کد پیامکی ثبت‌نام کنند.", "On: new users can sign up with an SMS code.", "An: Neue Nutzer können sich per SMS-Code registrieren.", "Açık: yeni kullanıcılar SMS koduyla kaydolabilir."]) : tx(["خاموش: فقط حساب‌هایی که شماره دارند با کد وارد می‌شوند؛ ثبت‌نام تازه با ایمیل است.", "Off: only accounts that already have a number sign in by code; new sign-ups use email.", "Aus: Nur Konten mit Nummer melden sich per Code an; neue Registrierungen per E-Mail.", "Kapalı: yalnızca numarası olan hesaplar kodla girer; yeni kayıtlar e-postayla."])}</p>
      {!configured && <p className="plan-notice">{tx(["قبل از روشن‌کردن، کلید و شناسهٔ الگوی کد ورود را ذخیره و با کد آزمایشی بررسی کنید.", "Before switching on, save the key and the sign-in template id, and check them with a test code.", "Vor dem Einschalten Schlüssel und Vorlagen-ID speichern und mit einem Testcode prüfen.", "Açmadan önce anahtarı ve şablon kimliğini kaydedip test koduyla kontrol edin."])}</p>}
      <div className="domain-actions">
        <label>{tx(["ارسال کد آزمایشی به", "Send a test code to", "Testcode senden an", "Test kodunu gönder"])}<input dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="09xxxxxxxxx" /></label>
        <Button disabled={busy || !configured || !phone.trim()} onClick={() => void run(async () => { await call(API, "POST", { action: "testCode", phone }); toast.success(tx(["کد آزمایشی فرستاده شد؛ رسیدن آن را روی گوشی بررسی کنید.", "Test code sent; check that it arrives on the phone.", "Testcode gesendet; Eingang am Handy prüfen.", "Test kodu gönderildi; telefona gelip gelmediğini kontrol edin."])); })}>{tx(["ارسال کد آزمایشی", "Send test code", "Testcode senden", "Test kodu gönder"])}</Button>
        <Button variant={enabled ? undefined : "primary"} disabled={busy || (!enabled && !configured)} onClick={() => void run(async () => { await call(API, "POST", { action: "phoneSignup", enabled: !enabled }); onChanged(); })}>
          {enabled ? tx(["خاموش کردن ثبت‌نام با موبایل", "Turn mobile sign-up off", "Handy-Registrierung ausschalten", "Cep kaydını kapat"]) : tx(["روشن کردن ثبت‌نام با موبایل", "Turn mobile sign-up on", "Handy-Registrierung einschalten", "Cep kaydını aç"])}
        </Button>
      </div>
    </section>
  );
}

const PLANS = ["FREE", "STUDENT_MONTHLY", "STUDENT_QUARTERLY", "PRO", "BUSINESS", "TEAM"];
const LANGS: [string, Tx][] = [["fa", ["فارسی", "Persian", "Persisch", "Farsça"]], ["en", ["انگلیسی", "English", "Englisch", "İngilizce"]], ["de", ["آلمانی", "German", "Deutsch", "Almanca"]], ["tr", ["ترکی", "Turkish", "Türkisch", "Türkçe"]]];

/** The same rule the server uses: an Iranian mobile in any common spelling, or null. Anything else is never sent to. */
function iranMobile(raw: string): string | null {
  const d = raw.replace(/[\s-]/g, "").replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)));
  if (/^09\d{9}$/.test(d)) return d;
  if (/^\+989\d{9}$/.test(d)) return "0" + d.slice(3);
  if (/^989\d{9}$/.test(d)) return "0" + d.slice(2);
  if (/^9\d{9}$/.test(d)) return "0" + d;
  return null;
}

type Stats = { customers: number; withNumber: number; iranian: number; notIranian: number; optedOut: number; reachable: number; consented: number; zeroCredit?: number };
type Quota = { used: number; cap: number; remaining: number };
type Recipient = { id: string; name: string | null; email: string | null; mobile: string; consented: boolean; optedOut: boolean };
type Reasons = { invalid: number; duplicate: number; optedOut: number; excluded: number };

function AudienceCard({ stats, quota }: { stats: Stats; quota: Quota }) {
  const { tx, num } = useT();
  const cells: [Tx, number, string?][] = [
    [["مشتریان فعال", "Active customers", "Aktive Kunden", "Aktif müşteriler"], stats.customers],
    [["دارای شمارهٔ موبایل ایران", "With an Iranian mobile", "Mit iranischer Handynummer", "İran cep numarası olan"], stats.iranian],
    [["قابل ارسال امروز", "Reachable today", "Heute erreichbar", "Bugün ulaşılabilir"], stats.reachable, "good"],
    [["با اجازهٔ پیام تبلیغاتی", "Agreed to marketing", "Mit Werbeeinwilligung", "Pazarlama izni olan"], stats.consented],
    [["اعتبارشان تمام شده", "Out of credits", "Ohne Credits", "Kredisi bitmiş"], stats.zeroCredit ?? 0],
    [["انصراف‌داده", "Opted out", "Abgemeldet", "Çıkmış"], stats.optedOut],
    [["شمارهٔ غیرایرانی (کنار گذاشته می‌شود)", "Not an Iranian number (left out)", "Keine iranische Nummer (ausgelassen)", "İran numarası değil (dışarıda)"], stats.notIranian],
  ];
  const pct = quota.cap ? Math.min(100, Math.round((quota.used / quota.cap) * 100)) : 0;
  return (
    <section className="panel" aria-label={tx(["مخاطبان پیامک", "SMS audience", "SMS-Zielgruppe", "SMS kitlesi"])}>
      <h2>{tx(["مخاطبان قابل ارسال", "Who you can reach", "Wen Sie erreichen können", "Ulaşabileceğiniz kişiler"])}</h2>
      <dl className="domain-detail">
        {cells.map(([label, value, tone]) => (<div key={label[1]}><dt>{tx(label)}</dt><dd className={tone === "good" ? "good" : undefined}>{num(value)}</dd></div>))}
      </dl>
      <p role="status" className={quota.remaining === 0 ? "plan-notice" : "muted"} style={{ marginBlockStart: 12 }}>
        {tx(["سقف ارسال ۲۴ ساعت گذشته: ", "Last 24 hours: ", "Letzte 24 Stunden: ", "Son 24 saat: "])}{num(quota.used)} / {num(quota.cap)}{tx([" گیرنده", " recipients", " Empfänger", " alıcı"])} · {tx(["باقی‌مانده ", "left ", "übrig ", "kalan "])}{num(quota.remaining)}
      </p>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={quota.cap} aria-valuenow={quota.used} aria-label={tx(["سقف روزانه", "Daily limit", "Tageslimit", "Günlük sınır"])} style={{ height: 6, borderRadius: 3, background: "var(--surface-2, #0002)", overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: pct >= 90 ? "var(--danger, #e5484d)" : "var(--accent, #ff6b00)" }} />
      </div>
      <p className="fine-print">{tx(["فقط شمارهٔ موبایل ایران (۰۹…) پیامک می‌گیرد. مدیران، حساب‌های مسدود و انصراف‌داده‌ها هیچ‌وقت در فهرست نیستند.", "Only Iranian mobile numbers (09…) get a message. Admins, blocked accounts and opted-out customers are never included.", "Nur iranische Handynummern (09…) erhalten eine Nachricht. Admins, gesperrte Konten und Abgemeldete sind nie dabei.", "Yalnızca İran cep numaraları (09…) mesaj alır. Yöneticiler, engelli hesaplar ve çıkanlar asla dahil edilmez."])}</p>
    </section>
  );
}

/** Ready-made texts. {name} and {email} are filled only when one user is picked under "Several users". Never a password. */
const TEMPLATES: { label: string; text: string }[] = [
  { label: "خوش‌آمد", text: "{name} عزیز، به آی‌فکر خوش آمدید! حساب شما آماده است.\nورود: aifekr.com/login" },
  { label: "اطلاعات حساب", text: "سلام {name}، حساب آی‌فکر شما ساخته شد.\nنام کاربری: {email}\nورود: aifekr.com/login\nرمز عبوری را که جداگانه دریافت کرده‌اید بعد از اولین ورود عوض کنید." },
  { label: "فعال شدن بسته", text: "{name} عزیز، بخش ترید Pro و بستهٔ کامل بیزنس برای حساب آی‌فکر شما فعال شد.\nورود: aifekr.com/login" },
  { label: "اعتبار تمام شده", text: "{name} عزیز، اعتبار آی‌فکر شما تمام شده است. برای ادامه، اعتبار تهیه کنید: aifekr.com/credits\nلغو۱۱" },
  { label: "یادآوری", text: "{name} عزیز، ابزارهای تازهٔ آی‌فکر منتظر شما هستند: aifekr.com\nلغو۱۱" },
];
const fillVars = (text: string, u: Recipient) => text.replace(/\{name\}/g, (u.name ?? "").trim() || "کاربر").replace(/\{email\}/g, u.email ?? "");

function WelcomeSms() {
  const { tx, num } = useT();
  const [s, setS] = useState<{ enabled: boolean; text: string; defaultText: string; sent: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { call(API + "/welcome", "GET").then((d) => setS(d as never)).catch(() => setS(null)); }, []);
  useEffect(load, [load]);
  if (!s) return null;
  const save = async (next: { enabled: boolean; text: string }) => {
    setBusy(true);
    try { await call(API + "/welcome", "PUT", next); toast.success(tx(["ذخیره شد", "Saved", "Gespeichert", "Kaydedildi"])); load(); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <section className="panel">
      <h2>{tx(["پیامک خوش‌آمد بعد از ثبت‌نام", "Welcome SMS after sign-up", "Willkommens-SMS nach Registrierung", "Kayıt sonrası hoş geldin SMS'i"])}</h2>
      <p className="muted">{tx(["فقط برای کسانی که خودشان با موبایل ایرانی (+98) ثبت‌نام می‌کنند، یک بار. {name} با نام کاربر پر می‌شود. رمز عبور هرگز در پیامک نمی‌آید.", "Only for people who sign up themselves with an Iranian mobile (+98), once. {name} becomes the user's name. Passwords are never sent.", "Nur für Selbstregistrierungen mit iranischer Nummer (+98), einmalig. Passwörter werden nie gesendet.", "Yalnızca İran numarasıyla (+98) kendi kaydolanlara, bir kez. Şifre asla gönderilmez."])} · {tx(["تاکنون: ", "Sent so far: ", "Bisher: ", "Şimdiye kadar: "])}{num(s.sent)}</p>
      <label className="toggle-row"><span>{tx(["فعال", "On", "Aktiv", "Açık"])}</span><input type="checkbox" disabled={busy} checked={s.enabled} onChange={(e) => void save({ enabled: e.target.checked, text: s.text })} /></label>
      <label>{tx(["متن", "Text", "Text", "Metin"])}<textarea rows={3} maxLength={300} value={s.text} onChange={(e) => setS({ ...s, text: e.target.value })} /></label>
      <div className="domain-actions">
        <Button disabled={busy || s.text.trim().length < 10} onClick={() => void save({ enabled: s.enabled, text: s.text })}>{tx(["ذخیرهٔ متن", "Save text", "Text speichern", "Metni kaydet"])}</Button>
        <button type="button" className="link" onClick={() => setS({ ...s, text: s.defaultText })}>{tx(["متن پیش‌فرض", "Default text", "Standardtext", "Varsayılan metin"])}</button>
      </div>
    </section>
  );
}

function Composer({ configured, quota, onSent }: { configured: boolean; quota: Quota; onSent: () => void }) {
  const { tx, num } = useT();
  const [kind, setKind] = useState<"one" | "users" | "segment" | "phones">("one");
  const [one, setOne] = useState("");
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Recipient[] | null>(null);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [people, setPeople] = useState<Record<string, Recipient>>({});
  const [phones, setPhones] = useState("");
  const [segment, setSegment] = useState<{ plans: string[]; paid: "" | "paid" | "unpaid"; days: string; languages: string[]; consentedOnly: boolean; zeroCredits: boolean; crm: "" | CrmState }>({ plans: [], paid: "", days: "", languages: [], consentedOnly: false, zeroCredits: false, crm: "" });
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<Row | null>(null);
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const oneMobile = iranMobile(one);
  const audience = (): Audience => kind === "one" ? { type: "phones", phones: oneMobile ? [oneMobile] : [] }
    : kind === "users" ? { type: "users", userIds: Object.keys(picked) }
    : kind === "phones" ? { type: "phones", phones: phones.split(/[\s,،]+/).filter(Boolean) }
    : { type: "segment", segment: { ...(segment.plans.length ? { plans: segment.plans } : {}), ...(segment.paid ? { paid: segment.paid } : {}), ...(Number(segment.days) > 0 ? { signedUpWithinDays: Number(segment.days) } : {}), ...(segment.languages.length ? { languages: segment.languages } : {}), ...(segment.consentedOnly ? { consentedOnly: true } : {}), ...(segment.zeroCredits ? { zeroCredits: true } : {}), ...(segment.crm ? { crm: segment.crm } : {}) } };
  const hasAudience = kind === "one" ? !!oneMobile : kind === "users" ? Object.keys(picked).length > 0 : kind === "phones" ? phones.trim().length > 0 : true;
  const reset = () => { setPreview(null); setAllowDuplicate(false); };
  const pickedIds = Object.keys(picked);
  const single = kind === "users" && pickedIds.length === 1 ? people[pickedIds[0]] ?? null : null;
  const hasVars = /\{(name|email)\}/.test(text);
  const finalText = single ? fillVars(text, single) : text;
  const varsBlocked = hasVars && !single;
  const search = async () => {
    const d = await call(`${API}/recipients?search=${encodeURIComponent(query.trim())}`, "GET");
    setFound((d.users as Recipient[]) ?? []);
  };
  const run = async (work: () => Promise<void>) => { setBusy(true); try { await work(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } };

  const recipients = Number(preview?.recipients ?? 0);
  const reasons = (preview?.reasons ?? { invalid: 0, duplicate: 0, optedOut: 0, excluded: 0 }) as Reasons;
  const prevQuota = (preview?.quota ?? quota) as Quota;
  const overQuota = !!preview && recipients > prevQuota.remaining;
  const duplicate = !!preview?.duplicateRecent;
  const canSend = !!preview && recipients > 0 && !overQuota && (!duplicate || allowDuplicate);
  const modes: [typeof kind, Tx][] = [
    ["one", ["یک نفر", "One person", "Eine Person", "Tek kişi"]],
    ["users", ["چند کاربر", "Several users", "Mehrere Nutzer", "Birkaç kullanıcı"]],
    ["segment", ["دسته‌ای از مشتریان", "A customer segment", "Kundensegment", "Müşteri segmenti"]],
    ["phones", ["فهرست شماره‌ها", "A list of numbers", "Nummernliste", "Numara listesi"]],
  ];
  const reasonRows: [keyof Reasons, Tx][] = [
    ["invalid", ["شمارهٔ موبایل ایران نبود", "not an Iranian mobile number", "keine iranische Handynummer", "İran cep numarası değil"]],
    ["duplicate", ["شمارهٔ تکراری", "duplicate number", "doppelte Nummer", "yinelenen numara"]],
    ["optedOut", ["از پیام تبلیغاتی انصراف داده", "opted out of marketing", "hat sich abgemeldet", "pazarlamadan çıkmış"]],
    ["excluded", ["مدیر، مسدود یا حذف‌شده", "admin, blocked or removed", "Admin, gesperrt oder entfernt", "yönetici, engelli veya silinmiş"]],
  ];

  return (
    <section className="panel">
      <h2>{tx(["ارسال پیامک", "Send an SMS", "SMS senden", "SMS gönder"])}</h2>
      {!configured && <p className="plan-notice">{tx(["برای ارسال، کلید و شمارهٔ خط را ذخیره کنید.", "Save the key and the line number to send.", "Zum Senden Schlüssel und Nummer speichern.", "Göndermek için anahtarı ve hat numarasını kaydedin."])}</p>}
      <div className="chips" role="radiogroup" aria-label={tx(["گیرندگان", "Recipients", "Empfänger", "Alıcılar"])}>
        {modes.map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? "selected" : ""} onClick={() => { setKind(k); reset(); }}>{tx(label)}</button>
        ))}
      </div>

      {kind === "one" && (
        <div>
          <label>{tx(["شمارهٔ موبایل گیرنده", "Recipient's mobile number", "Handynummer des Empfängers", "Alıcının cep numarası"])}
            <input dir="ltr" inputMode="tel" autoComplete="off" value={one} onChange={(e) => { reset(); setOne(e.target.value); }} placeholder="09xxxxxxxxx" aria-invalid={!!one.trim() && !oneMobile} />
          </label>
          <p role="status" className={one.trim() && !oneMobile ? "plan-notice" : "muted"}>
            {!one.trim() ? tx(["شمارهٔ ایرانی را با ۰۹، ‎+۹۸ یا ۹۸ وارد کنید.", "Enter an Iranian number as 09…, +98… or 98….", "Iranische Nummer als 09…, +98… oder 98… eingeben.", "İran numarasını 09…, +98… veya 98… olarak girin."])
              : oneMobile ? <>{tx(["ارسال به ", "Will send to ", "Senden an ", "Gönderilecek: "])}<bdi dir="ltr">{oneMobile}</bdi></>
              : tx(["این شمارهٔ موبایل ایران نیست؛ پیامک به آن فرستاده نمی‌شود.", "This is not an Iranian mobile number; nothing will be sent to it.", "Das ist keine iranische Handynummer; es wird nichts gesendet.", "Bu bir İran cep numarası değil; gönderim yapılmaz."])}
          </p>
          <small className="muted">{tx(["برای پیدا کردن شمارهٔ یک مشتری، از «چند کاربر» جست‌وجو کنید. شمارهٔ تایپ‌شده بدون بررسی انصراف فرستاده می‌شود؛ مسئولیتش با شماست.", "To find a customer's number, search under “Several users”. A typed number is sent without an opt-out check; that is your call.", "Die Nummer eines Kunden finden Sie über „Mehrere Nutzer“. Eine eingetippte Nummer wird ohne Abmelde-Prüfung gesendet.", "Bir müşterinin numarasını “Birkaç kullanıcı” altında arayın. Yazılan numara çıkış kontrolü olmadan gönderilir."])}</small>
        </div>
      )}

      {kind === "users" && (
        <div>
          <form className="domain-actions" onSubmit={(e) => { e.preventDefault(); if (query.trim().length >= 2) void run(search); }}>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tx(["نام، ایمیل یا موبایل (حداقل ۲ حرف)", "Name, email or mobile (2+ characters)", "Name, E-Mail oder Handy (mind. 2 Zeichen)", "Ad, e-posta veya cep (en az 2 karakter)"])} aria-label={tx(["جست‌وجوی کاربر", "Search users", "Nutzer suchen", "Kullanıcı ara"])} />
            <Button type="submit" disabled={busy || query.trim().length < 2}>{tx(["جست‌وجو", "Search", "Suchen", "Ara"])}</Button>
          </form>
          {found && !found.length && <p className="muted">{tx(["مشتری‌ای با شمارهٔ موبایل ایران پیدا نشد.", "No customer with an Iranian mobile number found.", "Kein Kunde mit iranischer Handynummer gefunden.", "İran cep numaralı müşteri bulunamadı."])}</p>}
          {(found ?? []).map((u) => (
            <label className="toggle-row" key={u.id}>
              <span>
                <strong>{u.name || u.email || u.id}</strong> <bdi dir="ltr" className="muted">{u.mobile}</bdi>
                {u.optedOut ? <small className="muted"> · {tx(["انصراف داده", "opted out", "abgemeldet", "çıkmış"])}</small> : u.consented ? <small className="muted"> · {tx(["اجازهٔ تبلیغات دارد", "agreed to marketing", "Werbeeinwilligung", "pazarlama izni var"])}</small> : null}
              </span>
              <input type="checkbox" disabled={u.optedOut} checked={!!picked[u.id]} onChange={(e) => { reset(); setPicked((p) => { const n = { ...p }; if (e.target.checked) { n[u.id] = u.name || u.email || u.mobile; setPeople((q) => ({ ...q, [u.id]: u })); } else delete n[u.id]; return n; }); }} />
            </label>
          ))}
          {!!Object.keys(picked).length && (
            <p className="muted">{tx(["انتخاب‌شده: ", "Selected: ", "Ausgewählt: ", "Seçilen: "])}{num(Object.keys(picked).length)} — {Object.values(picked).join("، ")} <button type="button" className="link" onClick={() => { reset(); setPicked({}); }}>{tx(["پاک کردن انتخاب", "Clear", "Leeren", "Temizle"])}</button></p>
          )}
        </div>
      )}

      {kind === "phones" && (
        <label>{tx(["شماره‌ها (هر خط یا با ویرگول)", "Numbers (one per line or comma-separated)", "Nummern (pro Zeile oder mit Komma)", "Numaralar (satır başına veya virgülle)"])}<textarea dir="ltr" rows={4} value={phones} onChange={(e) => { reset(); setPhones(e.target.value); }} /></label>
      )}

      {kind === "segment" && (
        <div className="domain-fields">
          <fieldset className="span-2"><legend>{tx(["پلن", "Plan", "Tarif", "Plan"])}</legend>
            <div className="chips">{PLANS.map((p) => <button key={p} type="button" className={segment.plans.includes(p) ? "selected" : ""} aria-pressed={segment.plans.includes(p)} onClick={() => { reset(); setSegment((s) => ({ ...s, plans: s.plans.includes(p) ? s.plans.filter((x) => x !== p) : [...s.plans, p] })); }}><bdi dir="ltr">{p}</bdi></button>)}</div>
            <small className="muted">{tx(["هیچ پلنی انتخاب نشود یعنی همهٔ پلن‌ها.", "No plan selected means every plan.", "Keine Auswahl = alle Tarife.", "Seçim yoksa tüm planlar."])}</small>
          </fieldset>
          <fieldset className="span-2"><legend>{tx(["زبان کاربر", "Customer language", "Sprache", "Dil"])}</legend>
            <div className="chips">{LANGS.map(([code, label]) => <button key={code} type="button" className={segment.languages.includes(code) ? "selected" : ""} aria-pressed={segment.languages.includes(code)} onClick={() => { reset(); setSegment((s) => ({ ...s, languages: s.languages.includes(code) ? s.languages.filter((x) => x !== code) : [...s.languages, code] })); }}>{tx(label)}</button>)}</div>
            <small className="muted">{tx(["هیچ زبانی انتخاب نشود یعنی همه.", "No language selected means all.", "Keine Auswahl = alle Sprachen.", "Seçim yoksa hepsi."])}</small>
          </fieldset>
          <label>{tx(["خرید", "Purchases", "Käufe", "Satın alma"])}
            <select value={segment.paid} onChange={(e) => { reset(); setSegment({ ...segment, paid: e.target.value as typeof segment.paid }); }}>
              <option value="">{tx(["همه", "Everyone", "Alle", "Herkes"])}</option>
              <option value="paid">{tx(["حداقل یک خرید موفق", "At least one purchase", "Mindestens ein Kauf", "En az bir satın alma"])}</option>
              <option value="unpaid">{tx(["بدون خرید", "No purchase yet", "Noch kein Kauf", "Henüz satın alma yok"])}</option>
            </select>
          </label>
          <label>CRM
            <select value={segment.crm} onChange={(e) => { reset(); setSegment({ ...segment, crm: e.target.value as "" | CrmState }); }}>
              <option value="">{tx(["همه", "Everyone", "Alle", "Herkes"])}</option>
              {CRM_STATES.map(([id, label]) => <option key={id} value={id}>{tx(label)}</option>)}
            </select>
          </label>
          <label>{tx(["ثبت‌نام در چند روز اخیر (خالی = همه)", "Signed up in the last N days (empty = all)", "In den letzten N Tagen registriert (leer = alle)", "Son N günde kaydolanlar (boş = hepsi)"])}<input inputMode="numeric" dir="ltr" value={segment.days} onChange={(e) => { reset(); setSegment({ ...segment, days: e.target.value.replace(/\D/g, "") }); }} /></label>
          <label className="toggle-row span-2"><span>{tx(["فقط کسانی که اجازهٔ پیام تبلیغاتی داده‌اند", "Only customers who agreed to marketing messages", "Nur mit Werbeeinwilligung", "Yalnızca pazarlama izni verenler"])}</span><input type="checkbox" checked={segment.consentedOnly} onChange={(e) => { reset(); setSegment({ ...segment, consentedOnly: e.target.checked }); }} /></label>
          <label className="toggle-row span-2"><span>{tx(["فقط کسانی که اعتبارشان صفر شده", "Only customers whose credits ran out", "Nur Kunden ohne Credits", "Yalnızca kredisi bitenler"])}</span><input type="checkbox" checked={segment.zeroCredits} onChange={(e) => { reset(); setSegment({ ...segment, zeroCredits: e.target.checked }); }} /></label>
        </div>
      )}

      <div className="chips" aria-label={tx(["پیام‌های آماده", "Ready-made messages", "Vorlagen", "Hazır mesajlar"])}>
        {TEMPLATES.map((t) => <button key={t.label} type="button" onClick={() => { reset(); setText(t.text); }}>{t.label}</button>)}
      </div>
      {varsBlocked && <p className="plan-notice">{tx(["{name} و {email} فقط وقتی پر می‌شوند که در «چند کاربر» دقیقاً یک نفر را انتخاب کنید. برای ارسال گروهی آن‌ها را از متن بردارید.", "{name} and {email} are filled only when exactly one user is picked under “Several users”. Remove them for group sends.", "{name}/{email} nur bei genau einem gewählten Nutzer.", "{name}/{email} yalnızca tek kullanıcı seçiliyken doldurulur."])}</p>}
      <label>{tx(["متن پیامک", "Message text", "Nachrichtentext", "Mesaj metni"])}
        <textarea rows={4} maxLength={600} value={text} onChange={(e) => { reset(); setText(e.target.value); }} />
        <small className="muted">{num(text.length)} / {num(600)} · {tx(["حدود ", "about ", "etwa ", "yaklaşık "])}{num(Math.max(1, Math.ceil(text.length / 70)))} {tx(["پیامک برای هر نفر", "SMS per person", "SMS pro Person", "kişi başı SMS"])}</small>
      </label>
      <div className="domain-actions">
        <Button disabled={busy || !configured || text.trim().length < 2 || !hasAudience || varsBlocked} onClick={() => void run(async () => setPreview(await call(API + "/send", "POST", { audience: audience(), text: finalText, preview: true })))}>{tx(["پیش‌نمایش گیرندگان", "Preview recipients", "Empfänger anzeigen", "Alıcıları önizle"])}</Button>
        {canSend && <Button variant="primary" disabled={busy} onClick={() => setConfirming(true)}>{tx(["ارسال به ", "Send to ", "Senden an ", "Gönder: "])}{num(recipients)}{tx([" نفر", " people", " Personen", " kişi"])}</Button>}
      </div>

      {preview && (
        <div role="status">
          <p>
            <strong>{num(recipients)}</strong> {tx(["گیرندهٔ دارای شمارهٔ موبایل ایران", "recipients with an Iranian mobile number", "Empfänger mit iranischer Handynummer", "İran cep numaralı alıcı"])}
            {recipients > 0 && <> · {tx(["حدود ", "about ", "etwa ", "yaklaşık "])}{num(Number(preview.estimatedMessages))} {tx(["پیامک در مجموع", "messages in total", "Nachrichten insgesamt", "toplam mesaj"])}</>}
            {((preview.sample as string[]) ?? []).length > 0 && <> · <bdi dir="ltr">{(preview.sample as string[]).join(", ")}</bdi></>}
          </p>
          {Number(preview.skipped) > 0 && (
            <ul className="muted">
              {reasonRows.filter(([k]) => reasons[k] > 0).map(([k, label]) => <li key={k}>{num(reasons[k])} {tx([" کنار گذاشته شد: ", " left out: ", " ausgelassen: ", " dışarıda: "])}{tx(label)}</li>)}
            </ul>
          )}
          {recipients === 0 && <p className="plan-notice">{tx(["هیچ گیرندهٔ معتبری نیست.", "There is no valid recipient.", "Es gibt keinen gültigen Empfänger.", "Geçerli alıcı yok."])}</p>}
          {overQuota && <p className="plan-notice" role="alert">{tx(["از سقف ۲۴ ساعت بیشتر می‌شود؛ فقط ", "This passes the 24-hour limit; only ", "Das überschreitet das 24-Stunden-Limit; nur ", "24 saatlik sınırı aşar; yalnızca "])}{num(prevQuota.remaining)}{tx([" گیرندهٔ دیگر مجاز است. دسته را کوچک‌تر کنید.", " more recipients are allowed. Narrow the audience.", " weitere Empfänger erlaubt. Zielgruppe verkleinern.", " alıcıya daha izin var. Kitleyi daraltın."])}</p>}
          {duplicate && (
            <label className="toggle-row plan-notice">
              <span>{tx(["همین متن در ۲۴ ساعت گذشته به چند نفر فرستاده شده است. مطمئن هستید دوباره می‌فرستید؟", "This exact text already went to several people in the last 24 hours. Send it again anyway?", "Dieser Text ging in den letzten 24 Stunden schon an mehrere Personen. Trotzdem erneut senden?", "Bu metin son 24 saatte birkaç kişiye zaten gitti. Yine de tekrar gönderilsin mi?"])}</span>
              <input type="checkbox" checked={allowDuplicate} onChange={(e) => setAllowDuplicate(e.target.checked)} />
            </label>
          )}
        </div>
      )}

      {confirming && preview && (
        <Modal title={tx(["تأیید ارسال", "Confirm send", "Senden bestätigen", "Gönderimi onayla"])} onClose={() => !busy && setConfirming(false)}>
          <p>{tx(["این پیامک واقعاً به ", "This SMS really goes to ", "Diese SMS geht wirklich an ", "Bu SMS gerçekten "])}{num(recipients)}{tx([" نفر فرستاده می‌شود و هزینهٔ آن از اعتبار پنل کم می‌شود. قابل برگشت نیست.", " people and is charged to the panel credit. It cannot be undone.", " Personen und wird vom Guthaben abgezogen. Nicht rückgängig zu machen.", " kişiye gider ve panel kredisinden düşülür. Geri alınamaz."])}</p>
          <blockquote style={{ whiteSpace: "pre-wrap" }}>{finalText}</blockquote>
          <div className="domain-actions">
            <Button variant="primary" disabled={busy} onClick={() => void run(async () => {
              try {
                const r = await call(API + "/send", "POST", { audience: audience(), text: finalText, confirmCount: recipients, ...(duplicate && allowDuplicate ? { allowDuplicate: true } : {}) });
                toast.success(`${tx(["فرستاده شد: ", "Sent: ", "Gesendet: ", "Gönderildi: "])}${num(Number(r.sent))} · ${tx(["ناموفق: ", "failed: ", "fehlgeschlagen: ", "başarısız: "])}${num(Number(r.failed))}`);
                setConfirming(false); setPreview(null); setAllowDuplicate(false); setText(""); onSent();
              } catch (e) {
                // The audience or today's quota changed since the preview: close and make the admin look again.
                setConfirming(false); setPreview(null); throw e;
              }
            })}>{tx(["ارسال", "Send", "Senden", "Gönder"])}</Button>
            <Button disabled={busy} onClick={() => setConfirming(false)}>{tx(["انصراف", "Cancel", "Abbrechen", "Vazgeç"])}</Button>
          </div>
        </Modal>
      )}
    </section>
  );
}

function History({ rows }: { rows: Broadcast[] }) {
  const { tx, num, when } = useT();
  const kind = (a: string) => { try { const t = (JSON.parse(a) as { type?: string }).type; return t === "single" ? tx(["یک نفر", "One person", "Eine Person", "Tek kişi"]) : t === "users" ? tx(["کاربران انتخابی", "Picked users", "Ausgewählte Nutzer", "Seçili kullanıcılar"]) : t === "phones" ? tx(["شماره‌های دلخواه", "Typed numbers", "Eingegebene Nummern", "Yazılan numaralar"]) : tx(["دسته", "Segment", "Segment", "Segment"]); } catch { return "—"; } };
  return (
    <section className="panel">
      <h2>{tx(["ارسال‌های اخیر", "Recent sends", "Letzte Sendungen", "Son gönderimler"])}</h2>
      {!rows.length ? <p className="muted">{tx(["هنوز پیامکی از اینجا فرستاده نشده است.", "No SMS has been sent from here yet.", "Von hier wurde noch keine SMS gesendet.", "Buradan henüz SMS gönderilmedi."])}</p> : (
        <div className="table-scroll"><table className="admin-finance-table">
          <thead><tr>{([["زمان", "When", "Wann", "Zaman"], ["گیرندگان", "Audience", "Empfänger", "Alıcılar"], ["متن", "Text", "Text", "Metin"], ["تعداد", "Recipients", "Anzahl", "Sayı"], ["موفق", "Sent", "Gesendet", "Gönderildi"], ["ناموفق", "Failed", "Fehlgeschlagen", "Başarısız"], ["وضعیت", "Status", "Status", "Durum"]] as Tx[]).map((h) => <th key={h[1]}>{tx(h)}</th>)}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}><td>{when(r.createdAt)}</td><td>{kind(r.audience)}</td><td><span className="cell-clamp">{r.text}</span></td><td>{num(r.recipients)}</td><td>{num(r.sent)}</td><td>{num(r.failed)}</td>
              <td>{r.status === "done" ? tx(["انجام شد", "Done", "Fertig", "Tamam"]) : r.status === "failed" ? tx(["ناموفق", "Failed", "Fehlgeschlagen", "Başarısız"]) : tx(["در حال ارسال", "Sending", "Wird gesendet", "Gönderiliyor"])}{r.error && <small className="muted"> · {r.error}</small>}</td></tr>
          ))}</tbody>
        </table></div>
      )}
    </section>
  );
}
