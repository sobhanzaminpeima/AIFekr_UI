"use client";
/**
 * Reusable TinyASR On-Device Studio + Inline Mic Button (`TinyMicButton`).
 *
 * - $0 API cost · runs locally in WebAssembly · cached in browser Cache API.
 * - Live streaming mic with Silero VAD, End-of-Turn & TinyLID auto language ID.
 * - Audio/video file transcription with clickable word timestamps & SRT/VTT/TXT/JSON export.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useApp } from "./providers";
import { Button, Icon } from "./ui";
import {
  decodeAudioFileTo16k,
  downloadTextFile,
  encodeWavBlob,
  openTinyMic,
  TINY_LANG_NAMES,
  TINY_LANG_OPTIONS,
  tinyAsr,
  tinyAsrSupported,
  wordsToJson,
  wordsToPlainText,
  wordsToSrt,
  wordsToVtt,
  type DownloadProgress,
  type MicHandle,
  type TinyWord,
} from "@/lib/tinyasr";

/**
 * Compact hook for inline mic dictation in chat composers (/home CommandCenter, /chat, Accounting).
 * Streams live ZWNJ-preserving Persian / English / Turkish / German / Arabic directly into `onText`.
 */
export function useTinyMic(uiLang: string) {
  const [listening, setListening] = useState(false);
  const [loadingText, setLoadingText] = useState("");
  const micRef = useRef<MicHandle | null>(null);
  const committedRef = useRef<TinyWord[]>([]);
  const openRef = useRef<TinyWord[]>([]);
  const tailRef = useRef<TinyWord[]>([]);
  const onTextRef = useRef<((text: string) => void) | null>(null);
  const baseTextRef = useRef("");

  const emit = useCallback(() => {
    const spoken = wordsToPlainText([...committedRef.current, ...openRef.current, ...tailRef.current]);
    if (!onTextRef.current) return;
    const prefix = baseTextRef.current ? baseTextRef.current.trimEnd() + " " : "";
    onTextRef.current(prefix + spoken);
  }, []);

  const stop = useCallback(() => {
    if (micRef.current) {
      micRef.current.stop();
      micRef.current = null;
    }
    tinyAsr.stopStream();
    setListening(false);
    setLoadingText("");
  }, []);

  useEffect(() => () => {
    if (micRef.current) {
      micRef.current.stop();
      tinyAsr.stopStream();
    }
  }, []);

  const toggle = useCallback(
    async (onText: (text: string) => void, initialText = "", langOpt?: string): Promise<boolean> => {
      if (listening) {
        stop();
        return true;
      }
      if (!tinyAsrSupported()) return false;
      onTextRef.current = onText;
      baseTextRef.current = initialText;
      committedRef.current = [];
      openRef.current = [];
      tailRef.current = [];

      const fa = uiLang === "fa";
      const pick = tinyAsr.resolveLang(langOpt || (uiLang === "en" ? "en" : uiLang === "tr" ? "tr" : uiLang === "de" ? "de" : "fa"), uiLang);
      try {
        tinyAsr.setListener({
          onEvents: (ev, reset) => {
            if (reset) {
              committedRef.current = [];
              openRef.current = [];
              tailRef.current = [];
            }
            for (const e of ev) {
              if (e.type === "commit") {
                committedRef.current.push(...e.words);
                openRef.current = [];
                tailRef.current = [];
              } else if (e.type === "replace") {
                committedRef.current = [...e.words];
                openRef.current = [];
                tailRef.current = [];
              } else if (e.type === "partial") {
                openRef.current = e.open;
                tailRef.current = e.tail;
              }
            }
            emit();
          },
          onError: (msg) => {
            toast.error(msg);
            stop();
          },
        });
        await tinyAsr.ensureModel(pick.file, (p) => {
          const pct = p.total ? Math.round((p.loaded / p.total) * 100) : 0;
          setLoadingText(
            p.phase === "download"
              ? fa ? `دانلود مدل صدا (${pct}%)…` : `Downloading voice model (${pct}%)…`
              : fa ? "آماده‌سازی موتور صوتی…" : "Loading voice engine…",
          );
        });
        setLoadingText("");
        tinyAsr.startStream(pick.file, pick.lang);
        const handle = await openTinyMic((chunk) => tinyAsr.pushAudio(chunk));
        micRef.current = handle;
        setListening(true);
        return true;
      } catch (err) {
        setLoadingText("");
        stop();
        const msg = err instanceof Error ? err.message : String(err);
        toast.error(fa ? `خطای میکروفون / موتور صوتی: ${msg}` : `Voice error: ${msg}`);
        return true; // handled (don't fall back on mic permission denied)
      }
    },
    [emit, listening, stop, uiLang],
  );

  return { listening, loadingText, toggle, stop };
}

/**
 * Full-featured TinyASR On-Device Studio:
 * Live Streaming Mic + Audio/Video Upload + TinyLID Auto-Detect + Clickable Timestamps + SRT/VTT/TXT/JSON Export.
 */
export function TinyAsrStudio({
  compact = false,
  onUseText,
  useTextLabel,
}: {
  compact?: boolean;
  onUseText?: (text: string, words: TinyWord[]) => void;
  useTextLabel?: string;
}) {
  const { fa, locale } = useApp();
  const tl = (f: string, e: string) => (fa ? f : e);

  const [langOpt, setLangOpt] = useState<string>(locale === "fa" ? "fa" : locale === "en" ? "en" : locale === "tr" ? "tr" : locale === "de" ? "de" : "auto");
  const [status, setStatus] = useState<string>("");
  const [dl, setDl] = useState<DownloadProgress | null>(null);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [detected, setDetected] = useState<string>("");

  const [words, setWords] = useState<TinyWord[]>([]);
  const [openW, setOpenW] = useState<TinyWord[]>([]);
  const [tailW, setTailW] = useState<TinyWord[]>([]);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioIsVideo, setAudioIsVideo] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [fileName, setFileName] = useState("aifekr-transcript");

  const micRef = useRef<MicHandle | null>(null);
  const recChunksRef = useRef<Float32Array[]>([]);
  const recConfirmedRef = useRef(false);
  const recLidStepRef = useRef(0);
  const recLidBusyRef = useRef(false);
  const recLangRef = useRef<string>("fa");
  const recFileRef = useRef<string>("fa.tzf");
  const playerRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const committedRef = useRef<TinyWord[]>([]);
  const fullPlainText = wordsToPlainText([...words, ...openW, ...tailW]);
  const hasOutput = words.length > 0 || openW.length > 0 || tailW.length > 0;

  const setLocalAudio = (url: string | null, isVideo = false) => {
    setAudioUrl((prev) => {
      if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return url;
    });
    setAudioIsVideo(isVideo);
  };

  useEffect(() => () => {
    if (micRef.current) {
      micRef.current.stop();
      tinyAsr.stopStream();
    }
    if (audioUrl && audioUrl.startsWith("blob:")) URL.revokeObjectURL(audioUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const attachListener = useCallback(() => {
    tinyAsr.setListener({
      onEvents: (ev, reset) => {
        if (reset) {
          committedRef.current = [];
          setWords([]);
          setOpenW([]);
          setTailW([]);
        }
        let changedCommitted = false;
        for (const e of ev) {
          if (e.type === "commit") {
            committedRef.current = [...committedRef.current, ...e.words];
            changedCommitted = true;
            setOpenW([]);
            setTailW([]);
          } else if (e.type === "replace") {
            committedRef.current = [...e.words];
            changedCommitted = true;
            setOpenW([]);
            setTailW([]);
          } else if (e.type === "partial") {
            setOpenW(e.open);
            setTailW(e.tail);
          }
        }
        if (changedCommitted) setWords([...committedRef.current]);
      },
      onProgress: (done, lang) => {
        setProgress(done);
        if (lang) setDetected(TINY_LANG_NAMES[lang] || lang);
      },
      onFileDone: (rtf, lang) => {
        setProgress(null);
        setBusy(false);
        const speed = rtf > 0 ? (1 / rtf).toFixed(1) : "—";
        const lName = TINY_LANG_NAMES[lang] || lang;
        setDetected(lName);
        setStatus(
          fa
            ? `انجام شد (${lName}) · ${speed}× سریع‌تر از ریل‌تایم · برای پخش از هر کلمه روی آن کلیک کنید.`
            : `Done (${lName}) · ${speed}× faster than realtime · Click any word to jump playback.`,
        );
      },
      onError: (msg) => {
        setBusy(false);
        setProgress(null);
        setDl(null);
        setStatus(fa ? `خطا: ${msg}` : `Error: ${msg}`);
        toast.error(msg);
      },
    });
  }, [fa]);

  async function maybeAutoDetectLive() {
    if (recConfirmedRef.current || recLidBusyRef.current) return;
    const checks = tinyAsr.lidChecks();
    if (recLidStepRef.current >= checks.length) return;
    const [sec, minP] = checks[recLidStepRef.current];
    const totalLen = recChunksRef.current.reduce((a, c) => a + c.length, 0);
    if (totalLen < sec * 16000) return;

    recLidBusyRef.current = true;
    const merged = new Float32Array(totalLen);
    let pos = 0;
    for (const c of recChunksRef.current) {
      merged.set(c, pos);
      pos += c.length;
    }
    try {
      const r = await tinyAsr.detectLanguage(merged, sec, minP);
      if (r) {
        recLidStepRef.current += 1;
        if (r.sure) {
          const m = tinyAsr.pickLidModel(r);
          if (m) {
            recConfirmedRef.current = true;
            setDetected(`${TINY_LANG_NAMES[m.detected] || m.detected} (${Math.round(m.p * 100)}%)`);
            if (m.file !== recFileRef.current || m.lang !== recLangRef.current) {
              setStatus(fa ? `تغییر خودکار زبان به ${TINY_LANG_NAMES[m.detected] || m.detected}…` : `Switching to ${TINY_LANG_NAMES[m.detected] || m.detected}…`);
              await tinyAsr.ensureModel(m.file, (p) => setDl(p));
              setDl(null);
              recFileRef.current = m.file;
              recLangRef.current = m.lang;
              tinyAsr.replayStream(m.file, m.lang, recChunksRef.current, !micRef.current);
            }
          }
        }
      }
    } finally {
      recLidBusyRef.current = false;
    }
  }

  async function toggleMic() {
    if (recording) {
      micRef.current?.stop();
      micRef.current = null;
      setRecording(false);
      tinyAsr.stopStream();
      if (recChunksRef.current.length) {
        const wav = encodeWavBlob(recChunksRef.current, 16000);
        setLocalAudio(URL.createObjectURL(wav), false);
      }
      setStatus(fa ? "ضبط متوقف شد. برای پخش از هر کلمه روی آن کلیک کنید." : "Stopped. Click any word to play from it.");
      return;
    }
    if (!tinyAsrSupported()) {
      return void toast.error(fa ? "مرورگر شما از WebAssembly / DecompressionStream پشتیبانی نمی‌کند." : "Your browser does not support on-device WebAssembly ASR.");
    }
    attachListener();
    setBusy(true);
    setDetected("");
    committedRef.current = [];
    setWords([]);
    setOpenW([]);
    setTailW([]);
    setFileName(`aifekr-voice-${new Date().toISOString().slice(0, 10)}`);
    recChunksRef.current = [];
    recConfirmedRef.current = false;
    recLidStepRef.current = 0;

    const pick = tinyAsr.resolveLang(langOpt, locale);
    recFileRef.current = pick.file;
    recLangRef.current = pick.lang;

    try {
      setStatus(fa ? "در حال آماده‌سازی مدل روی دستگاه شما…" : "Preparing on-device model…");
      await tinyAsr.ensureModel(pick.file, (p) => setDl(p));
      if (pick.isAuto) void tinyAsr.ensureLid().catch(() => {});
      setDl(null);
      tinyAsr.startStream(pick.file, pick.lang);
      const handle = await openTinyMic((chunk) => {
        recChunksRef.current.push(chunk);
        tinyAsr.pushAudio(chunk);
        if (pick.isAuto) void maybeAutoDetectLive();
      });
      micRef.current = handle;
      setRecording(true);
      setBusy(false);
      setStatus(
        fa
          ? `در حال گوش دادن… (${pick.isAuto ? "تشخیص خودکار زبان" : TINY_LANG_NAMES[pick.lang] || pick.lang}) — پردازش ۱۰۰٪ روی دستگاه شما`
          : `Listening… (${pick.isAuto ? "auto-detect" : TINY_LANG_NAMES[pick.lang] || pick.lang}) — 100% on-device`,
      );
    } catch (e) {
      setDl(null);
      setBusy(false);
      const msg = e instanceof Error ? e.message : String(e);
      setStatus(fa ? `خطا: ${msg}` : `Error: ${msg}`);
      toast.error(msg);
    }
  }

  async function handleFile(file: File | null) {
    if (!file || recording || busy) return;
    if (!tinyAsrSupported()) {
      return void toast.error(fa ? "مرورگر شما از WebAssembly ASR پشتیبانی نمی‌کند." : "Your browser does not support on-device WebAssembly ASR.");
    }
    attachListener();
    setBusy(true);
    setProgress(0);
    setDetected("");
    committedRef.current = [];
    setWords([]);
    setOpenW([]);
    setTailW([]);
    setFileName(file.name.replace(/\.[^.]+$/, "") || "aifekr-transcript");

    const isVideo = file.type.startsWith("video/") || /\.(mp4|mov|webm|mkv)$/i.test(file.name);
    setLocalAudio(URL.createObjectURL(file), isVideo);

    try {
      setStatus(fa ? "در حال خواندن و تبدیل صدا به ۱۶ کیلوهرتز روی دستگاه…" : "Decoding audio locally to 16 kHz…");
      const pcm = await decodeAudioFileTo16k(file);
      let pick = tinyAsr.resolveLang(langOpt, locale);
      if (pick.isAuto) {
        setStatus(fa ? "در حال تشخیص خودکار زبان با TinyLID…" : "Detecting spoken language with TinyLID…");
        const lid = await tinyAsr.detectLanguage(pcm, Math.min(2, pcm.length / 16000), 0.55);
        if (lid) {
          const hit = tinyAsr.pickLidModel(lid);
          if (hit) {
            pick = { file: hit.file, lang: hit.lang, isAuto: true };
            setDetected(`${TINY_LANG_NAMES[hit.detected] || hit.detected} (${Math.round(hit.p * 100)}%)`);
          }
        }
      }
      setStatus(fa ? "در حال آماده‌سازی مدل روی دستگاه شما…" : "Loading on-device model…");
      await tinyAsr.ensureModel(pick.file, (p) => setDl(p));
      setDl(null);
      setStatus(fa ? "در حال تبدیل دقیق صدا به متن (پاس دوم)…" : "Transcribing (full-context second pass)…");
      tinyAsr.transcribePcmFile(pick.file, pick.lang, pcm);
    } catch (e) {
      setDl(null);
      setBusy(false);
      setProgress(null);
      const msg = e instanceof Error ? e.message : String(e);
      setStatus(fa ? `خطا: ${msg}` : `Error: ${msg}`);
      toast.error(msg);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function clearAll() {
    if (recording) void toggleMic();
    committedRef.current = [];
    setWords([]);
    setOpenW([]);
    setTailW([]);
    setProgress(null);
    setDetected("");
    setStatus("");
    setLocalAudio(null, false);
  }

  function seekTo(sec: number) {
    if (!playerRef.current || !audioUrl) return;
    playerRef.current.currentTime = Math.max(0, sec);
    void playerRef.current.play().catch(() => {});
  }

  return (
    <section className={`panel ${compact ? "tinyasr-compact" : ""}`} style={{ display: "grid", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h3 style={{ display: "flex", alignItems: "center", gap: 8, margin: 0 }}>
            <Icon name="AudioLines" size={18} />
            {tl("تبدیل صدا به متن آفلاین و رایگان (TinyASR)", "Free On-Device Speech to Text (TinyASR)")}
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: "2px 8px",
                borderRadius: 999,
                background: "rgba(34,197,94,0.14)",
                color: "#22c55e",
              }}
            >
              {tl("۰ کردیت · بدون خروج صدا", "0 credits · Private")}
            </span>
          </h3>
          <p className="muted" style={{ margin: "6px 0 0", fontSize: 13 }}>
            {tl(
              "اجرا روی مرورگر با WebAssembly: تایپ زنده + پاس دوم دقیق + تشخیص خودکار زبان + پاراگراف‌بندی خودکار + خروجی زیرنویس SRT/VTT.",
              "Runs locally in WebAssembly: live streaming + 2nd-pass accuracy + auto language detection + paragraph splitting + SRT/VTT subtitles.",
            )}
          </p>
        </div>
      </div>

      {/* Controls */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button
          type="button"
          className={recording ? "btn" : "btn primary"}
          disabled={busy && !recording}
          onClick={() => void toggleMic()}
          style={recording ? { background: "#dc2626", borderColor: "#dc2626", color: "#fff" } : undefined}
        >
          <Icon name={recording ? "Square" : "Mic"} size={16} />
          {recording ? tl("توقف ضبط", "Stop recording") : tl("شروع ضبط زنده", "Start live mic")}
        </button>

        <label
          className="btn"
          style={{
            cursor: busy || recording ? "not-allowed" : "pointer",
            opacity: busy || recording ? 0.55 : 1,
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Icon name="Upload" size={16} />
          <span>{tl("آپلود فایل صوتی / ویدیو", "Upload audio / video")}</span>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,video/*,.mp3,.m4a,.wav,.webm,.ogg,.flac,.mp4"
            disabled={busy || recording}
            style={{ display: "none" }}
            onChange={(e) => void handleFile(e.target.files?.[0] ?? null)}
          />
        </label>

        <select
          aria-label={tl("زبان صدا", "Speech language")}
          value={langOpt}
          disabled={recording || busy}
          onChange={(e) => setLangOpt(e.target.value)}
          style={{ minWidth: 190 }}
        >
          {TINY_LANG_OPTIONS.map((o) => (
            <option key={o.id} value={o.id}>
              {fa ? o.labelFa : o.labelEn}
            </option>
          ))}
        </select>

        {hasOutput && (
          <Button disabled={recording || busy} onClick={clearAll}>
            <Icon name="Trash2" size={15} />
            {tl("پاک کردن", "Clear")}
          </Button>
        )}
      </div>

      {/* First-run model download bar */}
      {dl && (
        <div
          role="status"
          style={{
            padding: "10px 12px",
            borderRadius: 10,
            border: "1px solid var(--border, rgba(255,255,255,0.12))",
            background: "var(--surface-2, rgba(255,107,0,0.08))",
            fontSize: 13,
            display: "grid",
            gap: 6,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
            <span>
              {dl.phase === "download"
                ? tl(`دانلود مدل «${dl.label}» (فقط بار اول روی دستگاه کش می‌شود)…`, `Downloading "${dl.label}" model (cached on device after first use)…`)
                : dl.phase === "decompress"
                  ? tl("در حال باز کردن فایل مدل…", "Decompressing model…")
                  : tl("در حال بارگذاری مدل در حافظه مرورگر…", "Loading model into browser memory…")}
            </span>
            {dl.total > 0 && (
              <span dir="ltr" style={{ fontFamily: "monospace" }}>
                {(dl.loaded / 1e6).toFixed(1)} / {(dl.total / 1e6).toFixed(1)} MB
              </span>
            )}
          </div>
          {dl.phase === "download" && (
            <progress value={dl.loaded} max={dl.total || 1} style={{ width: "100%", height: 8 }} />
          )}
        </div>
      )}

      {/* Status & Progress */}
      {(status || detected || progress !== null) && (
        <div role="status" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 13, color: "var(--text-muted, #9ca3af)" }}>
          {status && <span>{status}</span>}
          {detected && (
            <span style={{ padding: "2px 8px", borderRadius: 999, background: "rgba(255,107,0,0.12)", color: "#ff7a1a", fontSize: 12 }}>
              {tl("زبان:", "Language:")} {detected}
            </span>
          )}
          {progress !== null && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <progress value={progress} max={1} style={{ width: 120, height: 7 }} />
              <span dir="ltr">{Math.round(progress * 100)}%</span>
            </span>
          )}
        </div>
      )}

      {/* Playback player (clickable timestamps seek here) */}
      {audioUrl && (
        <video
          ref={playerRef}
          src={audioUrl}
          controls
          onTimeUpdate={(e) => setCurrentTime((e.target as HTMLVideoElement).currentTime)}
          style={{
            width: "100%",
            maxHeight: audioIsVideo ? 280 : 54,
            borderRadius: 10,
            background: "#000",
          }}
        />
      )}

      {/* Transcript Box with Clickable Word Timestamps */}
      <div
        dir="auto"
        style={{
          unicodeBidi: "plaintext",
          textAlign: "start",
          minHeight: compact ? 110 : 180,
          maxHeight: compact ? 260 : 400,
          overflowY: "auto",
          padding: "14px 16px",
          borderRadius: 12,
          border: "1px solid var(--border, rgba(255,255,255,0.12))",
          background: "var(--surface-2, rgba(0,0,0,0.18))",
          lineHeight: 1.85,
          fontSize: 15,
          whiteSpace: "pre-wrap",
        }}
      >
        {!hasOutput ? (
          <span className="muted" style={{ fontSize: 14 }}>
            {tl(
              "دکمهٔ «شروع ضبط زنده» را بزنید یا یک فایل صوتی/ویدیو (مثل ریلز، جلسه یا ویس کلاس) انتخاب کنید. متن به‌صورت آنی و با زمان دقیق هر کلمه اینجا ظاهر می‌شود.",
              "Click “Start live mic” or upload any audio/video file (lecture, reel, meeting). Transcript with word timestamps appears here.",
            )}
          </span>
        ) : (
          <>
            {words.map((w, i) => {
              if (w.text === "\n" || w.text === "\n\n") return <span key={`n-${i}`}>{w.text}</span>;
              const prev = i > 0 ? words[i - 1] : null;
              const space = i > 0 && !w.join && prev && prev.text !== "\n" && prev.text !== "\n\n" ? " " : "";
              const end = w.end ?? (words[i + 1]?.start ?? w.start + 0.5);
              const active = !!audioUrl && currentTime >= w.start && currentTime < end;
              return (
                <span key={`w-${i}`}>
                  {space}
                  <span
                    onClick={() => audioUrl && seekTo(w.start)}
                    title={audioUrl ? `${w.start.toFixed(1)}s` : undefined}
                    style={{
                      cursor: audioUrl ? "pointer" : "text",
                      borderRadius: 4,
                      padding: active ? "1px 3px" : undefined,
                      background: active ? "rgba(255,107,0,0.35)" : undefined,
                    }}
                  >
                    {w.text}
                  </span>
                </span>
              );
            })}
            {(openW.length > 0 || tailW.length > 0) && (
              <span style={{ opacity: 0.65 }}>
                {words.length > 0 ? " " : ""}
                {wordsToPlainText([...openW, ...tailW])}
              </span>
            )}
          </>
        )}
      </div>

      {/* Action / Export Bar */}
      {hasOutput && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {onUseText && (
            <Button variant="primary" onClick={() => onUseText(fullPlainText, [...words, ...openW, ...tailW])}>
              <Icon name="Check" size={15} />
              {useTextLabel || tl("استفاده از این متن", "Use this transcript")}
            </Button>
          )}
          <Button
            onClick={() => {
              void navigator.clipboard.writeText(fullPlainText);
              toast.success(tl("متن کپی شد", "Transcript copied"));
            }}
          >
            <Icon name="Copy" size={15} />
            {tl("کپی متن", "Copy")}
          </Button>
          <Button onClick={() => downloadTextFile(`${fileName}.srt`, wordsToSrt(words), "application/x-subrip;charset=utf-8")}>
            <Icon name="Download" size={15} />
            SRT
          </Button>
          <Button onClick={() => downloadTextFile(`${fileName}.vtt`, wordsToVtt(words), "text/vtt;charset=utf-8")}>
            <Icon name="Download" size={15} />
            VTT
          </Button>
          <Button onClick={() => downloadTextFile(`${fileName}.txt`, fullPlainText)}>
            <Icon name="Download" size={15} />
            TXT
          </Button>
          <Button
            onClick={() =>
              downloadTextFile(
                `${fileName}.json`,
                wordsToJson(words, { language: detected || langOpt, exportedAt: new Date().toISOString() }),
                "application/json;charset=utf-8",
              )
            }
          >
            <Icon name="Download" size={15} />
            JSON
          </Button>
        </div>
      )}
    </section>
  );
}
