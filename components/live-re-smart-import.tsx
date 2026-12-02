"use client";
// CRM tab "smart-import" (Real Estate OS P1): paste a price list / chat export → private review batch.
// Each candidate shows the exact text it was read from; the reviewer approves or rejects (reason required),
// then applies approved rows as tenant DRAFT properties. Nothing is published, matched or sent; URLs are never fetched.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "./ui";
import { EmptyText, FormError, Loading, useCrm } from "./live-crm-context";

type Evidence = { line: number; start: number; end: number; snippet: string };
type Field<T> = { value: T; confidence: "high" | "medium"; evidence: Evidence } | null;
type Candidate = {
  block: number; unitKey: Field<string>; category: Field<string>; bedrooms: Field<number>; area: Field<number>;
  price: Field<string>; currency: Field<string>; status: Field<string>; issues: string[];
};
type Row = { rowId: string; rowNumber: number; decision: string; decisionNote: { decidedAt: string; reason: string | null } | null; candidate: Candidate | null };
type Batch = { id: string; status: string; fileName: string | null; createdAt: string; parserVersion: string | null; warnings: string[]; candidates: Row[] };
type BatchSummary = { id: string; status: string; fileName: string | null; candidates: number; createdAt: string; warnings: string[] };
type ApplyResult = { applied: { rowId: string }[]; skipped: { rowId: string; code: string }[]; alreadyApplied: number; pending: number; status: string };

const MAX_CHARS = 50_000;
const WARN: Record<string, [string, string]> = {
  truncated: ["متن طولانی بود و فقط بخش اول خوانده شد.", "The text was long; only the first part was read."],
  instruction_like_text_ignored: ["خطوطی شبیه دستور (مثلاً «همه را فروخته علامت بزن») دیده شد و نادیده گرفته شد.", "Instruction-like lines (e.g. \"mark all as sold\") were found and ignored."],
  embedded_url_not_fetched: ["لینک‌های داخل متن باز نشدند؛ فقط خود متن خوانده شد.", "Links in the text were not opened; only the text itself was read."],
};
const ISSUE: Record<string, [string, string]> = {
  multi_currency: ["چند ارز در یک ردیف — قیمت نامعلوم ماند", "Several currencies in one row — price left unknown"],
  conflicting_status: ["وضعیت‌های متناقض — نامعلوم ماند", "Conflicting status — left unknown"],
  unit_key_missing: ["شمارهٔ واحد پیدا نشد", "Unit number not found"],
  price_unknown: ["قیمت نامعلوم", "Price unknown"],
  status_unknown: ["وضعیت نامعلوم (پیش‌فرض «موجود» گذاشته نمی‌شود)", "Status unknown (never defaulted to available)"],
};
const SKIP: Record<string, [string, string]> = {
  unreadable_candidate: ["ردیف خوانا نیست", "Row is unreadable"],
  unit_key_missing: ["شمارهٔ واحد ندارد", "No unit number"],
  price_unknown: ["قیمت نامعلوم", "Price unknown"],
  currency_unsupported: ["ارز پشتیبانی نمی‌شود (IRT/IRR/USD/GBP/EUR)", "Currency not supported (IRT/IRR/USD/GBP/EUR)"],
  status_unknown: ["وضعیت نامعلوم", "Status unknown"],
  possible_duplicate: ["ملکی با همین عنوان از قبل هست", "A property with the same title already exists"],
};
const DECISION: Record<string, [string, string]> = {
  pending: ["در انتظار بررسی", "Pending review"], approved: ["تأیید شد", "Approved"], rejected: ["رد شد", "Rejected"], applied: ["پیش‌نویس ساخته شد", "Draft created"],
};
const STATUS: Record<string, [string, string]> = { available: ["موجود", "Available"], reserved: ["رزرو", "Reserved"], sold: ["فروخته‌شده", "Sold"], unavailable: ["ناموجود", "Unavailable"] };
const API_ERR: Record<string, [string, string]> = {
  RE_EMPTY: ["متنی وارد نشده است.", "No text entered."],
  RE_TEXT_TOO_LARGE: ["متن بیش از ۵۰٬۰۰۰ نویسه است.", "The text is over 50,000 characters."],
  RE_FORBIDDEN: ["فقط مدیر یا مالک می‌تواند وارد یا بررسی کند.", "Only a manager or owner can import or review."],
  RE_REASON_REQUIRED: ["برای رد کردن، دلیل بنویسید.", "Write a reason to reject."],
  RE_REASON_TOO_LONG: ["دلیل حداکثر ۵۰۰ نویسه.", "Reason is at most 500 characters."],
  RE_ALREADY_DECIDED: ["این ردیف قبلاً بررسی شده است؛ صفحه به‌روز شد.", "This row was already decided; the page was refreshed."],
  RE_BATCH_CLOSED: ["این ورود بسته شده است.", "This import is closed."],
  RE_NOTHING_APPROVED: ["هیچ ردیف تأییدشده‌ای برای ساخت نیست.", "There are no approved rows to apply."],
  RE_UNREADABLE_CANDIDATE: ["این ردیف خوانا نیست و قابل تأیید نیست.", "This row is unreadable and cannot be approved."],
};

async function call(url: string, method = "GET", body?: unknown) {
  const r = await fetch(url, { method, cache: "no-store", headers: body === undefined ? undefined : { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { ok: r.ok, status: r.status, json: await r.json().catch(() => ({})) };
}

/** Persian/Arabic-Indic → ASCII digits, one UTF-16 unit each, so offsets stay valid (mirrors the server parser). */
const asciiDigits = (s: string) => s.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));

/**
 * Splits the original pasted line into [before, match, after] around the evidence, keeping the user's own digits.
 * The server computes offsets on digit-normalized text with any chat-export header ("12/03/2026, 10:15 - Ali: ")
 * removed, so when the offsets don't line up the snippet is searched in the line. null = cannot be located.
 */
export function splitEvidence(line: string | undefined, ev: Evidence): [string, string, string] | null {
  if (line === undefined || !ev.snippet) return null;
  const norm = asciiDigits(line);
  const start = norm.slice(ev.start, ev.end) === ev.snippet ? ev.start : norm.indexOf(ev.snippet);
  if (start < 0) return null;
  const end = start + ev.snippet.length;
  return [line.slice(0, start), line.slice(start, end), line.slice(end)];
}

export function SmartImportView() {
  const { lang } = useCrm();
  const fa = lang === "fa";
  const t = (a: string, b: string) => (fa ? a : b);
  const n = (v: number) => new Intl.NumberFormat(fa ? "fa-IR" : lang).format(v);
  const errText = (j: { code?: string; error?: string }, status: number) => (j.code && API_ERR[j.code] ? API_ERR[j.code][fa ? 0 : 1] : j.error || String(status));

  const [list, setList] = useState<{ batches?: BatchSummary[]; off?: boolean; forbidden?: boolean; error?: string }>({});
  const [text, setText] = useState("");
  const [lines, setLines] = useState<Record<string, string[]>>({}); // batchId → pasted lines (this session only)
  const [batch, setBatch] = useState<Batch | null>(null);
  const [replayed, setReplayed] = useState(false);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<ApplyResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadList = useCallback(() => {
    call("/api/real-estate/imports/smart").then(({ ok, status, json }) => {
      if (status === 404) return setList({ off: true });
      if (status === 403) return setList({ forbidden: true });
      if (!ok) return setList({ error: json.error || String(status) });
      setList({ batches: json.batches });
    }).catch((e: Error) => setList({ error: e.message }));
  }, []);
  useEffect(loadList, [loadList]);

  const open = useCallback(async (id: string) => {
    setError(""); setResult(null); setRejecting(null);
    const { ok, status, json } = await call(`/api/real-estate/imports/smart/${id}`);
    if (!ok) return setError(errText(json, status));
    setBatch(json.batch);
  }, [fa]);

  const submit = async () => {
    setBusy(true); setError(""); setResult(null);
    try {
      const { ok, status, json } = await call("/api/real-estate/imports/smart", "POST", { text });
      if (!ok) throw new Error(errText(json, status));
      setLines((m) => ({ ...m, [json.batchId]: text.split(/\r?\n/) }));
      setReplayed(Boolean(json.replayed));
      setText("");
      await open(json.batchId);
      loadList();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  const decide = async (rowId: string, decision: "approve" | "reject") => {
    if (!batch) return;
    setBusy(true); setError("");
    try {
      const { ok, status, json } = await call(`/api/real-estate/imports/smart/${batch.id}`, "PATCH", { rowId, decision, reason: decision === "reject" ? reason : undefined });
      if (!ok) setError(errText(json, status));
      else { setRejecting(null); setReason(""); }
      await open(batch.id);
    } finally { setBusy(false); }
  };

  const apply = async () => {
    if (!batch) return;
    setBusy(true); setError("");
    try {
      const { ok, status, json } = await call(`/api/real-estate/imports/smart/${batch.id}/apply`, "POST");
      if (!ok) { setError(errText(json, status)); return; }
      await open(batch.id);
      setResult(json);
      loadList();
    } finally { setBusy(false); }
  };

  if (list.off) return <section className="panel re-off"><strong>{t("ورود هوشمند برای این کسب‌وکار فعال نیست.", "Smart Import is not enabled for this business.")}</strong></section>;
  if (list.forbidden) return <section className="panel re-off"><strong>{API_ERR.RE_FORBIDDEN[fa ? 0 : 1]}</strong></section>;
  if (list.error) return <FormError text={list.error} />;
  if (!list.batches) return <Loading />;

  const date = (iso: string) => new Intl.DateTimeFormat(fa ? "fa-IR" : "en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  const src = batch ? lines[batch.id] : undefined;
  const counts = batch ? batch.candidates.reduce<Record<string, number>>((m, r) => ({ ...m, [r.decision]: (m[r.decision] ?? 0) + 1 }), {}) : {};
  const open_ = batch?.status === "review";

  const Ev = ({ f, label, render }: { f: Field<string | number>; label: string; render?: (v: string | number) => string }) => {
    if (!f) return <div className="re-si-field unknown"><small>{label}</small><span>{t("نامعلوم", "Unknown")}</span></div>;
    const parts = splitEvidence(src?.[f.evidence.line - 1], f.evidence);
    return (
      <div className="re-si-field">
        <small>{label}{f.confidence === "medium" ? ` · ${t("اطمینان متوسط", "medium confidence")}` : ""}</small>
        <strong>{render ? render(f.value) : String(f.value)}</strong>
        <q className="re-si-ev" title={t(`خط ${n(f.evidence.line)}`, `Line ${f.evidence.line}`)}>
          {parts ? <>{parts[0]}<mark>{parts[1]}</mark>{parts[2]}</> : <mark>{f.evidence.snippet}</mark>}
        </q>
      </div>
    );
  };

  return (
    <div className="re-import">
      <FormError text={error} />
      <section className="panel re-form">
        <label>{t("متن لیست قیمت یا پیام سازنده را اینجا بچسبانید", "Paste a price list or a developer's message here")}
          <textarea rows={8} value={text} maxLength={MAX_CHARS} onChange={(e) => setText(e.target.value)} dir="auto" />
        </label>
        <p className="muted">
          {t("هر واحد با متنی که از آن خوانده شده نمایش داده می‌شود. لینک‌ها باز نمی‌شوند، دستورهای داخل متن اجرا نمی‌شوند و تا شما تأیید و «ساخت پیش‌نویس» نزنید چیزی ساخته نمی‌شود.", "Each unit is shown with the text it was read from. Links are not opened, instructions inside the text are not followed, and nothing is created until you approve and press \"Create drafts\".")}
          {" "}{n(text.length)} / {n(MAX_CHARS)}
        </p>
        <Button variant="primary" disabled={!text.trim() || busy} onClick={submit}>{busy ? "…" : t("خواندن متن", "Read text")}</Button>
      </section>

      {batch && (
        <section className="panel" aria-label={t("بررسی واحدها", "Review units")}>
          <div className="re-si-head">
            <div>
              <strong>{batch.fileName || t("متن چسبانده‌شده", "Pasted text")}</strong>
              <small className="muted"> · {date(batch.createdAt)} · {batch.status === "review" ? t("در حال بررسی", "In review") : batch.status === "committed" ? t("بسته شد", "Closed") : batch.status}</small>
            </div>
            <Button onClick={() => { setBatch(null); setResult(null); }}>{t("بستن", "Close")}</Button>
          </div>
          {replayed && <p className="muted">{t("این متن قبلاً وارد شده بود؛ همان بررسی قبلی باز شد.", "This text was imported before; the existing review was opened.")}</p>}
          {!src && <p className="muted">{t("متن اصلی فقط در همان جلسهٔ چسباندن نمایش داده می‌شود؛ اینجا فقط بخش خوانده‌شده دیده می‌شود.", "The full source line is shown only in the session it was pasted; here you see the matched part only.")}</p>}
          {batch.warnings.map((w) => <p key={w} className="re-si-warn" role="note">{WARN[w]?.[fa ? 0 : 1] ?? w}</p>)}
          <p className="muted">
            {(["pending", "approved", "rejected", "applied"] as const).map((k) => `${DECISION[k][fa ? 0 : 1]}: ${n(counts[k] ?? 0)}`).join(" · ")}
          </p>
          {!batch.candidates.length && <EmptyText text={t("هیچ واحدی در این متن پیدا نشد.", "No units were found in this text.")} />}
          <div className="re-si-list">
            {batch.candidates.map((r) => {
              const c = r.candidate;
              return (
                <article key={r.rowId} className={`re-si-card ${r.decision}`}>
                  <header>
                    <strong>{t(`ردیف ${n(r.rowNumber)}`, `Row ${r.rowNumber}`)}</strong>
                    <span className="re-ops-pill">{DECISION[r.decision]?.[fa ? 0 : 1] ?? r.decision}</span>
                  </header>
                  {!c ? <p className="muted">{SKIP.unreadable_candidate[fa ? 0 : 1]}</p> : (
                    <div className="re-si-fields">
                      <Ev f={c.unitKey} label={t("واحد", "Unit")} />
                      <Ev f={c.category} label={t("نوع", "Type")} />
                      <Ev f={c.bedrooms} label={t("خواب", "Bedrooms")} render={(v) => n(Number(v))} />
                      <Ev f={c.area} label={t("متراژ", "Area")} render={(v) => `${n(Number(v))} m²`} />
                      <Ev f={c.price} label={t("قیمت", "Price")} render={(v) => `${n(Number(v))} ${c.currency?.value ?? t("(ارز نامعلوم)", "(currency unknown)")}`} />
                      <Ev f={c.status} label={t("وضعیت", "Status")} render={(v) => STATUS[String(v)]?.[fa ? 0 : 1] ?? String(v)} />
                    </div>
                  )}
                  {c && c.issues.length > 0 && <ul className="re-si-issues">{c.issues.map((i) => <li key={i}>{ISSUE[i]?.[fa ? 0 : 1] ?? i}</li>)}</ul>}
                  {r.decisionNote?.reason && <p className="muted">{t("دلیل: ", "Reason: ")}{r.decisionNote.reason}</p>}
                  {open_ && r.decision === "pending" && (
                    rejecting === r.rowId ? (
                      <div className="re-confirm" role="group" aria-label={t("دلیل رد", "Reject reason")}>
                        <label className="re-si-reason">{t("دلیل رد (الزامی)", "Reason (required)")}
                          <input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} dir="auto" />
                        </label>
                        <Button variant="primary" disabled={busy || !reason.trim()} onClick={() => decide(r.rowId, "reject")}>{t("رد کن", "Reject")}</Button>
                        <Button onClick={() => { setRejecting(null); setReason(""); }}>{t("انصراف", "Cancel")}</Button>
                      </div>
                    ) : (
                      <div className="domain-actions">
                        <Button variant="primary" disabled={busy || !c} onClick={() => decide(r.rowId, "approve")}>{t("تأیید", "Approve")}</Button>
                        <Button disabled={busy} onClick={() => { setRejecting(r.rowId); setReason(""); }}>{t("رد", "Reject")}</Button>
                      </div>
                    )
                  )}
                </article>
              );
            })}
          </div>
          {result && (
            <div className="re-si-result" role="status">
              <p>{t(`${n(result.applied.length)} پیش‌نویس ملک ساخته شد (منتشر نشده و در تطبیق نیست).`, `${n(result.applied.length)} draft properties created (not published, not matched).`)}</p>
              {result.skipped.length > 0 && (
                <ul>{result.skipped.map((s) => {
                  const row = batch.candidates.find((x) => x.rowId === s.rowId);
                  return <li key={s.rowId}>{t(`ردیف ${n(row?.rowNumber ?? 0)}: `, `Row ${row?.rowNumber ?? "?"}: `)}{SKIP[s.code]?.[fa ? 0 : 1] ?? s.code}</li>;
                })}</ul>
              )}
              {result.applied.length > 0 && <Link className="btn" href="/crm?tab=properties">{t("دیدن ملک‌ها", "View properties")}</Link>}
            </div>
          )}
          {open_ && (
            <div className="domain-actions">
              <Button variant="primary" disabled={busy || !counts.approved} onClick={apply}>
                {busy ? "…" : t(`ساخت پیش‌نویس برای ${n(counts.approved ?? 0)} ردیف تأییدشده`, `Create drafts for ${n(counts.approved ?? 0)} approved rows`)}
              </Button>
            </div>
          )}
        </section>
      )}

      <section className="panel">
        <strong>{t("ورودهای اخیر", "Recent imports")}</strong>
        {!list.batches.length ? <EmptyText text={t("هنوز متنی وارد نشده است.", "Nothing imported yet.")} /> : (
          <div className="re-table">
            <table>
              <thead><tr><th>{t("زمان", "When")}</th><th>{t("منبع", "Source")}</th><th>{t("واحدها", "Units")}</th><th>{t("وضعیت", "Status")}</th><th /></tr></thead>
              <tbody>
                {list.batches.map((b) => (
                  <tr key={b.id} className={b.status === "review" ? "" : "skip"}>
                    <td>{date(b.createdAt)}</td>
                    <td>{b.fileName || t("متن چسبانده‌شده", "Pasted text")}</td>
                    <td>{n(b.candidates)}</td>
                    <td>{b.status === "review" ? t("در حال بررسی", "In review") : b.status === "committed" ? t("بسته شد", "Closed") : b.status}</td>
                    <td><Button onClick={() => { setReplayed(false); open(b.id); }}>{t("باز کردن", "Open")}</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
