"use client";
import { useState } from "react";
import Link from "./site-link";
import { useShell } from "./live-shell-context";
import { Button } from "./ui";
import type { ModuleSpec, ViewSpec } from "@/lib/upstream/registry";
import { channelName } from "@/lib/labels";
import {
  field,
  LiveForm,
  LiveLoad,
  LiveModuleFrame,
  LiveTable,
  liveRows,
  useLiveData,
  type LiveRow,
} from "./live-module-kit";
import {
  leadFieldKeys,
  leadFieldPayload,
  publicLeadPaths,
  leadEmbedCode,
  leadIframeCode,
  leadWebhookUrl,
  leadCurlExample,
} from "@/lib/lead-form-contract";

const API = "/api/leadgen/";

export function LiveLeads({
  module,
  view,
}: {
  module: ModuleSpec;
  view: ViewSpec;
}) {
  return (
    <LiveModuleFrame module={module} view={view}>
      {["overview", "reports"].includes(view.id) ? (
        <Report />
      ) : ["sources", "connectors"].includes(view.id) ? (
        <Connectors />
      ) : (
        <Forms inbox={view.id === "inbox"} />
      )}
    </LiveModuleFrame>
  );
}

/** Reusable Lead Forms panel embedded inside CRM (?tab=lead-forms) and /lead-gen. */
export function LeadFormsPanel({ inbox = false }: { inbox?: boolean }) {
  return <Forms inbox={inbox} />;
}

function Report() {
  const locale = useShell()!.lang;
  const fa = locale === "fa",
    r = useLiveData(API + "report");
  return (
    <section className="panel">
      <LiveLoad {...r} />
      {r.data && (
        <>
          <div className="credit-packs">
            {[
              ["totalLeads", "سرنخ‌های فعلی", "Current leads"],
              ["formLeads", "مخاطبان فرم‌ها", "Form contacts"],
              ["formSubmissions", "فرم‌های ارسال‌شده", "Submissions"],
              ["avgScore", "میانگین امتیاز", "Average score"],
            ].map(([key, a, b]) => (
              <div className="panel" key={key}>
                <p>{fa ? a : b}</p>
                <h2>{String(r.data![key] ?? "—")}</h2>
              </div>
            ))}
          </div>
          <LiveTable
            items={liveRows(r.data.channels).map((row) => ({
              ...row,
              source: channelName(String(row.source ?? ""), locale),
            }))}
            columns={[
              field("source", "کانال", "Channel"),
              field("total", "تعداد", "Total"),
              field("qualified", "واجد شرایط", "Qualified"),
              field("customer", "مشتری", "Customers"),
              field("conversionRate", "نرخ تبدیل ٪", "Conversion %"),
            ]}
          />
          <Link href="/crm?tab=contacts">
            {fa ? "بررسی و پیگیری در CRM" : "Review and follow up in CRM"}
          </Link>
        </>
      )}
    </section>
  );
}

function Forms({ inbox }: { inbox: boolean }) {
  const fa = useShell()!.lang === "fa",
    r = useLiveData(API + "forms");
  const [selected, setSelected] = useState<string | null>(null);
  const editable = [
    field("title", "عنوان", "Title"),
    field("titleEn", "عنوان انگلیسی", "English title", "text", true),
    field("titleDe", "عنوان آلمانی", "German title", "text", true),
    field(
      "description",
      "توضیحات فارسی",
      "Persian description",
      "textarea",
      true,
    ),
    field(
      "descriptionEn",
      "توضیحات انگلیسی",
      "English description",
      "textarea",
      true,
    ),
    field(
      "descriptionDe",
      "توضیحات آلمانی",
      "German description",
      "textarea",
      true,
    ),
    field("accentColor", "رنگ فرم", "Accent color", "color", true),
    field("logoUrl", "نشانی لوگو", "Logo URL", "url", true),
    field("submitLabel", "متن دکمه", "Submit label", "text", true),
    field("successMessage", "پیام موفقیت", "Success message", "textarea", true),
    field("redirectUrl", "نشانی پس از ارسال", "Redirect URL", "url", true),
  ];
  return (
    <>
      <section className="panel">
        <LiveLoad {...r} />
        {r.data && (
          <>
            {!inbox && (
              <LiveForm
                title={fa ? "ساخت فرم" : "Create form"}
                url={API + "forms"}
                fields={editable}
                onDone={r.reload}
                caution={
                  fa
                    ? "فرم جدید فعال و قابل دسترسی عمومی می‌شود. اطلاعات ارسالی در CRM ذخیره می‌شوند."
                    : "The new form becomes publicly available. Submissions are stored in CRM."
                }
              />
            )}
            <LiveTable
              items={liveRows(r.data.forms)}
              columns={[
                field("title", "عنوان", "Title"),
                field("submissionCount", "ارسال‌ها", "Submissions"),
                field("isActive", "وضعیت", "Active"),
              ]}
              actions={(row) => (
                <>
                  <Button onClick={() => setSelected(String(row.id))}>
                    {fa ? "کد جاسازی، Webhook و ارسال‌ها" : "Embed code, webhook & submissions"}
                  </Button>
                  {!inbox && (
                    <>
                      <LiveForm
                        title={fa ? "ویرایش" : "Edit"}
                        url={
                          API + "forms/" + encodeURIComponent(String(row.id))
                        }
                        method="PUT"
                        fields={editable}
                        initial={row}
                        onDone={r.reload}
                      />
                      <FieldEditor row={row} onDone={r.reload} />
                      <LiveForm
                        title={
                          row.isActive
                            ? fa
                              ? "غیرفعال‌سازی"
                              : "Deactivate"
                            : fa
                              ? "فعال‌سازی"
                              : "Activate"
                        }
                        url={
                          API + "forms/" + encodeURIComponent(String(row.id))
                        }
                        method="PUT"
                        map={() => ({ isActive: !row.isActive })}
                        onDone={r.reload}
                        caution={
                          fa
                            ? "دسترسی عمومی فرم تغییر می‌کند."
                            : "This changes public availability of the form."
                        }
                      />
                      <LiveForm
                        title={fa ? "حذف فرم" : "Delete form"}
                        url={
                          API + "forms/" + encodeURIComponent(String(row.id))
                        }
                        method="DELETE"
                        onDone={() => {
                          r.reload();
                          if (selected === row.id) setSelected(null);
                        }}
                        caution={
                          fa
                            ? "فرم و سابقه ارسال‌های آن حذف می‌شوند. مخاطبان قبلی در CRM باقی می‌مانند."
                            : "The form and its submissions will be deleted. Existing CRM contacts remain."
                        }
                      />
                    </>
                  )}
                </>
              )}
            />
          </>
        )}
      </section>
      {selected && (
        <Submissions
          key={selected}
          id={selected}
          form={liveRows(r.data?.forms).find((f) => f.id === selected)}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}

function FieldEditor({ row, onDone }: { row: LiveRow; onDone: () => void }) {
  const fa = useShell()!.lang === "fa",
    labels = {
      name: ["نام", "Name"],
      phone: ["تلفن", "Phone"],
      email: ["ایمیل", "Email"],
      company: ["شرکت", "Company"],
      message: ["پیام", "Message"],
    };
  const initial: LiveRow = {},
    cfg = (row.fields ?? {}) as Record<
      string,
      { show?: boolean; required?: boolean }
    >;
  leadFieldKeys.forEach((k) => {
    initial[k + "_show"] = cfg[k]?.show;
    initial[k + "_required"] = cfg[k]?.required;
  });
  return (
    <LiveForm
      title={fa ? "فیلدهای فرم" : "Form fields"}
      url={API + "forms/" + encodeURIComponent(String(row.id))}
      method="PUT"
      fields={leadFieldKeys.flatMap((k) => [
        ...(k === "name"
          ? []
          : [
              field(
                k + "_show",
                "نمایش " + labels[k][0],
                "Show " + labels[k][1],
                "checkbox",
              ),
            ]),
        field(
          k + "_required",
          labels[k][0] + " الزامی",
          labels[k][1] + " required",
          "checkbox",
        ),
      ])}
      initial={initial}
      map={(d) => ({ fields: leadFieldPayload(d) })}
      onDone={onDone}
      caution={
        fa
          ? "فیلد نام همیشه نمایش داده می‌شود. فیلد پنهان نمی‌تواند الزامی باشد."
          : "Name is always visible. Hidden fields cannot be required."
      }
    />
  );
}

function Submissions({
  id,
  form,
  onClose,
}: {
  id: string;
  form?: LiveRow;
  onClose: () => void;
}) {
  const fa = useShell()!.lang === "fa",
    r = useLiveData(API + "forms/" + encodeURIComponent(id) + "/submissions");
  const slug = String(form?.slug ?? "");
  const title = String(form?.title ?? "Contact");
  const paths = publicLeadPaths(slug);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyError, setCopyError] = useState(false);
  const [keyBusy, setKeyBusy] = useState(false);
  const [serverKey, setServerKey] = useState<string | null>(null);
  const [keyMessage, setKeyMessage] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://aifekr.com";
  const snippets = slug
    ? [
        {
          id: "script",
          label: fa ? "کد اسکریپت (JS)" : "Script embed (JS)",
          hint: fa
            ? "قرار دادن مستقیم در HTML سایت مقصد"
            : "Paste directly into destination HTML",
          code: leadEmbedCode(origin, slug),
        },
        {
          id: "iframe",
          label: fa ? "کد iframe" : "iframe embed",
          hint: fa
            ? "نمایش ایزوله بدون تداخل با استایل سایت"
            : "Isolated embed with zero style conflicts",
          code: leadIframeCode(origin, slug, title),
        },
        {
          id: "webhook",
          label: fa ? "آدرس Webhook / API" : "Webhook / API URL",
          hint: fa
            ? "برای فرم‌های اختصاصی، n8n و ارسال سرور به سرور"
            : "For custom forms, n8n and server-to-server ingestion",
          code: leadWebhookUrl(origin, slug),
        },
        {
          id: "curl",
          label: fa ? "نمونه درخواست cURL" : "Sample cURL request",
          hint: fa
            ? "کلید سرور را فقط در متغیر محیطی سرور بگذارید"
            : "Store server key in server env vars only",
          code: leadCurlExample(origin, slug),
        },
      ]
    : [];

  async function copySnippet(itemId: string, text: string) {
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(itemId);
      setTimeout(
        () => setCopiedId((prev) => (prev === itemId ? null : prev)),
        2000,
      );
    } catch {
      setCopyError(true);
    }
  }

  async function manageKey(revoke: boolean) {
    const confirmText = revoke
      ? fa
        ? "کلید سرور فعلی باطل می‌شود و ارسال‌های سرور به سرور با آن قطع خواهد شد. ادامه می‌دهید؟"
        : "Revoke the current server key? Server-to-server submissions using it will stop."
      : fa
        ? "کلید جدید ساخته می‌شود و کلید قبلی (در صورت وجود) باطل خواهد شد. ادامه می‌دهید؟"
        : "Generate a new key? Any previous key will be invalidated.";
    if (!window.confirm(confirmText)) return;
    setKeyBusy(true);
    setKeyMessage(null);
    setKeyError(null);
    try {
      const res = await fetch(
        API + "forms/" + encodeURIComponent(id) + "/credential",
        {
          method: revoke ? "DELETE" : "POST",
          headers: { "x-lead-action": "manage" },
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setKeyError(
          data.error ||
            (fa
              ? "تغییر کلید ناموفق بود؛ دسترسی یا پلن را بررسی کنید."
              : "Could not update key."),
        );
        return;
      }
      if (revoke) {
        setServerKey(null);
        setKeyMessage(fa ? "کلید سرور باطل شد." : "Server key revoked.");
      } else {
        setServerKey(String(data.key ?? ""));
        setKeyMessage(
          fa
            ? "کلید جدید ساخته شد — همین الان کپی کنید، فقط یک‌بار نمایش داده می‌شود."
            : "New key generated — copy it now, it is shown only once.",
        );
      }
    } catch {
      setKeyError(fa ? "خطای اتصال به سرور." : "Connection failed.");
    } finally {
      setKeyBusy(false);
    }
  }

  return (
    <section className="panel lead-embed-panel">
      <div className="row-between">
        <h3>{String(form?.title ?? (fa ? "ارسال‌ها" : "Submissions"))}</h3>
        <Button onClick={onClose}>{fa ? "بستن" : "Close"}</Button>
      </div>
      {!!slug && (
        <div className="lead-embed-wrap">
          <div className="domain-actions">
            <a
              className="btn primary"
              target="_blank"
              rel="noopener noreferrer"
              href={paths.page}
            >
              {fa ? "باز کردن فرم عمومی" : "Open public form"}
            </a>
            <Button disabled={keyBusy} onClick={() => void manageKey(false)}>
              {keyBusy
                ? fa
                  ? "در حال پردازش…"
                  : "Working…"
                : fa
                  ? "ساخت یا تعویض کلید سرور"
                  : "Create / rotate server key"}
            </Button>
            <Button disabled={keyBusy} onClick={() => void manageKey(true)}>
              {fa ? "ابطال کلید سرور" : "Revoke server key"}
            </Button>
          </div>

          {copyError && (
            <p role="alert" className="lead-key-error">
              {fa ? "کپی در کلیپ‌بورد انجام نشد." : "Copy failed."}
            </p>
          )}
          {keyError && (
            <p role="alert" className="lead-key-error">
              {keyError}
            </p>
          )}
          {keyMessage && (
            <p role="status" className="lead-key-msg">
              {keyMessage}
            </p>
          )}

          {serverKey && (
            <div className="lead-key-box">
              <div className="row-between">
                <strong>
                  {fa
                    ? "کلید سرور (فقط یک‌بار نمایش داده می‌شود)"
                    : "Server key (shown once)"}
                </strong>
                <Button onClick={() => void copySnippet("server-key", serverKey)}>
                  {copiedId === "server-key"
                    ? fa
                      ? "کپی شد"
                      : "Copied"
                    : fa
                      ? "کپی کلید"
                      : "Copy key"}
                </Button>
              </div>
              <code dir="ltr">{serverKey}</code>
              <small>
                {fa
                  ? "این کلید را هرگز داخل کد HTML عمومی مرورگر قرار ندهید؛ فقط در سرور یا n8n استفاده کنید."
                  : "Never embed this key in public browser HTML; store it only on your server or n8n."}
              </small>
            </div>
          )}

          <div className="lead-embed-grid">
            {snippets.map((item) => (
              <div key={item.id} className="lead-snippet-card">
                <div className="row-between">
                  <div>
                    <strong>{item.label}</strong>
                    <small>{item.hint}</small>
                  </div>
                  <Button onClick={() => void copySnippet(item.id, item.code)}>
                    {copiedId === item.id
                      ? fa
                        ? "کپی شد"
                        : "Copied"
                      : fa
                        ? "کپی"
                        : "Copy"}
                  </Button>
                </div>
                <pre dir="ltr">
                  <code>{item.code}</code>
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}
      <LiveLoad {...r} />
      {r.data && (
        <LiveTable
          items={liveRows(r.data.submissions).map((s) => ({
            ...s,
            ...((s.data ?? {}) as LiveRow),
          }))}
          columns={[
            field("name", "نام", "Name"),
            field("phone", "تلفن", "Phone"),
            field("email", "ایمیل", "Email"),
            field("company", "شرکت", "Company"),
            field("message", "پیام", "Message"),
            field("score", "امتیاز", "Score"),
            field("utmSource", "منبع", "Source"),
            field("utmCampaign", "کمپین", "Campaign"),
            field("createdAt", "تاریخ", "Created"),
          ]}
          actions={(s) =>
            s.contactId ? (
              <Link
                href={`/crm?tab=contacts&contact=${encodeURIComponent(String(s.contactId))}`}
              >
                {fa ? "مخاطب CRM" : "CRM contact"}
              </Link>
            ) : null
          }
        />
      )}
    </section>
  );
}

function Connectors() {
  const fa = useShell()!.lang === "fa",
    r = useLiveData(API + "connectors");
  const [reveal, setReveal] = useState<string | null>(null);
  return (
    <section className="panel">
      <LiveLoad {...r} />
      {r.data && (
        <>
          <div className="domain-actions">
            <LiveForm
              title={
                fa
                  ? "اتصال Google Ads / تعویض کلید"
                  : "Connect Google Ads / rotate key"
              }
              url={API + "connectors"}
              map={() => ({ provider: "google" })}
              onDone={r.reload}
              caution={
                fa
                  ? "کلید قبلی Google Ads بی‌اعتبار می‌شود؛ کلید جدید را در پنل تبلیغات جایگزین کنید."
                  : "This invalidates the previous Google Ads key. Update the webhook key in your ads account."
              }
            />
            <LiveForm
              title={fa ? "درخواست اتصال Meta" : "Request Meta connection"}
              url={API + "connectors/meta/request"}
              fields={[
                field("pageName", "نام صفحه", "Page name"),
                field("note", "یادداشت", "Note", "textarea", true),
              ]}
              onDone={r.reload}
              caution={
                fa
                  ? "درخواست برای بررسی مدیر ثبت می‌شود؛ تا تأیید، اتصال فعال نیست."
                  : "An administrator reviews the request. The connection remains pending until approved."
              }
            />
            <a href={API + "connectors/meta/start"}>
              {fa ? "اتصال مستقیم Meta با OAuth" : "Connect Meta with OAuth"}
            </a>
          </div>
          <LiveTable
            items={liveRows(r.data.connectors)}
            columns={[
              field("name", "نام", "Name"),
              field("provider", "ارائه‌دهنده", "Provider"),
              field("status", "وضعیت", "Status"),
              field("leadsImported", "سرنخ واردشده", "Imported leads"),
              field("lastLeadAt", "آخرین سرنخ", "Latest lead"),
              field("lastError", "آخرین خطا", "Latest error"),
            ]}
            actions={(c) => (
              <>
                {c.provider === "google" && (
                  <Button
                    onClick={() =>
                      setReveal(reveal === c.id ? null : String(c.id))
                    }
                  >
                    {fa
                      ? "نمایش / مخفی کردن اطلاعات اتصال"
                      : "Show / hide connection details"}
                  </Button>
                )}
                <LiveForm
                  title={fa ? "قطع اتصال" : "Disconnect"}
                  url={API + "connectors/" + encodeURIComponent(String(c.id))}
                  method="DELETE"
                  onDone={() => {
                    setReveal(null);
                    r.reload();
                  }}
                  caution={
                    fa
                      ? "دریافت سرنخ از این اتصال متوقف می‌شود. مخاطبان موجود حذف نمی‌شوند."
                      : "Lead ingestion through this connection stops. Existing contacts remain."
                  }
                />
                {reveal === c.id && (
                  <div>
                    <p>{String(c.webhookUrl ?? "")}</p>
                    <code>{String(c.webhookKey ?? "")}</code>
                    <p>
                      {fa
                        ? "این کلید محرمانه است؛ فقط در تنظیمات Google Ads وارد کنید."
                        : "Keep this key private; enter it only in Google Ads settings."}
                    </p>
                  </div>
                )}
              </>
            )}
          />
        </>
      )}
    </section>
  );
}
