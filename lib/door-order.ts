// Sidebar groups follow the user's main goal (the "door" they came through).
// Presentation only: nothing is hidden, the matching group just moves up.
export type Door = "content" | "business" | "learning";

const DOOR_OF: Record<string, Door> = {
  media: "content", content: "content", youtube: "content",
  business: "business", crm: "business", sales: "business", real_estate: "business",
  education: "learning",
};

export function doorOf(goals: string[] | null | undefined): Door | null {
  for (const g of goals ?? []) if (DOOR_OF[g]) return DOOR_OF[g];
  return null;
}

/** Keeps the first group (the workspace) in place and moves the door's group right after it. */
export function orderByDoor<T>(groups: T[], doorOfGroup: (g: T) => Door | null, door: Door | null): T[] {
  if (!door || groups.length < 3) return groups;
  const [first, ...rest] = groups;
  const hit = rest.filter((g) => doorOfGroup(g) === door);
  return [first, ...hit, ...rest.filter((g) => doorOfGroup(g) !== door)];
}
