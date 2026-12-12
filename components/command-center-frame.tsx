"use client";
// The Command Center's own full-bleed frame (locked reference layout): left
// navigation rail, utility header and the decorative room behind the stage.
// Every entry is a real link or control; the room art is aria-hidden and
// pointer-events:none. Session, subscription gate and banners come from the
// shared LiveFrame, exactly as on every other signed-in page.
import { useEffect, useRef, useState } from "react";
import Link from "@/components/site-link";
import { BookOpen, Bot, ChevronDown, ChevronRight, Crown, Database, FolderOpen, GraduationCap, Grid2x2, Home, LogOut, Menu, PanelLeftOpen, Play, Search, Settings, Users, Calculator, BarChart3, X, CreditCard } from "lucide-react";
import { useApp } from "./providers";
import { useShell } from "./live-shell-context";
import { LiveFrame, NotificationBell, useLiveCredits, useLiveProjects } from "./live-shell-widgets";
import { Command, Modal } from "./ui";
import { ModuleDirectory } from "./module-directory";

// Imported, not /public: behind aifekr.com only /_v2/* reaches this app, and
// bundled assets carry that prefix (public files would 404 there).
import roomArt from "@/assets/command-center/room.webp";
import pedestalArt from "@/assets/command-center/pedestal.webp";
const ROOM = roomArt.src;

export function CommandCenterFrame({ children }: { children: React.ReactNode }) {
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
  const fmt = (n: number) => n.toLocaleString(locale === "fa" ? "fa-IR" : locale);

  useEffect(() => {
    const open = () => setDirectory(true);
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((p) => !p); } if (e.key === "Escape") { setMenu(false); setDrawer(false); } };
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
    { href: "/crm", icon: BarChart3, tone: "blue", label: tl("کسب‌وکار و CRM", "Business & CRM") },
    { href: "/crm?tab=properties", icon: Home, tone: "green", label: tl("املاک", "Real Estate") },
    { href: "/learn", icon: GraduationCap, tone: "violet", label: tl("آموزش", "Education") },
    { href: "/accounting", icon: Calculator, tone: "slate", label: tl("حسابداری", "Accounting") },
  ];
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
    <LiveFrame path="/home">
      <div style={{ ["--cc-pedestal" as string]: `url(${pedestalArt.src})` }} className={`ccx ${collapsed ? "ccx-collapsed" : ""} ${drawer ? "ccx-drawer-open" : ""}`}>
        <a className="skip-link" href="#ccx-main">{tl("رفتن به محتوا", "Skip to content")}</a>
        <aside className="ccx-rail" aria-label={tl("ناوبری اصلی", "Main navigation")}>
          <div className="ccx-rail-top">
            <Link href="/home" className="ccx-logo" aria-label="AIFekr"><span aria-hidden="true">✦</span><b>AIFekr</b></Link>
            <button type="button" className="ccx-close" onClick={() => { if (drawer) setDrawer(false); else setCollapsed((c) => !c); }} aria-label={collapsed ? tl("باز کردن منو", "Expand sidebar") : tl("بستن منو", "Collapse sidebar")} aria-expanded={!collapsed}>
              {collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <X size={18} aria-hidden="true" />}
            </button>
          </div>
          <nav className="ccx-nav">
            <Link href="/home" className="ccx-home" aria-current="page"><Home size={22} aria-hidden="true" /><span>{tl("خانه", "Home")}</span></Link>
            <button type="button" className="ccx-group-head" aria-expanded={workspaces} aria-controls="ccx-ws" onClick={() => setWorkspaces((w) => !w)}>
              <LayersIcon /><span>{tl("فضاهای کاری", "Workspaces")}</span><ChevronDown size={18} aria-hidden="true" className="ccx-chev" />
            </button>
            {workspaces && (
              <ul id="ccx-ws" className="ccx-group">
                {ws.map((w) => <li key={w.href}><Link href={w.href}><span className={`ccx-wsicon tone-${w.tone}`}><w.icon size={16} aria-hidden="true" /></span><span>{w.label}</span></Link></li>)}
                <li><button type="button" onClick={() => setDirectory(true)}><span className="ccx-wsicon plain"><Grid2x2 size={18} aria-hidden="true" /></span><span>{tl("برنامه‌های بیشتر", "More Apps")}</span></button></li>
              </ul>
            )}
            <Link href="/agents" className="ccx-item"><Bot size={22} aria-hidden="true" /><span>{tl("عامل‌های هوشمند", "AI Agents")}</span></Link>
            <button type="button" className="ccx-item" aria-expanded={projectsOpen} onClick={() => setProjectsOpen((p) => !p)}><FolderOpen size={22} aria-hidden="true" /><span>{tl("پروژه‌ها", "Projects")}</span></button>
            {projectsOpen && (
              <ul className="ccx-sub">
                {projects?.length ? projects.slice(0, 8).map((p) => <li key={p.id}><Link href={"/chat?project=" + p.id}>{p.name}</Link></li>) : <li className="ccx-muted">{tl("هنوز پروژه‌ای ندارید.", "No projects yet.")}</li>}
              </ul>
            )}
            <span className="ccx-item ccx-unavailable" aria-disabled="true" title={tl("هنوز در دسترس نیست", "Not available yet")}><Database size={22} aria-hidden="true" /><span>{tl("فایل‌ها و دانش", "Files & Knowledge")}</span><em>{tl("به‌زودی", "Soon")}</em></span>
            <Link href="/organization" className="ccx-item"><Users size={22} aria-hidden="true" /><span>{tl("تیم", "Team")}</span></Link>
          </nav>
          <Link href="/credits" className="ccx-plan">
            <span className="ccx-plan-row"><Crown size={20} aria-hidden="true" /><b>{tl(`AIFekr ${shell.user.planName}`, `AIFekr ${shell.user.planName}`)}</b><ChevronRight size={16} aria-hidden="true" className="ccx-chev-r" /></span>
            <span className="ccx-plan-row"><span>{tl(`${fmt(credits)} اعتبار`, `${fmt(credits)} Credits`)}</span><ChevronRight size={16} aria-hidden="true" className="ccx-chev-r" /></span>
            {creditBar !== null && <span className="ccx-bar" role="img" aria-label={tl(`${fmt(creditBar)}٪ از اعتبار ۳۰ روز اخیر باقی مانده`, `${creditBar}% of the last 30 days' credits left`)}><i style={{ inlineSize: `${creditBar}%` }} /></span>}
          </Link>
        </aside>
        {drawer && <button type="button" className="ccx-scrim" aria-label={tl("بستن منو", "Close menu")} onClick={() => setDrawer(false)} />}
        <div className="ccx-main" id="ccx-main">
          <div className="ccx-room" aria-hidden="true" style={{ backgroundImage: `url(${ROOM})` }} />
          <header className="ccx-top">
            <button type="button" className="ccx-menu" onClick={() => setDrawer(true)} aria-label={tl("منو", "Menu")}><Menu size={22} aria-hidden="true" /></button>
            <div className="ccx-utils">
              <button type="button" className="ccx-round" onClick={() => setPalette(true)} aria-label={tl("جستجو", "Search")} title="Ctrl/⌘ K"><Search size={22} aria-hidden="true" /></button>
              <span className="ccx-bell"><NotificationBell /></span>
              <div className="ccx-profile" ref={menuRef}>
                <button type="button" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu} aria-label={tl("حساب کاربری", "Account")}>
                  <span className="ccx-avatar" aria-hidden="true">{initial}</span><ChevronDown size={16} aria-hidden="true" />
                </button>
                {menu && (
                  <div className="ccx-menu-pop" role="menu">
                    <p className="ccx-menu-name">{shell.user.name || tl("حساب شما", "Your account")}<small>{shell.user.planName}</small></p>
                    <Link role="menuitem" href="/settings"><Settings size={16} aria-hidden="true" />{tl("تنظیمات", "Settings")}</Link>
                    <Link role="menuitem" href="/plans"><CreditCard size={16} aria-hidden="true" />{tl("پلن و اشتراک", "Plan & billing")}</Link>
                    <Link role="menuitem" href="/learn"><BookOpen size={16} aria-hidden="true" />{tl("راهنما و آموزش", "Help & learning")}</Link>
                    <button role="menuitem" type="button" onClick={() => void logout()}><LogOut size={16} aria-hidden="true" />{tl("خروج", "Log out")}</button>
                  </div>
                )}
              </div>
            </div>
          </header>
          {children}
        </div>
        {directory && <Modal title={tl("همه برنامه‌ها", "All apps")} onClose={() => setDirectory(false)}><ModuleDirectory compact onNavigate={() => setDirectory(false)} /></Modal>}
        {palette && <Command onClose={() => setPalette(false)} />}
      </div>
    </LiveFrame>
  );
}

function LayersIcon() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5" /><path d="m3 16 9 5 9-5" /></svg>;
}
