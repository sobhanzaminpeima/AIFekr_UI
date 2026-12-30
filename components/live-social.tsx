"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "@/components/site-link";
import type { ModuleSpec, ViewSpec } from "@/lib/upstream/registry";
import { moduleViewHref } from "@/lib/upstream/registry";
import { useShell } from "./live-shell-context";
import { Button, Modal } from "./ui";
import { socialDraft, campaignLinks, socialPillars } from "@/lib/social-contract";
import { socialLabel } from "@/lib/social-copy";
import { campaignDmStatus, deliveryReason, dmStatus, followFunnel, publicStatus, type FollowFunnel } from "@/lib/social-delivery";
import { SocialInbox } from "./social-inbox";
import { LineChart } from "./seo-charts";
import { ConnectionHealth } from "./connection-health";
import { AutomationOverview } from "./automation-overview";
import { SocialCalendar } from "./social-calendar";
import { SocialV2Overview } from "./v2-social";
import { useV2 } from "./v2-kit";
import { ContentStudioV2 } from "./v2-content-studio";
import { friendlyError } from "@/lib/friendly-error";

type Row = Record<string, unknown>;
type Field = {
  key: string;
  fa: string;
  en: string;
  type?: string;
  choices?: string[];
  optional?: boolean;
};
const f = (
  key: string,
  fa: string,
  en: string,
  type = "text",
  choices?: string[],
  optional = false,
): Field => ({ key, fa, en, type, choices, optional });
const API = "/api/social/",
  IG = API + "instagram/";
const enc = encodeURIComponent;
const SocialContext = createContext({ fa: true, lang: "fa" });
const useSocial = () => useContext(SocialContext);
async function request(
  url: string,
  body?: unknown,
  method = "GET",
): Promise<Row> {
  const r = await fetch(url, {
    method,
    credentials: "include",
    cache: "no-store",
    ...(body !== undefined && method !== "GET"
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Error(typeof d.error === "string" ? d.error : `HTTP ${r.status}`);
  return d;
}
function useData(url: string) {
  const [data, setData] = useState<Row | null>(null),
    [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  useEffect(() => {
    let active = true;
    setData(null);
    setError("");
    void request(url)
      .then((d) => {
        if (active) setData(d);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [url, version]);
  return { data, error, reload };
}
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v : []);
function Status({ data, error }: { data: Row | null; error: string }) {
  const { fa } = useSocial();
  return error ? (
    <p role="alert" className="plan-notice">
      {error}
    </p>
  ) : !data ? (
    <p role="status">{fa ? "در حال دریافت…" : "Loading…"}</p>
  ) : null;
}
function Records({
  items,
  columns,
  actions,
  empty,
}: {
  items: Row[];
  columns: Field[];
  actions?: (row: Row) => React.ReactNode;
  /** What "nothing here" means for this dataset; one generic line misread as "no data at all". */
  empty?: string;
}) {
  const { fa } = useSocial();
  return !items.length ? (
    <p className="crm-empty">
      {empty ?? (fa ? "هنوز داده‌ای ثبت نشده است." : "No records yet.")}
    </p>
  ) : (
    <div className="domain-table-wrap">
      <table className="domain-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key}>{fa ? c.fa : c.en}</th>
            ))}
            {actions && <th>{fa ? "عملیات" : "Actions"}</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((row, i) => (
            <tr key={String(row.id ?? i)}>
              {columns.map((c) => (
                <td key={c.key} data-label={fa ? c.fa : c.en}>
                  <bdi>
                    {row[c.key] == null
                      ? "—"
                      : typeof row[c.key] === "boolean"
                        ? row[c.key]
                          ? "✓"
                          : "—"
                        : ["status", "mode", "direction", "mediaType"].includes(
                              c.key,
                            )
                          ? socialLabel(String(row[c.key]), fa)
                          : c.key === "caption"
                            ? <span className="cell-clamp">{String(row[c.key])}</span>
                            : String(row[c.key])}
                  </bdi>
                </td>
              ))}
              {actions && (
                <td>
                  <div className="domain-actions">{actions(row)}</div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
/** Mutations are explicit and locked; transport failures never retry a paid/publishing action. */
function Form({
  title,
  fields,
  url,
  method = "POST",
  initial = {},
  map,
  onDone,
  caution,
}: {
  title: string;
  fields: Field[];
  url: string;
  method?: string;
  initial?: Row;
  map?: (d: Row) => Row;
  onDone: (d: Row) => void;
  caution?: string;
}) {
  const { fa } = useSocial();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>{title}</Button>
      {open && (
        <Modal
          title={title}
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          <form
            className="form-grid"
            onSubmit={async (e) => {
              e.preventDefault();
              if (lock.current) return;
              const form = new FormData(e.currentTarget),
                body: Row = {};
              fields.forEach((field) => {
                const value = String(form.get(field.key) ?? "");
                if (!value && field.optional && field.type !== "checkbox")
                  return;
                body[field.key] =
                  field.type === "number"
                    ? Number(value)
                    : field.type === "checkbox"
                      ? form.get(field.key) === "on"
                      : value;
              });
              lock.current = true;
              setBusy(true);
              setError("");
              try {
                const d = await request(url, map ? map(body) : body, method);
                onDone(d);
                setOpen(false);
              } catch (e) {
                setError((e as Error).message);
              } finally {
                lock.current = false;
                setBusy(false);
              }
            }}
          >
            {caution && <p className="plan-notice">{caution}</p>}
            {fields.map((field) => (
              <label key={field.key}>
                {fa ? field.fa : field.en}
                {field.choices ? (
                  <select
                    name={field.key}
                    defaultValue={String(
                      initial[field.key] ?? field.choices[0],
                    )}
                  >
                    {field.choices.map((c) => (
                      <option key={c} value={c}>
                        {socialLabel(c, fa)}
                      </option>
                    ))}
                  </select>
                ) : field.type === "textarea" ? (
                  <textarea
                    name={field.key}
                    rows={5}
                    required={!field.optional}
                    defaultValue={String(initial[field.key] ?? "")}
                  />
                ) : field.type === "checkbox" ? (
                  <input
                    type="checkbox"
                    name={field.key}
                    defaultChecked={!!initial[field.key]}
                  />
                ) : (
                  <input
                    name={field.key}
                    type={field.type ?? "text"}
                    step={field.type === "number" ? "any" : undefined}
                    required={!field.optional}
                    defaultValue={String(initial[field.key] ?? "")}
                  />
                )}
              </label>
            ))}
            {error && <p role="alert">{error}</p>}
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? (fa ? "در حال انجام…" : "Working…") : title}
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}
function Confirm({
  title,
  url,
  body,
  method = "POST",
  onDone,
  caution,
}: {
  title: string;
  url: string;
  body?: Row;
  method?: string;
  onDone: () => void;
  caution?: string;
}) {
  const { fa } = useSocial();
  return (
    <Form
      title={title}
      fields={[]}
      url={url}
      method={method}
      map={() => body ?? {}}
      onDone={onDone}
      caution={
        caution ??
        (fa
          ? "این تغییر روی اطلاعات واقعی و حساب متصل اعمال می‌شود. ادامه می‌دهید؟"
          : "This changes real records or the connected account. Continue?")
      }
    />
  );
}

const STUDIO_GROUPS = [
  { fa: "ساخت", en: "Create", views: ["content", "brand", "calendar"] },
  { fa: "انتشار", en: "Publish", views: ["publish", "queue"] },
  { fa: "گفت‌وگو", en: "Engage", views: ["messages", "campaigns", "direct-rules"] },
  { fa: "تحلیل", en: "Insights", views: ["analytics", "growth-report", "competitors"] },
  { fa: "اتصال", en: "Connection", views: ["connections"] },
];
const STUDIO_VIEWS = new Set(STUDIO_GROUPS.flatMap((g) => g.views));
/** The studio's control bar: which account is on air, at a glance. */
function StudioBar({ module, view }: { module: ModuleSpec; view: ViewSpec }) {
  const { fa } = useSocial();
  const [status, setStatus] = useState<Row | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(IG + "status", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive) setStatus(d as Row | null); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  const connected = status?.connected === true;
  return (
    <header className="studio-bar">
      <div className="studio-brand">
        <span className="studio-mark" aria-hidden="true" />
        <div>
          <h1>{module.title[fa ? 0 : 1]}</h1>
          <p>{module.subtitle[fa ? 0 : 1]}</p>
        </div>
      </div>
      {status && (
        <div className={"studio-live" + (connected ? " on" : "")} role="status" aria-label={view.title[fa ? 0 : 1]}>
          <i aria-hidden="true" />
          {connected
            ? <bdi>{status.igUsername ? "@" + String(status.igUsername) : fa ? "متصل" : "Connected"}</bdi>
            : <span>{fa ? "حساب متصل نیست" : "No account connected"}</span>}
        </div>
      )}
    </header>
  );
}
const CONNECT_RESULT: Record<string, [string, string]> = {
  connected_other_account: ["این حساب اینستاگرام به حساب دیگری در AIFekr وصل است. از صاحب آن بخواهید اتصال را قطع کند یا با پشتیبانی تماس بگیرید.", "This Instagram account is connected to a different AIFekr account. Ask its owner to disconnect it, or contact support."],
  connected_other_workspace: ["این حساب اینستاگرام در فضای کاری دیگری از حساب خودتان وصل است. آنجا اتصال را قطع کنید و دوباره وصل شوید.", "This Instagram account is connected in another of your workspaces. Disconnect it there, then connect here."],
  workspace_has_account: ["این فضای کاری از قبل به یک حساب اینستاگرام وصل است و هر فضای کاری یک حساب دارد. برای حساب دوم یک فضای کاری تازه بسازید؛ برای عوض کردن حساب، اول اتصال فعلی را قطع کنید. چیزی پاک نشد.", "This workspace is already connected to an Instagram account, and each workspace holds one. Create a new workspace for a second account; to switch accounts, disconnect the current one first. Nothing was deleted."],
  denied: ["اجازهٔ دسترسی در اینستاگرام داده نشد.", "Access was not granted on Instagram."],
  session_expired: ["زمان اتصال تمام شد. دوباره تلاش کنید.", "The connection attempt expired. Please try again."],
};
/** The Instagram callback reports through the URL; it must never fail silently. */
function InstagramConnectNotice({ fa }: { fa: boolean }) {
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const result = query.get("instagram");
    if (result === "connected") setMessage({ ok: true, text: fa ? "حساب اینستاگرام وصل شد." : "Instagram account connected." });
    else if (result === "failed") {
      const copy = CONNECT_RESULT[query.get("reason") ?? ""] ?? ["اتصال اینستاگرام انجام نشد. دوباره تلاش کنید.", "Instagram connection failed. Please try again."];
      setMessage({ ok: false, text: fa ? copy[0] : copy[1] });
    }
  }, [fa]);
  if (!message) return null;
  return (
    <p className="panel" role={message.ok ? "status" : "alert"}>
      {message.text}
    </p>
  );
}
export function LiveSocial({
  module,
  view,
}: {
  module: ModuleSpec;
  view: ViewSpec;
}) {
  const shell = useShell()!;
  const fa = shell.lang === "fa";
  const v2 = useV2();
  return (
    <SocialContext.Provider value={{ fa, lang: shell.lang }}>
      {view.id === module.views[0].id && <BusinessQuickStart fa={fa} />}
      {v2 && view.id === module.views[0].id && <SocialV2Overview fa={fa} />}
      <div className="module-workspace accent-pink social-studio" data-module="social">
        <StudioBar module={module} view={view} />
        <InstagramConnectNotice fa={fa} />
        <div className="studio-body">
          <nav className="studio-rail" aria-label={fa ? "بخش‌های استودیو" : "Studio sections"}>
            {STUDIO_GROUPS.map((group) => {
              const views = module.views.filter((v) => group.views.includes(v.id));
              if (!views.length) return null;
              return (
                <div className="studio-group" key={group.en}>
                  <small>{fa ? group.fa : group.en}</small>
                  {views.map((v) => (
                    <Link key={v.id} href={moduleViewHref(module, v)} aria-current={v.id === view.id ? "page" : undefined}>
                      {v.title[fa ? 0 : 1]}
                    </Link>
                  ))}
                </div>
              );
            })}
            {module.views.some((v) => !STUDIO_VIEWS.has(v.id)) && (
              <div className="studio-group">
                {module.views.filter((v) => !STUDIO_VIEWS.has(v.id)).map((v) => (
                  <Link key={v.id} href={moduleViewHref(module, v)} aria-current={v.id === view.id ? "page" : undefined}>
                    {v.title[fa ? 0 : 1]}
                  </Link>
                ))}
              </div>
            )}
          </nav>
          <div className="studio-canvas">
            <div className="studio-canvas-head">
              <h2>{view.title[fa ? 0 : 1]}</h2>
            </div>
            <SocialView key={view.id} view={view.id} />
          </div>
        </div>
      </div>
    </SocialContext.Provider>
  );
}
function SocialView({ view }: { view: string }) {
  const v2 = useV2();
  if (["publish", "connections", "calendar", "queue"].includes(view))
    return (
      <>
        <Publishing />
        {view === "connections" && <ConnectionHealth />}
        {view === "connections" && <Webhooks />}
        {view === "calendar" && <SocialCalendar />}
        {view === "calendar" && <CalendarDraft />}
      </>
    );
  if (view === "content")
    return (
      <>
        {v2 && <ContentStudioV2 />}
        <Studio />
        <Quality />
        <ImageAnalysis />
        <Ideas />
      </>
    );
  if (view === "brand") return <Brand />;
  if (view === "analytics" || view === "growth-report")
    return <Analytics report={view === "growth-report"} />;
  if (view === "messages") return <Messages />;
  if (view === "direct-rules") return <Direct />;
  if (view === "campaigns") return <><AutomationOverview /><Campaigns /></>;
  if (view === "competitors")
    return (
      <>
        <Competitors />
        <CompetitorAnalysis />
      </>
    );
  return null;
}
function Ideas() {
  const { fa } = useSocial();
  const [data, setData] = useState<Row | null>(null);
  return (
    <section className="panel">
      <h3>{fa ? "ایده‌های محتوا" : "Content ideas"}</h3>
      <Form
        title={fa ? "دریافت ایده‌ها" : "Get ideas"}
        fields={[]}
        url={API + "content-ideas"}
        method="GET"
        onDone={setData}
        caution={
          fa
            ? "ایده‌ها برای بررسی شما آماده می‌شوند و خودکار منتشر نمی‌شوند."
            : "Ideas are prepared for your review and are not published automatically."
        }
      />
      {data && (
        <Records
          items={rows(data.ideas)}
          columns={[
            f("title", "ایده", "Idea"),
            f("format", "فرمت", "Format"),
            f("why", "دلیل", "Why"),
          ]}
        />
      )}
    </section>
  );
}
function Quality() {
  const { fa } = useSocial();
  const [data, setData] = useState<Row | null>(null);
  return (
    <section className="panel">
      <h3>{fa ? "بررسی کیفیت متن" : "Caption quality check"}</h3>
      <Form
        title={fa ? "بررسی بدون تولید AI" : "Check without AI generation"}
        url={API + "quality"}
        fields={[
          f("caption", "کپشن", "Caption", "textarea"),
          f(
            "hashtags",
            "هشتگ‌ها با فاصله",
            "Space-separated hashtags",
            "text",
            undefined,
            true,
          ),
          f("format", "فرمت", "Format", "select", [
            "IMAGE",
            "REELS",
            "CAROUSEL",
          ]),
        ]}
        map={(d) => ({
          ...d,
          hashtags: String(d.hashtags ?? "")
            .split(/\s+/)
            .filter(Boolean),
        })}
        onDone={setData}
      />
      {data && (
        <>
          <p>
            {fa ? "امتیاز" : "Score"}: {String(data.score ?? "—")}/100
          </p>
          <Records
            items={rows(data.findings)}
            columns={[f("message", "پیشنهاد", "Suggestion")]}
          />
        </>
      )}
    </section>
  );
}
function ImageAnalysis() {
  const { fa, lang } = useSocial();
  const costs = useData("/api/credits/costs");
  const rates = costs.data?.costs as Row | undefined;
  const rate = rates?.tool_social_ig_image ?? rates?.tool;
  const [data, setData] = useState<Row | null>(null);
  return (
    <section className="panel">
      <h3>{fa ? "تحلیل سبک تصویر" : "Reference image analysis"}</h3>
      <Status {...costs} />
      {typeof rate === "number" && (
        <>
          <p>
            {rate} {fa ? "کردیت" : "credits"}
          </p>
          <Form
            title={
              fa ? "تحلیل تصویر با این هزینه" : "Analyze image at this cost"
            }
            url={IG + "analyze-image"}
            fields={[
              f("imageUrl", "آدرس تصویر مرجع", "Reference image URL", "url"),
              f(
                "businessName",
                "نام کسب‌وکار",
                "Business name",
                "text",
                undefined,
                true,
              ),
              f(
                "businessType",
                "نوع کسب‌وکار",
                "Business type",
                "text",
                undefined,
                true,
              ),
            ]}
            map={(d) => ({ ...d, language: lang === "fa" ? "fa" : "en" })}
            onDone={setData}
            caution={
              fa
                ? "تصویر به سرویس تحلیل ارسال می‌شود؛ خروجی برای بررسی شماست."
                : "The image is sent for analysis; results are for your review."
            }
          />
        </>
      )}
      {data && (
        <>
          {["styleDescription", "imagePrompt", "caption"].map((key) => (
            <p key={key} style={{ whiteSpace: "pre-wrap" }}>
              {String(data[key] ?? "")}
            </p>
          ))}
          <p>{Array.isArray(data.hashtags) ? data.hashtags.join(" ") : ""}</p>
          {typeof data.imagePrompt === "string" && !!data.imagePrompt.trim() && <Link className="btn" href={`/image/generate?prompt=${encodeURIComponent(data.imagePrompt)}`}>{fa ? "ساخت تصویر با این پرامپت" : "Use this prompt in Image Studio"}</Link>}
        </>
      )}
    </section>
  );
}
function CalendarDraft() {
  const { fa, lang } = useSocial();
  const [posts, setPosts] = useState<Row[] | null>(null);
  return (
    <section className="panel">
      <h3>{fa ? "پیش‌نویس تقویم هفتگی" : "Weekly calendar draft"}</h3>
      <Form
        title={fa ? "آماده‌سازی تقویم" : "Prepare calendar"}
        url={IG + "generate-calendar"}
        fields={[
          f("businessName", "نام کسب‌وکار", "Business name"),
          f("businessType", "نوع کسب‌وکار", "Business type"),
          f("topic", "موضوع", "Topic", "textarea", undefined, true),
        ]}
        map={(d) => ({ ...d, language: lang === "fa" ? "fa" : "en" })}
        onDone={(d) => {
          const result = rows(d.posts);
          if (!result.length) throw Error("EMPTY_RESULT");
          setPosts(result);
        }}
        caution={
          fa
            ? "این عملیات فقط پیش‌نویس می‌سازد؛ هیچ پستی زمان‌بندی یا منتشر نمی‌شود."
            : "This creates drafts only; no post is scheduled or published."
        }
      />
      {posts && (
        <Records
          items={posts.map((p) => ({
            ...p,
            hashtags: Array.isArray(p.hashtags) ? p.hashtags.join(" ") : "",
          }))}
          columns={[
            f(
              "dayOffset",
              "روز پس از فردا (۰ تا ۶)",
              "Day offset from tomorrow (0–6)",
            ),
            f("caption", "کپشن", "Caption"),
            f("hashtags", "هشتگ‌ها", "Hashtags"),
          ]}
          actions={post => <Form title={fa ? "زمان‌بندی این پیش‌نویس" : "Schedule this draft"} url={IG + "schedule"} fields={[f("caption", "کپشن", "Caption", "textarea"), f("hashtags", "هشتگ‌ها", "Hashtags", "text", undefined, true), f("scheduledFor", "زمان انتشار", "Publish at", "datetime-local")]} initial={{ caption: post.caption, hashtags: Array.isArray(post.hashtags) ? post.hashtags.join(" ") : post.hashtags }} map={d => ({ ...d, mode: "manual", scheduledFor: new Date(String(d.scheduledFor)).toISOString() })} onDone={() => {}} caution={fa ? "این مورد به صف دستی افزوده می‌شود؛ انتشار خودکار انجام نمی‌شود." : "This adds the draft to the manual queue; it does not auto-publish."} />}
        />
      )}
    </section>
  );
}
function Webhooks() {
  const { fa } = useSocial();
  const [state, setState] = useState<Row | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const yes = fa ? "بله" : "Yes", no = fa ? "خیر" : "No", none = fa ? "ثبت نشده" : "None recorded";
  const when = (v: unknown) => v ? new Date(String(v)).toLocaleString(fa ? "fa-IR" : "en") : none;
  async function check() {
    setChecking(true);
    setError("");
    try {
      const response = await fetch(IG + "webhooks/subscribe", { credentials: "include" });
      const body = (await response.json().catch(() => ({}))) as Row;
      if (!response.ok) throw Error(String(body.error ?? (fa ? "بررسی انجام نشد." : "The check failed.")));
      setState(body);
    } catch (e) {
      setState(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setChecking(false);
    }
  }
  const rows: [string, string][] = state ? [
    [fa ? "حساب متصل" : "Connected account", state.igUsername ? "@" + String(state.igUsername) : none],
    [fa ? "اعتبار توکن (آزمایش واقعی)" : "Token valid (live test)", state.tokenValid ? yes : no],
    [fa ? "پایان اعتبار توکن" : "Token expires", when(state.tokenExpiry)],
    [fa ? "دریافت رویدادها فعال است" : "Events subscribed", !state.subscriptionChecked ? (fa ? "بررسی نشد" : "Could not check") : state.subscribed ? yes : no],
    [fa ? "آخرین رویداد دریافتی" : "Last event received", when(state.lastEventAt)],
    [fa ? "نتیجهٔ آخرین پاسخ" : "Last delivery result", state.lastDeliveryResult ? dmStatus(state.lastDeliveryResult, fa) : none],
    [fa ? "زمان بررسی" : "Checked at", when(state.checkedAt)],
  ] : [];
  return (
    <section className="panel">
      <h3>
        {fa ? "سلامت اتصال اینستاگرام" : "Instagram connection health"}
      </h3>
      <Button onClick={check} disabled={checking}>
        {checking ? (fa ? "در حال بررسی…" : "Checking…") : fa ? "بررسی وضعیت" : "Run check"}
      </Button>
      <Confirm
        title={fa ? "فعال‌سازی دریافت رویدادها" : "Enable event subscription"}
        url={IG + "webhooks/subscribe"}
        onDone={() => void check()}
        caution={
          fa
            ? "با این انتخاب دریافت رویدادهای مجاز حساب متصل برای قوانین پاسخ فعال می‌شود."
            : "This subscribes the connected account's authorized events for reply rules."
        }
      />
      {error && <p role="alert">{error}</p>}
      {rows.length > 0 && (
        <dl role="status">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd><bdi>{value}</bdi></dd>
            </div>
          ))}
        </dl>
      )}
      {/^(failed|error)$/i.test(String(state?.lastDeliveryResult ?? "")) && (
        <Link className="text-link" href="/social?tab=campaigns">{fa ? "دیدن گزارش ارسال ناموفق" : "See the failed delivery log"}</Link>
      )}
    </section>
  );
}
function CompetitorAnalysis() {
  const { fa } = useSocial();
  const source = useData(API + "competitors");
  if (!source.data) return null;
  if (!source.data.enabled)
    return (
      <section className="panel">
        <h3>{fa ? "تحلیل الگوهای رقبا" : "Competitor pattern analysis"}</h3>
        <p className="crm-empty">
          {fa
            ? "این تحلیل به آمار تازهٔ رقبا نیاز دارد و منبع آن غیرفعال است؛ تا فعال شدن منبع، اجرا نمی‌شود و هزینه‌ای کسر نمی‌شود."
            : "This analysis needs fresh competitor metrics, and their data source is disabled; it cannot run, and nothing is charged, until the source is enabled."}
        </p>
      </section>
    );
  return (
    <>
      <PaidResult
        title={fa ? "تحلیل الگوهای رقبا" : "Competitor pattern analysis"}
        feature="social.competitors"
        url={API + "competitors/analyze"}
        fields={[]}
        resultKey="analysis"
      />
      <section className="panel">
        <Form
          title={
            fa
              ? "رد پیشنهاد و ثبت دلیل در هویت برند"
              : "Reject suggestion and record the reason"
          }
          url={API + "competitors/reject"}
          fields={[f("reason", "دلیل رد", "Reason", "textarea")]}
          onDone={() => {}}
        />
      </section>
    </>
  );
}
const PROFILE_FAILED: [string, string] = ["اطلاعات پروفایل از اینستاگرام دریافت نشد: ", "Couldn't load the profile from Instagram: "];
function AccountCard({ data, reload }: { data: Row; reload: () => void }) {
  const { fa, lang } = useSocial();
  const locale = fa ? "fa-IR" : lang;
  const count = (v: unknown) => (typeof v === "number" ? v.toLocaleString(locale) : "—");
  const day = (v: unknown) => (v ? new Date(String(v)).toLocaleDateString(locale) : "—");
  if (!data.connected)
    return (
      <div className="domain-toolbar">
        <strong>{fa ? "حساب متصل نیست" : "No connected account"}</strong>
        <a className="btn primary" href={IG + "connect"}>
          {fa ? "اتصال اینستاگرام" : "Connect Instagram"}
        </a>
      </div>
    );
  const profile = (data.profile ?? null) as Row | null;
  const picture = profile?.profilePictureUrl ? IG + "media-proxy?url=" + enc(String(profile.profilePictureUrl)) : null;
  const expiry = data.tokenExpiry ? new Date(String(data.tokenExpiry)).getTime() : null;
  const expiring = expiry != null && expiry - Date.now() < 7 * 864e5;
  const reconnect = (
    <a className="text-link" href={IG + "connect"}>
      {fa ? "اتصال دوباره" : "Reconnect"}
    </a>
  );
  return (
    <div className="ig-account">
      {picture ? <img className="ig-avatar" src={picture} alt="" width={56} height={56} /> : <span className="ig-avatar" aria-hidden="true" />}
      <div className="ig-account-body">
        <strong>
          {profile?.name ? String(profile.name) + " " : ""}
          <bdi>@{String(profile?.username ?? data.igUsername ?? "")}</bdi>
        </strong>
        {!!profile?.biography && <p className="ig-bio">{String(profile.biography)}</p>}
        <dl className="ig-counts">
          <div><dt>{fa ? "دنبال‌کننده" : "Followers"}</dt><dd>{count(profile?.followersCount)}</dd></div>
          <div><dt>{fa ? "دنبال‌شونده" : "Following"}</dt><dd>{count(profile?.followsCount)}</dd></div>
          <div><dt>{fa ? "پست" : "Posts"}</dt><dd>{count(profile?.mediaCount)}</dd></div>
        </dl>
        <p className="muted">
          {fa ? "اتصال از " : "Connected since "}{day(data.connectedAt)} · {fa ? "اعتبار دسترسی تا " : "Access valid until "}{day(data.tokenExpiry)}
        </p>
        {!!data.profileError && (
          <p role="alert">{PROFILE_FAILED[fa ? 0 : 1]}{String(data.profileError)} {reconnect}</p>
        )}
        {expiring && !data.profileError && (
          <p role="alert">{fa ? "اعتبار دسترسی به‌زودی تمام می‌شود. " : "Access expires soon. "}{reconnect}</p>
        )}
        <p role="status" className="muted">
          {fa ? "به‌روزشده: " : "Updated: "}
          {data.checkedAt ? new Date(String(data.checkedAt)).toLocaleTimeString(locale) : "—"}
        </p>
      </div>
      <div className="domain-actions">
        <Button onClick={reload}>{fa ? "تازه‌سازی" : "Refresh"}</Button>
        <Confirm
          title={fa ? "قطع اتصال" : "Disconnect"}
          url={IG + "status"}
          method="DELETE"
          onDone={reload}
          caution={
            fa
              ? "قطع اتصال، قوانین، کمپین‌ها و صف مرتبط با این حساب را حذف می‌کند. حساب جدید این داده‌ها را به ارث نمی‌برد."
              : "Disconnecting removes this account's rules, campaigns and publishing queue. A new account will not inherit them."
          }
        />
      </div>
    </div>
  );
}
function Publishing() {
  const { fa } = useSocial();
  const state = useData(IG + "status?profile=1");
  return (
    <section className="panel">
      <Status {...state} />
      {state.data && (
        <>
          <AccountCard data={state.data} reload={state.reload} />
          {!state.data.canAutoPublish && (
            <p className="plan-notice">
              {fa
                ? "در پلن فعلی فقط انتشار دستی ممکن است: پست در صف می‌ماند و با «انتشار اکنون» منتشر می‌شود. انتشار خودکار در زمان تعیین‌شده در پلن‌های Pro و Team فعال است."
                : "Your current plan publishes manually only: posts wait in the queue until you choose “Publish now”. Automatic publishing at the set time comes with the Pro and Team plans."}{" "}
              <a className="text-link" href="/plans">{fa ? "دیدن پلن‌ها" : "See plans"}</a>
            </p>
          )}
          <Form
            title={fa ? "زمان‌بندی پست" : "Schedule post"}
            url={IG + "schedule"}
            fields={[
              f("caption", "کپشن", "Caption", "textarea"),
              f("hashtags", "هشتگ‌ها", "Hashtags", "text", undefined, true),
              f("imageUrl", "لینک تصویر", "Image URL", "url", undefined, true),
              f("videoUrl", "لینک ویدیو", "Video URL", "url", undefined, true),
              f("scheduledFor", "زمان انتشار", "Publish at", "datetime-local"),
              f(
                "mode",
                "روش انتشار",
                "Publishing mode",
                "select",
                state.data.canAutoPublish ? ["manual", "auto"] : ["manual"],
              ),
            ]}
            map={(d) => ({
              ...d,
              scheduledFor: new Date(String(d.scheduledFor)).toISOString(),
            })}
            onDone={state.reload}
            caution={
              state.data.canAutoPublish
                ? fa
                  ? "حالت خودکار، پست را در زمان انتخاب‌شده روی حساب متصل منتشر می‌کند."
                  : "Auto mode publishes to the connected account at the chosen time."
                : fa
                  ? "پست به صف دستی اضافه می‌شود و تا «انتشار اکنون» منتشر نمی‌شود."
                  : "The post joins the manual queue and is not published until you choose “Publish now”."
            }
          />
          <h3>{fa ? "صف انتشار" : "Publishing queue"}</h3>
          <Records
            empty={fa ? "هنوز پستی زمان‌بندی نشده است." : "No posts scheduled yet."}
            items={rows(state.data.posts)}
            columns={[
              f("caption", "متن", "Caption"),
              f("scheduledFor", "زمان", "Scheduled"),
              f("mode", "روش", "Mode"),
              f("status", "وضعیت", "Status"),
              f("errorMessage", "خطا", "Error"),
            ]}
            actions={(post) => (
              <>
                {post.status === "PENDING" && (
                  <Confirm
                    title={fa ? "لغو پست" : "Cancel post"}
                    url={IG + `schedule/${enc(String(post.id))}`}
                    method="DELETE"
                    onDone={state.reload}
                  />
                )}
                {post.status !== "PUBLISHED" &&
                  !!(post.imageUrl || post.videoUrl) &&
                  !!state.data?.connected && (
                    <Confirm
                      title={fa ? "انتشار اکنون" : "Publish now"}
                      url={IG + "publish"}
                      body={{ postId: post.id }}
                      onDone={state.reload}
                      caution={
                        fa
                          ? "این پست اکنون به‌صورت عمومی روی حساب متصل منتشر می‌شود."
                          : "This publishes the post publicly to the connected Instagram account now."
                      }
                    />
                  )}
              </>
            )}
          />
        </>
      )}
    </section>
  );
}
const BRAND_KEYS = ["pageType", "specialty", "audience", "tone", "positioning", "avoidTopics"];
function Brand() {
  const { fa } = useSocial();
  const state = useData(API + "brand-profile");
  const profile = (state.data?.profile ?? {}) as Row;
  const pillars = socialPillars(profile.contentPillars);
  return (
    <section className="panel">
      <Status {...state} />
      {state.data && (
        <>
          <Form
            title={fa ? "ویرایش هویت برند" : "Edit brand profile"}
            url={API + "brand-profile"}
            initial={{ ...profile, contentPillars: pillars.join("\n") }}
            fields={[
              f("pageType", "نوع صفحه", "Page type"),
              f("specialty", "تخصص", "Specialty", "textarea", undefined, true),
              f("audience", "مخاطب", "Audience", "textarea", undefined, true),
              f("tone", "لحن", "Tone", "text", undefined, true),
              f(
                "contentPillars",
                "ستون‌های محتوا؛ هر خط یک مورد",
                "Content pillars; one per line",
                "textarea",
                undefined,
                true,
              ),
              f(
                "avoidTopics",
                "موضوعات ممنوع",
                "Topics to avoid",
                "textarea",
                undefined,
                true,
              ),
              f(
                "positioning",
                "جایگاه برند",
                "Positioning",
                "textarea",
                undefined,
                true,
              ),
            ]}
            map={(d) => ({
              ...d,
              contentPillars: String(d.contentPillars ?? "")
                .split("\n")
                .filter(Boolean),
            })}
            onDone={state.reload}
          />
          {!BRAND_KEYS.some((k) => !!profile[k]) && !pillars.length ? (
            <p className="crm-empty">
              {fa
                ? "هنوز هویت برند ثبت نشده است. با «ویرایش هویت برند» نوع صفحه، مخاطب و لحن را بنویسید تا محتوای تولیدشده با صدای برند شما باشد."
                : "No brand profile yet. Use “Edit brand profile” to set your page type, audience and tone, so generated content speaks in your brand's voice."}
            </p>
          ) : (
          <Records
            items={[profile]}
            columns={[
              f("pageType", "نوع صفحه", "Page type"),
              f("audience", "مخاطب", "Audience"),
              f("tone", "لحن", "Tone"),
              f("positioning", "جایگاه", "Positioning"),
            ]}
          />
          )}
        </>
      )}
    </section>
  );
}
function PaidResult({
  title,
  feature,
  url,
  fields,
  map,
  resultKey,
  after,
}: {
  title: string;
  feature: string;
  url: string;
  fields: Field[];
  map?: (d: Row) => Row;
  resultKey: string;
  /** Next step offered under a finished result. */
  after?: (result: string) => React.ReactNode;
}) {
  const { fa } = useSocial();
  const costs = useData("/api/credits/costs");
  const rates = costs.data?.costs as Row | undefined;
  const rate = rates?.["tool_" + feature.replace(/[.-]/g, "_")] ?? rates?.tool;
  const [result, setResult] = useState("");
  return (
    <section className="panel">
      <h3>{title}</h3>
      <Status {...costs} />
      {typeof rate === "number" && (
        <>
          <p>
            {rate}{" "}
            {fa
              ? "کردیت؛ خروجی پیش‌نویس است و خودکار منتشر نمی‌شود."
              : "credits; the output is a draft and is not published automatically."}
          </p>
          <Form
            title={fa ? "تولید با این هزینه" : "Generate at this cost"}
            fields={fields}
            url={url}
            map={map}
            onDone={(d) => setResult(socialDraft(d, resultKey))}
            caution={
              fa
                ? "با ارسال، عملیات هوش مصنوعی با هزینهٔ نمایش‌داده‌شده اجرا می‌شود."
                : "Submitting runs AI at the displayed credit cost."
            }
          />
        </>
      )}
      {result && (
        <div
          className="panel"
          aria-live="polite"
          style={{ whiteSpace: "pre-wrap" }}
        >
          {result}
        </div>
      )}
      {result && after?.(result)}
    </section>
  );
}
/** Hands a generated draft to the publishing queue; nothing is published from here. */
function ScheduleDraft({ caption }: { caption: string }) {
  const { fa } = useSocial();
  return (
    <Form
      title={fa ? "زمان‌بندی این پیش‌نویس" : "Schedule this draft"}
      url={IG + "schedule"}
      fields={[
        f("caption", "کپشن", "Caption", "textarea"),
        f("hashtags", "هشتگ‌ها", "Hashtags", "text", undefined, true),
        f("imageUrl", "لینک تصویر", "Image URL", "url", undefined, true),
        f("scheduledFor", "زمان انتشار", "Publish at", "datetime-local"),
      ]}
      initial={{ caption: caption.slice(0, 2200) }}
      map={(d) => ({ ...d, mode: "manual", scheduledFor: new Date(String(d.scheduledFor)).toISOString() })}
      onDone={() => {}}
      caution={
        fa
          ? "پیش‌نویس به صف انتشار در «حساب و انتشار» اضافه می‌شود؛ اینجا چیزی منتشر نمی‌شود."
          : "The draft joins the publishing queue under “Account & publishing”; nothing is published from here."
      }
    />
  );
}
function Studio() {
  const { lang, fa } = useSocial();
  return (
    <PaidResult
      title={fa ? "استودیوی محتوای اینستاگرام" : "Instagram content studio"}
      feature="social.generate"
      url={IG + "studio"}
      resultKey="content"
      after={(result) => <ScheduleDraft caption={result} />}
      fields={[
        f("task", "نوع خروجی", "Output type", "select", [
          "caption",
          "hooks",
          "carousel",
          "calendar",
          "hashtags",
          "humanize",
          "profile",
        ]),
        f("brief", "موضوع و توضیحات", "Brief", "textarea"),
      ]}
      map={(d) => ({ ...d, language: lang })}
    />
  );
}
function AnalyticsSummary({ data }: { data: Row }) {
  const { fa, lang } = useSocial();
  const current = (data.current ?? null) as Row | null;
  const analysis = (data.analysis ?? null) as Row | null;
  const locale = fa ? "fa-IR" : lang;
  const count = (v: unknown) => (typeof v === "number" ? v.toLocaleString(locale) : "—");
  const pct = (v: unknown) => (typeof v === "number" ? v.toLocaleString(locale, { maximumFractionDigits: 1 }) + "٪" : "—");
  // Follower change over the tracked days. (analysis.growthRatePct compares the last week's gain with the
  // weeks before it — not the follower growth — so it is no longer shown under that name.)
  const delta = typeof analysis?.followerDelta === "number" ? analysis.followerDelta : null;
  const days = typeof analysis?.daysTracked === "number" ? analysis.daysTracked : 0;
  // LRM keeps the sign in front of the number in right-to-left text.
  const signed = delta === null ? "—" : "\u200E" + (delta > 0 ? "+" : "") + delta.toLocaleString(locale);
  const tiles: [string, string, string?][] = [
    [fa ? "دنبال‌کننده" : "Followers", count(current?.followersCount)],
    [fa ? "پست" : "Posts", count(current?.mediaCount)],
    [fa ? "تغییر دنبال‌کننده" : "Follower change", days > 0 ? signed : "—",
      days > 0 ? (fa ? `در ${days.toLocaleString(locale)} روز ثبت‌شده` : `over ${days} tracked days`) : (fa ? "بعد از دو روز ثبت نمایش داده می‌شود" : "Shown after two recorded days")],
    [fa ? "نرخ تعامل" : "Engagement rate", pct(analysis?.engagementRatePct), fa ? "میانگین پست‌هایی که بازدید دارند" : "Average of posts with reach"],
  ];
  return (
    <div className="stats-grid">
      {tiles.map(([label, value, note]) => (
        <div className="panel stat" key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
          {note && <small className="stat-note">{note}</small>}
        </div>
      ))}
    </div>
  );
}
function Analytics({ report }: { report: boolean }) {
  const { fa, lang } = useSocial();
  const state = useData(IG + "analytics");
  return (
    <>
      <section className="panel">
        <Status {...state} />
        {state.data && (
          <>
            <Button onClick={state.reload}>
              {fa ? "تازه‌سازی آمار" : "Refresh analytics"}
            </Button>
            <AnalyticsSummary data={state.data} />
            <h3>{fa ? "روند دنبال‌کننده" : "Follower trend"}</h3>
            {rows(state.data.trend).filter((t) => typeof t.followersCount === "number").length > 1 && (
              <div className="seo-viz social-trend"><LineChart
                labels={rows(state.data.trend).map((t) => new Date(String(t.date)).toLocaleDateString(fa ? "fa-IR" : lang))}
                series={[{ label: fa ? "دنبال‌کننده" : "Followers", color: "var(--viz-1)", values: rows(state.data.trend).map((t) => (typeof t.followersCount === "number" ? t.followersCount : null)) }]}
              /></div>
            )}
            {rows(state.data.trend).filter((t) => typeof t.followersCount === "number").length <= 1 && <Records
              empty={fa ? "روند هر روز یک بار ثبت می‌شود؛ هنوز ثبتی برای این حساب نیست." : "The trend is recorded once a day; nothing is recorded for this account yet."}
              items={rows(state.data.trend)}
              columns={[
                f("date", "تاریخ", "Date"),
                f("followersCount", "دنبال‌کننده", "Followers"),
                f("mediaCount", "پست‌ها", "Posts"),
              ]}
            />}
            <h3>{fa ? "آخرین پست‌ها" : "Latest posts"}</h3>
            {!!state.data.mediaError && (
              <p role="alert">{String(state.data.mediaError)}</p>
            )}
            <Records
              empty={state.data.mediaError ? (fa ? "پست‌ها دریافت نشدند." : "Posts could not be loaded.") : fa ? "این حساب هنوز پستی ندارد." : "This account has no posts yet."}
              items={rows(state.data.recentMedia)}
              columns={[
                f("caption", "پست", "Post"),
                f("mediaType", "نوع", "Type"),
                f("views", "بازدید", "Views"),
                f("likeCount", "پسند", "Likes"),
                f("commentsCount", "کامنت", "Comments"),
              ]}
            />
          </>
        )}
      </section>
      {report && (
        <PaidResult
          title={
            fa ? "گزارش رشد از آمار واقعی" : "Growth report from actual metrics"
          }
          feature="social.ig-report"
          url={IG + "analytics/report"}
          fields={[]}
          map={() => ({ language: lang === "fa" ? "fa" : "en" })}
          resultKey="report"
        />
      )}
    </>
  );
}
/** Messages arrive only through Meta's webhook, so an empty inbox can mean events are off; say which. */
function InboxSync() {
  const { fa, lang } = useSocial();
  const health = useData(IG + "webhooks/subscribe");
  if (health.error) return <p role="alert">{fa ? "وضعیت دریافت پیام بررسی نشد: " : "Could not check message delivery: "}{health.error}</p>;
  if (!health.data) return <p role="status">{fa ? "در حال بررسی دریافت پیام…" : "Checking message delivery…"}</p>;
  const last = health.data.lastEventAt ? new Date(String(health.data.lastEventAt)).toLocaleString(fa ? "fa-IR" : lang) : null;
  const off = health.data.subscriptionChecked && !health.data.subscribed;
  const stale = !last || Date.now() - new Date(String(health.data.lastEventAt)).getTime() > 7 * 864e5;
  return (
    <p role={off || !health.data.tokenValid ? "alert" : "status"} className={off || stale ? "plan-notice" : "muted"}>
      {!health.data.tokenValid
        ? fa ? "دسترسی به حساب اینستاگرام معتبر نیست؛ پیام تازه‌ای دریافت نمی‌شود. حساب را دوباره وصل کنید." : "Access to the Instagram account is not valid, so no new messages arrive. Reconnect the account."
        : off
          ? fa ? "دریافت رویدادهای اینستاگرام فعال نیست، پس پیام تازه‌ای اینجا نمی‌آید. در «اتصال و وب‌هوک» آن را فعال کنید." : "Instagram event delivery is off, so no new messages arrive here. Enable it under “Connection & webhooks”."
          : null}{" "}
      {fa ? "آخرین رویداد دریافتی: " : "Last event received: "}
      {last ?? (fa ? "هیچ" : "none")}
    </p>
  );
}
function Messages() {
  const { fa } = useSocial();
  const state = useData(IG + "inbox");
  return (
    <section className="panel">
      <Status {...state} />
      <Button onClick={state.reload}>{fa ? "تازه‌سازی" : "Refresh"}</Button>
      <InboxSync />
      {state.data && <SocialInbox fa={fa} threads={(state.data.threads ?? []) as React.ComponentProps<typeof SocialInbox>["threads"]} reply={(id) => <Reply key={id} recipient={id} onDone={state.reload} />} />}
    </section>
  );
}
function Direct() {
  const { fa } = useSocial();
  const state = useData(IG + "direct-rules");
  const delivery = [
    f(
      "followGateEnabled",
      "شرط دنبال‌کردن",
      "Follow gate",
      "checkbox",
      undefined,
      true,
    ),
    f(
      "typingIndicatorEnabled",
      "نمایش تایپ",
      "Typing indicator",
      "checkbox",
      undefined,
      true,
    ),
    f(
      "delayMinSeconds",
      "حداقل تأخیر ۰ تا ۵ ثانیه",
      "Minimum delay, 0–5 seconds",
      "number",
    ),
    f(
      "delayMaxSeconds",
      "حداکثر تأخیر ۰ تا ۵ ثانیه",
      "Maximum delay, 0–5 seconds",
      "number",
    ),
  ];
  return (
    <section className="panel">
      <Status {...state} />
      {state.data && (
        <>
          <Button onClick={state.reload}>{fa ? "تازه‌سازی" : "Refresh"}</Button>
          <Form
            title={fa ? "قانون پاسخ جدید" : "New reply rule"}
            url={IG + "direct-rules"}
            fields={[
              f("name", "نام", "Name"),
              f("triggerType", "نوع محرک", "Trigger type", "select", [
                "keyword",
                "all_messages",
                "ai_fallback",
              ]),
              f(
                "keywords",
                "کلمات کلیدی با ویرگول",
                "Comma-separated keywords",
                "text",
                undefined,
                true,
              ),
              f("response", "پاسخ", "Response", "textarea"),
              ...delivery,
            ]}
            initial={{ delayMinSeconds: 0, delayMaxSeconds: 0 }}
            onDone={state.reload}
            caution={
              fa
                ? "این قانون پس از ذخیره می‌تواند به پیام‌های ورودی حساب متصل پاسخ بدهد."
                : "Once saved this rule can reply to incoming messages on the connected account."
            }
          />
          <Records
            items={rows(state.data.rules)}
            columns={[
              f("name", "نام", "Name"),
              f("keywords", "کلمات", "Keywords"),
              f("response", "پاسخ", "Response"),
              f("isActive", "فعال", "Active"),
            ]}
            actions={(r) => (
              <>
                <Confirm
                  title={
                    r.isActive
                      ? fa
                        ? "توقف"
                        : "Pause"
                      : fa
                        ? "فعال‌سازی"
                        : "Enable"
                  }
                  url={IG + `direct-rules/${enc(String(r.id))}`}
                  method="PATCH"
                  body={{ isActive: !r.isActive }}
                  onDone={state.reload}
                />
                <Form
                  title={fa ? "ویرایش" : "Edit"}
                  url={IG + `direct-rules/${enc(String(r.id))}`}
                  method="PATCH"
                  fields={[
                    f("name", "نام", "Name"),
                    f("response", "پاسخ", "Response", "textarea"),
                    ...delivery,
                  ]}
                  initial={r}
                  onDone={state.reload}
                />
                <Confirm
                  title={fa ? "حذف قانون" : "Delete rule"}
                  url={IG + `direct-rules/${enc(String(r.id))}`}
                  method="DELETE"
                  onDone={state.reload}
                />
              </>
            )}
          />
        </>
      )}
    </section>
  );
}
function Reply({
  recipient,
  onDone,
}: {
  recipient: string;
  onDone: () => void;
}) {
  const { fa } = useSocial();
  const pending = useRef<{ text: string; id: string } | null>(null);
  return (
    <Form
      title={fa ? "پاسخ به این مخاطب" : "Reply to this sender"}
      url={IG + "inbox/reply"}
      fields={[f("text", "متن پاسخ", "Reply text", "textarea")]}
      map={(d) => {
        const text = String(d.text);
        if (!pending.current || pending.current.text !== text)
          pending.current = { text, id: crypto.randomUUID() };
        return { text, recipientId: recipient, requestId: pending.current.id };
      }}
      onDone={() => {
        pending.current = null;
        onDone();
      }}
      caution={
        fa
          ? "این پاسخ به مخاطب نشان‌داده‌شده در اینستاگرام ارسال می‌شود. در صورت نامشخص بودن نتیجه، پیش از ارسال دوباره تاریخچه را بررسی کنید."
          : "This sends to the displayed Instagram sender. If the result is uncertain, check history before resending."
      }
    />
  );
}
function CampaignAnalyticsModal({
  id,
  name,
  onClose,
}: {
  id: string;
  name: string;
  onClose: () => void;
}) {
  const { fa } = useSocial();
  const [range, setRange] = useState<"7d" | "30d" | "90d" | "all">("all");
  const state = useData(IG + `campaigns/${enc(id)}/analytics?range=${range}`);
  const metrics = (state.data?.metrics ?? null) as Record<string, number | null> | null;
  const campaign = (state.data?.campaign ?? null) as Row | null;
  const fmt = (v: number | null | undefined) =>
    v == null ? "—" : v.toLocaleString(fa ? "fa-IR" : "en-US");
  const fmtPct = (v: number | null | undefined) =>
    v == null ? "—" : `${v.toLocaleString(fa ? "fa-IR" : "en-US")}%`;
  const fmtTime = (v: unknown) =>
    v
      ? new Date(String(v)).toLocaleString(fa ? "fa-IR" : "en-GB", {
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "—";
  const activity = rows(state.data?.recentActivity).map((l) => ({
    ...l,
    createdAt: fmtTime(l.createdAt),
    username: l.commenterUsername ? "@" + String(l.commenterUsername) : "—",
    commentText: l.commentText ? String(l.commentText) : "—",
    dm: dmStatus(l.status, fa),
    publicReply: publicStatus(l.publicReplyStatus, fa),
    note:
      [
        l.error ? deliveryReason(l.error, fa) : "",
        l.publicReplyError
          ? (fa ? "پاسخ عمومی: " : "Public reply: ") +
            deliveryReason(l.publicReplyError, fa)
          : "",
      ]
        .filter(Boolean)
        .join(" · ") || "—",
  }));
  const errors = rows(state.data?.errorLogs).map((l) => ({
    ...l,
    createdAt: fmtTime(l.createdAt),
    username: l.commenterUsername ? "@" + String(l.commenterUsername) : "—",
    note:
      [
        l.error ? deliveryReason(l.error, fa) : "",
        l.publicReplyError ? deliveryReason(l.publicReplyError, fa) : "",
      ]
        .filter(Boolean)
        .join(" · ") || "—",
  }));
  const kpis: Array<[string, string, string]> = metrics
    ? [
        [fa ? "کل کامنت‌های دریافتی" : "Received comments", fmt(metrics.totalReceivedComments), ""],
        [fa ? "کامنت‌های مطابق" : "Matching comments", fmt(metrics.matchingComments), "tone-orange"],
        [fa ? "کاربران یکتای مطابق" : "Unique matched users", fmt(metrics.uniqueMatchedUsers), ""],
        [fa ? "دایرکت تأییدشده توسط متا" : "Meta-accepted DMs", fmt(metrics.privateRepliesAccepted), "tone-orange"],
        [fa ? "پاسخ عمومی ارسالی" : "Public replies sent", fmt(metrics.publicRepliesSent), ""],
        [fa ? "کلیک انسانی لینک" : "Unique human clicks", fmt(metrics.humanLinkClicks), "tone-orange"],
        [fa ? "ثبت‌نام سایت" : "Website registrations", fmt(metrics.registrations), ""],
        [fa ? "کاربران فعال‌شده" : "Activated users", fmt(metrics.activatedUsers), ""],
        [fa ? "تبدیل به پرداخت" : "Paid conversions", fmt(metrics.paidConversions), "tone-orange"],
        [
          fa ? "درآمد منتسب (تومان)" : "Attributed revenue (Toman)",
          fmt(metrics.attributedRevenueToman),
          "",
        ],
        [fa ? "تکراریِ مسدودشده" : "Duplicates prevented", fmt(metrics.duplicatesPrevented), ""],
        [fa ? "ارسال ناموفق" : "Failed messages", fmt(metrics.failedMessages), metrics.failedMessages ? "tone-red" : ""],
      ]
    : [];
  const ranges: Array<["7d" | "30d" | "90d" | "all", string, string]> = [
    ["7d", "۷ روز", "7d"],
    ["30d", "۳۰ روز", "30d"],
    ["90d", "۹۰ روز", "90d"],
    ["all", "همه", "All"],
  ];
  return (
    <Modal
      title={(fa ? "تحلیل کمپین: " : "Campaign analytics: ") + name}
      onClose={onClose}
    >
      <div className="ig-camp-modal-body">
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {ranges.map(([key, faLbl, enLbl]) => (
              <Button
                key={key}
                variant={range === key ? "primary" : undefined}
                onClick={() => setRange(key)}
              >
                {fa ? faLbl : enLbl}
              </Button>
            ))}
          </div>
          {campaign && (
            <span style={{ fontSize: 13, opacity: 0.85 }}>
              {campaign.isActive
                ? fa
                  ? "وضعیت: فعال"
                  : "Status: Active"
                : fa
                  ? "وضعیت: پیش‌نویس / متوقف"
                  : "Status: Draft / Paused"}
              {campaign.postId ? ` · Reel: ${String(campaign.postId)}` : ""}
              {campaign.utmCampaign ? ` · UTM: ${String(campaign.utmCampaign)}` : ""}
            </span>
          )}
        </div>
        <Status {...state} />
        {metrics && (
          <>
            <div className="v2-kpis">
              {kpis.map(([label, value, tone]) => (
                <div key={label} className={`v2-kpi ${tone}`}>
                  <div className="v2-kpi-head">
                    <span>{label}</span>
                  </div>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
            <dl className="follow-funnel">
              <div>
                <dt>{fa ? "نرخ کلیک (CTR)" : "Click-through rate (CTR)"}</dt>
                <dd>{fmtPct(metrics.ctrPct)}</dd>
              </div>
              <div>
                <dt>{fa ? "نرخ تبدیل به ثبت‌نام" : "Registration rate"}</dt>
                <dd>{fmtPct(metrics.registrationRatePct)}</dd>
              </div>
              <div>
                <dt>{fa ? "نرخ تبدیل به پرداخت" : "Paid conversion rate"}</dt>
                <dd>{fmtPct(metrics.paidConversionRatePct)}</dd>
              </div>
              <div>
                <dt>{fa ? "خارج از بازه ۷ روزه" : "Outside 7-day window"}</dt>
                <dd>{fmt(metrics.outsideWindowSkipped)}</dd>
              </div>
            </dl>
            <p className="plan-notice" style={{ fontSize: 12 }}>
              {fa
                ? "تمامی اعداد مستقیماً از دیتابیس تولید خوانده می‌شوند. وضعیت تحویل/خوانده‌شدن فراتر از تأیید رسمی متا نمایش داده نمی‌شود."
                : "All numbers come directly from the production database. Read/delivery metrics beyond Meta API acceptance are not fabricated."}
            </p>
            <div>
              <h4 style={{ margin: "0 0 8px" }}>
                {fa ? "فعالیت‌های اخیر اتوماسیون" : "Recent automation activity"}
              </h4>
              <Records
                items={activity}
                empty={
                  fa
                    ? "هنوز رویدادی برای این کمپین ثبت نشده است."
                    : "No automation events recorded yet."
                }
                columns={[
                  f("username", "کاربر", "User"),
                  f("commentText", "کامنت", "Comment"),
                  f("dm", "وضعیت دایرکت", "DM status"),
                  f("publicReply", "پاسخ عمومی", "Public reply"),
                  f("note", "توضیح", "Note"),
                  f("createdAt", "زمان", "Time"),
                ]}
              />
            </div>
            {errors.length > 0 && (
              <div>
                <h4 style={{ margin: "0 0 8px" }}>
                  {fa ? "لاگ خطاها" : "Error logs"}
                </h4>
                <Records
                  items={errors}
                  columns={[
                    f("username", "کاربر", "User"),
                    f("note", "علت خطا", "Error detail"),
                    f("createdAt", "زمان", "Time"),
                  ]}
                />
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
function Campaigns() {
  const { fa } = useSocial();
  const state = useData(IG + "campaigns");
  const [logs, setLogs] = useState<Row[] | null>(null),
    [follow, setFollow] = useState<FollowFunnel | null>(null),
    [analyticsFor, setAnalyticsFor] = useState<{ id: string; name: string } | null>(null),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState<"all" | "active" | "paused">("all"),
    [error, setError] = useState("");
  const fields = [
    f(
      "linksText",
      "حداکثر دو لینک؛ هر خط: عنوان | آدرس",
      "Up to two links; one label | URL per line",
      "textarea",
      undefined,
      true,
    ),
    f("name", "نام کمپین", "Campaign name"),
    f("keyword", "کلمهٔ محرک", "Trigger keyword"),
    f("dmMessage", "پیام دایرکت", "Direct message", "textarea"),
    f(
      "publicReplyMessage",
      "پاسخ عمومی (چند پیام را با || جدا کنید)",
      "Public reply (separate variations with ||)",
      "textarea",
      undefined,
      true,
    ),
    f(
      "postId",
      "شناسه پست؛ خالی برای همه",
      "Post ID; empty for all",
      "text",
      undefined,
      true,
    ),
    f(
      "followGateEnabled",
      "شرط دنبال‌کردن",
      "Follow gate",
      "checkbox",
      undefined,
      true,
    ),
    f(
      "followGatePrompt",
      "متن شرط دنبال‌کردن",
      "Follow-gate prompt",
      "textarea",
      undefined,
      true,
    ),
  ];
  const allItems = state.data ? rows(state.data.campaigns) : [];
  const activeCount = allItems.filter((c) => !!c.isActive).length;
  const q = query.trim().toLowerCase();
  const visibleItems = allItems.filter((c) => {
    if (filter === "active" && !c.isActive) return false;
    if (filter === "paused" && c.isActive) return false;
    if (!q) return true;
    const hay = `${c.name ?? ""} ${c.keyword ?? ""} ${c.postId ?? ""} ${c.dmMessage ?? ""}`.toLowerCase();
    return hay.includes(q);
  });
  const parseKeywords = (raw: unknown) =>
    String(raw ?? "")
      .split(/[,،]/)
      .map((s) => s.trim())
      .filter(Boolean);
  const parseReplyCount = (raw: unknown) =>
    String(raw ?? "")
      .split("||")
      .map((s) => s.trim())
      .filter(Boolean).length;
  const fmtNum = (v: unknown) => (Number(v) || 0).toLocaleString(fa ? "fa-IR" : "en-US");
  return (
    <section className="panel">
      <div className="ig-camp-toolbar">
        <div className="ig-camp-title">
          <h3>{fa ? "کمپین‌های کامنت به دایرکت" : "Comment-to-DM campaigns"}</h3>
          {state.data && (
            <span className="ig-camp-count">
              {fa
                ? `${fmtNum(allItems.length)} کمپین · ${fmtNum(activeCount)} فعال`
                : `${fmtNum(allItems.length)} campaigns · ${fmtNum(activeCount)} active`}
            </span>
          )}
        </div>
        <div className="ig-camp-controls">
          <input
            type="search"
            className="ig-camp-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={fa ? "جستجو در نام، کلیدواژه یا ریلز..." : "Search name, keyword or Reel..."}
            aria-label={fa ? "جستجوی کمپین" : "Search campaigns"}
          />
          <div className="ig-camp-filters" role="group" aria-label={fa ? "فیلتر وضعیت" : "Status filter"}>
            {(
              [
                ["all", "همه", "All"],
                ["active", "فعال", "Active"],
                ["paused", "متوقف", "Paused"],
              ] as const
            ).map(([k, faLbl, enLbl]) => (
              <button
                key={k}
                type="button"
                className={filter === k ? "on" : undefined}
                onClick={() => setFilter(k)}
              >
                {fa ? faLbl : enLbl}
              </button>
            ))}
          </div>
          <Form
            title={fa ? "+ کمپین جدید" : "+ New campaign"}
            url={IG + "campaigns"}
            fields={fields}
            map={(d) => {
              const { linksText, ...rest } = d;
              return { ...rest, links: campaignLinks(String(linksText ?? "")) };
            }}
            onDone={state.reload}
            caution={
              fa
                ? "کمپین می‌تواند در پاسخ به کامنت‌ها پیام ارسال کند؛ متن و محدودهٔ پست‌ها را بررسی کنید."
                : "Campaigns can send replies to comments. Review the message and post scope."
            }
          />
        </div>
      </div>
      <Status {...state} />
      {error && <p role="alert" className="plan-notice">{error}</p>}
      {state.data && !visibleItems.length && (
        <p className="crm-empty">
          {allItems.length
            ? fa
              ? "کمپینی با این فیلتر پیدا نشد."
              : "No campaigns match your filter."
            : fa
              ? "هنوز کمپینی ثبت نشده است."
              : "No campaigns yet."}
        </p>
      )}
      {state.data && visibleItems.length > 0 && (
        <div className="ig-camp-list">
          {visibleItems.map((r) => {
            const kws = parseKeywords(r.keyword);
            const shownKws = kws.slice(0, 6);
            const extraKws = Math.max(0, kws.length - shownKws.length);
            const replyCount = parseReplyCount(r.publicReplyMessage);
            const postId = r.postId ? String(r.postId).trim() : "";
            const title = String(r.name ?? "").trim() || (fa ? "کمپین بدون نام" : "Untitled campaign");
            const active = !!r.isActive;
            return (
              <article
                key={String(r.id)}
                className={`ig-camp-card${postId ? " is-scoped" : ""}${active ? "" : " is-paused"}`}
              >
                <div className="ig-camp-head">
                  <div className="ig-camp-name-wrap">
                    <h4 className="ig-camp-name">{title}</h4>
                    {postId ? (
                      <span className="ig-pill reel">
                        {fa ? `ریلز: ${postId}` : `Reel: ${postId}`}
                      </span>
                    ) : (
                      <span className="ig-pill">
                        {fa ? "همه پست‌ها" : "All posts"}
                      </span>
                    )}
                  </div>
                  <div className="ig-camp-badges">
                    <span className="ig-pill">
                      {fa
                        ? `${fmtNum(r.triggerCount)} اجرا`
                        : `${fmtNum(r.triggerCount)} runs`}
                    </span>
                    <span className={`ig-pill ${active ? "live" : "paused"}`}>
                      {active
                        ? fa
                          ? "فعال"
                          : "Active"
                        : fa
                          ? "پیش‌نویس / متوقف"
                          : "Draft / Paused"}
                    </span>
                  </div>
                </div>
                {shownKws.length > 0 && (
                  <div className="ig-camp-keywords">
                    <span className="ig-camp-kw-label">
                      {fa ? "کلیدواژه‌ها:" : "Keywords:"}
                    </span>
                    {shownKws.map((kw, i) => (
                      <span key={`${kw}-${i}`} className="ig-chip">
                        {kw}
                      </span>
                    ))}
                    {extraKws > 0 && (
                      <span className="ig-chip more">
                        {fa ? `+${fmtNum(extraKws)} دیگر` : `+${fmtNum(extraKws)} more`}
                      </span>
                    )}
                  </div>
                )}
                <div className="ig-camp-msg">
                  <p>{String(r.dmMessage ?? "—")}</p>
                  <div className="ig-camp-meta">
                    <span>
                      {replyCount > 1
                        ? fa
                          ? `${fmtNum(replyCount)} پاسخ عمومی چرخشی`
                          : `${fmtNum(replyCount)} rotated public replies`
                        : replyCount === 1
                          ? fa
                            ? "۱ پاسخ عمومی"
                            : "1 public reply"
                          : fa
                            ? "بدون پاسخ عمومی"
                            : "No public reply"}
                    </span>
                    {!!r.followGateEnabled && (
                      <span>{fa ? "شرط فالو فعال" : "Follow gate on"}</span>
                    )}
                  </div>
                </div>
                <div className="ig-camp-actions">
                  <Button
                    className="ig-camp-analytics-btn"
                    onClick={() =>
                      setAnalyticsFor({
                        id: String(r.id),
                        name: title,
                      })
                    }
                  >
                    {fa ? "تحلیل و قیف تبدیل" : "Analytics & funnel"}
                  </Button>
                  <Button
                    onClick={async () => {
                      try {
                        const d = await request(
                          IG + `campaigns/${enc(String(r.id))}/logs`,
                        );
                        setFollow((d.follow as FollowFunnel | null) ?? null);
                        setLogs(
                          rows(d.logs).map((l) => ({
                            ...l,
                            createdAt: l.createdAt
                              ? new Date(String(l.createdAt)).toLocaleString(
                                  fa ? "fa-IR" : "en-GB",
                                  { dateStyle: "medium", timeStyle: "short" },
                                )
                              : "—",
                            username: l.username ? "@" + String(l.username) : "—",
                            dm: campaignDmStatus(l, fa),
                            publicReply: publicStatus(l.publicReplyStatus, fa),
                            commentText: l.commentText
                              ? String(l.commentText)
                              : fa
                                ? "(متن کامنت ثبت نشد)"
                                : "(comment text not recorded)",
                            note:
                              [
                                deliveryReason(l.errorMessage, fa),
                                l.publicReplyError
                                  ? (fa ? "پاسخ عمومی: " : "Public reply: ") +
                                    deliveryReason(l.publicReplyError, fa)
                                  : "",
                              ]
                                .filter(Boolean)
                                .join(" · ") || "—",
                          })),
                        );
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  >
                    {fa ? "گزارش ارسال" : "Delivery log"}
                  </Button>
                  <Form
                    title={fa ? "ویرایش" : "Edit"}
                    url={IG + `campaigns/${enc(String(r.id))}`}
                    method="PATCH"
                    fields={fields}
                    initial={{
                      ...r,
                      linksText: (() => {
                        try {
                          return rows(JSON.parse(String(r.links ?? "[]")))
                            .map((l) => `${l.label} | ${l.url}`)
                            .join("\n");
                        } catch {
                          return "";
                        }
                      })(),
                    }}
                    map={(d) => {
                      const { linksText, ...rest } = d;
                      return {
                        ...rest,
                        links: campaignLinks(String(linksText ?? "")),
                      };
                    }}
                    onDone={state.reload}
                  />
                  <Confirm
                    title={
                      active
                        ? fa
                          ? "توقف"
                          : "Pause"
                        : fa
                          ? "فعال‌سازی"
                          : "Enable"
                    }
                    url={IG + `campaigns/${enc(String(r.id))}`}
                    method="PATCH"
                    body={{ isActive: !active }}
                    onDone={state.reload}
                  />
                  <div className="ig-camp-delete">
                    <Confirm
                      title={fa ? "حذف کمپین" : "Delete"}
                      url={IG + `campaigns/${enc(String(r.id))}`}
                      method="DELETE"
                      onDone={state.reload}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {analyticsFor && (
        <CampaignAnalyticsModal
          id={analyticsFor.id}
          name={analyticsFor.name}
          onClose={() => setAnalyticsFor(null)}
        />
      )}
      {logs && (
        <Modal
          title={fa ? "گزارش ارسال" : "Delivery log"}
          onClose={() => setLogs(null)}
        >
          <div className="ig-camp-modal-body">
            {follow && (
              <dl className="follow-funnel">
                {followFunnel(follow, fa).map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <Records
              items={logs}
              columns={[
                f("username", "کاربر", "User"),
                f("commentText", "کامنت", "Comment"),
                f("dm", "دایرکت", "DM"),
                f("publicReply", "پاسخ عمومی", "Public reply"),
                f("note", "توضیح", "Note"),
                f("createdAt", "زمان", "Time"),
              ]}
            />
          </div>
        </Modal>
      )}
    </section>
  );
}
function Competitors() {
  const { fa } = useSocial();
  const state = useData(API + "competitors");
  return (
    <section className="panel">
      <Status {...state} />
      {state.data && (
        <>
          <p>
            {state.data.enabled
              ? fa
                ? "منبع دریافت اطلاعات فعال است."
                : "The data source is enabled."
              : fa
                ? "منبع آمار رقبا غیرفعال است؛ فقط فهرست ذخیره‌شده نمایش داده می‌شود."
                : "The competitor data source is disabled; showing saved records only."}
          </p>
          <Form
            title={fa ? "افزودن رقیب" : "Add competitor"}
            url={API + "competitors"}
            fields={[
              f("username", "نام کاربری", "Username"),
              f("label", "عنوان", "Label", "text", undefined, true),
            ]}
            onDone={state.reload}
            caution={
              fa
                ? "در صورت فعال بودن منبع داده، دریافت آمار رقیب نیز انجام می‌شود."
                : "If the data source is enabled, this also fetches the competitor's metrics."
            }
          />
          <Records
            items={rows(state.data.competitors)}
            columns={[
              f("username", "حساب", "Account"),
              f("followersCount", "دنبال‌کننده", "Followers"),
              f("mediaCount", "پست", "Posts"),
              f("lastCheckedAt", "آخرین بررسی", "Last checked"),
              f("lastError", "خطا", "Error"),
            ]}
            actions={(r) => (
              <>
                {!!state.data?.enabled && (
                  <Confirm
                    title={fa ? "تازه‌سازی آمار" : "Refresh metrics"}
                    url={API + `competitors/${enc(String(r.id))}/refresh`}
                    onDone={state.reload}
                  />
                )}
                <Confirm
                  title={fa ? "حذف رقیب" : "Remove competitor"}
                  url={API + `competitors?id=${enc(String(r.id))}`}
                  method="DELETE"
                  onDone={state.reload}
                />
              </>
            )}
          />
        </>
      )}
    </section>
  );
}

/**
 * Business quick start: the shortest path to the product businesses buy.
 * 1) connect Instagram, 2) one comment keyword and the DM to send, 3) on.
 * Shown only until the first comment-to-DM campaign exists; the full campaign
 * screen stays where it was.
 */
function BusinessQuickStart({ fa }: { fa: boolean }) {
  const status = useData(IG + "status");
  const campaigns = useData(IG + "campaigns");
  const [keyword, setKeyword] = useState(fa ? "قیمت" : "price");
  const [dm, setDm] = useState(fa ? "سلام! ممنون از کامنتت 🙏 قیمت و جزئیات را همین‌جا برایت می‌فرستم:" : "Hi! Thanks for your comment 🙏 Here are the price and details:");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const list = (campaigns.data?.campaigns as unknown[] | undefined) ?? null;
  if (!status.data || list === null || (list.length > 0 && !done)) return null;
  const connected = !!status.data.connected;
  async function activate() {
    setBusy(true); setError("");
    try {
      await request(IG + "campaigns", { keyword: keyword.trim(), dmMessage: dm.trim() }, "POST");
      setDone(true);
    } catch (e) { setError(friendlyError(e, fa ? "fa" : "en")); } finally { setBusy(false); }
  }
  return (
    <section className="panel" aria-label={fa ? "شروع سریع" : "Quick start"}>
      <h2>{fa ? "هر کس کامنت گذاشت، خودکار دایرکت بگیرد" : "Everyone who comments gets a DM automatically"}</h2>
      {done ? <p className="green" role="status">{fa ? `فعال شد ✅ از این به بعد هر کس زیر پست‌هایت «${keyword.trim()}» بنویسد، دایرکت می‌گیرد و در CRM ثبت می‌شود.` : `It's on ✅ Anyone who comments "${keyword.trim()}" now gets a DM and lands in your CRM.`}</p> : (
        <ol className="check-list">
          <li><strong>{fa ? "۱. اتصال اینستاگرام" : "1. Connect Instagram"}</strong>{" "}
            {connected ? <span className="green">{fa ? `متصل: @${status.data.igUsername ?? ""}` : `Connected: @${status.data.igUsername ?? ""}`}</span> : <a className="btn primary" href={IG + "connect"}>{fa ? "اتصال اینستاگرام" : "Connect Instagram"}</a>}</li>
          <li><strong>{fa ? "۲. کلمهٔ کامنت و پیام دایرکت" : "2. Comment keyword and DM"}</strong>
            <input className="input" value={keyword} disabled={!connected} onChange={(e) => setKeyword(e.target.value)} aria-label={fa ? "کلمهٔ کامنت" : "Comment keyword"} />
            <textarea className="input" rows={3} value={dm} disabled={!connected} onChange={(e) => setDm(e.target.value)} aria-label={fa ? "پیام دایرکت" : "DM message"} /></li>
          <li><strong>{fa ? "۳. فعال‌سازی" : "3. Turn it on"}</strong>{" "}
            <Button disabled={!connected || busy || !keyword.trim() || !dm.trim()} onClick={() => void activate()}>{busy ? "…" : fa ? "فعال کن" : "Turn on"}</Button></li>
        </ol>
      )}
      {error && <p className="red-text" role="alert">{error}</p>}
    </section>
  );
}
