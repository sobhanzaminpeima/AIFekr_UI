"use client";
// Shared pieces for the V2 workspace pages (Accounting, Academy, SEO…), in the
// locked reference style. They only display what they are given: no invented
// figures; an empty state when there is no data.
import { createContext, useContext, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/site-link";
import { ArrowUpRight, Send, Sparkles } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useApp } from "./providers";

/** True inside the Command Center frame (V2 design is on for this account). */
export const V2Context = createContext(false);
export const useV2 = () => useContext(V2Context);

export function V2Hero({ icon: Icon, title, subtitle, children }: { icon: LucideIcon; title: string; subtitle: string; children?: React.ReactNode }) {
  return (
    <header className="v2-hero">
      <div className="v2-hero-text">
        <h1><span className="v2-hero-icon" aria-hidden="true"><Icon size={26} /></span>{title}</h1>
        <p>{subtitle}</p>
      </div>
      <div className="v2-hero-orb" aria-hidden="true"><i /><Icon size={56} strokeWidth={1.4} /></div>
      {children}
    </header>
  );
}

export function V2Card({ icon: Icon, title, action, className = "", children }: { icon?: LucideIcon; title: string; action?: { href: string; label: string }; className?: string; children: React.ReactNode }) {
  return (
    <section className={`v2-card ${className}`}>
      <header>
        <h2>{Icon && <Icon size={19} aria-hidden="true" />}{title}</h2>
        {action && <Link href={action.href} className="v2-link">{action.label}<ArrowUpRight size={14} aria-hidden="true" /></Link>}
      </header>
      {children}
    </section>
  );
}

export function V2Kpi({ icon: Icon, label, value, unit, delta, tone = "orange" }: { icon: LucideIcon; label: string; value: string; unit?: string; delta?: { text: string; good: boolean } | null; tone?: "orange" | "green" | "red" | "blue" | "violet" }) {
  return (
    <div className={`v2-kpi tone-${tone}`}>
      <span className="v2-kpi-head"><b>{label}</b><Icon size={22} aria-hidden="true" /></span>
      <strong>{value}{unit && <small>{unit}</small>}</strong>
      {delta && <em className={delta.good ? "up" : "down"}>{delta.text}</em>}
    </div>
  );
}

/** Two-series area chart (e.g. revenue vs expense). Values are drawn as given. */
export function V2Area({ labels, a, b, aLabel, bLabel, format }: { labels: string[]; a: number[]; b?: number[]; aLabel: string; bLabel?: string; format: (n: number) => string }) {
  const W = 640, H = 220, P = 8;
  const all = [...a, ...(b ?? [])];
  const max = Math.max(1, ...all), min = Math.min(0, ...all);
  const x = (i: number) => (labels.length < 2 ? W / 2 : P + (i * (W - 2 * P)) / (labels.length - 1));
  const y = (v: number) => H - P - ((v - min) / (max - min || 1)) * (H - 2 * P);
  const line = (s: number[]) => s.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = (s: number[]) => `${line(s)} L${x(s.length - 1)},${H - P} L${x(0)},${H - P} Z`;
  const { tl } = useApp();
  return (
    <figure className="v2-area">
      <figcaption className="v2-legend"><span className="a">{aLabel}</span>{bLabel && <span className="b">{bLabel}</span>}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tl(`نمودار ${aLabel}`, `${aLabel} chart`)} preserveAspectRatio="none">
        <defs>
          <linearGradient id="v2a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff8a32" stopOpacity=".55" /><stop offset="1" stopColor="#ff6b00" stopOpacity="0" /></linearGradient>
          <linearGradient id="v2b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3ddc84" stopOpacity=".35" /><stop offset="1" stopColor="#3ddc84" stopOpacity="0" /></linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={P} x2={W - P} y1={H * f} y2={H * f} className="grid" />)}
        <path d={area(a)} fill="url(#v2a)" />
        <path d={line(a)} className="la" />
        {b && <><path d={area(b)} fill="url(#v2b)" /><path d={line(b)} className="lb" /></>}
      </svg>
      <div className="v2-axis">{labels.map((l, i) => <span key={i} data-hide={i % Math.ceil(labels.length / 7) !== 0 && i !== labels.length - 1 ? "" : undefined} title={`${aLabel}: ${format(a[i])}${b ? ` · ${bLabel}: ${format(b[i])}` : ""}`}>{l}</span>)}</div>
    </figure>
  );
}

export function V2Ring({ value, label, sub, tone = "orange" }: { value: number | null; label: string; sub?: string; tone?: "orange" | "green" }) {
  const r = 52, c = 2 * Math.PI * r, v = value == null ? 0 : Math.max(0, Math.min(1, value));
  return (
    <div className={`v2-ring tone-${tone}`}>
      <svg viewBox="0 0 128 128" aria-hidden="true"><circle cx="64" cy="64" r={r} className="track" /><circle cx="64" cy="64" r={r} className="bar" strokeDasharray={`${c * v} ${c}`} /></svg>
      <span><b>{label}</b>{sub && <small>{sub}</small>}</span>
    </div>
  );
}

export function V2Quick({ items }: { items: { href: string; icon: LucideIcon; title: string; body: string; primary?: boolean }[] }) {
  return (
    <ul className="v2-quick">
      {items.map((q) => (
        <li key={q.href + q.title}><Link href={q.href} className={q.primary ? "primary" : ""}><q.icon size={26} aria-hidden="true" /><b>{q.title}</b><small>{q.body}</small></Link></li>
      ))}
    </ul>
  );
}

/** Composer that hands the question to the module's real assistant page (?q= prefill; cost shown there before anything runs). */
export function V2Ask({ to, param = "q", placeholder, suggestions = [] }: { to: string; param?: string; placeholder: string; suggestions?: string[] }) {
  const router = useRouter();
  const { tl } = useApp();
  const [q, setQ] = useState("");
  const go = (text: string) => { const t = text.trim(); if (t) router.push(`${to}${to.includes("?") ? "&" : "?"}${param}=${encodeURIComponent(t.slice(0, 1000))}`); };
  return (
    <div className="v2-ask">
      <form onSubmit={(e) => { e.preventDefault(); go(q); }}>
        <Sparkles size={18} aria-hidden="true" className="v2-ask-spark" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
        <button type="submit" className="v2-send" disabled={!q.trim()} aria-label={tl("ارسال", "Send")}><Send size={18} aria-hidden="true" /></button>
      </form>
      {suggestions.length > 0 && <div className="v2-ask-chips">{suggestions.map((s) => <button type="button" key={s} onClick={() => go(s)}>{s}</button>)}</div>}
    </div>
  );
}

export function V2Empty({ text, action }: { text: string; action?: { href: string; label: string } }) {
  return <div className="v2-empty"><p>{text}</p>{action && <Link href={action.href} className="v2-btn">{action.label}</Link>}</div>;
}
