"use client";
// V2 voice studio laid out like the reference design: hero, ask bar and suggestion chips, a settings
// column with the credit estimate, the script editor with preview player, the approved voices, a
// segment timeline and an assistant column. Everything reads and writes /api/voice-studio; there
// is no speed or background-music control because the studio cannot do either yet.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  AudioLines, BookOpen, ChevronDown, ChevronLeft, ChevronRight, Coins, Copy, Download, FileAudio, FileText, Gauge, Globe, Headphones,
  Languages, Loader2, Megaphone, Mic, MessageSquareText, Pause, Play, Plus, Podcast, Save, Send, SlidersHorizontal, Sparkles, User, Users, Wand2,
} from "lucide-react";
import { creditsFor, estimatedSeconds, graphemes, splitProject, type VoicePolicy } from "@/lib/voice";
import { useApp } from "./providers";
import { Modal } from "./ui";

type Project = { id: string; name: string; text: string; language: string; archivedAt: string | null; updatedAt: string };
type Generation = { id: string; status: string; segmentIndex: number; durationMs: number | null; chargedCredits: number; waveform: string | null; createdAt: string; errorCode: string | null };
type Settings = { stability?: number; style?: number; use_speaker_boost?: boolean; emotion?: string };
type Model = { id: string; name: string; languages: { id: string; name: string }[]; maxCharacters: number; style: boolean; speakerBoost: boolean };
type Voice = { id: string; name: string; preview: string | null; labels: Record<string, string> };
type Choice = { voiceId: string; modelId: string; settings: Settings };
export type VoiceStudioData = {
  outage?: boolean;
  access?: { planAllowed: boolean; storageReady: boolean; trialRemaining?: number; trialMaxSeconds?: number };
  policy: VoicePolicy & { trialFree?: boolean };
  catalog: { models: Model[]; voices: Voice[] } | null;
  credits: number;
  projects: Project[];
};
export type VoiceStudioCtx = {
  data: VoiceStudioData; lang: string; err: (code: string) => string;
  post: (body: unknown) => Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  load: () => Promise<unknown>; active: string; setActive: (id: string) => void; choice: Choice; setChoice: (c: Choice) => void;
};

const EMOTIONS: [string, string][] = [["", "بدون حالت خاص"], ["calm", "آرام"], ["serious", "جدی و محترم"], ["happy", "شاد"], ["excited", "هیجان‌زده"], ["sad", "غمگین"], ["whispers", "نجواگونه"]];
const supportsEmotion = (modelId: string) => /^eleven_v(3|4)/.test(modelId);
const CHIPS: [typeof Megaphone, string, string][] = [
  [Megaphone, "تولید تیزر تبلیغاتی", "به AIFekr خوش آمدید؛ جایی که ایده‌های شما با هوش مصنوعی به محتوای حرفه‌ای تبدیل می‌شود."],
  [Languages, "دوبله و بومی‌سازی ویدیو", "متن ویدیوی خود را اینجا بگذارید تا با صدای طبیعی فارسی خوانده شود."],
  [BookOpen, "روایت کتاب یا مقاله", "فصل اول. آن روز صبح، شهر آرام‌تر از همیشه بود و…"],
  [Podcast, "تولید پادکست", "به قسمت تازهٔ پادکست ما خوش آمدید. امروز دربارهٔ موضوعی حرف می‌زنیم که…"],
  [MessageSquareText, "ساخت پیام صوتی هوشمند", "سلام، از تماس شما سپاسگزاریم. همکاران ما به‌زودی پاسخگوی شما خواهند بود."],
];
const HELP: [typeof FileText, string, string][] = [
  [FileText, "تولید متن (اسکریپت)", "یک متن کوتاه و روان برای خوانده‌شدن با صدا بنویس، حدود ۳۰ ثانیه، دربارهٔ: "],
  [User, "انتخاب بهترین گوینده", "برای این متن چه نوع صدایی (زن/مرد، گرم/رسمی، سن) مناسب‌تر است؟ متن: "],
  [AudioLines, "بهبود لحن و احساس متن", "لحن این متن را برای گویندگی گرم و حرفه‌ای کن: "],
];

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const bars = (wave: string | null) => { try { const x = JSON.parse(wave || "[]"); return Array.isArray(x) ? (x as number[]) : []; } catch { return []; } };

export function VoiceStudioV2({ v }: { v: VoiceStudioCtx }) {
  const { n } = useApp();
  const { data, lang, err, post, load, active, setActive, choice, setChoice } = v;
  const query = useSearchParams();
  const policy = data.policy;
  const projects = data.projects.filter((p) => !p.archivedAt);
  const project = projects.find((p) => p.id === active);
  const [ask, setAsk] = useState("");
  const [name, setName] = useState(project?.name ?? "پروژهٔ صوتی تازه");
  const [text, setText] = useState(project?.text ?? (query.get("new") === "1" ? query.get("prompt") || "" : ""));
  const [language, setLanguage] = useState(project?.language ?? lang);
  const [tab, setTab] = useState<"text" | "preview" | "output">("text");
  const [segment, setSegment] = useState(0);
  const [generations, setGenerations] = useState<Generation[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [openHelp, setOpenHelp] = useState(-1);
  const [playing, setPlaying] = useState("");
  const [pos, setPos] = useState({ t: 0, d: 0 });
  const preview = useRef<HTMLAudioElement | null>(null);
  const main = useRef<HTMLAudioElement | null>(null);
  const rail = useRef<HTMLDivElement | null>(null);
  const editor = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (query.get("new") === "1") return;
    setName(project?.name ?? "پروژهٔ صوتی تازه"); setText(project?.text ?? ""); setLanguage(project?.language ?? lang); setSegment(0); setGenerations([]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id]);

  // Catalog for the chosen language.
  const allowed = data.catalog?.models.filter((m) => policy.allowedModels.includes(m.id)) || [];
  const models = allowed.filter((m) => m.languages.some((l) => l.id === language));
  const langNames = new Map(allowed.flatMap((m) => m.languages.map((l) => [l.id, l.name] as const)));
  const languages = langNames.size ? [...langNames.keys()] : [language];
  const modelId = models.some((m) => m.id === choice.modelId) ? choice.modelId : models[0]?.id ?? "";
  const model = models.find((m) => m.id === modelId);
  const voices = data.catalog?.voices.filter((x) => !policy.allowedVoices.length || policy.allowedVoices.includes(x.id)) || [];
  const voice = voices.find((x) => x.id === choice.voiceId);
  const settings = choice.settings;

  const segments = useMemo(() => { try { return splitProject(text, language, policy.maxDurationSeconds || 60, model?.maxCharacters || 5000); } catch { return [] as string[]; } }, [text, language, policy.maxDurationSeconds, model?.maxCharacters]);
  const seconds = segments.map((s) => estimatedSeconds(s, language));
  const total = seconds.reduce((a, b) => a + b, 0);
  const freeSample = !data.access?.planAllowed && !!policy.trialFree && (data.access?.trialRemaining ?? 0) > 0;
  const price = (s: number) => (freeSample || !s ? 0 : creditsFor(s, policy, modelId || undefined));
  const totalCost = seconds.reduce((a, s) => a + price(s), 0);
  const selected = segments[segment] || "";
  const cost = price(seconds[segment] || 0);
  const reserved = freeSample ? 0 : creditsFor(policy.maxDurationSeconds || 60, policy, modelId || undefined);
  const a = data.access;
  const blocked = !policy.enabled ? err("VOICE_STUDIO_DISABLED")
    : data.outage ? err("VOICE_TEMPORARILY_UNAVAILABLE")
    : a && !a.planAllowed && !(a.trialRemaining ?? 0) ? err(policy.paidAccess ? "CREDITS_TO_CONTINUE" : "PLAN_REQUIRED")
    : !text.trim() ? "اول متن گویندگی را بنویس."
    : !choice.voiceId ? "یک گوینده انتخاب کن."
    : !model ? "برای این زبان مدل فعالی نیست."
    : graphemes(text) > policy.maxCharacters ? err("PROJECT_TEXT_TOO_LONG")
    : data.credits < reserved ? err("INSUFFICIENT_CREDITS") : "";

  const pending = generations.some((g) => g.status === "QUEUED" || g.status === "RUNNING");
  const ready = generations.filter((g) => g.status === "READY");
  const latest = ready[0];
  const history = useCallback(async () => {
    if (!project) return;
    const r = await fetch(`/api/voice-studio?project=${encodeURIComponent(project.id)}`, { cache: "no-store" });
    if (r.ok) setGenerations((await r.json()).generations || []);
  }, [project]);
  useEffect(() => {
    const first = setTimeout(() => void history(), 0);
    const timer = setInterval(() => { if (document.visibilityState === "visible") void history(); }, pending ? 1500 : 15000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [history, pending]);
  const wasPending = useRef(false);
  useEffect(() => { if (wasPending.current && !pending) void load().catch(() => {}); wasPending.current = pending; }, [pending, load]);

  function startFrom(value: string) {
    const t = value.trim();
    if (!t) return;
    setActive(""); setName("پروژهٔ صوتی تازه"); setText(t); setSegment(0); setGenerations([]); setTab("text"); setAsk("");
    requestAnimationFrame(() => editor.current?.focus());
  }
  async function save() {
    const d = await post({ action: "save", ...(project ? { id: project.id } : {}), name: name.trim() || "پروژهٔ صوتی", text, language });
    setActive(d.project.id);
    await load();
    return d.project as Project;
  }
  async function saveOnly() {
    setBusy(true);
    try { await save(); toast.success("پروژه ذخیره شد"); } catch (e) { toast.error(err((e as Error).message)); } finally { setBusy(false); }
  }
  async function generate() {
    setConfirm(false); setBusy(true); setTab("output");
    try {
      const saved = await save();
      const fingerprint = JSON.stringify({ projectId: saved.id, text, segment, voiceId: choice.voiceId, modelId, settings });
      const storageKey = `aifekr-voice-request:${saved.id}`;
      let pendingKey: { fingerprint: string; key: string } | null = null;
      try { pendingKey = JSON.parse(sessionStorage.getItem(storageKey) || "null"); } catch {}
      if (!pendingKey || pendingKey.fingerprint !== fingerprint) pendingKey = { fingerprint, key: crypto.randomUUID() };
      sessionStorage.setItem(storageKey, JSON.stringify(pendingKey));
      const queued = await post({ action: "generate", projectId: saved.id, segmentIndex: segment, voiceId: choice.voiceId, modelId, idempotencyKey: pendingKey.key, settings });
      sessionStorage.removeItem(storageKey);
      setGenerations((g) => [queued.generation, ...g.filter((x) => x.id !== queued.generation.id)]);
      await load();
      toast.success("در صف ساخت قرار گرفت");
    } catch (e) { toast.error(err((e as Error).message)); } finally { setBusy(false); }
  }
  function listen(id: string, src: string) {
    const el = preview.current;
    if (!el) return;
    if (playing === id) { el.pause(); return; }
    el.src = src;
    void el.play().then(() => setPlaying(id)).catch(() => setPlaying(""));
  }
  function toggleMain() {
    const el = main.current;
    if (!el) return;
    if (el.paused) void el.play().catch(() => toast.error("پخش ممکن نشد")); else el.pause();
  }
  const [mainPlaying, setMainPlaying] = useState(false);
  const wave = latest ? bars(latest.waveform) : [];
  const progress = pos.d ? pos.t / pos.d : 0;

  return (
    <div className="v2-vs">
      <header className="v2-vs-hero">
        <div className="v2-vs-hero-text">
          <span className="v2-studio-badge"><Sparkles size={14} />تولید صدا با هوش مصنوعی</span>
          <h1><span className="v2-vs-hero-icon" aria-hidden="true"><AudioLines size={28} /></span>استودیوی صدا</h1>
          <p>ساخت صدا، دوبله، روایت و تولید محتوای صوتی حرفه‌ای با هوش مصنوعی</p>
        </div>
        <div className="v2-vs-mic" aria-hidden="true">
          <div className="v2-vs-mic-wave">{Array.from({ length: 34 }, (_, i) => <i key={i} style={{ height: `${18 + Math.abs(Math.sin(i * 0.7)) * 70}%` }} />)}</div>
          <span className="v2-vs-mic-ring" /><Mic size={96} strokeWidth={1.2} />
        </div>
      </header>

      <form className="v2-vs-ask" onSubmit={(e) => { e.preventDefault(); startFrom(ask); }}>
        <div className="v2-vs-ask-body">
          <h2>چه صدایی می‌خواهی بسازی؟</h2>
          <div className="v2-studio-bar">
            <textarea rows={1} value={ask} onChange={(e) => setAsk(e.target.value)} aria-label="چه صدایی می‌خواهی بسازی؟"
              placeholder="مثلاً: برای معرفی محصول جدیدمان یک تیزر حرفه‌ای، گرم و متقاعدکننده به زبان فارسی تولید کن."
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); startFrom(ask); } }} />
            <button type="submit" className="v2-studio-send" disabled={!ask.trim()} aria-label="شروع پروژه با این متن"><Send size={18} /></button>
          </div>
        </div>
        <div className="v2-vs-ask-art" aria-hidden="true"><Headphones size={88} strokeWidth={1.2} /></div>
      </form>

      <div className="v2-vs-chips">
        <span><Sparkles size={15} />پیشنهادهای هوشمند صوتی</span>
        {CHIPS.map(([I, label, value]) => <button type="button" key={label} onClick={() => startFrom(value)}><I size={15} />{label}</button>)}
      </div>

      <div className="v2-vs-grid">
        {/* Assistant (right in RTL) */}
        <aside className="v2-vs-assist">
          <section className="v2-vs-card">
            <h3><Sparkles size={17} />دستیار هوشمند صدا</h3>
            <p className="v2-vs-sub">با هوش مصنوعی، صدای حرفه‌ای‌تری بساز</p>
            {HELP.map(([I, label, prompt], i) => (
              <div className={"v2-vs-acc" + (openHelp === i ? " open" : "")} key={label}>
                <button type="button" aria-expanded={openHelp === i} onClick={() => setOpenHelp(openHelp === i ? -1 : i)}><I size={16} /><span>{label}</span><ChevronDown size={15} /></button>
                {openHelp === i && <div><p>در گفتگو کمک بگیر و نتیجه را در ویرایشگر بگذار.</p><Link href={`/chat?prompt=${encodeURIComponent(prompt + (text.trim().slice(0, 600) || ""))}`}>باز کردن در گفتگو</Link></div>}
              </div>
            ))}
            <div className={"v2-vs-acc" + (openHelp === 9 ? " open" : "")}>
              <button type="button" aria-expanded={openHelp === 9} onClick={() => setOpenHelp(openHelp === 9 ? -1 : 9)}><Coins size={16} /><span>برآورد اعتبار</span><ChevronDown size={15} /></button>
              {openHelp === 9 && <div><p>هزینه بر اساس طول واقعی صدای ساخته‌شده است؛ ذخیرهٔ استفاده‌نشده برمی‌گردد. موجودی: {n(data.credits)}</p></div>}
            </div>
          </section>
          <section className="v2-vs-card v2-vs-tip">
            <Wand2 size={18} />
            <p>می‌توانم از روی ایدهٔ شما متن حرفه‌ای تولید کنم و بهترین گوینده را پیشنهاد بدهم.</p>
            <Link href={`/chat?prompt=${encodeURIComponent(HELP[0][2])}`}>شروع در گفتگو</Link>
          </section>
        </aside>

        {/* Center */}
        <div className="v2-vs-center">
          <div className="v2-vs-row">
            <section className="v2-vs-card v2-vs-editor">
              <div className="v2-vs-tabs" role="tablist">
                {([["text", FileText, "متن"], ["preview", Headphones, "پیش‌نمایش"], ["output", Download, "خروجی"]] as const).map(([id, I, label]) => (
                  <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}><I size={16} />{label}</button>
                ))}
              </div>
              {tab === "text" && (
                <>
                  <div className="v2-vs-proj">
                    <select aria-label="پروژهٔ صوتی" value={project?.id || ""} onChange={(e) => setActive(e.target.value)}>
                      <option value="">پروژهٔ تازه</option>
                      {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    <input aria-label="نام پروژه" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
                  </div>
                  <textarea ref={editor} className="v2-vs-text" dir="auto" value={text} maxLength={400000} placeholder="متن گویندگی را اینجا بنویس یا بچسبان…" aria-label="متن گویندگی"
                    onChange={(e) => { setText(e.target.value); setSegment(0); }} />
                  <div className="v2-vs-foot">
                    <span className={graphemes(text) > policy.maxCharacters ? "over" : ""}>{n(graphemes(text))} / {n(policy.maxCharacters)} کاراکتر</span>
                    <span>
                      <button type="button" aria-label="کپی متن" disabled={!text} onClick={() => void navigator.clipboard.writeText(text).then(() => toast.success("کپی شد"))}><Copy size={15} /></button>
                      <button type="button" aria-label="ذخیرهٔ پروژه" disabled={busy || !text.trim()} onClick={() => void saveOnly()}><Save size={15} /></button>
                    </span>
                  </div>
                </>
              )}
              {tab === "preview" && (
                <ol className="v2-vs-segs">
                  {segments.length ? segments.map((s, i) => (
                    <li key={i} className={i === segment ? "on" : ""}><button type="button" onClick={() => setSegment(i)}><b>بخش {n(i + 1)}</b><span dir="auto">{s.slice(0, 140)}{s.length > 140 ? "…" : ""}</span><small>≈ {n(Math.ceil(seconds[i]))} ثانیه · {n(price(seconds[i]))} اعتبار</small></button></li>
                  )) : <p className="v2-vs-empty">متنی برای تقسیم به بخش‌ها نیست.</p>}
                </ol>
              )}
              {tab === "output" && (
                <ul className="v2-vs-out">
                  {busy && <li><Loader2 size={16} className="spin" />در حال ارسال…</li>}
                  {generations.length ? generations.map((g) => (
                    <li key={g.id}>
                      <b>بخش {n(g.segmentIndex + 1)}</b>
                      <span className={"v2-vs-st st-" + g.status.toLowerCase()}>{({ READY: "آماده", QUEUED: "در صف", RUNNING: "در حال ساخت", REVIEW: "در بررسی", FAILED: "ناموفق", CANCELLED: "لغوشده" } as Record<string, string>)[g.status] || g.status}</span>
                      {g.durationMs ? <small>{n(Math.round(g.durationMs / 100) / 10)} ثانیه · {n(g.chargedCredits)} اعتبار</small> : null}
                      {g.errorCode && <small>{err(g.errorCode)}</small>}
                      {g.status === "READY" && <a href={`/api/voice-studio?audio=${g.id}&download=1`}><Download size={14} />MP3</a>}
                    </li>
                  )) : !busy && <p className="v2-vs-empty">{project ? "هنوز صدایی برای این پروژه ساخته نشده." : "بعد از اولین ساخت، فایل‌ها اینجا می‌آیند."}</p>}
                </ul>
              )}
            </section>

            <section className="v2-vs-card v2-vs-player">
              <h3><Sparkles size={16} />{latest ? `پیش‌نمایش ${project?.name || ""}` : "پیش‌نمایش صدا"}</h3>
              <div className="v2-vs-player-main">
                <button type="button" className="v2-vs-play" disabled={!latest} onClick={toggleMain} aria-label={mainPlaying ? "توقف" : "پخش"}>{mainPlaying ? <Pause size={22} /> : <Play size={22} />}</button>
                <div className="v2-vs-wave" aria-hidden="true">
                  {(wave.length ? wave : Array.from({ length: 60 }, () => 0.06)).map((x, i, all) => <i key={i} className={i / all.length < progress ? "done" : ""} style={{ height: `${Math.max(6, x * 100)}%` }} />)}
                </div>
              </div>
              <div className="v2-vs-time">
                <span>{fmt(pos.t)} / {fmt(pos.d || (latest?.durationMs ?? 0) / 1000)}</span>
                <input type="range" min={0} max={pos.d || 1} step={0.1} value={pos.t} disabled={!latest} aria-label="جابه‌جایی در صدا"
                  onChange={(e) => { if (main.current) main.current.currentTime = Number(e.target.value); }} />
                {latest && <a href={`/api/voice-studio?audio=${latest.id}&download=1`} aria-label="دانلود MP3"><Download size={16} /></a>}
              </div>
              {!latest && <p className="v2-vs-empty">{pending ? "در حال ساخت صدا…" : "بعد از ساخت، صدا اینجا پخش می‌شود."}</p>}
              {latest && <audio ref={main} preload="none" src={`/api/voice-studio?audio=${latest.id}`} onPlay={() => setMainPlaying(true)} onPause={() => setMainPlaying(false)} onEnded={() => setMainPlaying(false)}
                onTimeUpdate={(e) => setPos({ t: e.currentTarget.currentTime, d: e.currentTarget.duration || 0 })} onLoadedMetadata={(e) => setPos({ t: 0, d: e.currentTarget.duration || 0 })} />}
            </section>
          </div>

          <section className="v2-vs-voices">
            <div className="v2-vs-head">
              <h3><Users size={18} />گویندگان</h3>
              <span>{n(voices.length)} صدای تأییدشده</span>
            </div>
            <div className="v2-vs-rail-wrap">
              <button type="button" className="v2-vs-nav" aria-label="قبلی" onClick={() => rail.current?.scrollBy({ left: 220, behavior: "smooth" })}><ChevronRight size={18} /></button>
              <div className="v2-vs-rail" ref={rail}>
                {voices.map((x) => {
                  const [title, subtitle] = x.name.split(" - ");
                  const on = x.id === choice.voiceId;
                  const desc = subtitle || [x.labels.gender === "female" ? "زن" : x.labels.gender === "male" ? "مرد" : "", x.labels.accent, x.labels.description || x.labels.age].filter(Boolean).join("، ");
                  return (
                    <article key={x.id} className={"v2-vs-voice" + (on ? " on" : "")}>
                      <button type="button" className="v2-vs-voice-pick" aria-pressed={on} onClick={() => setChoice({ ...choice, voiceId: x.id })}>
                        <span className={"v2-vs-ava g-" + (x.labels.gender || "n")}>{(title || "?").trim().charAt(0)}</span>
                        <strong dir="auto"><AudioLines size={14} />{title}</strong>
                        <small dir="auto">{desc || "صدای تأییدشده"}</small>
                      </button>
                      {x.preview ? <button type="button" className="v2-vs-voice-play" aria-label={`شنیدن نمونهٔ ${title}`} onClick={() => listen(x.id, x.preview!)}>{playing === x.id ? <Pause size={14} /> : <Play size={14} />}</button> : null}
                    </article>
                  );
                })}
                {!voices.length && <p className="v2-vs-empty">فهرست صداها در دسترس نیست.</p>}
              </div>
              <button type="button" className="v2-vs-nav" aria-label="بعدی" onClick={() => rail.current?.scrollBy({ left: -220, behavior: "smooth" })}><ChevronLeft size={18} /></button>
            </div>
            <audio ref={preview} hidden onEnded={() => setPlaying("")} onPause={() => setPlaying("")} />
          </section>

          <section className="v2-vs-card v2-vs-timeline">
            <div className="v2-vs-head"><h3><SlidersHorizontal size={17} />خط زمانی بخش‌ها</h3><span>≈ {fmt(total)}</span></div>
            <div className="v2-vs-ruler" aria-hidden="true">{Array.from({ length: 5 }, (_, i) => <span key={i}>{fmt((total * i) / 4)}</span>)}</div>
            <div className="v2-vs-track">
              <span className="v2-vs-track-label"><Mic size={15} />گوینده</span>
              <div className="v2-vs-lane">
                {segments.length ? segments.map((_, i) => {
                  const g = generations.find((x) => x.segmentIndex === i && x.status === "READY");
                  return (
                    <button type="button" key={i} title={`بخش ${i + 1}`} className={"v2-vs-clip" + (g ? " ready" : "") + (i === segment ? " on" : "")} style={{ flexGrow: seconds[i] }} onClick={() => setSegment(i)}>
                      <span>بخش {n(i + 1)}</span>
                      {g && <i aria-hidden="true">{bars(g.waveform).slice(0, 40).map((h, j) => <b key={j} style={{ height: `${Math.max(10, h * 100)}%` }} />)}</i>}
                    </button>
                  );
                }) : <p className="v2-vs-empty">با نوشتن متن، بخش‌ها اینجا نشان داده می‌شوند.</p>}
              </div>
            </div>
          </section>
        </div>

        {/* Settings (left in RTL) */}
        <aside className="v2-vs-settings">
          <section className="v2-vs-card">
            <h3><SlidersHorizontal size={18} />تنظیمات پروژهٔ صدا</h3>
            <label className="v2-vs-field"><span><Mic size={16} />نوع صدا</span>
              <select value={modelId} onChange={(e) => setChoice({ ...choice, modelId: e.target.value, settings: {} })}>{!models.length && <option value="">—</option>}{models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
            <label className="v2-vs-field"><span><User size={16} />گوینده</span>
              <select value={choice.voiceId} onChange={(e) => setChoice({ ...choice, voiceId: e.target.value })}>{!voices.length && <option value="">—</option>}{voices.map((x) => <option key={x.id} value={x.id}>{x.name.split(" - ")[0]}</option>)}</select></label>
            {supportsEmotion(modelId) && (
              <label className="v2-vs-field"><span><AudioLines size={16} />لحن و احساس</span>
                <select value={settings.emotion ?? ""} onChange={(e) => setChoice({ ...choice, settings: { ...settings, emotion: e.target.value || undefined } })}>{EMOTIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
            )}
            <label className="v2-vs-field"><span><Globe size={16} />زبان</span>
              <select value={language} onChange={(e) => { setLanguage(e.target.value); setSegment(0); }}>{languages.map((id) => <option key={id} value={id}>{id === "fa" ? "فارسی" : langNames.get(id) || id}</option>)}</select></label>
            <label className="v2-vs-field v2-vs-range"><span><Gauge size={16} />ثبات صدا</span>
              <input type="range" min="0" max="1" step={modelId === "eleven_v3" ? "0.5" : "0.1"} value={settings.stability ?? 0.5} onChange={(e) => setChoice({ ...choice, settings: { ...settings, stability: Number(e.target.value) } })} />
              <b>{n(Math.round((settings.stability ?? 0.5) * 10) / 10)}</b></label>
            {segments.length > 1 && (
              <label className="v2-vs-field"><span><FileText size={16} />بخش برای ساخت</span>
                <select value={segment} onChange={(e) => setSegment(Number(e.target.value))}>{segments.map((_, i) => <option key={i} value={i}>{n(i + 1)} از {n(segments.length)}</option>)}</select></label>
            )}
            <div className="v2-vs-field static"><span><FileAudio size={16} />فرمت خروجی</span><b>MP3 (۱۲۸ کیلوبیت)</b></div>
          </section>
          <section className="v2-vs-card v2-vs-cost">
            <h3><Coins size={18} />برآورد اعتبار</h3>
            <p>حدود <b>{n(segments.length > 1 ? cost : totalCost)} اعتبار</b>{segments.length > 1 && <> برای این بخش · کل متن {n(totalCost)}</>}</p>
            <small>{freeSample ? "نمونهٔ رایگان؛ کردیتی کسر نمی‌شود." : `بر اساس طول متن: ≈ ${fmt(total)} · موجودی ${n(data.credits)}`}</small>
          </section>
          <button type="button" className="v2-vs-go" disabled={busy || pending || !!blocked || !selected} onClick={() => setConfirm(true)}>
            {busy || pending ? <Loader2 size={20} className="spin" /> : <Sparkles size={20} />}{busy ? "در حال ارسال…" : pending ? "در حال ساخت…" : "تولید صدا با هوش مصنوعی"}
          </button>
          {blocked && !busy && !pending && <p className="v2-vs-block" role="status">{blocked}</p>}
          {project && <Link className="v2-vs-more" href="/voice-studio?tab=history"><Plus size={14} />همهٔ فایل‌های صوتی</Link>}
        </aside>
      </div>

      {confirm && (
        <Modal title="آماده‌ای صدا را بسازی؟" onClose={() => setConfirm(false)}>
          <p dir="auto">{selected.slice(0, 280)}{selected.length > 280 ? "…" : ""}</p>
          <dl className="cost-summary">
            <dt>گوینده</dt><dd>{voice?.name || "—"}</dd>
            <dt>طول تقریبی</dt><dd>≈ {n(Math.ceil(seconds[segment] || 0))} ثانیه</dd>
            <dt>هزینهٔ تقریبی</dt><dd>✦ {n(cost)}</dd>
            <dt>بیشترین مبلغ رزرو</dt><dd>✦ {n(reserved)}</dd>
            <dt>موجودی</dt><dd>{n(data.credits)}</dd>
          </dl>
          <button type="button" className="v2-vs-go" onClick={() => void generate()}>تأیید و ساخت</button>
        </Modal>
      )}
    </div>
  );
}
