"use client";
// Content studio (V2, social): idea → three angles → approved script → one version per channel →
// quality review → manual publish queue. Three gates wait for the owner: the angle, the script and
// the hand-off to the queue. Built only on existing main-site endpoints:
//   /api/social/content-ideas, /api/social/brand-profile, /api/social/generate (credits: social.generate),
//   /api/social/quality (free scoring), /api/social/instagram/schedule (manual queue, never auto-publishes).
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "@/components/site-link";
import { toast } from "sonner";
import { CalendarPlus, Check, ClipboardCopy, Lightbulb, Megaphone, PenLine, RefreshCw, Repeat2, ShieldCheck, Sparkles, Wand2 } from "lucide-react";
import { useApp } from "./providers";

type Mode = "idea" | "repurpose" | "campaign";
type Idea = { title: string; format?: string; why?: string };
type Section = { title: string; body: string };
type Quality = { score: number; band: string; findings: { code: string; message: string }[] };
type Channel = { id: string; fa: string; en: string; platform: string };
const CHANNELS: Channel[] = [
  { id: "instagram", fa: "اینستاگرام (پست)", en: "Instagram post", platform: "Instagram" },
  { id: "reels", fa: "ریلز (متن گوینده)", en: "Reels script", platform: "Instagram Reels" },
  { id: "story", fa: "استوری", en: "Story", platform: "Instagram Story" },
  { id: "telegram", fa: "تلگرام", en: "Telegram", platform: "Telegram" },
  { id: "linkedin", fa: "لینکدین", en: "LinkedIn", platform: "LinkedIn" },
  { id: "email", fa: "ایمیل", en: "Email", platform: "Email newsletter" },
];
const GOALS = [["معرفی محصول یا قابلیت", "Launch a product or feature"], ["سوق به خرید", "Drive purchases"], ["مناسبت یا چالش", "Occasion or challenge"]];

/** Splits the generator's markdown into "## " sections. */
function sections(md: string): Section[] {
  return md.split(/\n(?=##\s)/).map((s) => s.trim()).filter((s) => s.startsWith("##"))
    .map((s) => { const [head, ...rest] = s.split("\n"); return { title: head.replace(/^##\s*/, "").trim(), body: rest.join("\n").trim() }; });
}
/** The post text from one generated section ("**متن:**" block), else the whole section. */
function postText(body: string) {
  const m = body.match(/\*\*(?:متن|Text)[^*]*\*\*\s*([\s\S]*?)(?=\n\*\*|$)/);
  return (m ? m[1] : body).trim();
}
function hashtagsOf(body: string) {
  const m = body.match(/\*\*(?:هشتگ‌ها|Hashtags)[^*]*\*\*\s*(.+)/);
  return m ? m[1].trim() : "";
}

/** Calls the credit-charged generator and returns the full streamed text. */
async function generate(payload: Record<string, unknown>, onText?: (t: string) => void) {
  const r = await fetch("/api/social/generate", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  if (!r.ok || !r.body) throw new Error((await r.json().catch(() => ({}))).error || String(r.status));
  const reader = r.body.getReader(); const dec = new TextDecoder();
  let buf = "", out = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n"); buf = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const raw = line.slice(5).trim();
      if (!raw || raw === "[DONE]") continue;
      try { const d = JSON.parse(raw); if (d.error) throw new Error(d.error); if (typeof d.text === "string") { out += d.text; onText?.(out); } }
      catch (e) { if (e instanceof Error && e.message && !e.message.startsWith("Unexpected")) throw e; }
    }
  }
  return out;
}

export function ContentStudioV2() {
  const { fa, n } = useApp();
  const t = (a: string, b: string) => (fa ? a : b);
  const [mode, setMode] = useState<Mode>("idea");
  const [topic, setTopic] = useState("");
  const [source, setSource] = useState("");
  const [goal, setGoal] = useState(0);
  const [tone, setTone] = useState(fa ? "صمیمی و حرفه‌ای" : "friendly and professional");
  const [brand, setBrand] = useState("");
  const [industry, setIndustry] = useState("");
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [cost, setCost] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [stream, setStream] = useState("");
  const [angles, setAngles] = useState<Section[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [script, setScript] = useState("");
  const [tags, setTags] = useState("");
  const [approved, setApproved] = useState(false);
  const [chosen, setChosen] = useState<string[]>(["instagram", "telegram"]);
  const [versions, setVersions] = useState<Record<string, string>>({});
  const [reviews, setReviews] = useState<Record<string, Quality>>({});
  const [campaign, setCampaign] = useState("");
  const [when, setWhen] = useState("");
  const work = useRef<HTMLDivElement>(null);
  const lang = fa ? "fa" : "en";

  useEffect(() => {
    fetch("/api/social/content-ideas", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)).then((d) => setIdeas(Array.isArray(d?.ideas) ? d.ideas.slice(0, 6) : [])).catch(() => {});
    fetch("/api/social/brand-profile", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)).then((d) => {
      const p = d?.profile ?? {};
      setBrand(String(p.businessName ?? p.brandName ?? p.name ?? "")); setIndustry(String(p.industry ?? ""));
    }).catch(() => {});
    fetch("/api/credits/costs", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)).then((d) => {
      const c = d?.costs?.["social.generate"] ?? d?.costs?.tool; setCost(typeof c === "number" ? c : null);
    }).catch(() => {});
  }, []);

  const step = campaign ? 5 : Object.keys(versions).length ? 4 : approved ? 3 : picked !== null ? 2 : angles.length ? 1 : 0;
  const base = { brandName: brand || t("کسب‌وکار من", "My business"), industry: industry || undefined, tone, hashtags: true, emojis: true, language: lang };
  const costLine = (count: number) => cost === null ? t("کردیت طبق تعرفهٔ ابزار کسر می‌شود.", "Credits are charged at the tool rate.")
    : t(`هزینه: ${n(cost * count)} کردیت`, `Cost: ${n(cost * count)} credits`);
  const subject = mode === "repurpose" ? `${t("بازآفرینی این منبع برای شبکه‌های اجتماعی", "Repurpose this source for social media")}: ${source.trim().slice(0, 4000)}` : topic.trim();
  const ready = mode === "repurpose" ? source.trim().length >= 40 : topic.trim().length >= 4;

  function reset() { setAngles([]); setPicked(null); setScript(""); setTags(""); setApproved(false); setVersions({}); setReviews({}); setCampaign(""); setStream(""); }

  async function run<T>(label: string, fn: () => Promise<T>) {
    setBusy(label);
    try { return await fn(); }
    catch (e) { toast.error(e instanceof Error && e.message === "402" ? t("کردیت کافی نیست.", "Not enough credits.") : (e as Error).message || t("خطا در ساخت", "Generation failed")); }
    finally { setBusy(null); setStream(""); }
  }

  async function makeAngles() {
    reset();
    await run("angles", async () => {
      const md = await generate({ ...base, type: "posts", platform: "Instagram", topic: subject }, setStream);
      const s = sections(md).slice(0, 3);
      if (!s.length) throw new Error(t("پاسخ قابل‌خواندن نبود؛ دوباره امتحان کنید.", "Could not read the answer; try again."));
      setAngles(s);
      requestAnimationFrame(() => work.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    });
  }
  async function makeCampaign() {
    reset();
    await run("campaign", async () => {
      const md = await generate({ ...base, type: "calendar", platform: "Instagram", topic: `${t("هدف کمپین", "Campaign goal")}: ${GOALS[goal][fa ? 0 : 1]} — ${topic.trim()}` }, setStream);
      setCampaign(md.trim());
    });
  }
  function pick(i: number) {
    setPicked(i); setScript(postText(angles[i].body)); setTags(hashtagsOf(angles[i].body)); setApproved(false); setVersions({}); setReviews({});
  }
  async function makeVersions() {
    const list = CHANNELS.filter((c) => chosen.includes(c.id));
    await run("versions", async () => {
      const out: Record<string, string> = {};
      for (const c of list) {
        if (c.id === "instagram") { out[c.id] = script; continue; } // the approved text is the Instagram post itself
        const md = await generate({ ...base, type: "posts", platform: c.platform, topic: `${t("این متن تأییدشده را بدون تغییر پیام برای", "Adapt this approved text, keeping its message, for")} ${c.platform} ${t("بازنویسی کن", "")}:\n${script}` });
        out[c.id] = postText(sections(md)[0]?.body ?? md);
        setVersions({ ...out });
      }
      setVersions(out);
      const scored: Record<string, Quality> = {};
      for (const [id, text] of Object.entries(out)) {
        const r = await fetch("/api/social/quality", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ caption: text, hashtags: id === "instagram" ? tags.split(/\s+/).filter(Boolean) : [], format: id }) });
        if (r.ok) scored[id] = await r.json();
      }
      setReviews(scored);
    });
  }
  async function queueInstagram() {
    if (!when) { toast.error(t("زمان انتشار را انتخاب کنید.", "Pick a publish time.")); return; }
    await run("queue", async () => {
      const r = await fetch("/api/social/instagram/schedule", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caption: versions.instagram ?? script, hashtags: tags, mode: "manual", scheduledFor: new Date(when).toISOString() }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || String(r.status));
      toast.success(t("به صف انتشار اضافه شد. انتشار خودکار انجام نمی‌شود.", "Added to the queue. Nothing is auto-published."));
    });
  }
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast.success(t("کپی شد", "Copied")));

  const steps = useMemo(() => mode === "campaign"
    ? [t("هدف و موضوع", "Goal & topic"), t("نقشهٔ ۷ روزه", "7-day plan")]
    : [t("ایده", "Idea"), t("انتخاب زاویه", "Pick angle"), t("تأیید متن", "Approve script"), t("نسخهٔ کانال‌ها", "Channel versions"), t("بازبینی و صف انتشار", "Review & queue")], [mode, fa]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="v2-cs">
      <header className="v2-cs-head">
        <div>
          <span className="v2-studio-badge"><Sparkles size={14} />{t("استودیوی محتوا", "Content studio")}</span>
          <h2>{t("امروز چه بسازیم؟", "What shall we make today?")}</h2>
          <p>{t("از یک ایده تا بستهٔ آمادهٔ انتشار، قدم‌به‌قدم. در سه جا منتظر تصمیم شما می‌ماند: زاویه، متن و انتشار.", "From one idea to a ready package, step by step. It waits for you three times: angle, script and publishing.")}</p>
        </div>
      </header>

      <div className="v2-cs-modes" role="tablist">
        {([["idea", Lightbulb, t("ایدهٔ تازه", "New idea"), t("یک موضوع بنویس", "Write a topic")], ["repurpose", Repeat2, t("بازآفرینی", "Repurpose"), t("متن یک ویدیو، پادکست یا مقاله", "Text of a video, podcast or article")], ["campaign", Megaphone, t("کمپین ۷ روزه", "7-day campaign"), t("چند روز محتوای هم‌هدف", "Several days, one goal")]] as const).map(([id, Icon, label, hint]) => (
          <button key={id} role="tab" aria-selected={mode === id} className={mode === id ? "on" : ""} onClick={() => { setMode(id); reset(); }}>
            <Icon size={20} /><strong>{label}</strong><span>{hint}</span>
          </button>
        ))}
      </div>

      <ol className="v2-cs-steps">{steps.map((s, i) => <li key={s} className={i < step ? "done" : i === step ? "now" : ""}><b>{i < step ? <Check size={13} /> : n(i + 1)}</b>{s}</li>)}</ol>

      <div className="v2-card v2-cs-input">
        {mode === "repurpose"
          ? <label>{t("متن منبع (زیرنویس ویدیو، متن پادکست یا مقاله) را اینجا بچسبانید", "Paste the source text (video transcript, podcast or article)")}
              <textarea rows={5} value={source} onChange={(e) => setSource(e.target.value)} placeholder={t("دست‌کم چند جمله…", "At least a few sentences…")} /></label>
          : <label>{mode === "campaign" ? t("محصول یا موضوع کمپین", "Product or campaign topic") : t("موضوع یا ایده", "Topic or idea")}
              <textarea rows={2} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder={t("مثلاً: سه اشتباه رایج مشتری‌ها هنگام خرید خانه", "e.g. Three common mistakes buyers make")} /></label>}
        {mode === "idea" && ideas.length > 0 && <div className="v2-studio-chips"><span><Sparkles size={14} />{t("ایده‌های پیشنهادی:", "Ideas:")}</span>{ideas.map((i) => <button type="button" key={i.title} onClick={() => setTopic(i.title)}>{i.title}</button>)}</div>}
        <div className="v2-cs-row">
          {mode === "campaign" && <label>{t("هدف کمپین", "Goal")}<select value={goal} onChange={(e) => setGoal(Number(e.target.value))}>{GOALS.map((g, i) => <option key={i} value={i}>{g[fa ? 0 : 1]}</option>)}</select></label>}
          <label>{t("لحن", "Tone")}<input value={tone} onChange={(e) => setTone(e.target.value)} /></label>
          <label>{t("نام برند", "Brand")}<input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder={t("از هویت برند خوانده می‌شود", "From your brand profile")} /></label>
        </div>
        <div className="v2-cs-actions">
          <span className="v2-cs-cost">{costLine(1)}</span>
          {mode === "campaign"
            ? <button className="btn primary" disabled={!ready || !!busy} onClick={makeCampaign}><Wand2 size={16} />{busy === "campaign" ? t("در حال ساخت…", "Working…") : t("ساخت نقشهٔ کمپین", "Plan the campaign")}</button>
            : <button className="btn primary" disabled={!ready || !!busy} onClick={makeAngles}><Wand2 size={16} />{busy === "angles" ? t("در حال ساخت…", "Working…") : t("پیشنهاد سه زاویه", "Suggest three angles")}</button>}
        </div>
        {busy && stream && <pre className="v2-cs-stream">{stream.slice(-600)}</pre>}
      </div>

      <div ref={work} />
      {campaign && (
        <div className="v2-card v2-cs-campaign">
          <h3><Megaphone size={17} />{t("نقشهٔ کمپین ۷ روزه", "7-day campaign plan")}</h3>
          <div className="v2-cs-days">{sections(campaign).length ? sections(campaign).map((s) => <article key={s.title}><h4>{s.title}</h4><p>{s.body}</p></article>) : <p>{campaign}</p>}</div>
          <div className="v2-cs-actions">
            <button className="btn" onClick={() => copy(campaign)}><ClipboardCopy size={16} />{t("کپی کل نقشه", "Copy plan")}</button>
            <Link className="btn" href="/social?tab=calendar"><CalendarPlus size={16} />{t("رفتن به تقویم محتوا", "Open the calendar")}</Link>
          </div>
        </div>
      )}

      {angles.length > 0 && (
        <div className="v2-cs-gate">
          <h3><span>{t("تأیید ۱", "Gate 1")}</span>{t("یکی از سه زاویه را انتخاب کنید", "Pick one of three angles")}</h3>
          <div className="v2-cs-angles">{angles.map((a, i) => (
            <button key={a.title} className={picked === i ? "on" : ""} onClick={() => pick(i)}>
              <strong>{a.title}</strong><p>{postText(a.body).slice(0, 260)}</p>{picked === i && <em><Check size={14} />{t("انتخاب شد", "Picked")}</em>}
            </button>))}</div>
        </div>
      )}

      {picked !== null && (
        <div className="v2-cs-gate">
          <h3><span>{t("تأیید ۲", "Gate 2")}</span>{t("متن را ویرایش و تأیید کنید", "Edit and approve the script")}</h3>
          <div className="v2-card">
            <textarea className="v2-cs-script" rows={8} value={script} onChange={(e) => { setScript(e.target.value); setApproved(false); setVersions({}); }} />
            <label className="v2-cs-tags">{t("هشتگ‌ها", "Hashtags")}<input value={tags} onChange={(e) => setTags(e.target.value)} /></label>
            <div className="v2-cs-actions">
              {approved ? <span className="v2-cs-ok"><ShieldCheck size={16} />{t("متن تأیید شد", "Script approved")}</span>
                : <button className="btn primary" disabled={script.trim().length < 20} onClick={() => setApproved(true)}><Check size={16} />{t("تأیید متن", "Approve script")}</button>}
            </div>
          </div>
        </div>
      )}

      {approved && (
        <div className="v2-cs-gate">
          <h3><span>{t("خروجی", "Output")}</span>{t("برای کدام کانال‌ها نسخه بسازیم؟", "Which channels need a version?")}</h3>
          <div className="v2-card">
            <div className="v2-cs-channels">{CHANNELS.map((c) => (
              <label key={c.id} className={chosen.includes(c.id) ? "on" : ""}>
                <input type="checkbox" checked={chosen.includes(c.id)} onChange={(e) => setChosen((x) => e.target.checked ? [...x, c.id] : x.filter((y) => y !== c.id))} />{fa ? c.fa : c.en}
              </label>))}</div>
            <div className="v2-cs-actions">
              <span className="v2-cs-cost">{costLine(chosen.filter((c) => c !== "instagram").length)} · {t("نسخهٔ اینستاگرام همان متن تأییدشده است.", "The Instagram version is the approved text.")}</span>
              <button className="btn primary" disabled={!chosen.length || !!busy} onClick={makeVersions}><RefreshCw size={16} />{busy === "versions" ? t("در حال ساخت…", "Working…") : t("ساخت نسخه‌ها و بازبینی", "Build versions & review")}</button>
            </div>
          </div>
        </div>
      )}

      {Object.keys(versions).length > 0 && (
        <div className="v2-cs-gate">
          <h3><span>{t("تأیید ۳", "Gate 3")}</span>{t("بازبینی و انتشار", "Review & publish")}</h3>
          <div className="v2-cs-package">{Object.entries(versions).map(([id, text]) => {
            const c = CHANNELS.find((x) => x.id === id)!; const q = reviews[id];
            return (
              <article key={id} className="v2-card">
                <header><strong>{fa ? c.fa : c.en}</strong>{q && <span className={`v2-cs-score ${q.band}`}>{t("امتیاز کیفیت", "Quality")} {n(q.score)}</span>}</header>
                <textarea rows={6} value={text} onChange={(e) => setVersions((v) => ({ ...v, [id]: e.target.value }))} />
                {q && q.findings.length > 0 && <ul>{q.findings.slice(0, 3).map((f) => <li key={f.code}><PenLine size={13} />{f.message}</li>)}</ul>}
                <div className="v2-cs-actions">
                  <button className="btn" onClick={() => copy(id === "instagram" && tags ? `${text}\n\n${tags}` : text)}><ClipboardCopy size={16} />{t("کپی", "Copy")}</button>
                  {id === "instagram" && <>
                    <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} aria-label={t("زمان انتشار", "Publish time")} />
                    <button className="btn primary" disabled={!!busy} onClick={queueInstagram}><CalendarPlus size={16} />{t("افزودن به صف انتشار", "Add to queue")}</button>
                  </>}
                </div>
              </article>);
          })}</div>
          <p className="v2-cs-note">{t("هیچ چیزی خودکار منتشر نمی‌شود؛ اینستاگرام به صف دستی می‌رود و بقیهٔ کانال‌ها را کپی و منتشر می‌کنید.", "Nothing is auto-published: Instagram goes to the manual queue; copy the others and post them yourself.")}</p>
        </div>
      )}
    </section>
  );
}
