import React from "react";
import { MaskReveal } from "../primitives/motion";
import { theme } from "../theme";

export const Kicker: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ fontFamily: theme.font.sans, fontWeight: 500, fontSize: 28, letterSpacing: "0.22em", textTransform: "uppercase", color: theme.color.accentSoft, ...style }}>{children}</div>
);

/** Serif display headline; each entry in `lines` rises through its own mask. */
export const Headline: React.FC<{ lines: string[]; size?: number; delay?: number; step?: number; color?: string; align?: "left" | "center"; italicLast?: boolean }> = ({ lines, size = 132, delay = 0, step = 7, color = theme.color.paper, align = "left" }) => (
  <div style={{ textAlign: align }}>
    {lines.map((l, i) => (
      <MaskReveal key={i} delay={delay + i * step} pad={Math.round(size * 0.4)}>
        <div style={{ fontFamily: theme.font.serif, fontSize: size, lineHeight: 1.0, letterSpacing: "-0.01em", color, textTransform: "none" }}>{l}</div>
      </MaskReveal>
    ))}
  </div>
);

export const Subheadline: React.FC<{ children: React.ReactNode; size?: number; color?: string; style?: React.CSSProperties }> = ({ children, size = 42, color = theme.color.muted, style }) => (
  <div style={{ fontFamily: theme.font.sans, fontWeight: 400, fontSize: size, lineHeight: 1.35, color, ...style }}>{children}</div>
);
