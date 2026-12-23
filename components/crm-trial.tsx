"use client";
// The free CRM trial of /lp/crm inside the CRM: the time left, the end, and the
// first steps of an empty CRM. The state comes from the main site
// (/api/app/shell → crmTrial, lib/crm/trial.ts); nothing here grants access.
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useApp } from "./providers";
import { useShell } from "./live-shell-context";
import { useCrm } from "./live-crm-context";
import { Button, Icon, Modal } from "./ui";
import { trialTimeLeft } from "@/lib/crm-trial";

type Tx = [string, string, string, string];
const PLANS = "/plans?category=BUSINESS&plan=CRM_SOLO";

function useTx() {
  const { locale } = useApp();
  const i = { fa: 0, en: 1, de: 2, tr: 3 }[locale] ?? 1;
  return { tx: (c: Tx) => c[i], locale };
}

/** On top of every CRM tab: running, over, or not available for this account. */
export function CrmTrialBar() {
  const trial = useShell()?.crmTrial ?? null;
  const { tx, locale } = useTx();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  if (!trial) return null;
  const left = trial.expiresAt ? Date.parse(trial.expiresAt) - now : 0;
  if (trial.state === "active" && left > 0)
    return (
      <div className="crm-trial-bar" role="status">
        <span><Icon name="Clock" size={16} />{tx(["۳ روز رایگانت فعاله", "Your 3 free days are running", "Deine 3 Gratistage laufen", "3 ücretsiz günün başladı"])}</span>
        <b>{tx(["{t} مونده", "{t} left", "noch {t}", "{t} kaldı"]).replace("{t}", trialTimeLeft(left, locale))}</b>
        <a href={PLANS}>{tx(["دیدن پلن‌ها", "See plans", "Tarife ansehen", "Planları gör"])}</a>
      </div>
    );
  const denied = trial.state === "denied";
  return (
    <div className="crm-trial-bar ended" role="status">
      <span>{denied
        ? tx(["۳ روز رایگان CRM برای هر نفر یک بار است و قبلاً با این ایمیل یا موبایل استفاده شده. برای همهٔ امکانات یه پلن انتخاب کن.", "The 3 free CRM days are once per person and this email or mobile already used them. Pick a plan to open everything.", "Die 3 Gratistage gibt es einmal pro Person und wurden mit dieser E-Mail oder Nummer schon genutzt. Wähle einen Tarif.", "3 ücretsiz CRM günü kişi başına bir kezdir ve bu e-posta ya da numarayla kullanılmış. Bir plan seç."])
        : tx(["۳ روز رایگانت تموم شد. همهٔ اطلاعاتت سر جاشه؛ برای ادامه یه پلن انتخاب کن.", "Your 3 free days are over. All your data is still here; pick a plan to continue.", "Deine 3 Gratistage sind vorbei. Alle Daten sind noch da; wähle einen Tarif, um weiterzumachen.", "3 ücretsiz günün bitti. Tüm verilerin yerinde; devam etmek için bir plan seç."])}</span>
      <a className="btn primary" href={PLANS}>{tx(["دیدن پلن‌ها", "See plans", "Tarife ansehen", "Planları gör"])}</a>
      {!denied && <a className="btn" href="/api/crm/export?type=contacts" download>{tx(["خروجی مشتری‌ها", "Export customers", "Kunden exportieren", "Müşterileri dışa aktar"])}</a>}
    </div>
  );
}

const SEEN = "afk:crm-welcome-done", TODAY = "afk:crm-welcome-today";
const read = (key: string) => { try { return localStorage.getItem(key) === "1"; } catch { return false; } };
const save = (key: string) => { try { localStorage.setItem(key, "1"); } catch { /* private mode: only the hint comes back */ } };

/** First visit during the trial: three short steps, each checked off by the account's own records. */
export function CrmWelcome({ onNewContact }: { onNewContact: () => void }) {
  const x = useCrm();
  const trial = useShell()?.crmTrial ?? null;
  const { tx } = useTx();
  const [closed, setClosed] = useState(true);
  const [seenToday, setSeenToday] = useState(false);
  const [tasks, setTasks] = useState<{ contact?: { id: string } | null; contactId?: string | null }[]>([]);
  const [followup, setFollowup] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setClosed(read(SEEN)); setSeenToday(read(TODAY)); }, []);
  const { get } = x;
  const loadTasks = useCallback(() => get<{ tasks: typeof tasks }>("/api/crm/tasks").then((d) => setTasks(d.tasks || [])).catch(() => {}), [get]);
  useEffect(() => { void loadTasks(); }, [loadTasks, x.contacts.length]);

  const samples = x.contacts.filter((c) => c.isTest && c.source === "sample");
  async function sample(method: "POST" | "DELETE") {
    setBusy(true);
    try {
      await x.api("/api/crm/sample", undefined, method);
      await Promise.all([x.loadContacts(), x.loadPipelines(), loadTasks()]);
      toast.success(method === "POST" ? tx(["دادهٔ نمونه اضافه شد", "Sample data added", "Beispieldaten hinzugefügt", "Örnek veri eklendi"]) : tx(["دادهٔ نمونه پاک شد", "Sample data cleared", "Beispieldaten gelöscht", "Örnek veri silindi"]));
    } catch (e) { if ((e as Error).message) toast.error((e as Error).message); } finally { setBusy(false); }
  }
  const clear = samples.length > 0 && (
    <Button disabled={busy} onClick={() => void sample("DELETE")}><Icon name="Trash2" size={15} />{tx(["پاک کردن دادهٔ نمونه", "Clear sample data", "Beispieldaten löschen", "Örnek veriyi sil"])}</Button>
  );
  const active = trial?.state === "active";
  if (!active || closed) return clear ? <div className="crm-sample-clear">{clear}</div> : null;

  const own = x.contacts.filter((c) => !c.isTest);
  const ids = new Set(own.map((c) => c.id));
  const steps: { done: boolean; title: Tx; act: () => void }[] = [
    { done: own.length > 0, title: ["اولین مشتریت رو اضافه کن", "Add your first customer", "Füge deinen ersten Kunden hinzu", "İlk müşterini ekle"], act: onNewContact },
    { done: tasks.some((t) => ids.has(t.contact?.id ?? t.contactId ?? "")), title: ["یه پیگیری براش بذار", "Set a follow-up for them", "Lege ein Follow-up an", "Onun için bir takip ekle"], act: () => (own.length ? setFollowup(true) : onNewContact()) },
    { done: seenToday, title: ["کارهای امروزت رو ببین", "See today's work", "Sieh deine Aufgaben für heute", "Bugünün işlerini gör"], act: () => { save(TODAY); window.location.href = "/crm?tab=calendar"; } },
  ];
  const next = steps.findIndex((s) => !s.done);
  return (
    <section className="panel crm-welcome">
      <div className="crm-welcome-head">
        <h2>{next < 0 ? tx(["آفرین! CRM تو آماده‌ست.", "Well done! Your CRM is ready.", "Super! Dein CRM ist bereit.", "Harika! CRM'in hazır."]) : tx(["خوش اومدی! ۳ روز CRM رایگان داری", "Welcome! You have 3 free CRM days", "Willkommen! Du hast 3 Gratistage CRM", "Hoş geldin! 3 gün ücretsiz CRM'in var"])}</h2>
        <button type="button" className="icon-btn" aria-label={tx(["بستن", "Close", "Schließen", "Kapat"])} onClick={() => { save(SEEN); setClosed(true); }}><Icon name="X" size={18} /></button>
      </div>
      <ol>
        {steps.map((s, i) => (
          <li key={s.title[1]}>
            <button type="button" className={s.done ? "done" : i === next ? "next" : ""} onClick={s.act}>
              <i aria-hidden="true">{s.done ? <Icon name="Check" size={16} /> : (i + 1).toLocaleString(x.lang === "fa" ? "fa-IR" : "en-US")}</i>
              {tx(s.title)}
              {s.done && <span className="sr-only">{tx(["انجام شد", "done", "erledigt", "tamam"])}</span>}
            </button>
          </li>
        ))}
      </ol>
      {clear || (own.length === 0 && <Button disabled={busy} onClick={() => void sample("POST")}><Icon name="Sparkles" size={15} />{tx(["با دادهٔ نمونه امتحان کن", "Try with sample data", "Mit Beispieldaten testen", "Örnek veriyle dene"])}</Button>)}
      {followup && <FollowupModal onClose={() => setFollowup(false)} onSaved={() => { setFollowup(false); void loadTasks(); }} />}
    </section>
  );
}

/** Today by default, so the follow-up is there in step three. */
function FollowupModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { api, contacts } = useCrm();
  const { tx } = useTx();
  const own = contacts.filter((c) => !c.isTest);
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  const [form, setForm] = useState({ contactId: own[0]?.id ?? "", title: tx(["زنگ بزن و نتیجه رو بپرس", "Call and ask how it went", "Anrufen und nachfragen", "Ara ve sonucu sor"]), date: today });
  const [saving, setSaving] = useState(false);
  async function submit() {
    setSaving(true);
    try {
      await api("/api/crm/tasks", { contactId: form.contactId, title: form.title.trim(), dueDate: new Date(`${form.date}T12:00:00`).toISOString() });
      toast.success(tx(["پیگیری ثبت شد", "Follow-up saved", "Follow-up gespeichert", "Takip kaydedildi"]));
      onSaved();
    } catch (e) { toast.error((e as Error).message); setSaving(false); }
  }
  return (
    <Modal title={tx(["پیگیری جدید", "New follow-up", "Neues Follow-up", "Yeni takip"])} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div className="domain-fields">
          <label>{tx(["مشتری", "Customer", "Kunde", "Müşteri"])}<select required value={form.contactId} onChange={(e) => setForm({ ...form, contactId: e.target.value })}>{own.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>{tx(["چه کاری؟", "What to do?", "Was ist zu tun?", "Ne yapılacak?"])}<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <label>{tx(["چه روزی؟", "Which day?", "Welcher Tag?", "Hangi gün?"])}<input required type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
        </div>
        <Button type="submit" variant="primary" disabled={saving}>{tx(["ثبت پیگیری", "Save follow-up", "Speichern", "Kaydet"])}</Button>
      </form>
    </Modal>
  );
}
