import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { Platform } from "@/components/platform";
import { SiteProvider } from "@/components/site-link";
import GrowthTracker from "@/components/growth-tracker";
import { MAIN, fetchFrame, siteData, toMetadata, visitorIp } from "@/lib/site-data";
import { v2Ready } from "@/lib/live";
import { v2App, type ShellData } from "@/lib/live-app";
import { ShellProvider } from "@/components/live-shell-context";
import { commandCenterAccess, COMMAND_CENTER_ENV, HOME_PREFERENCE_COOKIE } from "@/lib/command-center";

type Props = { params: Promise<{ slug?: string[] }> };
const pathOf = async (params: Props["params"]) => "/" + ((await params).slug?.join("/") ?? "");

/**
 * A signed-in page's frame from the main site, with the visitor's own cookies.
 * Sends the visitor wherever the classic layout would (sign-in, onboarding...).
 */
const shellData = cache(async (path: string): Promise<ShellData | null> => {
  if (!MAIN || !v2App(path)) return null;
  const h = await headers();
  const requested = h.get("x-aifekr-path") || path;
  const res = await fetchFrame(`${MAIN}/api/app/shell?path=${encodeURIComponent(requested)}`, { cache: "no-store", headers: { cookie: h.get("cookie") || "", ...visitorIp(h) } });
  if (!res.ok) throw new Error(`App frame unavailable (${res.status})`);
  const data = await res.json();
  if (data.redirect) redirect(data.redirect);
  // Chat-only and /play frames are never routed here by the main site.
  if (!data.lang) throw new Error("Unsupported app frame");
  return data as ShellData;
});

const ownerData=cache(async()=>{
  const h=await headers();const response=await fetch(`${MAIN}/api/owner/me`,{cache:"no-store",headers:{cookie:h.get("cookie")||"",...visitorIp(h)}});
  if(response.status===401)redirect("/owner/login");if(!response.ok)throw Error(`Owner portal unavailable (${response.status})`);return response.json();
});

const FEATURES_META: Record<string, [string, string]> = {
  fa: ["همهٔ ابزارهای AIFekr", "فهرست کامل ابزارهای AIFekr برای کار، تولید محتوا و یادگیری."],
  en: ["All AIFekr tools", "The full list of AIFekr tools for work, content and learning."],
  de: ["Alle AIFekr-Werkzeuge", "Alle AIFekr-Werkzeuge für Arbeit, Inhalte und Lernen."],
  tr: ["Tüm AIFekr araçları", "İş, içerik ve öğrenme için tüm AIFekr araçları."],
};
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const path = await pathOf(params);
  if(MAIN && path === "/owner"){await ownerData();return {title:"AIFekr | Owner portal",robots:{index:false,follow:false}};}
  if (MAIN && v2App(path)) return toMetadata((await shellData(path))!.metadata);
  // The full module list lives only in this app, so its metadata does too.
  if (path === "/features") {
    const lang = (await headers()).get("x-ui-lang") || "fa";
    const [title, description] = FEATURES_META[lang] ?? FEATURES_META.fa;
    return { title, description, alternates: { canonical: "https://aifekr.com/features" } };
  }
  const data = await siteData(path);
  return data?.seo ? toMetadata(data.seo.metadata) : {};
}

export default async function Page({ params }: Props) {
  const path = await pathOf(params);
  if(MAIN && path === "/owner") {await ownerData();const data=await siteData("/");return <SiteProvider data={data}><Platform path={path}/></SiteProvider>;}
  // Never expose a prototype through an unconnected route on the live server.
  if (MAIN && !v2Ready(path) && !v2App(path)) notFound();
  const data = await siteData(path);
  // Live pages exist only where the main site has the same page (same URL, same SEO).
  if (MAIN && v2Ready(path) && path !== "/features" && !data?.seo) notFound();
  const shell = await shellData(path);
  // V2 AI Command Center on /home: server-enforced cohort, default off (lib/command-center.ts).
  // The flag decides the V2 frame for every member page, not only Home.
  const access = shell ? commandCenterAccess({
    setting: process.env[COMMAND_CENTER_ENV],
    role: shell.user.role,
    preference: (await cookies()).get(HOME_PREFERENCE_COOKIE)?.value,
  }) : null;
  const commandCenter = access?.enabled ? "on" : access?.eligible ? "eligible" : "off";
  return (
    <SiteProvider data={data}>
      <ShellProvider data={shell}>
      {data?.seo?.jsonLd.length ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data.seo.jsonLd).replace(/</g, "\u003c") }} /> : null}
      <Platform path={path} commandCenter={commandCenter} />
      {data && <GrowthTracker />}
      </ShellProvider>
    </SiteProvider>
  );
}
