"use client";
// Settings → Connections: AI apps (e.g. ChatGPT) linked through AIFekr Connect. Lists the user's own grants
// (never tokens) and lets them revoke one; the next call from that app is refused immediately.
import { useCallback, useEffect, useState } from "react";
import { useApp } from "./providers";
import { Button } from "./ui";

type Grant = { id: string; client: string; scopes: string[]; linkedAt: string; lastUsedAt: string; revoked: boolean };
const SCOPE: Record<string, [string, string]> = {
  "account:read": ["نام حساب و ماژول‌ها", "Account name and modules"],
  "crm:read": ["خواندن CRM", "Read CRM"],
  "crm:tasks:write": ["ساخت تسک پیگیری (با تأیید شما)", "Create follow-up tasks (with your approval)"],
  "realestate:read": ["خواندن ملک‌ها", "Read properties"],
};

export function ConnectedApps() {
  const { tl, fa, locale } = useApp();
  const [grants, setGrants] = useState<Grant[] | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => {
    fetch("/api/connect/grants", { cache: "no-store" }).then(async (r) => { if (!r.ok) throw Error(); setGrants((await r.json()).grants); }).catch(() => setError(true));
  }, []);
  useEffect(load, [load]);
  const date = (iso: string) => new Intl.DateTimeFormat(fa ? "fa-IR" : locale, { dateStyle: "medium" }).format(new Date(iso));
  async function revoke(id: string) {
    setBusy(id);
    try { await fetch(`/api/connect/grants/${id}`, { method: "DELETE" }); load(); } finally { setBusy(null); }
  }
  const active = (grants ?? []).filter((g) => !g.revoked);
  return (
    <section className="panel">
      <h2>{tl("برنامه‌های هوش مصنوعی متصل", "Connected AI apps")}</h2>
      <p className="muted">{tl("برنامه‌هایی مثل ChatGPT که با اجازهٔ شما به AIFekr وصل شده‌اند. لغو اتصال فوراً دسترسی آن برنامه را قطع می‌کند؛ گفتگوهای قبلی شما در آن برنامه پاک نمی‌شوند.", "Apps such as ChatGPT that you allowed to connect to AIFekr. Revoking stops that app's access immediately; it does not delete your past conversations in that app.")}</p>
      {error ? <p className="muted">{tl("فهرست اتصال‌ها بارگیری نشد.", "Could not load connections.")}</p>
        : !grants ? <p className="muted">{tl("در حال بارگیری…", "Loading…")}</p>
        : !active.length ? <p className="muted">{tl("هیچ برنامه‌ای متصل نیست.", "No apps are connected.")}</p>
        : (
          <ul className="connected-apps">
            {active.map((g) => (
              <li key={g.id}>
                <div>
                  <strong>{g.client}</strong>
                  <small className="muted">{tl(`متصل از ${date(g.linkedAt)} · آخرین استفاده ${date(g.lastUsedAt)}`, `Linked ${date(g.linkedAt)} · last used ${date(g.lastUsedAt)}`)}</small>
                  <span className="connected-scopes">{g.scopes.map((s) => <span key={s}>{SCOPE[s] ? tl(SCOPE[s][0], SCOPE[s][1]) : s}</span>)}</span>
                </div>
                <Button disabled={busy === g.id} onClick={() => void revoke(g.id)}>{tl("لغو دسترسی", "Revoke access")}</Button>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
