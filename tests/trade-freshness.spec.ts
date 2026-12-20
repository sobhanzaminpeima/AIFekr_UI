import { expect, test } from "@playwright/test";
import { asOfLabel, freshnessLabel, tradeFreshness } from "../lib/trade-freshness";

// Tuesday 2026-12-15 12:00 UTC: forex and crypto open, US stocks before the open.
const NOW = Date.UTC(2026, 11, 15, 12, 0);
const H = 3_600_000;

test("fresh crypto bars are live and usable", () => {
  const r = tradeFreshness({ lastBarT: NOW - H, interval: "1h", cls: "crypto", now: NOW });
  expect(r.state).toBe("live");
  expect(r.usable).toBe(true);
});

test("a bar thousands of minutes old is stale and blocks signals and orders", () => {
  const r = tradeFreshness({ lastBarT: NOW - 4700 * 60_000, interval: "1h", cls: "crypto", now: NOW });
  expect(r.state).toBe("stale");
  expect(r.usable).toBe(false);
  expect(freshnessLabel(r.state)).toContain("داده قدیمی است");
  expect(freshnessLabel(r.state)).not.toContain("زنده");
});

test("a failed provider shows no number at all", () => {
  const r = tradeFreshness({ lastBarT: NOW - H, interval: "1h", cls: "crypto", now: NOW, failed: true });
  expect(r.state).toBe("none");
  expect(r.usable).toBe(false);
  expect(asOfLabel(r.asOf)).toBe("اطلاعات قیمت در دسترس نیست");
});

test("forex is closed at the weekend, even with recent bars", () => {
  const saturday = Date.UTC(2026, 11, 19, 12, 0);
  const r = tradeFreshness({ lastBarT: saturday - 20 * 60_000, interval: "15min", cls: "forex", now: saturday });
  expect(r.state).toBe("closed");
  expect(r.usable).toBe(false);
});

test("a working poll does not make old data live", () => {
  const r = tradeFreshness({ lastBarT: NOW - 389 * 60_000, interval: "1h", cls: "forex", now: NOW, feedOk: true });
  expect(r.state).toBe("stale");
});

test("the timestamp is shown in Persian", () => {
  expect(asOfLabel(NOW)).toMatch(/^آخرین به‌روزرسانی: /);
});
