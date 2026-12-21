import { expect, test } from "@playwright/test";
import { friendlyError } from "../lib/friendly-error";

test("raw statuses and codes become plain Persian with a next step", () => {
  expect(friendlyError("HTTP 500")).toContain("دوباره امتحان کن");
  expect(friendlyError(402 as unknown as string)).toContain("دوباره امتحان کن");
  expect(friendlyError("INSUFFICIENT_CREDITS")).toContain("کیف پول");
  expect(friendlyError("HTTP 429")).toContain("یک دقیقه");
  expect(friendlyError("upstream provider timeout")).toContain("کردیتی کم نشده");
  expect(friendlyError(new TypeError("Failed to fetch"))).toContain("اتصال");
  expect(friendlyError("")).toContain("مشکلی پیش آمد");
  expect(friendlyError("Not found")).not.toMatch(/not found/i);
});
test("messages already written for people pass through", () => {
  expect(friendlyError("این قابلیت فقط برای پلن‌های پرو و تیم فعال است")).toBe("این قابلیت فقط برای پلن‌های پرو و تیم فعال است");
  expect(friendlyError("The file is too large.", "en")).toBe("The file is too large.");
});
test("no raw code leaks in any language", () => {
  for (const lang of ["fa", "en", "tr", "de"]) expect(friendlyError("HTTP 503", lang)).not.toMatch(/HTTP|503/);
});
