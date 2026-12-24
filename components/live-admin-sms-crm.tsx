"use client";
/**
 * The automatic SMS of the free CRM trial (/api/admin/sms/crm): each text with
 * its own switch and results, and the list of trial accounts. All are off until
 * switched on here; the main site decides who gets one and when.
 */
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useApp } from "./providers";
import { Button } from "./ui";

type Tx = [string, string, string, string];
export type CrmState = "trial" | "ending" | "ended" | "bought";
export const CRM_STATES: [CrmState, Tx][] = [
  ["trial", ["در ۳ روز رایگان", "In the 3 free days", "In den 3 Gratistagen", "3 ücretsiz günde"]],
  ["ending", ["کمتر از ۲۴ ساعت مانده", "Less than 24 hours left", "Weniger als 24 Stunden übrig", "24 saatten az kaldı"]],
  ["ended", ["تمام شده و نخریده", "Ended, not bought", "Abgelaufen, nicht gekauft", "Bitti, satın almadı"]],
  ["bought", ["خریده", "Bought", "Gekauft", "Satın aldı"]],
];
/** In sending order; as a plain object the number-like keys would come before "2a". */
const ORDER = ["1", "2a", "2b", "3", "4"];
const STEPS: Record<string, Tx> = {
  "1": ["۱۰ دقیقه بعد از ثبت‌نام", "10 minutes after sign-up", "10 Minuten nach der Registrierung", "Kayıttan 10 dakika sonra"],
  "2a": ["۲۴ ساعت بعد، هنوز مشتری ندارد", "After 24 hours, no customers yet", "Nach 24 Stunden, noch keine Kunden", "24 saat sonra, henüz müşteri yok"],
  "2b": ["۲۴ ساعت بعد، مشتری دارد", "After 24 hours, has customers", "Nach 24 Stunden, hat Kunden", "24 saat sonra, müşterisi var"],
  "3": ["۲۴ ساعت مانده به پایان، نخریده", "24 hours before the end, not bought", "24 Stunden vor Ablauf, nicht gekauft", "Bitişe 24 saat kala, satın almadı"],
  "4": ["۲۴ ساعت بعد از پایان، نخریده", "24 hours after the end, not bought", "24 Stunden nach Ablauf, nicht gekauft", "Bitişten 24 saat sonra, satın almadı"],
};
type Settings = Record<string, { enabled: boolean; text: string }>;
type Person = { id: string; name: string | null; mobile: string | null; startedAt: string; expiresAt: string; state: CrmState; contacts: number; lastLoginAt: string | null; smsConsent: boolean; smsStopped: boolean; test: boolean; sms: { step: string; at: string; accepted: boolean | null }[] };
type Data = { rows: Person[]; stats: { id: string; sent: number; visited: number; bought: number }[]; settings: Settings; defaults: Record<string, string>; welcomeOn: boolean };
const URL = "/api/admin/sms/crm";

export function CrmTrialSms() {
  const { locale } = useApp();
  const i = { fa: 0, en: 1, de: 2, tr: 3 }[locale] ?? 1, tag = ["fa-IR", "en-GB", "de-DE", "tr-TR"][i];
  const tx = (c: Tx) => c[i], num = (v: number) => v.toLocaleString(tag);
  const when = (v: string | null) => (v ? new Date(v).toLocaleString(tag, { dateStyle: "short", timeStyle: "short" }) : "—");
  const [data, setData] = useState<Data | null>(null), [draft, setDraft] = useState<Settings>({}), [failed, setFailed] = useState(false), [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    fetch(URL, { credentials: "include", cache: "no-store" }).then((r) => { if (!r.ok) throw new Error(); return r.json(); }).then((d: Data) => { setData(d); setDraft(d.settings); }).catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);
  const title = <h2>{tx(["پیامک خودکار دورهٔ رایگان CRM", "Automatic SMS for the free CRM trial", "Automatische SMS zur CRM-Testphase", "Ücretsiz CRM denemesi için otomatik SMS"])}</h2>;
  if (failed) return <section className="panel">{title}<p role="alert">{tx(["بارگذاری نشد.", "Could not load.", "Laden fehlgeschlagen.", "Yüklenemedi."])}</p><Button onClick={load}>{tx(["دوباره", "Try again", "Erneut", "Tekrar"])}</Button></section>;
  if (!data) return <section className="panel" aria-busy="true">{title}</section>;

  // A switch saves only itself; a text being edited is saved by its own button.
  async function save(id: string, change: Partial<Settings[string]>) {
    setBusy(true);
    try {
      const res = await fetch(URL, { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...data!.settings, [id]: { ...data!.settings[id], ...change } }) });
      const d = (await res.json().catch(() => ({}))) as { settings?: Settings };
      if (!res.ok || !d.settings) throw new Error();
      setData({ ...data!, settings: d.settings });
      setDraft((x) => ({ ...x, [id]: change.text !== undefined ? d.settings![id] : { ...x[id], enabled: d.settings![id].enabled } }));
      toast.success(tx(["ذخیره شد", "Saved", "Gespeichert", "Kaydedildi"]));
    } catch { toast.error(tx(["ذخیره نشد", "Not saved", "Nicht gespeichert", "Kaydedilmedi"])); } finally { setBusy(false); }
  }
  const left = (p: Person) => {
    const h = Math.floor((new Date(p.expiresAt).getTime() - Date.now()) / 3_600_000);
    return p.state === "bought" || h < 0 ? "—" : tx([`${num(h)} ساعت`, `${num(h)} h`, `${num(h)} Std.`, `${num(h)} sa`]);
  };
  return (
    <section className="panel">
      {title}
      <p className="muted">{tx([
        "هر پیامک برای هر نفر یک بار، فقط ساعت ۹ تا ۲۱ تهران. بعد از خرید چیزی نمی‌رود. پیامک‌های ۲ تا ۴ فقط برای کسی که تیک پیامک را زده. لینک لغو کوتاه خودکار به آخر هر متن اضافه می‌شود.",
        "Each SMS once per person, only 9:00–21:00 Tehran time, nothing after a purchase. SMS 2 to 4 go only to people who ticked the SMS box. A short stop link is added to every text.",
        "Jede SMS einmal pro Person, nur 9–21 Uhr Teheraner Zeit, nichts nach einem Kauf. SMS 2 bis 4 nur mit SMS-Einwilligung. Ein kurzer Abmeldelink wird angehängt.",
        "Her SMS kişi başına bir kez, yalnızca Tahran saatiyle 9–21, satın almadan sonra gönderilmez. 2–4 yalnızca SMS izni verenlere. Her metne kısa iptal bağlantısı eklenir."])}</p>
      <div className="sms-steps">
        {ORDER.map((id) => {
          const s = data.stats.find((x) => x.id === id), d = draft[id];
          if (!d) return null;
          return (
            <div key={id}>
              <label className="toggle-row"><span><b>{num(Number(id[0]))}{id === "2a" ? tx([" الف", "a", "a", "a"]) : id === "2b" ? tx([" ب", "b", "b", "b"]) : ""}.</b> {tx(STEPS[id])}</span><input type="checkbox" disabled={busy} checked={d.enabled} onChange={(e) => void save(id, { enabled: e.target.checked })} /></label>
              <textarea rows={3} maxLength={400} dir={/[\u0600-\u06FF]/.test(d.text) ? "rtl" : "ltr"} aria-label={tx(STEPS[id])} value={d.text} onChange={(e) => setDraft({ ...draft, [id]: { ...d, text: e.target.value } })} />
              <div className="domain-actions">
                <Button disabled={busy || d.text.trim().length < 10 || d.text === data.settings[id].text} onClick={() => void save(id, { text: d.text })}>{tx(["ذخیرهٔ متن", "Save text", "Text speichern", "Metni kaydet"])}</Button>
                {d.text !== data.defaults[id] && <button type="button" className="link" onClick={() => setDraft({ ...draft, [id]: { ...d, text: data.defaults[id] } })}>{tx(["متن پیش‌فرض", "Default text", "Standardtext", "Varsayılan metin"])}</button>}
                <small className="muted">{tx(["ارسال", "Sent", "Gesendet", "Gönderilen"])}: {num(s?.sent ?? 0)} · {tx(["ورود به CRM تا ۲۴ ساعت", "Opened CRM within 24 h", "CRM in 24 Std. geöffnet", "24 saatte CRM'i açan"])}: {num(s?.visited ?? 0)} · {tx(["خرید", "Bought", "Gekauft", "Satın alan"])}: {num(s?.bought ?? 0)}</small>
              </div>
            </div>
          );
        })}
      </div>
      <h3>{tx(["کاربران دورهٔ رایگان CRM", "Free CRM trial users", "Nutzer der CRM-Testphase", "Ücretsiz CRM kullanıcıları"])}</h3>
      {data.rows.length === 0 ? <p className="muted">{tx(["هنوز کسی نیست.", "Nobody yet.", "Noch niemand.", "Henüz kimse yok."])}</p> : (
        <div className="sms-table" tabIndex={0} role="region" aria-label={tx(["کاربران دورهٔ رایگان CRM", "Free CRM trial users", "Nutzer der CRM-Testphase", "Ücretsiz CRM kullanıcıları"])}><table>
          <thead><tr>{([["نام", "Name", "Name", "Ad"], ["موبایل", "Mobile", "Handy", "Cep"], ["وضعیت", "Status", "Status", "Durum"], ["ثبت‌نام", "Signed up", "Registriert", "Kayıt"], ["زمان مانده", "Time left", "Restzeit", "Kalan süre"], ["مشتری واردشده", "Customers added", "Kunden erfasst", "Eklenen müşteri"], ["آخرین ورود", "Last login", "Letzter Login", "Son giriş"], ["پیامک‌ها", "SMS", "SMS", "SMS"]] as Tx[]).map((h) => <th key={h[1]} scope="col">{tx(h)}</th>)}</tr></thead>
          <tbody>{data.rows.map((p) => (
            <tr key={p.id}>
              <td>{p.name || "—"}{p.test && <small className="muted"> ({tx(["آزمایشی، در آمار نیست", "test, not counted", "Test, nicht gezählt", "test, sayılmaz"])})</small>}</td>
              <td><bdi dir="ltr">{p.mobile ?? "—"}</bdi></td>
              <td>{tx(CRM_STATES.find(([id]) => id === p.state)![1])}</td>
              <td>{when(p.startedAt)}</td><td>{left(p)}</td><td>{num(p.contacts)}</td><td>{when(p.lastLoginAt)}</td>
              <td>{p.sms.length ? p.sms.map((s) => `${s.step}${s.accepted === false ? " ✕" : ""}`).join("، ") : "—"} <small className="muted">{p.smsStopped ? tx(["لغو کرده", "stopped", "abgemeldet", "iptal etti"]) : p.smsConsent ? "" : tx(["بدون تیک پیامک", "no SMS consent", "keine SMS-Einwilligung", "SMS izni yok"])}</small></td>
            </tr>))}</tbody>
        </table></div>
      )}
    </section>
  );
}
