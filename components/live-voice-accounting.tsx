"use client";
// Voice / text accounting: one sentence becomes a draft the user reviews, edits and confirms.
// Nothing reaches the books until "Confirm and post" — the AI only proposes.
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAcc } from "./live-accounting-context";
import { Button, Icon } from "./ui";
import { useTinyMic } from "./tinyasr-studio";

type Fields = Record<string, string | number | null>;
type Draft = {
  intent: string;
  transcript: string;
  fields: Fields;
  missing: string[];
  ambiguities: { field: string; options: number[]; note: string }[];
  assumptions: string[];
  candidates: {
    vendors: { id: string; name: string }[];
    contacts: { id: string; name: string }[];
    invoices: { id: string; number: string; left: number; currency: string }[];
    accounts: { code: string; name: string }[];
    properties?: { id: string; title: string }[];
  };
  answer?: string | null;
};

const INTENTS: Record<string, [string, string]> = {
  expense: ["هزینه", "Expense"],
  supplier_payment: ["پرداخت به تأمین‌کننده", "Supplier payment"],
  customer_payment: ["دریافت از مشتری", "Customer payment"],
  cheque_received: ["چک دریافتی", "Cheque received"],
  cheque_issued: ["چک پرداختی", "Cheque issued"],
  stock_inquiry: ["استعلام موجودی", "Stock inquiry"],
  question: ["پرسش", "Question"],
  unknown: ["نامشخص", "Not understood"],
};
const LABELS: Record<string, [string, string]> = {
  amount: ["مبلغ", "Amount"], currency: ["ارز", "Currency"], date: ["تاریخ", "Date"],
  accountCode: ["حساب", "Account"], vendorId: ["تأمین‌کننده", "Vendor"], invoiceId: ["فاکتور", "Invoice"],
  partyName: ["طرف حساب", "Party"], chequeNumber: ["شماره چک", "Cheque no."], dueDate: ["سررسید", "Due date"],
  bankName: ["بانک", "Bank"], propertyId: ["ملک / واحد", "Property / unit"], description: ["شرح", "Description"],
};
const FIELDS_BY_INTENT: Record<string, string[]> = {
  expense: ["amount", "currency", "date", "accountCode", "propertyId", "vendorId", "description"],
  supplier_payment: ["amount", "currency", "date", "accountCode", "propertyId", "vendorId", "description"],
  customer_payment: ["amount", "currency", "date", "invoiceId", "description"],
  cheque_received: ["amount", "currency", "date", "partyName", "chequeNumber", "dueDate", "bankName", "description"],
  cheque_issued: ["amount", "currency", "date", "partyName", "chequeNumber", "dueDate", "bankName", "description"],
};
const CURRENCIES = ["IRT", "IRR", "USD", "EUR", "GBP", "TRY"];
const key = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

export function VoiceAccounting() {
  const { lang } = useAcc();
  const fa = lang === "fa";
  const t = (p: [string, string]) => (fa ? p[0] : p[1]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"" | "rec" | "stt" | "parse" | "post">("");
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [proposalId, setProposalId] = useState<string | null>(null);
  const [fields, setFields] = useState<Fields>({});
  const [missing, setMissing] = useState<string[]>([]);
  const [costs, setCosts] = useState<{ parse?: number; stt?: number; sttOk?: boolean }>({});
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const lock = useRef(false);
  const tinyMic = useTinyMic(lang);

  useEffect(() => {
    fetch("/api/credits/costs", { credentials: "include" }).then((r) => r.json()).then((d) => setCosts((c) => ({ ...c, parse: d.costs?.tool_accounting_voice ?? d.costs?.tool }))).catch(() => {});
    fetch("/api/accounting/voice/transcribe", { credentials: "include" }).then((r) => r.json()).then((d) => setCosts((c) => ({ ...c, stt: d.credits, sttOk: !!d.available }))).catch(() => {});
  }, []);

  async function startRec() {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      chunks.current = [];
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((x) => x.stop());
        const blob = new Blob(chunks.current, { type: r.mimeType || "audio/webm" });
        setBusy("stt");
        try {
          const form = new FormData();
          form.set("audio", new File([blob], "voice.webm", { type: blob.type }));
          form.set("requestKey", key());
          form.set("acceptedCredits", String(costs.stt ?? 0));
          const res = await fetch("/api/accounting/voice/transcribe", { method: "POST", credentials: "include", body: form });
          const d = await res.json();
          if (!res.ok) throw Error(d.error);
          setText(String(d.text || ""));
        } catch (e) { setError((e as Error).message); } finally { setBusy(""); }
      };
      rec.current = r;
      r.start();
      setBusy("rec");
    } catch { setError(fa ? "دسترسی به میکروفون داده نشد" : "Microphone access was not granted"); }
  }

  async function parse() {
    if (lock.current) return;
    lock.current = true; setBusy("parse"); setError(""); setDraft(null); setProposalId(null);
    try {
      const r = await fetch("/api/accounting/voice", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setDraft(d.draft); setProposalId(d.proposalId ?? null); setFields({ ...d.draft.fields }); setMissing(d.draft.missing || []);
    } catch (e) { setError((e as Error).message); } finally { lock.current = false; setBusy(""); }
  }

  async function act(action: "confirm" | "reject") {
    if (!proposalId || lock.current) return;
    lock.current = true; setBusy("post"); setError("");
    try {
      const r = await fetch(`/api/accounting/voice/${encodeURIComponent(proposalId)}`, { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, fields }) });
      const d = await r.json();
      if (r.status === 422) { setMissing(d.missing || []); throw Error(d.error); }
      if (!r.ok) throw Error(d.error);
      toast.success(action === "confirm" ? (fa ? "ثبت شد" : "Posted") : (fa ? "پیش‌نویس کنار گذاشته شد" : "Draft discarded"));
      setDraft(null); setProposalId(null); setText("");
    } catch (e) { setError((e as Error).message); } finally { lock.current = false; setBusy(""); }
  }

  const set = (k: string, v: string) => setFields((f) => ({ ...f, [k]: k === "amount" ? (v === "" ? null : Number(v)) : v || null }));
  const shown = draft ? FIELDS_BY_INTENT[draft.intent] || [] : [];

  return (
    <section className="panel">
      <h3><Icon name="Mic" size={16} /> {fa ? "حسابداری صوتی" : "Voice accounting"}</h3>
      <p>{fa ? "بگویید یا بنویسید، مثلاً «امروز ۲ میلیون تومن بابت بنزین دادم». پیش‌نویس را می‌بینید و تا تأیید نکنید چیزی ثبت نمی‌شود." : "Say or type it, e.g. “Paid 20 dollars for fuel today”. You see a draft; nothing is posted until you confirm."}</p>
      <label>
        {fa ? "جمله" : "Sentence"}
        <textarea rows={3} value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} />
      </label>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button
          type="button"
          className="btn"
          disabled={!!busy && !tinyMic.listening}
          style={tinyMic.listening ? { background: "#dc2626", borderColor: "#dc2626", color: "#fff" } : undefined}
          onClick={() => void tinyMic.toggle((spoken) => setText(spoken), text, fa ? "en-fa:fa" : "en")}
        >
          <Icon name={tinyMic.listening ? "Square" : "Mic"} size={15} />
          {tinyMic.loadingText
            ? tinyMic.loadingText
            : tinyMic.listening
              ? (fa ? "توقف دیکته رایگان" : "Stop free mic")
              : (fa ? "ضبط رایگان (روی دستگاه · ۰ کردیت)" : "Free on-device mic (0 credits)")}
        </button>
        {costs.sttOk && (busy === "rec"
          ? <Button onClick={() => rec.current?.stop()}>{fa ? "پایان ضبط ابری" : "Stop cloud recording"}</Button>
          : <Button disabled={!!busy || tinyMic.listening} onClick={startRec}>{fa ? "ضبط ابری" : "Cloud record"} · {costs.stt ?? "—"} {fa ? "کردیت" : "credits"}</Button>)}
        <Button variant="primary" disabled={!!busy || tinyMic.listening || text.trim().length < 3 || costs.parse == null} onClick={parse}>
          {busy === "parse" ? (fa ? "در حال تحلیل…" : "Reading…") : busy === "stt" ? (fa ? "تبدیل صدا…" : "Transcribing…") : `${fa ? "ساخت پیش‌نویس" : "Make draft"} · ${costs.parse ?? "—"} ${fa ? "کردیت" : "credits"}`}
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
      {draft && (
        <div className="panel" aria-live="polite">
          <h4>{t(INTENTS[draft.intent] || INTENTS.unknown)}</h4>
          {draft.answer && <p style={{ whiteSpace: "pre-wrap" }}>{draft.answer}</p>}
          {draft.ambiguities.map((a) => (
            <p key={a.field} role="status">
              {fa ? "مبلغ دقیق کدام است؟ " : "Which amount did you mean? "}
              {a.options.map((o) => <Button key={o} variant={fields[a.field] === o ? "primary" : undefined} onClick={() => setFields((f) => ({ ...f, [a.field]: o }))}>{o.toLocaleString(fa ? "fa-IR" : "en-US")}</Button>)}
            </p>
          ))}
          {draft.assumptions.length > 0 && <ul>{draft.assumptions.map((s) => <li key={s}>{s}</li>)}</ul>}
          {shown.map((k) => {
            const miss = missing.includes(k);
            const common = { value: fields[k] == null ? "" : String(fields[k]), "aria-invalid": miss || undefined };
            return (
              <label key={k} style={miss ? { color: "var(--danger, #c0392b)" } : undefined}>
                {t(LABELS[k])}{miss ? (fa ? " (لازم)" : " (required)") : ""}
                {k === "currency" ? <select {...common} onChange={(e) => set(k, e.target.value)}><option value="">—</option>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
                  : k === "accountCode" ? <select {...common} onChange={(e) => set(k, e.target.value)}><option value="">—</option>{draft.candidates.accounts.map((a) => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}</select>
                  : k === "propertyId" ? <select {...common} onChange={(e) => set(k, e.target.value)}><option value="">{fa ? "— بدون ملک (هزینهٔ عمومی)" : "— none (general cost)"}</option>{(draft.candidates.properties || []).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
                  : k === "vendorId" ? <select {...common} onChange={(e) => set(k, e.target.value)}><option value="">—</option>{draft.candidates.vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
                  : k === "invoiceId" ? <select {...common} onChange={(e) => set(k, e.target.value)}><option value="">—</option>{draft.candidates.invoices.map((i) => <option key={i.id} value={i.id}>{i.number} · {i.left} {i.currency}</option>)}</select>
                  : <input {...common} type={k === "amount" ? "number" : ["date", "dueDate"].includes(k) ? "date" : "text"} onChange={(e) => set(k, e.target.value)} />}
              </label>
            );
          })}
          {proposalId && (
            <div style={{ display: "flex", gap: 8 }}>
              <Button variant="primary" disabled={!!busy} onClick={() => act("confirm")}>{busy === "post" ? (fa ? "در حال ثبت…" : "Posting…") : (fa ? "تأیید و ثبت" : "Confirm and post")}</Button>
              <Button disabled={!!busy} onClick={() => act("reject")}>{fa ? "کنار گذاشتن" : "Discard"}</Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
