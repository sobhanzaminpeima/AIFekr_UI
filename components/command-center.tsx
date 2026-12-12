"use client";
// AIFekr V2 AI Command Center: the /home content for users in the rollout
// cohort (lib/command-center.ts). Conversation goes through the classic
// /api/chat (same models, history and charging); read-only canvases come from
// the allowlisted views in lib/command-center-views.ts. Nothing here is
// invented: every number, name and module comes from the account's own data.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@/components/site-link";
import { useApp } from "./providers";
import { useShell } from "./live-shell-context";
import { useLiveCredits } from "./live-shell-widgets";
import { AudioLines, GraduationCap, Grid2x2, LayoutDashboard, LayoutGrid, MessagesSquare, RefreshCw, Send, Sparkles, Square, Users, Wallet, X } from "lucide-react";
import { AIText } from "./ai-text";
import { setHomePreference } from "@/lib/command-center";
import { VIEWS, VIEW_SCHEMA_VERSION, matchView, parseDescriptor, parseViewData, type CreditsUsage, type CrmContacts, type ViewDescriptor, type ViewType } from "@/lib/command-center-views";

const ICONS = { AudioLines, GraduationCap, Grid2x2, LayoutDashboard, LayoutGrid, MessagesSquare, RefreshCw, Send, Square, Users, Wallet, X } as const;
function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const C = (ICONS as Record<string, typeof Sparkles>)[name] ?? Sparkles;
  return <C size={size} strokeWidth={1.75} aria-hidden="true" />;
}

type Msg = { id: string; role: "user" | "assistant"; text: string; note?: boolean };
const uid = () => Math.random().toString(36).slice(2, 10);

export function CommandCenter() {
  const { tl, locale } = useApp();
  const shell = useShell()!;
  const credits = useLiveCredits(shell.user.credits ?? 0);
  const fmt = (n: number) => n.toLocaleString(locale === "fa" ? "fa-IR" : locale);
  const firstName = (shell.user.name || "").trim().split(/\s+/)[0];
  const crmAllowed = shell.access.crmPlanActive || shell.access.hasBusinessAccess;

  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [chatCost, setChatCost] = useState<number | null>(null);
  const [view, setView] = useState<ViewDescriptor | null>(null);
  const [mobilePane, setMobilePane] = useState<"chat" | "canvas">("chat");
  const abort = useRef<AbortController | null>(null);
  const status = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    fetch("/api/credits/costs", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)).then((d) => setChatCost(typeof d?.costs?.chat === "number" ? d.costs.chat : null)).catch(() => {});
  }, []);

  const openView = useCallback((type: ViewType) => {
    const d = parseDescriptor({ schemaVersion: VIEW_SCHEMA_VERSION, viewId: `${type}-${uid()}`, type });
    if (d) { setView(d); setMobilePane("canvas"); }
  }, []);

  async function send(raw: string) {
    const text = raw.trim();
    if (!text || streaming) return;
    setDraft("");
    const user: Msg = { id: uid(), role: "user", text };
    // A plain request to see the account's own records opens that view
    // directly: no model call, no credits, and it says so.
    const match = matchView(text);
    if (match && (match !== "crm_contacts" || crmAllowed)) {
      const [fa, en] = VIEWS[match].title;
      setMessages((p) => [...p, user, { id: uid(), role: "assistant", note: true, text: tl(`«${fa}» از داده‌های حساب شما باز شد (بدون هزینه اعتبار).`, `Opened “${en}” from your account data (no credits used).`) }]);
      openView(match);
      return;
    }
    const answerId = uid();
    const history = messages.filter((m) => !m.note).slice(-10).map((m) => ({ role: m.role, content: m.text }));
    setMessages((p) => [...p, user, { id: answerId, role: "assistant", text: "" }]);
    setStreaming(true);
    abort.current = new AbortController();
    try {
      const res = await fetch("/api/chat", {
        method: "POST", credentials: "include", signal: abort.current.signal, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, conversationId, model: "auto", history }),
      });
      if (res.status === 401) { location.assign("/login?redirect=/home"); return; }
      if (!res.ok) { const e = await res.json().catch(() => ({})); throw Error(e.error || tl("پاسخ دریافت نشد. دوباره تلاش کنید.", "No answer came back. Try again.")); }
      const conv = res.headers.get("X-Conversation-Id");
      if (conv) setConversationId(conv);
      const reader = res.body?.getReader();
      if (!reader) throw Error("EMPTY_STREAM");
      const decoder = new TextDecoder();
      let buffer = "", answer = "", done = false;
      while (!done) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        let i;
        while ((i = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, i).trim(); buffer = buffer.slice(i + 1);
          if (!line.startsWith("data:")) continue;
          const data = line.slice(5).trim();
          if (data === "[DONE]") { done = true; break; }
          let ev: { text?: string; reset?: boolean; error?: string };
          try { ev = JSON.parse(data); } catch { continue; }
          if (ev.error) throw Error(ev.error);
          if (ev.reset) answer = "";
          if (typeof ev.text === "string") answer += ev.text;
          if (ev.reset || ev.text) { const snap = answer; setMessages((p) => p.map((m) => (m.id === answerId ? { ...m, text: snap } : m))); }
        }
      }
      if (!answer.trim()) throw Error(tl("پاسخ خالی بود. دوباره تلاش کنید.", "The answer was empty. Try again."));
      dispatchEvent(new CustomEvent("aifekr:chat-history-updated", { detail: { id: conv ?? conversationId, ...(conversationId ? {} : { title: text.slice(0, 50) }), updatedAt: new Date().toISOString() } }));
    } catch (err) {
      const stopped = err instanceof Error && err.name === "AbortError";
      setMessages((p) => p.map((m) => (m.id === answerId ? { ...m, note: true, text: m.text || (stopped ? tl("متوقف شد.", "Stopped.") : err instanceof Error ? err.message : String(err)) } : m)));
    } finally {
      setStreaming(false);
      abort.current = null;
    }
  }

  const suggestions: { icon: string; label: string; run: () => void }[] = [
    { icon: "Wallet", label: tl("اعتبار و مصرفم را نشان بده", "Show my credits and usage"), run: () => void send(tl("اعتبار و مصرفم را نشان بده", "Show my credits and usage")) },
    ...(crmAllowed ? [{ icon: "Users", label: tl("سرنخ‌های CRM را نشان بده", "Show my CRM leads"), run: () => void send(tl("سرنخ‌های CRM را نشان بده", "Show my CRM leads")) }] : []),
    { icon: "AudioLines", label: tl("یک متن صداگذاری بنویس", "Write a voice-over script"), run: () => setDraft(tl("یک متن صداگذاری ۳۰ ثانیه‌ای برای معرفی ", "Write a 30-second voice-over script introducing ")) },
    { icon: "GraduationCap", label: tl("کمک برای ساختار پایان‌نامه", "Help me structure my thesis"), run: () => setDraft(tl("موضوع پایان‌نامه من این است: ", "My thesis topic is: ")) },
  ];
  const tiles = [
    { href: "/chat", icon: "MessagesSquare", label: tl("گفتگوی کامل", "Full chat") },
    { href: "/voice-studio", icon: "AudioLines", label: tl("استودیو صدا", "Voice Studio") },
    ...(shell.proTools ?? []).filter((t) => t.unlocked).slice(0, 4).map((t) => ({ href: t.href, icon: "LayoutGrid", label: t.label })),
    { href: "/credits", icon: "Wallet", label: tl("اعتبار", "Credits") },
  ];
  const started = messages.length > 0;
  const recent = shell.conversations.slice(0, 4);

  return (
    <div className={`cc ${view ? "cc-split" : ""}`} data-pane={mobilePane}>
      <section className="cc-conversation" aria-label={tl("گفتگو با هوش مصنوعی", "AI conversation")}>
        {!started && (
          <header className="cc-hero">
            <div className="cc-orb" aria-hidden="true" />
            <h1>{firstName ? tl(`سلام ${firstName}`, `Hello, ${firstName}`) : tl("سلام", "Hello")}</h1>
            <p>{tl("امروز می‌خواهی چه کاری انجام بدهی؟", "What would you like to do today?")}</p>
          </header>
        )}
        {started && (
          <ol className="cc-thread" aria-live="polite">
            {messages.map((m) => (
              <li key={m.id} dir="auto" className={`cc-msg ${m.role} ${m.note ? "note" : ""}`}>
                {m.role === "assistant" && !m.note ? (m.text ? <AIText text={m.text} /> : <span className="cc-typing">{tl("در حال نوشتن…", "Writing…")}</span>) : <p>{m.text}</p>}
              </li>
            ))}
          </ol>
        )}
        <form className="cc-composer" onSubmit={(e) => { e.preventDefault(); void send(draft); }}>
          <label htmlFor="cc-input" className="sr-only">{tl("پیام شما", "Your message")}</label>
          <textarea id="cc-input" rows={started ? 2 : 3} value={draft} maxLength={8000} placeholder={tl("چه چیزی بسازیم، مدیریت کنیم یا حل کنیم؟", "What would you like to create, manage or solve today?")}
            onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(draft); } }} />
          <div className="cc-composer-bar">
            <span className="cc-meta">
              {chatCost !== null && tl(`هر پیام حدود ${fmt(chatCost)} اعتبار`, `About ${fmt(chatCost)} credits per message`)}
              {conversationId && <> · <Link href={`/chat/${conversationId}`}>{tl("ادامه در گفتگوی کامل", "Continue in full chat")}</Link></>}
            </span>
            {streaming
              ? <button type="button" className="cc-send stop" onClick={() => abort.current?.abort()} aria-label={tl("توقف", "Stop")}><Icon name="Square" size={18} /></button>
              : <button type="submit" className="cc-send" disabled={!draft.trim()} aria-label={tl("ارسال", "Send")}><Icon name="Send" size={18} /></button>}
          </div>
        </form>
        <p ref={status} className="sr-only" role="status">{streaming ? tl("در حال دریافت پاسخ", "Receiving answer") : ""}</p>
        {!started && (
          <>
            <ul className="cc-chips" aria-label={tl("پیشنهادها", "Suggestions")}>
              {suggestions.map((s) => <li key={s.label}><button type="button" onClick={s.run}><Icon name={s.icon} size={16} />{s.label}</button></li>)}
            </ul>
            <nav className="cc-tiles" aria-label={tl("ابزارها", "Tools")}>
              {tiles.map((t) => <Link key={t.href} href={t.href} className="cc-tile"><Icon name={t.icon} size={22} /><span>{t.label}</span></Link>)}
              <button type="button" className="cc-tile" onClick={() => dispatchEvent(new Event("aifekr:directory"))}><Icon name="Grid2x2" size={22} /><span>{tl("همه ابزارها", "All tools")}</span></button>
            </nav>
            <div className="cc-side">
              <div className="cc-card">
                <h2>{tl("اعتبار شما", "Your credits")}</h2>
                <strong>{fmt(credits)}</strong>
                <small>{shell.user.planName}</small>
                <Link href="/credits">{tl("جزئیات مصرف", "Usage details")}</Link>
              </div>
              <div className="cc-card">
                <h2>{tl("گفتگوهای اخیر", "Recent conversations")}</h2>
                {recent.length ? <ul>{recent.map((c) => <li key={c.id}><Link href={`/chat/${c.id}`}>{c.title || tl("گفتگوی بدون عنوان", "Untitled chat")}</Link></li>)}</ul>
                  : <p>{tl("هنوز گفتگویی ندارید؛ اولین پیام را بالا بنویسید.", "No conversations yet — write your first message above.")}</p>}
              </div>
            </div>
          </>
        )}
        <button type="button" className="cc-classic" onClick={() => { setHomePreference("classic"); location.reload(); }}>
          <Icon name="LayoutDashboard" size={14} />{tl("رفتن به میز کار کلاسیک", "Switch to the classic workspace")}
        </button>
      </section>
      {view && (
        <>
          <div className="cc-switch" role="tablist" aria-label={tl("نما", "View")}>
            <button role="tab" aria-selected={mobilePane === "chat"} onClick={() => setMobilePane("chat")}>{tl("گفتگو", "Conversation")}</button>
            <button role="tab" aria-selected={mobilePane === "canvas"} onClick={() => setMobilePane("canvas")}>{tl("میز کار", "Workspace")}</button>
          </div>
          <Canvas key={view.viewId} view={view} onClose={() => { setView(null); setMobilePane("chat"); }} />
        </>
      )}
    </div>
  );
}

type Load<T> = { state: "loading" } | { state: "ready"; data: T; at: Date } | { state: "error"; kind: "denied" | "invalid" | "failed" };

function Canvas({ view, onClose }: { view: ViewDescriptor; onClose: () => void }) {
  const { tl, locale } = useApp();
  const spec = VIEWS[view.type];
  const [load, setLoad] = useState<Load<unknown>>({ state: "loading" });
  const fetchData = useCallback(() => {
    setLoad({ state: "loading" });
    fetch(spec.source, { credentials: "include", cache: "no-store" })
      .then(async (r) => {
        if (r.status === 401) { location.assign("/login?redirect=/home"); return; }
        if (r.status === 402 || r.status === 403) return setLoad({ state: "error", kind: "denied" });
        if (!r.ok) return setLoad({ state: "error", kind: "failed" });
        const data = parseViewData(view.type, await r.json().catch(() => null));
        setLoad(data ? { state: "ready", data, at: new Date() } : { state: "error", kind: "invalid" });
      })
      .catch(() => setLoad({ state: "error", kind: "failed" }));
  }, [spec.source, view.type]);
  useEffect(fetchData, [fetchData]);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  return (
    <section className="cc-canvas" aria-labelledby={`${view.viewId}-title`}>
      <header>
        <h2 id={`${view.viewId}-title`} ref={heading} tabIndex={-1}>{tl(spec.title[0], spec.title[1])}</h2>
        <div className="cc-canvas-actions">
          <button type="button" onClick={fetchData} aria-label={tl("تازه‌سازی", "Refresh")}><Icon name="RefreshCw" size={16} /></button>
          <Link href={spec.route} className="cc-open">{tl("باز کردن ماژول کامل", "Open full module")}</Link>
          <button type="button" onClick={onClose} aria-label={tl("بستن", "Close")}><Icon name="X" size={16} /></button>
        </div>
      </header>
      <p className="cc-source">
        {tl("منبع: داده‌های حساب شما", "Source: your account data")} · {tl("فقط خواندنی", "Read-only")}
        {load.state === "ready" && <> · {tl("به‌روزشده", "Updated")} {load.at.toLocaleTimeString(locale === "fa" ? "fa-IR" : locale, { hour: "2-digit", minute: "2-digit" })}</>}
      </p>
      {load.state === "loading" && <div className="cc-skeleton" aria-busy="true">{tl("در حال بارگذاری…", "Loading…")}</div>}
      {load.state === "error" && (
        <div className="cc-empty" role="alert">
          <p>{load.kind === "denied" ? tl("این بخش در پلن فعلی شما فعال نیست.", "This module isn't included in your current plan.")
            : load.kind === "invalid" ? tl("این نما قابل نمایش نیست؛ از ماژول کامل استفاده کنید.", "This view can't be shown here — use the full module.")
            : tl("بارگذاری نشد.", "Couldn't load.")}</p>
          {load.kind === "denied" ? <Link href="/plans">{tl("مشاهده پلن‌ها", "See plans")}</Link> : <button type="button" onClick={fetchData}>{tl("تلاش دوباره", "Try again")}</button>}
          <Link href={spec.route}>{tl("باز کردن ماژول کامل", "Open full module")}</Link>
        </div>
      )}
      {load.state === "ready" && view.type === "credits_usage" && <CreditsView data={load.data as CreditsUsage} />}
      {load.state === "ready" && view.type === "crm_contacts" && <ContactsView data={load.data as CrmContacts} />}
    </section>
  );
}

function CreditsView({ data }: { data: CreditsUsage }) {
  const { tl, locale } = useApp();
  const fmt = (n: number) => n.toLocaleString(locale === "fa" ? "fa-IR" : locale);
  const max = Math.max(1, ...data.breakdown.map((b) => b.creditsSpent));
  return (
    <div className="cc-view">
      <dl className="cc-stats">
        <div><dt>{tl("اعتبار هوش مصنوعی", "AI credits")}</dt><dd>{fmt(data.wallets.aiCredits)}</dd></div>
        <div><dt>{tl("اعتبار رسانه", "Media credits")}</dt><dd>{fmt(data.wallets.mediaCredits)}</dd></div>
        <div><dt>{tl("دقیقه صدا", "Voice minutes")}</dt><dd>{fmt(data.wallets.voiceMinutes)}</dd></div>
        <div><dt>{tl("مصرف ۳۰ روز اخیر", "Spent, last 30 days")}</dt><dd>{fmt(data.totalCreditsSpent30d)}</dd></div>
      </dl>
      {data.breakdown.length ? (
        <table className="cc-table">
          <caption className="sr-only">{tl("مصرف بر اساس نوع در ۳۰ روز اخیر", "Usage by type, last 30 days")}</caption>
          <thead><tr><th>{tl("نوع", "Type")}</th><th>{tl("تعداد", "Uses")}</th><th>{tl("اعتبار", "Credits")}</th></tr></thead>
          <tbody>{data.breakdown.map((b) => (
            <tr key={b.type}><td>{b.type.replace(/_/g, " ")}</td><td>{fmt(b.count)}</td><td><span className="cc-bar" style={{ inlineSize: `${(b.creditsSpent / max) * 100}%` }} aria-hidden="true" />{fmt(b.creditsSpent)}</td></tr>
          ))}</tbody>
        </table>
      ) : <p className="cc-empty">{tl("در ۳۰ روز اخیر مصرفی ثبت نشده است.", "No usage in the last 30 days.")}</p>}
    </div>
  );
}

function ContactsView({ data }: { data: CrmContacts }) {
  const { tl } = useApp();
  const [status, setStatus] = useState("all");
  const statuses = Array.from(new Set(data.contacts.map((c) => c.status)));
  const rows = data.contacts.filter((c) => status === "all" || c.status === status);
  if (!data.contacts.length) return <div className="cc-empty"><p>{tl("هنوز مخاطبی در CRM ندارید.", "No CRM contacts yet.")}</p><Link href="/crm">{tl("افزودن اولین مخاطب", "Add your first contact")}</Link></div>;
  return (
    <div className="cc-view">
      <label className="cc-filter">{tl("وضعیت", "Status")}
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">{tl("همه", "All")} ({data.contacts.length})</option>
          {statuses.map((s) => <option key={s} value={s}>{s} ({data.contacts.filter((c) => c.status === s).length})</option>)}
        </select>
      </label>
      <table className="cc-table">
        <caption className="sr-only">{tl("مخاطبان CRM", "CRM contacts")}</caption>
        <thead><tr><th>{tl("نام", "Name")}</th><th>{tl("شرکت", "Company")}</th><th>{tl("وضعیت", "Status")}</th><th>{tl("تماس", "Contact")}</th></tr></thead>
        <tbody>{rows.slice(0, 100).map((c) => (
          <tr key={c.id}><td><bdi>{c.name}</bdi></td><td><bdi>{c.company || "—"}</bdi></td><td>{c.status}</td><td dir="ltr">{c.phone || c.email || "—"}</td></tr>
        ))}</tbody>
      </table>
      {rows.length > 100 && <p className="cc-source">{tl(`۱۰۰ مورد از ${rows.length} نشان داده شد؛ بقیه در CRM.`, `Showing 100 of ${rows.length}; the rest are in the CRM.`)}</p>}
    </div>
  );
}

/** On the classic home, for users in the cohort who chose classic: one click back. */
export function CommandCenterOffer() {
  const { tl } = useApp();
  return (
    <div className="cc-offer">
      <span>{tl("خانه جدید هوش مصنوعی برای شما فعال است.", "The new AI Home is available to you.")}</span>
      <button type="button" onClick={() => { setHomePreference("v2"); location.reload(); }}>{tl("امتحان خانه هوش مصنوعی", "Try the AI Home")}</button>
    </div>
  );
}
