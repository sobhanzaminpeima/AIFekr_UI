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

const money = z.union([z.number(), z.string().regex(/^-?\d+(\.\d+)?$/).transform(Number)]);
const accountingSummary = z.object({
  cashBalance: z.number(), receivablesOutstanding: z.number(), payablesOutstanding: z.number(),
  monthRevenue: z.number(), monthExpense: z.number(), monthNetProfit: z.number(),
  trend: z.array(z.object({ label: z.string().max(40), revenue: z.number(), expense: z.number() })).max(24),
  overdueInvoices: z.array(z.object({ id: z.string().max(64), invoiceNumber: z.string().max(80), total: z.number(), contactName: z.string().max(300) })).max(200),
});
const propertyList = z.object({
  properties: z.array(z.object({
    id: z.string().max(64), title: z.string().max(300), listingType: z.string().max(40), propertyType: z.string().max(40),
    price: money.nullable(), currency: z.string().max(10).nullable(), city: z.string().max(120).nullable(), bedrooms: z.number().nullable(), status: z.string().max(40),
  })).max(500),
});
const voiceProjects = z.object({
  projects: z.array(z.object({ id: z.string().max(64), name: z.string().max(300), language: z.string().max(10), archivedAt: z.string().max(40).nullable(), updatedAt: z.string().max(40) })).max(100),
  credits: z.number().optional(),
});

export const VIEWS = {
  credits_usage: { source: "/api/credits/usage-summary", route: "/credits", schema: creditsUsage, title: ["اعتبار و مصرف", "Credits and usage"] },
  crm_contacts: { source: "/api/crm/contacts", route: "/crm", schema: crmContacts, title: ["مخاطبان CRM", "CRM contacts"] },
  accounting_summary: { source: "/api/accounting/dashboard", route: "/accounting", schema: accountingSummary, title: ["خلاصه مالی این ماه", "This month's finances"] },
  property_list: { source: "/api/crm/properties", route: "/crm?tab=properties", schema: propertyList, title: ["فایل‌های ملک", "Property listings"] },
  voice_projects: { source: "/api/voice-studio", route: "/voice-studio", schema: voiceProjects, title: ["پروژه‌های استودیو صدا", "Voice Studio projects"] },
} as const;
export type ViewType = keyof typeof VIEWS;
export type CreditsUsage = z.infer<typeof creditsUsage>;
export type CrmContacts = z.infer<typeof crmContacts>;
export type AccountingSummary = z.infer<typeof accountingSummary>;
export type PropertyList = z.infer<typeof propertyList>;
export type VoiceProjects = z.infer<typeof voiceProjects>;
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
  { type: "voice_projects", patterns: [/\bvoice (studio|projects?)\b/i, /پروژه.{0,4}(های )?(صدا|صوتی)|استودیو صدا/, /ses (projeleri|stüdyosu)/i] },
  { type: "accounting_summary", patterns: [/\b(income|expenses?|revenue|profit|accounting|finances?)\b/i, /درآمد|هزینه‌?ها|سود|حسابداری|وضعیت مالی/, /\b(gelir|gider|kâr|muhasebe)/i] },
  { type: "property_list", patterns: [/\b(propert(y|ies)|listings?)\b/i, /املاک|فایل.{0,4}(های )?ملک|ملک‌?ها/, /\b(mülk|ilan)/i] },
  { type: "credits_usage", patterns: [/\b(my )?(credits?|usage|balance)\b/i, /اعتبار|مصرف|موجودی|کردیت/, /\bkredi|kullanım|bakiye/i] },
  { type: "crm_contacts", patterns: [/\b(leads?|contacts?|customers?|crm)\b/i, /سرنخ|مخاطب|مشتری|مشتریان|لید|crm/i, /\b(müşteri|kişiler|potansiyel)/i] },
];
const ASK_TO_SEE = [/\b(show|list|see|view|open|check|how many)\b/i, /نشان|نمایش|ببینم|لیست|فهرست|چقدر|باز کن|چک کن|نشون/, /\b(göster|listele|kaç|aç)/i];

export function matchView(text: string): ViewType | null {
  const t = text.trim();
  if (!t || t.length > 300) return null;
  if (!ASK_TO_SEE.some((r) => r.test(t))) return null;
  return INTENTS.find((i) => i.patterns.some((p) => p.test(t)))?.type ?? null;
}

// Actions the backend orchestrator staged during a chat answer. Only the id is
// ever sent back; the server re-validates owner, expiry, permission and args.
const proposedAction = z.object({ id: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/), summary: z.string().min(1).max(500), expiresAt: z.string().max(40) });
export type ProposedAction = z.infer<typeof proposedAction>;
export function parseActions(raw: unknown): ProposedAction[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 5).flatMap((a) => { const r = proposedAction.safeParse(a); return r.success ? [r.data] : []; });
}
export type ActionState = "pending" | "running" | "executed" | "rejected" | "failed" | "expired" | "denied";
/** Maps the action route's answer to what the card shows (backend app/api/orchestrator/action/[id]). */
export function actionOutcome(confirm: boolean, status: number, serverStatus?: string): ActionState {
  if (status >= 200 && status < 300) return confirm ? "executed" : "rejected";
  if (status === 410) return "expired";
  if (status === 403) return "denied";
  if (status === 409) return serverStatus === "EXECUTED" || serverStatus === "CONFIRMED" ? "executed" : serverStatus === "REJECTED" ? "rejected" : serverStatus === "EXPIRED" ? "expired" : "failed";
  return confirm ? "failed" : "pending";
}
