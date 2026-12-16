"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export type Candle = { t: number; o: number; h: number; l: number; c: number };
export type ChartEvent = { at: number; label: string; impact: "high" | "medium" | "low" | "holiday" };
export type ChartLine = { id: string; price: number; color: string; label: string; draggable?: boolean };

const W = 1000, H = 440, PAD_R = 78, PAD_T = 12, PAD_B = 26;
const MIN_BARS = 20, MAX_BARS = 400;
const dp = (x: number) => (x >= 1000 ? 2 : x >= 10 ? 3 : 5);
const fmtAt = (x: number, d?: number) => x.toLocaleString("en-US", { minimumFractionDigits: d ?? dp(x), maximumFractionDigits: d ?? dp(x) });
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * Interactive candle chart: wheel or +/- to zoom, drag or arrow keys to pan, double-click or Home to
 * return to the latest bar, crosshair with OHLC, and draggable SL/TP lines. The last candle may be
 * the forming one (dashed outline) and the live price is marked on the axis.
 */
export function TradeChart({ candles, lines, livePrice, formingT, onLineDrag, events = [], decimals }: {
  decimals?: number;
  events?: ChartEvent[];
  candles: Candle[];
  lines: ChartLine[];
  livePrice?: number | null;
  formingT?: number | null;
  onLineDrag?: (id: string, price: number) => void;
}) {
  const fmt = (x: number) => fmtAt(x, decimals);
  const svg = useRef<SVGSVGElement>(null);
  const [count, setCount] = useState(110);
  const [offset, setOffset] = useState(0); // bars hidden on the right; 0 = following the latest bar
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ kind: "pan"; startX: number; startOffset: number } | { kind: "line"; id: string } | null>(null);

  const total = candles.length;
  const n = clamp(count, MIN_BARS, Math.max(MIN_BARS, total));
  const end = clamp(total - offset, Math.min(n, total), total);
  const view = useMemo(() => candles.slice(Math.max(0, end - n), end), [candles, end, n]);
  const step = (W - PAD_R) / n;

  const { max, min } = useMemo(() => {
    const ps = [...view.flatMap((c) => [c.h, c.l]), ...lines.map((l) => l.price), ...(livePrice ? [livePrice] : [])].filter((p) => Number.isFinite(p) && p > 0);
    if (!ps.length) return { max: 1, min: 0 };
    const hi = Math.max(...ps), lo = Math.min(...ps), pad = (hi - lo || hi * 0.01) * 0.06;
    return { max: hi + pad, min: lo - pad };
  }, [view, lines, livePrice]);
  const span = max - min || 1;
  const y = useCallback((p: number) => PAD_T + ((max - p) / span) * (H - PAD_T - PAD_B), [max, span]);
  const priceAt = useCallback((sy: number) => max - ((sy - PAD_T) / (H - PAD_T - PAD_B)) * span, [max, span]);

  const toSvg = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const zoom = (factor: number) => setCount((c) => clamp(Math.round(c * factor), MIN_BARS, Math.min(MAX_BARS, Math.max(MIN_BARS, total))));
  const pan = (bars: number) => setOffset((o) => clamp(o + bars, 0, Math.max(0, total - MIN_BARS)));

  // Wheel must be non-passive to stop the page from scrolling while zooming.
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.12 : 1 / 1.12); };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  const nearLine = (sy: number) => lines.find((l) => l.draggable && Math.abs(y(l.price) - sy) < 8);
  const onDown = (e: React.PointerEvent) => {
    const p = toSvg(e);
    const line = onLineDrag && nearLine(p.y);
    drag.current = line ? { kind: "line", id: line.id } : { kind: "pan", startX: p.x, startOffset: offset };
    try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* synthetic or already-released pointer */ }
  };
  const onMove = (e: React.PointerEvent) => {
    const p = toSvg(e);
    setHover(p);
    const d = drag.current;
    if (!d) return;
    if (d.kind === "line") onLineDrag?.(d.id, Number(priceAt(clamp(p.y, PAD_T, H - PAD_B)).toFixed(decimals ?? dp(max))));
    else setOffset(clamp(d.startOffset + Math.round((p.x - d.startX) / step), 0, Math.max(0, total - MIN_BARS)));
  };
  const onUp = () => { drag.current = null; };
  const onKey = (e: React.KeyboardEvent) => {
    const k: Record<string, () => void> = { "+": () => zoom(1 / 1.2), "=": () => zoom(1 / 1.2), "-": () => zoom(1.2), ArrowLeft: () => pan(5), ArrowRight: () => pan(-5), Home: () => setOffset(0) };
    if (k[e.key]) { e.preventDefault(); k[e.key](); }
  };

  if (!view.length) return <div className="trd-empty">داده‌ای برای نمایش نیست</div>;
  const ticks = Array.from({ length: 6 }, (_, i) => min + (span * (i + 0.5)) / 6);
  const hi = hover && hover.x < W - PAD_R ? clamp(Math.floor(hover.x / step), 0, view.length - 1) : null;
  const hc = hi != null ? view[hi] : null;
  const time = (t: number) => new Date(t).toISOString().slice(5, 16).replace("T", " ");
  const lastClose = view.at(-1)!.c;
  const live = livePrice ?? (offset === 0 ? lastClose : null);
  const cursor = hover && onLineDrag && nearLine(hover.y) ? "ns-resize" : drag.current?.kind === "pan" ? "grabbing" : "crosshair";

  return (
    <div className="trd-chart-wrap">
      <svg ref={svg} className="trd-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" tabIndex={0}
        aria-label="نمودار کندل؛ چرخ موس یا + و − برای بزرگ‌نمایی، کشیدن یا کلیدهای جهت برای جابه‌جایی، Home برای آخرین کندل"
        style={{ cursor, touchAction: "none" }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={() => { setHover(null); onUp(); }}
        onDoubleClick={() => { setOffset(0); setCount(110); }} onKeyDown={onKey}>
        {ticks.map((p) => (
          <g key={p}><line x1={0} x2={W - PAD_R} y1={y(p)} y2={y(p)} className="trd-gridline" /><text x={W - PAD_R + 6} y={y(p) + 4} className="trd-axis">{fmt(p)}</text></g>
        ))}
        {view.filter((_, i) => i % Math.max(1, Math.round(n / 6)) === 0).map((c) => (
          <text key={c.t} x={view.indexOf(c) * step + step / 2} y={H - 8} className="trd-axis" textAnchor="middle">{time(c.t)}</text>
        ))}
        {view.map((c, i) => {
          const x = i * step + step / 2, bw = Math.max(1.2, step * 0.62), up = c.c >= c.o, forming = formingT === c.t;
          return (
            <g key={c.t} className={`${up ? "trd-up" : "trd-down"}${forming ? " trd-forming" : ""}`}>
              <line x1={x} x2={x} y1={y(c.h)} y2={y(c.l)} />
              <rect x={x - bw / 2} y={y(Math.max(c.o, c.c))} width={bw} height={Math.max(1, Math.abs(y(c.o) - y(c.c)))} />
            </g>
          );
        })}
        {view.length > 1 && events.map((ev) => {
          const barMs = view[1].t - view[0].t;
          const x = ((ev.at - view[0].t) / barMs) * step + step / 2;
          if (x < 0 || x > W - PAD_R) return null;
          return (
            <g key={`${ev.at}-${ev.label}`} className={`trd-event ${ev.impact}`}>
              <line x1={x} x2={x} y1={PAD_T} y2={H - PAD_B} />
              <text x={x + 3} y={PAD_T + 10}>{ev.label}</text>
            </g>
          );
        })}
        {lines.map((l) => (
          <g key={l.id} className={l.draggable && onLineDrag ? "trd-dragline" : ""}>
            <line x1={0} x2={W - PAD_R} y1={y(l.price)} y2={y(l.price)} stroke={l.color} strokeDasharray="6 4" strokeWidth={1.4} />
            <rect x={W - PAD_R + 2} y={y(l.price) - 9} width={PAD_R - 4} height={18} rx={4} fill={l.color} />
            <text x={W - PAD_R + 6} y={y(l.price) + 4} className="trd-tag">{l.label} {fmt(l.price)}</text>
          </g>
        ))}
        {live != null && (
          <g className="trd-live"><line x1={0} x2={W - PAD_R} y1={y(live)} y2={y(live)} />
            <rect x={W - PAD_R + 2} y={y(live) - 9} width={PAD_R - 4} height={18} rx={4} /><text x={W - PAD_R + 6} y={y(live) + 4} className="trd-tag">{fmt(live)}</text></g>
        )}
        {hover && hc && (
          <g className="trd-cross" pointerEvents="none">
            <line x1={hi! * step + step / 2} x2={hi! * step + step / 2} y1={PAD_T} y2={H - PAD_B} />
            <line x1={0} x2={W - PAD_R} y1={hover.y} y2={hover.y} />
            <rect x={W - PAD_R + 2} y={hover.y - 9} width={PAD_R - 4} height={18} rx={4} /><text x={W - PAD_R + 6} y={hover.y + 4} className="trd-tag">{fmt(priceAt(hover.y))}</text>
          </g>
        )}
      </svg>
      <div className="trd-ohlc" aria-live="off">
        {hc ? <>
          <span>{time(hc.t)}{formingT === hc.t ? " · در حال شکل‌گیری" : ""}</span><span>O <b>{fmt(hc.o)}</b></span><span>H <b>{fmt(hc.h)}</b></span><span>L <b>{fmt(hc.l)}</b></span>
          <span>C <b className={hc.c >= hc.o ? "pos" : "neg"}>{fmt(hc.c)}</b></span>
        </> : <span className="trd-hint">چرخ موس: بزرگ‌نمایی · کشیدن: جابه‌جایی · دوبار کلیک: آخرین کندل{onLineDrag ? " · SL/TP را روی چارت بکشید" : ""}</span>}
        <span className="trd-zoom">
          <button onClick={() => zoom(1 / 1.2)} aria-label="بزرگ‌نمایی">+</button><button onClick={() => zoom(1.2)} aria-label="کوچک‌نمایی">−</button>
          {offset > 0 && <button onClick={() => setOffset(0)}>آخرین کندل ⟶</button>}
        </span>
      </div>
    </div>
  );
}
