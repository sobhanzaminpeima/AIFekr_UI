"use client";
// Post (1080×1080) and story (1080×1920) visual: the generated photo with the brand's text laid over it
// in the browser. Text is drawn here, not by the image model, so Persian stays correct. The download is
// a PNG made on this device; nothing is uploaded.
import { useEffect, useRef, useState } from "react";
import { Download, ImagePlus, Type } from "lucide-react";
import { useApp } from "./providers";

type Kind = "post" | "story";
const SIZE: Record<Kind, [number, number]> = { post: [1080, 1080], story: [1080, 1920] };

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const words = text.split(/\s+/).filter(Boolean); const lines: string[] = []; let line = "";
  for (const w of words) { const next = line ? `${line} ${w}` : w; if (ctx.measureText(next).width > max && line) { lines.push(line); line = w; } else line = next; }
  if (line) lines.push(line);
  return lines;
}

/** Draws the image (cover-fit), a dark gradient, the headline and the brand line. */
async function draw(canvas: HTMLCanvasElement, kind: Kind, url: string, headline: string, brand: string, rtl: boolean) {
  const [w, h] = SIZE[kind]; canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const img = new Image(); img.crossOrigin = "anonymous";
  await new Promise<void>((ok, fail) => { img.onload = () => ok(); img.onerror = () => fail(new Error("image")); img.src = url; });
  const s = Math.max(w / img.width, h / img.height);
  ctx.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s);
  if (!headline.trim()) return;
  const g = ctx.createLinearGradient(0, h * 0.45, 0, h); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.82)");
  ctx.fillStyle = g; ctx.fillRect(0, h * 0.45, w, h * 0.55);
  await document.fonts?.ready;
  const font = getComputedStyle(document.body).fontFamily || "sans-serif";
  const size = kind === "story" ? 68 : 58;
  ctx.font = `800 ${size}px ${font}`; ctx.fillStyle = "#fff"; ctx.direction = rtl ? "rtl" : "ltr"; ctx.textAlign = rtl ? "right" : "left";
  const pad = 72, x = rtl ? w - pad : pad;
  const lines = wrap(ctx, headline.trim(), w - pad * 2).slice(0, kind === "story" ? 6 : 4);
  const bottom = h - (kind === "story" ? 260 : 130);
  lines.forEach((l, i) => ctx.fillText(l, x, bottom - (lines.length - 1 - i) * size * 1.35));
  if (brand.trim()) {
    ctx.font = `600 32px ${font}`; ctx.fillStyle = "#ffb26b";
    ctx.fillText(brand.trim(), x, bottom + 70);
  }
}

export function SocialVisual({ kind, url, text, brand, busy, cost, onGenerate }: {
  kind: Kind; url?: string; text: string; brand: string; busy: boolean; cost: number | null; onGenerate: () => void;
}) {
  const { fa, n } = useApp();
  const t = (a: string, b: string) => (fa ? a : b);
  const firstLine = text.split(/\n/).map((l) => l.trim()).find((l) => l.length > 6)?.replace(/[#*]/g, "").slice(0, 120) ?? "";
  const [headline, setHeadline] = useState(firstLine);
  const [failed, setFailed] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (!headline && firstLine) setHeadline(firstLine); }, [firstLine]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!url || !canvas.current) return;
    setFailed(false);
    draw(canvas.current, kind, url, headline, brand, fa).catch(() => setFailed(true));
  }, [url, headline, brand, kind, fa]);

  function download() {
    try {
      const a = document.createElement("a");
      a.href = canvas.current!.toDataURL("image/png"); a.download = `${kind}-${Date.now()}.png`; a.click();
    } catch { setFailed(true); }
  }

  return (
    <div className={`v2-sv v2-sv-${kind}`}>
      {url ? <canvas ref={canvas} aria-label={kind === "story" ? t("پیش‌نمایش استوری", "Story preview") : t("پیش‌نمایش پست", "Post preview")} />
        : <div className="v2-sv-empty"><ImagePlus size={28} /><span>{kind === "story" ? t("تصویر عمودی ۹:۱۶ برای استوری", "9:16 image for the story") : t("تصویر مربعی برای پست", "Square image for the post")}</span></div>}
      {url && <label className="v2-sv-head"><Type size={14} />{t("متن روی تصویر", "Text on image")}<input value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder={t("خالی = بدون متن", "Empty = no text")} /></label>}
      {failed && <p className="v2-sv-warn">{t("پیش‌نمایش ساخته نشد؛ می‌توانید خود تصویر را باز کنید.", "Preview failed; you can open the image itself.")} {url && <a href={url} target="_blank" rel="noreferrer">{t("باز کردن تصویر", "Open image")}</a>}</p>}
      <div className="v2-cs-actions">
        <span className="v2-cs-cost">{cost === null ? t("هزینهٔ تصویر طبق تعرفه", "Image at the standard rate") : t(`هزینهٔ تصویر: ${n(cost)} کردیت`, `Image: ${n(cost)} credits`)}</span>
        <button className="btn" disabled={busy} onClick={onGenerate}><ImagePlus size={16} />{busy ? t("در حال ساخت تصویر…", "Making the image…") : url ? t("تصویر دیگر", "Another image") : t("ساخت تصویر", "Make the image")}</button>
        {url && !failed && <button className="btn" onClick={download}><Download size={16} />{t("دانلود PNG", "Download PNG")}</button>}
      </div>
    </div>
  );
}
