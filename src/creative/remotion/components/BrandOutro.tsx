import React from "react";
import { Img, staticFile } from "remotion";
import { MaskReveal, fade } from "../primitives/motion";
import { Kicker } from "./Type";
import { theme } from "../theme";

/** Quiet sign-off. Uses assets/brand/logo.png when present, otherwise a typographic wordmark. */
export const BrandOutro: React.FC<{ frame: number; logo?: string; handle: string }> = ({ frame, logo, handle }) => (
  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
    {logo ? (
      <Img src={staticFile(logo)} style={{ width: 800, opacity: fade(frame, 0, 18), transform: `scale(${0.96 + 0.04 * fade(frame, 0, 30)})` }} />
    ) : (
      <>
        <MaskReveal><div style={{ fontFamily: theme.font.serif, fontSize: 150, letterSpacing: "0.14em", color: theme.color.paper, lineHeight: 1 }}>OPTIMUM</div></MaskReveal>
        <MaskReveal delay={6}><div style={{ fontFamily: theme.font.sans, fontWeight: 500, fontSize: 40, letterSpacing: "0.42em", color: theme.color.accentSoft, marginTop: 30 }}>MIND &amp; MOVEMENT</div></MaskReveal>
        <MaskReveal delay={12}><div style={{ fontFamily: theme.font.sans, fontWeight: 500, fontSize: 40, letterSpacing: "0.42em", color: theme.color.accentSoft, marginTop: 14 }}>COLLECTIVE</div></MaskReveal>
      </>
    )}
    <div style={{ width: 120 * fade(frame, 22, 20), height: 2, background: theme.color.accent, margin: "54px 0 34px" }} />
    <div style={{ opacity: fade(frame, 30, 16) }}><Kicker style={{ letterSpacing: "0.16em", textTransform: "none", fontSize: 34 }}>{handle}</Kicker></div>
  </div>
);
