"use client";
// Error boundary. Every way out is a full page load (plain <a>, location.assign/reload), never client-side
// navigation: the router state that just failed must not be reused, or "Back to home" lands here again.
import { useApp } from "@/components/providers";

export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  const { tl } = useApp();
  const ref = error?.digest ? error.digest.slice(0, 10) : "";
  const report = `/contact?topic=bug&page=${encodeURIComponent(typeof window === "undefined" ? "" : window.location.pathname + window.location.search)}${ref ? `&ref=${ref}` : ""}`;
  return (
    <main className="error-page" role="alert">
      <span aria-hidden="true">✦</span>
      <h1>{tl("این بار صفحه آماده نشد.", "This page could not be loaded.")}</h1>
      <p>{tl("معمولاً با یک بار تلاش دوباره درست می‌شود. اگر نشد، از اینجا به بخش دیگری بروید یا مشکل را گزارش کنید.", "Trying again usually fixes it. If not, go to another section or report the problem.")}</p>
      <div className="error-actions">
        <button className="btn primary" onClick={() => window.location.reload()}>{tl("دوباره امتحان کن", "Try again")}</button>
        <button className="btn" onClick={() => (window.history.length > 1 ? window.history.back() : window.location.assign("/home"))}>{tl("صفحهٔ قبلی", "Previous page")}</button>
        <a className="btn" href="/home">{tl("بازگشت به خانه", "Back to home")}</a>
        <a className="btn" href={report}>{tl("گزارش مشکل", "Report a problem")}</a>
      </div>
      {ref && <small className="muted" dir="ltr">ref: {ref}</small>}
    </main>
  );
}
