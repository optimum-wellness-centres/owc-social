import React from "react";
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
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
import { NPN_DURATION_SECONDS, NPN_TIMELINE } from "../../timeline";

export interface NpnData {
  /** Example number shown in the badge. Must be a real, verified NPN (validated before render). */
  exampleNpn: string;
  explainer: Array<{ title: string; body: string }>;
  packshots: Array<{ src: string; srcSize: number; npn: string; box?: { x: number; y: number; w: number; h: number }; bbox: { x0: number; y0: number; x1: number; y1: number } }>;
  /** The product shown large after the grid. */
  hero: { src: string; srcSize: number; npn: string; box?: { x: number; y: number; w: number; h: number }; bbox: { x0: number; y0: number; x1: number; y1: number } };
  lookupTitle: string;
  lookupBody: string;
  handle: string;
}

export { NPN_DURATION_SECONDS, NPN_TIMELINE };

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
              <FeatureCard key={i} index={`0${i + 1}`} title={e.title} body={e.body} frame={lf(T.explain[0]) + 0} delay={14 + stagger(i, 18)} />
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

      {assets.logo ? <FooterLogo src={assets.logo} hideAt={Math.round(T.outro[0] * fps)} /> : null}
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
        <Headline lines={["Eight digits."]} size={190} delay={34} />
        <Subheadline style={{ marginTop: 26, opacity: fade(frame, 48), transform: `translateY(${slide(frame, 48, 24)}px)` }}>Printed right on the label.</Subheadline>
      </div>
    </Safe>
  );
};

/** Phase 1: a 2x2 grid, every NPN called out at once. Phase 2: one product large, with the "public record" point. */
const LabelScene: React.FC<{ d: NpnData }> = ({ d }) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const sec = (s: number) => Math.round(s * fps);
  const compact = height < 1500;
  const GRID_OUT = 3.5; // seconds into the scene when the grid starts fading
  const HERO_IN = 3.9;
  const gridOpacity = 1 - fade(frame, sec(GRID_OUT), 14);
  const heroFrame = frame - sec(HERO_IN);

  // Grid geometry (reel): 2 columns x 2 rows of 480x380 cells, bottoms aligned so each chip sits right under its bottle.
  const cellW = 480, cellH = 440, chipH = 52;
  const colX = [50, 550];
  const rowTop = compact ? [250, 700] : [380, 900];

  return (
    <>
      <Safe justify="flex-start" style={{ bottom: "auto" }}>
        <Headline lines={["Check the label."]} size={120} />
      </Safe>

      {frame < sec(GRID_OUT) + 16 && (
        <AbsoluteFill style={{ opacity: gridOpacity }}>
          {d.packshots.map((p, i) => {
            const k = Math.min(cellW / (p.bbox.x1 - p.bbox.x0), cellH / (p.bbox.y1 - p.bbox.y0));
            const visW = (p.bbox.x1 - p.bbox.x0) * k;
            const R = p.srcSize * k;
            const cx = colX[i % 2]!, cy = rowTop[Math.floor(i / 2)]!;
            const left = cx + (cellW - visW) / 2 - p.bbox.x0 * k;
            const top = cy + cellH - p.bbox.y1 * k;
            const enter = 6 + i * 5;
            return (
              <React.Fragment key={i}>
                <div style={{ position: "absolute", left, top, opacity: fade(frame, enter, 14) }}>
                  <ProductPackshot src={p.src} width={R} bbox={p.bbox} srcSize={p.srcSize} frame={frame + i * 20} scale={scaleIn(frame, enter, 0.95, 26)} y={slide(frame, enter, 36, 26)} float={3}>
                    {p.box && <CalloutArrow box={p.box} srcSize={p.srcSize} renderSize={R} delay={sec(1.15) + i * 2} label="" showLabel={false} stroke={0.7} />}
                  </ProductPackshot>
                </div>
                <div style={{ position: "absolute", left: cx, width: cellW, top: cy + cellH + 6, display: "flex", justifyContent: "center", opacity: fade(frame, sec(1.45) + i * 2, 12), transform: `translateY(${slide(frame, sec(1.45) + i * 2, 14, 14)}px)` }}>
                  <div style={{ fontFamily: theme.font.sans, fontWeight: 600, fontSize: 26, letterSpacing: "0.1em", color: "#fff", background: theme.color.accent, padding: "9px 20px", borderRadius: 999, whiteSpace: "nowrap", height: chipH - 14, boxSizing: "border-box", display: "flex", alignItems: "center" }}>NPN {p.npn}</div>
                </div>
              </React.Fragment>
            );
          })}
        </AbsoluteFill>
      )}

      {heroFrame >= 0 && (() => {
        const p = d.hero;
        const size = 980;
        const top = compact ? 200 : 330;
        return (
          <AbsoluteFill style={{ opacity: fade(frame, sec(HERO_IN), 14) }}>
            <div style={{ position: "absolute", left: (1080 - size) / 2, top }}>
              <ProductPackshot src={p.src} width={size} bbox={p.bbox} srcSize={p.srcSize} frame={heroFrame} scale={scaleIn(heroFrame, 0, 0.93, 30)} y={slide(heroFrame, 0, 30, 30)}>
                {p.box && <CalloutArrow box={p.box} srcSize={p.srcSize} renderSize={size} delay={sec(0.6)} label={`NPN ${p.npn}`} leader={64} />}
              </ProductPackshot>
            </div>
            <div style={{ position: "absolute", left: theme.safe.left, right: theme.safe.right, bottom: compact ? 70 : theme.safe.bottom, opacity: fade(heroFrame, sec(1.3), 16), transform: `translateY(${slide(heroFrame, sec(1.3), 30)}px)` }}>
              <div style={{ borderTop: `2px solid ${theme.color.accent}`, paddingTop: 26 }}>
                <div style={{ fontFamily: theme.font.serif, fontSize: 58, lineHeight: 1.08, color: theme.color.paper, textWrap: "balance" as never }}>{d.lookupTitle}</div>
                <Subheadline size={34} color={theme.color.muted} style={{ marginTop: 14, textWrap: "balance" as never }}>{d.lookupBody}</Subheadline>
              </div>
            </div>
          </AbsoluteFill>
        );
      })()}
    </>
  );
};

/** Quiet brand mark in the otherwise empty lower quarter. Sits above Instagram's caption/profile overlay and hands over to the sign-off. */
const FooterLogo: React.FC<{ src: string; hideAt: number }> = ({ src, hideAt }) => {
  const frame = useCurrentFrame();
  const { height } = useVideoConfig();
  const compact = height < 1500;
  const opacity = 0.9 * fade(frame, 14, 20) * (1 - fade(frame, hideAt - 4, 12));
  return <Img src={staticFile(src)} style={{ position: "absolute", left: "50%", bottom: compact ? 36 : 250, width: compact ? 300 : 380, transform: "translateX(-50%)", opacity }} />;
};
