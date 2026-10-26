import React from "react";
import { fade, slide, LightSweep } from "../primitives/motion";
import { theme } from "../theme";

const card: React.CSSProperties = { position: "relative", overflow: "hidden", borderRadius: 28, background: "#ffffff0a", border: "1.5px solid #ffffff1c", padding: "34px 40px" };

export const FeatureCard: React.FC<{ index?: string; title: string; body?: string; frame: number; delay: number }> = ({ index, title, body, frame, delay }) => (
  <div style={{ ...card, opacity: fade(frame, delay), transform: `translateY(${slide(frame, delay, 40)}px)` }}>
    <div style={{ display: "flex", gap: 28, alignItems: "baseline" }}>
      {index && <div style={{ fontFamily: theme.font.sans, fontWeight: 500, fontSize: 28, letterSpacing: "0.2em", color: theme.color.accentSoft }}>{index}</div>}
      <div>
        <div style={{ fontFamily: theme.font.serif, fontSize: 62, lineHeight: 1.05, color: theme.color.paper }}>{title}</div>
        {body && <div style={{ fontFamily: theme.font.sans, fontSize: 34, lineHeight: 1.35, color: theme.color.muted, marginTop: 10, textWrap: "balance" as never }}>{body}</div>}
      </div>
    </div>
    <LightSweep delay={delay + 10} opacity={0.12} />
  </div>
);

export const ComparisonCard: React.FC<{ label: string; points: string[]; frame: number; delay: number; highlight?: boolean }> = ({ label, points, frame, delay, highlight }) => (
  <div style={{ ...card, flex: 1, opacity: fade(frame, delay), transform: `translateY(${slide(frame, delay, 40)}px)`, background: highlight ? `${theme.color.accent}33` : card.background }}>
    <div style={{ fontFamily: theme.font.serif, fontSize: 58, color: theme.color.paper, marginBottom: 14 }}>{label}</div>
    {points.map((p, i) => <div key={i} style={{ fontFamily: theme.font.sans, fontSize: 32, lineHeight: 1.4, color: theme.color.muted }}>{p}</div>)}
  </div>
);

/** Real reviews only. `quote` must be a verbatim, verified customer quote. */
export const ReviewCard: React.FC<{ quote: string; author?: string; rating?: number; frame: number; delay: number }> = ({ quote, author, rating, frame, delay }) => (
  <div style={{ ...card, opacity: fade(frame, delay), transform: `translateY(${slide(frame, delay, 40)}px)` }}>
    {rating !== undefined && <div style={{ color: theme.color.accentSoft, fontSize: 40, letterSpacing: 6, marginBottom: 14 }}>{"★".repeat(Math.round(rating))}{"☆".repeat(5 - Math.round(rating))}</div>}
    <div style={{ fontFamily: theme.font.serif, fontSize: 56, lineHeight: 1.15, color: theme.color.paper }}>“{quote}”</div>
    {author && <div style={{ fontFamily: theme.font.sans, fontSize: 28, letterSpacing: "0.12em", textTransform: "uppercase", color: theme.color.muted, marginTop: 22 }}>{author}</div>}
  </div>
);
