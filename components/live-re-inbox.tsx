"use client";
// CRM tab "inbox": one inbox for enquiries from the agent page and share links (and later WhatsApp/Telegram/Instagram).
// Replies are drafts; approving one records who approved it. No channel sends yet, and the UI says so.
import { useCallback, useEffect, useState } from "react";
import { Button } from "./ui";
import { EmptyText, FormError, Loading, useCrm } from "./live-crm-context";

type Contact = { id: string; name: string; phone: string | null; email: string | null };
type Conv = { id: string; channel: string; status: string; unread: number; lastMessageAt: string; contact: Contact | null; last: { body: string; direction: string } | null };
type Msg = { id: string; direction: "in" | "out"; body: string; status: "received" | "draft" | "approved" | "sent" | "failed"; createdAt: string };
const CHANNEL: Record<string, [string, string]> = { web_form: ["فرم سایت", "Web form"], whatsapp: ["واتس‌اپ", "WhatsApp"], telegram: ["تلگرام", "Telegram"], instagram: ["اینستاگرام", "Instagram"], email: ["ایمیل", "Email"], sms: ["پیامک", "SMS"] };

export function InboxView() {
  const { lang } = useCrm();
  const fa = lang === "fa";
  const t = (a: string, b: string) => (fa ? a : b);
  const [tab, setTab] = useState<"open" | "closed">("open");
  const [list, setList] = useState<{ convs?: Conv[]; off?: boolean; error?: string }>({});
  const [openId, setOpenId] = useState<string | null>(() => (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("c") : null));
  const [thread, setThread] = useState<{ contact: Contact | null; messages: Msg[]; status: string; channel: string } | null>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const time = (iso: string) => new Intl.DateTimeFormat(fa ? "fa-IR" : "en", { dateStyle: "short", timeStyle: "short" }).format(new Date(iso));

  const loadList = useCallback(() => {
    fetch(`/api/real-estate/inbox?status=${tab}`, { cache: "no-store" }).then(async (r) => {
      if (r.status === 404) return setList({ off: true });
      if (!r.ok) return setList({ error: String(r.status) });
      setList({ convs: (await r.json()).conversations });
    }).catch((e: Error) => setList({ error: e.message }));
  }, [tab]);
  const loadThread = useCallback((id: string) => {
    fetch(`/api/real-estate/inbox/${id}`, { cache: "no-store" }).then(async (r) => {
      if (!r.ok) { setThread(null); return; }
      const j = await r.json();
      setThread({ contact: j.contact, messages: j.messages, status: j.conversation.status, channel: j.conversation.channel });
      loadList();
    });
  }, [loadList]);
  useEffect(loadList, [loadList]);
  useEffect(() => { if (openId) loadThread(openId); }, [openId, loadThread]);

  async function act(body: object, after?: string) {
    if (!openId) return;
    setBusy(true); setNote(null);
    try {
      const r = await fetch(`/api/real-estate/inbox/${openId}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setNote(j.code === "too_long" ? t("پیام خیلی طولانی است.", "Message is too long.") : t("انجام نشد.", "Could not complete.")); return; }
      if (after) setNote(after);
      loadThread(openId);
    } finally { setBusy(false); }
  }

  if (list.off) return <section className="panel re-off"><strong>{t("صندوق پیام برای این کسب‌وکار فعال نیست.", "The inbox is not enabled for this business.")}</strong></section>;
  if (list.error) return <FormError text={list.error} />;
  if (!list.convs) return <Loading />;
  const STATUS: Record<Msg["status"], string> = { received: "", draft: t("پیش‌نویس", "Draft"), approved: t("تأییدشده — ارسال نشده", "Approved — not sent"), sent: t("ارسال شد", "Sent"), failed: t("ناموفق", "Failed") };

  return (
    <div className="re-inbox">
      <section className="panel re-inbox-list" aria-label={t("گفتگوها", "Conversations")}>
        <div className="re-actions">
          <button className={tab === "open" ? "btn primary" : "btn"} onClick={() => setTab("open")}>{t("باز", "Open")}</button>
          <button className={tab === "closed" ? "btn primary" : "btn"} onClick={() => setTab("closed")}>{t("بسته", "Closed")}</button>
        </div>
        {!list.convs.length && <EmptyText text={t("پیامی نیست. درخواست‌های صفحهٔ مشاور و لینک‌های اشتراک اینجا می‌آیند.", "No messages. Enquiries from your agent page and share links appear here.")} />}
        <ul>
          {list.convs.map((c) => (
            <li key={c.id}>
              <button type="button" className={`re-conv${c.id === openId ? " selected" : ""}`} onClick={() => setOpenId(c.id)}>
                <span><strong>{c.contact?.name ?? "—"}</strong>{c.unread > 0 && <span className="re-unread">{c.unread}</span>}</span>
                <small className="muted">{CHANNEL[c.channel]?.[fa ? 0 : 1] ?? c.channel} · {time(c.lastMessageAt)}</small>
                {c.last && <small className="re-conv-last">{c.last.direction === "out" ? t("شما: ", "You: ") : ""}{c.last.body || t("(بدون متن)", "(no text)")}</small>}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel re-thread" aria-live="polite">
        {!thread ? <EmptyText text={t("یک گفتگو را انتخاب کنید.", "Choose a conversation.")} /> : (
          <>
            <header className="re-welcome">
              <div>
                <strong>{thread.contact?.name}</strong>
                <p className="muted" dir="ltr">{[thread.contact?.phone, thread.contact?.email].filter(Boolean).join(" · ")}</p>
              </div>
              <Button disabled={busy} onClick={() => void act({ action: thread.status === "open" ? "close" : "reopen" })}>{thread.status === "open" ? t("بستن گفتگو", "Close") : t("باز کردن دوباره", "Reopen")}</Button>
            </header>
            <ol className="re-msgs">
              {thread.messages.map((m) => (
                <li key={m.id} className={`re-msg ${m.direction}${m.status === "draft" ? " draft" : ""}`}>
                  <p>{m.body || <span className="muted">{t("(درخواست بدون پیام)", "(enquiry without a message)")}</span>}</p>
                  <small className="muted">{time(m.createdAt)}{STATUS[m.status] ? ` · ${STATUS[m.status]}` : ""}</small>
                  {m.status === "draft" && (
                    <span className="re-actions">
                      <Button variant="primary" disabled={busy} onClick={() => void act({ action: "approve", messageId: m.id }, t("تأیید شد. اتصال پیام‌رسان هنوز فعال نیست؛ پیام را خودتان بفرستید.", "Approved. No messaging channel is connected yet; send it yourself."))}>{t("تأیید", "Approve")}</Button>
                      <Button disabled={busy} onClick={() => void act({ action: "discard", messageId: m.id })}>{t("حذف پیش‌نویس", "Discard")}</Button>
                    </span>
                  )}
                </li>
              ))}
            </ol>
            {note && <p className="fine-print" role="status">{note}</p>}
            <p className="fine-print">{t("ارسال خودکار هنوز وصل نیست (واتس‌اپ در انتظار تأیید Meta). پیام‌ها پیش‌نویس می‌شوند و بعد از تأیید شما ثبت می‌شوند.", "Automatic sending is not connected yet (WhatsApp awaits Meta approval). Replies are saved as drafts and recorded after your approval.")}</p>
            <form className="re-reply" onSubmit={(e) => { e.preventDefault(); if (reply.trim()) void act({ action: "draft", body: reply }).then(() => setReply("")); }}>
              <textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} placeholder={t("پاسخ را بنویسید…", "Write a reply…")} maxLength={4000} aria-label={t("پاسخ", "Reply")} />
              <Button type="submit" variant="primary" disabled={busy || !reply.trim()}>{t("ذخیره به‌عنوان پیش‌نویس", "Save as draft")}</Button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
