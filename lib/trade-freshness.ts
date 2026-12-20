// Whether Trade prices may be shown as current. Old prices that look live
// make people decide on numbers that are hours or days old, so the answer
// comes from the data's own timestamp, never from when the page last polled.

export type Freshness = "live" | "delayed" | "stale" | "closed" | "none";

const INTERVAL_MIN: Record<string, number> = { "1min": 1, "5min": 5, "15min": 15, "30min": 30, "1h": 60, "4h": 240, "1day": 1440 };
/** Extra minutes allowed past one bar before the data counts as old. */
export const SAFE_MARGIN_MIN = 15;

/** Forex trades from Sunday 21:00 to Friday 21:00 UTC. */
export function forexClosed(now: Date): boolean {
  const d = now.getUTCDay(), h = now.getUTCHours();
  return d === 6 || (d === 5 && h >= 21) || (d === 0 && h < 21);
}

/** Stocks: regular US session, Mon–Fri 14:30–21:00 UTC. Outside it the last close is the price. */
export function stockClosed(now: Date): boolean {
  const d = now.getUTCDay(), m = now.getUTCHours() * 60 + now.getUTCMinutes();
  return d === 0 || d === 6 || m < 14 * 60 + 30 || m >= 21 * 60;
}

export interface FreshnessInput {
  /** Open time (ms) of the newest bar we have, closed or forming. */
  lastBarT: number | null | undefined;
  interval: string;
  /** crypto | forex | metal | index | stock */
  cls: string;
  now?: number;
  /** false when the live poll failed. */
  feedOk?: boolean;
  /** true when the market data request itself failed. */
  failed?: boolean;
}

export interface FreshnessResult {
  state: Freshness;
  /** When the newest price was observed (end of its bar, capped at now). */
  asOf: number | null;
  ageMin: number | null;
  /** Prices may be acted on: signals and paper orders are enabled. */
  usable: boolean;
}

export function tradeFreshness({ lastBarT, interval, cls, now = Date.now(), feedOk = true, failed = false }: FreshnessInput): FreshnessResult {
  if (failed || !lastBarT || !Number.isFinite(lastBarT)) return { state: "none", asOf: null, ageMin: null, usable: false };
  const barMin = INTERVAL_MIN[interval] ?? 60;
  const asOf = Math.min(now, lastBarT + barMin * 60_000);
  const ageMin = Math.max(0, (now - asOf) / 60_000);
  const date = new Date(now);
  const closed = (cls === "forex" || cls === "metal") ? forexClosed(date) : cls === "stock" || cls === "index" ? stockClosed(date) : false;
  if (closed) return { state: "closed", asOf, ageMin, usable: false };
  if (ageMin > barMin + SAFE_MARGIN_MIN) return { state: "stale", asOf, ageMin, usable: false };
  return { state: feedOk ? "live" : "delayed", asOf, ageMin, usable: true };
}

const LABEL: Record<Freshness, string> = {
  live: "● زنده",
  delayed: "● با تأخیر",
  stale: "⚠ داده قدیمی است",
  closed: "○ بازار بسته است",
  none: "○ اطلاعات قیمت در دسترس نیست",
};
export const freshnessLabel = (s: Freshness) => LABEL[s];

/** "آخرین به‌روزرسانی: ۲۱ آذر، ۱۴:۰۵" in the viewer's local time. */
export function asOfLabel(asOf: number | null): string {
  if (!asOf) return "اطلاعات قیمت در دسترس نیست";
  const t = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(asOf));
  return `آخرین به‌روزرسانی: ${t}`;
}

export function blockedReason(s: Freshness): string {
  return s === "closed"
    ? "بازار بسته است؛ قیمت‌ها مربوط به آخرین بسته‌شدن‌اند. سیگنال و سفارش آزمایشی تا باز شدن بازار غیرفعال است."
    : s === "none"
      ? "اطلاعات قیمت در دسترس نیست؛ سیگنال و سفارش آزمایشی غیرفعال است."
      : "داده قدیمی است؛ قیمت‌ها زنده نیستند. سیگنال و سفارش آزمایشی تا رسیدن دادهٔ تازه غیرفعال است.";
}
