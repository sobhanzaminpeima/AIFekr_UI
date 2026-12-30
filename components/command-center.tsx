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
import { useTinyMic } from "./tinyasr-studio";
import { Languages, Code2, Plane, Dumbbell, Scale, Megaphone, Briefcase, Brain, PenLine, Stethoscope, AudioLines, BarChart3, Calculator, ChevronLeft, ChevronRight, Coins, GraduationCap, Grid2x2, Home, LayoutDashboard, LayoutGrid, MessagesSquare, Mic, MoreHorizontal, Paperclip, Play, RefreshCw, Send, SlidersHorizontal, Sparkles, Square, Users, Wallet, X, Share2 } from "lucide-react";
import { AIText } from "./ai-text";
import orbArt from "@/assets/command-center/orb.webp";
import { creditModuleName } from "@/lib/labels";
import { setHomePreference } from "@/lib/command-center";
import { track } from "@/lib/command-center-telemetry";
import { VIEWS, VIEW_SCHEMA_VERSION, matchView, parseDescriptor, parseViewData, type CreditsUsage, type CrmContacts, type AccountingSummary, type PropertyList, type VoiceProjects, type ViewDescriptor, type ViewType, type ProposedAction, type ActionState, parseActions, actionOutcome } from "@/lib/command-center-views";

const ICONS = { Share2, Languages, Code2, Plane, Dumbbell, Scale, Megaphone, Briefcase, Brain, PenLine, Stethoscope, AudioLines, BarChart3, Calculator, ChevronLeft, ChevronRight, Coins, GraduationCap, Grid2x2, Home, LayoutDashboard, LayoutGrid, MessagesSquare, Mic, MoreHorizontal, Paperclip, Play, RefreshCw, Send, SlidersHorizontal, Sparkles, Square, Users, Wallet, X } as const;
function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const C = (ICONS as Record<string, typeof Sparkles>)[name] ?? Sparkles;
  return <C size={size} strokeWidth={1.75} aria-hidden="true" />;
}

// One icon per assistant type (from its /assistants/<type> link), not a letter.
const AGENT_ICON: [RegExp, string, string][] = [
  [/teach|tutor|student|learn/, "GraduationCap", "violet"], [/translat|lang/, "Languages", "blue"], [/code|dev|program/, "Code2", "slate"],
  [/travel|trip/, "Plane", "green"], [/fit|coach|health|diet/, "Dumbbell", "orange"], [/law|legal/, "Scale", "slate"],
  [/market|seo|social|content/, "Megaphone", "orange"], [/business|sales|crm|consult/, "Briefcase", "blue"], [/write|copy/, "PenLine", "violet"],
  [/doctor|medic/, "Stethoscope", "green"],
];
const agentLook = (href: string) => AGENT_ICON.find(([r]) => r.test(href)) ?? [null, "Brain", "orange"];

// AI core state, driven only by real events: typing in the composer, an open
// request, streamed text, its [DONE], an error, the browser being offline.
export type CoreState = "idle" | "typing" | "thinking" | "streaming" | "success" | "error" | "offline";
export function AICore({ state, label }: { state: CoreState; label: string }) {
  return (
    <div className={`cc-core is-${state}`} role="img" aria-label={label}>
      <span className="cc-core-glow" />
      <img className="cc-core-orb" src={orbArt.src} alt="" width={480} height={228} decoding="async" />
      <svg className="cc-core-rings" viewBox="0 0 480 228" aria-hidden="true">
        <ellipse cx="240" cy="150" rx="215" ry="40" /><ellipse cx="240" cy="150" rx="180" ry="30" />
      </svg>
      <span className="cc-core-mark" aria-hidden="true">✦</span>
    </div>
  );
}

type Msg = { id: string; role: "user" | "assistant"; text: string; note?: boolean; actions?: ProposedAction[] };
const uid = () => Math.random().toString(36).slice(2, 10);

export function CommandCenter() {
  const { tl, locale } = useApp();
  const shell = useShell()!;
  const credits = useLiveCredits(shell.user.credits ?? 0);
  const fmt = (n: number) => n.toLocaleString(locale === "fa" ? "fa-IR" : locale);
  const firstName = (shell.user.name || "").trim().split(/\s+/)[0];
  const crmAllowed = shell.access.crmPlanActive || shell.access.hasBusinessAccess;
  // Users who never said what they came for get the same invite as the classic home.
  const personal = shell.personal;
  const [invite, setInvite] = useState(!!personal?.invite);
  const dismissInvite = () => { setInvite(false); fetch("/api/growth/onboarding", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "dismiss_invite" }) }).catch(() => {}); };

  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [chatCost, setChatCost] = useState<number | null>(null);
  const [view, setView] = useState<ViewDescriptor | null>(null);
  const [mobilePane, setMobilePane] = useState<"chat" | "canvas">("chat");
  const abort = useRef<AbortController | null>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const [phase, setPhase] = useState<"thinking" | "streaming" | "success" | "error" | null>(null);
  const [online, setOnline] = useState(true);
  const tinyMic = useTinyMic(locale);
  useEffect(() => { const u = () => setOnline(navigator.onLine); u(); addEventListener("online", u); addEventListener("offline", u); return () => { removeEventListener("online", u); removeEventListener("offline", u); }; }, []);
  useEffect(() => { if (phase !== "success" && phase !== "error") return; const t = setTimeout(() => setPhase(null), phase === "success" ? 1200 : 2500); return () => clearTimeout(t); }, [phase]);
  const core: CoreState = !online ? "offline" : phase ?? (draft.trim() ? "typing" : "idle");

  useEffect(() => { track("v2_home_view", { lang: locale }, { oncePerPage: true }); }, [locale]);
  useEffect(() => {
    fetch("/api/credits/costs", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)).then((d) => setChatCost(typeof d?.costs?.chat === "number" ? d.costs.chat : null)).catch(() => {});
  }, []);

  const openView = useCallback((type: ViewType) => {
    const d = parseDescriptor({ schemaVersion: VIEW_SCHEMA_VERSION, viewId: `${type}-${uid()}`, type });
    if (d) { setView(d); setMobilePane("canvas"); track("canvas_opened", { view: type }); }
  }, []);

  async function send(raw: string, source: "composer" | "chip" = "composer") {
    const text = raw.trim();
    if (!text || streaming) return;
    setDraft("");
    const user: Msg = { id: uid(), role: "user", text };
    // A plain request to see the account's own records opens that view
    // directly: no model call, no credits, and it says so.
    const match = matchView(text);
    // Plan gates stay on the server: a view the plan lacks shows its 402/403 state.
    track("intent_submitted", { kind: match ? "view" : "chat", source });
    if (match) {
      const [fa, en] = VIEWS[match].title;
      setMessages((p) => [...p, user, { id: uid(), role: "assistant", note: true, text: tl(`«${fa}» از داده‌های حساب شما باز شد (بدون هزینه اعتبار).`, `Opened “${en}” from your account data (no credits used).`) }]);
      openView(match);
      return;
    }
    const answerId = uid();
    const history = messages.filter((m) => !m.note).slice(-10).map((m) => ({ role: m.role, content: m.text }));
    setMessages((p) => [...p, user, { id: answerId, role: "assistant", text: "" }]);
    setStreaming(true); setPhase("thinking");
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
          let ev: { text?: string; reset?: boolean; error?: string; actions?: unknown };
          try { ev = JSON.parse(data); } catch { continue; }
          if (ev.error) throw Error(ev.error);
          if (ev.reset) answer = "";
          if (typeof ev.text === "string") answer += ev.text;
          if (ev.actions !== undefined) { const actions = parseActions(ev.actions); setMessages((p) => p.map((m) => (m.id === answerId ? { ...m, actions } : m))); }
          if (ev.text) setPhase("streaming");
          if (ev.reset || ev.text) { const snap = answer; setMessages((p) => p.map((m) => (m.id === answerId ? { ...m, text: snap } : m))); }
        }
      }
      if (!done || !answer.trim()) throw Error(tl("پاسخ کامل نرسید. دوباره تلاش کنید.", "The answer didn't arrive in full. Try again."));
      // Completed = the backend's [DONE] marker after real text, not a click.
      track("first_task_completed", { kind: "chat" }, { oncePerPage: true });
      setPhase("success");
      dispatchEvent(new CustomEvent("aifekr:chat-history-updated", { detail: { id: conv ?? conversationId, ...(conversationId ? {} : { title: text.slice(0, 50) }), updatedAt: new Date().toISOString() } }));
    } catch (err) {
      const stopped = err instanceof Error && err.name === "AbortError";
      setPhase(stopped ? null : "error");
      setMessages((p) => p.map((m) => (m.id === answerId ? { ...m, note: true, text: m.text || (stopped ? tl("متوقف شد.", "Stopped.") : err instanceof Error ? err.message : String(err)) } : m)));
    } finally {
      setStreaming(false);
      abort.current = null;
    }
  }

  const allSuggestions: { icon: string; label: string; run: () => void }[] = [
    { icon: "Wallet", label: tl("اعتبار و مصرفم را نشان بده", "Show my credits and usage"), run: () => void send(tl("اعتبار و مصرفم را نشان بده", "Show my credits and usage"), "chip") },
    ...(crmAllowed ? [{ icon: "Users", label: tl("سرنخ‌های CRM را نشان بده", "Show my CRM leads"), run: () => void send(tl("سرنخ‌های CRM را نشان بده", "Show my CRM leads"), "chip") }] : []),
    ...(crmAllowed ? [{ icon: "Home", label: tl("فایل‌های ملکم را نشان بده", "Show my property listings"), run: () => void send(tl("فایل‌های ملکم را نشان بده", "Show my property listings"), "chip") }] : []),
    ...(shell.access.hasBusinessAccess ? [{ icon: "Calculator", label: tl("درآمد و هزینه این ماه را نشان بده", "Show this month's income and expenses"), run: () => void send(tl("درآمد و هزینه این ماه را نشان بده", "Show this month's income and expenses"), "chip") }] : []),
    { icon: "AudioLines", label: tl("یک متن صداگذاری بنویس", "Write a voice-over script"), run: () => setDraft(tl("یک متن صداگذاری ۳۰ ثانیه‌ای برای معرفی ", "Write a 30-second voice-over script introducing ")) },
    { icon: "BarChart3", label: tl("کسب‌وکارم را بررسی کن", "Check my business"), run: () => setDraft(tl("کسب‌وکار من این است و می‌خواهم نقاط قوت و ضعفش را بدانم: ", "Here is my business; tell me its strengths and weaknesses: ")) },
    { icon: "GraduationCap", label: tl("کمک برای ساختار پایان‌نامه", "Help me structure my thesis"), run: () => setDraft(tl("موضوع پایان‌نامه من این است: ", "My thesis topic is: ")) },
  ];
  // Four visible, by what the account can actually open; the rest sit behind "more".
  const order = ["BarChart3", "Home", "GraduationCap", "AudioLines"];
  const suggestions = [...allSuggestions].sort((a, b) => (order.indexOf(a.icon) + 99) % 99 - (order.indexOf(b.icon) + 99) % 99);
  // Workspace tiles: only modules this account can open (shell access flags).
  // Someone here to make content sees the whole studio first, then voice.
  const makesContent = (shell.user.goals ?? []).some((g) => ["content", "media", "youtube"].includes(g));
  const voiceTile = { href: "/voice", icon: "AudioLines", tone: "pink", label: tl("ساخت صدا", "Create voice"), desc: tl("متن فارسی بده، صدای طبیعی بگیر", "Turn your text into natural speech") };
  const studioTile = { href: "/create", icon: "Play", tone: "orange", label: tl("استودیو محتوا", "Content Studio"), desc: tl("ساخت تصویر، صدا و محتوای بیشتر", "Create images, voice and more") };
  const tiles = [
    ...(makesContent ? [studioTile, voiceTile] : []),
    { href: "/learn", icon: "GraduationCap", tone: "violet", label: tl("آموزش", "Education"), desc: tl("مطالعه، تحقیق و دریافت مدرک", "Study, research and get certified") },
    ...(crmAllowed ? [{ href: "/crm", icon: "Home", tone: "green", label: tl("املاک", "Real Estate"), desc: tl("مدیریت فایل‌ها، سرنخ‌ها و فروش", "Manage listings, leads and sales") }] : []),
    ...(makesContent ? [] : [studioTile]),
    { href: "/social", icon: "Share2", tone: "violet", label: tl("شبکه‌های اجتماعی", "Social media"), desc: tl("اینستاگرام، تحلیل، پیشنهاد محتوا و زمان‌بندی", "Instagram, analytics, ideas and scheduling") },
    ...(crmAllowed ? [{ href: "/crm", icon: "BarChart3", tone: "blue", label: tl("کسب‌وکار و CRM", "Business & CRM"), desc: tl("رشد کسب‌وکار با اتوماسیون", "Grow your business with AI automation") }] : []),
    ...(shell.access.hasBusinessAccess ? [{ href: "/accounting", icon: "Calculator", tone: "slate", label: tl("حسابداری", "Accounting"), desc: tl("فاکتور، گزارش و کنترل مالی", "Invoices, reports and financial control") }] : []),
    ...(makesContent ? [] : [voiceTile]),
  ];
  const started = messages.length > 0;
  const [moreOpen, setMoreOpen] = useState(false);
  const recent = shell.conversations.slice(0, 4);
  const [active, setActive] = useState(() => makesContent ? 0 : Math.min(2, tiles.length - 1));
  const rail = useRef<HTMLDivElement>(null);
  const swipe = useRef<number | null>(null);
  const step = (d: number) => {
    const next = Math.max(0, Math.min(tiles.length - 1, active + d));
    setActive(next);
  };
  // Today at a glance: real counts only; a row whose source fails is left out.
  const [glance, setGlance] = useState<{ week: number | null; leads: number | null }>({ week: null, leads: null });
  useEffect(() => {
    fetch("/api/app/dashboard", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)).then((d) => typeof d?.usage?.thisWeek === "number" && setGlance((g) => ({ ...g, week: d.usage.thisWeek }))).catch(() => {});
    if (crmAllowed) fetch("/api/crm/contacts?status=lead", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)).then((d) => Array.isArray(d?.contacts) && setGlance((g) => ({ ...g, leads: d.contacts.length }))).catch(() => {});
  }, [crmAllowed]);
  const hour = new Date().getHours();
  const greet = hour < 12 ? tl("صبح بخیر", "Good morning") : hour < 18 ? tl("عصر بخیر", "Good afternoon") : tl("شب بخیر", "Good evening");

  return (
    <div className={`cc ${view ? "cc-split" : ""} ${started ? "" : "cc-landing"}`} data-pane={mobilePane}>
      <div className="cc-ambient" aria-hidden="true" />
      <section className="cc-conversation" aria-label={tl("گفتگو با هوش مصنوعی", "AI conversation")}>
        {!started && (
          <header className="cc-hero">
            <h1>{firstName ? `${greet}${locale === "fa" ? "، " : ", "}${firstName}` : greet} <span aria-hidden="true">👋</span></h1>
            <p>{tl("پلتفرم یکپارچه هوش مصنوعی برای کار، کسب‌وکار و خلق محتوا", "Your all-in-one AI platform for work, business and creation")}</p>
            <AICore state={core} label={tl({ idle: "هسته هوش مصنوعی: آماده", typing: "هسته هوش مصنوعی: در حال تایپ شما", thinking: "هسته هوش مصنوعی: در حال پردازش", streaming: "هسته هوش مصنوعی: در حال پاسخ", success: "هسته هوش مصنوعی: پاسخ کامل شد", error: "هسته هوش مصنوعی: خطا", offline: "هسته هوش مصنوعی: آفلاین" }[core], { idle: "AI core: ready", typing: "AI core: you are typing", thinking: "AI core: working", streaming: "AI core: answering", success: "AI core: answer complete", error: "AI core: error", offline: "AI core: offline" }[core])} />
            {invite && personal && (
              <div className="plan-notice" role="status">
                <div>
                  <strong>{personal.copy.invite.title}</strong>
                  <p>{personal.copy.invite.body}</p>
                  <div className="domain-actions">
                    <a className="btn primary" href="/welcome">{personal.copy.invite.start}</a>
                    <button type="button" className="btn" onClick={dismissInvite}>{personal.copy.invite.dismiss}</button>
                  </div>
                </div>
              </div>
            )}
          </header>
        )}
        {started && (
          <ol className="cc-thread" aria-live="polite">
            {messages.map((m) => (
              <li key={m.id} dir="auto" className={`cc-msg ${m.role} ${m.note ? "note" : ""}`}>
                {m.role === "assistant" && !m.note ? (m.text ? <AIText text={m.text} /> : <span className="cc-typing">{tl("در حال نوشتن…", "Writing…")}</span>) : <p>{m.text}</p>}
                {m.actions?.map((a) => <ActionCard key={a.id} action={a} />)}
              </li>
            ))}
          </ol>
        )}
        <form className="cc-composer" onSubmit={(e) => { e.preventDefault(); void send(draft); }}>
          <div className="cc-composer-row">
            <span className="cc-spark" aria-hidden="true"><Icon name="Sparkles" size={22} /></span>
            <label htmlFor="cc-input" className="sr-only">{tl("پیام شما", "Your message")}</label>
            <textarea id="cc-input" rows={started ? 2 : 1} value={draft} maxLength={8000} placeholder={tl("امروز چه چیزی بسازیم، مدیریت کنیم یا حل کنیم؟", "What would you like to create, manage, or solve today?")}
              onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(draft); } }} />
          </div>
          <div className="cc-composer-bar">
            {/* Files and voice input live in the full chat; these open it rather than pretend. */}
            <Link href="/chat" className="cc-tool" aria-label={tl("پیوست فایل در گفتگوی کامل", "Attach a file in the full chat")} title={tl("پیوست فایل (گفتگوی کامل)", "Attach a file (full chat)")}><Icon name="Paperclip" size={18} /></Link>
            <button
              type="button"
              className={`cc-tool ${tinyMic.listening ? "is-recording" : ""}`}
              style={tinyMic.listening ? { color: "#fff", background: "#dc2626", borderRadius: 8 } : undefined}
              onClick={() => void tinyMic.toggle((text) => setDraft(text), draft)}
              aria-label={tinyMic.listening ? tl("توقف ضبط صوتی", "Stop voice input") : tl("ورودی صوتی رایگان روی دستگاه (TinyASR)", "Free on-device voice input (TinyASR)")}
              title={tinyMic.loadingText || (tinyMic.listening ? tl("توقف ضبط", "Stop recording") : tl("دیکته زنده فارسی/انگلیسی (رایگان · روی دستگاه)", "Live voice dictation (free · on-device)"))}
            >
              <Icon name={tinyMic.listening ? "Square" : "Mic"} size={18} />
            </button>
            {tinyMic.loadingText && <span className="cc-meta">{tinyMic.loadingText}</span>}
            <span className="cc-meta">
              {chatCost !== null && tl(`هر پیام حدود ${fmt(chatCost)} اعتبار`, `About ${fmt(chatCost)} credits per message`)}
              {conversationId && <> · <Link href={`/chat/${conversationId}`}>{tl("ادامه در گفتگوی کامل", "Continue in full chat")}</Link></>}
            </span>
            {streaming
              ? <button type="button" className="cc-send stop" onClick={() => abort.current?.abort()} aria-label={tl("توقف", "Stop")}><Icon name="Square" size={18} /></button>
              : <button type="submit" className="cc-send" disabled={!draft.trim()} aria-label={tl("ارسال", "Send")}><Icon name="Send" size={20} /></button>}
          </div>
        </form>
        <p ref={status} className="sr-only" role="status">{streaming ? tl("در حال دریافت پاسخ", "Receiving answer") : ""}</p>
        {!started && (
          <>
            <ul className="cc-chips" aria-label={tl("پیشنهادها", "Suggestions")}>
              {suggestions.slice(0, 4).map((s) => <li key={s.label}><button type="button" onClick={s.run}><Icon name={s.icon} size={16} />{s.label}</button></li>)}
              <li className="cc-more-wrap">
                <button type="button" className="cc-more" aria-expanded={moreOpen} aria-controls="cc-more-list" onClick={() => setMoreOpen((m) => !m)} aria-label={tl("پیشنهادهای بیشتر", "More suggestions")}><Icon name="MoreHorizontal" size={18} /></button>
                {moreOpen && (
                  <ul id="cc-more-list" className="cc-more-pop">
                    {suggestions.slice(4).map((s) => <li key={s.label}><button type="button" onClick={() => { setMoreOpen(false); s.run(); }}><Icon name={s.icon} size={16} />{s.label}</button></li>)}
                    <li><button type="button" onClick={() => { setMoreOpen(false); dispatchEvent(new Event("aifekr:directory")); }}><Icon name="Grid2x2" size={16} />{tl("همه فضاهای کاری", "All workspaces")}</button></li>
                  </ul>
                )}
              </li>
            </ul>
            <div className="cc-stage-wrap">
              <button type="button" className="cc-arrow prev" onClick={() => step(-1)} disabled={active === 0} aria-label={tl("قبلی", "Previous")}><Icon name="ChevronLeft" size={20} /></button>
              <nav className="cc-stage" aria-label={tl("فضاهای کاری", "Workspaces")}>
                <div className="cc-tiles" ref={rail} onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); const d = (e.key === "ArrowRight" ? 1 : -1) * (document.dir === "rtl" ? -1 : 1); step(d); (rail.current?.children[Math.max(0, Math.min(tiles.length - 1, active + d))] as HTMLElement | undefined)?.focus(); } }}
                  onPointerDown={(e) => { swipe.current = e.clientX; }} onPointerUp={(e) => { const dx = e.clientX - (swipe.current ?? e.clientX); swipe.current = null; if (Math.abs(dx) > 40) step((dx < 0 ? 1 : -1) * (document.dir === "rtl" ? -1 : 1)); }}>
                  {tiles.map((t, i) => (
                    <Link key={t.label} href={t.href} className={`cc-tile tone-${t.tone} ${i === active ? "active" : ""} ${Math.abs(i - active) > 2 ? "far" : ""}`} tabIndex={Math.abs(i - active) > 2 ? -1 : undefined} style={{ ["--off" as string]: i - active }} aria-current={i === active ? "true" : undefined} onFocus={() => setActive(i)}>
                      <span className="cc-tile-icon"><Icon name={t.icon} size={30} /></span>
                      <strong>{t.label}</strong>
                      <small>{t.desc}</small>
                    </Link>
                  ))}
                </div>
                <div className="cc-platform" aria-hidden="true" />
              </nav>
              <button type="button" className="cc-arrow next" onClick={() => step(1)} disabled={active === tiles.length - 1} aria-label={tl("بعدی", "Next")}><Icon name="ChevronRight" size={20} /></button>
            </div>
          </>
        )}
        <button type="button" className="cc-classic" onClick={() => { track("classic_mode_selected"); setHomePreference("classic"); location.reload(); }}>
          <Icon name="LayoutDashboard" size={14} />{tl("رفتن به میز کار کلاسیک", "Switch to the classic workspace")}
        </button>
      </section>
      {!started && !view && (
        <aside className="cc-aside" aria-label={tl("خلاصه حساب", "Account summary")}>
          {shell.copy.assistants.length > 0 && (
            <div className="cc-panel">
              <small className="cc-eyebrow">{tl("تیم هوش مصنوعی شما", "Your AI team")}</small>
              <h2>{tl("دستیارهای هوشمند", "AI Assistants")}</h2>
              <p className="cc-panel-sub">{tl("دستیارهای تخصصی که می‌توانید با آن‌ها گفتگو کنید", "Specialised assistants you can chat with")}</p>
              <ul className="cc-agents">
                {shell.copy.assistants.slice(0, 5).map((a) => (
                  <li key={a.href}><Link href={a.href}><span className={`cc-avatar tone-${agentLook(a.href)[2]}`} aria-hidden="true"><Icon name={agentLook(a.href)[1]} size={18} /></span><span>{a.label}</span><Icon name="ChevronRight" size={16} /></Link></li>
                ))}
              </ul>
              <Link href="/agents" className="cc-panel-link"><Icon name="SlidersHorizontal" size={16} />{tl("مدیریت دستیارها", "Manage assistants")}</Link>
            </div>
          )}
          <div className="cc-card cc-glance">
            <h2><Icon name="BarChart3" size={18} />{tl("امروز در یک نگاه", "Today at a glance")}</h2>
            <dl>
              <div><dt><Icon name="Coins" size={16} />{tl("کل اعتبار", "Total credits")}</dt><dd><strong>{fmt(credits)}</strong></dd></div>
              {glance.week !== null && <div><dt><Icon name="Play" size={16} />{tl("استفاده این هفته", "Uses this week")}</dt><dd>{fmt(glance.week)}</dd></div>}
              <div><dt><Icon name="MessagesSquare" size={16} />{tl("گفتگوهای اخیر", "Recent conversations")}</dt><dd>{fmt(shell.conversations.length)}</dd></div>
              {glance.leads !== null && <div><dt><Icon name="Users" size={16} />{tl("سرنخ‌ها (CRM)", "Leads (CRM)")}</dt><dd>{fmt(glance.leads)}</dd></div>}
            </dl>
            <Link href="/credits">{tl("جزئیات مصرف", "Usage details")}</Link>
          </div>
          {recent.length > 0 && (
            <div className="cc-card">
              <h2>{tl("ادامه گفتگوها", "Pick up where you left off")}</h2>
              <ul>{recent.map((c) => <li key={c.id}><Link href={`/chat/${c.id}`} onClick={() => track("workspace_resumed")}>{c.title || tl("گفتگوی بدون عنوان", "Untitled chat")}</Link></li>)}</ul>
            </div>
          )}
        </aside>
      )}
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
        if (data) track("first_task_completed", { kind: "view", view: view.type }, { oncePerPage: true });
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
      {load.state === "ready" && view.type === "accounting_summary" && <AccountingView data={load.data as AccountingSummary} />}
      {load.state === "ready" && view.type === "property_list" && <PropertiesView data={load.data as PropertyList} />}
      {load.state === "ready" && view.type === "voice_projects" && <VoiceView data={load.data as VoiceProjects} />}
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
            <tr key={b.type}><td>{creditModuleName(b.type, locale)}</td><td>{fmt(b.count)}</td><td><span className="cc-bar" style={{ inlineSize: `${(Math.max(0, b.creditsSpent) / max) * 100}%` }} aria-hidden="true" />{fmt(b.creditsSpent)}</td></tr>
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
      <button type="button" onClick={() => { track("v2_mode_selected"); setHomePreference("v2"); location.reload(); }}>{tl("امتحان خانه هوش مصنوعی", "Try the AI Home")}</button>
    </div>
  );
}

const numberFor = (locale: string) => (n: number) => n.toLocaleString(locale === "fa" ? "fa-IR" : locale);

function AccountingView({ data }: { data: AccountingSummary }) {
  const { tl, locale } = useApp();
  const fmt = numberFor(locale);
  const max = Math.max(1, ...data.trend.flatMap((t) => [t.revenue, t.expense]));
  return (
    <div className="cc-view">
      <p className="cc-source">{tl("مبالغ به ارز اصلی دفتر حسابداری شما", "Amounts in your ledger's main currency")}</p>
      <dl className="cc-stats">
        <div><dt>{tl("درآمد این ماه", "Revenue this month")}</dt><dd>{fmt(data.monthRevenue)}</dd></div>
        <div><dt>{tl("هزینه این ماه", "Expenses this month")}</dt><dd>{fmt(data.monthExpense)}</dd></div>
        <div><dt>{tl("سود خالص", "Net profit")}</dt><dd className={data.monthNetProfit < 0 ? "neg" : ""}>{fmt(data.monthNetProfit)}</dd></div>
        <div><dt>{tl("موجودی نقد", "Cash balance")}</dt><dd>{fmt(data.cashBalance)}</dd></div>
        <div><dt>{tl("مطالبات", "Receivables")}</dt><dd>{fmt(data.receivablesOutstanding)}</dd></div>
        <div><dt>{tl("بدهی‌ها", "Payables")}</dt><dd>{fmt(data.payablesOutstanding)}</dd></div>
      </dl>
      {data.trend.length > 0 && (
        <table className="cc-table">
          <caption className="sr-only">{tl("روند درآمد و هزینه", "Revenue and expense trend")}</caption>
          <thead><tr><th>{tl("ماه", "Month")}</th><th>{tl("درآمد", "Revenue")}</th><th>{tl("هزینه", "Expenses")}</th></tr></thead>
          <tbody>{data.trend.map((t) => (
            <tr key={t.label}><td>{t.label}</td>
              <td><span className="cc-bar" style={{ inlineSize: `${(t.revenue / max) * 100}%` }} aria-hidden="true" />{fmt(t.revenue)}</td>
              <td><span className="cc-bar exp" style={{ inlineSize: `${(t.expense / max) * 100}%` }} aria-hidden="true" />{fmt(t.expense)}</td></tr>
          ))}</tbody>
        </table>
      )}
      <h3 className="cc-subhead">{tl("فاکتورهای سررسید گذشته", "Overdue invoices")} ({fmt(data.overdueInvoices.length)})</h3>
      {data.overdueInvoices.length ? (
        <ul className="cc-list">{data.overdueInvoices.slice(0, 10).map((i) => <li key={i.id}><span className="cc-list-main"><bdi>{i.invoiceNumber}</bdi> · <bdi>{i.contactName}</bdi></span><span>{fmt(i.total)}</span></li>)}</ul>
      ) : <p className="cc-source">{tl("فاکتور سررسید گذشته‌ای ندارید.", "No overdue invoices.")}</p>}
    </div>
  );
}

const LISTING: Record<string, [string, string]> = { sell: ["فروش", "Sale"], rent: ["اجاره", "Rent"], short_term_rent: ["اجاره کوتاه‌مدت", "Short-term rent"] };
const STATUS: Record<string, [string, string]> = { available: ["موجود", "Available"], pending: ["در جریان", "Pending"], sold: ["فروخته شد", "Sold"], rented: ["اجاره رفت", "Rented"] };

function PropertiesView({ data }: { data: PropertyList }) {
  const { tl, locale } = useApp();
  const fmt = numberFor(locale);
  const [status, setStatus] = useState("all");
  const label = (m: Record<string, [string, string]>, k: string) => (m[k] ? tl(m[k][0], m[k][1]) : k);
  if (!data.properties.length) return <div className="cc-empty"><p>{tl("هنوز فایل ملکی ثبت نکرده‌اید.", "No property listings yet.")}</p><Link href="/crm?tab=properties">{tl("افزودن اولین ملک", "Add your first property")}</Link></div>;
  const statuses = Array.from(new Set(data.properties.map((p) => p.status)));
  const rows = data.properties.filter((p) => status === "all" || p.status === status);
  return (
    <div className="cc-view">
      <label className="cc-filter">{tl("وضعیت", "Status")}
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">{tl("همه", "All")} ({fmt(data.properties.length)})</option>
          {statuses.map((s) => <option key={s} value={s}>{label(STATUS, s)} ({fmt(data.properties.filter((p) => p.status === s).length)})</option>)}
        </select>
      </label>
      <div className="cc-cards">{rows.slice(0, 60).map((p) => (
        <article key={p.id} className="cc-prop">
          <strong><bdi>{p.title}</bdi></strong>
          <small>{label(LISTING, p.listingType)} · {p.city ? <bdi>{p.city}</bdi> : "—"}{p.bedrooms != null && <> · <bdi>{tl(`${fmt(p.bedrooms)} خواب`, `${fmt(p.bedrooms)} bd`)}</bdi></>}</small>
          <span className="cc-prop-foot"><em>{label(STATUS, p.status)}</em>{p.price ? <b>{fmt(p.price)} {p.currency === "IRT" ? tl("تومان", "Toman") : p.currency}</b> : null}</span>
        </article>
      ))}</div>
      {rows.length > 60 && <p className="cc-source">{tl(`۶۰ مورد از ${fmt(rows.length)} نشان داده شد.`, `Showing 60 of ${rows.length}.`)}</p>}
    </div>
  );
}

function VoiceView({ data }: { data: VoiceProjects }) {
  const { tl, locale } = useApp();
  const fmt = numberFor(locale);
  const active = data.projects.filter((p) => !p.archivedAt);
  return (
    <div className="cc-view">
      {typeof data.credits === "number" && <dl className="cc-stats"><div><dt>{tl("اعتبار قابل استفاده", "Credits available")}</dt><dd>{fmt(data.credits)}</dd></div><div><dt>{tl("پروژه‌های فعال", "Active projects")}</dt><dd>{fmt(active.length)}</dd></div></dl>}
      {active.length ? (
        <ul className="cc-list">{active.slice(0, 30).map((p) => (
          <li key={p.id}><bdi>{p.name}</bdi><span>{new Date(p.updatedAt).toLocaleDateString(locale === "fa" ? "fa-IR" : locale)}</span></li>
        ))}</ul>
      ) : <div className="cc-empty"><p>{tl("هنوز پروژه صوتی ندارید.", "No voice projects yet.")}</p></div>}
      <Link href="/voice-studio" className="cc-cta">{tl("ساخت صدای جدید در استودیو صدا", "Create a new voice in Voice Studio")}</Link>
    </div>
  );
}

/**
 * A step the assistant proposed (e.g. create a CRM task). Nothing runs until
 * the user confirms here; the server checks owner, expiry and permission again
 * and runs it once (a repeated click answers 409 with the real status).
 */
function ActionCard({ action }: { action: ProposedAction }) {
  const { tl } = useApp();
  const expired = new Date(action.expiresAt).getTime() < Date.now();
  const [state, setState] = useState<ActionState>(expired ? "expired" : "pending");
  const [error, setError] = useState<string | null>(null);
  async function resolve(confirm: boolean) {
    if (state !== "pending") return;
    setState("running"); setError(null);
    try {
      const res = await fetch(`/api/orchestrator/action/${encodeURIComponent(action.id)}`, { method: confirm ? "POST" : "DELETE", credentials: "include" });
      if (res.status === 401) { location.assign("/login?redirect=/home"); return; }
      const body = await res.json().catch(() => ({}));
      const next = actionOutcome(confirm, res.status, typeof body.status === "string" ? body.status : undefined);
      if (next === "failed" || next === "pending") setError(typeof body.error === "string" ? body.error : null);
      if (confirm && next === "executed") track("action_confirmed", { outcome: next });
      else if (next === "failed" || next === "denied" || next === "expired") track("action_failed", { outcome: next });
      setState(next);
    } catch { setState(confirm ? "failed" : "pending"); }
  }
  const text: Record<ActionState, string> = {
    pending: tl("این کار فقط با تأیید شما انجام می‌شود.", "This runs only if you confirm."),
    running: tl("در حال انجام…", "Working…"),
    executed: tl("انجام شد.", "Done."),
    rejected: tl("لغو شد؛ کاری انجام نشد.", "Cancelled — nothing was changed."),
    failed: tl("انجام نشد؛ تغییری ثبت نشد.", "Couldn't be done — nothing was changed."),
    expired: tl("این درخواست منقضی شده؛ دوباره بخواهید.", "This request expired — ask again."),
    denied: tl("این کار در دسترسی فعلی شما مجاز نیست.", "Your current access doesn't allow this."),
  };
  return (
    <div className={`cc-action state-${state}`} role="group" aria-label={tl("کار پیشنهادی", "Proposed action")}>
      <small className="cc-action-tag">{tl("کار پیشنهادی", "Proposed action")}</small>
      <p dir="auto">{action.summary}</p>
      <small role="status">{text[state]}{error ? ` (${error})` : ""}</small>
      {(state === "pending" || state === "running") && (
        <div className="cc-action-buttons">
          <button type="button" className="confirm" disabled={state === "running"} onClick={() => void resolve(true)}>{tl("تأیید و انجام", "Confirm")}</button>
          <button type="button" disabled={state === "running"} onClick={() => void resolve(false)}>{tl("لغو", "Cancel")}</button>
        </div>
      )}
    </div>
  );
}
