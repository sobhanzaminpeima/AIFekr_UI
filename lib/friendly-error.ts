// Plain-language error text. Raw codes, HTTP statuses and English technical
// messages never reach the user: they become one sentence that says what
// happened and what to do next. Messages already written for people pass through.

type Pair = [fa: string, en: string];
const NEXT_STEP: Record<string, Pair> = {
  credits: ["اعتبارت برای این کار کافی نیست. از صفحهٔ «کیف پول و اعتبار» یک بسته بخر و دوباره امتحان کن.", "You don't have enough credits for this. Buy a pack on the Wallet page and try again."],
  auth: ["نشستت تمام شده. دوباره وارد شو و ادامه بده.", "Your session has ended. Sign in again to continue."],
  forbidden: ["این بخش برای حساب تو باز نیست. اگر فکر می‌کنی اشتباه است، با پشتیبانی تماس بگیر.", "This isn't available for your account. Contact support if you think it's a mistake."],
  notFound: ["چیزی که دنبالش بودی پیدا نشد؛ شاید حذف شده باشد. صفحه را تازه کن.", "We couldn't find that; it may have been removed. Refresh the page."],
  rate: ["درخواست‌ها زیاد شد. یک دقیقه صبر کن و دوباره امتحان کن.", "Too many requests. Wait a minute and try again."],
  model: ["مدل هوش مصنوعی الان جواب نداد. چند لحظهٔ دیگر دوباره امتحان کن؛ کردیتی کم نشده است.", "The AI model didn't respond. Try again in a moment; no credits were taken."],
  network: ["اتصال اینترنت برقرار نشد. اتصالت را بررسی کن و دوباره امتحان کن.", "Couldn't connect. Check your connection and try again."],
  invalid: ["بعضی از اطلاعات فرم درست نیست. فیلدها را بررسی کن و دوباره بفرست.", "Some of the form details aren't right. Check the fields and try again."],
  server: ["مشکلی پیش آمد و کار انجام نشد. چند لحظهٔ دیگر دوباره امتحان کن.", "Something went wrong. Try again in a moment."],
};

function kindOf(raw: string): keyof typeof NEXT_STEP | null {
  const s = raw.trim();
  if (/INSUFFICIENT_CREDITS|NOT_ENOUGH_CREDITS|CREDITS_TO_CONTINUE|insufficient credits|out of credits/i.test(s)) return "credits";
  if (/^(HTTP )?401\b|UNAUTHORI[SZ]ED|NOT_AUTHENTICATED|SESSION_EXPIRED/i.test(s)) return "auth";
  if (/^(HTTP )?403\b|FORBIDDEN|PLAN_REQUIRED|NOT_ALLOWED/i.test(s)) return "forbidden";
  if (/^(HTTP )?404\b|NOT_FOUND|^not found\.?$/i.test(s)) return "notFound";
  if (/^(HTTP )?429\b|RATE_LIMIT|TOO_MANY/i.test(s)) return "rate";
  if (/PROVIDER|MODEL_(FAILED|UNAVAILABLE)|upstream|openai|anthropic|gemini|deepseek|timeout|STALL/i.test(s)) return "model";
  if (/Failed to fetch|NetworkError|Load failed|ECONN|network/i.test(s)) return "network";
  if (/^(HTTP )?(400|422)\b|VALIDATION|INVALID_/i.test(s)) return "invalid";
  if (/^(HTTP )?5\d\d\b|Internal Server Error|REQUEST_FAILED|LOAD_FAILED|Unexpected token|JSON/i.test(s)) return "server";
  return null;
}

/** True when text looks like it was written for a developer, not a person. */
function looksRaw(s: string): boolean {
  return /^[A-Z0-9_.:-]{3,}$/.test(s) || /^\d{3}$/.test(s) || /^HTTP \d{3}/.test(s) || /^(Error|TypeError|SyntaxError)\b/.test(s) || /[{}[\]]/.test(s) || /\b(undefined|null|stack|prisma)\b/i.test(s);
}

export function friendlyError(raw: unknown, lang = "fa"): string {
  const text = typeof raw === "number" ? String(raw) : raw instanceof Error ? raw.message : typeof raw === "string" ? raw : "";
  const kind = kindOf(text) ?? (!text || looksRaw(text) ? "server" : null);
  if (!kind) return text; // already a human sentence (Persian or otherwise)
  return NEXT_STEP[kind][lang === "fa" ? 0 : 1];
}
