"use client";
import { useState } from "react";

export type MedicalStatus = "normal" | "mild_deviation" | "evaluation_needed" | "urgent" | "unreadable";

export interface MedicalMeasurementView {
  original_name: string;
  standardized_name?: string;
  original_value: string;
  unit: string;
  reference_range: string;
  status: MedicalStatus;
  interpretation: string;
  extraction_confidence?: string;
}

export interface MedicalReportView {
  document_kind: string;
  document_type: string;
  document_language: string;
  report_date: string | null;
  document_quality: {
    readability: string;
    missing_pages?: boolean;
    uncertain_fields?: string[];
    prompt_injection_detected?: boolean;
  };
  measurements: MedicalMeasurementView[];
  reported_findings?: string[];
  reported_impression?: string[];
  urgent_findings?: string[];
  recommended_follow_up?: string[];
  limitations?: string[];
  follow_up_questions?: string[];
  verified_references?: Array<{ title: string; organization: string; url: string }>;
  executive_summary?: string;
}

const BADGE: Record<MedicalStatus, { emoji: string; fa: string; en: string; cls: string }> = {
  normal: { emoji: "🟢", fa: "در محدوده مرجع", en: "Within range", cls: "med-ok" },
  mild_deviation: { emoji: "🟡", fa: "انحراف خفیف", en: "Mild deviation", cls: "med-warn" },
  evaluation_needed: { emoji: "🟠", fa: "نیازمند بررسی", en: "Needs evaluation", cls: "med-eval" },
  urgent: { emoji: "🔴", fa: "بالقوه اورژانسی", en: "Potentially urgent", cls: "med-urgent" },
  unreadable: { emoji: "⚪", fa: "ناخوانا / ناقص", en: "Unreadable", cls: "med-unknown" },
};

const QUICK_ACTIONS_FA = [
  "توضیح ساده‌تر",
  "تحلیل تخصصی‌تر",
  "موارد غیرطبیعی",
  "آیا وضعیت خطرناک است؟",
  "مقایسه با آزمایش قبلی",
  "چه آزمایش‌هایی لازم است؟",
  "چه پزشکی مراجعه کنم؟",
  "توصیه‌های تغذیه‌ای",
  "سؤال‌هایی که از پزشک بپرسم",
  "خلاصه برای پزشک",
  "افزودن آزمایش جدید",
];

const QUICK_ACTIONS_EN = [
  "Explain Simply",
  "Detailed Analysis",
  "Abnormal Results",
  "Is This Urgent?",
  "Compare Previous Reports",
  "Recommended Follow-Up",
  "Which Specialist?",
  "Nutrition Guidance",
  "Questions for My Doctor",
  "Physician Summary",
  "Upload Another Report",
];

export function MedicalReportCard({
  report,
  lang = "fa",
  onQuickAction,
  onUploadAnother,
}: {
  report: MedicalReportView;
  lang?: string;
  onQuickAction?: (prompt: string) => void;
  onUploadAnother?: () => void;
}) {
  const fa = lang === "fa";
  const [pdfBusy, setPdfBusy] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const actions = fa ? QUICK_ACTIONS_FA : QUICK_ACTIONS_EN;

  async function downloadPdf() {
    setPdfBusy(true);
    try {
      const r = await fetch("/api/medical/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(report),
      });
      if (!r.ok) return;
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "aifekr-medical-report-analysis.pdf";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <section
      className="med-card"
      dir={fa ? "rtl" : "ltr"}
      style={{
        display: "grid",
        gap: 14,
        padding: 18,
        borderRadius: 18,
        border: "1px solid var(--border, #30323b)",
        background: "linear-gradient(180deg, rgba(26,28,36,.86), rgba(16,18,24,.92))",
      }}
    >
      <header style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <span style={{ fontSize: 11.5, color: "#ff8a32", fontWeight: 700 }}>
            {fa ? "تحلیلگر گزارش پزشکی AIFekr (دستیار هوش مصنوعی)" : "AIFekr AI Medical Report Analyst"}
          </span>
          <h3 style={{ margin: "4px 0 0", fontSize: 17 }}>{report.document_type}</h3>
          <p style={{ margin: "4px 0 0", fontSize: 12.5, opacity: 0.72 }}>
            {fa ? "تاریخ گزارش: " : "Report date: "}
            {report.report_date || (fa ? "نامشخص" : "Not specified")} ·{" "}
            {fa ? "خوانایی: " : "Readability: "}
            {report.document_quality.readability}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn" onClick={() => setExpanded((v) => !v)}>
            {expanded ? (fa ? "جمع کردن جزئیات" : "Collapse") : fa ? "نمایش جزئیات" : "Expand"}
          </button>
          <button type="button" className="btn primary" disabled={pdfBusy} onClick={() => void downloadPdf()}>
            {pdfBusy ? (fa ? "در حال ساخت PDF…" : "Exporting…") : fa ? "دانلود گزارش PDF" : "Download PDF"}
          </button>
        </div>
      </header>

      {!!report.urgent_findings?.length && (
        <div
          role="alert"
          style={{
            padding: "12px 14px",
            borderRadius: 12,
            border: "1px solid #ef444488",
            background: "#ef44441f",
            color: "#fecaca",
          }}
        >
          <strong>{fa ? "🔴 توجه فوری / بالقوه اورژانسی" : "🔴 Potentially Urgent Attention Required"}</strong>
          <ul style={{ margin: "6px 0 0", paddingInlineStart: 20 }}>
            {report.urgent_findings.map((u, i) => (
              <li key={i}>{u}</li>
            ))}
          </ul>
        </div>
      )}

      {report.document_quality.readability !== "clear" && (
        <div className="plan-notice" style={{ fontSize: 12.5 }}>
          {fa
            ? "کیفیت خوانایی این تصویر کامل نیست؛ مقادیر نامشخص حدس زده نشده‌اند. در صورت امکان تصویر واضح‌تری ارسال کنید."
            : "Image readability is limited; uncertain values were not guessed. Please upload a clearer photo if possible."}
        </div>
      )}

      {report.executive_summary && (
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.8 }}>{report.executive_summary}</p>
      )}

      {expanded && report.measurements.length > 0 && (
        <div className="domain-table-wrap">
          <table className="domain-table">
            <thead>
              <tr>
                <th>{fa ? "آزمایش / یافته" : "Test / Finding"}</th>
                <th>{fa ? "نتیجه" : "Result"}</th>
                <th>{fa ? "محدوده مرجع" : "Ref. Range"}</th>
                <th>{fa ? "وضعیت" : "Status"}</th>
                <th>{fa ? "توضیح" : "Explanation"}</th>
              </tr>
            </thead>
            <tbody>
              {report.measurements.map((m, i) => {
                const b = BADGE[m.status] ?? BADGE.unreadable;
                return (
                  <tr key={`${m.original_name}-${i}`}>
                    <td>{m.original_name}</td>
                    <td dir="ltr">{`${m.original_value} ${m.unit}`.trim()}</td>
                    <td dir="ltr">{m.reference_range || "—"}</td>
                    <td>{`${b.emoji} ${fa ? b.fa : b.en}`}</td>
                    <td>{m.interpretation}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {expanded && !!report.recommended_follow_up?.length && (
        <div>
          <h4 style={{ margin: "0 0 6px", fontSize: 14 }}>{fa ? "گام‌های پیشنهادی بعدی" : "Recommended Next Steps"}</h4>
          <ul style={{ margin: 0, paddingInlineStart: 20, fontSize: 13.5, lineHeight: 1.7 }}>
            {report.recommended_follow_up.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}

      {expanded && !!report.follow_up_questions?.length && (
        <div>
          <h4 style={{ margin: "0 0 6px", fontSize: 14 }}>{fa ? "سؤال‌های تکمیلی" : "Follow-Up Questions"}</h4>
          <ol style={{ margin: 0, paddingInlineStart: 20, fontSize: 13.5, lineHeight: 1.7 }}>
            {report.follow_up_questions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ol>
        </div>
      )}

      {expanded && !!report.verified_references?.length && (
        <div>
          <h4 style={{ margin: "0 0 6px", fontSize: 14 }}>{fa ? "منابع معتبر" : "Verified References"}</h4>
          <ul style={{ margin: 0, paddingInlineStart: 20, fontSize: 12.5 }}>
            {report.verified_references.map((ref, i) => (
              <li key={i}>
                <a href={ref.url} target="_blank" rel="noopener noreferrer">{ref.title}</a> ({ref.organization})
              </li>
            ))}
          </ul>
        </div>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {actions.map((label) => (
          <button
            key={label}
            type="button"
            className="btn"
            style={{ fontSize: 12, padding: "6px 10px", minBlockSize: 32 }}
            onClick={() => {
              if (label === "افزودن آزمایش جدید" || label === "Upload Another Report") onUploadAnother?.();
              else onQuickAction?.(label);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <p style={{ margin: 0, fontSize: 11.5, opacity: 0.7 }}>
        {fa
          ? "این تحلیل توسط دستیار هوش مصنوعی ارائه شده و جایگزین تشخیص، تجویز یا معاینه پزشک متخصص نیست."
          : "This interpretation is generated by an AI assistant and is not a medical diagnosis, prescription, or substitute for a licensed physician."}
      </p>
    </section>
  );
}
