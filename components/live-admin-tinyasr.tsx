"use client";
/**
 * Admin → LLM Management: TinyASR On-Device Speech-to-Text (WASM) management panel.
 *
 * Shows real live status of all self-hosted WASM binaries and quantized INT4
 * model packs served from /tinyasr/ (Apache-2.0, $0 API cost, zero API key needed),
 * browser runtime capability checks, device Cache API inspection/clearing,
 * and direct links to live test & cloud fallback configuration.
 */
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import Link from "@/components/site-link";
import { useApp } from "./providers";
import { Button, Icon } from "./ui";
import { TINYASR_BASE, tinyAsrSupported } from "@/lib/tinyasr";

type Tx = [string, string, string, string];
type AssetRow = {
  path: string;
  role: Tx;
  kind: "WASM" | "VAD" | "LID" | "PAR" | "ASR";
  status: "idle" | "checking" | "ok" | "fail";
  http?: number;
  bytes?: number;
  latencyMs?: number;
};

const INITIAL_ASSETS: AssetRow[] = [
  { path: "tinyasr-relaxed.wasm", role: ["موتور اصلی WASM (Relaxed SIMD · سریع‌تر)", "Primary WASM engine (Relaxed SIMD)", "Primäre WASM-Engine (Relaxed SIMD)", "Birincil WASM motoru (Relaxed SIMD)"], kind: "WASM", status: "idle" },
  { path: "tinyasr.wasm", role: ["موتور سازگار WASM (SIMD128 · پشتیبان)", "Fallback WASM engine (SIMD128)", "Fallback-WASM-Engine (SIMD128)", "Yedek WASM motoru (SIMD128)"], kind: "WASM", status: "idle" },
  { path: "models/silero_vad.onnx.gz", role: ["تشخیص صدا و پایان صحبت (Silero VAD)", "Voice activity & end-of-turn (Silero VAD)", "Spracherkennung & End-of-Turn (Silero VAD)", "Ses algılama ve sıra sonu (Silero VAD)"], kind: "VAD", status: "idle" },
  { path: "models/tinylid.bin.gz", role: ["تشخیص خودکار ۷۸ زبان (TinyLID)", "78-language auto detection (TinyLID)", "78-Sprachen-Erkennung (TinyLID)", "78 dil otomatik algılama (TinyLID)"], kind: "LID", status: "idle" },
  { path: "models/tinypar.tpar.gz", role: ["پاراگراف‌بندی خودکار متن (TinyPAR)", "Auto paragraph splitting (TinyPAR)", "Automatische Absätze (TinyPAR)", "Otomatik paragraf bölme (TinyPAR)"], kind: "PAR", status: "idle" },
  { path: "models/fa.tzf.gz", role: ["مدل فارسی v2 (محاوره‌ای + نیم‌فاصله)", "Persian v2 (colloquial + ZWNJ)", "Persisch v2 (Umgangssprache + ZWNJ)", "Farsça v2 (günlük + ZWNJ)"], kind: "ASR", status: "idle" },
  { path: "models/en-fa.tzf.gz", role: ["مدل دوزبانه‌ی انگلیسی / فارسی", "English / Persian bilingual model", "Zweisprachig Englisch / Persisch", "İngilizce / Farsça çift dilli"], kind: "ASR", status: "idle" },
  { path: "models/tr-az.tzf.gz", role: ["مدل ترکی / آذربایجانی", "Turkish / Azerbaijani model", "Türkisch / Aserbaidschanisch", "Türkçe / Azerbaycanca"], kind: "ASR", status: "idle" },
  { path: "models/fr-de.tzf.gz", role: ["مدل آلمانی / فرانسوی", "German / French model", "Deutsch / Französisch", "Almanca / Fransızca"], kind: "ASR", status: "idle" },
  { path: "models/ar.tzf.gz", role: ["مدل عربی (معیار + ۱۱ لهجه)", "Arabic (MSA + 11 dialects)", "Arabisch (MSA + 11 Dialekte)", "Arapça (MSA + 11 lehçe)"], kind: "ASR", status: "idle" },
];

const CACHE_NAME = "aifekr-tinyasr-v1";

export function TinyAsrAdminPanel() {
  const { n, locale } = useApp();
  const i = { fa: 0, en: 1, de: 2, tr: 3 }[locale] ?? 1;
  const tx = (c: Tx) => c[i];

  const [assets, setAssets] = useState<AssetRow[]>(INITIAL_ASSETS);
  const [checking, setChecking] = useState(false);
  const [cachedCount, setCachedCount] = useState<number | null>(null);
  const [caps, setCaps] = useState({ wasm: false, stream: false, worker: false, cache: false });

  const refreshCacheCount = useCallback(async () => {
    if (typeof caches === "undefined") return setCachedCount(null);
    try {
      const cache = await caches.open(CACHE_NAME);
      const keys = await cache.keys();
      setCachedCount(keys.length);
    } catch {
      setCachedCount(null);
    }
  }, []);

  const checkAll = useCallback(async () => {
    setChecking(true);
    setAssets((prev) => prev.map((a) => ({ ...a, status: "checking" })));
    const next = await Promise.all(
      INITIAL_ASSETS.map(async (a): Promise<AssetRow> => {
        const t0 = performance.now();
        try {
          const r = await fetch(`${TINYASR_BASE}/${a.path}`, { method: "HEAD", cache: "no-store" });
          const ms = Math.round(performance.now() - t0);
          const bytes = Number(r.headers.get("content-length")) || undefined;
          return { ...a, status: r.ok ? "ok" : "fail", http: r.status, bytes, latencyMs: ms };
        } catch {
          return { ...a, status: "fail", latencyMs: Math.round(performance.now() - t0) };
        }
      }),
    );
    setAssets(next);
    setChecking(false);
  }, []);

  useEffect(() => {
    setCaps({
      wasm: typeof WebAssembly === "object",
      stream: typeof DecompressionStream !== "undefined",
      worker: typeof Worker !== "undefined",
      cache: typeof caches !== "undefined",
    });
    void refreshCacheCount();
    void checkAll();
  }, [checkAll, refreshCacheCount]);

  async function clearCache() {
    if (typeof caches === "undefined") return;
    await caches.delete(CACHE_NAME).catch(() => false);
    toast.success(tx(["کش مدل‌های TinyASR در این مرورگر پاک شد", "TinyASR cache cleared in this browser", "TinyASR-Cache gelöscht", "TinyASR önbelleği temizlendi"]));
    void refreshCacheCount();
  }

  const okCount = assets.filter((a) => a.status === "ok").length;
  const failCount = assets.filter((a) => a.status === "fail").length;
  const totalMb = assets.reduce((sum, a) => sum + (a.bytes || 0), 0) / (1024 * 1024);
  const fullUrl = typeof window !== "undefined" ? `${window.location.origin}${TINYASR_BASE}/` : `https://aifekr.com${TINYASR_BASE}/`;

  return (
    <section className="llm-dynamic" aria-label="TinyASR Speech-to-Text">
      <div className="row-between">
        <h3>{tx(["موتور تبدیل صدا به متن (TinyASR · Self-Hosted API)", "Speech-to-Text Engine (TinyASR · Self-Hosted)", "Sprache-zu-Text-Engine (TinyASR)", "Sesten Metne Motoru (TinyASR)"])}</h3>
      </div>
      <article className="panel llm-provider">
        <div className="row-between llm-provider-head">
          <div>
            <div className="llm-tags">
              <strong>TinyASR WebAssembly (INT4 Zipformer)</strong>
              <span className="badge green">Apache-2.0</span>
              <span className="badge green">{tx(["هزینه API: صفر ($0)", "$0 API cost", "$0 API-Kosten", "$0 API maliyeti"])}</span>
              <span className={"badge " + (checking ? "" : failCount > 0 ? "red" : "green")} role="status">
                {checking
                  ? tx(["در حال بررسی…", "Checking…", "Prüfe…", "Kontrol ediliyor…"])
                  : `${n(okCount)}/${n(assets.length)} ${tx(["سالم", "healthy", "OK", "sağlıklı"])}`}
              </span>
            </div>
            <small><bdi dir="ltr">{fullUrl}</bdi> · {totalMb > 0 ? `${totalMb.toFixed(1)} MB` : "—"}</small>
          </div>
          <div className="domain-actions">
            <Button disabled={checking} onClick={() => void checkAll()}>
              <Icon name="RefreshCw" size={14} className={checking ? "spin" : ""} />
              {tx(["بررسی سلامت همهٔ مدل‌ها", "Check all models", "Alle Modelle prüfen", "Tüm modelleri kontrol et"])}
            </Button>
            <Button onClick={() => { void navigator.clipboard.writeText(fullUrl); toast.success(tx(["آدرس کپی شد", "Endpoint copied", "URL kopiert", "Adres kopyalandı"])); }}>
              <Icon name="Copy" size={14} />
              {tx(["کپی آدرس", "Copy URL", "URL kopieren", "URL kopyala"])}
            </Button>
            <Button disabled={!caps.cache || cachedCount === 0} onClick={() => void clearCache()}>
              <Icon name="Trash2" size={14} />
              {tx(["پاکسازی کش", "Clear cache", "Cache leeren", "Önbelleği temizle"])}{cachedCount != null ? ` (${n(cachedCount)})` : ""}
            </Button>
            <Link className="btn primary" href="/voice?mode=stt">
              <Icon name="Mic" size={14} />
              {tx(["تست استودیوی صدا به متن", "Open STT Studio", "STT-Studio öffnen", "STT Stüdyoyu aç"])}
            </Link>
          </div>
        </div>

        <dl className="llm-facts">
          <div>
            <dt>{tx(["کلید API", "API key", "API-Schlüssel", "API anahtarı"])}</dt>
            <dd><span className="badge green">{tx(["بدون نیاز به کلید (Self-Hosted)", "No key required (Self-Hosted)", "Kein Schlüssel nötig", "Anahtar gerekmez"])}</span></dd>
          </div>
          <div>
            <dt>{tx(["پردازش و رم سرور", "Server RAM / CPU", "Server-RAM / CPU", "Sunucu RAM / CPU"])}</dt>
            <dd>{tx(["۰ مگابایت روی Node (اجرا در مرورگر کاربر)", "0 MB on Node (runs in browser WASM)", "0 MB auf Node (Browser-WASM)", "Node üzerinde 0 MB (tarayıcıda çalışır)"])}</dd>
          </div>
          <div>
            <dt>{tx(["پشتیبانی این مرورگر", "Current browser", "Aktueller Browser", "Bu tarayıcı"])}</dt>
            <dd>
              {tinyAsrSupported() ? (
                <span className="ok">{tx(["آماده (WASM + Stream + Worker)", "Ready (WASM + Stream + Worker)", "Bereit", "Hazır"])}</span>
              ) : (
                <span className="fail">{tx(["ناقص (Fallback مرورگر)", "Partial (browser fallback)", "Eingeschränkt", "Kısıtlı"])}</span>
              )}
              <small style={{ marginInlineStart: 8 }}>
                {caps.cache ? `Cache API ✓` : "Cache API —"}
              </small>
            </dd>
          </div>
          <div>
            <dt>{tx(["بخش‌های متصل", "Wired modules", "Verbundene Module", "Bağlı modüller"])}</dt>
            <dd><bdi dir="ltr">/home · /chat · /voice · /voice-studio · /student · /accounting</bdi></dd>
          </div>
        </dl>

        <p className="fine-print llm-privacy">
          <Icon name="ShieldCheck" size={14} />{" "}
          {tx(
            ["صدا از دستگاه کاربر خارج نمی‌شود و بدون هزینه API پردازش می‌شود. برای فایل‌های سمت سرور یا مدل‌های ابری STT (مثل Whisper یا ارائه‌دهنده‌های OpenAI-compatible)، از بخش «سرویس‌دهنده‌های سفارشی» یا تنظیمات Voice Studio استفاده کنید.",
             "Audio stays on the user's device at $0 inference cost. For server-side or cloud STT fallback (e.g., Whisper / OpenAI-compatible endpoints), configure Custom Providers above or Voice Studio Admin.",
             "Audio verlässt das Gerät nicht ($0 Kosten). Für Cloud-STT-Fallback oben unter Benutzerdefinierte Anbieter oder Voice Studio Admin konfigurieren.",
             "Ses kullanıcı cihazından çıkmaz ($0 maliyet). Bulut STT yedeği için yukarıdaki Özel Sağlayıcılar veya Voice Studio yönetimini kullanın."],
          )}
        </p>

        <details className="llm-settings" open>
          <summary>{tx(["فهرست فایل‌های WASM و مدل‌های میزبانی‌شده (۱۰ فایل)", "Self-hosted WASM & model packs (10 files)", "Gehostete WASM- & Modelldateien (10)", "Barındırılan WASM ve model dosyaları (10)"])}</summary>
          <div style={{ overflowX: "auto", marginTop: 10 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{tx(["فایل", "File", "Datei", "Dosya"])}</th>
                  <th>{tx(["نوع", "Type", "Typ", "Tür"])}</th>
                  <th>{tx(["کاربرد", "Purpose", "Zweck", "Amaç"])}</th>
                  <th>{tx(["حجم", "Size", "Größe", "Boyut"])}</th>
                  <th>{tx(["تأخیر", "Latency", "Latenz", "Gecikme"])}</th>
                  <th>{tx(["وضعیت", "Status", "Status", "Durum"])}</th>
                </tr>
              </thead>
              <tbody>
                {assets.map((a) => (
                  <tr key={a.path}>
                    <td><code dir="ltr">{a.path}</code></td>
                    <td><span className="badge">{a.kind}</span></td>
                    <td>{tx(a.role)}</td>
                    <td dir="ltr">{a.bytes ? `${(a.bytes / (1024 * 1024)).toFixed(2)} MB` : "—"}</td>
                    <td dir="ltr">{a.latencyMs != null ? `${a.latencyMs} ms` : "—"}</td>
                    <td>
                      <span className={"badge " + (a.status === "ok" ? "green" : a.status === "fail" ? "red" : "")}>
                        {a.status === "ok" ? `HTTP ${a.http ?? 200}` : a.status === "fail" ? (a.http ? `HTTP ${a.http}` : tx(["خطا", "Error", "Fehler", "Hata"])) : "…"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="domain-actions" style={{ marginTop: 10 }}>
            <Link className="btn" href="/admin/voice-studio">{tx(["مدیریت استودیو صدا (TTS)", "Voice Studio Admin", "Voice-Studio-Admin", "Ses Stüdyosu Yönetimi"])}</Link>
            <a className="btn" href="https://github.com/dkaraush/tinyasr" target="_blank" rel="noopener noreferrer">GitHub: dkaraush/tinyasr</a>
            <a className="btn" href="https://huggingface.co/TelegramMessenger/TinyASR" target="_blank" rel="noopener noreferrer">Hugging Face Models</a>
          </div>
        </details>
      </article>
    </section>
  );
}
