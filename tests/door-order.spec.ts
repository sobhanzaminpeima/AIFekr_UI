import { expect, test } from "@playwright/test";
import { doorOf, orderByDoor, type Door } from "../lib/door-order";

const groups: { id: string; door: Door | null }[] = [
  { id: "workspace", door: null }, { id: "content", door: "content" }, { id: "business", door: "business" }, { id: "learning", door: "learning" },
];
test("the main goal decides the door", () => {
  expect(doorOf(["crm", "media"])).toBe("business");
  expect(doorOf(["education"])).toBe("learning");
  expect(doorOf([])).toBeNull();
});
test("the door's group comes right after the workspace; nothing is dropped", () => {
  expect(orderByDoor(groups, (g) => g.door, "business").map((g) => g.id)).toEqual(["workspace", "business", "content", "learning"]);
  expect(orderByDoor(groups, (g) => g.door, null)).toEqual(groups);
});
