"use client";
import { useEffect, useState } from "react";

/**
 * Today's probable signals (/api/trade/signals): the best one first, then the rest of the board (Pro),
 * then the live track record of every signal published so far, losses included. Every signal says it
 * is a probability from this market's own past, not a promise.
 */
export type Signal = {
  id: string; symbol: string; label: string; interval: "15min" | "1h" | "4h" | "1day"; frame: string; side: "buy" | "sell"; grade: "strong" | "moderate";
  setup: { id: string; fa: string; why: string }; barTime: number; barsAgo: number; rewardRisk: number;
  odds: { hitRate: number; hitRateLow: number; stopRate: number; timeoutRate: number; trades: number; avgR: number; winRate: number };
  entry?: number; stop?: number; target?: number; maxBars?: number; locked?: boolean;
};
type Board = {
  day: string; generatedAt: number; tier: "FREE" | "PRO"; best: Signal | null; others: Signal[]; lockedCount: number;
  trackRecord: { resolved: number; open: number; wins: number; hitRate: number | null; avgR: number | null };
  history: { id: string; symbol: string; interval: string; side: string; setup: string; createdAt: number; outcome: "open" | "target" | "stop" | "timeout"; r: number | null }[];
  notice: string; disclaimer: string;
};

const pct = (x: number) => `${Math.round(x * 100).toLocaleString("fa-IR")}٪`;
const num = (x: number) => x.toLocaleString("en-US", { maximumFractionDigits: x >= 1000 ? 2 : x >= 10 ? 3 : 5 });
const r1 = (x: number) => `${x >= 0 ? "+" : "−"}${Math.abs(x).toLocaleString("fa-IR", { maximumFractionDigits: 2 })}R`;
const OUTCOME: Record<Board["history"][number]["outcome"], string> = { open: "در جریان", target: "به حد سود رسید", stop: "حد ضرر خورد", timeout: "با پایان زمان بسته شد" };

const DEMO: Board = {
  day: "demo", generatedAt: Date.now(), tier: "FREE", lockedCount: 2,
  best: { id: "d", symbol: "XAUUSD", label: "طلا", interval: "1day", frame: "روزانه — افق حدود ۲ هفته", side: "buy", grade: "moderate", setup: { id: "trend-pullback", fa: "پولبک در روند", why: "روند (EMA50 نسبت به EMA200) برقرار است و RSI بعد از اصلاح به سمت روند برگشته است." }, barTime: Date.now(), barsAgo: 0, rewardRisk: 1.5, odds: { hitRate: 0.46, hitRateLow: 0.37, stopRate: 0.41, timeoutRate: 0.13, trades: 112, avgR: 0.12, winRate: 0.52 }, locked: true },
  others: [], trackRecord: { resolved: 0, open: 0, wins: 0, hitRate: null, avgR: null }, history: [],
  notice: "نمونهٔ نمایشی: اعداد این کارت ساختگی است. سیگنال احتمالی است، نه تضمینی؛ بر اساس رفتار گذشتهٔ همین نماد محاسبه می‌شود.", disclaimer: "",
};

export function TradeSignals({ demo, onUse, onUpgrade }: { demo: boolean; onUse: (s: Signal) => void; onUpgrade: () => void }) {
  const [board, setBoard] = useState<Board | null>(demo ? DEMO : null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (demo) return;
    let gone = false;
    fetch("/api/trade/signals", { credentials: "include" }).then(async (r) => { const b = await r.json().catch(() => ({})); if (!r.ok) throw Error(b.error || "سیگنال‌ها بارگذاری نشد"); if (!gone) setBoard(b); }).catch((e) => !gone && setErr(e.message));
    return () => { gone = true; };
  }, [demo]);
  if (err) return <p className="trd-muted" role="alert">{err}</p>;
  if (!board) return <p className="trd-muted">در حال بررسی بازارها…</p>;
  const t = board.trackRecord;
  return (
    <div className="trd-signals">
      <p className="trd-sig-notice">⚠️ {board.notice}</p>
      {board.best ? <SignalCard s={board.best} best onUse={onUse} onUpgrade={onUpgrade} /> : (
        <div className="trd-sig-none">
          <b>امروز هیچ ستاپی از آزمون تاریخی رد نشد.</b>
          <p>هر روز همهٔ بازارها بررسی می‌شوند و فقط ستاپی نشان داده می‌شود که همین قاعده در گذشتهٔ همان نماد، بعد از کسر هزینه‌ها، میانگین نتیجهٔ مثبت داشته است. نبودِ سیگنال یعنی امروز صبر کردن منطقی‌تر است.</p>
        </div>
      )}
      {board.others.map((s) => <SignalCard key={s.id} s={s} onUse={onUse} onUpgrade={onUpgrade} />)}
      {board.lockedCount > 0 && <button className="trd-peek" onClick={onUpgrade}><span>🔒 {board.lockedCount.toLocaleString("fa-IR")} سیگنال دیگر امروز</span><small>همهٔ سیگنال‌ها با نقطهٔ ورود، حد ضرر و هدف — در Trade Pro</small></button>}
      <h4 className="trd-h">کارنامهٔ سیگنال‌ها <small>همهٔ سیگنال‌های منتشرشده، برنده و بازنده</small></h4>
      {t.resolved ? <p className="trd-sig-record">{t.resolved.toLocaleString("fa-IR")} سیگنال نتیجه گرفته: {pct(t.hitRate ?? 0)} به حد سود رسیده · میانگین {r1(t.avgR ?? 0)} · {t.open.toLocaleString("fa-IR")} در جریان</p>
        : <p className="trd-muted">کارنامه از اولین روز انتشار ساخته می‌شود؛ هنوز سیگنالی به نتیجه نرسیده است.</p>}
      {board.history.length > 0 && <ul className="trd-sig-hist">{board.history.slice(0, 12).map((h) => <li key={h.id}><span>{h.symbol} · {h.interval} · {h.side === "buy" ? "خرید" : "فروش"}</span><span className={"o-" + h.outcome}>{OUTCOME[h.outcome]}{h.r != null ? ` (${r1(h.r)})` : ""}</span></li>)}</ul>}
      {board.disclaimer && <p className="trd-disc">{board.disclaimer}</p>}
    </div>
  );
}

function SignalCard({ s, best, onUse, onUpgrade }: { s: Signal; best?: boolean; onUse: (s: Signal) => void; onUpgrade: () => void }) {
  const buy = s.side === "buy";
  return (
    <article className={"trd-sig" + (best ? " best" : "")}>
      <header>
        {best && <span className="trd-sig-tag">بهترین سیگنال امروز</span>}
        <b>{s.label} <small>{s.symbol}</small></b>
        <span className={"trd-sig-side " + (buy ? "buy" : "sell")}>{buy ? "خرید" : "فروش"}</span>
        <span className={"trd-sig-grade " + s.grade}>{s.grade === "strong" ? "شواهد قوی" : "شواهد متوسط"}</span>
      </header>
      <p className="trd-sig-meta">{s.setup.fa} · {s.frame}{s.barsAgo ? ` · ${s.barsAgo.toLocaleString("fa-IR")} کندل پیش` : ""}</p>
      <div className="trd-sig-odds" aria-label="نتیجهٔ همین قاعده در گذشته">
        <div style={{ flexBasis: `${Math.round(s.odds.hitRate * 100)}%` }} className="t" title="حد سود" />
        <div style={{ flexBasis: `${Math.round(s.odds.timeoutRate * 100)}%` }} className="o" title="پایان زمان" />
        <div style={{ flexBasis: `${Math.round(s.odds.stopRate * 100)}%` }} className="s" title="حد ضرر" />
      </div>
      <p className="trd-sig-legend"><b className="t">{pct(s.odds.hitRate)} حد سود</b> · <span className="s">{pct(s.odds.stopRate)} حد ضرر</span> · {pct(s.odds.timeoutRate)} پایان زمان — از {s.odds.trades.toLocaleString("fa-IR")} بار در گذشته، میانگین {r1(s.odds.avgR)} بعد از هزینه</p>
      <p className="trd-sig-why">{s.setup.why}</p>
      {s.locked ? (
        <button className="trd-pw-pay" onClick={onUpgrade}>🔒 نقطهٔ ورود، حد ضرر و هدف — باز کردن با Trade Pro</button>
      ) : (
        <>
          <dl className="trd-sig-levels"><div><dt>ورود</dt><dd>{num(s.entry!)}</dd></div><div><dt>حد ضرر</dt><dd className="s">{num(s.stop!)}</dd></div><div><dt>هدف ({s.rewardRisk.toLocaleString("fa-IR")}R)</dt><dd className="t">{num(s.target!)}</dd></div></dl>
          <button className="trd-btn primary wide" onClick={() => onUse(s)}>تمرین همین سیگنال در حساب آزمایشی</button>
        </>
      )}
    </article>
  );
}
