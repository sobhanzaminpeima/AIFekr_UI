import { expect, test } from "@playwright/test";
import { shownAccess } from "../lib/crm";

const all = { "crm.property": true, "crm.owner": true, "crm.custom": true };
test("a known non-real-estate business never sees real-estate tabs", () => {
  expect(shownAccess(all, "restaurant")).toEqual({ "crm.property": false, "crm.owner": false, "crm.custom": true });
});
test("real-estate, construction and unknown industries keep what access allows", () => {
  expect(shownAccess(all, "real-estate")).toEqual(all);
  expect(shownAccess(all, "construction")).toEqual(all);
  expect(shownAccess(all, null)).toEqual(all);
});
