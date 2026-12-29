import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont as loadTikTokSans } from "@remotion/google-fonts/TikTokSans";
import { fade, useSpring } from "../primitives/motion";

const tiktok = loadTikTokSans("normal", { weights: ["700", "800"], subsets: ["latin"] });

export interface OmmcStoreEndCardProps {
  /** Last frame of the source clip, dissolved into the store image. */
  background: string;
  /** Store hero photo (wide); cropped to portrait around `focusX`. */
  hero: string;
  /** Horizontal focus of the portrait crop, as a CSS object-position percentage. */
  focusX: number;
  logo: string;
  headline: string;
  /** Bouncing down-arrow under the headline (only meaningful when the link is "below"). Default true. */
  arrow?: boolean;
  /** Product cutouts that bubble up around the frame after the headline. Empty = the plain card. */
  products?: PopProduct[];
  /** Optional big stamp over the centre of the frame (e.g. ["Black Friday", "Sale"]); the last line is set largest. */
  stamp?: { lines: string[]; y: number; at: number };
}

export interface PopProduct {
  src: string;
  /** Centre of the product on the 1080×1920 frame, px. */
  x: number;
  y: number;
  /** Rendered height, px. */
  height: number;
  rotate: number;
  /** Frame (within the card) the product pops in. */
  at: number;
}

export const OMMC_STORE_END_CARD_FRAMES = 71;

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Short sign-off for organic shop videos: the store's hero photo, the logo, and a TikTok-style caption pointing at the link. */
export const OmmcStoreEndCard: React.FC<OmmcStoreEndCardProps> = ({ background, hero, focusX, logo, headline, arrow = true, products = [], stamp }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const mix = interpolate(frame, [0, 9], [0, 1], { ...clamp, easing: Easing.bezier(0.4, 0, 0.2, 1) });
  const zoom = interpolate(frame, [0, durationInFrames], [1.12, 1.0], { ...clamp, easing: Easing.bezier(0.16, 1, 0.3, 1) });
  const logoIn = useSpring(6, { damping: 18, stiffness: 120 });
  const pop = useSpring(12, { damping: 10, stiffness: 170 });
  const bob = Math.sin(Math.max(0, frame - 26) / 5) * 10 * fade(frame, 24, 8);

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <AbsoluteFill style={{ opacity: 1 - mix, transform: `scale(${1 + mix * 0.06})` }}>
        <Img src={staticFile(background)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </AbsoluteFill>

      <AbsoluteFill style={{ opacity: mix }}>
        <AbsoluteFill style={{ transform: `scale(${zoom})`, transformOrigin: `50% 45%` }}>
          <Img src={staticFile(hero)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: `${focusX}% 50%` }} />
        </AbsoluteFill>
        <AbsoluteFill
          style={{
            background:
              "linear-gradient(180deg, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.18) 26%, rgba(0,0,0,0) 42%, rgba(0,0,0,0.05) 55%, rgba(0,0,0,0.55) 78%, rgba(0,0,0,0.72) 100%)",
          }}
        />
      </AbsoluteFill>

      {/* Products bubble in behind the logo and caption so the call to action always stays readable */}
      {products.map((p, i) => (
        <PopIn key={p.src} p={p} i={i} />
      ))}

      {stamp && <Stamp {...stamp} />}

      {/* Logo: clear of TikTok/IG top tabs */}
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 300 }}>
        <Img
          src={staticFile(logo)}
          style={{
            width: 640,
            opacity: logoIn,
            transform: `translateY(${(1 - logoIn) * -40}px)`,
            filter: "drop-shadow(0 6px 24px rgba(0,0,0,0.45))",
          }}
        />
      </AbsoluteFill>

      {/* Caption-style call to action, matching the video's on-screen text */}
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 1180 }}>
        <div
          style={{
            fontFamily: tiktok.fontFamily,
            fontWeight: 800,
            fontSize: 88,
            color: "#fff",
            letterSpacing: -1,
            WebkitTextStroke: "12px #000",
            paintOrder: "stroke fill",
            textShadow: "0 8px 30px rgba(0,0,0,0.35)",
            opacity: Math.min(1, pop * 1.4),
            transform: `scale(${0.6 + pop * 0.4}) rotate(${(1 - pop) * -4}deg)`,
          }}
        >
          {headline}
        </div>
        {arrow && <svg width="120" height="120" viewBox="0 0 24 24" style={{ marginTop: 18, opacity: fade(frame, 24, 8), transform: `translateY(${bob}px)`, overflow: "visible" }}>
          <path d="M12 3v15M5 12l7 7 7-7" fill="none" stroke="#000" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12 3v15M5 12l7 7 7-7" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const PopIn: React.FC<{ p: PopProduct; i: number }> = ({ p, i }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame - p.at;
  if (t < 0) return null;
  const s = spring({ frame: t, fps, config: { damping: 9, stiffness: 230, mass: 0.7 } });
  const float = Math.sin((t / (16 + i * 2.5)) * Math.PI) * 9 * Math.min(1, t / 12);
  const wobble = Math.sin((t / (22 + i * 3)) * Math.PI) * 2.2 * Math.min(1, t / 12);
  const ring = interpolate(t, [0, 12], [0, 1], clamp);
  return (
    <div style={{ position: "absolute", left: p.x, top: p.y, width: 0, height: 0 }}>
      {/* the "pop": a quick white ring bursting out from behind the product */}
      <div
        style={{
          position: "absolute",
          width: p.height * 1.1,
          height: p.height * 1.1,
          left: -p.height * 0.55,
          top: -p.height * 0.55,
          borderRadius: "50%",
          border: `${6 * (1 - ring) + 1}px solid rgba(255,255,255,${0.85 * (1 - ring)})`,
          transform: `scale(${0.3 + ring * 0.9})`,
        }}
      />
      <Img
        src={staticFile(p.src)}
        style={{
          position: "absolute",
          height: p.height,
          left: "50%",
          top: "50%",
          transform: `translate(-50%, calc(-50% + ${(1 - s) * 60 + float}px)) scale(${s}) rotate(${p.rotate + (1 - s) * -18 + wobble}deg)`,
          filter: "drop-shadow(0 18px 28px rgba(0,0,0,0.55))",
        }}
      />
    </div>
  );
};

/** Caption-style stamp that slams down onto the frame, same type treatment as the headline. */
const Stamp: React.FC<{ lines: string[]; y: number; at: number }> = ({ lines, y, at }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame - at;
  if (t < 0) return null;
  const s = spring({ frame: t, fps, config: { damping: 11, stiffness: 260, mass: 0.8 } });
  const text = (size: number, stroke: number): React.CSSProperties => ({
    fontFamily: tiktok.fontFamily, fontWeight: 800, fontSize: size, lineHeight: 0.95, color: "#fff", textTransform: "uppercase",
    letterSpacing: size > 120 ? 2 : 1, WebkitTextStroke: `${stroke}px #000`, paintOrder: "stroke fill", textShadow: "0 10px 34px rgba(0,0,0,0.45)",
  });
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: y }}>
      <div style={{ textAlign: "center", opacity: Math.min(1, t / 3), transform: `scale(${1.7 - s * 0.7}) rotate(${-3 + (1 - s) * 6}deg)` }}>
        {lines.map((l, i) => (i === lines.length - 1 ? <div key={l} style={text(170, 16)}>{l}</div> : <div key={l} style={text(76, 11)}>{l}</div>))}
      </div>
    </AbsoluteFill>
  );
};
