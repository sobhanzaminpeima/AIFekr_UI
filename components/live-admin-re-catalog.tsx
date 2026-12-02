"use client";
import { useCallback, useEffect, useState } from "react";
import { useApp } from "./providers";

/**
 * Real Estate developer catalog admin (/admin/real-estate-catalog).
 * GET/POST /api/admin/real-estate/catalog, POST .../review, POST .../grants.
 * Nothing reaches tenants until a second admin approves (the server enforces four-eyes);
 * unit uploads become pending revisions, never live data.
 */
type Review = "draft" | "pending_review" | "approved" | "rejected" | "archived";
type Dev = { id: string; name: string; country: string | null; reviewState: Review; submittedBy: string | null; reviewNote: string | null };
type Proj = { id: string; name: string; developerId: string; city: string | null; reviewState: Review; submittedBy: string | null; reviewNote: string | null; lastSyncedAt: string | null; _count: { units: number; grants: number } };
type Rev = { id: string; snapshot: string; changes: string | null; issues: string | null; source: string; submittedBy: string | null; createdAt: string; unit: { sourceUnitKey: string; projectId: string } };
type Data = { developers: Dev[]; projects: Proj[]; pendingRevisions: Rev[] };

const STATE: Record<Review, [string, string]> = { draft: ["پیش‌نویس", "Draft"], pending_review: ["در انتظار تأیید", "Pending review"], approved: ["تأییدشده", "Approved"], rejected: ["ردشده", "Rejected"], archived: ["بایگانی", "Archived"] };
const NEXT: Record<Review, Review[]> = { draft: ["pending_review", "archived"], pending_review: ["approved", "rejected", "draft"], approved: ["archived", "pending_review"], rejected: ["draft", "archived"], archived: [] };
const ERR: Record<string, [string, string]> = {
  self_approval: ["تأیید باید توسط ادمین دیگری انجام شود.", "Another admin must approve this."],
  reason_required: ["برای رد کردن، دلیل لازم است.", "A reason is required to reject."],
  invalid_transition: ["این تغییر وضعیت مجاز نیست.", "This state change is not allowed."],
  conflict: ["وضعیت همزمان تغییر کرده؛ صفحه را تازه کنید.", "Changed concurrently; refresh."],
  duplicate_unit_keys: ["کد واحد تکراری در فایل.", "Duplicate unit keys in file."],
};

/** Minimal CSV reader (quoted fields, comma or semicolon). Header names map to catalog fields server-side. */
function parseCsv(text: string): Record<string, string>[] {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const sep = lines[0].includes(";") && !lines[0].includes(",") ? ";" : ",";
  const split = (l: string) => { const out: string[] = []; let cur = "", q = false; for (let i = 0; i < l.length; i++) { const c = l[i]; if (c === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if (c === sep && !q) { out.push(cur); cur = ""; } else cur += c; } out.push(cur); return out.map((s) => s.trim()); };
  const head = split(lines[0]);
  return lines.slice(1).map((l) => { const v = split(l); return Object.fromEntries(head.map((h, i) => [h, v[i] ?? ""])); });
}

export function LiveAdminReCatalog() {
  const { locale } = useApp();
  const fa = locale === "fa";
  const t = (a: string, b: string) => (fa ? a : b);
  const [data, setData] = useState<Data | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [devName, setDevName] = useState(""); const [devCountry, setDevCountry] = useState("");
  const [projDev, setProjDev] = useState(""); const [projName, setProjName] = useState(""); const [projCity, setProjCity] = useState("");
  const [unitProj, setUnitProj] = useState(""); const [unitFile, setUnitFile] = useState<File | null>(null);
  const [grantBiz, setGrantBiz] = useState(""); const [grantProj, setGrantProj] = useState("");
  const [reject, setReject] = useState<{ kind: string; id: string; reason: string } | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  /** Approves each selected pending project in turn; the server still checks four-eyes per item. */
  async function approveSelected() {
    const ids = [...picked];
    if (!ids.length || !confirm(t(`${ids.length} پروژه تأیید شود؟`, `Approve ${ids.length} projects?`))) return;
    setBusy(true); setMsg(null);
    let ok = 0; const failed: string[] = [];
    for (const id of ids) {
      const r = await fetch("/api/admin/real-estate/catalog/review", { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "project", id, to: "approved" }) }).catch(() => null);
      if (r?.ok) ok++; else { const j = await r?.json().catch(() => ({})); failed.push(ERR[j?.code]?.[fa ? 0 : 1] ?? String(j?.code || r?.status || "network")); }
    }
    setBusy(false); setPicked(new Set()); load();
    setMsg({ ok: !failed.length, text: t(`${ok} پروژه تأیید شد`, `${ok} approved`) + (failed.length ? t(` · ${failed.length} ناموفق: `, ` · ${failed.length} failed: `) + [...new Set(failed)].join("، ") : "") });
  }

  const load = useCallback(() => {
    fetch("/api/admin/real-estate/catalog", { credentials: "include", cache: "no-store" })
      .then(async (r) => { if (!r.ok) throw Error(String(r.status)); setData(await r.json()); })
      .catch(() => setMsg({ ok: false, text: t("اطلاعات کاتالوگ دریافت نشد.", "Catalog data could not be loaded.") }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(load, [load]);

  async function call(url: string, body: unknown, done: string) {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch(url, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { const c = j.code || j.error; setMsg({ ok: false, text: ERR[c]?.[fa ? 0 : 1] ?? String(c || r.status) }); return null; }
      setMsg({ ok: true, text: done }); load(); return j;
    } finally { setBusy(false); }
  }
  const review = (kind: string, id: string, to: Review, reason?: string) => call("/api/admin/real-estate/catalog/review", { kind, id, to, reason }, t("وضعیت به‌روز شد.", "State updated."));

  async function upload() {
    if (!unitFile || !unitProj) return;
    const rows = parseCsv(await unitFile.text());
    if (!rows.length) { setMsg({ ok: false, text: t("فایل خالی است یا سرستون ندارد.", "File is empty or has no header.") }); return; }
    const r = await call("/api/admin/real-estate/catalog", { kind: "units", projectId: unitProj, rows, source: "csv" }, t("واحدها برای تأیید ارسال شدند.", "Units submitted for review."));
    if (r) setMsg({ ok: true, text: t(`جدید ${r.created} · تغییر ${r.changed} · بدون تغییر ${r.unchanged} · غایب ${r.missing.length} · ردیف با هشدار ${r.issues.length}`, `New ${r.created} · changed ${r.changed} · unchanged ${r.unchanged} · missing ${r.missing.length} · rows with warnings ${r.issues.length}`) });
  }

  const Actions = ({ kind, id, state }: { kind: string; id: string; state: Review }) => (
    <div className="re-actions">
      {NEXT[state].map((to) => to === "rejected"
        ? <button key={to} className="btn" disabled={busy} onClick={() => setReject({ kind, id, reason: "" })}>{t("رد", "Reject")}</button>
        : <button key={to} className={to === "approved" ? "btn primary" : "btn"} disabled={busy} onClick={() => void review(kind, id, to)}>{{ pending_review: t("ارسال برای تأیید", "Submit for review"), approved: t("تأیید", "Approve"), draft: t("برگشت به پیش‌نویس", "Back to draft"), archived: t("بایگانی", "Archive"), rejected: "" }[to]}</button>)}
    </div>
  );
  const devName_ = (id: string) => data?.developers.find((d) => d.id === id)?.name ?? "—";

  return (
    <div className="admin-user-directory re-home">
      <header className="admin-user-directory-header">
        <div>
          <span className="eyebrow">AIFekr / Real Estate</span>
          <h1>{t("کاتالوگ سازنده‌ها", "Developer catalog")}</h1>
          <p className="muted">{t("هر تغییر باید توسط ادمین دیگری تأیید شود تا برای کسب‌وکارها دیده شود.", "Every change needs a second admin's approval before businesses can see it.")}</p>
        </div>
      </header>
      {msg && <p className="fine-print" role={msg.ok ? "status" : "alert"} style={{ color: msg.ok ? undefined : "#d64545" }}>{msg.text}</p>}
      {reject && (
        <section className="panel re-confirm">
          <p>{t("دلیل رد را بنویسید:", "Reason for rejection:")}</p>
          <input value={reject.reason} onChange={(e) => setReject({ ...reject, reason: e.target.value })} style={{ flex: 1, minWidth: 200 }} />
          <button className="btn primary" disabled={busy || !reject.reason.trim()} onClick={() => void review(reject.kind, reject.id, "rejected", reject.reason).then(() => setReject(null))}>{t("رد کن", "Reject")}</button>
          <button className="btn" onClick={() => setReject(null)}>{t("انصراف", "Cancel")}</button>
        </section>
      )}

      <section className="panel">
        <h2>{t(`صف تأیید واحدها (${data?.pendingRevisions.length ?? 0})`, `Unit review queue (${data?.pendingRevisions.length ?? 0})`)}</h2>
        {!data?.pendingRevisions.length ? <p className="muted">{t("موردی در انتظار نیست.", "Nothing pending.")}</p> : (
          <div className="re-table"><table>
            <thead><tr><th>{t("پروژه", "Project")}</th><th>{t("واحد", "Unit")}</th><th>{t("تغییرات", "Changes")}</th><th>{t("هشدار", "Warnings")}</th><th /></tr></thead>
            <tbody>{data.pendingRevisions.map((r) => {
              const changes = r.changes ? (JSON.parse(r.changes) as { field: string; from: unknown; to: unknown }[]) : null;
              const issues = r.issues ? (JSON.parse(r.issues) as { field: string; code: string }[]) : [];
              const snap = JSON.parse(r.snapshot) as Record<string, unknown>;
              return (
                <tr key={r.id}>
                  <td>{data.projects.find((p) => p.id === r.unit.projectId)?.name ?? "—"}</td>
                  <td>{r.unit.sourceUnitKey}</td>
                  <td dir="ltr">{changes ? changes.map((c) => `${c.field}: ${c.from ?? "∅"} → ${c.to ?? "∅"}`).join(" · ") : `${t("جدید", "New")}: ${snap.status}, ${snap.priceAmount ?? "∅"} ${snap.currency ?? ""}`}</td>
                  <td dir="ltr">{issues.map((i) => `${i.field}:${i.code}`).join(", ") || "—"}</td>
                  <td><Actions kind="revision" id={r.id} state="pending_review" /></td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </section>

      <section className="panel">
        <h2>{t("سازنده‌ها", "Developers")}</h2>
        <form className="re-actions" onSubmit={(e) => { e.preventDefault(); void call("/api/admin/real-estate/catalog", { kind: "developer", name: devName, country: devCountry }, t("سازنده ساخته شد.", "Developer created.")).then((r) => r && (setDevName(""), setDevCountry(""))); }}>
          <input placeholder={t("نام سازنده", "Developer name")} value={devName} onChange={(e) => setDevName(e.target.value)} required />
          <input placeholder={t("کد کشور (مثل CY)", "Country code (e.g. CY)")} value={devCountry} onChange={(e) => setDevCountry(e.target.value)} maxLength={2} style={{ width: 150 }} />
          <button className="btn primary" disabled={busy || !devName.trim()}>{t("افزودن", "Add")}</button>
        </form>
        <div className="re-table"><table>
          <thead><tr><th>{t("نام", "Name")}</th><th>{t("وضعیت", "State")}</th><th /></tr></thead>
          <tbody>{data?.developers.map((d) => (
            <tr key={d.id}><td>{d.name}{d.reviewNote && <small className="muted"> · {d.reviewNote}</small>}</td><td>{STATE[d.reviewState][fa ? 0 : 1]}</td><td><Actions kind="developer" id={d.id} state={d.reviewState} /></td></tr>
          ))}</tbody>
        </table></div>
      </section>

      <section className="panel">
        <h2>{t("پروژه‌ها", "Projects")}</h2>
        <form className="re-actions" onSubmit={(e) => { e.preventDefault(); void call("/api/admin/real-estate/catalog", { kind: "project", developerId: projDev, name: projName, city: projCity }, t("پروژه ساخته شد.", "Project created.")).then((r) => r && (setProjName(""), setProjCity(""))); }}>
          <select value={projDev} onChange={(e) => setProjDev(e.target.value)} required>
            <option value="">{t("انتخاب سازنده", "Choose developer")}</option>
            {data?.developers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <input placeholder={t("نام پروژه", "Project name")} value={projName} onChange={(e) => setProjName(e.target.value)} required />
          <input placeholder={t("شهر", "City")} value={projCity} onChange={(e) => setProjCity(e.target.value)} />
          <button className="btn primary" disabled={busy || !projDev || !projName.trim()}>{t("افزودن", "Add")}</button>
        </form>
        {(() => {
          const pending = data?.projects.filter((p) => p.reviewState === "pending_review") ?? [];
          if (!pending.length) return null;
          const all = pending.every((p) => picked.has(p.id));
          return (
            <div className="re-actions">
              <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <input type="checkbox" checked={all} onChange={() => setPicked(all ? new Set() : new Set(pending.map((p) => p.id)))} />
                {t(`انتخاب همهٔ در انتظار تأیید (${pending.length})`, `Select all pending (${pending.length})`)}
              </label>
              <button className="btn primary" disabled={busy || !picked.size} onClick={() => void approveSelected()}>{t(`تأیید انتخاب‌شده‌ها (${picked.size})`, `Approve selected (${picked.size})`)}</button>
            </div>
          );
        })()}
        <div className="re-table"><table>
          <thead><tr><th /><th>{t("پروژه", "Project")}</th><th>{t("سازنده", "Developer")}</th><th>{t("واحد", "Units")}</th><th>{t("دسترسی‌ها", "Grants")}</th><th>{t("وضعیت", "State")}</th><th /></tr></thead>
          <tbody>{data?.projects.map((p) => (
            <tr key={p.id}><td>{p.reviewState === "pending_review" && <input type="checkbox" aria-label={p.name} checked={picked.has(p.id)} onChange={() => setPicked((s) => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })} />}</td><td>{p.name}{p.city ? ` · ${p.city}` : ""}</td><td>{devName_(p.developerId)}</td><td>{p._count.units}</td><td>{p._count.grants}</td><td>{STATE[p.reviewState][fa ? 0 : 1]}</td><td><Actions kind="project" id={p.id} state={p.reviewState} /></td></tr>
          ))}</tbody>
        </table></div>
      </section>

      <section className="panel re-form">
        <h2>{t("آپلود لیست واحدها (CSV)", "Upload unit list (CSV)")}</h2>
        <p className="muted">{t("ستون‌ها: unitKey, category, floor, bedrooms, bathrooms, area, areaUnit, price, currency, status, confirmedAt. ردیف‌ها به صف تأیید می‌روند؛ واحدی که در فایل نباشد «نامعلوم» می‌شود، نه فروخته‌شده.", "Columns: unitKey, category, floor, bedrooms, bathrooms, area, areaUnit, price, currency, status, confirmedAt. Rows go to the review queue; units missing from the file become unknown, never sold.")}</p>
        <div className="re-actions">
          <select value={unitProj} onChange={(e) => setUnitProj(e.target.value)}>
            <option value="">{t("انتخاب پروژه", "Choose project")}</option>
            {data?.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <input type="file" accept=".csv,text/csv" onChange={(e) => setUnitFile(e.target.files?.[0] ?? null)} />
          <button className="btn primary" disabled={busy || !unitFile || !unitProj} onClick={() => void upload()}>{t("ارسال برای تأیید", "Submit for review")}</button>
        </div>
      </section>

      <section className="panel re-form">
        <h2>{t("دسترسی کسب‌وکار", "Business access")}</h2>
        <p className="muted">{t("شناسهٔ کسب‌وکار (Business ID) را از پروندهٔ کاربر بردارید. فقط پروژه‌های تأییدشده برای آن‌ها دیده می‌شود.", "Take the Business ID from the customer's account file. Only approved projects become visible.")}</p>
        <div className="re-actions">
          <input placeholder="Business ID" value={grantBiz} onChange={(e) => setGrantBiz(e.target.value)} dir="ltr" />
          <select value={grantProj} onChange={(e) => setGrantProj(e.target.value)}>
            <option value="">{t("انتخاب پروژه", "Choose project")}</option>
            {data?.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button className="btn primary" disabled={busy || !grantBiz.trim() || !grantProj} onClick={() => void call("/api/admin/real-estate/catalog/grants", { businessId: grantBiz.trim(), projectId: grantProj }, t("دسترسی داده شد.", "Access granted."))}>{t("دادن دسترسی", "Grant")}</button>
          <button className="btn" disabled={busy || !grantBiz.trim() || !grantProj} onClick={() => void call("/api/admin/real-estate/catalog/grants", { businessId: grantBiz.trim(), projectId: grantProj, revoke: true }, t("دسترسی گرفته شد.", "Access revoked."))}>{t("گرفتن دسترسی", "Revoke")}</button>
        </div>
      </section>
    </div>
  );
}
