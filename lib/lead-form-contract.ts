export const leadFieldKeys = [
  "name",
  "phone",
  "email",
  "company",
  "message",
] as const;
/** Match the backend's fixed field model; never let a hidden field remain required. */
export function leadFieldPayload(values: Record<string, unknown>) {
  return Object.fromEntries(
    leadFieldKeys.map((key) => {
      const show = key === "name" || values[key + "_show"] === true;
      return [
        key,
        { show, required: show && values[key + "_required"] === true },
      ];
    }),
  );
}
export function publicLeadPaths(slug: string) {
  const segment = encodeURIComponent(slug);
  return {
    page: `/f/${segment}`,
    embed: `/api/public/leadform/${segment}/embed`,
    webhook: `/api/public/leadform/${segment}`,
  };
}
function safeUrl(path: string, origin: string) {
  const url = new URL(path, origin);
  if (!["https:", "http:"].includes(url.protocol))
    throw Error("INVALID_ORIGIN");
  return url.href;
}
export function leadEmbedCode(origin: string, slug: string) {
  return `<script src="${safeUrl(publicLeadPaths(slug).embed, origin)}" async></script>`;
}
export function leadIframeCode(origin: string, slug: string, title = "Contact") {
  const safeTitle = title.replace(/["<>]/g, "").slice(0, 80) || "Contact";
  return `<iframe title="${safeTitle}" src="${safeUrl(publicLeadPaths(slug).page, origin)}" width="100%" height="640" style="border:0;border-radius:12px"></iframe>`;
}
export function leadWebhookUrl(origin: string, slug: string) {
  return safeUrl(publicLeadPaths(slug).webhook, origin);
}
export function leadCurlExample(origin: string, slug: string) {
  const endpoint = leadWebhookUrl(origin, slug);
  return `curl -X POST "${endpoint}" \\\n  -H "Authorization: Bearer $LEAD_SERVER_KEY" \\\n  -H "Idempotency-Key: demo-event-00001" \\\n  -H "Content-Type: application/json" \\\n  --data '{"version":1,"name":"Example","phone":"+989121234567","utm_campaign":"site"}'`;
}
