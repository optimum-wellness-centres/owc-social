import React from "react";
import { Composition } from "remotion";
import { FORMATS, type CompositionProps } from "../types";
import { NPN_DURATION_SECONDS, NpnEducation } from "./compositions/NpnEducation";

const defaultProps: CompositionProps = {
  input: { template: "npn-education", hook: "", format: "reel" },
  assets: {},
  data: {},
};

/** One composition per template; dimensions and duration come from the input so every format reuses the same layout. */
export const Root: React.FC = () => (
  <>
    <Composition
      id="npn-education"
      component={NpnEducation as React.FC<Record<string, unknown>>}
      defaultProps={defaultProps as unknown as Record<string, unknown>}
      width={1080}
      height={1920}
      fps={30}
      durationInFrames={NPN_DURATION_SECONDS * 30}
      calculateMetadata={({ props }) => {
        const p = props as unknown as CompositionProps;
        const f = FORMATS[p.input.format];
        return { width: f.width, height: f.height, fps: f.fps, durationInFrames: Math.round((p.input.durationSeconds ?? NPN_DURATION_SECONDS) * f.fps) };
      }}
    />
  </>
);
