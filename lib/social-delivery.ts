/** Plain wording for what Instagram told us. "Accepted" is all Meta confirms; whether the person saw it is not known. */
type Pair = [string, string];
const DM: Record<string, Pair> = {
  sent: ["اینستاگرام پذیرفت", "Accepted by Instagram"],
  sent_public_fallback: ["فقط پاسخ عمومی گذاشته شد", "Public reply only"],
  processing: ["در حال ارسال", "Sending"],
  awaiting_follow: ["منتظر فالو", "Waiting for follow"],
  no_match: ["کلمهٔ کلیدی نداشت", "No keyword in it"],
  skipped: ["فرستاده نشد", "Not sent"],
  failed: ["ناموفق", "Failed"],
  unknown: ["نامشخص؛ دستی بررسی کنید", "Unknown — check by hand"],
};
const PUBLIC: Record<string, Pair> = {
  accepted: ["اینستاگرام پذیرفت", "Accepted by Instagram"],
  pending: ["در صف", "Queued"],
  sending: ["در حال ارسال", "Sending"],
  failed: ["ناموفق", "Failed"],
  unknown: ["نامشخص؛ دستی بررسی کنید", "Unknown — check by hand"],
  skipped: ["فرستاده نشد (دایرکت تأیید نشد)", "Skipped (DM not accepted)"],
};
const REASON: Record<string, Pair> = {
  answered_by_owner: ["خودتان قبلاً زیر این کامنت جواب داده‌اید", "You had already replied under this comment"],
  reply_author_unknown: ["زیر این کامنت جوابی هست که نویسنده‌اش معلوم نیست", "Someone already replied and Instagram hides who"],
  rate_limit_750_per_hour: ["سقف ارسال ساعتی پر شده بود", "The hourly sending limit was reached"],
  follow_gate_needs_contact_id: ["اینستاگرام شناسهٔ این شخص را نداد", "Instagram did not give this person's id"],
  interrupted_while_sending: ["سرور هنگام ارسال قطع شد؛ خودکار دوباره فرستاده نمی‌شود", "The server stopped mid-send; it is not resent automatically"],
  duplicate_recipient_in_campaign: ["این کاربر قبلاً پیام این کمپین را دریافت کرده است", "This user already received this campaign DM"],
  outside_7_day_window: ["بیش از ۷ روز از زمان کامنت گذشته است", "Comment is outside the 7-day Meta eligibility window"],
};
const pick = (map: Record<string, Pair>, key: unknown, fa: boolean) => map[String(key ?? "")]?.[fa ? 0 : 1];
export const dmStatus = (status: unknown, fa: boolean) => pick(DM, status, fa) ?? String(status ?? "—");
export const publicStatus = (status: unknown, fa: boolean) => (status == null ? "—" : pick(PUBLIC, status, fa) ?? String(status));
export const deliveryReason = (reason: unknown, fa: boolean) => (reason ? pick(REASON, reason, fa) ?? String(reason) : "");

/** A row of a campaign that asks for the follow first: "sent" there means the link itself went out. */
export const campaignDmStatus = (row: { status?: unknown; gated?: unknown }, fa: boolean) => (row.gated && row.status === "sent" ? (fa ? "لینک فرستاده شد" : "Link sent") : dmStatus(row.status, fa));
export type FollowFunnel = { first: number; waiting: number; linkSent: number };
/** The three steps of "follow first, then the link", so it shows where people drop off. */
export const followFunnel = (d: FollowFunnel, fa: boolean): Pair[] => {
  const n = (v: number) => v.toLocaleString(fa ? "fa-IR" : "en-GB");
  return [[fa ? "پیام اول" : "First message", n(d.first)], [fa ? "منتظر فالو" : "Waiting for follow", n(d.waiting)], [fa ? "لینک فرستاده شد" : "Link sent", n(d.linkSent)]];
};

/** Label on a message the account sent. Nothing for a message the contact wrote. */
export function originLabel(m: { direction: string; origin: string | null; campaign: string | null }, fa: boolean): string {
  if (m.direction !== "outbound") return "";
  if (m.origin === "campaign") return m.campaign ? (fa ? `از کمپین ${m.campaign}` : `From campaign ${m.campaign}`) : fa ? "از کمپین" : "From a campaign";
  return m.origin === "rule" ? (fa ? "پاسخ خودکار" : "Automatic reply") : fa ? "دستی" : "Manual";
}
