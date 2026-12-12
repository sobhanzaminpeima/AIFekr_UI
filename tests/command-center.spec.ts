import { expect, test } from "@playwright/test";
import { commandCenterAccess, parseSetting } from "../lib/command-center";
import { VIEW_SCHEMA_VERSION, matchView, parseDescriptor, parseViewData } from "../lib/command-center-views";

// V2 AI Command Center: rollout gate, view registry and intent matching.
test("the gate is off unless the server env opts a cohort in", () => {
  for (const setting of [undefined, null, "", "off", "true", "1", "ALL ", "yes"]) {
    if (setting === "ALL ") continue;
    expect(commandCenterAccess({ setting, role: "SUPER_ADMIN", preference: null }).enabled).toBe(false);
  }
  expect(parseSetting("ALL ")).toBe("all");
});

test("admin cohort only admits admin roles; all admits everyone", () => {
  expect(commandCenterAccess({ setting: "admin", role: "ADMIN", preference: undefined }).enabled).toBe(true);
  expect(commandCenterAccess({ setting: "admin", role: "SUPER_ADMIN", preference: undefined }).enabled).toBe(true);
  expect(commandCenterAccess({ setting: "admin", role: "USER", preference: undefined })).toEqual({ eligible: false, enabled: false });
  expect(commandCenterAccess({ setting: "admin", role: null, preference: undefined }).enabled).toBe(false);
  expect(commandCenterAccess({ setting: "all", role: "USER", preference: undefined }).enabled).toBe(true);
});

test("the classic preference turns V2 off but can never turn it on", () => {
  expect(commandCenterAccess({ setting: "all", role: "USER", preference: "classic" })).toEqual({ eligible: true, enabled: false });
  expect(commandCenterAccess({ setting: "off", role: "ADMIN", preference: "v2" }).enabled).toBe(false);
  expect(commandCenterAccess({ setting: "admin", role: "USER", preference: "v2" }).enabled).toBe(false);
});

test("view descriptors: only registered types with exact keys are accepted", () => {
  expect(parseDescriptor({ schemaVersion: VIEW_SCHEMA_VERSION, viewId: "crm_contacts-a1", type: "crm_contacts" })).not.toBeNull();
  expect(parseDescriptor({ schemaVersion: VIEW_SCHEMA_VERSION, viewId: "x", type: "html" })).toBeNull();
  expect(parseDescriptor({ schemaVersion: VIEW_SCHEMA_VERSION, viewId: "x", type: "__proto__" })).toBeNull();
  expect(parseDescriptor({ schemaVersion: VIEW_SCHEMA_VERSION, viewId: "x", type: "toString" })).toBeNull();
  expect(parseDescriptor({ schemaVersion: 2, viewId: "x", type: "credits_usage" })).toBeNull();
  expect(parseDescriptor({ schemaVersion: VIEW_SCHEMA_VERSION, viewId: "x", type: "credits_usage", source: "https://evil.example" })).toBeNull();
  expect(parseDescriptor({ schemaVersion: VIEW_SCHEMA_VERSION, viewId: "<img onerror=1>", type: "credits_usage" })).toBeNull();
  expect(parseDescriptor("credits_usage")).toBeNull();
});

test("view data is validated against the source's schema", () => {
  const credits = { wallets: { aiCredits: 10, mediaCredits: 2, voiceMinutes: 0 }, breakdown: [{ type: "chat", count: 3, creditsSpent: 6, estimatedCostUsd: 0.01 }], totalCreditsSpent30d: 6, sinceIso: "2026-11-12T00:00:00.000Z" };
  expect(parseViewData("credits_usage", credits)?.wallets.aiCredits).toBe(10);
  expect(parseViewData("credits_usage", { ...credits, wallets: { aiCredits: "10" } })).toBeNull();
  expect(parseViewData("credits_usage", null)).toBeNull();
  const contact = { id: "c1", name: "Test Lead", phone: null, email: "lead@example.test", company: null, status: "lead", lastContact: null, totalSpent: 0 };
  expect(parseViewData("crm_contacts", { contacts: [contact] })?.contacts).toHaveLength(1);
  expect(parseViewData("crm_contacts", { contacts: Array(501).fill(contact) })).toBeNull();
  expect(parseViewData("crm_contacts", { contacts: [{ ...contact, name: 5 }] })).toBeNull();
});

test("only plain requests to see records open a canvas; everything else stays chat", () => {
  expect(matchView("Show my credits and usage")).toBe("credits_usage");
  expect(matchView("اعتبار و مصرفم را نشان بده")).toBe("credits_usage");
  expect(matchView("اعتبارم چقدره؟")).toBe("credits_usage");
  expect(matchView("Show my CRM leads")).toBe("crm_contacts");
  expect(matchView("سرنخ‌های CRM را نشان بده")).toBe("crm_contacts");
  expect(matchView("Müşterilerimi göster")).toBe("crm_contacts");
  expect(matchView("What should I say to customers who ignore me?")).toBeNull();
  expect(matchView("چند ایده برای جذب مشتری بده")).toBeNull();
  expect(matchView("Write a poem about credits")).toBeNull();
  expect(matchView("")).toBeNull();
  expect(matchView("show credits " + "x".repeat(400))).toBeNull();
});
