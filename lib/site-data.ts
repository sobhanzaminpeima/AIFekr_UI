import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { v2Ready, type SiteData } from "@/lib/live";
import { v2App } from "@/lib/live-app";

export const MAIN = process.env.UI_MAIN_ORIGIN;

/**
 * The visitor's address as nginx reported it. The main site rate-limits by
 * client IP; without this every request from this app would count against one
 * shared bucket and, under load, answer 429 for everybody.
 */
export function visitorIp(h: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  const forwarded = h.get("x-forwarded-for"), real = h.get("x-real-ip");
  if (forwarded) out["x-forwarded-for"] = forwarded;
  if (real) out["x-real-ip"] = real;
  return out;
}
/** One quick retry for a transient 429/5xx from the main site, so a busy moment does not become the error page. */
export async function fetchFrame(url: string, init: RequestInit): Promise<Response> {
  const res = await fetch(url, init);
  if (res.status !== 429 && res.status < 500) return res;
  const wait = Math.min(1500, Number(res.headers.get("retry-after") || 0) * 1000 || 400);
  await new Promise((r) => setTimeout(r, wait));
  return fetch(url, init);
}

/** Real public content from the main site, cached for a minute; null outside live mode. */
export const siteData = cache(async (path: string): Promise<SiteData | null> => {
  if (!MAIN || !(v2Ready(path) || v2App(path))) return null;
  const lang = (await headers()).get("x-ui-lang") || "fa";
  const res = await fetchFrame(`${MAIN}/api/public/site?lang=${encodeURIComponent(lang)}&path=${encodeURIComponent(path)}`, { cache:"no-store", headers: visitorIp(await headers()) });
  // Never fall back to demo content on aifekr.com; the error page is shown instead.
  if (!res.ok) throw new Error(`Site content unavailable (${res.status})`);
  return { ...((await res.json()) as SiteData), signedIn: (await cookies()).has("token"), crmOffer: (await cookies()).has("afk_crm_offer") };
});

export const toMetadata = (raw: Record<string, unknown>): Metadata => {
  const { metadataBase, ...rest } = raw as Metadata & { metadataBase?: string };
  return { ...rest, metadataBase: metadataBase ? new URL(metadataBase) : undefined };
};
