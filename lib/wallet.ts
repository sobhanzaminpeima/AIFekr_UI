/** Wallet display rules shared by the credits screens. Display only; no billing logic. */

/** Lifetime and admin accounts carry a far-future expiry (e.g. 1477 in the Persian calendar). */
export function expiryLabel(expiry: string | null | undefined, lang: string): string | null {
  if (!expiry) return null;
  const year = new Date(expiry).getUTCFullYear();
  if (!Number.isFinite(year) || year < 2090) return null;
  return lang === "fa" ? "بدون انقضا" : lang === "tr" ? "Süresiz" : lang === "de" ? "Unbegrenzt" : "No expiry";
}

/** Low when the balance is at or under 20% of the smallest pack, or zero. */
export function isLowBalance(balance: number, packs: number[]): boolean {
  if (balance <= 0) return true;
  const smallest = Math.min(...packs.filter((p) => p > 0));
  return Number.isFinite(smallest) && balance <= smallest * 0.2;
}
