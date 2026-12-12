// Command Center usage events, sent through the page's existing GA tag (the
// same tag and consent posture as the classic site). Privacy by construction:
// only allowlisted event names, and only allowlisted parameters whose values
// are short enums or small integers. Never prompt text, names, ids, amounts or
// record data. Fails open: analytics can never break the page.
import { VIEWS } from "./command-center-views";

const VIEW_NAMES = Object.keys(VIEWS);
const ENUMS: Record<string, readonly string[]> = {
  kind: ["chat", "view"],
  view: VIEW_NAMES,
  outcome: ["executed", "rejected", "expired", "denied", "failed"],
  source: ["composer", "chip"],
  lang: ["fa", "en", "de", "tr"],
};
export const TELEMETRY_EVENTS = {
  v2_home_view: ["lang"],
  intent_submitted: ["kind", "source"],
  canvas_opened: ["view"],
  first_task_completed: ["kind", "view"],
  classic_mode_selected: [],
  v2_mode_selected: [],
  workspace_resumed: [],
  action_confirmed: ["outcome"],
  action_failed: ["outcome"],
} as const satisfies Record<string, readonly string[]>;
export type TelemetryEvent = keyof typeof TELEMETRY_EVENTS;

/** Keeps only allowlisted keys with allowlisted values; everything else is dropped. */
export function sanitize(name: string, params: Record<string, unknown> = {}): { name: TelemetryEvent; params: Record<string, string> } | null {
  if (!Object.prototype.hasOwnProperty.call(TELEMETRY_EVENTS, name)) return null;
  const allowed = TELEMETRY_EVENTS[name as TelemetryEvent] as readonly string[];
  const out: Record<string, string> = {};
  for (const key of allowed) {
    const v = params[key];
    if (typeof v === "string" && ENUMS[key]?.includes(v)) out[key] = v;
  }
  return { name: name as TelemetryEvent, params: { ...out, ui_version: "v2_command_center" } };
}

declare global { interface Window { gtag?: (...args: unknown[]) => void } }
const sentOnce = new Set<string>();

export function track(name: TelemetryEvent, params: Record<string, unknown> = {}, opts: { oncePerPage?: boolean } = {}) {
  try {
    const e = sanitize(name, params);
    if (!e || typeof window === "undefined" || typeof window.gtag !== "function") return;
    if (opts.oncePerPage) { if (sentOnce.has(name)) return; sentOnce.add(name); }
    window.gtag("event", e.name, e.params);
  } catch { /* analytics must fail open */ }
}
