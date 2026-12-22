// What a visitor started on the landing, kept in their own browser until they
// have an account: the text for their first task and the goal they picked.
const DRAFT = "aifekr-landing-draft", GOAL = "aifekr-landing-goal";
const MAX_AGE = 7 * 86400000;
export const LANDING_GOALS = ["content", "business", "education"] as const;
export type LandingGoal = (typeof LANDING_GOALS)[number];

const put = (key: string, value: string) => { try { localStorage.setItem(key, JSON.stringify({ value, at: Date.now() })); } catch {} };
/** Read once: the value is removed, so it never comes back in a later visit. */
function take(key: string): string {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return "";
    localStorage.removeItem(key);
    const d = JSON.parse(raw) as { value?: unknown; at?: unknown };
    return typeof d.value === "string" && typeof d.at === "number" && Date.now() - d.at < MAX_AGE ? d.value : "";
  } catch { return ""; }
}
export type DraftTool = "chat" | "image" | "voice";
export const saveDraft = (tool: DraftTool, text: string) => { if (text.trim()) put(DRAFT, `${tool}:${text.trim().slice(0, 2000)}`); };
/** The text waiting for this tool; another tool's text is left where it is. */
export function takeDraft(tool: DraftTool): string {
  try {
    const value = (JSON.parse(localStorage.getItem(DRAFT) || "{}") as { value?: string }).value;
    if (!value?.startsWith(tool + ":")) return "";
  } catch { return ""; }
  return take(DRAFT).slice(tool.length + 1);
}
export const saveLandingGoal = (goal: LandingGoal) => put(GOAL, goal);
export const takeLandingGoal = (): LandingGoal | null => LANDING_GOALS.find((g) => g === take(GOAL)) ?? null;

/** Counted in the site's existing Google Analytics; carries no text the visitor typed. */
export function landingEvent(event: "landing_hero_click" | "landing_task_click" | "landing_door_click" | "landing_final_click", detail?: string) {
  try {
    const w = window as unknown as { dataLayer?: unknown[] };
    (w.dataLayer ??= []).push({ event, ...(detail ? { landing_detail: detail } : {}) });
  } catch {}
}
