"use client";

import { useState } from "react";
import { Icon } from "./ui";

const fields: [string, string, string, boolean?][] = [
  ["name", "نام تجاری", "Trading name"],
  ["industry", "صنعت", "Industry"],
  ["legalName", "نام قانونی", "Legal name"],
  ["registration", "شماره ثبت", "Registration"],
  ["taxId", "شناسه مالیاتی", "Tax ID"],
  ["vat", "شماره ارزش افزوده", "VAT ID"],
  ["phone", "تلفن", "Phone"],
  ["mobile", "موبایل", "Mobile"],
  ["whatsapp", "واتساپ", "WhatsApp"],
  ["website", "وب‌سایت", "Website"],
  ["email", "ایمیل", "Email"],
  ["financeEmail", "ایمیل مالی", "Finance email"],
  ["registered", "نشانی ثبتی", "Registered address", true],
  ["operating", "نشانی فعالیت", "Operating address", true],
  ["billing", "نشانی صورتحساب", "Billing address", true],
  ["shipping", "نشانی ارسال", "Shipping address", true],
  ["days", "مهلت پرداخت (روز)", "Payment term (days)"],
  ["instructions", "روش پرداخت (شماره حساب، IBAN...)", "Payment instructions", true],
  ["terms", "شرایط و ضوابط پیش‌فرض", "Default terms", true],
  ["footer", "متن پاورقی اسناد", "Document footer", true],
];

export function DocumentProfile({ fa }: { fa: boolean }) {
  const [values, setValues] = useState<Record<string, string> | null>(null);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [open, setOpen] = useState(false);

  async function uploadLogo(file: File | undefined) {
    if (!file) return;
    setLogoBusy(true);
    setMessage("");
    setIsError(false);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/business-profile/logo", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setIsError(true);
        setMessage(data.error || (fa ? "آپلود لوگو ناموفق بود." : "Logo upload failed."));
      } else {
        setValues((prev) => ({ ...(prev || {}), logoUrl: data.logoUrl || "" }));
        setMessage(fa ? "لوگو با موفقیت ذخیره شد." : "Logo updated successfully.");
      }
    } catch {
      setIsError(true);
      setMessage(fa ? "خطای اتصال هنگام آپلود لوگو." : "Connection failed uploading logo.");
    } finally {
      setLogoBusy(false);
    }
  }

  async function removeLogo() {
    setLogoBusy(true);
    setMessage("");
    setIsError(false);
    try {
      const res = await fetch("/api/business-profile/logo", { method: "DELETE" });
      if (!res.ok) {
        setIsError(true);
        setMessage(fa ? "حذف لوگو ناموفق بود." : "Could not remove logo.");
      } else {
        setValues((prev) => ({ ...(prev || {}), logoUrl: "" }));
        setMessage(fa ? "لوگو حذف شد." : "Logo removed.");
      }
    } catch {
      setIsError(true);
      setMessage(fa ? "خطای اتصال." : "Connection failed.");
    } finally {
      setLogoBusy(false);
    }
  }

  async function request(save: boolean) {
    setBusy(true);
    setMessage("");
    setIsError(false);
    try {
      const result = await fetch("/api/crm/document-profile", save ? {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      } : { cache: "no-store" });
      if (!result.ok) {
        setIsError(true);
        setMessage(result.status === 403
          ? (fa ? "دسترسی مدیر برای تغییر این بخش لازم است." : "Owner access required to edit.")
          : (fa ? "اطلاعات واردشده یا دسترسی را بررسی کنید." : "Please check details and access."));
      } else if (save) {
        setMessage(fa ? "تنظیمات با موفقیت ذخیره شد." : "Saved successfully.");
      } else {
        setValues(await result.json());
      }
    } catch {
      setIsError(true);
      setMessage(fa ? "خطای اتصال به سرور." : "Connection failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details
      className="doc-profile"
      open={open}
      onToggle={(event) => {
        const nextOpen = event.currentTarget.open;
        setOpen(nextOpen);
        if (nextOpen && !values && !busy) void request(false);
      }}
    >
      <summary className="doc-profile-summary">
        <span className="doc-profile-title">
          <span className="doc-profile-icon"><Icon name="Building2" size={16} /></span>
          <span>
            <strong>{fa ? "مشخصات شرکت و تنظیمات اسناد" : "Business profile & document settings"}</strong>
            <small>{fa ? "مشترک بین CRM و حسابداری — روی فاکتورها و پیش‌فاکتورهای جدید درج می‌شود" : "Shared across CRM & Accounting — applied to new invoices and quotes"}</small>
          </span>
        </span>
        <span className="doc-profile-chevron" data-open={open ? "1" : "0"}><Icon name="ChevronDown" size={16} /></span>
      </summary>
      <div className="doc-profile-body">
        {values ? (
          <form onSubmit={(event) => { event.preventDefault(); void request(true); }}>
            <div className="doc-profile-logo-row">
              {values.logoUrl ? (
                <img src={values.logoUrl} alt={fa ? "لوگوی شرکت" : "Company logo"} className="doc-profile-logo-img" />
              ) : (
                <span className="doc-profile-logo-placeholder"><Icon name="Image" size={18} /></span>
              )}
              <div className="doc-profile-logo-meta">
                <strong>{fa ? "لوگوی شرکت" : "Company logo"}</strong>
                <small>{fa ? "PNG، JPG، WebP یا SVG — حداکثر ۴ مگابایت (روی فاکتورها و پیش‌فاکتورها نمایش داده می‌شود)" : "PNG, JPG, WebP or SVG — max 4MB (shown on invoices & quotes)"}</small>
              </div>
              <div className="doc-profile-logo-actions">
                <label className="btn" style={{ cursor: logoBusy ? "wait" : "pointer" }}>
                  <Icon name="Upload" size={14} />
                  {logoBusy ? (fa ? "در حال آپلود…" : "Uploading…") : (values.logoUrl ? (fa ? "تغییر لوگو" : "Change logo") : (fa ? "آپلود لوگو" : "Upload logo"))}
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" hidden disabled={logoBusy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void uploadLogo(f); }} />
                </label>
                {values.logoUrl && (
                  <button className="btn" type="button" disabled={logoBusy} onClick={() => void removeLogo()}>
                    <Icon name="Trash2" size={14} />
                    {fa ? "حذف" : "Remove"}
                  </button>
                )}
              </div>
            </div>
            <div className="doc-profile-grid">
              {fields.map(([key, persian, english, wide]) => (
                <label key={key} className={wide ? "doc-profile-field is-wide" : "doc-profile-field"}>
                  <span>{fa ? persian : english}{(key === "name" || key === "industry") ? " *" : ""}</span>
                  <input
                    dir={key === "website" || key === "email" || key === "financeEmail" || key === "phone" || key === "mobile" || key === "whatsapp" ? "ltr" : "auto"}
                    maxLength={1000}
                    required={key === "name" || key === "industry"}
                    value={values[key] || ""}
                    onChange={(event) => setValues({ ...values, [key]: event.target.value })}
                  />
                </label>
              ))}
            </div>
            <div className="doc-profile-actions">
              <button className="btn" type="button" onClick={() => setValues({ ...values, shipping: values.billing || "" })}>
                <Icon name="Copy" size={14} />
                {fa ? "کپی نشانی صورتحساب به ارسال" : "Copy billing to shipping"}
              </button>
              <button className="btn primary" disabled={busy}>
                <Icon name="Check" size={14} />
                {busy ? (fa ? "در حال ذخیره…" : "Saving…") : (fa ? "ذخیره تنظیمات" : "Save settings")}
              </button>
            </div>
          </form>
        ) : busy ? (
          <p className="doc-profile-status">{fa ? "در حال دریافت تنظیمات…" : "Loading settings…"}</p>
        ) : null}
        {message && (
          <p role="status" className={`doc-profile-status${isError ? " is-error" : " is-ok"}`}>{message}</p>
        )}
      </div>
    </details>
  );
}
