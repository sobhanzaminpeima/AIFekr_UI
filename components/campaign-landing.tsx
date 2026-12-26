import React from "react";

export interface CampaignFeature {
  badge: string;
  title: string;
  desc: string;
}

export interface CampaignStep {
  num: string;
  title: string;
  desc: string;
}

export interface CampaignFaq {
  q: string;
  a: string;
}

export interface CampaignLandingProps {
  eyebrow: string;
  title: string;
  highlight: string;
  subtitle: string;
  priceNote: string;
  primaryCtaLabel: string;
  primaryCtaHref: string;
  secondaryCtaLabel: string;
  secondaryCtaHref: string;
  highlights: string[];
  features: CampaignFeature[];
  steps: CampaignStep[];
  faqs: CampaignFaq[];
  finalTitle: string;
  finalSubtitle: string;
}

export function CampaignLanding(p: CampaignLandingProps) {
  return (
    <div
      dir="rtl"
      lang="fa"
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(ellipse 80% 45% at 50% -10%, rgba(234,88,12,0.22), transparent 65%), #09090d",
        color: "#f5f5f4",
        fontFamily: "Vazirmatn, Arial, sans-serif",
        paddingBottom: 64,
      }}
    >
      {/* Minimal fast top bar for Instagram in-app browser */}
      <header
        style={{
          maxWidth: 1080,
          margin: "0 auto",
          padding: "18px 20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <a
          href="/"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            fontWeight: 800,
            fontSize: 19,
            letterSpacing: -0.5,
          }}
        >
          <span
            style={{
              width: 12,
              height: 12,
              borderRadius: 999,
              background: "#ff6b00",
              boxShadow: "0 0 16px rgba(255,107,0,0.9)",
            }}
          />
          <span>AIFekr</span>
        </a>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <a
            href="/pricing"
            style={{
              fontSize: 13,
              color: "#cbc9cf",
              padding: "8px 12px",
            }}
          >
            تعرفه‌ها
          </a>
          <a
            href={p.primaryCtaHref}
            style={{
              fontSize: 13,
              fontWeight: 700,
              color: "#fff",
              background: "#ea580c",
              padding: "9px 16px",
              borderRadius: 999,
              boxShadow: "0 8px 24px -8px rgba(234,88,12,0.8)",
            }}
          >
            شروع کنید
          </a>
        </div>
      </header>

      {/* Hero */}
      <main style={{ maxWidth: 1040, margin: "0 auto", padding: "28px 20px 0" }}>
        <section style={{ textAlign: "center", maxWidth: 780, margin: "0 auto 52px" }}>
          <span
            style={{
              display: "inline-block",
              fontSize: 12,
              fontWeight: 700,
              color: "#ff9a48",
              background: "rgba(255,107,0,0.12)",
              border: "1px solid rgba(255,107,0,0.38)",
              padding: "6px 14px",
              borderRadius: 999,
              marginBottom: 18,
            }}
          >
            {p.eyebrow}
          </span>
          <h1
            style={{
              fontSize: "clamp(28px, 6vw, 48px)",
              lineHeight: 1.4,
              fontWeight: 800,
              margin: "0 0 14px",
              letterSpacing: -0.6,
            }}
          >
            {p.title}{" "}
            <span style={{ color: "#ff7a1a" }}>{p.highlight}</span>
          </h1>
          <p
            style={{
              fontSize: "clamp(15px, 2.5vw, 18px)",
              lineHeight: 1.85,
              color: "#b8b6c2",
              margin: "0 auto 24px",
              maxWidth: 660,
            }}
          >
            {p.subtitle}
          </p>

          <div
            style={{
              display: "flex",
              gap: 12,
              justifyContent: "center",
              flexWrap: "wrap",
              marginBottom: 18,
            }}
          >
            <a
              href={p.primaryCtaHref}
              style={{
                background: "linear-gradient(135deg, #ff7415, #d94e07)",
                color: "#fff",
                fontWeight: 800,
                fontSize: 15,
                padding: "14px 26px",
                borderRadius: 14,
                boxShadow: "0 12px 32px -10px rgba(255,107,0,0.7)",
              }}
            >
              {p.primaryCtaLabel}
            </a>
            <a
              href={p.secondaryCtaHref}
              style={{
                background: "rgba(255,255,255,0.05)",
                border: "1px solid rgba(255,255,255,0.16)",
                color: "#f5f5f4",
                fontWeight: 600,
                fontSize: 15,
                padding: "14px 24px",
                borderRadius: 14,
              }}
            >
              {p.secondaryCtaLabel}
            </a>
          </div>

          <p style={{ fontSize: 13, color: "#62cf94", fontWeight: 600 }}>
            {p.priceNote}
          </p>

          <div
            style={{
              display: "flex",
              gap: 10,
              justifyContent: "center",
              flexWrap: "wrap",
              marginTop: 22,
            }}
          >
            {p.highlights.map((h) => (
              <span
                key={h}
                style={{
                  fontSize: 12,
                  color: "#d4d3dc",
                  background: "rgba(255,255,255,0.04)",
                  border: "1px solid rgba(255,255,255,0.10)",
                  padding: "6px 12px",
                  borderRadius: 999,
                }}
              >
                ✓ {h}
              </span>
            ))}
          </div>
        </section>

        {/* Features Grid */}
        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: 16,
            marginBottom: 48,
          }}
        >
          {p.features.map((f) => (
            <article
              key={f.title}
              style={{
                background: "rgba(22,22,28,0.92)",
                border: "1px solid rgba(255,255,255,0.09)",
                borderRadius: 18,
                padding: 20,
              }}
            >
              <span
                style={{
                  display: "inline-block",
                  fontSize: 11,
                  fontWeight: 700,
                  color: "#ff9a48",
                  background: "rgba(255,107,0,0.14)",
                  padding: "4px 10px",
                  borderRadius: 999,
                  marginBottom: 12,
                }}
              >
                {f.badge}
              </span>
              <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 8 }}>
                {f.title}
              </h2>
              <p style={{ fontSize: 14, lineHeight: 1.8, color: "#a8a6ad" }}>
                {f.desc}
              </p>
            </article>
          ))}
        </section>

        {/* How it works */}
        <section
          style={{
            background: "rgba(20,18,18,0.9)",
            border: "1px solid rgba(255,107,0,0.22)",
            borderRadius: 22,
            padding: "28px 24px",
            marginBottom: 48,
          }}
        >
          <h2 style={{ fontSize: 21, fontWeight: 800, marginBottom: 18, textAlign: "center" }}>
            چطور شروع کنی؟ (۳ قدم ساده)
          </h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: 16,
            }}
          >
            {p.steps.map((s) => (
              <div key={s.num} style={{ display: "grid", gap: 6 }}>
                <span
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 999,
                    background: "rgba(255,107,0,0.18)",
                    border: "1px solid #ff6b00",
                    color: "#ff9a48",
                    fontWeight: 800,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {s.num}
                </span>
                <strong style={{ fontSize: 15 }}>{s.title}</strong>
                <span style={{ fontSize: 13, lineHeight: 1.75, color: "#a8a6ad" }}>
                  {s.desc}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* FAQs */}
        <section style={{ maxWidth: 780, margin: "0 auto 52px" }}>
          <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 16, textAlign: "center" }}>
            سوالات پرتکرار
          </h2>
          <div style={{ display: "grid", gap: 10 }}>
            {p.faqs.map((item) => (
              <div
                key={item.q}
                style={{
                  background: "rgba(22,22,28,0.85)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  borderRadius: 14,
                  padding: "16px 18px",
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>
                  {item.q}
                </div>
                <div style={{ fontSize: 13, lineHeight: 1.8, color: "#a8a6ad" }}>
                  {item.a}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section
          style={{
            textAlign: "center",
            background:
              "linear-gradient(135deg, rgba(255,107,0,0.16), rgba(20,20,26,0.95))",
            border: "1px solid rgba(255,107,0,0.38)",
            borderRadius: 24,
            padding: "36px 24px",
          }}
        >
          <h2 style={{ fontSize: 24, fontWeight: 800, marginBottom: 10 }}>
            {p.finalTitle}
          </h2>
          <p style={{ fontSize: 14, color: "#cbc9cf", marginBottom: 22 }}>
            {p.finalSubtitle}
          </p>
          <a
            href={p.primaryCtaHref}
            style={{
              display: "inline-block",
              background: "linear-gradient(135deg, #ff7415, #d94e07)",
              color: "#fff",
              fontWeight: 800,
              fontSize: 15,
              padding: "14px 30px",
              borderRadius: 14,
              boxShadow: "0 12px 32px -10px rgba(255,107,0,0.7)",
            }}
          >
            {p.primaryCtaLabel}
          </a>
        </section>
      </main>
    </div>
  );
}
