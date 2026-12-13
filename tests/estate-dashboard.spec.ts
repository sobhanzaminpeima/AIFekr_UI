import { expect, test } from "@playwright/test";
import { byKey, funnel, kpis, projectProgress } from "../lib/estate-dashboard";

const now = +new Date("2026-12-14T00:00:00Z");
const stages = [
  { id: "a", name: "سرنخ", order: 1 }, { id: "b", name: "مذاکره", order: 2 },
  { id: "w", name: "برنده", order: 3, isWon: true }, { id: "l", name: "باخت", order: 4, isLost: true },
];

test("kpis count only real rows", () => {
  const k = kpis(
    [{ status: "lead", createdAt: "2026-12-10T00:00:00Z" }, { status: "lead", createdAt: "2026-11-01T00:00:00Z" }, { status: "customer" }],
    [{ stageId: "w", status: "won", value: 5 }, { stageId: "w", status: "won", value: 7 }, { stageId: "a", status: "open", value: 100 }],
    [{ status: "available" }], now,
  );
  expect(k).toMatchObject({ newLeads7d: 1, activeClients: 1, listings: 1, wonDeals: 2, wonValue: 12, mixedCurrency: false });
});

test("funnel is cumulative, skips lost, and has no rate when empty", () => {
  const f = funnel(stages, [{ stageId: "a", status: "open", value: 0 }, { stageId: "b", status: "open", value: 0 }, { stageId: "w", status: "won", value: 0 }, { stageId: "l", status: "lost", value: 0 }]);
  expect(f.rows.map((r) => r.count)).toEqual([3, 2, 1]);
  expect(f.conversion).toBeCloseTo(33.33, 1);
  expect(funnel(stages, []).conversion).toBeNull();
});

test("byKey groups blanks under the fallback", () => {
  expect(byKey([{ c: "A" }, { c: "" }, { c: "A" }], (r) => r.c, "?")).toEqual([["A", 2], ["?", 1]]);
});

test("project progress needs both dates", () => {
  expect(projectProgress({ status: "active" }, now)).toBeNull();
  expect(projectProgress({ status: "completed" }, now)).toBe(100);
  expect(projectProgress({ status: "active", startDate: "2026-12-04T00:00:00Z", endDate: "2026-12-24T00:00:00Z" }, now)).toBe(50);
});
