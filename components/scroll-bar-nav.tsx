"use client";
// One-line section menus (CRM, Accounting) are wider than the page. Touch can swipe them; a mouse
// needs something to press, so an arrow shows on each side that still has hidden sections.
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useApp } from "./providers";

/** Distance from the first section and the furthest it can go; scrollLeft is negative in RTL. */
const position = (bar: HTMLElement) => ({ at: Math.abs(bar.scrollLeft), max: bar.scrollWidth - bar.clientWidth });

/** Turns the wheel into a sideways scroll while the menu can still move that way; at the end the page scrolls as usual. */
export function wheelToSide(bar: HTMLElement, e: WheelEvent) {
  if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
  const { at, max } = position(bar);
  if (max < 4 || (e.deltaY > 0 ? at >= max - 2 : at <= 2)) return;
  e.preventDefault();
  const px = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
  bar.scrollLeft += getComputedStyle(bar).direction === "rtl" ? -px : px;
}

export function ScrollBarNav({ children }: { children: React.ReactNode }) {
  const { tl } = useApp();
  const wrap = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ start: false, end: false });
  const bar = () => wrap.current?.querySelector<HTMLElement>(".suite-sidebar") ?? null;
  useEffect(() => {
    const el = bar();
    if (!el) return;
    const update = () => {
      const { at, max } = position(el);
      const start = at > 12, end = at < max - 12; // less than that is only the padding
      setMore((m) => (m.start === start && m.end === end ? m : { start, end }));
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const size = new ResizeObserver(update);
    size.observe(el);
    for (const child of el.children) size.observe(child);
    return () => { el.removeEventListener("scroll", update); size.disconnect(); };
  }, []);
  const go = (sign: 1 | -1) => {
    const el = bar();
    if (!el) return;
    const rtl = getComputedStyle(el).direction === "rtl" ? -1 : 1;
    el.scrollBy({ left: sign * rtl * el.clientWidth * 0.7, behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" });
  };
  return (
    <div className="suite-nav-wrap" ref={wrap} data-more-start={more.start || undefined} data-more-end={more.end || undefined}>
      {children}
      {more.start && <button type="button" className="suite-nav-arrow is-start" aria-label={tl("بخش‌های قبلی", "Previous sections")} onClick={() => go(-1)}><ChevronLeft size={20} aria-hidden="true" /></button>}
      {more.end && <button type="button" className="suite-nav-arrow is-end" aria-label={tl("بخش‌های بعدی", "More sections")} onClick={() => go(1)}><ChevronRight size={20} aria-hidden="true" /></button>}
    </div>
  );
}
