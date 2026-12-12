"use client";
// V2 Social media overview: the connected Instagram account's real figures
// (/api/social/instagram/analytics: follower snapshots, recent posts with their
// insights and the deterministic growth analysis), the publishing queue
// (/api/social/instagram/status) and content ideas (/api/social/content-ideas).
// Nothing is estimated: a figure the account does not report is shown as "—".
import { useEffect, useState } from "react";
import Link from "@/components/site-link";
import { BarChart3, CalendarDays, Clapperboard, Eye, Heart, Inbox, Lightbulb, MessageCircle, PenLine, Repeat2, Send, Share2, Sparkles, Target, TrendingUp, Users, Zap } from "lucide-react";
import { V2Area, V2Ask, V2Card, V2Empty, V2Hero, V2Kpi, V2Quick } from "./v2-kit";

type Media = { id: string; caption: string | null; mediaType: string; mediaProductType: string | null; mediaUrl: string | null; thumbnailUrl: string | null; permalink: string; timestamp: string; likeCount: number; commentsCount: number; views: number | null; reach: number | null; saved: number | null };
type Insight = { code: string; severity: "info" | "warn" | "critical"; facts: Record<string, number | string> };
type Analytics = {
  igUsername: string;
  current: { followersCount: number; mediaCount: number } | null;
  trend: { date: string; followersCount: number; mediaCount: number }[];
  recentMedia: Media[];
  analysis: { dataConfidence: "ok" | "insufficient"; followerDelta: number | null; daysTracked: number; growthRatePct: number | null; engagementRatePct: number | null; audienceQualityPct: number | null; correlations: { type: string; posts: number; avgViews: number; avgEngagement: number }[]; insights: Insight[] };
  mediaError: string | null;
};
type Status = { connected: boolean; igUsername: string | null; posts: { id: string; caption?: string | null; scheduledFor: string; status: string }[] };
type Idea = { title: string; format: string; why: string };

const json = (url: string) => fetch(url, { credentials: "include", cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));

const INSIGHT: Record<string, [string, string]> = {
  growth_slowdown: ["رشد فالوور نسبت به دورهٔ قبل کند شده است.", "Follower growth slowed versus the previous period."],
  growth_decline: ["تعداد فالوورها در این دوره کم شده است.", "Followers dropped in this period."],
  low_audience_quality: ["دسترسی پست‌ها نسبت به تعداد فالوورها پایین است.", "Post reach is low relative to your follower count."],
  reels_outperform_static: ["ریلزها بیشتر از پست‌های ثابت دیده و تعامل گرفته‌اند؛ سهم ریلز را بیشتر کنید.", "Reels outperform static posts — publish more Reels."],
  no_posts_in_window: ["در این بازه پستی منتشر نشده است.", "No posts were published in this window."],
  engagement_collapse: ["نرخ تعامل پست‌های اخیر به‌شدت افت کرده است.", "Engagement on recent posts dropped sharply."],
  healthy_growth: ["رشد حساب سالم و پایدار است.", "The account is growing steadily."],
};

export function SocialV2Overview({ fa }: { fa: boolean }) {
  const t = (a: string, b: string) => (fa ? a : b);
  const loc = fa ? "fa-IR" : "en-US";
  const num = (n: number, d = 0) => n.toLocaleString(loc, { maximumFractionDigits: d });
  const pct = (n: number | null) => (n == null ? "—" : `${num(n, 1)}%`);
  const day = (iso: string) => new Date(iso).toLocaleDateString(loc, { month: "short", day: "numeric" });
  const [status, setStatus] = useState<Status | "error" | null>(null);
  const [data, setData] = useState<Analytics | "error" | null>(null);
  const [ideas, setIdeas] = useState<Idea[] | null>(null);

  useEffect(() => {
    json("/api/social/instagram/status").then((s: Status) => {
      setStatus(s);
      if (s.connected) json("/api/social/instagram/analytics").then(setData).catch(() => setData("error"));
    }).catch(() => setStatus("error"));
    json("/api/social/content-ideas").then((d) => setIdeas(d.ideas ?? [])).catch(() => setIdeas([]));
  }, []);

  const connected = status && status !== "error" && status.connected;
  const a = data && data !== "error" ? data : null;
  const followers = a?.current?.followersCount ?? a?.trend.at(-1)?.followersCount ?? null;
  const posts = a?.recentMedia ?? [];
  const totals = posts.reduce((s, m) => ({ likes: s.likes + m.likeCount, comments: s.comments + m.commentsCount, reach: s.reach + (m.reach ?? 0), views: s.views + (m.views ?? 0) }), { likes: 0, comments: 0, reach: 0, views: 0 });
  const queue = status && status !== "error" ? status.posts.filter((p) => p.status === "scheduled" || p.status === "pending").sort((x, y) => +new Date(x.scheduledFor) - +new Date(y.scheduledFor)) : [];
  const trend = (a?.trend ?? []).slice(-30);
  const top = [...posts].sort((x, y) => (y.likeCount + y.commentsCount) - (x.likeCount + x.commentsCount)).slice(0, 4);
  const delta = a?.analysis.growthRatePct;

  return (
    <div className="v2-page v2-social">
      <V2Hero icon={Share2} title={t("مدیریت شبکه‌های اجتماعی", "Social media")} subtitle={t("آمار واقعی اینستاگرام، تحلیل رشد، پیشنهاد محتوا و زمان‌بندی انتشار در یک‌جا.", "Real Instagram figures, growth analysis, content ideas and scheduling in one place.")} />

      {status === null ? <div className="skeleton" /> : !connected ? (
        <V2Card icon={Share2} title={t("اتصال اینستاگرام", "Connect Instagram")} className="v2-connect">
          <p className="v2-sub">{status === "error" ? t("وضعیت اتصال خوانده نشد. دوباره تلاش کنید.", "Could not read the connection status. Try again.") : t("برای دیدن آمار، تحلیل رشد و انتشار خودکار، حساب اینستاگرام کسب‌وکار خود را وصل کنید.", "Connect your Instagram business account to see figures, growth analysis and auto-publishing.")}</p>
          <Link href="/social?tab=connections" className="v2-btn primary"><Share2 size={16} aria-hidden="true" />{t("اتصال حساب اینستاگرام", "Connect Instagram")}</Link>
        </V2Card>
      ) : null}

      <div className="v2-split">
        <div className="v2-main">
          {connected && (
            <div className="v2-kpis">
              {data === null ? <div className="skeleton" /> : data === "error" ? <V2Empty text={t("آمار اینستاگرام خوانده نشد؛ ممکن است اتصال منقضی شده باشد.", "Could not load Instagram figures; the connection may have expired.")} action={{ href: "/social?tab=connections", label: t("بررسی اتصال", "Check connection") }} /> : (
                <>
                  <V2Kpi icon={Users} tone="violet" label={t("فالوورها", "Followers")} value={followers == null ? "—" : num(followers)} delta={delta == null ? null : { text: `${delta >= 0 ? "+" : ""}${num(delta, 1)}%`, good: delta >= 0 }} />
                  <V2Kpi icon={Heart} tone="red" label={t("نرخ تعامل", "Engagement rate")} value={pct(a!.analysis.engagementRatePct)} />
                  <V2Kpi icon={Eye} tone="blue" label={t(`دسترسی ${num(posts.length)} پست اخیر`, `Reach, last ${posts.length} posts`)} value={totals.reach ? num(totals.reach) : "—"} />
                  <V2Kpi icon={Target} tone="green" label={t("کیفیت مخاطب", "Audience quality")} value={pct(a!.analysis.audienceQualityPct)} />
                </>
              )}
            </div>
          )}

          {a && (
            <div className="v2-grid v2-acc-mid">
              <V2Card icon={TrendingUp} title={t("رشد فالوور", "Follower growth")} action={{ href: "/social?tab=analytics", label: t("آمار کامل", "Full analytics") }}>
                {trend.length >= 2 ? <V2Area labels={trend.map((p) => day(p.date))} a={trend.map((p) => p.followersCount)} aLabel={t("فالوور", "Followers")} format={(n) => num(n)} /> : <V2Empty text={t("برای نمودار رشد، آمار حداقل دو روز لازم است؛ هر روز خودکار ثبت می‌شود.", "The growth chart needs at least two days of snapshots; one is saved every day.")} />}
              </V2Card>
              <V2Card icon={BarChart3} title={t("تعامل پست‌های اخیر", "Recent engagement")} className="v2-profit">
                <dl>
                  <div><dt>{t("لایک", "Likes")}</dt><dd>{num(totals.likes)}</dd></div>
                  <div><dt>{t("کامنت", "Comments")}</dt><dd>{num(totals.comments)}</dd></div>
                  <div><dt>{t("بازدید", "Views")}</dt><dd>{totals.views ? num(totals.views) : "—"}</dd></div>
                  <div><dt>{t("تغییر فالوور در دوره", "Follower change")}</dt><dd className={a.analysis.followerDelta != null && a.analysis.followerDelta < 0 ? "bad" : "good"}>{a.analysis.followerDelta == null ? "—" : `${a.analysis.followerDelta >= 0 ? "+" : ""}${num(a.analysis.followerDelta)}`}</dd></div>
                </dl>
              </V2Card>
            </div>
          )}

          {a && (
            <V2Card icon={Clapperboard} title={t("پست‌های برتر", "Top posts")} action={{ href: "/social?tab=analytics", label: t("همهٔ پست‌ها", "All posts") }}>
              {a.mediaError ? <V2Empty text={t("پست‌ها خوانده نشد؛ اتصال را بررسی کنید.", "Posts could not be loaded; check the connection.")} action={{ href: "/social?tab=connections", label: t("بررسی اتصال", "Check connection") }} /> : top.length ? (
                <ul className="v2-posts">{top.map((m) => (
                  <li key={m.id}><a href={m.permalink} target="_blank" rel="noopener noreferrer">
                    {(m.thumbnailUrl || m.mediaUrl) ? <img src={`/api/social/instagram/media-proxy?url=${encodeURIComponent(m.thumbnailUrl || m.mediaUrl!)}`} alt="" loading="lazy" /> : <span className="v2-post-ph" aria-hidden="true"><Clapperboard size={22} /></span>}
                    <span className="v2-post-meta"><b>{m.caption?.slice(0, 60) || (m.mediaProductType === "REELS" ? t("ریلز", "Reel") : t("پست", "Post"))}</b><small><Heart size={13} aria-hidden="true" />{num(m.likeCount)} <MessageCircle size={13} aria-hidden="true" />{num(m.commentsCount)}{m.views != null && <><Eye size={13} aria-hidden="true" />{num(m.views)}</>}</small></span>
                  </a></li>
                ))}</ul>
              ) : <V2Empty text={t("هنوز پستی منتشر نشده است.", "No posts yet.")} action={{ href: "/social?tab=content", label: t("ساخت اولین پست", "Create your first post") }} />}
            </V2Card>
          )}

          <div className="v2-grid v2-acc-bottom">
            <V2Card icon={CalendarDays} title={t("پست‌های زمان‌بندی‌شده", "Scheduled posts")} action={{ href: "/social?tab=calendar", label: t("تقویم محتوا", "Content calendar") }}>
              {status === null ? <div className="skeleton" /> : queue.length ? (
                <ul className="v2-tx">{queue.slice(0, 4).map((p) => (
                  <li key={p.id}><span><b>{p.caption?.slice(0, 70) || t("پست بدون متن", "Untitled post")}</b><small>{new Date(p.scheduledFor).toLocaleString(loc, { weekday: "short", hour: "2-digit", minute: "2-digit", month: "short", day: "numeric" })}</small></span><Send size={16} aria-hidden="true" /></li>
                ))}</ul>
              ) : <V2Empty text={t("پستی در صف انتشار نیست.", "Nothing is scheduled.")} action={{ href: "/social?tab=content", label: t("ساخت و زمان‌بندی پست", "Create and schedule a post") }} />}
            </V2Card>
            <V2Card icon={Sparkles} title={t("تحلیل و پیشنهاد AIFekr", "AIFekr findings")} action={{ href: "/social?tab=growth-report", label: t("گزارش رشد هوشمند", "AI growth report") }}>
              {a ? (a.analysis.insights.length ? (
                <ul className="v2-insights">{a.analysis.insights.slice(0, 4).map((i) => (
                  <li key={i.code} className={i.severity}><Lightbulb size={16} aria-hidden="true" /><span>{(INSIGHT[i.code] ?? [i.code, i.code])[fa ? 0 : 1]}</span></li>
                ))}</ul>
              ) : <V2Empty text={a.analysis.dataConfidence === "insufficient" ? t("برای تحلیل، داده‌های چند روز لازم است.", "A few days of data are needed for analysis.") : t("نکتهٔ خاصی دیده نشد.", "Nothing stands out right now.")} />) : <V2Empty text={t("پس از اتصال اینستاگرام، تحلیل رشد اینجا نمایش داده می‌شود.", "Growth analysis appears here once Instagram is connected.")} />}
            </V2Card>
          </div>

          <V2Card icon={Zap} title={t("دسترسی سریع", "Quick access")} className="v2-quick-card">
            <V2Quick items={[
              { href: "/social?tab=content", icon: PenLine, title: t("ساخت محتوا", "Create content"), body: t("پست، کپشن و هشتگ با AI", "Posts, captions, hashtags"), primary: true },
              { href: "/social?tab=calendar", icon: CalendarDays, title: t("تقویم محتوا", "Content calendar"), body: t("برنامهٔ انتشار ماه", "This month's plan") },
              { href: "/social?tab=messages", icon: Inbox, title: t("صندوق پیام", "Inbox"), body: t("دایرکت‌های اینستاگرام", "Instagram DMs") },
              { href: "/social?tab=campaigns", icon: Repeat2, title: t("کامنت به دایرکت", "Comment-to-DM"), body: t("پاسخ خودکار به کامنت", "Auto-reply to comments") },
              { href: "/social?tab=competitors", icon: Users, title: t("رقبای من", "Competitors"), body: t("مقایسه و تحلیل رقبا", "Compare and analyse") },
              { href: "/social?tab=analytics", icon: BarChart3, title: t("آمار و رشد", "Analytics"), body: t("گزارش کامل حساب", "Full account report") },
            ]} />
          </V2Card>
        </div>

        <aside className="v2-side">
          <V2Card icon={Sparkles} title={t("استراتژیست محتوای AIFekr", "AIFekr content strategist")} className="v2-assist">
            <p className="v2-sub">{t("هدف خود را بنویسید تا برنامهٔ محتوا، کپشن یا ایدهٔ ریلز آماده شود.", "Describe your goal to get a content plan, captions or Reel ideas.")}</p>
            <V2Ask to="/chat" param="prompt" placeholder={t("مثلاً: برنامهٔ محتوای ۲ هفتهٔ آینده برای اینستاگرامم", "e.g. a 2-week Instagram content plan")} suggestions={[t("۵ ایدهٔ ریلز برای کسب‌وکارم", "5 Reel ideas for my business"), t("کپشن جذاب برای پست جدید بنویس", "Write a caption for my next post")]} />
            <p className="v2-note">{t("هزینهٔ پاسخ پیش از ارسال در صفحهٔ گفتگو نمایش داده می‌شود.", "The cost is shown in the chat before sending.")}</p>
          </V2Card>
          <V2Card icon={Lightbulb} title={t("پیشنهاد محتوا", "Content ideas")} action={{ href: "/social?tab=content", label: t("ساخت محتوا", "Create") }}>
            {ideas === null ? <div className="skeleton" /> : ideas.length ? (
              <ul className="v2-tx v2-ideas">{ideas.slice(0, 5).map((i, k) => (
                <li key={k}><Link href={`/chat?prompt=${encodeURIComponent(t(`یک پست اینستاگرام (${i.format}) بنویس دربارهٔ: ${i.title}`, `Write an Instagram ${i.format} about: ${i.title}`))}`}><span><b>{i.title}</b><small>{i.format} · {i.why}</small></span><PenLine size={16} aria-hidden="true" /></Link></li>
              ))}</ul>
            ) : <V2Empty text={t("با تکمیل هویت برند، پیشنهادها دقیق‌تر می‌شوند.", "Complete your brand profile for sharper ideas.")} action={{ href: "/social?tab=brand", label: t("هویت برند", "Brand profile") }} />}
          </V2Card>
          {a && a.analysis.correlations.length > 0 && (
            <V2Card icon={BarChart3} title={t("کدام قالب بهتر جواب می‌دهد؟", "Which format works best?")}>
              <ul className="v2-tx">{a.analysis.correlations.slice(0, 4).map((c) => (
                <li key={c.type}><span><b>{c.type === "REELS" ? t("ریلز", "Reels") : c.type === "CAROUSEL_ALBUM" ? t("کاروسل", "Carousel") : c.type === "IMAGE" ? t("عکس", "Image") : c.type}</b><small>{t(`${num(c.posts)} پست`, `${c.posts} posts`)}</small></span><strong>{t(`${num(Math.round(c.avgEngagement))} تعامل`, `${num(Math.round(c.avgEngagement))} eng.`)}</strong></li>
              ))}</ul>
            </V2Card>
          )}
        </aside>
      </div>
    </div>
  );
}
