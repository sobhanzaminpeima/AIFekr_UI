"use client";
import Link, { useSite } from "./site-link";

type Four = readonly [string, string, string, string];
const COL: Record<string, number> = { fa: 0, en: 1, de: 2, tr: 3 };
/** What sets the two AI coaches apart, from their trainer profiles. */
const COACHES: [string, Four][] = [
  ["FIKA", ["تناسب اندام عمومی، تحرک مفاصل و عادت‌های سالم", "General fitness, mobility and healthy habits", "Allgemeine Fitness, Mobilität und gesunde Gewohnheiten", "Genel fitness, hareketlilik ve sağlıklı alışkanlıklar"]],
  ["FIKO", ["تمرین قدرتی و یادگیری درست هر حرکت", "Strength training and learning each exercise", "Krafttraining und jede Übung richtig lernen", "Kuvvet antrenmanı ve her hareketi doğru öğrenme"]],
];
const FEATURES: [string, Four][] = [
  ["programs", ["برنامهٔ تمرینی متناسب با هدف و سطح خودت را انتخاب کن.", "Choose a training program that fits your goal and level.", "Wähle ein Programm passend zu Ziel und Niveau.", "Hedefine ve seviyene uygun bir program seç."]],
  ["gym", ["هنگام تمرین، حرکت‌ها را یکی‌یکی ببین و ست‌ها را ثبت کن.", "Follow the exercises one by one and log your sets as you train.", "Folge den Übungen Schritt für Schritt und protokolliere deine Sätze.", "Antrenmanda hareketleri tek tek izle ve setlerini kaydet."]],
  ["history", ["تمرین‌های ثبت‌شده و روند پیشرفتت را مرور کن.", "Look back at your logged workouts and progress.", "Sieh dir deine Trainings und deinen Fortschritt an.", "Kaydedilen antrenmanlarını ve ilerlemeni gör."]],
  ["nutrition", ["راهنمای عمومی تغذیه در کنار برنامهٔ تمرین.", "General nutrition guidance alongside your training.", "Allgemeine Ernährungstipps zu deinem Training.", "Antrenmanının yanında genel beslenme rehberi."]],
];
const OPEN: Four = ["ادامهٔ تمرین من", "Continue my training", "Mein Training fortsetzen", "Antrenmanıma devam et"];

/** AIFekr FIT's public page: its own athletic look, inside the new design. */
export function LiveFit() {
  const site = useSite();
  const c = site?.fit;
  if (!c) return null;
  const i = COL[site.lang] ?? 1;
  return (
    <main className="fit-land" id="main">
      <section className="fit-land-hero">
        <div className="fit-land-copy">
          <span className="fit-land-chip">AIFekr FIT</span>
          <p className="fit-land-kicker">{c.coaches}</p>
          <h1>{c.tagline}</h1>
          <p className="fit-land-proof">{c.proof}</p>
          <p className="fit-land-safety">{c.safety}</p>
          <div className="fit-land-actions">
            {site.signedIn ? <Link className="btn primary" href="/fitness">{OPEN[i]}</Link> : <Link className="btn primary" href="/register?plan=FIT_MONTHLY">{c.start}</Link>}
            <a className="btn" href="#coaches">{c.explore}</a>
          </div>
        </div>
        <div className="fit-land-portraits" aria-label={c.trainers}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/fitness/fika.png" alt="FIKA AI fitness coach" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/fitness/fiko.png" alt="FIKO AI fitness coach" />
        </div>
      </section>
      <section id="coaches" className="fit-land-section">
        <h2>{c.trainers}</h2>
        <div className="fit-land-grid">
          {COACHES.map(([name, focus]) => (
            <article key={name} className="fit-land-card">
              <span className="fit-land-chip">{c.ai}</span>
              <h3>{name} FIT</h3>
              <p>{focus[i]}</p>
              <Link href="/fitness">{c.ai} →</Link>
            </article>
          ))}
        </div>
      </section>
      <section className="fit-land-section fit-land-grid four">
        {FEATURES.map(([key, text]) => <article key={key} className="fit-land-card"><h3>{c[key]}</h3><p>{text[i]}</p></article>)}
      </section>
      <section className="fit-land-section fit-land-grid">
        <article className="fit-land-card"><h2>{c.findCoach}</h2><Link href="/fitness/marketplace?tab=trainers">{c.findCoachLink} →</Link></article>
        <article className="fit-land-card"><h2>{c.sell}</h2><p>{c.sellBody}</p><Link href="/fitness/marketplace?tab=apply">{c.sellLink} →</Link></article>
      </section>
      <section id="membership" className="fit-land-section fit-land-cta">
        <h2>{c.plans}</h2>
        <p>{c.subscription}</p>
        <div className="fit-land-actions">
          <Link className="btn primary" href="/pricing?category=FITNESS">{c.plans}</Link>
          {!site.signedIn && <>
            <Link className="btn" href="/register?plan=FIT_MONTHLY">{c.create}</Link>
            <Link className="btn" href="/login?redirect=/fitness">{c.login}</Link>
          </>}
        </div>
      </section>
    </main>
  );
}
