// Pure aggregations for the V2 real-estate dashboard. Every number here is a
// count or sum of rows the CRM API returned; nothing is estimated.

export type EDContact = { status: string; createdAt?: string | null };
export type EDDeal = { stageId: string; status: string; value: number; currency?: string; wonAt?: string | null };
export type EDStage = { id: string; name: string; nameEn?: string | null; order: number; isWon?: boolean; isLost?: boolean };
export type EDProperty = { propertyType?: string | null; city?: string | null; status: string };
export type EDProject = { status: string; startDate?: string | null; endDate?: string | null };

const DAY = 86400000;

export function kpis(contacts: EDContact[], deals: EDDeal[], props: EDProperty[], now = Date.now()) {
  const won = deals.filter((d) => d.status === "won");
  const byCur: Record<string, number> = {};
  won.forEach((d) => { const c = d.currency || "IRT"; byCur[c] = (byCur[c] ?? 0) + (Number(d.value) || 0); });
  const [currency, wonValue] = Object.entries(byCur).sort((a, b) => b[1] - a[1])[0] ?? ["IRT", 0];
  return {
    newLeads7d: contacts.filter((c) => c.status === "lead" && c.createdAt && now - +new Date(c.createdAt) <= 7 * DAY).length,
    activeClients: contacts.filter((c) => c.status === "customer").length,
    listings: props.length,
    wonDeals: won.length,
    wonValue,
    currency,
    mixedCurrency: Object.keys(byCur).length > 1,
  };
}

/** Deals per open/won stage in pipeline order, as a cumulative funnel: a deal
 *  in a later stage has passed every earlier one. Lost deals are left out. */
export function funnel(stages: EDStage[], deals: EDDeal[]) {
  const ordered = [...stages].filter((s) => !s.isLost).sort((a, b) => a.order - b.order);
  const idx = new Map(ordered.map((s, i) => [s.id, i]));
  const rows = ordered.map((s) => ({ id: s.id, name: s.name, nameEn: s.nameEn ?? s.name, count: 0 }));
  deals.forEach((d) => {
    const i = d.status === "won" ? ordered.findIndex((s) => s.isWon) : idx.get(d.stageId);
    if (i == null || i < 0) return;
    for (let k = 0; k <= i; k++) rows[k].count++;
  });
  const top = rows[0]?.count ?? 0;
  const last = rows[rows.length - 1]?.count ?? 0;
  return { rows, conversion: top ? (last / top) * 100 : null };
}

export function byKey<T>(rows: T[], key: (r: T) => string | null | undefined, fallback: string) {
  const m: Record<string, number> = {};
  rows.forEach((r) => { const k = (key(r) || "").trim() || fallback; m[k] = (m[k] ?? 0) + 1; });
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}

/** Share of a project's planned period that has passed; null without dates. */
export function projectProgress(p: EDProject, now = Date.now()) {
  if (p.status === "completed") return 100;
  if (!p.startDate || !p.endDate) return null;
  const s = +new Date(p.startDate), e = +new Date(p.endDate);
  if (!(e > s)) return null;
  return Math.round(Math.min(1, Math.max(0, (now - s) / (e - s))) * 100);
}
