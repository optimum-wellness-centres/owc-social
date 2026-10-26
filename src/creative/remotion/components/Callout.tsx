import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { easeOut } from "../primitives/motion";
import { theme } from "../theme";

/** Hairline ring + leader line + label pointing at a region of a packshot (coordinates in the packshot's own pixel space). */
export const CalloutArrow: React.FC<{ box: { x: number; y: number; w: number; h: number }; srcSize: number; renderSize: number; delay: number; label: string; labelSide?: "above" | "below"; leader?: number; showLabel?: boolean; stroke?: number }> = ({ box, srcSize, renderSize, delay, label, labelSide = "below", leader = 90, showLabel = true, stroke = 1 }) => {
  const frame = useCurrentFrame();
  const k = renderSize / srcSize;
  const p = interpolate(frame, [delay, delay + 20], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut });
  const pad = 14 * stroke;
  const x = box.x * k - pad, y = box.y * k - pad, w = box.w * k + pad * 2, h = box.h * k + pad * 2;
  const perim = 2 * (w + h);
  const cx = x + w / 2;
  const lineLen = leader * p;
  const labelY = labelSide === "below" ? y + h + lineLen : y - lineLen;
  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      <svg width={renderSize} height={renderSize} style={{ position: "absolute", overflow: "visible" }}>
        {/* ink underlay + paper stroke so the ring reads on blue, white and red labels alike */}
        <rect x={x} y={y} width={w} height={h} rx={14} fill="none" stroke={theme.color.ink} strokeWidth={9 * stroke} strokeDasharray={perim} strokeDashoffset={perim * (1 - p)} />
        <rect x={x} y={y} width={w} height={h} rx={14} fill="none" stroke={theme.color.paper} strokeWidth={4 * stroke} strokeDasharray={perim} strokeDashoffset={perim * (1 - p)} />
        {showLabel && <line x1={cx} x2={cx} y1={labelSide === "below" ? y + h : y} y2={labelY} stroke={theme.color.ink} strokeWidth={8} />}
        {showLabel && <line x1={cx} x2={cx} y1={labelSide === "below" ? y + h : y} y2={labelY} stroke={theme.color.paper} strokeWidth={3.5} />}
      </svg>
      {showLabel && <div style={{ position: "absolute", left: cx, top: labelY + (labelSide === "below" ? 8 : -8), transform: `translate(-50%, ${labelSide === "below" ? 0 : -100}%)`, opacity: interpolate(frame, [delay + 14, delay + 26], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }), fontFamily: theme.font.sans, fontWeight: 600, fontSize: 30, letterSpacing: "0.12em", color: "#fff", background: theme.color.accent, padding: "12px 24px", borderRadius: 999, whiteSpace: "nowrap" }}>{label}</div>}
    </div>
  );
};

/** Row of thin segments showing scene progress. */
export const ProgressIndicator: React.FC<{ scenes: number; active: number; progress: number }> = ({ scenes, active, progress }) => (
  <div style={{ display: "flex", gap: 8 }}>
    {Array.from({ length: scenes }, (_, i) => (
      <div key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: "#ffffff22", overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${i < active ? 100 : i === active ? progress * 100 : 0}%`, background: theme.color.accentSoft }} />
      </div>
    ))}
  </div>
);
