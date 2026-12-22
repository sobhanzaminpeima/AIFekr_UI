"use client";
import Link, { useSite } from "@/components/site-link";
import { doorOf, orderByDoor } from "@/lib/door-order";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "./providers";
import { Brand, Button, Command, Icon, Modal, RouteName } from "./ui";
import { recentChats } from "@/mocks/catalog";
import { TranslationKey, Locale } from "@/lib/i18n";
import { WebAppInstallButton } from "./webapp-install";
import { FeatureAnnouncement } from "./feature-announcement";
import { AdminNavigation } from "./admin-navigation";
import {ModuleDirectory} from './module-directory';
import { useShell } from "./live-shell-context";
import { GaBridge } from "./ga-bridge";
import { LiveFrame, NotificationBell, useLiveCredits, useLiveProjects } from "./live-shell-widgets";
import { uniqueSidebarTools } from "@/lib/sidebar-navigation";
const nav: [string, TranslationKey, string][] = [
  ["/home", "home", "LayoutDashboard"],
  ["/chat", "chat", "MessagesSquare"],
  ["/create", "create", "Sparkles"],
  ["/business", "business", "BriefcaseBusiness"],
  ["/seo", "seo", "Search"],
  ["/learn", "learn", "GraduationCap"],
  ["/fit/dashboard", "fit", "Dumbbell"],
];
export function Preferences() {
  const { locale, setLocale, themeChoice, setTheme, t } = useApp();
  const themes = { light: ["Sun", "روشن", "Light", "Hell", "Açık"], dark: ["Moon", "تاریک", "Dark", "Dunkel", "Koyu"], auto: ["Monitor", "خودکار", "Automatic", "Automatisch", "Otomatik"] } as const;
  const order = ["light", "dark", "auto"] as const;
  const choice = order.find((c) => c === themeChoice) ?? "auto";
  const themeName = `${t("theme")}: ${themes[choice][{ fa: 1, en: 2, de: 3, tr: 4 }[locale] as 1]}`;
  return (
    <div className="preferences">
      <select
        aria-label={t("language")}
        value={locale}
        onChange={(e) => setLocale(e.target.value as Locale)}
      >
        <option value="fa">فارسی</option>
        <option value="en">English</option>
        <option value="de">Deutsch</option>
        <option value="tr">Türkçe</option>
      </select>
      <button
        className="icon-btn"
        aria-label={themeName}
        title={themeName}
        onClick={() => setTheme(order[(order.indexOf(choice) + 1) % order.length])}
      >
        <Icon name={themes[choice][0]} size={18} />
      </button>
    </div>
  );
}
/**
 * The frame's sections on aifekr.com. /business has no page of its own there:
 * like the classic menu, it opens the CRM for accounts with business access
 * and the industry packs otherwise.
 */
function liveNavHref(href: string, _business: boolean, student = false) {
  if(href === "/fit/dashboard") return "/fitness";
  if(href === "/learn" && student) return "/student";
  if(href === "/academy") return "/learn";
  // Business always opens the business workspace inside the platform; without a business package it offers the packages there (live-crm UpgradeBanner) instead of leaving for the public /industry page.
  return href === "/business" ? "/crm" : href;
}
export function Shell({
  path,
  children,
}: {
  path: string;
  children: React.ReactNode;
}) {
  const app = useApp();
  const { t, fa, n, tl } = app;
  const newTag = ({ fa: "جدید", en: "New", de: "Neu", tr: "Yeni" } as Record<string, string>)[app.locale] ?? "New";
  // Live mode (signed in on aifekr.com): the same frame with the account's real data.
  const live = useShell();
  const liveCredits = useLiveCredits(live?.user.credits ?? 0);
  const credits = live ? liveCredits : app.credits;
  const projects = useLiveProjects(!!live);
  const initial = (live?.user.name || "").trim().charAt(0) || "✦";
  // Recent chats follow new and renamed conversations, as in the classic sidebar.
  const [recent, setRecent] = useState(live?.conversations ?? []);
  useEffect(() => {
    const onHistory = (e: Event) => {
      const item = (e as CustomEvent<{ id: string; title?: string; updatedAt: string; projectId?: string | null }>).detail;
      if (item?.id) setRecent((prev) => [{ ...(prev.find((c) => c.id === item.id) ?? { title: null, projectId: null }), ...item }, ...prev.filter((c) => c.id !== item.id)].slice(0, 30) as typeof prev);
    };
    addEventListener("aifekr:chat-history-updated", onHistory);
    return () => removeEventListener("aifekr:chat-history-updated", onHistory);
  }, []);
  // Saved chats can be removed from the sidebar (main site DELETE /api/chat/history/:id); "All" shows every recent chat.
  const [allRecent, setAllRecent] = useState(false);
  async function removeChat(id: string) {
    if (!confirm(tl("این گفتگو برای همیشه پاک شود؟", "Delete this chat permanently?"))) return;
    const response = await fetch(`/api/chat/history/${encodeURIComponent(id)}`, { method: "DELETE", credentials: "include" }).catch(() => null);
    if (!response?.ok) { alert(tl("پاک کردن گفتگو انجام نشد؛ دوباره تلاش کنید.", "Could not delete the chat; please try again.")); return; }
    setRecent((prev) => prev.filter((c) => c.id !== id));
    if (path === "/chat/" + id) router.push("/chat");
  }
  const [command, setCommand] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const [directory,setDirectory]=useState(false);
  const [loggingOut,setLoggingOut]=useState(false);
  async function logout(){setLoggingOut(true);try{const response=await fetch("/api/auth/logout",{method:"POST",credentials:"include"});if(!response.ok)throw Error("LOGOUT_FAILED");window.location.assign("/login");}catch{setLoggingOut(false);alert(tl("خروج انجام نشد؛ دوباره تلاش کنید.", "Unable to log out. Please retry."));}}
  // The home page's "All tools" opens the same directory.
  useEffect(()=>{const open=()=>setDirectory(true);window.addEventListener("aifekr:directory",open);return()=>window.removeEventListener("aifekr:directory",open);},[]);
  const router = useRouter();
  const admin = path.startsWith("/admin");
  const referenceWorkspace = !!live && !admin && /^\/(home|live|create|crm|seo|video-factory|credits|wallet|settings)(\/|$)/.test(path);
  const sidebarItems = nav.map(([href,key,icon])=>({href,label:live && key === "business" ? tl("CRM و مشتریان", "CRM & customers") : t(key),icon}));
  if(live && !admin) sidebarItems.splice(4,0,
    {href:"/voice",label:tl("ساخت صدا","Create voice"),icon:"AudioLines"},
    {href:"/video-factory",label:tl("کارخانه ویدیو","Video Factory"),icon:"Clapperboard"},
  );
  // Accounting has its own entry next to CRM, so business owners find the books without the module directory.
  if(live && !admin && !live.access.hideBusiness){
    const at = sidebarItems.findIndex(item => item.href === "/business");
    sidebarItems.splice(at + 1, 0, {href:"/accounting",label:tl("حسابداری و مالی","Accounting & finance"),icon:"Receipt"});
  }
  // AIFekr Trade sits with the finance tools; shown only when the module is on for this user (server decides).
  if(live && !admin && live.user.tradeEnabled){
    const at = sidebarItems.findIndex(item => item.href === "/seo");
    sidebarItems.splice(at < 0 ? sidebarItems.length : at, 0, {href:"/trade",label:tl("ترید و بازارها","Trading & markets"),icon:"TrendingUp"});
  }
  // For students "/learn" opens their workspace, so the academy (courses and certificates) needs its own entry.
  if(live && !admin && live.user.studentWorkspaceEnabled){
    const at = sidebarItems.findIndex(item => item.href === "/learn");
    sidebarItems.splice(at + 1, 0, {href:"/academy",label:tl("آکادمی و دوره‌ها","Academy & courses"),icon:"BookOpen"});
  }
  const navGroups = orderByDoor([
    { label: tl("فضای کار", "Workspace"), paths: ["/home", "/chat"] },
    { label: tl("تولید محتوا", "Content creation"), paths: ["/voice", "/create", "/video-factory"] },
    { label: tl("کسب‌وکار", "Business"), paths: ["/business", "/accounting", "/trade", "/seo"] },
    { label: tl("یادگیری و سلامت", "Learning & health"), paths: ["/learn", "/academy", "/fit/dashboard"] },
  // Same rule as the classic sidebar (main sidebarAccess): student and
  // fitness-only accounts without a CRM plan do not see business tools.
  ].filter(group => !(live?.access.hideBusiness && group.paths.includes("/business"))),
  // The user's main goal moves its group up; nothing is hidden.
  group => group.paths.includes("/create") ? "content" : group.paths.includes("/business") ? "business" : group.paths.includes("/learn") ? "learning" : null,
  doorOf(live?.user.goals));
  const primaryDestinations = sidebarItems.filter(item => !live || item.href !== "/fit/dashboard" || live.user.showFitness).map(item => item.href);
  const proTools = uniqueSidebarTools(live?.proTools ?? [], primaryDestinations, live?.user.studentWorkspaceEnabled);
  useEffect(() => {
    let last = "";
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setCommand((c) => !c);
        return;
      }
      if (
        (e.target as HTMLElement).matches(
          "input,textarea,select,[contenteditable]",
        )
      )
        return;
      if (e.key === "/") {
        e.preventDefault();
        document.querySelector<HTMLTextAreaElement>("textarea")?.focus();
      }
      if (e.key === "n") router.push("/chat?new=" + Date.now());
      if (last === "g" && e.key === "h") router.push("/home");
      if (e.key === "?") setShortcuts(true);
      last = e.key;
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [router]);
  useEffect(() => setMobile(false), [path]);
  useEffect(() => {
    if (!mobile) return;
    const prior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") setMobile(false); };
    document.addEventListener("keydown", escape);
    return () => { document.body.style.overflow = prior; document.removeEventListener("keydown", escape); };
  }, [mobile]);
  return (
    <div
      className={`app-shell ${referenceWorkspace ? "reference-workspace" : ""} ${admin ? "admin-shell" : ""} ${live && (path === "/chat" || path.startsWith("/chat/")) ? "chat-route" : ""} ${collapsed || (!referenceWorkspace && ["/crm", "/accounting", "/sales", "/business/crm", "/business/accounting", "/business/real-estate"].some((root) => path === root || path.startsWith(root + "/"))) ? "collapsed" : ""}`}
      data-workspace={referenceWorkspace ? path.split("/")[1] : undefined}
    >
      {live && !admin && <GaBridge />}
      <aside id="workspace-sidebar" className={`sidebar ${mobile ? "mobile-open" : ""}`} onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setMobile(false); }}>
        <div className="sidebar-top">
          {referenceWorkspace ? <Link className="brand reference-wordmark" href="/home" aria-label="AIFekr"><span aria-hidden="true">✦</span>{!collapsed && <b>AIFekr</b>}</Link> : <Brand compact={collapsed} />}
          <button
            className="icon-btn collapse-btn"
            aria-label={t("close")}
            onClick={() => {
              setCollapsed(!collapsed);
              setMobile(false);
            }}
          >
            <Icon name="PanelRightClose" size={17} />
          </button>
        </div>
        {admin ? (
          <span className="badge orange admin-badge">{live ? tl("پنل مدیریت", "Admin panel") : <>ADMIN · {t("mock")}</>}</span>
        ) : (
          <>
            <Link
              // A fixed href keeps server and client HTML identical (no hydration mismatch);
              // the click adds a fresh value so every press still opens a new chat.
              href="/chat?new=1"
              onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); router.push("/chat?new=" + Date.now()); }}
              className="btn primary new-chat"
            >
              <Icon name="Plus" />
              <span>{t("newChat")}</span>
            </Link>
            <button className="search-btn" onClick={() => setCommand(true)}>
              <Icon name="Search" size={17} />
              <span>{t("search")}</span>
              <kbd>⌘ K</kbd>
            </button>
          </>
        )}
        {admin ? <AdminNavigation path={path} onExpand={()=>setCollapsed(false)}/> : navGroups.map(group => (
          <nav className="main-nav" aria-label={group.label} key={group.paths[0]}>
            <div className="side-label" aria-hidden="true">{group.label}</div>
            {sidebarItems.filter(item => group.paths.includes(item.href) && (!live || item.href !== "/fit/dashboard" || live.user.showFitness)).map(item => {
              const href = live ? liveNavHref(item.href, live.access.hasBusinessAccess, live.user.studentWorkspaceEnabled) : item.href;
              const active = path === href || path.startsWith(href + "/");
              const isNew = href === "/video-factory" || href === "/live";
              const label = isNew ? `${item.label} · ${newTag}` : item.label;
              return <Link href={href} key={href} className={active ? "active" : ""} aria-current={active ? "page" : undefined} aria-label={label} title={label} data-nav-new={isNew || undefined}>
                <Icon name={item.icon}/><span>{item.label}</span>
                {isNew && <span className="new-tag" aria-hidden="true">{newTag}</span>}
              </Link>;
            })}
          </nav>
        ))}
        {!admin && proTools.length > 0 && (
          <details key={path} open={collapsed || proTools.some(tool => path === tool.href || path.startsWith(tool.href + "/"))}>
            <summary className="side-label">{tl("ابزارهای حرفه‌ای", "Pro tools")}</summary>
            <nav className="main-nav pro-nav" aria-label={tl("ابزارهای حرفه‌ای", "Pro tools")}>
              {[...proTools].sort((a, b) => Number(b.recommended) - Number(a.recommended)).map((tool) => (
                <Link
                  key={tool.key}
                  href={tool.unlocked ? tool.href : "/plans"}
                  className={(path === tool.href || path.startsWith(tool.href + "/") ? "active " : "") + (tool.unlocked ? "" : "locked")}
                  title={tool.unlocked ? tool.label : `${tool.label} · ${tl("با ارتقای پکیج", "Upgrade to open")}`}
                >
                  <Icon name={tool.unlocked ? tool.icon : "Lock"} />
                  <span>{tool.label}</span>
                  {tool.recommended ? <span className="pro-tag suggest">{tl("پیشنهاد", "For you")}</span>
                    : !tool.unlocked ? <span className="pro-tag">{tool.requiredPlan === "BUSINESS" ? tl("بیزنس", "Business") : "Pro"}</span>
                    : tool.highlight === "popular" ? <span className="pro-tag hot">{tl("محبوب", "Popular")}</span>
                    : tool.highlight === "new" ? <span className="new-tag">{newTag}</span> : null}
                </Link>
              ))}
            </nav>
          </details>
        )}
        {!admin && (
          <>
            <div className="side-label recent-label">
              <span>{t("recent")}</span>
              {live ? <button className="text-link" onClick={() => setAllRecent((v) => !v)} aria-expanded={allRecent}>{allRecent ? (tl("کمتر", "Less")) : t("all")}</button> : <Link href="/chat">{t("all")}</Link>}
            </div>
            <nav className="recent-nav">
              {live
                ? recent.filter((c) => !c.projectId).slice(0, allRecent ? 30 : 4).map((c) => (
                    <div className="recent-item" key={c.id}>
                      <Link href={"/chat/" + c.id}>
                        <Icon name="MessageSquare" size={15} />
                        <span>{c.title || live.copy.untitledChat}</span>
                      </Link>
                      <button className="recent-delete" aria-label={tl("پاک کردن گفتگو", "Delete chat")} title={tl("پاک کردن گفتگو", "Delete chat")} onClick={() => void removeChat(c.id)}>
                        <Icon name="Trash2" size={13} />
                      </button>
                    </div>
                  ))
                : recentChats.map(([a, b], i) => (
                <Link key={a} href={"/chat?id=" + i}>
                  <Icon name="MessageSquare" size={15} />
                  <span>{fa ? a : b}</span>
                </Link>
              ))}
            </nav>
            <div className="side-label">
              <span>{t("projects")}</span>
              {live ? (
                <button className="icon-btn" aria-label={t("add")} onClick={projects.create}>
                  <Icon name="Plus" size={15} />
                </button>
              ) : (
              <Link href="/gallery" aria-label={t("add")}>
                <Icon name="Plus" size={15} />
              </Link>
              )}
            </div>
            {live ? projects.list.map((p) => (
              <Link key={p.id} href={"/chat?project=" + p.id} className="project-link">
                <span className="tiny-dot" style={{ background: p.color }} />
                {p.name}
                <Icon name="ChevronDown" size={14} />
              </Link>
            )) : (
            <Link href="/gallery" className="project-link">
              <span className="tiny-dot" />
              {tl("برند استودیو نارنج", "Narenj studio brand")}
              <Icon name="ChevronDown" size={14} />
            </Link>
            )}
          </>
        )}
        {/* Admin: the menu needs the height; the balance stays in the top bar. */}
        <div className="sidebar-bottom">{!admin&&<WebAppInstallButton/>}{!admin&&live&&<Link className="account-wallet-link" href="/wallet"><Icon name="Wallet" size={16}/>{tl("کیف پول و درآمد", "Wallet & earnings")}</Link>}
          {!admin && <Link href="/credits" className="wallet">
            <div>
              <span>
                <Icon name="Sparkles" size={16} /> {t("balance")}
              </span>
              <strong>
                {n(credits)} <small>{t("credits")}</small>
              </strong>
            </div>
            <span className="wallet-plus">
              <Icon name="Plus" size={18} />
            </span>
            <div className="meter">
              <i style={{ width: Math.min(100, credits / 15) + "%" }} />
            </div>
          </Link>}
          <div className="user-row">
          <Link className="user-menu" href="/settings">
            <span className="avatar">{live ? initial : "س"}</span>
            <div>
              <strong>{live ? live.user.name || live.copy.nav.settings : tl("سارا محمدی", "Sara Mohammadi")}</strong>
              <small>
                {admin && live ? (live.user.role === "SUPER_ADMIN" ? tl("مدیر ارشد", "Super admin") : tl("مدیر", "Admin")) : <>{live ? live.user.planName : tl("طرح حرفه‌ای", "Pro workspace")} <span>{live ? live.user.plan : "PRO"}</span></>}
              </small>
            </div>
            <Icon name="ChevronsUpDown" size={15} />
          </Link>
          {live && <button className="logout-icon" disabled={loggingOut} onClick={() => void logout()} aria-label={t("logout")} title={t("logout")}><Icon name={loggingOut ? "LoaderCircle" : "LogOut"} size={16} className={loggingOut ? "spin" : undefined} /></button>}
          </div>
        </div>
      </aside>
      {live && <FeatureAnnouncement path={path} />}
      {mobile && (
        <button
          className="sidebar-overlay"
          onClick={() => setMobile(false)}
          aria-label={t("close")}
        />
      )}
      <div className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-btn menu-btn"
              aria-controls="workspace-sidebar"
              aria-expanded={mobile}
              onClick={() => setMobile(v => !v)}
              aria-label={t("tools")}
            >
              <Icon name="Menu" />
            </button>
            <Icon name="House" size={16} />
            <span className="slash">/</span>
            <span>{path === "/home" ? t("home") : RouteName(path, fa, tl)}</span>
            <span className="private-label">
              <Icon name="LockKeyhole" size={12} />
              {t("personal")}
            </span>
          </div>
          <div className="top-actions">
            <button className="btn module-switcher" onClick={()=>setDirectory(true)} aria-label={tl('انتخاب ماژول', 'Choose workspace')}><Icon name={referenceWorkspace ? "Layers" : "LayoutGrid"} size={18}/><span>{referenceWorkspace ? tl("فضای کاری من","My workspace") : tl('ماژول‌ها', 'Workspaces')}</span></button>
            {!live && <span className="live-status">
              <i />
              {t("mock")}
            </span>}
            <Preferences />
            <Link className="credit-pill" href="/credits">
              <Icon name="Sparkles" size={14} />
              {n(credits)}
            </Link>
            {live ? <NotificationBell /> : <Link
              className="icon-btn notification-btn"
              href="/notifications"
              aria-label={t("notifications")}
            >
              <Icon name="Bell" size={19} />
              <i />
            </Link>}
            <Link
              href="/settings"
              className="avatar small"
              aria-label={t("profile")}
            >
              {live ? initial : "س"}
            </Link>
          </div>
        </header>
        <main className="page-content" id="main">
          {live ? <LiveFrame path={path}>{children}</LiveFrame> : children}
        </main>
        {directory&&<Modal title={tl('انتخاب فضای کاری', 'Choose a workspace')} onClose={()=>setDirectory(false)}><ModuleDirectory compact onNavigate={()=>{setDirectory(false);setMobile(false);}}/></Modal>}
        <footer className="app-footer">
          <span>
            ✦{" "}
            {tl("کمی فکر، بی‌نهایت امکان", "A little spark. Endless possibilities.")}
          </span>
          <div>
            {!live && <Link href="/sitemap-ui">{t("sitemap")}</Link>}
            {!live && <Link href="/design-system">{t("design")}</Link>}
            <button onClick={() => setShortcuts(true)}>⌘ ?</button>
          </div>
        </footer>
      </div>
      <nav className="mobile-nav">
        {[
          nav[0],
          nav[2],
          nav[1],
          nav[3],
          ["/settings", "profile", "UserRound"] as [
            string,
            TranslationKey,
            string,
          ],
        ].map(([href, key, icon]) => (
          <Link
            className={`${path === href ? "active" : ""} ${key === "chat" ? "center-chat" : ""}`}
            key={href}
            href={live ? liveNavHref(href, live.access.hasBusinessAccess, live.user.studentWorkspaceEnabled) : href}
          >
            <Icon name={icon} />
            <span>{t(key)}</span>
            {href === "/live" && <i className="new-dot" aria-label={newTag} />}
          </Link>
        ))}
      </nav>
      {command && <Command onClose={() => setCommand(false)} />}{" "}
      {shortcuts && (
        <Modal
          title={tl("میان‌برهای صفحه‌کلید", "Keyboard shortcuts")}
          onClose={() => setShortcuts(false)}
        >
          <div className="shortcut-list">
            {[
              ["⌘ / Ctrl + K", t("search")],
              ["/", t("prompt")],
              ["N", t("newChat")],
              ["G → H", t("home")],
              ["?", tl("راهنمای میان‌برها", "Shortcut guide")],
            ].map(([k, v]) => (
              <p key={k}>
                <span>{v}</span>
                <kbd>{k}</kbd>
              </p>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
export function PublicShell({ children }: { children: React.ReactNode }) {
  const { t, fa, tl } = useApp();
  const live = useSite();
  const [open, setOpen] = useState(false);
  return (
    <div className="public-shell">
      <header className="public-header">
        <Brand />
        <nav
          className={open ? "open" : ""}
          aria-label={tl("ناوبری سایت", "Website navigation")}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) {setOpen(false);e.currentTarget.querySelectorAll('details[open]').forEach(detail=>detail.removeAttribute('open'));}
          }}
        >
          <details className="public-nav-menu">
            <summary>
              {tl("محصول", "Product")}
              <Icon name="ChevronDown" size={13} />
            </summary>
            <div>
              {[
                ["/chat", "MessagesSquare", "گفتگوی هوشمند", "AI chat"],
                ["/crm", "Users", "CRM و فروش", "CRM & sales"],
                ["/accounting", "BookOpen", "حسابداری", "Accounting"],
                ["/voice", "AudioLines", "استودیوی صدا", "Voice Studio"],
                ["/create", "Sparkles", "ابزارهای خلاقیت", "Creative tools"],
                ["/features", "LayoutGrid", "همه ماژول‌ها", "All modules"],
              ].map(([url, icon, a, b]) => (
                <Link href={url} key={url}>
                  <Icon name={icon} size={18} />
                  {fa ? a : b}
                </Link>
              ))}
            </div>
          </details>
          <details className="public-nav-menu">
            <summary>
              {tl("راهکارها", "Solutions")}
              <Icon name="ChevronDown" size={13} />
            </summary>
            <div>
              {(live ? live.solutions.map((s) => [s.slug, s.title, s.title]) : [
                ["creators", "تولید محتوا", "Creators"],
                ["real-estate", "مشاوران املاک", "Real estate"],
                ["clinics", "کلینیک‌ها", "Clinics"],
                ["shops", "فروشگاه‌ها", "Shops"],
                ["agencies", "آژانس‌ها", "Agencies"],
                ["students", "دانشجویان", "Students"],
              ]).map(([id, a, b]) => (
                <Link href={"/solutions/" + id} key={id}>
                  {fa ? a : b}
                </Link>
              ))}
            </div>
          </details>
          <Link href="/pricing">{t("plans")}</Link>
          <Link href="/learn">{tl("آکادمی", "Academy")}</Link>
          <Link href="/fit">FIT</Link>
          <Link href="/guides">{t("help")}</Link><WebAppInstallButton variant="footer"/>
          <div className="public-mobile-preferences"><Preferences/>{live?.signedIn ? <Link href="/home">{tl("میز کار من", "My workspace")}</Link> : <Link href="/login">{t('login')}</Link>}</div>
        </nav>
        <div>
          <Preferences />
          {live?.signedIn ? (
            <Link href="/home" className="btn primary">
              {tl("میز کار من", "My workspace")}
              <Icon name="ArrowUpLeft" size={16} />
            </Link>
          ) : (
            <>
              <Link href="/login" className="login-link">
                {t("login")}
              </Link>
              <Link href="/register" className="btn primary">
                {t("start")}
                <Icon name="ArrowUpLeft" size={16} />
              </Link>
            </>
          )}
          <button
            onClick={() => setOpen(!open)}
            className="icon-btn menu-btn"
            aria-label={t("tools")}
            aria-expanded={open}
          >
            <Icon name="Menu" />
          </button>
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="public-footer">
        <div>
          <Brand />
          <p>
            {tl("یک فکر، هزار امکان.", "One spark. A thousand possibilities.")}
          </p>
          {!live && <small>{t("mock")}</small>}
        </div>
        <div className="footer-link-groups">
          {[
            [
              tl("محصول", "Product"),
              [
                ["/chat", tl("گفتگوی هوشمند", "AI chat")],
                ["/features/crm", tl("CRM و فروش", "CRM & sales")],
                ["/features/accounting", tl("حسابداری", "Accounting")],
                ["/voice", tl("استودیوی صدا", "Voice Studio")],
                ["/features/seo", tl("محتوا و سئو", "Content & SEO")],
                ["/features/factory", tl("کارخانه ویدیو", "Video factory")],
              ],
            ],
            [
              tl("راهکارها", "Solutions"),
              [
                ["/business", tl("کسب‌وکار و تیم", "Business & teams")],
                ["/solutions/creators", tl("تولیدکنندگان محتوا", "Creators")],
                ["/solutions/real-estate", tl("املاک", "Real estate")],
                ["/student", tl("دانشجویان", "Students")],
                ["/fitness", tl("ورزش و سلامت", "FIT")],
                ["/pricing", tl("طرح‌ها و قیمت‌گذاری", "Plans & pricing")],
              ],
            ],
            [
              tl("منابع و ارتباط", "Resources"),
              [
                ["/about", tl("درباره ای آی فکر", "About AIFekr")],
                ["/guides", tl("راهنماها", "Guides")],
                ["/contact", tl("تماس با ما", "Contact")],
                ["/security", tl("داده و امنیت", "Data & security")],
                ["/privacy", tl("حریم خصوصی", "Privacy")],
                ["/terms", tl("شرایط استفاده", "Terms")],
              ],
            ],
          ].map(([heading, links]) => (
            <section key={String(heading)}>
              <h3>{String(heading)}</h3>
              {(links as string[][]).map(([href, label]) => (
                <Link key={href} href={href}>
                  {label}
                </Link>
              ))}
            </section>
          ))}
        </div>
        <div className="footer-bottom">
          <span>
            © {new Date().getFullYear()} AIFekr ·{" "}
            {tl("یک فکر، هزار امکان", "One spark. Endless possibilities.")}
          </span>
          <div>
            {(live ? [] : [
              ["/sitemap-ui", t("sitemap")],
              ["/design-system", t("design")],
            ]).map(([url, label]) => (
              <Link key={url} href={url}>
                {label}
              </Link>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
