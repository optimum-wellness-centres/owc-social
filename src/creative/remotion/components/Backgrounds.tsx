import React from "react";
import { AbsoluteFill, interpolate, random, useCurrentFrame, useVideoConfig } from "remotion";
import { theme } from "../theme";

/** Deep neutral surface with a slow-drifting soft light. `lift` brightens the center behind a hero. */
export const GradientBackground: React.FC<{ lift?: number; hue?: string; tint?: string }> = ({ lift = 0.5, hue = theme.color.accent, tint }) => {
  const frame = useCurrentFrame();
  const { width, height, durationInFrames } = useVideoConfig();
  const drift = interpolate(frame, [0, durationInFrames], [0, 1]);
  return (
    <AbsoluteFill style={{ background: tint ?? theme.color.ink }}>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 70% 45% at ${50 + (drift - 0.5) * 14}% ${58}%, ${theme.color.inkLift} 0%, transparent 70%)`, opacity: 0.6 + lift * 0.4 }} />
      <AbsoluteFill style={{ background: `radial-gradient(circle ${width * 0.55}px at ${30 + drift * 40}% ${12 + drift * 8}%, ${hue}66 0%, transparent 70%)`, opacity: 0.7 }} />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 80% 40% at 80% 100%, ${theme.color.mint}22 0%, transparent 70%)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 120% 80% at 50% 50%, transparent 55%, #000000aa 100%)` }} />
      <div style={{ position: "absolute", width, height }} />
    </AbsoluteFill>
  );
};

/** Hairline grid with gentle parallax. */
export const GridBackground: React.FC<{ spacing?: number; opacity?: number }> = ({ spacing = 120, opacity = 0.06 }) => {
  const frame = useCurrentFrame();
  const { width, height, durationInFrames } = useVideoConfig();
  const shift = interpolate(frame, [0, durationInFrames], [0, -spacing * 0.8]);
  return (
    <AbsoluteFill style={{ opacity, transform: `translateY(${shift}px)` }}>
      <svg width={width} height={height + spacing * 2} style={{ position: "absolute", top: -spacing }}>
        {Array.from({ length: Math.ceil(width / spacing) + 1 }, (_, i) => <line key={`v${i}`} x1={i * spacing} y1={0} x2={i * spacing} y2={height + spacing * 2} stroke={theme.color.paper} strokeWidth={1} />)}
        {Array.from({ length: Math.ceil(height / spacing) + 3 }, (_, i) => <line key={`h${i}`} x1={0} y1={i * spacing} x2={width} y2={i * spacing} stroke={theme.color.paper} strokeWidth={1} />)}
      </svg>
    </AbsoluteFill>
  );
};

/** A handful of tiny motes. Deliberately sparse. */
export const FloatingParticles: React.FC<{ count?: number; opacity?: number }> = ({ count = 14, opacity = 0.35 }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {Array.from({ length: count }, (_, i) => {
        const x = random(`x${i}`) * width;
        const speed = 0.25 + random(`s${i}`) * 0.5;
        const y = (random(`y${i}`) * height - frame * speed + height * 4) % height;
        const r = 1.5 + random(`r${i}`) * 2.5;
        return <div key={i} style={{ position: "absolute", left: x, top: y, width: r, height: r, borderRadius: "50%", background: theme.color.paper, opacity: opacity * (0.3 + random(`o${i}`) * 0.7) }} />;
      })}
    </AbsoluteFill>
  );
};

/** Static film grain, baked once via SVG turbulence. */
export const Grain: React.FC<{ opacity?: number }> = ({ opacity = 0.07 }) => (
  <AbsoluteFill style={{ opacity, mixBlendMode: "overlay", pointerEvents: "none" }}>
    <svg width="100%" height="100%">
      <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" /><feColorMatrix type="saturate" values="0" /></filter>
      <rect width="100%" height="100%" filter="url(#grain)" />
    </svg>
  </AbsoluteFill>
);
