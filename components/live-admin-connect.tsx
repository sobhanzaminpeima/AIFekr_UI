"use client";
// Admin → AIFekr Connect (/admin/connect): MCP/OAuth health, active connections, tool outcomes (7 days) and a
// redacted audit trail. Data: GET /api/admin/connect. Tools are switched off with CONNECT_DISABLED_TOOLS on the server.
import { useCallback, useEffect, useState } from "react";
import { useApp } from "./providers";
import { Button } from "./ui";

type Data = {
  enabled: boolean; issuer: string; mcpUrl: string; connections: { active: number; revoked: number };
  tools: { name: string; scope: string; readOnly: boolean; enabled: boolean }[];
  last7Days: { tool: string; result: string; count: number; avgMs: number }[];
  recent: { id: string; tool: string; decision: string; result: string; requestId: string; durationMs: number; createdAt: string; grantId: string | null }[];
};

export function LiveAdminConnect() {
  const { tl, fa, locale } = useApp();
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => { fetch("/api/admin/connect", { cache: "no-store" }).then(async (r) => { if (!r.ok) throw Error(String(r.status)); setD(await r.json()); }).catch((e: Error) => setErr(e.message)); }, []);
  useEffect(load, [load]);
  if (err) return <section className="panel"><p role="alert">{tl("بارگیری نشد: ", "Could not load: ")}{err}</p></section>;
  if (!d) return <section className="panel"><p className="muted">{tl("در حال بارگیری…", "Loading…")}</p></section>;
  const nf = new Intl.NumberFormat(fa ? "fa-IR" : locale);
  const calls = d.last7Days.reduce((n, r) => n + r.count, 0), failed = d.last7Days.filter((r) => r.result !== "ok").reduce((n, r) => n + r.count, 0);
  const when = (iso: string) => new Intl.DateTimeFormat(fa ? "fa-IR" : locale, { dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
  async function revoke(grantId: string) { await fetch(`/api/admin/connect?grantId=${encodeURIComponent(grantId)}`, { method: "DELETE" }); load(); }
  return (
    <div className="admin-connect">
      <section className="panel">
        <h2>AIFekr Connect</h2>
        <p className="muted">{tl("اتصال ChatGPT و برنامه‌های MCP به AIFekr. فقط ابزارهای خواندنی و ساخت تسک با تأیید کاربر؛ بدون ارسال پیام، انتشار یا خرج اعتبار.", "ChatGPT / MCP access to AIFekr. Read tools plus user-approved task creation only; no messaging, publishing or credit spend.")}</p>
        <div className="pm-stats">
          <div className="pm-stat"><strong>{d.enabled ? tl("فعال", "On") : tl("خاموش", "Off")}</strong><span>{tl("وضعیت سرویس", "Service")}</span></div>
          <div className="pm-stat"><strong>{nf.format(d.connections.active)}</strong><span>{tl("اتصال فعال", "Active connections")}</span></div>
          <div className="pm-stat"><strong>{nf.format(calls)}</strong><span>{tl("فراخوانی ابزار (۷ روز)", "Tool calls (7 days)")}</span></div>
          <div className="pm-stat"><strong>{nf.format(failed)}</strong><span>{tl("ردشده یا خطا (۷ روز)", "Denied or failed (7 days)")}</span></div>
        </div>
        <p className="muted" dir="ltr">MCP: {d.mcpUrl}</p>
      </section>
      <section className="panel">
        <h2>{tl("ابزارها", "Tools")}</h2>
        <div className="re-table"><table>
          <thead><tr><th>{tl("ابزار", "Tool")}</th><th>{tl("مجوز", "Scope")}</th><th>{tl("نوع", "Type")}</th><th>{tl("وضعیت", "State")}</th></tr></thead>
          <tbody>{d.tools.map((t) => <tr key={t.name}><td dir="ltr">{t.name}</td><td dir="ltr">{t.scope}</td><td>{t.readOnly ? tl("خواندنی", "Read") : tl("نوشتن با تأیید", "Write (confirmed)")}</td><td>{t.enabled ? tl("فعال", "On") : tl("خاموش", "Off")}</td></tr>)}</tbody>
        </table></div>
        <p className="muted">{tl("خاموش کردن فوری یک ابزار: متغیر CONNECT_DISABLED_TOOLS روی سرور؛ خاموش کردن کل سرویس: CONNECT_ENABLED=false.", "Emergency off for one tool: CONNECT_DISABLED_TOOLS on the server; whole service: CONNECT_ENABLED=false.")}</p>
      </section>
      <section className="panel">
        <h2>{tl("آخرین فراخوانی‌ها (بدون محتوا)", "Recent calls (no content)")}</h2>
        {!d.recent.length ? <p className="muted">{tl("هنوز فراخوانی‌ای ثبت نشده.", "No calls yet.")}</p> : (
          <div className="re-table"><table>
            <thead><tr><th>{tl("زمان", "Time")}</th><th>{tl("ابزار", "Tool")}</th><th>{tl("نتیجه", "Result")}</th><th>ms</th><th>{tl("شناسه درخواست", "Request ID")}</th><th /></tr></thead>
            <tbody>{d.recent.map((r) => <tr key={r.id}><td>{when(r.createdAt)}</td><td dir="ltr">{r.tool}</td><td dir="ltr">{r.decision}/{r.result}</td><td>{r.durationMs}</td><td dir="ltr"><small>{r.requestId.slice(0, 8)}</small></td><td>{r.grantId && <Button onClick={() => void revoke(r.grantId!)}>{tl("لغو اتصال", "Revoke")}</Button>}</td></tr>)}</tbody>
          </table></div>
        )}
      </section>
    </div>
  );
}
