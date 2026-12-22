"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { friendlyError } from "@/lib/friendly-error";
import { useApp } from "./providers";
import { TradeChart, type ChartEvent, type ChartLine } from "./trade-chart";
import { TradeSignals, type Signal } from "./trade-signals";
import { asOfLabel, blockedReason, freshnessLabel, tradeFreshness } from "@/lib/trade-freshness";

/**
 * AIFekr Trade: a MetaTrader-style workspace (watchlist, chart, analysis, toolbox) that never places
 * a real order. The order ticket only opens paper positions kept in this browser.
 */

type Candle = { t: number; o: number; h: number; l: number; c: number };
type Row = { symbol: string; label: string; class: string; last: number | null; changePct: number | null; spark: number[]; asOf: string | null };
type Side = "buy" | "sell";
type Check = { verdict: "PASS" | "BLOCK"; reasons: string[]; warnings: string[]; rewardRisk: number | null; size: { qty: number; riskAtStop: number } };
type Sim = { pTarget: number; pStop: number; pOpen: number; replays: number };
type Evidence = { id: string; label: string; value: number | string; unit?: string; source: string };
type Report = { sections: { id: string; title: string; text: string; status: string }[]; summary: string; stance: string; scenarios: { name: string; likelihood: string; why: string; invalidation: string }[]; evidence: Evidence[]; disclaimer: string };
type Position = { id: string; symbol: string; side: Side; qty: number; entry: number; stop: number; target: number; openedAt: number; closedAt?: number; exit?: number; r?: number; note?: string; mood?: string };
type EconEvent = { id: string; title: string; currency: string; at: number; impact: "high" | "medium" | "low" | "holiday"; forecast: string | null; previous: string | null };
type Headline = { title: string; url: string; source: string };
type Settings = { equity: number; riskPct: number; dailyLossLimitPct: number; maxTradesPerDay: number; minRewardRisk: number };

const INTERVALS = ["15min", "1h", "4h", "1day"] as const;
const DISCLAIMER = "این محتوا تحلیلی و آموزشی است و توصیهٔ سرمایه‌گذاری نیست. عملکرد گذشته تضمین آینده نیست. معامله می‌تواند به از دست رفتن تمام سرمایه منجر شود. AIFekr هیچ معامله‌ای به جای شما انجام نمی‌دهد.";
const DEFAULTS: Settings = { equity: 10_000, riskPct: 1, dailyLossLimitPct: 3, maxTradesPerDay: 3, minRewardRisk: 1.5 };
/** Account value of a 1.0 price move per unit, and the smallest quantity step, per market class. */
const CONTRACT: Record<string, { valuePerPoint: number; qtyStep: number; unit: string }> = {
  forex: { valuePerPoint: 100_000, qtyStep: 0.01, unit: "لات" },
  metal: { valuePerPoint: 100, qtyStep: 0.01, unit: "لات" },
  crypto: { valuePerPoint: 1, qtyStep: 0.0001, unit: "واحد" },
  stock: { valuePerPoint: 1, qtyStep: 1, unit: "سهم" },
};

// ── demo data (local prototype only; live mode reads /api/trade) ─────────────
const DEMO: { symbol: string; label: string; class: string; base: number }[] = [
  { symbol: "EURUSD", label: "یورو / دلار", class: "forex", base: 1.085 },
  { symbol: "GBPUSD", label: "پوند / دلار", class: "forex", base: 1.27 },
  { symbol: "USDJPY", label: "دلار / ین", class: "forex", base: 151.2 },
  { symbol: "XAUUSD", label: "طلا", class: "metal", base: 2630 },
  { symbol: "BTCUSD", label: "بیت‌کوین", class: "crypto", base: 98_000 },
  { symbol: "ETHUSD", label: "اتریوم", class: "crypto", base: 3600 },
  { symbol: "SPY", label: "S&P 500 (SPY)", class: "stock", base: 590 },
  { symbol: "NVDA", label: "انویدیا", class: "stock", base: 138 },
];
function demoCandles(symbol: string, n = 160): Candle[] {
  let seed = [...symbol].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  let p = DEMO.find((d) => d.symbol === symbol)?.base ?? 100;
  const start = Date.UTC(2026, 11, 8);
  return Array.from({ length: n }, (_, i) => {
    const o = p, c = o * (1 + (rnd() - 0.49) * 0.008);
    p = c;
    return { t: start + i * 3_600_000, o, h: Math.max(o, c) * (1 + rnd() * 0.002), l: Math.min(o, c) * (1 - rnd() * 0.002), c };
  });
}

// ── helpers ──────────────────────────────────────────────────────────────────
const dp = (x: number) => (x >= 1000 ? 2 : x >= 10 ? 3 : 5);
/** Quoted precision per instrument (a pip/tick), so every price on screen and in an order matches the market's own quote. */
const priceDp = (symbol: string) => (/JPY$/.test(symbol) ? 3 : /^(EUR|GBP|AUD|NZD|USD)(USD|CHF|CAD|EUR|GBP)$/.test(symbol) ? 5 : 2);
const roundPx = (x: number, symbol: string) => Number(x.toFixed(priceDp(symbol)));
const fmt = (x: number | null | undefined, d?: number) => (x == null || !Number.isFinite(x) ? "—" : x.toLocaleString("en-US", { minimumFractionDigits: d ?? dp(x), maximumFractionDigits: d ?? dp(x) }));
const pct = (x: number) => `${(x * 100).toFixed(1)}٪`;
function useStored<T>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(initial);
  useEffect(() => { try { const raw = localStorage.getItem(key); if (raw) setV(JSON.parse(raw)); } catch { /* keep default */ } }, [key]);
  const set = useCallback((next: T) => { setV(next); try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* storage full */ } }, [key]);
  return [v, set];
}
async function api<T>(url: string, body?: unknown): Promise<T> {
  const r = await fetch(url, { method: body ? "POST" : "GET", credentials: "include", cache: "no-store", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(friendlyError(j.error || j.code || r.status)), { code: j.code as string | undefined });
  return j as T;
}
function localCheck(side: Side, entry: number, stop: number, target: number, s: Settings, cls: string, todayR: number, tradesToday: number): Check {
  const { valuePerPoint, qtyStep } = CONTRACT[cls] ?? CONTRACT.stock;
  const reasons: string[] = [], warnings: string[] = [];
  const perUnit = Math.abs(entry - stop) * valuePerPoint;
  const qty = perUnit > 0 ? Math.floor((s.equity * s.riskPct) / 100 / perUnit / qtyStep + 1e-9) * qtyStep : 0;
  if (side === "buy" ? stop >= entry : stop <= entry) reasons.push("حد ضرر سمت اشتباه ورود است");
  if (side === "buy" ? target <= entry : target >= entry) reasons.push("هدف سمت اشتباه ورود است");
  const rr = Math.abs(target - entry) / Math.abs(entry - stop || 1);
  if (rr < s.minRewardRisk) reasons.push(`نسبت ریوارد به ریسک ${rr.toFixed(2)} کمتر از حداقل ${s.minRewardRisk} است`);
  if (todayR * s.riskPct <= -s.dailyLossLimitPct) reasons.push("به حد زیان روزانه رسیده‌ای؛ تا فردا معامله‌ای ثبت نمی‌شود");
  if (tradesToday >= s.maxTradesPerDay) reasons.push(`امروز ${tradesToday} معامله کرده‌ای؛ سقف تو ${s.maxTradesPerDay} است`);
  if (qty <= 0) reasons.push("با این حد ضرر حتی کوچک‌ترین حجم هم از بودجهٔ ریسک بیشتر است");
  return { verdict: reasons.length ? "BLOCK" : "PASS", reasons, warnings, rewardRisk: rr, size: { qty: Number(qty.toFixed(6)), riskAtStop: qty * perUnit } };
}

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const max = Math.max(...values), min = Math.min(...values), s = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 60},${18 - ((v - min) / s) * 16}`).join(" ");
  return <svg className="trd-spark" viewBox="0 0 60 20" aria-hidden><polyline points={pts} fill="none" stroke={values.at(-1)! >= values[0] ? "var(--success)" : "var(--danger)"} strokeWidth={1.4} /></svg>;
}

// ── workspace ────────────────────────────────────────────────────────────────
export function TradeWorkspace({ demo = false }: { demo?: boolean }) {
  const { tl } = useApp();
  const [rows, setRows] = useState<Row[]>([]);
  const [symbol, setSymbol] = useState("XAUUSD");
  const [interval, setTf] = useState<(typeof INTERVALS)[number]>("1h");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [, setAgeMin] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"signals" | "analysis" | "news" | "risk" | "sim">("signals");
  const [events, setEvents] = useState<EconEvent[]>([]);
  const [calStale, setCalStale] = useState(false);
  const [headlines, setHeadlines] = useState<Headline[] | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const [toolbox, setToolbox] = useState<"positions" | "history" | "journal">("positions");
  const [settings, setSettings] = useStored<Settings>("aifekr-trade-settings", DEFAULTS);
  const [positions, setPositions] = useStored<Position[]>("aifekr-trade-paper", []);
  // Trade plan (FREE / PRO) from the server; Pro-only actions answer code TRADE_UPGRADE.
  const [me, setMe] = useState<{ tier: "FREE" | "PRO"; expiresAt: string | null; features: { fa: string; en: string; tier: string }[]; upgradeUrl: string; offer?: ProOffer | null } | null>(null);
  // Which gate opened the paywall: the headline speaks to what the user was just trying to do.
  const [upsell, setUpsellReason] = useState<PaywallReason | null>(null);
  const setUpsell = (v: boolean | PaywallReason) => setUpsellReason(v === true ? "badge" : v === false ? null : v);
  useEffect(() => {
    if (demo) { setMe({ tier: "FREE", expiresAt: null, upgradeUrl: "/plans?category=TRADE", features: [{ fa: "۲۰ گزارش چندعاملی AI در روز (رایگان: ۱)", en: "20 AI reports", tier: "PRO" }, { fa: "ماشین زمان بدون محدودیت عملی (رایگان: ۵ بار در روز)", en: "Time machine", tier: "PRO" }, { fa: "پیش‌بینی احتمالاتی Kronos روی چارت", en: "Forecast", tier: "PRO" }, { fa: "ذخیرهٔ حساب آزمایشی روی همهٔ دستگاه‌ها", en: "Cloud journal", tier: "PRO" }] }); return; }
    api<NonNullable<typeof me>>("/api/trade/me").then(setMe).catch(() => setMe(null));
  }, [demo]);
  const fail = (e: unknown, gate: PaywallReason = "research") => { const err = e as Error & { code?: string }; if (err.code === "TRADE_UPGRADE" && me?.tier !== "PRO") { setUpsell(gate); return; } setError(err.message); };
  // Server copy of the paper account so it follows the user across devices. On load the server wins
  // (or receives this browser's copy if it has none); afterwards each change is saved 1.5 s later.
  const [synced, setSynced] = useState<"off" | "loading" | "ok" | "error">("off");
  useEffect(() => {
    if (demo) return;
    let gone = false;
    setSynced("loading");
    api<{ journal: { positions: Position[]; settings?: Settings } | null }>("/api/trade/journal").then((j) => {
      if (gone) return;
      if (j.journal && (j.journal.positions.length || j.journal.settings)) {
        setPositions(j.journal.positions);
        if (j.journal.settings) setSettings(j.journal.settings);
      }
      setSynced("ok");
    }).catch(() => { if (!gone) setSynced("error"); });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo]);
  useEffect(() => {
    if (synced !== "ok" || me?.tier !== "PRO") return;
    const id = window.setTimeout(() => {
      fetch("/api/trade/journal", { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ positions, settings }) })
        .then((r) => { if (!r.ok) setSynced("error"); }).catch(() => setSynced("error"));
    }, 1500);
    return () => window.clearTimeout(id);
  }, [positions, settings, synced, me?.tier]);
  const [ticket, setTicket] = useState(false);
  const [side, setSide] = useState<Side>("buy");
  // True while the ticket shows the suggested levels; any manual edit, drag or signal turns it off.
  const autoLevels = useRef(true);
  const pendingLevels = useRef<{ symbol: string; side: Side; stop: number; target: number } | null>(null);
  // "Practise this signal": open its market and timeframe with its levels in the order ticket.
  function practiseSignal(sg: Signal) {
    if (sg.stop == null || sg.target == null) return;
    autoLevels.current = false;
    pendingLevels.current = { symbol: sg.symbol, side: sg.side, stop: sg.stop, target: sg.target };
    setSymbol(sg.symbol); setTf(sg.interval); setSide(sg.side); setStop(sg.stop.toFixed(priceDp(sg.symbol))); setTarget(sg.target.toFixed(priceDp(sg.symbol))); setCheck(null);
  }
  const [stop, setStop] = useState("");
  const [target, setTarget] = useState("");
  const [check, setCheck] = useState<Check | null>(null);
  const [sim, setSim] = useState<Sim | null>(null);
  const [question, setQuestion] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState("");
  const [nudge, setNudge] = useState("");
  const [forming, setForming] = useState<Candle | null>(null);
  const [liveState, setLiveState] = useState<"live" | "delayed" | "off">("off");
  const [marketFailed, setMarketFailed] = useState(false);

  const meta = rows.find((r) => r.symbol === symbol);
  const last = forming?.c ?? candles.at(-1)?.c ?? null;
  const cls = meta?.class ?? "stock";
  // Freshness comes from the newest bar's own time, not from when we polled.
  const fresh = demo
    ? { state: "live" as const, asOf: clock, ageMin: 0, usable: true }
    : tradeFreshness({ lastBarT: forming?.t ?? candles.at(-1)?.t ?? null, interval, cls, now: clock, feedOk: liveState !== "off", failed: marketFailed });
  const freshRef = useRef(fresh.usable);
  freshRef.current = fresh.usable;
  const today = new Date().toISOString().slice(0, 10);
  const todays = positions.filter((p) => new Date(p.openedAt).toISOString().slice(0, 10) === today);
  const todayR = todays.reduce((a, p) => a + (p.r ?? 0), 0);
  const lastLoss = positions.filter((p) => p.r !== undefined && p.r < 0).sort((a, b) => (b.closedAt ?? 0) - (a.closedAt ?? 0))[0];
  const open = positions.filter((p) => p.closedAt === undefined);
  const closed = positions.filter((p) => p.closedAt !== undefined).sort((a, b) => b.closedAt! - a.closedAt!);
  const discipline = useMemo(() => {
    let s = 60 + (todays.length <= settings.maxTradesPerDay ? 10 : -20) + (todays.filter((p) => p.closedAt).every((p) => p.note) ? 15 : 0) + (todayR * settings.riskPct > -settings.dailyLossLimitPct ? 10 : -15);
    if (!todays.length) s += 5;
    return Math.max(0, Math.min(100, s));
  }, [todays, todayR, settings]);

  // watchlist
  useEffect(() => {
    if (demo) { setRows(DEMO.map((d) => { const c = demoCandles(d.symbol); const l = c.at(-1)!.c, p = c.at(-2)!.c; return { symbol: d.symbol, label: d.label, class: d.class, last: l, changePct: (l / p - 1) * 100, spark: c.slice(-20).map((x) => x.c), asOf: null }; })); return; }
    const load = () => api<{ universe: Row[] }>(`/api/trade/market?interval=${interval}`).then((j) => setRows(j.universe)).catch((e) => setError(e.message));
    load();
    // The watchlist reads stored closed bars; refresh it once a minute while the tab is visible.
    const id = window.setInterval(() => { if (!document.hidden) load(); }, 60_000);
    return () => window.clearInterval(id);
  }, [demo, interval]);
  // chart
  useEffect(() => {
    setCheck(null); setSim(null); setReport(null);
    if (demo) { setCandles(demoCandles(symbol)); setAgeMin(12); return; }
    api<{ candles: Candle[]; ageMin: number | null }>(`/api/trade/market?symbol=${symbol}&interval=${interval}`).then((j) => { setCandles(j.candles); setAgeMin(j.ageMin); setMarketFailed(false); }).catch(() => { setCandles([]); setMarketFailed(true); });
  }, [demo, symbol, interval]);
  // Realtime: poll the shared server snapshot (one vendor call per symbol every ~15 s for everyone).
  useEffect(() => {
    setForming(null);
    let stop = false;
    const merge = (closed: Candle[]) => setCandles((cur) => {
      const byT = new Map(cur.map((c) => [c.t, c]));
      for (const c of closed) byT.set(c.t, c);
      return [...byT.values()].sort((a, b) => a.t - b.t).slice(-600);
    });
    if (demo) {
      // Demo only: a random walk ticks the forming bar so the live behaviour can be seen.
      const id = window.setInterval(() => {
        const prev = demoLast.current;
        if (!prev) return;
        setForming((f0) => {
          const f = f0 ?? { t: prev.t + 3_600_000, o: prev.c, h: prev.c, l: prev.c, c: prev.c };
          const c = f.c * (1 + (Math.random() - 0.5) * 0.0012);
          return { ...f, c, h: Math.max(f.h, c), l: Math.min(f.l, c) };
        });
        setLiveState("live");
      }, 1500);
      return () => window.clearInterval(id);
    }
    const tick = async () => {
      try {
        const j = await api<{ bars: Candle[]; forming: Candle | null; at: number }>(`/api/trade/live?symbol=${symbol}&interval=${interval}`);
        if (stop) return;
        merge(j.bars);
        setForming(j.forming);
        setLiveState(Date.now() - j.at < 60_000 ? "live" : "delayed");
      } catch { if (!stop) setLiveState("off"); }
    };
    tick();
    const id = window.setInterval(() => { if (!document.hidden) tick(); }, 15_000);
    return () => { stop = true; window.clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, symbol, interval]);
  // Economic calendar (refreshed every 10 min) and headlines for the open symbol.
  useEffect(() => {
    if (demo) {
      const h = Math.floor(Date.now() / 3_600_000) * 3_600_000;
      setEvents([
        { id: "d1", title: "CPI m/m (نمونه)", currency: "USD", at: h + 50 * 60_000, impact: "high", forecast: "0.3%", previous: "0.2%" },
        { id: "d2", title: "FOMC Statement (نمونه)", currency: "USD", at: h + 26 * 3_600_000, impact: "high", forecast: null, previous: null },
        { id: "d3", title: "German ZEW (نمونه)", currency: "EUR", at: h - 5 * 3_600_000, impact: "medium", forecast: "8.1", previous: "7.4" },
      ].filter((e) => e.currency === "USD" || symbol.includes(e.currency)) as EconEvent[]);
      setHeadlines([{ title: "نمونهٔ تیتر: بازارها پیش از انتشار تورم آمریکا محتاط‌اند", url: "https://example.com", source: "example.com" }]);
      return;
    }
    setHeadlines(null);
    const load = () => api<{ events: EconEvent[]; stale: boolean }>(`/api/trade/calendar?symbol=${symbol}`).then((j) => { setEvents(j.events); setCalStale(j.stale); }).catch(() => setCalStale(true));
    load();
    api<{ headlines: Headline[] }>(`/api/trade/news?symbol=${symbol}`).then((j) => setHeadlines(j.headlines)).catch(() => setHeadlines([]));
    const id = window.setInterval(load, 10 * 60_000);
    return () => window.clearInterval(id);
  }, [demo, symbol]);
  useEffect(() => { const id = window.setInterval(() => setClock(Date.now()), 30_000); return () => window.clearInterval(id); }, []);
  const nextHigh = events.filter((e) => e.impact === "high").map((e) => ({ e, m: (e.at - clock) / 60_000 })).filter((x) => x.m > -30 && x.m < 24 * 60).sort((a, b) => Math.abs(a.m) - Math.abs(b.m))[0];
  const inBlackout = !!nextHigh && Math.abs(nextHigh.m) <= 30;
  const chartEvents: ChartEvent[] = events.filter((e) => e.impact !== "low").map((e) => ({ at: e.at, label: `${e.currency} ${e.title}`, impact: e.impact }));
  // F9 opens the ticket, as in MetaTrader.
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "F9") { e.preventDefault(); if (freshRef.current) setTicket(true); } if (e.key === "Escape") setTicket(false); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  // A suggested stop/target from recent volatility (1 and 2 average bar ranges).
  const ready = candles.length > 0;
  const demoLast = useRef<Candle | null>(null);
  demoLast.current = candles.at(-1) ?? null;
  useEffect(() => {
    if (!last || !candles.length) return;
    const pend = pendingLevels.current;
    if (pend && pend.symbol === symbol && pend.side === side) { setStop(pend.stop.toFixed(priceDp(symbol))); setTarget(pend.target.toFixed(priceDp(symbol))); pendingLevels.current = null; autoLevels.current = false; return; }
    const d = defaultLevels(last);
    setStop(d.stop); setTarget(d.target); autoLevels.current = true;
    // Only when the symbol, side or data set changes: live ticks must not move a level the trader set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, side, ready]);

  /** Suggested levels: stop 1.5 average ranges away, target twice that (2R), at the instrument's precision. */
  function defaultLevels(px: number) {
    const rng = candles.slice(-14).reduce((a, c) => a + (c.h - c.l), 0) / Math.max(1, Math.min(14, candles.length));
    return { stop: (side === "buy" ? px - rng * 1.5 : px + rng * 1.5).toFixed(priceDp(symbol)), target: (side === "buy" ? px + rng * 3 : px - rng * 3).toFixed(priceDp(symbol)) };
  }
  const entry = last ?? 0;
  let s = Number(stop), tg = Number(target);
  async function runCheck() {
    if (!last) return;
    // Suggested levels follow the price: re-anchor them to the price at the moment of the order.
    if (autoLevels.current) { const d = defaultLevels(last); s = Number(d.stop); tg = Number(d.target); setStop(d.stop); setTarget(d.target); }
    setBusy("check");
    const minutesSinceLastLoss = lastLoss?.closedAt ? (Date.now() - lastLoss.closedAt) / 60_000 : undefined;
    try {
      const c = demo ? (() => { const r = localCheck(side, entry, s, tg, settings, cls, todayR, todays.length); if (inBlackout) { r.verdict = "BLOCK"; r.reasons.push("داخل پنجرهٔ بدون معاملهٔ خبر مهم هستی"); } return r; })() : await api<Check>("/api/trade/check", {
        symbol, side, entry, stop: s, target: tg, equity: settings.equity, riskPct: settings.riskPct, ...CONTRACT[cls] && { valuePerPoint: CONTRACT[cls].valuePerPoint, qtyStep: CONTRACT[cls].qtyStep },
        rules: { maxRiskPct: settings.riskPct, dailyLossLimitPct: settings.dailyLossLimitPct, maxTradesPerDay: settings.maxTradesPerDay, minRewardRisk: settings.minRewardRisk },
        state: { realizedTodayPct: todayR * settings.riskPct, tradesToday: todays.length, ...(minutesSinceLastLoss !== undefined ? { minutesSinceLastLoss } : {}) },
      });
      if (minutesSinceLastLoss !== undefined && minutesSinceLastLoss < 15) setNudge(`${Math.round(minutesSinceLastLoss)} دقیقه از باخت قبلی گذشته. این الگو معمولاً معاملهٔ انتقامی است. ۱۰ دقیقه صبر کنی؟`);
      setCheck(c);
      return { stop: s, target: tg, check: c, revenge: minutesSinceLastLoss !== undefined && minutesSinceLastLoss < 15 };
    } catch (e) { fail(e); return null; } finally { setBusy(""); }
  }
  /** Buy/Sell: checks the order against the trader's rules and, when it passes, records it straight away. */
  async function placeOrder() {
    const res = await runCheck();
    if (res && res.check.verdict === "PASS" && !res.revenge) openPaper(res.check, res.stop, res.target);
  }
  async function runSim() {
    if (!last) return;
    setBusy("sim"); setTab("sim");
    try {
      if (demo) {
        // Same idea as the server: resample this chart's own bars, stop counted first.
        const shapes = candles.slice(1).map((b, i) => ({ h: b.h / candles[i].c, l: b.l / candles[i].c, c: b.c / candles[i].c }));
        let st = 19 >>> 0; const rnd = () => ((st = (st * 1664525 + 1013904223) >>> 0) / 4294967296);
        let T = 0, S = 0; const N = 10_000;
        for (let r = 0; r < N; r++) { let p = entry; for (let k = 0; k < 24; k++) { const sh = shapes[Math.floor(rnd() * shapes.length)]; const hi = p * sh.h, lo = p * sh.l; if (side === "buy" ? lo <= s : hi >= s) { S++; break; } if (side === "buy" ? hi >= tg : lo <= tg) { T++; break; } p *= sh.c; } }
        setSim({ pTarget: T / N, pStop: S / N, pOpen: (N - T - S) / N, replays: N });
      } else setSim(await api<Sim>("/api/trade/simulate", { symbol, interval, side, entry, stop: s, target: tg, horizonBars: 24 }));
    } catch (e) { fail(e, "sim"); } finally { setBusy(""); }
  }
  async function runResearch() {
    setBusy("research"); setTab("analysis");
    try {
      if (demo) {
        await new Promise((r) => setTimeout(r, 500));
        setReport({ summary: "نمونهٔ نمایشی: داده‌ها و متن این گزارش ساختگی است و فقط شکل گزارش را نشان می‌دهد.", stance: "صبر", disclaimer: DISCLAIMER,
          sections: [{ id: "technical", title: "تحلیل تکنیکال", status: "ok", text: "• MA20 زیر MA50 است [E7]\n• RSI نزدیک میانه است [E8]" }, { id: "risk", title: "ریسک (نگاه بدبینانه)", status: "ok", text: "• پیش از خبر مهم وارد نشو\n• حد ضرر را بر پایهٔ ATR بگذار [E9]" }, { id: "quant", title: "کوانت و پیش‌بینی احتمالاتی", status: "withheld", text: "این بخش حذف شد چون شامل عددی بود که در داده‌ها وجود نداشت." }],
          scenarios: [{ name: "صعودی", likelihood: "کمتر", why: "شکست مقاومت [E11]", invalidation: "بستن زیر حمایت [E12]" }, { name: "خنثی", likelihood: "بیشتر", why: "دامنهٔ محدود [E10]", invalidation: "خروج از دامنه" }, { name: "نزولی", likelihood: "برابر", why: "روند میانگین‌ها [E7]", invalidation: "بستن بالای مقاومت [E11]" }],
          evidence: [{ id: "E1", label: "آخرین قیمت", value: fmt(last), source: "نمونه" }] });
      } else setReport(await api<Report>("/api/trade/research", { symbol, interval, question: question || `${meta?.label ?? symbol} الان چه وضعی دارد؟` }));
    } catch (e) { fail(e); } finally { setBusy(""); }
  }
  function openPaper(c: Check | null = check, stopPx = s, targetPx = tg) {
    if (!c || c.verdict !== "PASS" || !last) return;
    setPositions([...positions, { id: crypto.randomUUID(), symbol, side, qty: c.size.qty, entry: roundPx(entry, symbol), stop: roundPx(stopPx, symbol), target: roundPx(targetPx, symbol), openedAt: Date.now() }]);
    setTicket(false); setCheck(null); setToolbox("positions");
  }
  // Paper positions on the open chart close themselves at SL/TP, as a broker would (stop checked first).
  useEffect(() => {
    if (!last) return;
    const hits = positions.filter((p) => p.closedAt === undefined && p.symbol === symbol && (p.side === "buy" ? last <= p.stop || last >= p.target : last >= p.stop || last <= p.target));
    if (!hits.length) return;
    setPositions(positions.map((p) => {
      if (!hits.includes(p)) return p;
      const stopHit = p.side === "buy" ? last <= p.stop : last >= p.stop;
      const exit = stopHit ? p.stop : p.target;
      return { ...p, closedAt: Date.now(), exit, r: (p.side === "buy" ? exit - p.entry : p.entry - exit) / Math.abs(p.entry - p.stop) };
    }));
    setToolbox("journal");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last, symbol]);
  function closePaper(p: Position) {
    // Only close at a real current price: switch to the position's chart first.
    if (p.symbol !== symbol || !last) { setSymbol(p.symbol); setError(`برای بستن، قیمت فعلی ${p.symbol} لازم است؛ نمودارش باز شد، دوباره «بستن» را بزنید.`); return; }
    const px = last;
    const r = ((p.side === "buy" ? px - p.entry : p.entry - px) / Math.abs(p.entry - p.stop));
    setPositions(positions.map((x) => (x.id === p.id ? { ...x, closedAt: Date.now(), exit: px, r } : x)));
    setToolbox("journal");
  }
  const planning = ticket || !!check;
  const lines: ChartLine[] = [
    ...(planning ? [{ id: "sl", price: s, color: "var(--danger)", label: "SL", draggable: true }, { id: "tp", price: tg, color: "var(--success)", label: "TP", draggable: true }] : []),
    ...open.filter((p) => p.symbol === symbol).flatMap((p) => [{ id: `${p.id}-e`, price: p.entry, color: "var(--blue)", label: "ورود" }, { id: `${p.id}-s`, price: p.stop, color: "var(--danger)", label: "SL" }, { id: `${p.id}-t`, price: p.target, color: "var(--success)", label: "TP" }]),
  ].filter((l) => Number.isFinite(l.price) && l.price > 0);
  const chartCandles = forming && candles.length && forming.t > candles.at(-1)!.t ? [...candles, forming] : candles;

  return (
    <div className="trd" dir="rtl">
      <header className="trd-top">
        <div className="trd-brand"><strong>AIFekr Trade</strong><span className="trd-paper">{tl("حساب آزمایشی — پول واقعی درگیر نیست", "Paper account — no real money")}</span>{demo && <span className="trd-demo">{tl("دادهٔ نمایشی", "Demo data")}</span>}{me && (me.tier === "PRO" ? <span className="trd-tier pro" title={me.expiresAt ? `تا ${new Date(me.expiresAt).toLocaleDateString("fa-IR")}` : undefined}>Pro</span> : <button className="trd-tier" onClick={() => setUpsell(true)}>{tl("ارتقا به Pro", "Upgrade to Pro")}</button>)}</div>
        <div className="trd-tf" role="tablist" aria-label="تایم‌فریم">{INTERVALS.map((i) => <button key={i} role="tab" aria-selected={i === interval} className={i === interval ? "on" : ""} onClick={() => setTf(i)}>{i === "15min" ? "M15" : i === "1h" ? "H1" : i === "4h" ? "H4" : "D1"}</button>)}</div>
        <div className="trd-score" title="امتیاز انضباط امروز: برای رعایت برنامه، نه برای تعداد معامله"><span>{tl("انضباط امروز", "Discipline")}</span><b>{discipline}</b></div>
        <button className="trd-btn primary" disabled={!fresh.usable} title={fresh.usable ? undefined : blockedReason(fresh.state)} onClick={() => setTicket(true)}>{tl("سفارش آزمایشی (F9)", "Paper order (F9)")}</button>
      </header>
      {nextHigh && nextHigh.m > -30 && nextHigh.m < 120 && (
        <div className={`trd-newsbar ${inBlackout ? "block" : ""}`} role="status">
          {inBlackout ? "⛔ پنجرهٔ بدون معامله: " : "⏰ "}<b>{nextHigh.e.currency} {nextHigh.e.title}</b>{" "}
          {nextHigh.m >= 0 ? `${Math.round(nextHigh.m)} دقیقه دیگر` : `${Math.round(-nextHigh.m)} دقیقه پیش منتشر شد`}
          {inBlackout ? " — طبق قانون خودت تا ۳۰ دقیقه بعد از خبر سفارش ثبت نمی‌شود." : " — نوسان معمولاً بالا می‌رود؛ برنامه‌ات را مرور کن."}
          <button className="trd-btn small" onClick={() => setTab("news")}>تقویم</button>
        </div>
      )}
      {upsell && me && me.tier === "FREE" && <TradePaywall reason={upsell} offer={me.offer ?? null} demo={demo} upgradeUrl={me.upgradeUrl} onClose={() => setUpsell(false)} />}
      {!fresh.usable && <div className="trd-newsbar block" role="status">{blockedReason(fresh.state)}</div>}
      {error && <div className="trd-error" role="alert">{error} <button onClick={() => setError("")}>×</button></div>}
      <div className="trd-grid">
        <aside className="trd-watch" aria-label="دیده‌بان بازار">
          <h3>{tl("دیده‌بان بازار", "Market watch")}</h3>
          <ul>{rows.map((r) => {
            const rf = demo ? null : tradeFreshness({ lastBarT: r.asOf ? Date.parse(r.asOf) : null, interval, cls: r.class, now: clock });
            const old = !!rf && !rf.usable;
            return (
            <li key={r.symbol}><button className={`${r.symbol === symbol ? "on" : ""}${old ? " old" : ""}`} onClick={() => setSymbol(r.symbol)}>
              <span className="sym"><b>{r.symbol}</b><small>{r.label}</small></span><Spark values={r.spark} />
              <span className="px"><b className={old ? "stale" : undefined}>{rf?.state === "none" ? "—" : fmt(r.last, priceDp(r.symbol))}</b><small className={old ? undefined : (r.changePct ?? 0) >= 0 ? "pos" : "neg"}>{r.changePct == null ? "—" : `${r.changePct >= 0 ? "+" : ""}${r.changePct.toFixed(2)}٪`}</small></span>
              {rf && <small className="trd-when">{old && rf.state !== "none" ? `${freshnessLabel(rf.state)} · ` : ""}{asOfLabel(rf.asOf)}</small>}
            </button></li>); })}</ul>
        </aside>
        <main className="trd-main" id="main">
          <div className="trd-chart-head"><b>{symbol}</b><span>{meta?.label}</span><span className={`trd-last${fresh.usable ? "" : " stale"}`}>{fresh.state === "none" ? "—" : fmt(last, priceDp(symbol))}</span>
            <span className={`trd-live-badge ${fresh.state}`}>{freshnessLabel(fresh.state)}</span>
            <span className={`trd-age ${fresh.usable ? "" : "stale"}`}>{tl("منبع", "Source")}: {demo ? "نمونه" : "Twelve Data"} · {demo ? "دادهٔ نمایشی" : asOfLabel(fresh.asOf)}</span></div>
          <TradeChart decimals={priceDp(symbol)} events={chartEvents} candles={chartCandles} lines={lines} livePrice={last} formingT={forming?.t ?? null}
            onLineDrag={planning ? (id, price) => { (id === "sl" ? setStop : setTarget)(price.toFixed(priceDp(symbol))); autoLevels.current = false; setCheck(null); } : undefined} />
        </main>
        <aside className="trd-side" aria-label="پنل تحلیل">
          <div className="trd-tabs" role="tablist">{(["signals", "analysis", "news", "risk", "sim"] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t === "signals" ? "سیگنال‌ها" : t === "analysis" ? "تحلیل AI" : t === "news" ? `اخبار${nextHigh && nextHigh.m > 0 && nextHigh.m < 120 ? " •" : ""}` : t === "risk" ? "ریسک" : "ماشین زمان"}</button>)}</div>
          {tab === "signals" && <div className="trd-pane">{fresh.usable ? <TradeSignals demo={demo} onUpgrade={() => setUpsell("signals")} onUse={practiseSignal} /> : <p className="trd-hint warn">{blockedReason(fresh.state)}</p>}</div>}
          {tab === "analysis" && (
            <div className="trd-pane">
              <label className="trd-field"><span>{tl("سؤالت دربارهٔ این نماد", "Your question")}</span><input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={`${meta?.label ?? symbol} امروز چه وضعی دارد؟`} maxLength={300} /></label>
              <button className="trd-btn primary wide" disabled={busy === "research"} onClick={runResearch}>{busy === "research" ? "چهار تحلیلگر در حال کارند…" : "گزارش چندعاملی بگیر"}</button>
              {me?.tier === "FREE" && <button className="trd-lock" onClick={() => setUpsell("research")}>نسخهٔ رایگان: ۱ گزارش در روز · <b>Pro: ۲۰ گزارش + پیش‌بینی Kronos</b></button>}
              {report && (
                <div className="trd-report">
                  <div className={`trd-stance s-${report.stance}`}>{tl("موضع", "Stance")}: <b>{report.stance}</b></div>
                  <p>{report.summary}</p>
                  {report.scenarios.map((sc) => <div key={sc.name} className="trd-scn"><b>{sc.name}</b><em>{sc.likelihood}</em><p>{sc.why}</p><small>باطل می‌شود اگر: {sc.invalidation}</small></div>)}
                  {report.sections.map((sec) => <details key={sec.id} open={sec.status === "ok"} className={sec.status}><summary>{sec.title}{sec.status !== "ok" && " — حذف شد"}</summary><p className="pre">{sec.text}</p></details>)}
                  <details><summary>{tl("شواهد و منابع", "Evidence")} ({report.evidence.length})</summary><ul className="trd-ev">{report.evidence.map((e) => <li key={e.id}><b>[{e.id}]</b> {e.label}: {String(e.value)}{e.unit ?? ""} <small>{e.source}</small></li>)}</ul></details>
                  {me?.tier === "FREE" && <button className="trd-peek" onClick={() => setUpsell("forecast")}><span>🔒 پیش‌بینی احتمالاتی Kronos برای همین نماد</span><small>بازهٔ محتمل قیمت در ۲۴ کندل بعد، روی چارت — در Trade Pro</small></button>}
                </div>
              )}
            </div>
          )}
          {tab === "news" && (
            <div className="trd-pane">
              <h4 className="trd-h">{tl("تقویم اقتصادی این هفته", "This week's calendar")} <small>{currenciesLabel(symbol, cls)}</small></h4>
              {calStale && <p className="trd-hint warn">تقویم به‌روز نیست؛ آخرین نسخهٔ موجود نمایش داده می‌شود.</p>}
              {events.length ? <ul className="trd-cal">{events.map((e) => {
                const m = (e.at - clock) / 60_000;
                return <li key={e.id} className={`cal-${e.impact}${m < 0 ? " cal-past" : ""}`}>
                  <span className="imp" aria-label={e.impact === "high" ? "اثر زیاد" : "اثر متوسط"} />
                  <span className="cal-title"><b>{e.currency}</b> {e.title}<small>{e.forecast ? `پیش‌بینی ${e.forecast}` : ""}{e.previous ? ` · قبلی ${e.previous}` : ""}</small></span>
                  <span className="when">{m < 0 ? (m > -60 ? `${Math.round(-m)} دقیقه پیش` : new Date(e.at).toLocaleString("fa-IR", { weekday: "short", hour: "2-digit", minute: "2-digit" })) : m < 120 ? `${Math.round(m)} دقیقه دیگر` : new Date(e.at).toLocaleString("fa-IR", { weekday: "short", hour: "2-digit", minute: "2-digit" })}</span>
                </li>;
              })}</ul> : <p className="trd-empty">رویداد مهمی برای این نماد در این هفته ثبت نشده.</p>}
              <p className="trd-hint">قانون تو: ۳۰ دقیقه قبل و بعد از رویداد «اثر زیاد»، سفارش آزمایشی ثبت نمی‌شود. منبع: ForexFactory.</p>
              <h4 className="trd-h">{tl("تیترهای اخیر", "Recent headlines")}</h4>
              {headlines === null ? <p className="trd-hint">در حال دریافت…</p> : headlines.length ? <ul className="trd-news">{headlines.map((h) => <li key={h.url}><a href={h.url} target="_blank" rel="noopener noreferrer nofollow">{h.title}</a><small>{h.source}</small></li>)}</ul> : <p className="trd-empty">تیتری پیدا نشد.</p>}
              <p className="trd-disc">تیترها از جست‌وجوی وب می‌آیند و AIFekr درستی آن‌ها را تأیید نمی‌کند.</p>
            </div>
          )}
          {tab === "risk" && (
            <div className="trd-pane">
              <p className="trd-hint">{tl("قوانین خودت؛ هر سفارش آزمایشی با این‌ها سنجیده می‌شود.", "Your own rules; every paper order is checked against them.")}</p>
              {([["equity", "موجودی حساب ($)"], ["riskPct", "ریسک هر معامله (٪)"], ["dailyLossLimitPct", "حد زیان روزانه (٪)"], ["maxTradesPerDay", "حداکثر معامله در روز"], ["minRewardRisk", "حداقل ریوارد به ریسک"]] as const).map(([k, label]) => (
                <label key={k} className="trd-field"><span>{label}</span><input type="number" inputMode="decimal" value={settings[k]} min={0} step="any" onChange={(e) => setSettings({ ...settings, [k]: Math.max(0, Number(e.target.value)) })} /></label>
              ))}
              <div className="trd-kpis"><div><span>امروز</span><b>{todays.length}/{settings.maxTradesPerDay}</b><small>معامله</small></div><div><span>نتیجهٔ امروز</span><b className={todayR >= 0 ? "pos" : "neg"}>{todayR.toFixed(2)}R</b><small>کوچک‌تر از انضباط</small></div></div>
            </div>
          )}
          {tab === "sim" && (
            <div className="trd-pane">
              <p className="trd-hint">قبل از ورود، ادامهٔ بازار را ۱۰,۰۰۰ بار از روی کندل‌های خود همین نماد بازسازی می‌کنیم (۲۴ کندل بعد). این شبیه‌سازی است، نه پیش‌بینی.</p>
              <button className="trd-btn wide" disabled={busy === "sim"} onClick={runSim}>{busy === "sim" ? "در حال شبیه‌سازی…" : "اجرای ماشین زمان با SL/TP فعلی"}</button>
              {me?.tier === "FREE" && <button className="trd-lock" onClick={() => setUpsell("sim")}>نسخهٔ رایگان: ۵ اجرا در روز · <b>Pro: ۲۰۰ اجرا</b></button>}
              {sim && <div className="trd-sim"><div className="bar"><i className="t" style={{ width: pct(sim.pTarget) }} /><i className="s" style={{ width: pct(sim.pStop) }} /><i className="o" style={{ width: pct(sim.pOpen) }} /></div>
                <ul><li><span className="dot t" />رسیدن به هدف اول: <b>{pct(sim.pTarget)}</b></li><li><span className="dot s" />خوردن حد ضرر اول: <b>{pct(sim.pStop)}</b></li><li><span className="dot o" />باز ماندن: <b>{pct(sim.pOpen)}</b></li></ul>
                <p className="trd-hint">{Math.abs(sim.pTarget - sim.pStop) < 0.08 ? "نزدیک به شیر یا خط. لبه‌ای دیده نمی‌شود." : sim.pTarget > sim.pStop ? "در گذشتهٔ نزدیک، هدف زودتر رسیده؛ تضمینی برای آینده نیست." : "حد ضرر زودتر می‌خورد؛ در این ستاپ احتیاط کن."}</p></div>}
            </div>
          )}
        </aside>
      </div>
      <section className="trd-box" aria-label="جعبه‌ابزار">
        <div className="trd-tabs">{(["positions", "history", "journal"] as const).map((t) => <button key={t} className={toolbox === t ? "on" : ""} onClick={() => setToolbox(t)}>{t === "positions" ? `معاملات آزمایشی (${open.length})` : t === "history" ? "تاریخچه" : "ژورنال"}</button>)}</div>
        {me?.tier === "FREE" && !demo && <button className="trd-lock" onClick={() => setUpsell("sync")}>این حساب فقط روی همین مرورگر ذخیره است · <b>با Pro روی همهٔ دستگاه‌ها</b></button>}
        {toolbox === "positions" && (open.length ? <table className="trd-table"><thead><tr><th>نماد</th><th>جهت</th><th>حجم</th><th>ورود</th><th>SL</th><th>TP</th><th>R جاری</th><th /></tr></thead><tbody>{open.map((p) => { const px = p.symbol === symbol && last ? last : p.entry; const r = (p.side === "buy" ? px - p.entry : p.entry - px) / Math.abs(p.entry - p.stop); return <tr key={p.id}><td>{p.symbol}</td><td className={p.side === "buy" ? "pos" : "neg"}>{p.side === "buy" ? "خرید" : "فروش"}</td><td>{p.qty}</td><td>{fmt(p.entry, priceDp(p.symbol))}</td><td>{fmt(p.stop, priceDp(p.symbol))}</td><td>{fmt(p.target, priceDp(p.symbol))}</td><td className={r >= 0 ? "pos" : "neg"}>{r.toFixed(2)}R</td><td><button className="trd-btn small" onClick={() => closePaper(p)}>بستن</button></td></tr>; })}</tbody></table> : <p className="trd-empty">معاملهٔ آزمایشی بازی نداری. با F9 یکی بساز.</p>)}
        {toolbox === "history" && (closed.length ? <table className="trd-table"><thead><tr><th>نماد</th><th>جهت</th><th>ورود</th><th>خروج</th><th>نتیجه</th></tr></thead><tbody>{closed.map((p) => <tr key={p.id}><td>{p.symbol}</td><td>{p.side === "buy" ? "خرید" : "فروش"}</td><td>{fmt(p.entry)}</td><td>{fmt(p.exit)}</td><td className={(p.r ?? 0) >= 0 ? "pos" : "neg"}>{(p.r ?? 0).toFixed(2)}R</td></tr>)}</tbody></table> : <p className="trd-empty">هنوز معامله‌ای بسته نشده.</p>)}
        {toolbox === "journal" && (
          <div className="trd-journal">{closed.length ? closed.slice(0, 8).map((p) => (
            <div key={p.id} className="trd-jrow"><b>{p.symbol} · {(p.r ?? 0).toFixed(2)}R</b>
              <select value={p.mood ?? ""} onChange={(e) => setPositions(positions.map((x) => (x.id === p.id ? { ...x, mood: e.target.value } : x)))} aria-label="حس تو"><option value="">حس تو؟</option><option>آرام</option><option>عجول</option><option>ترسیده</option><option>طمع</option></select>
              <input value={p.note ?? ""} placeholder="دلیل ورود و درس این معامله در یک جمله" onChange={(e) => setPositions(positions.map((x) => (x.id === p.id ? { ...x, note: e.target.value } : x)))} /></div>
          )) : <p className="trd-empty">بعد از بستن هر معامله، اینجا دلیل و حس خودت را بنویس. همین عادت بیشترین اثر را دارد.</p>}</div>
        )}
      </section>
      <p className="trd-disc foot">{DISCLAIMER}</p>

      {ticket && (
        <div className="trd-modal" role="dialog" aria-modal="false" aria-label="سفارش آزمایشی" onClick={(e) => e.target === e.currentTarget && setTicket(false)}>
          <div className="trd-ticket">
            <header><b>سفارش آزمایشی · {symbol}</b><button aria-label="بستن" onClick={() => setTicket(false)}>×</button></header>
            <p className="trd-paper">{tl("فقط در حساب آزمایشی ثبت می‌شود. AIFekr هیچ معامله‌ای را در بروکر انجام نمی‌دهد.", "Paper only. AIFekr never places broker orders.")}</p>
            <div className="trd-side-toggle"><button className={side === "buy" ? "on buy" : ""} onClick={() => { setSide("buy"); setCheck(null); }}>خرید</button><button className={side === "sell" ? "on sell" : ""} onClick={() => { setSide("sell"); setCheck(null); }}>فروش</button></div>
            <div className="trd-row3"><label className="trd-field"><span>ورود (بازار)</span><input value={fmt(last, priceDp(symbol))} readOnly /></label>
              <label className="trd-field"><span>حد ضرر</span><input type="number" step="any" value={stop} onChange={(e) => { setStop(e.target.value); autoLevels.current = false; setCheck(null); }} /></label>
              <label className="trd-field"><span>هدف</span><input type="number" step="any" value={target} onChange={(e) => { setTarget(e.target.value); autoLevels.current = false; setCheck(null); }} /></label></div>
            <button className={"trd-btn wide trd-place " + side} disabled={busy === "check" || !last} onClick={placeOrder}>{busy === "check" ? "در حال بررسی…" : side === "buy" ? `ثبت خرید ${symbol} در ${fmt(last, priceDp(symbol))}` : `ثبت فروش ${symbol} در ${fmt(last, priceDp(symbol))}`}</button>
            <div className="trd-actions"><button className="trd-btn" disabled={busy === "check"} onClick={() => void runCheck()}>فقط چک‌لیست و محاسبهٔ حجم</button><button className="trd-btn" onClick={() => { setTicket(false); runSim(); }}>ماشین زمان</button></div>
            {nudge && <div className="trd-nudge" role="alert"><p>{nudge}</p><div><button className="trd-btn primary" onClick={() => { setNudge(""); setTicket(false); }}>صبر می‌کنم</button><button className="trd-btn" onClick={() => setNudge("")}>ادامه با حجم استاندارد</button></div></div>}
            {check && (
              <div className={`trd-check ${check.verdict}`}>
                <div className="v">{check.verdict === "PASS" ? "PASS — با قوانین تو سازگار است" : "BLOCK — با قوانین تو سازگار نیست"}</div>
                <ul>
                  <li>حجم: <b>{check.size.qty} {CONTRACT[cls]?.unit}</b> · ریسک در حد ضرر: <b>${check.size.riskAtStop.toFixed(2)}</b> ({((check.size.riskAtStop / settings.equity) * 100).toFixed(2)}٪)</li>
                  {check.rewardRisk != null && <li>ریوارد به ریسک: <b>{check.rewardRisk.toFixed(2)}</b></li>}
                  {check.reasons.map((r) => <li key={r} className="neg">✕ {r}</li>)}
                  {check.warnings.map((w) => <li key={w} className="warn">! {w}</li>)}
                </ul>
                <button className="trd-btn primary wide" disabled={check.verdict !== "PASS"} onClick={() => openPaper()}>ثبت در حساب آزمایشی</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function currenciesLabel(symbol: string, cls: string): string {
  return cls === "forex" ? `${symbol.slice(0, 3)} و ${symbol.slice(3, 6)}` : "USD";
}


type ProOffer = { planCode: string; period: string; minor: number; currency: string; days: number };
type PaywallReason = "research" | "sim" | "forecast" | "sync" | "badge" | "signals";
const PAYWALL_HEAD: Record<PaywallReason, [string, string]> = {
  research: ["گزارش رایگان امروزت را گرفتی", "تحلیلی که شروع کردی را همین حالا ادامه بده؛ Pro روزی ۲۰ گزارش چندعاملی می‌دهد."],
  sim: ["سهمیهٔ رایگان ماشین زمان امروز تمام شد", "قبل از هر سفارش، احتمال رسیدن به حد سود و ضرر را ببین؛ Pro روزی ۲۰۰ اجرا دارد."],
  forecast: ["پیش‌بینی Kronos فقط در Trade Pro", "مدل پیش‌بینی بازار، بازهٔ محتمل قیمت را روی همین چارت نشان می‌دهد."],
  sync: ["حساب آزمایشی‌ات فقط روی همین مرورگر است", "با Pro، معاملات و ژورنالت روی همهٔ دستگاه‌ها ذخیره می‌شود و گم نمی‌شود."],
  signals: ["سیگنال‌های امروز را کامل ببین", "نقطهٔ ورود، حد ضرر و هدف همهٔ سیگنال‌های احتمالی امروز، هر کدام با کارنامهٔ تاریخی همان نماد."],
  badge: ["AIFekr Trade Pro", "همهٔ ابزارهای تحلیل، بدون سقف روزانه."],
};
const PAYWALL_ROWS: [string, string, string][] = [["سیگنال‌های احتمالی روزانه", "فقط بهترین (بدون سطوح)", "همه + ورود/ضرر/هدف"], ["گزارش چندعاملی AI", "۱ در روز", "۲۰ در روز"], ["ماشین زمان (شبیه‌سازی)", "۵ در روز", "۲۰۰ در روز"], ["پیش‌بینی Kronos روی چارت", "—", "✓"], ["ذخیره روی همهٔ دستگاه‌ها", "—", "✓"], ["چارت زنده، تقویم و چک‌لیست ریسک", "✓", "✓"]];
function offerPrice(o: ProOffer) {
  if (o.currency === "IRT") return { main: `${o.minor.toLocaleString("fa-IR")} تومان`, daily: `روزی حدود ${Math.round(o.minor / o.days / 1000).toLocaleString("fa-IR")} هزار تومان` };
  const v = o.minor / 100; const f = (n: number) => n.toLocaleString("fa-IR", { style: "currency", currency: o.currency, maximumFractionDigits: 2 });
  return { main: f(v), daily: `روزی حدود ${f(v / o.days)}` };
}

/** One-screen checkout: what the user was trying to do, Free vs Pro, the price, and one button that goes
 *  straight to the gateway (quote → payment → redirect, back to /trade after paying). Always closable:
 *  the free tier keeps working; only the gated action needs Pro. */
function TradePaywall({ reason, offer, demo, upgradeUrl, onClose }: { reason: PaywallReason; offer: ProOffer | null; demo: boolean; upgradeUrl: string; onClose: () => void }) {
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const [msg, setMsg] = useState("");
  const payRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { payRef.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [onClose]);
  const [head, sub] = PAYWALL_HEAD[reason];
  const price = offer ? offerPrice(offer) : null;
  async function pay() {
    if (demo || !offer) { location.href = demo ? "/register?next=/trade" : upgradeUrl; return; }
    setState("busy"); setMsg("");
    try {
      const post = async (url: string, body: object) => { const r = await fetch(url, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const b = await r.json().catch(() => ({})); if (!r.ok) throw Error(typeof b.error === "string" && !/^[A-Z0-9_]+$/.test(b.error) ? b.error : "شروع پرداخت ممکن نشد"); return b; };
      const { quote } = await post("/api/billing/quote", { plan: offer.planCode, period: offer.period, currency: offer.currency });
      const b = await post("/api/payment/create", { plan: offer.planCode, period: offer.period, currency: offer.currency === "IRT" ? "IRR" : offer.currency, quoteId: quote?.id, returnPath: "/trade" });
      if (!b.paymentUrl) throw Error("شروع پرداخت ممکن نشد");
      location.href = b.paymentUrl;
    } catch (e) { setState("error"); setMsg(e instanceof Error ? e.message : "خطا"); }
  }
  return (
    <div className="trd-pw-back" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="trd-pw" role="dialog" aria-modal="true" aria-labelledby="trd-pw-h">
        <button className="trd-pw-x" aria-label="بستن" onClick={onClose}>×</button>
        <span className="trd-pw-tag">Trade Pro</span>
        <h3 id="trd-pw-h">{head}</h3>
        <p className="trd-pw-sub">{sub}</p>
        <table className="trd-pw-cmp"><thead><tr><th></th><th>رایگان</th><th>Pro</th></tr></thead>
          <tbody>{PAYWALL_ROWS.map(([f, a, b]) => <tr key={f}><td>{f}</td><td>{a}</td><td><b>{b}</b></td></tr>)}</tbody></table>
        {price && <div className="trd-pw-price"><b>{price.main}</b><span>ماهانه · {price.daily}</span></div>}
        <button ref={payRef} className="trd-pw-pay" disabled={state === "busy"} onClick={pay}>{state === "busy" ? "در حال انتقال به درگاه…" : demo ? "ثبت‌نام و شروع" : price ? "پرداخت و فعال‌سازی فوری" : "مشاهدهٔ پلن Trade Pro"}</button>
        {state === "error" && <p className="trd-pw-err" role="alert">{msg} — <a href={upgradeUrl}>پرداخت از صفحهٔ پلن‌ها</a></p>}
        <p className="trd-pw-trust">✓ فعال‌سازی خودکار بلافاصله بعد از پرداخت · ✓ بدون تمدید خودکار · ✓ پرداخت امن از درگاه رسمی</p>
        <button className="trd-pw-later" onClick={onClose}>فعلاً با نسخهٔ رایگان ادامه می‌دهم</button>
        <p className="trd-disc">ابزار تمرین و تحلیل است؛ سفارش واقعی ثبت نمی‌کند و توصیهٔ سرمایه‌گذاری نیست.</p>
      </div>
    </div>
  );
}
