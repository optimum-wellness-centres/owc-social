import React from "react";
import { Img, staticFile } from "remotion";
import { slowFloat } from "../primitives/motion";
import { theme } from "../theme";

/**
 * The real supplier packshot, untouched: no regeneration, no re-lighting of the label.
 * Only transform / opacity / a soft contact shadow are applied around it.
 */
export const ProductPackshot: React.FC<{ src: string; width: number; frame: number; bbox?: { x0: number; y0: number; x1: number; y1: number }; srcSize?: number; opacity?: number; scale?: number; y?: number; float?: number; children?: React.ReactNode }> = ({ src, width, frame, bbox, srcSize = 1000, opacity = 1, scale = 1, y = 0, float = 6, children }) => (
  <div style={{ position: "relative", width, height: width, opacity, transform: `translateY(${y + slowFloat(frame, float)}px) scale(${scale})` }}>
    {/* contact shadow under the visible product (bbox), not the image frame */}
    <div style={bbox
      ? { position: "absolute", left: `${((bbox.x0 + (bbox.x1 - bbox.x0) * 0.08) / srcSize) * 100}%`, width: `${(((bbox.x1 - bbox.x0) * 0.84) / srcSize) * 100}%`, top: `${((bbox.y1 - (bbox.y1 - bbox.y0) * 0.03) / srcSize) * 100}%`, height: `${(((bbox.y1 - bbox.y0) * 0.07) / srcSize) * 100}%`, background: "radial-gradient(ellipse at center, #000000cc 0%, transparent 70%)", filter: "blur(14px)" }
      : { position: "absolute", left: "12%", right: "12%", bottom: "11%", height: "6%", background: "radial-gradient(ellipse at center, #000000cc 0%, transparent 70%)", filter: "blur(18px)" }} />
    <Img src={staticFile(src)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
    {children}
  </div>
);
