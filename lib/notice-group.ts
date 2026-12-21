// Notification groups for the notification center filter, from the stored `type`.
export type NoticeGroup = "money" | "content" | "growth" | "learning" | "other";

export function noticeGroup(type: string | null | undefined): NoticeGroup {
  const t = (type || "").toLowerCase();
  if (/payment|commission|wallet|credit|invoice|refund|plan|subscription|receipt/.test(t)) return "money";
  if (/voice|video|image|music|media|studio|gallery|generation/.test(t)) return "content";
  if (/seo|social|instagram|lead|crm|campaign|comment/.test(t)) return "growth";
  if (/student|academy|course|exam|quiz|learn/.test(t)) return "learning";
  return "other";
}

export const NOTICE_GROUPS: [NoticeGroup, string, string][] = [
  ["money", "پرداخت و کیف پول", "Payments & wallet"],
  ["content", "تولید محتوا", "Content"],
  ["growth", "رشد و شبکه‌ها", "Growth & social"],
  ["learning", "آموزش", "Learning"],
  ["other", "سایر", "Other"],
];
