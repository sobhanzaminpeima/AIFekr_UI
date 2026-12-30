"use client";
/**
 * AIFekr Speech-to-Text & Subtitle Studio + Inline Mic Dictation Hook.
 *
 * Customer-facing copy is strictly branded as AIFekr's standard paid voice
 * transcription feature and charges real credits atomically through
 * POST /api/voice/stt (AIFekr's credit ledger). Underlying engine details and
 * cost metrics remain exclusively in Admin → LLM Management (/admin/llm).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import Link from "@/components/site-link";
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
  type MicHandle,
  type TinyWord,
} from "@/lib/tinyasr";

type SttPricing = { perMinute: number; mic: number; min: number };
type ChargeResult = { ok: true; creditsUsed: number; balance: number } | { ok: false; code?: string; error: string; required?: number };

async function fetchSttQuote(): Promise<{ pricing: SttPricing; balance: number } | null> {
  try {
    const r = await fetch("/api/voice/stt", { credentials: "include", cache: "no-store" });
    if (!r.ok) return null;
    const d = (await r.json()) as { pricing?: SttPricing; balance?: number };
    if (!d.pricing) return null;
    return { pricing: d.pricing, balance: Number(d.balance ?? 0) };
  } catch {
    return null;
  }
}

async function chargeStt(mode: "file" | "mic", durationSec: number): Promise<ChargeResult> {
  try {
    const requestId = typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, "")
      : `${Date.now()}${Math.random().toString(36).slice(2, 12)}`;
    const r = await fetch("/api/voice/stt", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode, durationSec, requestId }),
    });
    const d = (await r.json().catch(() => ({}))) as { error?: string; code?: string; creditsUsed?: number; balance?: number; required?: number };
    if (!r.ok) {
      return {
        ok: false,
        code: d.code || (r.status === 402 ? "INSUFFICIENT_CREDITS" : undefined),
        error: d.error || "اعتبار یا دسترسی برای انجام این درخواست کافی نیست.",
        required: d.required,
      };
    }
    return { ok: true, creditsUsed: Number(d.creditsUsed ?? 0), balance: Number(d.balance ?? 0) };
  } catch {
    return { ok: false, error: "ارتباط با سرور بررسی اعتبار برقرار نشد." };
  }
}

/**
 * Compact hook for inline mic dictation in chat composers (/home, /chat, /accounting).
 * Charges real credits via /api/voice/stt before starting each dictation session.
 */
export function useTinyMic(uiLang: string) {
  const [listening, setListening] = useState(false);
  const [loadingText, setLoadingText] = useState("");
  const [micCost, setMicCost] = useState<number>(2);
  const micRef = useRef<MicHandle | null>(null);
  const committedRef = useRef<TinyWord[]>([]);
  const openRef = useRef<TinyWord[]>([]);
  const tailRef = useRef<TinyWord[]>([]);
  const onTextRef = useRef<((text: string) => void) | null>(null);
  const baseTextRef = useRef("");

  useEffect(() => {
    void fetchSttQuote().then((q) => {
      if (q) setMicCost(q.pricing.mic);
    });
  }, []);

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

      const fa = uiLang === "fa";
      setLoadingText(fa ? "بررسی اعتبار…" : "Checking credits…");
      const charged = await chargeStt("mic", 60);
      if (!charged.ok) {
        setLoadingText("");
        toast.error(fa ? charged.error : (charged.code === "INSUFFICIENT_CREDITS" ? "Not enough credits for voice input." : charged.error));
        return true;
      }

      onTextRef.current = onText;
      baseTextRef.current = initialText;
      committedRef.current = [];
      openRef.current = [];
      tailRef.current = [];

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
        await tinyAsr.ensureModel(pick.file, () => {
          setLoadingText(fa ? "آماده‌سازی ورودی صوتی…" : "Preparing voice input…");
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
        toast.error(fa ? `خطای ورودی صوتی: ${msg}` : `Voice input error: ${msg}`);
        return true;
      }
    },
    [emit, listening, stop, uiLang],
  );

  return { listening, loadingText, micCost, toggle, stop };
}

/**
 * Full-featured AIFekr Speech-to-Text & Subtitle Studio.
 * Matches existing Voice Studio visual language and charges credits atomically via /api/voice/stt.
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
  const { fa, locale, n } = useApp();
  const tl = (f: string, e: string) => (fa ? f : e);

  const [pricing, setPricing] = useState<SttPricing>({ perMinute: 4, mic: 2, min: 2 });
  const [balance, setBalance] = useState<number | null>(null);
  const [creditError, setCreditError] = useState<string>("");

  const [langOpt, setLangOpt] = useState<string>(locale === "fa" ? "fa" : locale === "en" ? "en" : locale === "tr" ? "tr" : locale === "de" ? "de" : "auto");
  const [status, setStatus] = useState<string>("");
  const [preparing, setPreparing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [detected, setDetected] = useState<string>("");
  const [lastCharge, setLastCharge] = useState<number | null>(null);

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

  useEffect(() => {
    void fetchSttQuote().then((q) => {
      if (!q) return;
      setPricing(q.pricing);
      setBalance(q.balance);
    });
  }, []);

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
      onFileDone: (_rtf, lang) => {
        setProgress(null);
        setBusy(false);
        const lName = TINY_LANG_NAMES[lang] || lang;
        setDetected(lName);
        setStatus(
          fa
            ? `پردازش تکمیل شد (${lName}) · برای پخش از هر کلمه روی آن کلیک کنید.`
            : `Completed (${lName}) · Click any word to jump playback.`,
        );
      },
      onError: (msg) => {
        setBusy(false);
        setProgress(null);
        setPreparing(false);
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
              setPreparing(true);
              await tinyAsr.ensureModel(m.file);
              setPreparing(false);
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
      return void toast.error(fa ? "مرورگر شما از پردازش صوتی هوشمند پشتیبانی نمی‌کند." : "Your browser does not support voice processing.");
    }

    setCreditError("");
    setBusy(true);
    setStatus(fa ? "در حال بررسی اعتبار…" : "Checking credits…");
    const charged = await chargeStt("mic", 60);
    if (!charged.ok) {
      setBusy(false);
      setStatus("");
      setCreditError(charged.error);
      toast.error(charged.error);
      return;
    }
    setBalance(charged.balance);
    setLastCharge(charged.creditsUsed);

    attachListener();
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
      setPreparing(true);
      setStatus(fa ? "در حال آماده‌سازی سرویس صوتی…" : "Preparing speech service…");
      await tinyAsr.ensureModel(pick.file);
      if (pick.isAuto) void tinyAsr.ensureLid().catch(() => {});
      setPreparing(false);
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
          ? `در حال ضبط و تبدیل زنده… (${pick.isAuto ? "تشخیص خودکار زبان" : TINY_LANG_NAMES[pick.lang] || pick.lang})`
          : `Recording and transcribing… (${pick.isAuto ? "auto-detect" : TINY_LANG_NAMES[pick.lang] || pick.lang})`,
      );
    } catch (e) {
      setPreparing(false);
      setBusy(false);
      const msg = e instanceof Error ? e.message : String(e);
      setStatus(fa ? `خطا: ${msg}` : `Error: ${msg}`);
      toast.error(msg);
    }
  }

  async function handleFile(file: File | null) {
    if (!file || recording || busy) return;
    if (!tinyAsrSupported()) {
      return void toast.error(fa ? "مرورگر شما از پردازش صوتی هوشمند پشتیبانی نمی‌کند." : "Your browser does not support voice processing.");
    }
    setCreditError("");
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
      setStatus(fa ? "در حال بررسی فایل و محاسبهٔ اعتبار…" : "Inspecting file and calculating credits…");
      const pcm = await decodeAudioFileTo16k(file);
      const durationSec = Math.max(1, Math.ceil(pcm.length / 16000));

      const charged = await chargeStt("file", durationSec);
      if (!charged.ok) {
        setBusy(false);
        setProgress(null);
        setStatus("");
        setCreditError(charged.error);
        toast.error(charged.error);
        return;
      }
      setBalance(charged.balance);
      setLastCharge(charged.creditsUsed);

      let pick = tinyAsr.resolveLang(langOpt, locale);
      if (pick.isAuto) {
        setStatus(fa ? "در حال تشخیص زبان گفتار…" : "Detecting spoken language…");
        const lid = await tinyAsr.detectLanguage(pcm, Math.min(2, pcm.length / 16000), 0.55);
        if (lid) {
          const hit = tinyAsr.pickLidModel(lid);
          if (hit) {
            pick = { file: hit.file, lang: hit.lang, isAuto: true };
            setDetected(`${TINY_LANG_NAMES[hit.detected] || hit.detected} (${Math.round(hit.p * 100)}%)`);
          }
        }
      }
      setPreparing(true);
      setStatus(fa ? "در حال آماده‌سازی سرویس صوتی…" : "Preparing speech service…");
      await tinyAsr.ensureModel(pick.file);
      setPreparing(false);
      setStatus(fa ? "در حال تبدیل صدا به متن و ساخت زیرنویس…" : "Transcribing and building subtitles…");
      tinyAsr.transcribePcmFile(pick.file, pick.lang, pcm);
    } catch (e) {
      setPreparing(false);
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
    setCreditError("");
    setLastCharge(null);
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
          <h3 style={{ display: "flex", alignItems: "center", gap: 8, margin: 0, flexWrap: "wrap" }}>
            <Icon name="AudioLines" size={18} />
            {tl("تبدیل صدا به متن و زیرنویس هوشمند", "AI Speech to Text & Subtitles")}
          </h3>
          <p className="muted" style={{ margin: "6px 0 0", fontSize: 13 }}>
            {tl(
              "ضبط زنده یا آپلود فایل صوتی و ویدیو؛ متن دقیق با تشخیص خودکار زبان، پاراگراف‌بندی، زمان دقیق کلمات و خروجی زیرنویس SRT / VTT.",
              "Record live or upload audio/video for accurate transcripts with auto language detection, paragraphs, word timestamps, and SRT/VTT subtitles.",
            )}
          </p>
        </div>
        <div style={{ fontSize: 12.5, color: "var(--text-muted, #9ca3af)", whiteSpace: "nowrap", display: "flex", gap: 10, alignItems: "center" }}>
          <span>{tl(`ضبط: ${n(pricing.mic)} کردیت`, `Mic: ${pricing.mic} credits`)}</span>
          <span>·</span>
          <span>{tl(`فایل: ${n(pricing.perMinute)} کردیت/دقیقه`, `File: ${pricing.perMinute} credits/min`)}</span>
          {balance !== null && (
            <>
              <span>·</span>
              <span>{tl(`موجودی: ${n(balance)}`, `Balance: ${balance}`)}</span>
            </>
          )}
        </div>
      </div>

      {/* Single clean horizontal control row */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <button
          type="button"
          className={recording ? "btn" : "btn primary"}
          disabled={busy && !recording}
          onClick={() => void toggleMic()}
          style={{
            height: 42,
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            whiteSpace: "nowrap",
            paddingInline: 16,
            ...(recording ? { background: "#dc2626", borderColor: "#dc2626", color: "#fff" } : {}),
          }}
        >
          <Icon name={recording ? "Square" : "Mic"} size={16} />
          {recording ? tl("توقف ضبط", "Stop recording") : tl(`شروع ضبط زنده (${n(pricing.mic)} کردیت)`, `Start live mic (${pricing.mic} cr)`)}
        </button>

        <label
          className="btn"
          style={{
            height: 42,
            cursor: busy || recording ? "not-allowed" : "pointer",
            opacity: busy || recording ? 0.55 : 1,
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            whiteSpace: "nowrap",
            paddingInline: 16,
            margin: 0,
            width: "auto",
            flex: "0 0 auto",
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
          style={{ height: 42, width: "auto", minWidth: 210, maxWidth: 280, flex: "0 1 240px", margin: 0 }}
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

      {creditError && (
        <p className="orange-text" role="alert" style={{ margin: 0, fontSize: 13 }}>
          {creditError}{" "}
          <Link href="/credits" style={{ textDecoration: "underline" }}>
            {tl("خرید کردیت", "Buy credits")}
          </Link>
        </p>
      )}

      {(status || detected || progress !== null || preparing || lastCharge !== null) && (
        <div role="status" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 13, color: "var(--text-muted, #9ca3af)" }}>
          {preparing && <Icon name="LoaderCircle" size={14} className="spin" />}
          {status && <span>{status}</span>}
          {detected && (
            <span style={{ padding: "2px 8px", borderRadius: 999, background: "rgba(255,107,0,0.12)", color: "#ff7a1a", fontSize: 12 }}>
              {tl("زبان:", "Language:")} {detected}
            </span>
          )}
          {lastCharge !== null && (
            <span style={{ fontSize: 12 }}>
              {tl(`هزینه کسرشده: ${n(lastCharge)} کردیت`, `Charged: ${lastCharge} credits`)}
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
              "دکمهٔ «شروع ضبط زنده» را بزنید یا یک فایل صوتی/ویدیو (مثل ریلز، جلسه یا ویس کلاس) انتخاب کنید. متن به‌صورت دقیق و با زمان هر کلمه اینجا ظاهر می‌شود.",
              "Click “Start live mic” or upload any audio/video file (reel, lecture, meeting). Your transcript with word timestamps appears here.",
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
