// AIFekr V2 AI Command Center rollout gate. Evaluated on the server only
// (app/[[...slug]]/page.tsx) from the UI server's env and the role the main
// site returned in /api/app/shell; the browser cannot turn it on.
export const COMMAND_CENTER_ENV = "AIFEKR_COMMAND_CENTER";
/** Cookie a user sets with "Classic workspace"; it can only turn V2 off. */
export const HOME_PREFERENCE_COOKIE = "aifekr_home";

export type CommandCenterMode = "on" | "eligible" | "off";
export type CommandCenterSetting = "off" | "admin" | "all";
export const parseSetting = (raw: string | undefined | null): CommandCenterSetting => {
  const v = (raw || "").trim().toLowerCase();
  return v === "admin" || v === "all" ? v : "off";
};

const ADMIN_ROLES = new Set(["ADMIN", "SUPER_ADMIN"]);

/** Whether this signed-in user sees the Command Center on /home. */
export function commandCenterAccess(input: { setting: string | undefined | null; role: string | null | undefined; preference: string | null | undefined }): { eligible: boolean; enabled: boolean } {
  const setting = parseSetting(input.setting);
  const eligible = setting === "all" || (setting === "admin" && ADMIN_ROLES.has(String(input.role || "")));
  return { eligible, enabled: eligible && input.preference !== "classic" };
}

/** Client side: remember the choice for a year; the server reads it on the next /home. */
export function setHomePreference(mode: "classic" | "v2") {
  document.cookie = mode === "classic"
    ? `${HOME_PREFERENCE_COOKIE}=classic; path=/; max-age=31536000; samesite=lax`
    : `${HOME_PREFERENCE_COOKIE}=; path=/; max-age=0; samesite=lax`;
}
