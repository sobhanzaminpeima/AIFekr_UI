"use client";
/**
 * AIFekr On-Device Speech Recognition Engine — powered by TinyASR (Apache-2.0).
 *
 * Runs 100% client-side in WebAssembly (Relaxed SIMD when supported):
 * - $0 API cost, zero server CPU/RAM load, audio never leaves the device.
 * - Self-hosted at /tinyasr/ (reliable globally and inside Iran).
 * - Features enabled: Dual-pass live streaming + chunked 2nd pass,
 *   Silero VAD (noise/silence rejection + end-of-turn), TinyLID (78-language
 *   auto-detection on speech only), TinyPAR (auto paragraph splitting),
 *   punctuation, ZWNJ-preserving Persian, word-level timestamps, and
 *   one-click SRT / VTT / TXT / JSON exports.
 */

export type TinyWord = {
  text: string;
  start: number;
  end?: number;
  join?: boolean;
};

export type TinyModelSpec = {
  file: string;
  labelFa: string;
  labelEn: string;
  langs: string[];
  mb: number;
};

export type TinyLanguageOption = {
  id: string; // "auto" | language code
  modelFile: string | null;
  lang: string | null;
  labelFa: string;
  labelEn: string;
};

export const TINYASR_BASE = "/tinyasr";
const CACHE_NAME = "aifekr-tinyasr-v1";

export const TINY_MODELS: TinyModelSpec[] = [
  { file: "fa.tzf", labelFa: "فارسی (محاوره‌ای + نیم‌فاصله)", labelEn: "Persian (colloquial + ZWNJ)", langs: ["fa"], mb: 34.2 },
  { file: "en-fa.tzf", labelFa: "انگلیسی / فارسی ترکیبی", labelEn: "English / Persian bilingual", langs: ["en", "fa"], mb: 28.7 },
  { file: "tr-az.tzf", labelFa: "ترکی / آذربایجانی", labelEn: "Turkish / Azerbaijani", langs: ["tr", "az"], mb: 29.9 },
  { file: "fr-de.tzf", labelFa: "آلمانی / فرانسوی", labelEn: "German / French", langs: ["de", "fr"], mb: 30.8 },
  { file: "ar.tzf", labelFa: "عربی (معیار و لهجه‌ها)", labelEn: "Arabic (MSA & dialects)", langs: ["ar"], mb: 29.8 },
];

export const TINY_LANG_OPTIONS: TinyLanguageOption[] = [
  { id: "auto", modelFile: null, lang: null, labelFa: "تشخیص خودکار زبان (Auto)", labelEn: "Auto-detect language" },
  { id: "fa", modelFile: "fa.tzf", lang: "fa", labelFa: "فارسی (دقت بالا · نیم‌فاصله)", labelEn: "Persian (FA · ZWNJ)" },
  { id: "en-fa:fa", modelFile: "en-fa.tzf", lang: "fa", labelFa: "فارسی + انگلیسی (ترکیبی)", labelEn: "Persian + English (mixed)" },
  { id: "en", modelFile: "en-fa.tzf", lang: "en", labelFa: "انگلیسی (EN)", labelEn: "English (EN)" },
  { id: "tr", modelFile: "tr-az.tzf", lang: "tr", labelFa: "ترکی (TR)", labelEn: "Turkish (TR)" },
  { id: "az", modelFile: "tr-az.tzf", lang: "az", labelFa: "آذربایجانی (AZ)", labelEn: "Azerbaijani (AZ)" },
  { id: "de", modelFile: "fr-de.tzf", lang: "de", labelFa: "آلمانی (DE)", labelEn: "German (DE)" },
  { id: "fr", modelFile: "fr-de.tzf", lang: "fr", labelFa: "فرانسوی (FR)", labelEn: "French (FR)" },
  { id: "ar", modelFile: "ar.tzf", lang: "ar", labelFa: "عربی (AR)", labelEn: "Arabic (AR)" },
];

export const TINY_LANG_NAMES: Record<string, string> = {
  fa: "فارسی / Persian",
  en: "English",
  tr: "Türkçe",
  az: "Azərbaycan",
  de: "Deutsch",
  fr: "Français",
  ar: "العربية",
};

const MODEL_BY_LANG: Record<string, { file: string; lang: string }> = {
  fa: { file: "fa.tzf", lang: "fa" },
  en: { file: "en-fa.tzf", lang: "en" },
  tr: { file: "tr-az.tzf", lang: "tr" },
  az: { file: "tr-az.tzf", lang: "az" },
  de: { file: "fr-de.tzf", lang: "de" },
  fr: { file: "fr-de.tzf", lang: "fr" },
  ar: { file: "ar.tzf", lang: "ar" },
};

const LID_AT: [number, number][] = [
  [1, 0.85],
  [2, 0.75],
  [5, 0.6],
  [10, 0.6],
  [20, 0.6],
];
const LID_MOVE = 0.4;

export type DownloadProgress = {
  label: string;
  loaded: number;
  total: number;
  phase: "download" | "decompress" | "load";
};

export type LidResult = {
  lang: string;
  p: number;
  sure: boolean;
  top: { lang: string; p: number }[];
};

export type TranscriptEvent =
  | { type: "commit"; words: TinyWord[] }
  | { type: "replace"; words: TinyWord[] }
  | { type: "partial"; open: TinyWord[]; tail: TinyWord[] };

type WorkerListener = {
  onReady?: (threads: number) => void;
  onLoaded?: (file: string) => void;
  onEvents?: (ev: TranscriptEvent[], reset?: boolean) => void;
  onProgress?: (done: number, lang?: string) => void;
  onFileDone?: (rtf: number, lang: string) => void;
  onStopped?: () => void;
  onError?: (msg: string) => void;
};

// ── Inline Worker Sources (Blob URLs — safe under UI_V2_ASSET_PREFIX=/_v2) ────
const THREADS_SRC = `
let MEM, H = 0;
const mem = () => new Uint8Array(MEM.buffer);
function str(p) { if (!p) return null; const m = mem(); let e = p; while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)); }
async function instantiate(m) {
  const now = () => performance.now() / 1000;
  const ex = new WebAssembly.Instance(new WebAssembly.Module(m.wasm), { env: { now } }).exports;
  MEM = ex.memory;
  return ex;
}
`;

const WORKER_SRC = `
let x = null;
const models = {};
const BEAM = 1;
let S = 0, M = 0;
let vad = null, para = null;
function put(b) { const p = x.tinyasr_alloc(b.length); mem().set(b, p); return [p, b.length]; }
function cstr(s) { return put(new TextEncoder().encode(s + "\\0")); }
function free(pair) { x.tinyasr_dealloc(pair[0], pair[1]); }
function withPcm(a, f) {
  const p = x.tinyasr_alloc(a.length * 4);
  new Float32Array(MEM.buffer, p, a.length).set(a);
  try { return f(p); } finally { x.tinyasr_dealloc(p, a.length * 4); }
}
function load(file, buf) {
  if (models[file]) return;
  const a = put(new Uint8Array(buf)), v = put(vad), err = x.tinyasr_alloc(256);
  const m = x.tinyasr_load(a[0], a[1], v[0], v[1], err, 256);
  free(a); free(v);
  const e = str(err); x.tinyasr_dealloc(err, 256);
  if (!m) throw new Error(e || ("could not load " + file));
  if (para) {
    const pb = put(para), pe = x.tinyasr_alloc(256);
    x.tinyasr_set_para(m, pb[0], pb[1], pe, 256);
    free(pb); x.tinyasr_dealloc(pe, 256);
  }
  models[file] = m;
}
function create(make, lang) {
  const l = cstr(lang || ""), err = x.tinyasr_alloc(512);
  mem()[err] = 0;
  const p = make(l[0], err, 512), e = str(err);
  free(l); x.tinyasr_dealloc(err, 512);
  if (!p) throw new Error(e || "could not start recognition");
  return p;
}
const newSession = lang => create((l, err, n) => x.tinyasr_session_new(M, l, x.tinyasr_clock(), BEAM, 0, err, n), lang);
function stopSession() {
  if (!S) return;
  postMessage({ type: "events", ev: JSON.parse(str(x.tinyasr_session_finish(S))) });
  x.tinyasr_session_free(S); S = 0;
}
onmessage = async ev => {
  const m = ev.data;
  try {
    if (m.type === "init") {
      vad = new Uint8Array(m.vad);
      para = m.para ? new Uint8Array(m.para) : null;
      x = await instantiate(m);
      postMessage({ type: "ready", threads: 1 });
    } else if (m.type === "model") {
      const t = performance.now();
      load(m.file, m.buf);
      postMessage({ type: "loaded", file: m.file, ms: performance.now() - t });
    } else if (m.type === "start") {
      stopSession();
      M = models[m.file];
      S = newSession(m.lang);
    } else if (m.type === "replay") {
      if (S) { x.tinyasr_session_free(S); S = 0; }
      M = models[m.file];
      S = newSession(m.lang);
      const out = [];
      for (const c of m.chunks) {
        out.push(...JSON.parse(str(withPcm(c, p => x.tinyasr_session_push(S, p, c.length)))));
      }
      postMessage({ type: "events", reset: true, ev: out });
      if (m.finish) stopSession();
    } else if (m.type === "audio") {
      if (S) postMessage({ type: "events", ev: JSON.parse(str(withPcm(m.x, p => x.tinyasr_session_push(S, p, m.x.length)))) });
    } else if (m.type === "stop") {
      stopSession();
      postMessage({ type: "stopped" });
    } else if (m.type === "file") {
      stopSession();
      const t = performance.now();
      const totalSec = Math.max(0.01, m.x.length / 16000);
      const f = create((l, err, n) => x.tinyasr_file_new(models[m.file], l, BEAM, err, n), m.lang);
      const drain = () => {
        for (let r; (r = x.tinyasr_file_next(f));) {
          postMessage({ type: "events", ev: [{ type: "commit", words: JSON.parse(str(r)) }] });
          postMessage({ type: "progress", done: Math.min(1, x.tinyasr_file_position(f) / totalSec), lang: str(x.tinyasr_file_lang(f)) });
        }
      };
      for (let off = 0; off < m.x.length; off += 80000) {
        const ch = m.x.subarray(off, Math.min(off + 80000, m.x.length));
        withPcm(ch, p => x.tinyasr_file_push(f, p, ch.length));
        drain();
      }
      x.tinyasr_file_finish(f);
      drain();
      const lang = str(x.tinyasr_file_lang(f));
      x.tinyasr_file_free(f);
      postMessage({ type: "filedone", rtf: (performance.now() - t) / 1000 / totalSec, lang });
    }
  } catch (err) {
    postMessage({ type: "error", text: String((err && err.stack) || err) });
  }
};
`;

const LID_SRC = `
let ex, h, n;
onmessage = async ev => {
  const m = ev.data;
  try {
    if (m.type === "init") {
      ex = await instantiate(m);
      const b = new Uint8Array(m.model), p = ex.tinylid_alloc(b.length);
      mem().set(b, p);
      h = ex.tinylid_load(p, b.length);
      ex.tinylid_dealloc(p, b.length);
      n = ex.tinylid_num_languages(h);
      const langs = [];
      for (let i = 0; i < n; i++) langs.push(str(ex.tinylid_language(h, i)));
      postMessage({ type: "ready", langs });
    } else if (m.type === "predict") {
      const a = ex.tinylid_alloc(m.x.length * 4), o = ex.tinylid_alloc(n * 4);
      new Float32Array(MEM.buffer, a, m.x.length).set(m.x);
      const rc = ex.tinylid_predict(h, a, m.x.length, 16000, 0, o);
      const probs = new Float32Array(MEM.buffer, o, n).slice();
      ex.tinylid_dealloc(a, m.x.length * 4);
      ex.tinylid_dealloc(o, n * 4);
      postMessage({ type: "probs", id: m.id, probs: rc === 0 ? probs : null });
    }
  } catch {
    if (m.id != null) postMessage({ type: "probs", id: m.id, probs: null });
  }
};
`;

// ── Helpers: Cache API + gunzip + audio decoding + speech-only filter ─────────
async function gunzip(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const head = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  if (head[0] !== 0x1f || head[1] !== 0x8b) return buf;
  if (typeof DecompressionStream === "undefined") {
    throw new Error("Your browser does not support DecompressionStream for on-device ASR.");
  }
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

async function fetchCachedBytes(url: string, label?: string, approxBytes?: number, onProgress?: (p: DownloadProgress) => void): Promise<ArrayBuffer> {
  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(CACHE_NAME);
      const hit = await cache.match(url);
      if (hit) {
        return await hit.arrayBuffer();
      }
    } catch {
      /* ignore cache errors in restricted/private contexts */
    }
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  const total = Number(r.headers.get("content-length")) || approxBytes || 0;
  let buf: ArrayBuffer;
  if (r.body && onProgress && label) {
    const rd = r.body.getReader();
    const parts: Uint8Array[] = [];
    let got = 0;
    onProgress({ label, loaded: 0, total, phase: "download" });
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      onProgress({ label, loaded: got, total: total || got, phase: "download" });
    }
    buf = await new Blob(parts as BlobPart[]).arrayBuffer();
  } else {
    buf = await r.arrayBuffer();
  }
  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(url, new Response(buf.slice(0), { headers: { "Content-Type": r.headers.get("content-type") || "application/octet-stream" } }));
    } catch {
      /* ignore quota / storage errors */
    }
  }
  return buf;
}

async function pickWasm(): Promise<ArrayBuffer> {
  try {
    const relaxed = await fetchCachedBytes(`${TINYASR_BASE}/tinyasr-relaxed.wasm`);
    if (WebAssembly.validate(relaxed)) return relaxed;
  } catch {
    /* fall through to baseline SIMD128 build */
  }
  return fetchCachedBytes(`${TINYASR_BASE}/tinyasr.wasm`);
}

function makeWorker(src: string): Worker {
  const blob = new Blob([THREADS_SRC, src], { type: "text/javascript" });
  const url = URL.createObjectURL(blob);
  const w = new Worker(url);
  const release = () => URL.revokeObjectURL(url);
  w.addEventListener("message", release, { once: true });
  w.addEventListener("error", release, { once: true });
  return w;
}

/** Keeps only 30 ms frames clearly above the noise floor (+12 dB, >= -55 dBFS) + 200 ms padding. */
export function speechOnly(a: Float32Array): Float32Array {
  const hop = 480;
  const nf = Math.floor(a.length / hop);
  if (!nf) return a.subarray(0, 0);
  const db = new Float32Array(nf);
  for (let f = 0; f < nf; f++) {
    let e = 0;
    const base = f * hop;
    for (let i = 0; i < hop; i++) {
      const s = a[base + i];
      e += s * s;
    }
    db[f] = 10 * Math.log10(e / hop + 1e-12);
  }
  const sorted = Float32Array.from(db).sort();
  const floor = sorted[Math.floor(nf * 0.2)];
  const thr = Math.max(-55, floor + 12);
  const keep = new Uint8Array(nf);
  const pad = 7;
  for (let f = 0; f < nf; f++) {
    if (db[f] >= thr) {
      for (let k = Math.max(0, f - pad); k <= Math.min(nf - 1, f + pad); k++) keep[k] = 1;
    }
  }
  let n = 0;
  for (let f = 0; f < nf; f++) if (keep[f]) n += hop;
  const out = new Float32Array(n);
  let pos = 0;
  for (let f = 0; f < nf; f++) {
    if (keep[f]) {
      out.set(a.subarray(f * hop, f * hop + hop), pos);
      pos += hop;
    }
  }
  return out;
}

/** Decodes any browser-supported audio or video file to 16 kHz mono Float32 PCM. */
export async function decodeAudioFileTo16k(file: File | Blob): Promise<Float32Array> {
  const ab = await file.arrayBuffer();
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const tmp = new Ctx();
  let decoded: AudioBuffer;
  try {
    decoded = await tmp.decodeAudioData(ab);
  } finally {
    void tmp.close().catch(() => {});
  }
  const targetLen = Math.max(1, Math.ceil(decoded.duration * 16000));
  const off = new OfflineAudioContext(1, targetLen, 16000);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start(0);
  const rendered = await off.startRendering();
  return rendered.getChannelData(0).slice();
}

/** Encodes 16 kHz mono Float32 PCM chunks into a standard downloadable WAV Blob. */
export function encodeWavBlob(chunks: Float32Array[], sampleRate = 16000): Blob {
  const totalSamples = chunks.reduce((a, c) => a + c.length, 0);
  const buf = new ArrayBuffer(44 + totalSamples * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, "RIFF");
  v.setUint32(4, 36 + totalSamples * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, totalSamples * 2, true);
  let off = 44;
  for (const ch of chunks) {
    for (let i = 0; i < ch.length; i++, off += 2) {
      const s = Math.max(-1, Math.min(1, ch[i]));
      v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
  }
  return new Blob([buf], { type: "audio/wav" });
}

// ── Transcript Formatters & Exporters (TXT / SRT / VTT / JSON) ────────────────
export function wordsToPlainText(words: TinyWord[]): string {
  let out = "";
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w.text === "\n" || w.text === "\n\n") {
      out += w.text;
      continue;
    }
    const prev = i > 0 ? words[i - 1] : null;
    const needSpace = i > 0 && !w.join && prev && prev.text !== "\n" && prev.text !== "\n\n";
    out += (needSpace ? " " : "") + w.text;
  }
  return out.trim();
}

function fmtSrtTime(sec: number, sep: "," | "."): string {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}${sep}${String(r).padStart(3, "0")}`;
}

function groupSubtitleCues(words: TinyWord[], maxChars = 46, maxSec = 4.5): { start: number; end: number; text: string }[] {
  const cues: { start: number; end: number; text: string }[] = [];
  let buf: TinyWord[] = [];
  const flush = () => {
    if (!buf.length) return;
    const txt = wordsToPlainText(buf).replace(/\s+/g, " ").trim();
    if (txt) {
      const start = buf[0].start || 0;
      const last = buf[buf.length - 1];
      const end = Math.max(start + 0.6, (last.end ?? last.start + 0.45) || start + 0.8);
      cues.push({ start, end, text: txt });
    }
    buf = [];
  };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w.text === "\n" || w.text === "\n\n") {
      flush();
      continue;
    }
    if (buf.length) {
      const prev = buf[buf.length - 1];
      const gap = w.start - (prev.end ?? prev.start);
      const curLen = wordsToPlainText(buf).length;
      const dur = w.start - buf[0].start;
      if (gap > 1.0 || curLen + w.text.length + 1 > maxChars || dur >= maxSec || /[.!?؟。]$/.test(prev.text)) {
        flush();
      }
    }
    buf.push(w);
  }
  flush();
  return cues;
}

export function wordsToSrt(words: TinyWord[]): string {
  return groupSubtitleCues(words)
    .map((c, i) => `${i + 1}\n${fmtSrtTime(c.start, ",")} --> ${fmtSrtTime(c.end, ",")}\n${c.text}\n`)
    .join("\n");
}

export function wordsToVtt(words: TinyWord[]): string {
  const body = groupSubtitleCues(words)
    .map((c) => `${fmtSrtTime(c.start, ".")} --> ${fmtSrtTime(c.end, ".")}\n${c.text}\n`)
    .join("\n");
  return `WEBVTT\n\n${body}`;
}

export function wordsToJson(words: TinyWord[], meta: Record<string, unknown> = {}): string {
  return JSON.stringify(
    {
      engine: "tinyasr-wasm",
      ...meta,
      text: wordsToPlainText(words),
      words: words.filter((w) => w.text !== "\n" && w.text !== "\n\n").map((w) => ({
        word: w.text,
        start: Number((w.start || 0).toFixed(3)),
        ...(w.end != null ? { end: Number(w.end.toFixed(3)) } : {}),
      })),
    },
    null,
    2,
  );
}

export function downloadTextFile(filename: string, content: string, mime = "text/plain;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ── Singleton Browser Engine Controller ───────────────────────────────────────
class TinyAsrEngine {
  private worker: Worker | null = null;
  private initPromise: Promise<void> | null = null;
  private loadedModels = new Set<string>();
  private loadingModels = new Map<string, Promise<void>>();
  private listener: WorkerListener = {};

  private lid: Worker | null = null;
  private lidLangs: string[] | null = null;
  private lidSeq = 0;
  private lidWait = new Map<number, (probs: Float32Array | null) => void>();
  private lidInitPromise: Promise<void> | null = null;

  setListener(l: WorkerListener) {
    this.listener = l;
  }

  async ensureReady(onProgress?: (p: DownloadProgress) => void): Promise<void> {
    if (this.worker && this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      const [wasm, vadGz, paraGz] = await Promise.all([
        pickWasm(),
        fetchCachedBytes(`${TINYASR_BASE}/models/silero_vad.onnx.gz`, "Silero VAD", 1.9e6, onProgress),
        fetchCachedBytes(`${TINYASR_BASE}/models/tinypar.tpar.gz`, "TinyPAR", 0.7e6).catch(() => null),
      ]);
      const vad = await gunzip(vadGz);
      const para = paraGz ? await gunzip(paraGz).catch(() => null) : null;
      await new Promise<void>((resolve, reject) => {
        const w = makeWorker(WORKER_SRC);
        this.worker = w;
        const onMsg = (ev: MessageEvent) => {
          const m = ev.data;
          if (m.type === "ready") {
            this.listener.onReady?.(m.threads || 1);
            resolve();
          } else if (m.type === "loaded") {
            this.loadedModels.add(m.file);
            this.listener.onLoaded?.(m.file);
          } else if (m.type === "events") {
            this.listener.onEvents?.(m.ev, m.reset);
          } else if (m.type === "progress") {
            this.listener.onProgress?.(m.done, m.lang);
          } else if (m.type === "filedone") {
            this.listener.onFileDone?.(m.rtf, m.lang);
          } else if (m.type === "stopped") {
            this.listener.onStopped?.();
          } else if (m.type === "error") {
            this.listener.onError?.(m.text);
          }
        };
        w.onmessage = onMsg;
        w.onerror = (e) => reject(new Error(e.message || "TinyASR worker failed"));
        const xfer: Transferable[] = [wasm, vad];
        if (para) xfer.push(para);
        w.postMessage({ type: "init", wasm, vad, para }, xfer);
      });
    })();
    return this.initPromise;
  }

  async ensureLid(): Promise<void> {
    if (this.lidLangs) return;
    if (this.lidInitPromise) return this.lidInitPromise;
    this.lidInitPromise = (async () => {
      const [wasm, modelGz] = await Promise.all([
        pickWasm(),
        fetchCachedBytes(`${TINYASR_BASE}/models/tinylid.bin.gz`),
      ]);
      const model = await gunzip(modelGz);
      await new Promise<void>((resolve) => {
        const w = makeWorker(LID_SRC);
        this.lid = w;
        w.onmessage = (ev: MessageEvent) => {
          const m = ev.data;
          if (m.type === "ready") {
            this.lidLangs = m.langs || [];
            resolve();
          } else if (m.type === "probs") {
            const cb = this.lidWait.get(m.id);
            if (cb) {
              this.lidWait.delete(m.id);
              cb(m.probs || null);
            }
          }
        };
        w.onerror = () => resolve();
        w.postMessage({ type: "init", wasm, model }, [wasm, model]);
      });
    })();
    return this.lidInitPromise;
  }

  async ensureModel(file: string, onProgress?: (p: DownloadProgress) => void): Promise<void> {
    await this.ensureReady(onProgress);
    if (this.loadedModels.has(file)) return;
    const inflight = this.loadingModels.get(file);
    if (inflight) return inflight;
    const spec = TINY_MODELS.find((m) => m.file === file);
    const p = (async () => {
      const label = spec ? `${spec.labelEn}` : file;
      const gz = await fetchCachedBytes(`${TINYASR_BASE}/models/${file}.gz`, label, (spec?.mb || 32) * 1e6, onProgress);
      onProgress?.({ label, loaded: gz.byteLength, total: gz.byteLength, phase: "decompress" });
      const buf = await gunzip(gz);
      onProgress?.({ label, loaded: buf.byteLength, total: buf.byteLength, phase: "load" });
      await new Promise<void>((resolve, reject) => {
        if (!this.worker) return reject(new Error("TinyASR worker not initialized"));
        const prev = this.worker.onmessage;
        const onLoadedCheck = (ev: MessageEvent) => {
          prev?.call(this.worker!, ev);
          if (ev.data?.type === "loaded" && ev.data?.file === file) {
            this.worker!.onmessage = prev;
            resolve();
          } else if (ev.data?.type === "error") {
            this.worker!.onmessage = prev;
            reject(new Error(ev.data.text || "Model load error"));
          }
        };
        this.worker.onmessage = onLoadedCheck;
        this.worker.postMessage({ type: "model", file, buf }, [buf]);
      });
    })().finally(() => {
      this.loadingModels.delete(file);
    });
    this.loadingModels.set(file, p);
    return p;
  }

  async detectLanguage(pcm16k: Float32Array, minSec: number, minP: number): Promise<LidResult | null> {
    await this.ensureLid().catch(() => {});
    if (!this.lid || !this.lidLangs || !this.lidLangs.length) return null;
    const sp = speechOnly(pcm16k);
    if (sp.length < minSec * 16000) return null;
    const clip = sp.slice(0, Math.min(sp.length, 30 * 16000));
    const id = ++this.lidSeq;
    const probs = await new Promise<Float32Array | null>((resolve) => {
      this.lidWait.set(id, resolve);
      this.lid!.postMessage({ type: "predict", id, x: clip }, [clip.buffer]);
    });
    if (!probs) return null;
    const top = Array.from(probs)
      .map((p, i) => ({ lang: this.lidLangs![i], p }))
      .sort((a, b) => b.p - a.p)
      .slice(0, 5);
    return { lang: top[0].lang, p: top[0].p, sure: top[0].p >= minP, top };
  }

  startStream(file: string, lang: string) {
    this.worker?.postMessage({ type: "start", file, lang });
  }

  pushAudio(chunk16k: Float32Array) {
    const copy = chunk16k.slice();
    this.worker?.postMessage({ type: "audio", x: copy }, [copy.buffer]);
  }

  replayStream(file: string, lang: string, chunks: Float32Array[], finish = false) {
    this.worker?.postMessage({ type: "replay", file, lang, chunks: chunks.map((c) => c.slice()), finish });
  }

  stopStream() {
    this.worker?.postMessage({ type: "stop" });
  }

  transcribePcmFile(file: string, lang: string, pcm16k: Float32Array) {
    const copy = pcm16k.slice();
    this.worker?.postMessage({ type: "file", file, lang, x: copy }, [copy.buffer]);
  }

  resolveLang(optId: string, fallbackUiLang: string): { file: string; lang: string; isAuto: boolean } {
    const opt = TINY_LANG_OPTIONS.find((o) => o.id === optId);
    if (opt && opt.modelFile && opt.lang) return { file: opt.modelFile, lang: opt.lang, isAuto: false };
    const mapped = MODEL_BY_LANG[fallbackUiLang] || MODEL_BY_LANG.fa;
    return { file: mapped.file, lang: mapped.lang, isAuto: optId === "auto" };
  }

  pickLidModel(lid: LidResult): { file: string; lang: string; p: number; detected: string } | null {
    const hit = lid.top.find((t) => t.lang in MODEL_BY_LANG && t.p >= (lid.sure ? 0.1 : LID_MOVE));
    if (!hit) return null;
    const m = MODEL_BY_LANG[hit.lang];
    return { file: m.file, lang: m.lang, p: hit.p, detected: hit.lang };
  }

  lidChecks() {
    return LID_AT;
  }
}

export const tinyAsr = new TinyAsrEngine();

// ── Live Microphone Capture (device-native rate -> 16 kHz AudioWorklet) ─────────
export type MicHandle = { stop: () => void };

export async function openTinyMic(onChunk: (pcm16k: Float32Array) => void): Promise<MicHandle> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Microphone access is not available in this browser.");
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  const proc = `class P extends AudioWorkletProcessor{constructor(){super();this.r=sampleRate/16000;this.t=0;this.p=0;this.q=0;this.o=[]}
process(i){const c=i[0][0];if(!c)return true;const r=this.r,n=c.length,x=new Float32Array(n);
for(let j=0;j<n;j++){const a=j>0?c[j-1]:this.p,b=c[j],d=j+1<n?c[j+1]:c[j];x[j]=r>=2?(a+b+d)/3:b}
let t=this.t;while(t<n-1){const k=Math.floor(t),f=t-k,a=k<0?this.q:x[k];this.o.push(a+(x[k+1]-a)*f);t+=r}
this.t=t-n;this.p=c[n-1];this.q=x[n-1];
if(this.o.length>=640){const o=Float32Array.from(this.o);this.o=[];this.port.postMessage(o,[o.buffer])}return true}}
registerProcessor("aifekr-tinyasr-p",P)`;
  const modUrl = URL.createObjectURL(new Blob([proc], { type: "text/javascript" }));
  try {
    await ctx.audioWorklet.addModule(modUrl);
  } finally {
    URL.revokeObjectURL(modUrl);
  }
  const src = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, "aifekr-tinyasr-p");
  node.port.onmessage = (ev: MessageEvent) => onChunk(ev.data as Float32Array);
  src.connect(node);
  if (ctx.state === "suspended") await ctx.resume();
  return {
    stop: () => {
      node.port.onmessage = null;
      src.disconnect();
      node.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close().catch(() => {});
    },
  };
}

export function tinyAsrSupported(): boolean {
  return typeof window !== "undefined" && typeof WebAssembly === "object" && typeof DecompressionStream !== "undefined" && typeof Worker !== "undefined";
}
