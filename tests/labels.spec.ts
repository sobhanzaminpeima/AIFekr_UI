import { expect, test } from "@playwright/test";
import { creditModuleName, planName } from "../lib/labels";

test("plan codes are shown as words", () => {
  expect(planName("STUDENT_QUARTERLY", "fa")).toBe("دانشجویی سه‌ماهه");
  expect(planName("STUDENT_FIRST_THREE_MONTHS", "fa")).toBe("دانشجویی سه ماه اول");
  expect(planName("ALPHA", "fa")).toBe("آلفا");
  expect(planName("ECHO", "en")).toBe("Echo");
  expect(planName("Pro ماهانه", "fa")).toBe("Pro ماهانه");
});

test("credit module codes never reach the screen", () => {
  for (const code of ["STUDENT_QUARTERLY", "voice_studio", "social.generate", "crm.agent-run", "crm.agency-report", "crm.lead-matcher", "something.new"]) {
    const label = creditModuleName(code, "fa")!;
    expect(label).not.toMatch(/[a-z]_[a-z]|[a-z]\.[a-z]|^[A-Z_]+$/);
  }
  expect(creditModuleName("voice_studio", "fa")).toBe("ساخت صدا");
  expect(creditModuleName("voice_studio_refund", "fa")).toBe("ساخت صدا");
});
