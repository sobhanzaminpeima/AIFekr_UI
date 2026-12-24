import { expect, test } from "@playwright/test";
import { campaignDmStatus, deliveryReason, dmStatus, followFunnel, originLabel, publicStatus } from "../lib/social-delivery";

test("the DM and the public reply are worded apart, and never as delivered", () => {
  expect(dmStatus("sent", true)).toBe("اینستاگرام پذیرفت");
  expect(dmStatus("no_match", true)).toBe("کلمهٔ کلیدی نداشت");
  expect(publicStatus("failed", false)).toBe("Failed");
  expect(publicStatus(null, true)).toBe("—");
  expect(deliveryReason("answered_by_owner", false)).toContain("already replied");
  expect(deliveryReason("HTTP 400", true)).toBe("HTTP 400");
});
test("a sent message says whether a campaign or a person sent it", () => {
  expect(originLabel({ direction: "outbound", origin: "campaign", campaign: "CRM" }, true)).toBe("از کمپین CRM");
  expect(originLabel({ direction: "outbound", origin: "manual", campaign: null }, true)).toBe("دستی");
  expect(originLabel({ direction: "inbound", origin: null, campaign: null }, true)).toBe("");
});
test("a follow-first campaign shows its three steps apart", () => {
  expect(campaignDmStatus({ status: "sent", gated: true }, true)).toBe("لینک فرستاده شد");
  expect(campaignDmStatus({ status: "sent", gated: false }, true)).toBe("اینستاگرام پذیرفت");
  expect(followFunnel({ first: 5, waiting: 2, linkSent: 3 }, false)).toEqual([["First message", "5"], ["Waiting for follow", "2"], ["Link sent", "3"]]);
});
