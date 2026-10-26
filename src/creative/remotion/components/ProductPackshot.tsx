import React from "react";
import { Img, staticFile } from "remotion";
import { slowFloat } from "../primitives/motion";
import { theme } from "../theme";

/**
 * The real supplier packshot, untouched: no regeneration, no re-lighting of the label.
 * Only transform / opacity / a soft contact shadow are applied around it.
 */
export const ProductPackshot: React.FC<{ src: string; width: number; frame: number; opacity?: number; scale?: number; y?: number; float?: number; children?: React.ReactNode }> = ({ src, width, frame, opacity = 1, scale = 1, y = 0, float = 6, children }) => (
  <div style={{ position: "relative", width, height: width, opacity, transform: `translateY(${y + slowFloat(frame, float)}px) scale(${scale})` }}>
    <div style={{ position: "absolute", left: "12%", right: "12%", bottom: "11%", height: "6%", background: "radial-gradient(ellipse at center, #000000cc 0%, transparent 70%)", filter: "blur(18px)" }} />
    <Img src={staticFile(src)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
    {children}
  </div>
);
