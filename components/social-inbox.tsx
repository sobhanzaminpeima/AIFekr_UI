"use client";
// «صندوق پیام»: one conversation per contact, with what they wrote and everything this account sent.
import { useEffect, useState, type ReactNode } from "react";
import { deliveryReason, dmStatus, originLabel } from "@/lib/social-delivery";

interface Message { id: string; direction: "inbound" | "outbound"; text: string | null; status: string; error: string | null; at: string; origin: string | null; campaign: string | null; textNotStored?: boolean }
interface Thread { contactId: string; username: string | null; canReply: boolean; lastAt: string; messages: Message[] }

export function SocialInbox({ threads, fa, reply }: { threads: Thread[]; fa: boolean; reply: (contactId: string) => ReactNode }) {
  const t = (f: string, e: string) => (fa ? f : e);
  const [chosen, setChosen] = useState<string | null>(null);
  const open = threads.find((x) => x.contactId === chosen) ?? threads[0];
  const time = (d: string) => new Date(d).toLocaleString(fa ? "fa-IR" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
  const name = (x: Thread) => (x.username ? `@${x.username}` : t("مخاطب بدون نام", "Unnamed contact"));
  const body = (m: Message) => m.text || (m.textNotStored ? t("پیام کمپین (متن آن زمان ذخیره نمی‌شد)", "Campaign message (its text was not stored then)") : t("(پیوست یا پیام بدون متن)", "(attachment or no text)"));
  // The newest message is the one worth seeing first.
  useEffect(() => {
    const list = document.getElementById("social-thread");
    if (list) list.scrollTop = list.scrollHeight;
  }, [open?.contactId, open?.messages.length]);

  if (!open) return <p className="crm-empty">{t("هنوز پیامی رد و بدل نشده است.", "No messages yet.")}</p>;
  return (
    <div className="re-inbox social-inbox">
      <section className="re-inbox-list" aria-label={t("گفت‌وگوها", "Conversations")}>
        <ul>
          {threads.map((x) => {
            const last = x.messages[x.messages.length - 1];
            return (
              <li key={x.contactId}>
                <button type="button" className={`re-conv${x === open ? " selected" : ""}`} aria-current={x === open} onClick={() => setChosen(x.contactId)}>
                  <span><strong><bdi>{name(x)}</bdi></strong></span>
                  <small className="muted">{time(x.lastAt)}</small>
                  <small className="re-conv-last">{last.direction === "outbound" ? t("شما: ", "You: ") : ""}{body(last)}</small>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <section aria-label={t("گفت‌وگو", "Conversation")}>
        <strong><bdi>{name(open)}</bdi></strong>
        <ol className="re-msgs" id="social-thread" tabIndex={0}>
          {open.messages.map((m) => (
            <li key={m.id} className={`re-msg${m.direction === "outbound" ? " out" : ""}`}>
              <p dir="auto" className={m.text ? undefined : "muted"}>{body(m)}</p>
              <small className="muted">
                {[originLabel(m, fa), time(m.at), m.direction === "outbound" ? dmStatus(m.status === "sending" ? "processing" : m.status, fa) : "", deliveryReason(m.error, fa)].filter(Boolean).join(" · ")}
              </small>
            </li>
          ))}
        </ol>
        {open.canReply ? reply(open.contactId) : <p className="muted">{t("این شخص هنوز به شما پیامی نداده؛ اینستاگرام تا آن موقع اجازهٔ پاسخ از اینجا را نمی‌دهد.", "This person has not written to you yet; Instagram allows a reply from here only after they do.")}</p>}
      </section>
    </div>
  );
}
