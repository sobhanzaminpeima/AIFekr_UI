"use client";
import { useEffect } from "react";

type GaEvent = { key: string; name: string; params: Record<string, unknown> };
declare global { interface Window { gtag?: (...args: unknown[]) => void } }

/**
 * Forwards the signed-in user's verified business events (sign_up,
 * first_value_achieved, purchase) from the server outbox to GA4 with the page's
 * own gtag, so they share the visitor's GA client and session. An event is
 * acknowledged only after gtag reports delivery (event_callback); if GA is
 * blocked nothing is acknowledged and it is retried on a later page view.
 * Never blocks or breaks the page.
 */
export function GaBridge() {
  useEffect(() => {
    let cancelled = false;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    (async () => {
      try {
        const last = Number(sessionStorage.getItem("aifekr-ga-outbox") || 0);
        if (Date.now() - last < 60_000) return;
        sessionStorage.setItem("aifekr-ga-outbox", String(Date.now()));
        for (let i = 0; i < 20 && typeof window.gtag !== "function"; i++) await sleep(500);
        if (cancelled || typeof window.gtag !== "function") return;
        const res = await fetch("/api/analytics/ga-pending", { credentials: "include", cache: "no-store" });
        if (!res.ok) return;
        const { events } = (await res.json()) as { events?: GaEvent[] };
        const sent: string[] = [];
        for (const e of events ?? []) {
          if (cancelled) break;
          await new Promise<void>((done) => {
            const timer = setTimeout(done, 3000);
            window.gtag!("event", e.name, { ...e.params, event_callback: () => { clearTimeout(timer); sent.push(e.key); done(); } });
          });
        }
        if (sent.length) await fetch("/api/analytics/ga-ack", { method: "POST", credentials: "include", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keys: sent }) });
      } catch {
        /* analytics must fail open */
      }
    })();
    return () => { cancelled = true; };
  }, []);
  return null;
}
