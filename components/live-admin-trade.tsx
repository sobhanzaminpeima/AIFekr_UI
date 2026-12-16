"use client";
import Link from "@/components/site-link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useApp } from "./providers";
import { Button, Empty, Icon, Modal } from "./ui";

/**
 * /admin/trade: AIFekr Trade operations. Pro subscribers (or any user by search), counts, Trade Pro
 * sales in the last 30 days, and a manual Pro grant / extension / revoke (audited on the server;
 * an extension adds to the current expiry and never shortens paid time).
 */
type Tx = [string, string, string, string];
type TradeUser = { id: string; name: string | null; email: string | null; phone: string | null; role: string; tradePlan: string; tradePlanExpiry: string | null; plan?: string; planExpiry?: string | null; proActive: boolean; proVia?: "platform" | "trade" | null };
type Stats = { activePro: number; expiringIn7Days: number; sales30d: number; salesByGateway30d: Record<string, number>; access: string; moduleEnabled: boolean };
type Plan = { user: TradeUser; action: "grant" | "revoke" };
const DAY_CHOICES = [7, 30, 90, 180, 365];

function useT() {
  const { n, locale } = useApp();
  const i = { fa: 0, en: 1, de: 2, tr: 3 }[locale] ?? 1;
  return { n, i, tx: (c: Tx) => c[i], locale };
}
async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { ...init, credentials: "include", headers: { "Content-Type": "application/json" } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(d.error || "HTTP_" + r.status);
  return d as T;
}
const who = (u: TradeUser) => u.name || u.email || u.phone || u.id;

export function LiveAdminTrade() {
  const { n, tx, locale } = useT();
  const [rows, setRows] = useState<TradeUser[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [days, setDays] = useState(30);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      const d = await api<{ users: TradeUser[]; stats: Stats; totalPages: number }>(`/api/admin/trade?${new URLSearchParams({ page: String(page), ...(search.trim() ? { search: search.trim() } : {}) })}`);
      setRows(d.users); setStats(d.stats); setPages(d.totalPages || 1);
    } catch { setRows([]); toast.error(tx(["دریافت کاربران ترید انجام نشد", "Could not load trade users", "Trade-Nutzer konnten nicht geladen werden", "Trade kullanıcıları yüklenemedi"])); }
  }, [page, search]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setTimeout(() => void load(), 250); return () => clearTimeout(t); }, [load]);
  const date = (s: string | null) => (s ? new Date(s).toLocaleDateString(locale === "fa" ? "fa-IR" : locale) : "—");

  async function apply() {
    if (!plan) return;
    setBusy(true);
    try {
      await api(`/api/admin/trade/${encodeURIComponent(plan.user.id)}`, { method: "PATCH", body: JSON.stringify(plan.action === "grant" ? { action: "grant", days, note } : { action: "revoke", note }) });
      toast.success(plan.action === "grant" ? tx(["Trade Pro فعال شد", "Trade Pro granted", "Trade Pro aktiviert", "Trade Pro verildi"]) : tx(["Trade Pro لغو شد", "Trade Pro revoked", "Trade Pro entzogen", "Trade Pro iptal edildi"]));
      setPlan(null); setNote(""); void load();
    } catch (e) { toast.error(e instanceof Error && !/^HTTP_/.test(e.message) ? e.message : tx(["تغییر پلن انجام نشد", "Plan change failed", "Tarifänderung fehlgeschlagen", "Plan değişmedi"])); }
    finally { setBusy(false); }
  }

  const access: Record<string, Tx> = { all: ["همهٔ کاربران", "Everyone", "Alle", "Herkes"], beta: ["فهرست بتا", "Beta list", "Beta-Liste", "Beta listesi"], admin: ["فقط ادمین", "Admins only", "Nur Admins", "Yalnız yöneticiler"] };
  const cards: [string, Tx, string][] = stats ? [
    ["Crown", ["Pro فعال", "Active Pro", "Aktive Pro", "Aktif Pro"], n(stats.activePro)],
    ["Clock", ["پایان تا ۷ روز", "Ending in 7 days", "Endet in 7 Tagen", "7 gün içinde bitiyor"], n(stats.expiringIn7Days)],
    ["Wallet", ["فروش ۳۰ روز", "Sales, 30 days", "Verkäufe, 30 Tage", "Satış, 30 gün"], n(stats.sales30d) + (Object.keys(stats.salesByGateway30d).length ? " · " + Object.entries(stats.salesByGateway30d).map(([g, c]) => `${g} ${n(c)}`).join("، ") : "")],
    ["Users", ["دسترسی ماژول", "Module access", "Modulzugang", "Modül erişimi"], stats.moduleEnabled ? tx(access[stats.access] ?? access.admin) : tx(["خاموش", "Off", "Aus", "Kapalı"])],
  ] : [];

  return (
    <>
      <div className="admin-finance-heading">
        <span className="icon-chip orange"><Icon name="TrendingUp" size={28} /></span>
        <div>
          <h2>{tx(["ترید و بازارها", "Trading & markets", "Trading & Märkte", "Trading ve piyasalar"])}</h2>
          <p>{tx(["مشترکین Trade Pro، فروش و فعال‌سازی دستی Pro برای کاربران (همه در گزارش ممیزی ثبت می‌شود).", "Trade Pro subscribers, sales and manual Pro activation (every change is audited).", "Trade-Pro-Abonnenten, Verkäufe und manuelle Pro-Aktivierung (jede Änderung wird protokolliert).", "Trade Pro aboneleri, satışlar ve elle Pro etkinleştirme (her değişiklik kayda alınır)."])}</p>
        </div>
      </div>
      <div className="stats-grid" aria-busy={!stats}>{cards.map(([icon, l, v]) => <div className="panel stat" key={l[1]}><span><Icon name={icon} size={15} /> {tx(l)}</span><strong>{v}</strong></div>)}</div>
      <section className="panel">
        <h3>{search.trim() ? tx(["نتیجهٔ جست‌وجو", "Search results", "Suchergebnisse", "Arama sonuçları"]) : tx(["مشترکین Trade Pro", "Trade Pro subscribers", "Trade-Pro-Abonnenten", "Trade Pro aboneleri"])}</h3>
        <p className="muted">{tx(["برای Pro کردن هر کاربر، نام، ایمیل یا شماره‌اش را جست‌وجو کنید.", "To make any user Pro, search their name, email or phone.", "Um einen Nutzer auf Pro zu setzen, nach Name, E-Mail oder Telefon suchen.", "Bir kullanıcıyı Pro yapmak için adını, e-postasını veya telefonunu arayın."])}</p>
        <div className="domain-toolbar"><input aria-label={tx(["جست‌وجو", "Search", "Suche", "Ara"])} placeholder={tx(["نام، ایمیل یا تلفن", "Name, email or phone", "Name, E-Mail oder Telefon", "Ad, e-posta veya telefon"])} value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} /></div>
        {rows?.length ? <div className="table-scroll"><table className="admin-finance-table">
          <thead><tr>{([["کاربر", "User", "Nutzer", "Kullanıcı"], ["پلن ترید", "Trade plan", "Trade-Tarif", "Trade planı"], ["پایان", "Ends", "Endet", "Bitiş"], ["", "", "", ""]] as Tx[]).map((h, k) => <th key={k}>{tx(h)}</th>)}</tr></thead>
          <tbody>{rows.map((r) => {
            const admin = /ADMIN/i.test(r.role);
            return <tr key={r.id}>
              <td><Link href={"/admin/users/" + encodeURIComponent(r.id)}>{who(r)}</Link><small><bdi dir="ltr">{r.email || r.phone}</bdi></small></td>
              <td>{admin ? <span className="badge">{tx(["ادمین (همیشه Pro)", "Admin (always Pro)", "Admin (immer Pro)", "Yönetici (her zaman Pro)"])}</span>
                : r.proVia === "platform" ? <span className="badge green">{tx(["Pro از پلن حرفه‌ای", "Pro via Professional plan", "Pro über Professional-Tarif", "Professional plan ile Pro"])}</span>
                : <span className={"badge " + (r.proActive ? "green" : "")}>{r.proActive ? "Pro" : r.tradePlan === "PRO" ? tx(["منقضی", "Expired", "Abgelaufen", "Süresi doldu"]) : tx(["رایگان", "Free", "Kostenlos", "Ücretsiz"])}</span>}</td>
              <td>{r.proVia === "platform" ? date(r.planExpiry ?? null) : r.tradePlan === "PRO" ? date(r.tradePlanExpiry) : "—"}</td>
              <td className="row-actions">
                <Button onClick={() => { setDays(30); setPlan({ user: r, action: "grant" }); }}>{r.proVia === "trade" ? tx(["تمدید", "Extend", "Verlängern", "Uzat"]) : tx(["Pro کن", "Make Pro", "Auf Pro setzen", "Pro yap"])}</Button>
                {r.proVia === "trade" && <Button variant="danger" onClick={() => setPlan({ user: r, action: "revoke" })}>{tx(["لغو", "Revoke", "Entziehen", "İptal"])}</Button>}
              </td>
            </tr>;
          })}</tbody>
        </table></div> : rows && <Empty />}
        {pages > 1 && <div className="pagination"><span /><div><Button disabled={page <= 1} onClick={() => setPage(page - 1)}>{tx(["قبلی", "Previous", "Zurück", "Önceki"])}</Button><span>{n(page)} / {n(pages)}</span><Button disabled={page >= pages} onClick={() => setPage(page + 1)}>{tx(["بعدی", "Next", "Weiter", "Sonraki"])}</Button></div></div>}
      </section>
      {plan && (
        <Modal title={plan.action === "grant" ? (plan.user.proVia === "trade" ? tx(["تمدید Trade Pro", "Extend Trade Pro", "Trade Pro verlängern", "Trade Pro uzat"]) : tx(["فعال‌سازی دستی Trade Pro", "Grant Trade Pro", "Trade Pro vergeben", "Trade Pro ver"])) : tx(["لغو Trade Pro", "Revoke Trade Pro", "Trade Pro entziehen", "Trade Pro iptal"])} onClose={() => setPlan(null)}>
          {plan.action === "grant" ? <>
            <p>{tx([`Trade Pro برای ${who(plan.user)} بدون پرداخت فعال می‌شود${plan.user.proVia === "trade" ? " و به تاریخ پایان فعلی اضافه می‌شود" : ""}.`, `Trade Pro is granted to ${who(plan.user)} without payment${plan.user.proVia === "trade" ? ", added to the current end date" : ""}.`, `Trade Pro wird ${who(plan.user)} ohne Zahlung gewährt${plan.user.proVia === "trade" ? " und an das aktuelle Enddatum angehängt" : ""}.`, `Trade Pro ${who(plan.user)} için ödemesiz verilir${plan.user.proVia === "trade" ? " ve mevcut bitişe eklenir" : ""}.`])}</p>
            <div className="domain-toolbar" role="radiogroup" aria-label={tx(["مدت", "Duration", "Dauer", "Süre"])}>{DAY_CHOICES.map((d) => <Button key={d} variant={days === d ? "primary" : undefined} aria-pressed={days === d} onClick={() => setDays(d)}>{n(d)} {tx(["روز", "days", "Tage", "gün"])}</Button>)}</div>
          </> : <p>{tx([`Trade Pro ${who(plan.user)} همین حالا لغو می‌شود. پرداخت‌ها برگشت داده نمی‌شوند.`, `${who(plan.user)}'s Trade Pro ends now. Payments are not refunded.`, `Trade Pro von ${who(plan.user)} endet sofort. Zahlungen werden nicht erstattet.`, `${who(plan.user)} için Trade Pro şimdi biter. Ödemeler iade edilmez.`])}</p>}
          <input aria-label={tx(["یادداشت", "Note", "Notiz", "Not"])} placeholder={tx(["دلیل (برای گزارش ممیزی، اختیاری)", "Reason (for the audit log, optional)", "Grund (für das Protokoll, optional)", "Neden (denetim kaydı için, isteğe bağlı)"])} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
          <div className="domain-actions"><Button variant={plan.action === "grant" ? "primary" : "danger"} disabled={busy} onClick={() => void apply()}>{tx(["تأیید", "Confirm", "Bestätigen", "Onayla"])}</Button></div>
        </Modal>
      )}
    </>
  );
}
