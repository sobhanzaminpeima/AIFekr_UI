"use client";
// CRM tabs "re-automation" and "commission" (Real Estate OS P3).
// Automations only create internal tasks; nothing is sent. Commission milestones record what the business says it received.
import { useCallback, useEffect, useState } from "react";
import { Button } from "./ui";
import { EmptyText, FormError, Loading, useCrm } from "./live-crm-context";

type Tpl = { key: string; unit: "hours" | "days"; def: number; min: number; max: number };
type Rule = { id: string; name: string; template: string; delay: number | null; isActive: boolean; tasksLast30d: number };
const TPL: Record<string, [string, string, string, string]> = {
  "re.viewing_followup": ["پیگیری بعد از بازدید", "Follow up after a viewing", "بعد از بازدید، یک کار پیگیری با متن پیشنهادی برای مشاور می‌سازد.", "After a viewing, creates a follow-up task with a suggested message for the agent."],
  "re.lead_first_contact": ["اولین تماس با لید", "First contact with a new lead", "اگر لید تازه هیچ فعالیتی نداشت، کار تماس می‌سازد.", "If a new lead has no activity yet, creates a call task."],
  "re.stale_listing": ["آگهی قدیمی", "Stale listing", "برای ملک منتشرشده‌ای که مدتی به‌روز نشده، کار به‌روزرسانی می‌سازد.", "Creates a refresh task for a published listing that hasn't been updated."],
  "re.deal_no_activity": ["معاملهٔ بی‌حرکت", "Deal with no activity", "برای معاملهٔ باز بدون تغییر، کار پیگیری می‌سازد.", "Creates a follow-up task for an open deal that hasn't moved."],
  "re.price_changed": ["تغییر قیمت ملک", "Listing price changed", "وقتی قیمت ملک منتشرشده تغییر کند (بعد از چند ساعت تأخیر برای اصلاح اشتباه)، کار «خبر دادن به لیدهای علاقه‌مند» با متن پیشنهادی می‌سازد. چیزی ارسال نمی‌شود.", "When a published listing's price changes (after a short delay for corrections), creates a task to tell interested leads, with a suggested message. Nothing is sent."],
};

async function send(url: string, method: string, body?: unknown) {
  const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { ok: r.ok, status: r.status, json: await r.json().catch(() => ({})) };
}

export function ReAutomationView() {
  const { lang } = useCrm();
  const fa = lang === "fa";
  const t = (a: string, b: string) => (fa ? a : b);
  const [d, setD] = useState<{ templates?: Tpl[]; rules?: Rule[]; canEdit?: boolean; off?: boolean; error?: string }>({});
  const [draft, setDraft] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => {
    fetch("/api/real-estate/automations", { cache: "no-store" }).then(async (r) => {
      if (r.status === 404) return setD({ off: true });
      if (!r.ok) return setD({ error: String(r.status) });
      setD(await r.json());
    }).catch((e: Error) => setD({ error: e.message }));
  }, []);
  useEffect(load, [load]);
  if (d.off) return <section className="panel re-off"><strong>{t("این بخش برای این کسب‌وکار فعال نیست.", "This is not enabled for this business.")}</strong></section>;
  if (d.error) return <FormError text={d.error} />;
  if (!d.templates) return <Loading />;

  async function run(key: string, fn: () => Promise<unknown>) { setBusy(key); try { await fn(); load(); } finally { setBusy(null); } }
  return (
    <section className="panel">
      <p className="muted">{t("این قالب‌ها فقط «کار» داخلی می‌سازند؛ هیچ پیامی خودکار فرستاده نمی‌شود و هزینه‌ای ندارند.", "These templates only create internal tasks. No message is ever sent automatically and they cost nothing.")}</p>
      <div className="re-ops-grid">
        {d.templates.map((tp) => {
          const rule = d.rules?.find((r) => r.template === tp.key);
          const [nf, ne, df, de] = TPL[tp.key] ?? [tp.key, tp.key, "", ""];
          const val = draft[tp.key] ?? rule?.delay ?? tp.def;
          const unit = tp.unit === "hours" ? t("ساعت", "hours") : t("روز", "days");
          return (
            <article key={tp.key} className="re-ops-card">
              <strong>{fa ? nf : ne}</strong>
              <p className="muted">{fa ? df : de}</p>
              <label className="re-ops-delay">{t("بعد از", "After")}
                <input type="number" min={tp.min} max={tp.max} value={val} disabled={!d.canEdit} onChange={(e) => setDraft({ ...draft, [tp.key]: Number(e.target.value) })} /> {unit}
              </label>
              {rule && <small className="muted">{rule.isActive ? t("فعال", "On") : t("خاموش", "Off")} · {t(`${rule.tasksLast30d} کار در ۳۰ روز گذشته`, `${rule.tasksLast30d} tasks in the last 30 days`)}</small>}
              {d.canEdit && (
                <div className="re-ops-actions">
                  {(!rule || !rule.isActive || draft[tp.key] !== undefined) && (
                    <Button variant="primary" disabled={busy === tp.key} onClick={() => run(tp.key, () => send("/api/real-estate/automations", "POST", { template: tp.key, delay: val, name: fa ? nf : ne }).then(() => setDraft(({ [tp.key]: _, ...rest }) => rest)))}>
                      {rule?.isActive ? t("ذخیره", "Save") : t("روشن کن", "Turn on")}
                    </Button>
                  )}
                  {rule?.isActive && <Button variant="ghost" disabled={busy === tp.key} onClick={() => run(tp.key, () => send(`/api/real-estate/automations/${rule.id}`, "PATCH", { isActive: false }))}>{t("خاموش کن", "Turn off")}</Button>}
                </div>
              )}
            </article>
          );
        })}
      </div>
      {!d.canEdit && <p className="muted">{t("فقط مدیر یا مالک می‌تواند این‌ها را تغییر دهد.", "Only a manager or owner can change these.")}</p>}
    </section>
  );
}

type Ms = { id: string; label: string; amount: number; currency: string; dueDate: string | null; status: "expected" | "invoiced" | "received" | "cancelled"; receivedAt: string | null };
type Row = { deal: { id: string; title: string; value: number; status: string; contact: string | null }; milestones: Ms[];
  summary: { agreed: number | null; scheduled: number; received: number; outstanding: number; unscheduled: number | null; overScheduled: boolean; paymentStatus: string } };

export function CommissionView() {
  const { lang } = useCrm();
  const fa = lang === "fa";
  const t = (a: string, b: string) => (fa ? a : b);
  const [d, setD] = useState<{ deals?: Row[]; totals?: { agreed: number; received: number; outstanding: number }; canEdit?: boolean; off?: boolean; error?: string }>({});
  const [form, setForm] = useState<{ dealId: string; label: string; amount: string; dueDate: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const num = (n: number) => new Intl.NumberFormat(fa ? "fa-IR" : "en", { maximumFractionDigits: 2 }).format(n);
  const load = useCallback(() => {
    fetch("/api/real-estate/commission", { cache: "no-store" }).then(async (r) => {
      if (r.status === 404) return setD({ off: true });
      if (!r.ok) return setD({ error: String(r.status) });
      setD(await r.json());
    }).catch((e: Error) => setD({ error: e.message }));
  }, []);
  useEffect(load, [load]);
  if (d.off) return <section className="panel re-off"><strong>{t("این بخش برای این کسب‌وکار فعال نیست.", "This is not enabled for this business.")}</strong></section>;
  if (d.error) return <FormError text={d.error} />;
  if (!d.deals) return <Loading />;

  const ST: Record<Ms["status"], string> = { expected: t("انتظار", "Expected"), invoiced: t("فاکتور شده", "Invoiced"), received: t("دریافت شد", "Received"), cancelled: t("لغو", "Cancelled") };
  const PAY: Record<string, string> = { unpaid: t("دریافت‌نشده", "Unpaid"), partial: t("بخشی دریافت شده", "Partly received"), paid: t("کامل دریافت شده", "Fully received") };
  const NEXT: Record<Ms["status"], Ms["status"][]> = { expected: ["invoiced", "received", "cancelled"], invoiced: ["received", "cancelled"], received: [], cancelled: [] };
  async function move(id: string, status: string) {
    setNote(null);
    const r = await send(`/api/real-estate/commission/${id}`, "PATCH", { status });
    if (!r.ok) setNote(r.status === 409 ? t("وضعیت عوض شده؛ دوباره بارگذاری شد.", "It changed meanwhile; reloaded.") : t("انجام نشد.", "Could not complete."));
    load();
  }
  async function add() {
    if (!form) return;
    setNote(null);
    const r = await send("/api/real-estate/commission", "POST", { dealId: form.dealId, label: form.label, amount: Number(form.amount), dueDate: form.dueDate || null });
    if (!r.ok) { setNote(t("عنوان و مبلغ مثبت لازم است.", "A label and a positive amount are required.")); return; }
    setForm(null); load();
  }

  return (
    <section className="panel">
      {d.totals && (
        <div className="re-ops-totals">
          <div><small className="muted">{t("کمیسیون توافق‌شده", "Agreed commission")}</small><strong>{num(d.totals.agreed)}</strong></div>
          <div><small className="muted">{t("دریافت‌شده", "Received")}</small><strong>{num(d.totals.received)}</strong></div>
          <div><small className="muted">{t("مانده", "Outstanding")}</small><strong>{num(d.totals.outstanding)}</strong></div>
        </div>
      )}
      <p className="muted">{t("این دفتر فقط ثبت می‌کند؛ پولی جابه‌جا نمی‌شود. سهم مشاورها در بخش حسابداری می‌ماند.", "This ledger only records; no money moves. Agent splits stay in Accounting.")}</p>
      {note && <FormError text={note} />}
      {d.deals.length === 0 && <EmptyText text={t("هنوز معامله‌ای با کمیسیون نیست. نرخ یا مبلغ کمیسیون را روی معامله وارد کنید.", "No deals with commission yet. Set a commission rate or amount on a deal.")} />}
      {d.deals.map((row) => (
        <article key={row.deal.id} className="re-ops-deal">
          <header>
            <strong>{row.deal.title}</strong>{row.deal.contact && <span className="muted"> · {row.deal.contact}</span>}
            <span className="re-ops-pill">{PAY[row.summary.paymentStatus] ?? row.summary.paymentStatus}</span>
          </header>
          <small className="muted">
            {row.summary.agreed == null ? t("کمیسیون توافق‌شده ثبت نشده", "No agreed commission set") : `${t("توافق", "Agreed")} ${num(row.summary.agreed)}`}
            {" · "}{t("دریافت", "Received")} {num(row.summary.received)} · {t("مانده", "Outstanding")} {num(row.summary.outstanding)}
            {row.summary.overScheduled && <> · <b>{t("جمع مراحل از توافق بیشتر است", "Milestones exceed the agreed amount")}</b></>}
          </small>
          <ul className="re-ops-ms">
            {row.milestones.map((m) => (
              <li key={m.id} className={m.status === "cancelled" ? "muted" : ""}>
                <span>{m.label}</span><span>{num(m.amount)} {m.currency}</span>
                <span>{m.dueDate ? new Intl.DateTimeFormat(fa ? "fa-IR" : "en", { dateStyle: "medium" }).format(new Date(m.dueDate)) : "—"}</span>
                <span className="re-ops-pill">{ST[m.status]}</span>
                {d.canEdit && NEXT[m.status].map((s) => <Button key={s} variant="ghost" onClick={() => move(m.id, s)}>{ST[s]}</Button>)}
              </li>
            ))}
          </ul>
          {d.canEdit && (form?.dealId === row.deal.id ? (
            <div className="re-ops-form">
              <input placeholder={t("عنوان (مثلاً پیش‌پرداخت)", "Label (e.g. deposit)")} value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
              <input type="number" min="0" placeholder={t("مبلغ", "Amount")} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              <input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
              <Button variant="primary" onClick={add}>{t("افزودن", "Add")}</Button>
              <Button variant="ghost" onClick={() => setForm(null)}>{t("انصراف", "Cancel")}</Button>
            </div>
          ) : <Button variant="ghost" onClick={() => setForm({ dealId: row.deal.id, label: "", amount: "", dueDate: "" })}>{t("+ مرحلهٔ دریافت", "+ Milestone")}</Button>)}
        </article>
      ))}
    </section>
  );
}
