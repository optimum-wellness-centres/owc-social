import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { easeOut, LightSweep } from "../primitives/motion";
import { theme } from "../theme";

/** "NPN" capsule + eight digit tiles that resolve one by one. `digits` must be the real number. */
export const NPNBadge: React.FC<{ digits: string; delay?: number; tile?: number }> = ({ digits, delay = 0, tile = 104 }) => {
  const frame = useCurrentFrame();
  const enter = interpolate(frame, [delay, delay + 18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut });
  return (
    <div style={{ opacity: enter, transform: `translateY(${(1 - enter) * 30}px)` }}>
      <div style={{ display: "inline-block", fontFamily: theme.font.sans, fontWeight: 600, fontSize: 34, letterSpacing: "0.3em", padding: "14px 26px 14px 34px", borderRadius: 999, background: theme.color.accent, color: "#fff", marginBottom: 28, position: "relative", overflow: "hidden" }}>
        NPN
        <LightSweep delay={delay + 26} dur={30} opacity={0.3} />
      </div>
      <div style={{ display: "flex", gap: 10 }}>
        {digits.split("").map((d, i) => {
          const t = interpolate(frame, [delay + 14 + i * 3, delay + 14 + i * 3 + 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: easeOut });
          return (
            <div key={i} style={{ width: tile, height: tile * 1.3, borderRadius: 18, background: "#ffffff0d", border: `1.5px solid ${theme.color.accentSoft}55`, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              <div style={{ fontFamily: theme.font.sans, fontWeight: 500, fontSize: tile * 0.66, color: theme.color.paper, fontVariantNumeric: "tabular-nums lining-nums", opacity: t, transform: `translateY(${(1 - t) * 40}px)` }}>{d}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
