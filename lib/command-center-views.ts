// Allowlisted canvas views for the Command Center. Each view has a fixed,
// same-origin data source (never chosen by the model), a zod schema for that
// source's response, and the classic route that shows the full module.
import { z } from "zod";

export const VIEW_SCHEMA_VERSION = 1;

const creditsUsage = z.object({
  wallets: z.object({ aiCredits: z.number(), mediaCredits: z.number(), voiceMinutes: z.number() }),
  breakdown: z.array(z.object({ type: z.string().max(80), count: z.number(), creditsSpent: z.number() })).max(200),
  totalCreditsSpent30d: z.number(),
  sinceIso: z.string().max(40),
});
const crmContacts = z.object({
  contacts: z.array(z.object({
    id: z.string().max(64), name: z.string().max(300), phone: z.string().max(64).nullable(), email: z.string().max(300).nullable(),
    company: z.string().max(300).nullable(), status: z.string().max(40), lastContact: z.string().max(40).nullable(),
  })).max(500),
});

export const VIEWS = {
  credits_usage: { source: "/api/credits/usage-summary", route: "/credits", schema: creditsUsage, title: ["اعتبار و مصرف", "Credits and usage"] },
  crm_contacts: { source: "/api/crm/contacts", route: "/crm", schema: crmContacts, title: ["مخاطبان CRM", "CRM contacts"] },
} as const;
export type ViewType = keyof typeof VIEWS;
export type CreditsUsage = z.infer<typeof creditsUsage>;
export type CrmContacts = z.infer<typeof crmContacts>;
export type ViewDescriptor = { schemaVersion: typeof VIEW_SCHEMA_VERSION; viewId: string; type: ViewType };

export const isViewType = (t: unknown): t is ViewType => typeof t === "string" && Object.prototype.hasOwnProperty.call(VIEWS, t);

/** Validates a view descriptor; anything unknown or malformed is rejected. */
export function parseDescriptor(raw: unknown): ViewDescriptor | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  const keys = Object.keys(d).sort().join(",");
  if (keys !== "schemaVersion,type,viewId") return null;
  if (d.schemaVersion !== VIEW_SCHEMA_VERSION || !isViewType(d.type) || typeof d.viewId !== "string" || !/^[a-z0-9_-]{1,40}$/i.test(d.viewId)) return null;
  return { schemaVersion: VIEW_SCHEMA_VERSION, viewId: d.viewId, type: d.type };
}

/** Validates a data source's response for a view; null when it does not match. */
export function parseViewData<T extends ViewType>(type: T, data: unknown): z.infer<(typeof VIEWS)[T]["schema"]> | null {
  const result = VIEWS[type].schema.safeParse(data);
  return result.success ? (result.data as z.infer<(typeof VIEWS)[T]["schema"]>) : null;
}

// Deterministic read-only intent matching. Only phrases that plainly ask to
// SEE these records open a canvas; everything else stays a normal chat.
const INTENTS: { type: ViewType; patterns: RegExp[] }[] = [
  { type: "credits_usage", patterns: [/\b(my )?(credits?|usage|balance)\b/i, /اعتبار|مصرف|موجودی|کردیت/, /\bkredi|kullanım|bakiye/i] },
  { type: "crm_contacts", patterns: [/\b(leads?|contacts?|customers?|crm)\b/i, /سرنخ|مخاطب|مشتری|مشتریان|لید|crm/i, /\b(müşteri|kişiler|potansiyel)/i] },
];
const ASK_TO_SEE = [/\b(show|list|see|view|open|check|how many)\b/i, /نشان|نمایش|ببینم|لیست|فهرست|چقدر|باز کن|چک کن|نشون/, /\b(göster|listele|kaç|aç)\b/i];

export function matchView(text: string): ViewType | null {
  const t = text.trim();
  if (!t || t.length > 300) return null;
  if (!ASK_TO_SEE.some((r) => r.test(t))) return null;
  return INTENTS.find((i) => i.patterns.some((p) => p.test(t)))?.type ?? null;
}
