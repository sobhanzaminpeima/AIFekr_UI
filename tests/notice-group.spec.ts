import { expect, test } from "@playwright/test";
import { noticeGroup } from "../lib/notice-group";

test("notification types fall into plain groups", () => {
  expect(noticeGroup("payment_receipt")).toBe("money");
  expect(noticeGroup("commission")).toBe("money");
  expect(noticeGroup("voice_studio_ready")).toBe("content");
  expect(noticeGroup("video_factory")).toBe("content");
  expect(noticeGroup("seo_audit_failed")).toBe("growth");
  expect(noticeGroup("social_token_expiring")).toBe("growth");
  expect(noticeGroup("student_exam_reminder")).toBe("learning");
  expect(noticeGroup("economy_gaming_cancel_resolution")).toBe("other");
  expect(noticeGroup(undefined)).toBe("other");
});
