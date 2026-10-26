import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
export const easeOut = Easing.bezier(0.16, 1, 0.3, 1);
export const easeInOut = Easing.bezier(0.65, 0, 0.35, 1);

/** Opacity 0→1 over `dur` frames starting at `start`. */
export const fade = (frame: number, start: number, dur = 12) => interpolate(frame, [start, start + dur], [0, 1], { ...clamp, easing: easeOut });
export const fadeOut = (frame: number, end: number, dur = 10) => 1 - fade(frame, end - dur, dur);

/** Pixel offset sliding to 0. */
export const slide = (frame: number, start: number, distance = 60, dur = 22) => interpolate(frame, [start, start + dur], [distance, 0], { ...clamp, easing: easeOut });

/** Scale from `from`→1. */
export const scaleIn = (frame: number, start: number, from = 0.92, dur = 24) => interpolate(frame, [start, start + dur], [from, 1], { ...clamp, easing: easeOut });

export const useSpring = (start: number, config: { damping?: number; stiffness?: number; mass?: number } = {}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - start, fps, config: { damping: 200, stiffness: 120, mass: 1, ...config } });
};

/** Delay for item i in a staggered group. */
export const stagger = (i: number, step = 5) => i * step;

/** Slow vertical drift (px) for a premium "floating" feel. */
export const slowFloat = (frame: number, amp = 8, period = 150) => Math.sin((frame / period) * Math.PI * 2) * amp;
export const slowRotation = (frame: number, deg = 1.2, period = 240) => Math.sin((frame / period) * Math.PI * 2) * deg;
export const parallax = (frame: number, total: number, depth: number) => interpolate(frame, [0, total], [0, depth], clamp);

/** Count up from 0 to `to`. */
export const counter = (frame: number, start: number, dur: number, to: number) => Math.round(interpolate(frame, [start, start + dur], [0, to], { ...clamp, easing: easeOut }));
/** Reveal the first N characters of `text`. */
export const typeReveal = (text: string, frame: number, start: number, charsPerFrame = 0.9) => text.slice(0, Math.max(0, Math.floor((frame - start) * charsPerFrame)));

/**
 * Text/content rising out of an overflow-hidden line mask. The content starts fully below the mask (100% of its own
 * height plus the descender padding), so nothing flashes at frame 0, and eases in and out smoothly (no abrupt first step, no long crawl at the end).
 * `pad` (px) is extra room below the line so descenders (g, y, p) are never clipped.
 */
export const MaskReveal: React.FC<{ delay?: number; dur?: number; pad?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ delay = 0, dur = 26, pad = 40, children, style }) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [delay, delay + dur], [1, 0], { ...clamp, easing: Easing.bezier(0.4, 0, 0.2, 1) });
  return (
    <div style={{ overflow: "hidden", paddingBottom: pad, marginBottom: -pad, ...style }}>
      <div style={{ transform: `translateY(calc(${t * 100}% + ${t * pad}px))`, willChange: "transform" }}>{children}</div>
    </div>
  );
};

/** A diagonal specular sweep across its box, once. */
export const LightSweep: React.FC<{ delay: number; dur?: number; opacity?: number }> = ({ delay, dur = 34, opacity = 0.35 }) => {
  const frame = useCurrentFrame();
  const x = interpolate(frame, [delay, delay + dur], [-60, 160], { ...clamp, easing: easeInOut });
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", borderRadius: "inherit" }}>
      <div style={{ position: "absolute", top: "-20%", bottom: "-20%", width: "30%", left: `${x}%`, transform: "skewX(-18deg)", background: `linear-gradient(90deg, transparent, rgba(255,255,255,${opacity}), transparent)` }} />
    </div>
  );
};
