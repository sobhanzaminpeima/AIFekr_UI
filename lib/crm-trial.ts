/** "۲ روز و ۵ ساعت": the real time left on the CRM trial, in the two largest units. */
export function trialTimeLeft(ms: number, locale: string): string {
  const minutes = Math.max(1, Math.floor(ms / 60_000));
  const d = Math.floor(minutes / 1440), h = Math.floor((minutes % 1440) / 60), m = minutes % 60;
  const words = { fa: ["روز", "ساعت", "دقیقه", " و "], en: ["d", "h", "min", " "], de: ["T", "Std.", "Min.", " "], tr: ["gün", "saat", "dk", " "] }[locale] ?? ["d", "h", "min", " "];
  const n = (v: number) => v.toLocaleString(locale === "fa" ? "fa-IR" : "en-US");
  const parts = d ? [[d, 0], [h, 1]] : h ? [[h, 1], [m, 2]] : [[m, 2]];
  return parts.filter(([v]) => v > 0).map(([v, u]) => `${n(v)} ${words[u]}`).join(words[3]);
}

/** The main site's sign-up for a CRM landing visitor; campaign values travel along so sign-up keeps them. */
export function crmSignupHref(search: string): string {
  const q = new URLSearchParams({ redirect: "/crm", entry: "crm" });
  const from = new URLSearchParams(search);
  for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "ref"]) { const v = from.get(k); if (v) q.set(k, v.slice(0, 120)); }
  return `/register?${q}`;
}
