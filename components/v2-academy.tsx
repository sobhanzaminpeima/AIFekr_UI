"use client";
// V2 Academy top (reference 10-Academy): the learner's real courses from
// /api/learn/courses — current course, activity counts and certificates. The
// catalog itself stays below, unchanged in function.
import { Award, BookOpen, Briefcase, ClipboardList, FileText, GraduationCap, Layers, Lightbulb, Play, Route, Sparkles, Target, Trophy, UserRound } from "lucide-react";
import { V2Ask, V2Card, V2Empty, V2Hero, V2Kpi, V2Quick } from "./v2-kit";

type Row = Record<string, unknown>;
const rows = (v: unknown) => (Array.isArray(v) ? (v as Row[]) : []);

export function AcademyV2Top({ courses, fa, onOpen }: { courses: Row[]; fa: boolean; onOpen: (id: string) => void }) {
  const t = (a: string, b: string) => (fa ? a : b);
  const num = (n: number) => (fa ? n.toLocaleString("fa-IR") : String(n));
  const mine = courses.map((c) => ({ c, p: rows(c.progress)[0] })).filter((x) => x.p);
  const active = mine.filter((x) => x.p.state === "IN_PROGRESS");
  const done = mine.filter((x) => x.p.state === "COMPLETED");
  const certs = mine.filter((x) => x.p.certificateId);
  const pct = (p: Row) => Math.max(0, Math.min(100, Number(p.progressPercent ?? 0)));
  const current = active[0];
  const suggested = courses.filter((c) => c.recommended && !rows(c.progress).length).slice(0, 3);

  return (
    <div className="v2-page v2-academy">
      <V2Hero icon={GraduationCap} title={t("آکادمی و آموزش", "Academy & Learning")} subtitle={t("مرکز یادگیری هوش مصنوعی AIFekr: دوره‌های کاربردی، مسیرهای حرفه‌ای و ابزارهایی برای یادگیری، پژوهش و رشد شغلی شما.", "AIFekr's AI learning centre: practical courses, career paths and tools for learning, research and growth.")} />
      <div className="v2-split">
        <div className="v2-main">
          <div className="v2-kpis">
          <V2Kpi icon={Layers} tone="orange" label={t("دورهٔ فعال", "Active courses")} value={num(active.length)} />
          <V2Kpi icon={Trophy} tone="green" label={t("دورهٔ تکمیل‌شده", "Completed")} value={num(done.length)} />
          <V2Kpi icon={Award} tone="violet" label={t("گواهینامه", "Certificates")} value={num(certs.length)} />
          <V2Kpi icon={BookOpen} tone="blue" label={t("دورهٔ در دسترس", "Available courses")} value={num(courses.length)} />
        </div>
          <V2Card icon={Play} title={t("درس جاری من", "My current lesson")} className="v2-ac-current">
            {current ? (
              <div className="v2-course-now">
                {typeof current.c.coverUrl === "string" && current.c.coverUrl ? <img src={current.c.coverUrl} alt="" /> : <span className="v2-cover" aria-hidden="true"><BookOpen size={30} /></span>}
                <div>
                  <b>{String(current.c.title)}</b>
                  <small>{current.c.moduleCount != null ? t(`${num(Number(current.c.moduleCount))} بخش · `, `${current.c.moduleCount} modules · `) : ""}{t(`${num(pct(current.p))}٪ پیشرفت`, `${pct(current.p)}% done`)}</small>
                  <div className="v2-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct(current.p)} aria-label={t("پیشرفت دوره", "Course progress")}><i style={{ inlineSize: pct(current.p) + "%" }} /></div>
                </div>
                <button type="button" className="v2-btn primary" onClick={() => onOpen(String(current.c.id))}><Play size={16} aria-hidden="true" />{t("ادامهٔ درس", "Continue")}</button>
              </div>
            ) : <V2Empty text={t("هنوز دوره‌ای را شروع نکرده‌اید. از کاتالوگ پایین یک دوره انتخاب کنید.", "You haven't started a course yet. Pick one from the catalog below.")} action={{ href: "#ac-catalog", label: t("کاتالوگ دوره‌ها", "Course catalog") }} />}
          </V2Card>
          <V2Card icon={Sparkles} title={t("دوره‌های من", "My courses")} action={{ href: "#ac-catalog", label: t("همهٔ دوره‌ها", "All courses") }}>
            {mine.length ? (
              <ul className="v2-course-cards">{mine.slice(0, 3).map(({ c, p }) => (
                <li key={String(c.id)}>
                  <span className={`v2-pct ${p.state === "COMPLETED" ? "done" : ""}`} style={{ ["--p" as string]: pct(p) }}><b>{num(pct(p))}%</b></span>
                  <b>{String(c.title)}</b>
                  <button type="button" className="v2-btn" onClick={() => onOpen(String(c.id))}>{p.state === "COMPLETED" ? t("مرور", "Review") : t("ادامه", "Continue")}</button>
                </li>
              ))}</ul>
            ) : <V2Empty text={t("پس از شروع اولین دوره، پیشرفت شما اینجا دیده می‌شود.", "Your progress shows here once you start a course.")} />}
          </V2Card>
        <V2Card icon={Briefcase} title={t("دسترسی سریع به ابزارهای دانشجویی و کسب‌وکار", "Quick student & career tools")} className="v2-quick-card">
          <V2Quick items={[
            { href: "/student", icon: FileText, title: t("فضای دانشجو", "Student workspace"), body: t("پایان‌نامه، پژوهش و تکالیف", "Thesis, research, assignments"), primary: true },
            { href: "/chat?prompt=" + encodeURIComponent(t("برای من یک برنامهٔ مطالعهٔ هفتگی بساز", "Build me a weekly study plan")), icon: ClipboardList, title: t("طرح برنامهٔ مطالعه", "Study plan"), body: t("بر اساس زمان و هدف شما", "From your time and goals") },
            { href: "/chat?prompt=" + encodeURIComponent(t("برای پژوهشم ایده و سؤال پژوهش پیشنهاد بده", "Suggest research ideas and questions")), icon: Lightbulb, title: t("ایدهٔ پژوهش", "Research ideas"), body: t("با کمک هوش مصنوعی", "With AI help") },
            { href: "/learn?tab=paths", icon: Route, title: t("مسیرهای یادگیری", "Learning paths"), body: t("دوره‌ها به ترتیب درست", "Courses in the right order") },
            { href: "/learn?tab=certificates", icon: Award, title: t("گواهی‌ها", "Certificates"), body: t("دانلود و استعلام", "Download and verify") },
            { href: "/learn?tab=profile", icon: UserRound, title: t("پروفایل تحصیلی", "Academic profile"), body: t("رشته و هدف شغلی", "Field and career goal") },
          ]} />
        </V2Card>
        </div>
        <aside className="v2-side">
          <V2Card icon={Sparkles} title={t("دستیار یادگیری", "Learning assistant")} className="v2-assist">
            <V2Ask to="/chat" param="prompt" placeholder={t("امروز چه چیزی می‌خواهی یاد بگیری؟", "What do you want to learn today?")} suggestions={[t("یک مفهوم را ساده توضیح بده", "Explain a concept simply"), t("برای من برنامهٔ مطالعه بساز", "Build me a study plan"), t("تمرین و آزمون بساز", "Make practice questions")]} />
          </V2Card>
          <V2Card icon={Award} title={t("گواهینامه‌های من", "My certificates")} action={{ href: "/learn?tab=certificates", label: t("مشاهدهٔ همه", "View all") }}>
            {certs.length ? (
              <ul className="v2-tx">{certs.slice(0, 4).map(({ c }) => (
                <li key={String(c.id)}><a href="/learn?tab=certificates"><span><b>{String(c.title)}</b><small>{t("گواهی قابل استعلام", "Verifiable certificate")}</small></span><Award size={16} aria-hidden="true" /></a></li>
              ))}</ul>
            ) : <V2Empty text={t("با تکمیل هر دوره، گواهی قابل استعلام می‌گیرید.", "Complete a course to earn a verifiable certificate.")} />}
          </V2Card>
          <V2Card icon={Route} title={t("پیشنهاد برای شما", "Suggested for you")} action={{ href: "/learn?tab=paths", label: t("مسیرها", "Paths") }}>
            {suggested.length ? (
              <ul className="v2-tx">{suggested.map((c) => (
                <li key={String(c.id)}><span><b>{String(c.title)}</b>{c.durationMinutes ? <small>{t(`${num(Math.round(Number(c.durationMinutes) / 60))} ساعت`, `${Math.round(Number(c.durationMinutes) / 60)} h`)}</small> : null}</span><button type="button" className="v2-btn" onClick={() => onOpen(String(c.id))}>{t("شروع", "Start")}</button></li>
              ))}</ul>
            ) : <V2Empty text={t("پیشنهادها بر اساس رشتهٔ تحصیلی شما ساخته می‌شوند.", "Suggestions follow your field of study.")} action={{ href: "/learn?tab=profile", label: t("تکمیل پروفایل تحصیلی", "Complete academic profile") }} />}
          </V2Card>
        </aside>
      </div>
    </div>
  );
}
