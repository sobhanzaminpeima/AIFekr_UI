import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CrmLanding } from "@/components/crm-landing";
import GrowthTracker from "@/components/growth-tracker";
import og from "@/assets/crm-og.png";
import { siteData, toMetadata } from "@/lib/site-data";

/** The CRM campaign page. A route of its own, so it does not load the rest of the platform. */
export async function generateMetadata(): Promise<Metadata> {
  const seo = (await siteData("/lp/crm"))?.seo;
  if (!seo) return {};
  const metadata = toMetadata(seo.metadata);
  const images = [{ url: new URL(og.src, "https://aifekr.com").href, width: 1200, height: 630, alt: "CRM فارسی AI فکر" }];
  return { ...metadata, openGraph: { ...metadata.openGraph, images }, twitter: { ...metadata.twitter, images } };
}

export default async function Page() {
  const site = await siteData("/lp/crm");
  if (!site?.seo) notFound();
  return <><CrmLanding site={{ plans: site.plans, signedIn: site.signedIn }} /><GrowthTracker growthModule={site.growthModule} /></>;
}
