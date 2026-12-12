"use client";
// Account currency switch for the V2 accounting pages. It saves the books'
// base currency through the existing workspace-mode endpoint (same call as the
// mode picker); amounts already recorded are not converted.
import { useState } from "react";
import { toast } from "sonner";
import { Coins } from "lucide-react";
import { useAcc } from "./live-accounting-context";

const CURRENCIES = ["IRT", "USD", "EUR", "GBP", "TRY"] as const;

export function CurrencySwitch() {
  const { lang, api, modeState, reloadMode, canWrite } = useAcc();
  const fa = lang === "fa";
  const [saving, setSaving] = useState(false);
  const cur = modeState?.baseCurrency ?? "IRT";
  const mode = modeState?.mode ?? modeState?.suggested;
  if (!mode) return null;
  const change = async (next: string) => {
    if (next === cur) return;
    setSaving(true);
    try {
      await api("/api/accounting/workspace-mode", { mode, baseCurrency: next }, "PUT");
      reloadMode();
      dispatchEvent(new Event("aifekr:accounting-updated"));
      toast.success(fa ? "واحد پول حساب به‌روز شد." : "Account currency updated.");
    } catch (e) { if ((e as Error).message) toast.error((e as Error).message); }
    finally { setSaving(false); }
  };
  return (
    <label className="v2-currency" title={fa ? "مبالغ ثبت‌شده تبدیل نمی‌شوند؛ این ارز اصلی دفتر است." : "Recorded amounts are not converted; this is the books' main currency."}>
      <Coins size={16} aria-hidden="true" />
      <span>{fa ? "واحد پول" : "Currency"}</span>
      <select value={cur} disabled={saving || !canWrite} onChange={(e) => void change(e.target.value)} aria-label={fa ? "واحد پول حساب" : "Account currency"}>
        {CURRENCIES.map((c) => <option key={c} value={c}>{c === "IRT" ? (fa ? "تومان" : "Toman") : c}</option>)}
      </select>
    </label>
  );
}
