import { expect, test } from "@playwright/test";
import { commandCenterAccess, parseSetting } from "../lib/command-center";
import { VIEW_SCHEMA_VERSION, actionOutcome, parseActions, matchView, parseDescriptor, parseViewData } from "../lib/command-center-views";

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

test("step 3 views: accounting, properties and voice projects", () => {
  expect(matchView("Show this month's income and expenses")).toBe("accounting_summary");
  expect(matchView("درآمد و هزینه این ماه را نشان بده")).toBe("accounting_summary");
  expect(matchView("Show my property listings")).toBe("property_list");
  expect(matchView("فایل‌های ملکم را نشان بده")).toBe("property_list");
  expect(matchView("Open my voice studio projects")).toBe("voice_projects");
  expect(matchView("پروژه‌های صدا را نشان بده")).toBe("voice_projects");
  expect(matchView("Summarize this article about profit margins")).toBeNull();
  expect(matchView("Write a listing description for a 2-bed flat")).toBeNull();
  const acc = { cashBalance: 10, receivablesOutstanding: 0, payablesOutstanding: 0, monthRevenue: 5, monthExpense: 2, monthNetProfit: 3, trend: [{ label: "Nov", revenue: 5, expense: 2 }], overdueInvoices: [], expenseByCategory: [] };
  expect(parseViewData("accounting_summary", acc)?.monthNetProfit).toBe(3);
  expect(parseViewData("accounting_summary", { ...acc, monthRevenue: "5" })).toBeNull();
  const prop = { id: "p1", title: "Test flat", listingType: "sell", propertyType: "apartment", price: "4500000000", currency: "IRT", city: null, bedrooms: 2, status: "available" };
  expect(parseViewData("property_list", { properties: [prop] })?.properties[0].price).toBe(4500000000);
  expect(parseViewData("property_list", { properties: [{ ...prop, price: "1e9;drop" }] })).toBeNull();
  expect(parseViewData("voice_projects", { projects: [{ id: "v1", name: "Ad", language: "fa", archivedAt: null, updatedAt: "2026-12-01T00:00:00.000Z" }], credits: 50 })?.projects).toHaveLength(1);
});

test("proposed actions: only well-formed ids reach the card, at most five", () => {
  const ok = { id: "act_123", summary: "Create a follow-up task for Test Lead", expiresAt: "2026-12-12T12:00:00.000Z" };
  expect(parseActions([ok])).toHaveLength(1);
  expect(parseActions([{ ...ok, id: "../../admin" }, { ...ok, id: "a b" }, { ...ok, summary: "" }, { ...ok, summary: "x".repeat(501) }])).toEqual([]);
  expect(parseActions([{ ...ok, extra: "<script>" }])[0]).toEqual(ok);
  expect(parseActions(Array(9).fill(ok))).toHaveLength(5);
  expect(parseActions("act_123")).toEqual([]);
});

test("action outcomes follow the server, never assume success", () => {
  expect(actionOutcome(true, 200)).toBe("executed");
  expect(actionOutcome(false, 200)).toBe("rejected");
  expect(actionOutcome(true, 410)).toBe("expired");
  expect(actionOutcome(true, 403)).toBe("denied");
  expect(actionOutcome(true, 409, "EXECUTED")).toBe("executed");
  expect(actionOutcome(true, 409, "REJECTED")).toBe("rejected");
  expect(actionOutcome(true, 409, "FAILED")).toBe("failed");
  expect(actionOutcome(true, 502)).toBe("failed");
  expect(actionOutcome(true, 422)).toBe("failed");
  expect(actionOutcome(false, 500)).toBe("pending");
});

test("telemetry sanitizer drops unknown events, keys and free-text values", async () => {
  const { sanitize } = await import("../lib/command-center-telemetry");
  expect(sanitize("prompt_text", { text: "hi" })).toBeNull();
  expect(sanitize("__proto__")).toBeNull();
  expect(sanitize("intent_submitted", { kind: "chat", source: "chip", text: "my secret plan", email: "a@b.test" })).toEqual({ name: "intent_submitted", params: { kind: "chat", source: "chip", ui_version: "v2_command_center" } });
  expect(sanitize("canvas_opened", { view: "crm_contacts" })?.params.view).toBe("crm_contacts");
  expect(sanitize("canvas_opened", { view: "Ali Rezaei" })?.params.view).toBeUndefined();
  expect(sanitize("action_confirmed", { outcome: "executed", actionId: "act_1", summary: "Pay 500" })?.params).toEqual({ outcome: "executed", ui_version: "v2_command_center" });
  expect(sanitize("v2_home_view", { lang: "fa", userId: "u1" })?.params).toEqual({ lang: "fa", ui_version: "v2_command_center" });
});
