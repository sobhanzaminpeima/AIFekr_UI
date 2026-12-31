"use client";

import { useState } from "react";

const fields = [
  ["name", "نام تجاری", "Trading name"], ["industry", "صنعت", "Industry"],
  ["legalName", "نام قانونی", "Legal name"], ["registration", "شماره ثبت", "Registration"],
  ["taxId", "شناسه مالیاتی", "Tax ID"], ["vat", "مالیات ارزش افزوده", "VAT ID"],
  ["phone", "تلفن", "Phone"], ["mobile", "موبایل", "Mobile"], ["whatsapp", "واتساپ", "WhatsApp"],
  ["website", "وب‌سایت", "Website"], ["email", "ایمیل", "Email"], ["financeEmail", "ایمیل مالی", "Finance email"],
  ["registered", "نشانی ثبتی", "Registered address"], ["operating", "نشانی فعالیت", "Operating address"],
  ["billing", "نشانی صورتحساب", "Billing address"], ["shipping", "نشانی ارسال", "Shipping address"],
  ["days", "مهلت پرداخت به روز", "Payment term in days"], ["instructions", "روش پرداخت", "Payment instructions"],
  ["terms", "شرایط", "Terms"], ["footer", "پاورقی", "Footer"],
];

export function DocumentProfile({ fa }: { fa: boolean }) {
  const [values, setValues] = useState<Record<string, string> | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function request(save: boolean) {
    setBusy(true);
    setMessage("");
    try {
      const result = await fetch("/api/crm/document-profile", save ? {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
      } : { cache: "no-store" });
      if (!result.ok) {
        setMessage(result.status === 403 ? (fa ? "دسترسی مدیر لازم است" : "Owner access required") :
          (fa ? "اطلاعات و دسترسی را بررسی کنید" : "Check details and access"));
      } else if (save) setMessage(fa ? "ذخیره شد" : "Saved");
      else setValues(await result.json());
    } catch { setMessage(fa ? "خطای اتصال" : "Connection failed"); }
    finally { setBusy(false); }
  }
  return <details className="panel" onToggle={event => {
    if (event.currentTarget.open && !values && !busy) void request(false);
  }}>
    <summary style={{ cursor: "pointer" }}>{fa ? "مشخصات شرکت و تنظیمات اسناد" : "Business profile & document settings"}</summary>
    {values && <form onSubmit={event => { event.preventDefault(); void request(true); }}>
      <div style={{ display: "grid", gap: 12, marginBlock: 16, gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,220px),1fr))" }}>
        {fields.map(([key, persian, english]) => <label key={key}>{fa ? persian : english}
          <input style={{ display: "block", width: "100%" }} dir="auto" maxLength={1000}
            required={key === "name" || key === "industry"} value={values[key] || ""}
            onChange={event => setValues({ ...values, [key]: event.target.value })} />
        </label>)}
      </div>
      <div className="domain-actions">
        <button className="btn" type="button" onClick={() => setValues({ ...values, shipping: values.billing || "" })}>
          {fa ? "کپی نشانی صورتحساب برای ارسال" : "Copy billing to shipping"}
        </button>
        <button className="btn primary" disabled={busy}>{fa ? "ذخیره" : "Save"}</button>
      </div>
    </form>}
    <p role="status">{busy ? (fa ? "در حال پردازش…" : "Working…") : message}</p>
  </details>;
}
