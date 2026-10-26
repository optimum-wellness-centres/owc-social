import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { CompositionProps } from "../../types";
import { BrandOutro } from "../components/BrandOutro";
import { Grain, GradientBackground, GridBackground } from "../components/Backgrounds";
import { CalloutArrow } from "../components/Callout";
import { FeatureCard } from "../components/Cards";
import { NPNBadge } from "../components/NPNBadge";
import { ProductPackshot } from "../components/ProductPackshot";
import { Headline, Kicker, Subheadline } from "../components/Type";
import { fade, fadeOut, scaleIn, slide, stagger } from "../primitives/motion";
import { theme } from "../theme";

export interface NpnData {
  /** Example number shown in the badge. Must be a real, verified NPN (validated before render). */
  exampleNpn: string;
  explainer: Array<{ title: string; body: string }>;
  packshots: Array<{ src: string; srcSize: number; npn: string; box: { x: number; y: number; w: number; h: number } }>;
  lookup: string;
  handle: string;
}

/** Scene windows in seconds: [start, end). Neighbouring scenes overlap slightly for a soft hand-off. */
export const NPN_TIMELINE = { hook: [0, 1.9], look: [1.7, 4.2], explain: [4.0, 8.0], label: [7.8, 11.6], outro: [11.4, 14.0] } as const;
export const NPN_DURATION_SECONDS = 14;

const Scene: React.FC<{ range: readonly [number, number]; children: React.ReactNode; exit?: boolean }> = ({ range, children, exit = true }) => {
  const { fps } = useVideoConfig();
  const from = Math.round(range[0] * fps);
  const dur = Math.round((range[1] - range[0]) * fps);
  return (
    <Sequence from={from} durationInFrames={dur} layout="none">
      <SceneBody dur={dur} exit={exit}>{children}</SceneBody>
    </Sequence>
  );
};
const SceneBody: React.FC<{ dur: number; exit: boolean; children: React.ReactNode }> = ({ dur, exit, children }) => {
  const frame = useCurrentFrame();
  return <AbsoluteFill style={{ opacity: exit ? fadeOut(frame, dur, 9) : 1 }}>{children}</AbsoluteFill>;
};

const Safe: React.FC<{ children: React.ReactNode; justify?: "center" | "flex-start"; style?: React.CSSProperties }> = ({ children, justify = "center", style }) => {
  const { height } = useVideoConfig();
  const compact = height < 1500; // 4:5 and 1:1 get a tighter frame
  return (
    <div style={{ position: "absolute", left: theme.safe.left, right: theme.safe.right, top: compact ? 110 : theme.safe.top, bottom: compact ? 110 : theme.safe.bottom, display: "flex", flexDirection: "column", justifyContent: justify, ...style }}>{children}</div>
  );
};

export const NpnEducation: React.FC<CompositionProps> = ({ assets, data }) => {
  const d = data as unknown as NpnData;
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const T = NPN_TIMELINE;
  const lf = (s: number) => frame - Math.round(s * fps); // frame relative to a scene start

  return (
    <AbsoluteFill style={{ background: theme.color.ink }}>
      <GradientBackground />
      <GridBackground />

      {/* 1 — Hook */}
      <Scene range={T.hook}>
        <Safe>
          <Kicker style={{ marginBottom: 54 }}>Label basics</Kicker>
          <Headline lines={["Buying", "supplements", "in Canada?"]} size={176} step={6} />
        </Safe>
      </Scene>

      {/* 2 — The number */}
      <Scene range={T.look}>
        <LookScene exampleNpn={d.exampleNpn} />
      </Scene>

      {/* 3 — What it means (conservative; mirrors Health Canada's own wording) */}
      <Scene range={T.explain}>
        <Safe>
          <Headline lines={["What an", "NPN means"]} size={110} step={6} />
          <div style={{ display: "flex", flexDirection: "column", gap: 24, marginTop: 56 }}>
            {d.explainer.map((e, i) => (
              <FeatureCard key={i} index={`0${i + 1}`} title={e.title} body={e.body} frame={lf(T.explain[0]) + 0} delay={14 + stagger(i, 14)} />
            ))}
          </div>
        </Safe>
      </Scene>

      {/* 4 — Check the label: real packshots, untouched */}
      <Scene range={T.label}>
        <LabelScene d={d} />
      </Scene>

      {/* 5 — Sign-off */}
      <Scene range={T.outro} exit={false}>
        <Safe><SignOff handle={d.handle} logo={assets.logo} /></Safe>
      </Scene>

      <Grain />
      {assets.audio ? <Audio src={staticFile(assets.audio)} /> : null}
      <div style={{ display: "none" }}>{width}</div>
    </AbsoluteFill>
  );
};

const SignOff: React.FC<{ handle: string; logo?: string }> = ({ handle, logo }) => {
  const frame = useCurrentFrame();
  return <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}><BrandOutro frame={frame} handle={handle} logo={logo} /></div>;
};

const LookScene: React.FC<{ exampleNpn: string }> = ({ exampleNpn }) => {
  const frame = useCurrentFrame();
  return (
    <Safe>
      <Kicker style={{ marginBottom: 40, opacity: fade(frame, 0) }}>Look for these</Kicker>
      <NPNBadge digits={exampleNpn} delay={4} tile={96} />
      <div style={{ marginTop: 72 }}>
        <Headline lines={["Eight digits."]} size={190} delay={40} />
        <Subheadline style={{ marginTop: 26, opacity: fade(frame, 56), transform: `translateY(${slide(frame, 56, 24)}px)` }}>Printed right on the label.</Subheadline>
      </div>
    </Safe>
  );
};

const LabelScene: React.FC<{ d: NpnData }> = ({ d }) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const size = 1100;
  const compact = height < 1500;
  const top = compact ? 250 : 380;
  const swap = Math.round(1.75 * fps); // second packshot takes over here
  return (
    <>
      <Safe justify="flex-start" style={{ bottom: "auto" }}>
        <Headline lines={["Check the label."]} size={120} />
      </Safe>
      <div style={{ position: "absolute", left: 0, right: 0, top: top + 120, height: size * 0.7, background: `radial-gradient(ellipse 50% 50% at 50% 50%, #ffffff1c 0%, transparent 70%)`, opacity: fade(frame, 0, 24) }} />
      {d.packshots.map((p, i) => {
        const start = i === 0 ? 0 : swap;
        const end = i === 0 ? swap + 6 : 9999;
        if (frame < start || frame > end) return null;
        const local = frame - start;
        const o = (i === 0 ? fade(frame, 4, 14) * (frame > swap - 4 ? 1 - fade(frame, swap - 4, 10) : 1) : fade(frame, start, 12));
        return (
          <div key={i} style={{ position: "absolute", left: (1080 - size) / 2, top }}>
            <ProductPackshot src={p.src} width={size} frame={local} opacity={o} scale={scaleIn(local, 0, 0.94, 30)} y={slide(local, 0, 40, 30)}>
              <CalloutArrow box={p.box} srcSize={p.srcSize} renderSize={size} delay={24} label={`NPN ${p.npn}`} leader={64} />
            </ProductPackshot>
          </div>
        );
      })}
      <div style={{ position: "absolute", left: theme.safe.left, right: theme.safe.right, bottom: compact ? 90 : theme.safe.bottom, opacity: fade(frame, Math.round(2.2 * fps)), transform: `translateY(${slide(frame, Math.round(2.2 * fps), 30)}px)` }}>
        <div style={{ borderTop: `2px solid ${theme.color.accent}`, paddingTop: 26 }}>
          <Subheadline size={38} color={theme.color.paper}>{d.lookup}</Subheadline>
        </div>
      </div>
    </>
  );
};
