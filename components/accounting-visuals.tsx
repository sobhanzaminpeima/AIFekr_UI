"use client";
// Visual building blocks for the live accounting workspace: KPI cards, small SVG charts and
// AI shortcuts. Everything here only draws numbers the server already returned; nothing is invented.
import Link from "@/components/site-link";
import { Icon } from "./ui";

export type Tone = "orange" | "green" | "blue" | "purple";
export type Kpi = { label: string; value: React.ReactNode; icon: string; tone: Tone; note?: React.ReactNode; href?: string };

export function KpiGrid({ items }: { items: Kpi[] }) {
  return (
    <div className="acc-kpis">
      {items.map((k) => {
        const body = (
          <>
            <span className="acc-kpi-icon" aria-hidden="true"><Icon name={k.icon} size={20} /></span>
            <small>{k.label}</small>
            <strong><bdi>{k.value}</bdi></strong>
            {k.note && <em>{k.note}</em>}
          </>
        );
        return k.href ? (
          <Link key={k.label} href={k.href} className={`acc-kpi tone-${k.tone}`}>{body}</Link>
        ) : (
          <article key={k.label} className={`acc-kpi tone-${k.tone}`}>{body}</article>
        );
      })}
    </div>
  );
}

/** Compact axis labels: 256600 -> 257K. */
function short(v: number) {
  const a = Math.abs(v);
  if (a >= 1e9) return `${+(v / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `${+(v / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${Math.round(v / 1e3)}K`;
  return String(Math.round(v));
}

export type Series = { label: string; color: string; values: number[] };

export function LineChart({ labels, series, title }: { labels: string[]; series: Series[]; title: string }) {
  const W = 640, H = 220, L = 46, R = 14, T = 14, B = 30;
  const all = series.flatMap((s) => s.values);
  const max = Math.max(1, ...all), min = Math.min(0, ...all);
  const x = (i: number) => L + (labels.length < 2 ? (W - L - R) / 2 : (i * (W - L - R)) / (labels.length - 1));
  const y = (v: number) => T + ((max - v) * (H - T - B)) / (max - min || 1);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => min + (max - min) * f);
  return (
    <figure className="acc-chart">
      <figcaption className="acc-legend">
        {series.map((s) => <span key={s.label}><i style={{ background: s.color }} />{s.label}</span>)}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="acc-grid" />
            <text x={L - 8} y={y(t) + 4} textAnchor="end" className="acc-axis">{short(t)}</text>
          </g>
        ))}
        {labels.map((l, i) => <text key={l + i} x={x(i)} y={H - 8} textAnchor="middle" className="acc-axis">{l}</text>)}
        {series.map((s) => {
          const pts = s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
          return (
            <g key={s.label}>
              {s.values.length > 1 && <polygon points={`${x(0)},${y(min)} ${pts} ${x(s.values.length - 1)},${y(min)}`} fill={s.color} opacity={0.12} />}
              <polyline points={pts} fill="none" stroke={s.color} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
              {s.values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={4.5} fill="var(--surface,#15161b)" stroke={s.color} strokeWidth={2.5}><title>{`${s.label}: ${v.toLocaleString()}`}</title></circle>)}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

export function BarChart({ labels, values, title }: { labels: string[]; values: number[]; title: string }) {
  const W = 420, H = 200, L = 44, T = 12, B = 28;
  const max = Math.max(1, ...values.map(Math.abs));
  const hasNeg = values.some((v) => v < 0);
  const zero = hasNeg ? T + (H - T - B) / 2 : H - B;
  const span = hasNeg ? (H - T - B) / 2 : H - T - B;
  const slot = (W - L - 10) / Math.max(1, values.length);
  const bw = Math.min(52, slot * 0.55);
  return (
    <figure className="acc-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        <line x1={L} x2={W - 10} y1={zero} y2={zero} className="acc-grid" />
        <text x={L - 8} y={T + 4} textAnchor="end" className="acc-axis">{short(max)}</text>
        <text x={L - 8} y={zero + 4} textAnchor="end" className="acc-axis">0</text>
        {values.map((v, i) => {
          const h = (Math.abs(v) / max) * span;
          const cx = L + slot * i + slot / 2;
          return (
            <g key={i}>
              <rect x={cx - bw / 2} y={v >= 0 ? zero - h : zero} width={bw} height={Math.max(2, h)} rx={6} className={v >= 0 ? "acc-bar" : "acc-bar neg"}><title>{`${labels[i]}: ${v.toLocaleString()}`}</title></rect>
              <text x={cx} y={H - 8} textAnchor="middle" className="acc-axis">{labels[i]}</text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

const DONUT = ["#a855f7", "#3b82f6", "#f97316", "#22c55e", "#eab308", "#06b6d4"];
export function Donut({ items, total, caption }: { items: { label: string; value: number }[]; total: React.ReactNode; caption: string }) {
  const sum = items.reduce((s, i) => s + i.value, 0) || 1;
  let acc = 0;
  const r = 70, c = 2 * Math.PI * r;
  return (
    <div className="acc-donut">
      <svg viewBox="0 0 180 180" role="img" aria-label={caption}>
        <circle cx={90} cy={90} r={r} fill="none" stroke="var(--border,#30323b)" strokeWidth={20} />
        {items.map((it, i) => {
          const len = (it.value / sum) * c;
          const el = <circle key={it.label} cx={90} cy={90} r={r} fill="none" stroke={DONUT[i % DONUT.length]} strokeWidth={20} strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-acc} transform="rotate(-90 90 90)"><title>{it.label}</title></circle>;
          acc += len;
          return el;
        })}
      </svg>
      <div className="acc-donut-center"><strong><bdi>{total}</bdi></strong><small>{caption}</small></div>
      <ul>
        {items.map((it, i) => (
          <li key={it.label}><i style={{ background: DONUT[i % DONUT.length] }} /><span>{it.label}</span><b>{Math.round((it.value / sum) * 100)}%</b></li>
        ))}
      </ul>
    </div>
  );
}

/** Ready-made questions for the finance assistant. They only prefill the question: the cost is
 *  shown there and nothing runs (or spends credits) until the user presses submit. */
const PROMPTS: Record<string, [string, string][]> = {
  overview: [["امسال کجا بیشتر از همه خرج کرده‌ام و کجا می‌توانم صرفه‌جویی کنم؟", "Where am I spending the most this year, and where can I save?"], ["سود خالص سه ماه اخیر را با هم مقایسه کن و علت تغییر را بگو.", "Compare net profit over the last three months and explain the change."], ["کدام مشتری‌ها بیشترین بدهی سررسیدگذشته را دارند؟", "Which customers owe the most overdue money?"]],
  journal: [["اسنادی که شرح ناقص یا مبلغ غیرعادی دارند را پیدا کن.", "Find journal entries with weak memos or unusual amounts."]],
  accounts: [["کدام حساب‌ها مانده غیرعادی دارند؟", "Which accounts have an unusual balance?"]],
  "ledger-setup": [["برای کسب‌وکار من چه حساب‌هایی در کدینگ کم است؟", "Which accounts is my chart of accounts missing for my business?"]],
  expenses: [["هزینه‌های تکراری یا غیرعادی این ماه را پیدا کن.", "Find duplicate or unusual expenses this month."], ["بزرگ‌ترین تأمین‌کننده‌های من چه کسانی هستند؟", "Who are my biggest suppliers?"]],
  bank: [["کدام تراکنش‌های بانکی هنوز با سند تطبیق نشده‌اند و احتمالاً مربوط به چیست؟", "Which bank transactions are unmatched and what are they likely for?"]],
  payroll: [["هزینهٔ حقوق ماه‌به‌ماه چطور تغییر کرده است؟", "How has payroll cost changed month to month?"]],
  "owner-statements": [["سود هر ملک را برای مالکش در این ماه خلاصه کن.", "Summarize each property's profit for its owner this month."], ["کدام ملک‌ها هزینهٔ نگهداری بالایی داشته‌اند؟", "Which properties had high maintenance costs?"]],
  budgets: [["کجا از بودجه جلو زده‌ام؟", "Where am I over budget?"]],
  tax: [["مالیات بر ارزش افزودهٔ این فصل حدوداً چقدر می‌شود؟", "Roughly how much VAT do I owe this quarter?"]],
  "close-period": [["قبل از بستن این دوره چه چیزهایی را باید بررسی کنم؟", "What should I check before closing this period?"]],
  automation: [["چه گزارشی را بهتر است هر هفته خودکار بگیرم؟", "Which report should I get automatically every week?"]],
};

export function AiShortcuts({ view, fa, assistantHref }: { view: string; fa: boolean; assistantHref: string }) {
  const prompts = PROMPTS[view] ?? PROMPTS.overview;
  if (view === "assistant") return null;
  return (
    <nav className="acc-ai-shortcuts" aria-label={fa ? "پرسش‌های آماده از دستیار مالی" : "Ready questions for the finance assistant"}>
      <span><Icon name="Sparkles" size={16} />{fa ? "از دستیار بپرس" : "Ask the assistant"}</span>
      {prompts.map(([a, b]) => (
        <Link key={b} href={`${assistantHref}&q=${encodeURIComponent(fa ? a : b)}`}>{fa ? a : b}</Link>
      ))}
    </nav>
  );
}
