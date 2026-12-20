import { expect, test } from "@playwright/test";
import { expiryLabel, isLowBalance } from "../lib/wallet";

test("lifetime expiry reads as no expiry", () => {
  expect(expiryLabel("2098-03-20T00:00:00Z", "fa")).toBe("بدون انقضا");
  expect(expiryLabel("2027-03-20T00:00:00Z", "fa")).toBeNull();
  expect(expiryLabel(null, "fa")).toBeNull();
});
test("low balance at 20% of the smallest pack", () => {
  expect(isLowBalance(0, [100, 500])).toBe(true);
  expect(isLowBalance(20, [100, 500])).toBe(true);
  expect(isLowBalance(21, [100, 500])).toBe(false);
  expect(isLowBalance(50, [])).toBe(false);
});
