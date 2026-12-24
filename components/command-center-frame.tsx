"use client";
// The Command Center's own full-bleed frame (locked reference layout): left
// navigation rail, utility header and the decorative room behind the stage.
// Every entry is a real link or control; the room art is aria-hidden and
// pointer-events:none. Session, subscription gate and banners come from the
// shared LiveFrame, exactly as on every other signed-in page.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/site-link";
import { BookOpen, Bot, CandlestickChart, ChevronDown, ChevronRight, Crown, Database, FolderOpen, GraduationCap, Grid2x2, Home, LogOut, Menu, PanelLeftOpen, Play, Search, Settings, Users, Calculator, AudioLines, BarChart3, X, CreditCard, TrendingUp, MessageSquare, Trash2, Plus, MessagesSquare, Share2, Layers, Sparkles, History, UserRound } from "lucide-react";
import { useApp } from "./providers";
import { useShell } from "./live-shell-context";
import { LiveFrame, NotificationBell, useLiveCredits, useLiveProjects } from "./live-shell-widgets";
import { Command, Modal } from "./ui";
import { ModuleDirectory } from "./module-directory";
import { V2Context } from "./v2-kit";
import { wheelToSide } from "./scroll-bar-nav";
import { planName } from "@/lib/labels";

// Imported, not /public: behind aifekr.com only /_v2/* reaches this app, and
// bundled assets carry that prefix (public files would 404 there).
import roomArt from "@/assets/command-center/room.webp";
import pedestalArt from "@/assets/command-center/pedestal.webp";
const ROOM = roomArt.src;

// Plans can arrive with their code as the name (e.g. STUDENT_QUARTERLY); show words instead.
const planLabel = (name: string, fa: boolean) => planName(name, fa ? "fa" : "en");

export function CommandCenterFrame({ children, path = "/home" }: { children: React.ReactNode; path?: string }) {
  const { tl, locale } = useApp();
  const shell = useShell()!;
  const credits = useLiveCredits(shell.user.credits ?? 0);
  const { list: projects } = useLiveProjects(true);
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [workspaces, setWorkspaces] = useState(true);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [directory, setDirectory] = useState(false);
  const [palette, setPalette] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  // Sidebar preference is remembered; the mobile drawer closes on navigation.
  useEffect(() => { if (localStorage.getItem("aifekr_ccx_collapsed") === "1") setCollapsed(true); }, []);
  useEffect(() => { localStorage.setItem("aifekr_ccx_collapsed", collapsed ? "1" : "0"); }, [collapsed]);
  useEffect(() => { setDrawer(false); }, [path]);
  // Keep the selected section pill (CRM, Real Estate, Accounting, Fitness…) in view on narrow screens.
  useEffect(() => {
    const show = () => document.querySelector<HTMLElement>(".ccx-page :is(.suite-sidebar a.selected, .module-tabs a[aria-current=page], .module-tabs a.selected)")?.scrollIntoView({ block: "nearest", inline: "center" });
    const t = window.setTimeout(show, 60);
    const onClick = (e: MouseEvent) => { if ((e.target as HTMLElement).closest?.(".ccx-page :is(.suite-sidebar, .module-tabs)")) window.setTimeout(show, 120); };
    document.addEventListener("click", onClick);
    // A mouse wheel over a section menu moves it sideways (not passive: the page must not scroll too).
    const onWheel = (e: WheelEvent) => { const bar = (e.target as HTMLElement).closest?.<HTMLElement>(".ccx-page :is(.suite-sidebar, .module-tabs)"); if (bar) wheelToSide(bar, e); };
    document.addEventListener("wheel", onWheel, { passive: false });
    return () => { window.clearTimeout(t); document.removeEventListener("click", onClick); document.removeEventListener("wheel", onWheel); };
  }, [path]);
  // Recent chats, as in the classic sidebar: follows new/renamed chats; a chat can be deleted (DELETE /api/chat/history/:id).
  const router = useRouter();
  const [recent, setRecent] = useState(shell.conversations ?? []);
  // Conversations are open by default so recent chats are always one glance away.
  const [chatsOpen, setChatsOpen] = useState(true);
  // Remember a closed Conversations list across pages (the frame remounts on every navigation).
  useEffect(() => { try { if (localStorage.getItem("aifekr_ccx_chats") === "0") setChatsOpen(false); } catch {} }, []);
  const toggleChats = () => setChatsOpen((o) => { try { localStorage.setItem("aifekr_ccx_chats", o ? "0" : "1"); } catch {} return !o; });
  const [chatQuery, setChatQuery] = useState("");
  const newChat = (e: React.MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); router.push("/chat?new=" + Date.now()); };
  useEffect(() => {
    const onHistory = (e: Event) => {
      const item = (e as CustomEvent<{ id: string; title?: string; updatedAt: string; projectId?: string | null }>).detail;
      if (item?.id) setRecent((prev) => [{ ...(prev.find((c) => c.id === item.id) ?? { title: null, projectId: null }), ...item }, ...prev.filter((c) => c.id !== item.id)].slice(0, 30) as typeof prev);
    };
    addEventListener("aifekr:chat-history-updated", onHistory);
    return () => removeEventListener("aifekr:chat-history-updated", onHistory);
  }, []);
  async function removeChat(id: string) {
    if (!confirm(tl("این گفتگو برای همیشه پاک شود؟", "Delete this chat permanently?"))) return;
    const response = await fetch(`/api/chat/history/${encodeURIComponent(id)}`, { method: "DELETE", credentials: "include" }).catch(() => null);
    if (!response?.ok) { alert(tl("پاک کردن گفتگو انجام نشد؛ دوباره تلاش کنید.", "Could not delete the chat; please try again.")); return; }
    setRecent((prev) => prev.filter((c) => c.id !== id));
    if (path === "/chat/" + id) router.push("/chat");
  }
  const fmt = (n: number) => n.toLocaleString(locale === "fa" ? "fa-IR" : locale);

  useEffect(() => {
    const open = () => setDirectory(true);
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((p) => !p); } if (e.key === "Escape") { setMenu(false); setDrawer(false); }
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "n") { e.preventDefault(); router.push("/chat?new=" + Date.now()); } };
    addEventListener("aifekr:directory", open); addEventListener("keydown", key);
    return () => { removeEventListener("aifekr:directory", open); removeEventListener("keydown", key); };
  }, []);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    addEventListener("mousedown", close); return () => removeEventListener("mousedown", close);
  }, [menu]);
  async function logout() {
    const r = await fetch("/api/auth/logout", { method: "POST", credentials: "include" }).catch(() => null);
    if (r?.ok) location.assign("/login"); else alert(tl("خروج انجام نشد؛ دوباره تلاش کنید.", "Unable to log out. Please retry."));
  }

  const ws = [
    { href: "/create", icon: Play, tone: "orange", label: tl("استودیو محتوا", "Content Studio") },
    { href: "/voice", icon: AudioLines, tone: "pink", label: tl("ساخت صدا", "Create voice") },
    { href: "/crm", icon: BarChart3, tone: "blue", label: tl("کسب‌وکار و CRM", "Business & CRM") },
    // Real estate only for real-estate businesses (and admins); the direct link keeps working for everyone.
    ...(["real-estate", "construction"].includes(shell.user.industrySlug ?? "") || shell.user.role === "ADMIN" || shell.user.role === "SUPER_ADMIN"
      ? [{ href: "/crm?tab=properties", icon: Home, tone: "green", label: tl("املاک", "Real Estate") }] : []),
    { href: "/learn", icon: GraduationCap, tone: "violet", label: tl("آموزش", "Education") },
    { href: "/student", icon: BookOpen, tone: "blue", label: tl("فضای دانشجویی", "Student workspace") },
    { href: "/accounting", icon: Calculator, tone: "slate", label: tl("حسابداری", "Accounting") },
    // Same rule as the other sidebar: the server decides who has the trade module.
    ...(shell.user.tradeEnabled ? [{ href: "/trade", icon: CandlestickChart, tone: "green", label: tl("ترید و بازارها", "Trading & markets") }] : []),
    { href: "/seo", icon: TrendingUp, tone: "orange", label: tl("سئو و وب‌سایت", "SEO & Website") },
    { href: "/social", icon: Share2, tone: "violet", label: tl("مدیریت شبکه‌های اجتماعی", "Social media") },
  ];
  // Which menu entry is the current page (Real Estate is the CRM's properties tab).
  const home = path === "/home";
  const [tab, setTab] = useState("");
  useEffect(() => { setTab(new URLSearchParams(location.search).get("tab") || ""); }, [path]);
  const under = (base: string) => path === base || path.startsWith(base + "/");
  const activeWs = (href: string) => {
    if (href === "/crm?tab=properties") return under("/crm") && tab === "properties";
    if (href === "/crm") return under("/crm") && tab !== "properties";
    if (href === "/create") return under("/create") || ["/image/generate", "/video/generate", "/music/generate", "/video-factory", "/gallery"].some(under);
    if (href === "/voice") return under("/voice") || under("/voice-studio");
    if (href === "/learn") return under("/learn");
    if (href === "/seo") return under("/seo") || under("/website-designer");
    return under(href);
  };
  const cur = (on: boolean) => (on ? { "aria-current": "page" as const } : {});
  const initial = (shell.user.name || "").trim().charAt(0) || "✦";
  // Credits bar: real share of AI credits left versus credits spent in the last 30 days
  // (/api/credits/usage-summary). Hidden until that answer arrives.
  const [creditBar, setCreditBar] = useState<number | null>(null);
  useEffect(() => {
    fetch("/api/credits/usage-summary", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)).then((d) => {
      const left = d?.wallets?.aiCredits, spent = d?.totalCreditsSpent30d;
      if (typeof left === "number" && typeof spent === "number" && left + spent > 0) setCreditBar(Math.round((left / (left + spent)) * 100));
    }).catch(() => {});
  }, []);

  return (
    <LiveFrame path={path}>
      <div style={{ ["--cc-pedestal" as string]: `url(${pedestalArt.src})` }} className={`ccx ${home ? "" : "ccx-module"} ${collapsed ? "ccx-collapsed" : ""} ${drawer ? "ccx-drawer-open" : ""}`}>
        <a className="skip-link" href="#ccx-main">{tl("رفتن به محتوا", "Skip to content")}</a>
        <aside className="ccx-rail" aria-label={tl("ناوبری اصلی", "Main navigation")}>
          <div className="ccx-rail-top">
            <Link href="/home" className="ccx-logo" aria-label="AIFekr"><span aria-hidden="true">✦</span><b>AIFekr</b></Link>
            <button type="button" className="ccx-close" onClick={() => { if (drawer) setDrawer(false); else setCollapsed((c) => !c); }} aria-label={collapsed ? tl("باز کردن منو", "Expand sidebar") : tl("بستن منو", "Collapse sidebar")} aria-expanded={!collapsed}>
              {collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <X size={18} aria-hidden="true" />}
            </button>
          </div>
          <Link href="/chat?new=1" onClick={newChat} className="ccx-newchat"><Plus size={20} aria-hidden="true" /><span>{tl("گفتگوی جدید", "New conversation")}</span><kbd aria-hidden="true">N</kbd></Link>
          <nav className="ccx-nav">
            <Link href="/home" className={`ccx-home ${home ? "" : "ccx-home-off"}`} {...cur(home)}><Home size={22} aria-hidden="true" /><span>{tl("خانه", "Home")}</span></Link>
            <button type="button" className="ccx-item ccx-conv-head" aria-expanded={chatsOpen} aria-controls="ccx-conv" onClick={toggleChats} {...cur(path === "/chat" || path.startsWith("/chat/"))}><MessagesSquare size={22} aria-hidden="true" /><span>{tl("گفتگوها", "Conversations")}</span><ChevronDown size={18} aria-hidden="true" className="ccx-chev" /></button>
            {chatsOpen && (
              <div id="ccx-conv" className="ccx-conv">
                {recent.filter((c) => !c.projectId).length > 5 && <input type="search" className="ccx-conv-search" value={chatQuery} onChange={(e) => setChatQuery(e.target.value)} placeholder={tl("جستجوی گفتگو…", "Search chats…")} aria-label={tl("جستجوی گفتگو", "Search chats")} />}
                <ul className="ccx-sub ccx-chats">
                  {(() => { const list = recent.filter((c) => !c.projectId && (!chatQuery.trim() || (c.title || "").toLowerCase().includes(chatQuery.trim().toLowerCase()))); return list.length ? list.slice(0, chatQuery ? 30 : 6).map((c) => (
                    <li key={c.id}><Link href={"/chat/" + c.id} {...cur(path === "/chat/" + c.id)}><MessageSquare size={14} aria-hidden="true" /><span>{c.title || shell.copy.untitledChat}</span></Link><button type="button" className="ccx-del" onClick={() => void removeChat(c.id)} aria-label={tl("پاک کردن گفتگو", "Delete chat")} title={tl("پاک کردن گفتگو", "Delete chat")}><Trash2 size={14} aria-hidden="true" /></button></li>
                  )) : <li className="ccx-muted">{chatQuery ? tl("گفتگویی پیدا نشد.", "No matching chats.") : tl("هنوز گفتگویی ندارید؛ با «گفتگوی جدید» شروع کنید.", "No chats yet — start with “New conversation”.")}</li>; })()}
                  <li><Link href="/chat" className="ccx-all">{tl("همهٔ گفتگوها", "All conversations")}</Link></li>
                </ul>
              </div>
            )}
            <button type="button" className="ccx-group-head" aria-expanded={workspaces} aria-controls="ccx-ws" onClick={() => setWorkspaces((w) => !w)}>
              <LayersIcon /><span>{tl("فضاهای کاری", "Workspaces")}</span><ChevronDown size={18} aria-hidden="true" className="ccx-chev" />
            </button>
            {workspaces && (
              <ul id="ccx-ws" className="ccx-group">
                {ws.map((w) => <li key={w.href}><Link href={w.href} {...cur(activeWs(w.href))}><span className={`ccx-wsicon tone-${w.tone}`}><w.icon size={16} aria-hidden="true" /></span><span>{w.label}</span></Link></li>)}
                <li><button type="button" onClick={() => setDirectory(true)}><span className="ccx-wsicon plain"><Grid2x2 size={18} aria-hidden="true" /></span><span>{tl("برنامه‌های بیشتر", "More Apps")}</span></button></li>
              </ul>
            )}
            <Link href="/agents" className="ccx-item" {...cur(under("/agents"))}><Bot size={22} aria-hidden="true" /><span>{tl("عامل‌های هوشمند", "AI Agents")}</span></Link>
            <button type="button" className="ccx-item" aria-expanded={projectsOpen} onClick={() => setProjectsOpen((p) => !p)}><FolderOpen size={22} aria-hidden="true" /><span>{tl("پروژه‌ها", "Projects")}</span></button>
            {projectsOpen && (
              <ul className="ccx-sub">
                {projects?.length ? projects.slice(0, 8).map((p) => <li key={p.id}><Link href={"/chat?project=" + p.id}>{p.name}</Link></li>) : <li className="ccx-muted">{tl("هنوز پروژه‌ای ندارید.", "No projects yet.")}</li>}
              </ul>
            )}
            <span className="ccx-item ccx-unavailable" aria-disabled="true" title={tl("هنوز در دسترس نیست", "Not available yet")}><Database size={22} aria-hidden="true" /><span>{tl("فایل‌ها و دانش", "Files & Knowledge")}</span><em>{tl("به‌زودی", "Soon")}</em></span>
            <Link href="/organization/onboarding" className="ccx-item" {...cur(under("/organization"))}><Users size={22} aria-hidden="true" /><span>{tl("تیم", "Team")}</span></Link>
            <Link href="/settings" className="ccx-item" {...cur(under("/settings"))}><Settings size={22} aria-hidden="true" /><span>{tl("تنظیمات", "Settings")}</span></Link>
          </nav>
          <Link href="/credits" className="ccx-plan">
            <span className="ccx-plan-row"><Crown size={20} aria-hidden="true" /><b>{tl(`AIFekr ${planLabel(shell.user.planName, true)}`, `AIFekr ${planLabel(shell.user.planName, false)}`)}</b><ChevronRight size={16} aria-hidden="true" className="ccx-chev-r" /></span>
            <span className="ccx-plan-row"><span>{tl(`${fmt(credits)} اعتبار`, `${fmt(credits)} Credits`)}</span><ChevronRight size={16} aria-hidden="true" className="ccx-chev-r" /></span>
            {creditBar !== null && <span className="ccx-bar" role="img" aria-label={tl(`${fmt(creditBar)}٪ از اعتبار ۳۰ روز اخیر باقی مانده`, `${creditBar}% of the last 30 days' credits left`)}><i style={{ inlineSize: `${creditBar}%` }} /></span>}
          </Link>
        </aside>
        {drawer && <button type="button" className="ccx-scrim" aria-label={tl("بستن منو", "Close menu")} onClick={() => setDrawer(false)} />}
        <div className="ccx-main" id="ccx-main">
          <div className="ccx-room" aria-hidden="true" style={{ backgroundImage: `url(${ROOM})` }} />
          <header className="ccx-top">
            <button type="button" className="ccx-menu" onClick={() => setDrawer(true)} aria-label={tl("منو", "Menu")}><Menu size={22} aria-hidden="true" /></button>
            <Link href="/chat?new=1" onClick={newChat} className="ccx-newchat-top" aria-label={tl("گفتگوی جدید", "New conversation")}><Plus size={20} aria-hidden="true" /><span>{tl("گفتگوی جدید", "New chat")}</span></Link>
            <div className="ccx-utils">
              <button type="button" className="ccx-round" onClick={() => setPalette(true)} aria-label={tl("جستجو", "Search")} title="Ctrl/⌘ K"><Search size={22} aria-hidden="true" /></button>
              <span className="ccx-bell"><NotificationBell /></span>
              <div className="ccx-profile" ref={menuRef}>
                <button type="button" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu} aria-label={tl("حساب کاربری", "Account")}>
                  <span className="ccx-avatar" aria-hidden="true">{initial}</span><ChevronDown size={16} aria-hidden="true" />
                </button>
                {menu && (
                  <div className="ccx-menu-pop" role="menu">
                    <p className="ccx-menu-name">{shell.user.name || tl("حساب شما", "Your account")}<small>{planLabel(shell.user.planName, shell.lang === "fa")}</small></p>
                    <Link role="menuitem" href="/settings"><Settings size={16} aria-hidden="true" />{tl("تنظیمات", "Settings")}</Link>
                    <Link role="menuitem" href="/plans"><CreditCard size={16} aria-hidden="true" />{tl("پلن و اشتراک", "Plan & billing")}</Link>
                    <Link role="menuitem" href="/learn"><BookOpen size={16} aria-hidden="true" />{tl("راهنما و آموزش", "Help & learning")}</Link>
                    <button role="menuitem" type="button" onClick={() => void logout()}><LogOut size={16} aria-hidden="true" />{tl("خروج", "Log out")}</button>
                  </div>
                )}
              </div>
            </div>
          </header>
          <V2Context.Provider value={true}>{children}</V2Context.Provider>
        </div>
        <nav className="ccx-tabbar" aria-label={tl("ناوبری پایین", "Bottom navigation")}>
          <Link href="/home" {...cur(home)}><Home size={22} aria-hidden="true" /><span>{tl("خانه", "Home")}</span></Link>
          <button type="button" onClick={() => setDrawer(true)} aria-current={ws.some((w) => activeWs(w.href)) ? "page" : undefined}><Layers size={22} aria-hidden="true" /><span>{tl("فضاهای کاری", "Workspaces")}</span></button>
          <Link href="/chat?new=1" onClick={newChat} className="ccx-tab-ai" aria-label={tl("گفتگوی هوش مصنوعی", "AI chat")}><i aria-hidden="true"><Sparkles size={26} /></i><span>{tl("گفتگوی هوش مصنوعی", "AI chat")}</span></Link>
          <Link href="/notifications" {...cur(path === "/notifications")}><History size={22} aria-hidden="true" /><span>{tl("فعالیت‌ها", "Activity")}</span></Link>
          <Link href="/settings" {...cur(under("/settings"))}><UserRound size={22} aria-hidden="true" /><span>{tl("حساب کاربری", "Account")}</span></Link>
        </nav>
        {directory && <Modal title={tl("همه برنامه‌ها", "All apps")} onClose={() => setDirectory(false)}><ModuleDirectory compact onNavigate={() => setDirectory(false)} /></Modal>}
        {palette && <Command onClose={() => setPalette(false)} />}
      </div>
    </LiveFrame>
  );
}

function LayersIcon() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5" /><path d="m3 16 9 5 9-5" /></svg>;
}
