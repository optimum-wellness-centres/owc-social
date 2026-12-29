import React from "react";
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { counter, easeOut, fade, LightSweep, MaskReveal, useSpring } from "../primitives/motion";

const inter = loadInter("normal", { weights: ["400", "500", "700", "800"], subsets: ["latin"] });
const sans = `${inter.fontFamily}, system-ui, sans-serif`;

/** Optimum Wellness Centres palette, sampled from the logo. */
const owc = { navy: "#121a4d", maroon: "#650a3e", white: "#ffffff", soft: "rgba(255,255,255,0.78)" };

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** The source clip's last frame (public path), blurring into the navy→maroon brand wash over the first ~half second. */
const Backdrop: React.FC<{ background: string; frames: number; children: React.ReactNode }> = ({ background, frames, children }) => {
  const frame = useCurrentFrame();
  const blur = interpolate(frame, [0, 16], [0, 26], { ...clamp, easing: easeOut });
  const bgScale = interpolate(frame, [0, frames], [1.04, 1.14], clamp);
  const tint = interpolate(frame, [0, 16], [0, 1], { ...clamp, easing: easeOut });
  return (
    <AbsoluteFill style={{ backgroundColor: owc.navy, fontFamily: sans, color: owc.white }}>
      <AbsoluteFill style={{ transform: `scale(${bgScale})`, filter: `blur(${blur}px) saturate(${1 - tint * 0.3})` }}>
        <Img src={staticFile(background)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </AbsoluteFill>
      <AbsoluteFill
        style={{
          opacity: tint,
          background: `linear-gradient(165deg, ${owc.navy}f0 0%, ${owc.navy}d9 45%, ${owc.maroon}e6 100%)`,
        }}
      />
      {children}
    </AbsoluteFill>
  );
};

const LogoCard: React.FC<{ logo: string; width: number; padding: string }> = ({ logo, width, padding }) => {
  const card = useSpring(8, { damping: 14, stiffness: 110 });
  return (
    <div
      style={{
        position: "relative",
        width,
        padding,
        borderRadius: 40,
        background: owc.white,
        boxShadow: "0 40px 90px rgba(0,0,0,0.35)",
        opacity: card,
        transform: `translateY(${(1 - card) * 120}px) scale(${0.88 + card * 0.12})`,
      }}
    >
      <Img src={staticFile(logo)} style={{ width: "100%", display: "block" }} />
      <LightSweep delay={30} opacity={0.5} />
    </div>
  );
};

const Rule: React.FC<{ start: number; marginTop: number }> = ({ start, marginTop }) => {
  const frame = useCurrentFrame();
  const w = interpolate(frame, [start, start + 22], [0, 1], { ...clamp, easing: easeOut });
  return <div style={{ width: 120 * w, height: 4, borderRadius: 2, background: owc.white, opacity: 0.55, marginTop }} />;
};

const eyebrow: React.CSSProperties = { fontWeight: 500, textTransform: "uppercase", color: owc.soft };

// ---------------------------------------------------------------------------------------------------------------
// Brand end card: clinic count + one clinic's number + where to find the rest.

export interface OwcEndCardProps {
  background: string;
  logo: string;
  clinics: number;
  area: string;
  /** Clinic the phone number belongs to (shown above the call button). */
  clinicName: string;
  phone: string;
  /** Where to find the other locations, shown under the call button. */
  website: string;
}

export const OWC_END_CARD_FRAMES = 147;

export const OwcEndCard: React.FC<OwcEndCardProps> = ({ background, logo, clinics, area, clinicName, phone, website }) => {
  const frame = useCurrentFrame();
  const pill = useSpring(78, { damping: 13, stiffness: 120 });
  const count = counter(frame, 34, 30, clinics);

  return (
    <Backdrop background={background} frames={OWC_END_CARD_FRAMES}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <LogoCard logo={logo} width={780} padding="38px 46px" />

        <div style={{ marginTop: 76, textAlign: "center" }}>
          <MaskReveal delay={26}>
            <div style={{ ...eyebrow, fontSize: 34, letterSpacing: 7 }}>Serving you in</div>
          </MaskReveal>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "center", gap: 26, marginTop: 6, opacity: fade(frame, 32, 8) }}>
            <span style={{ fontSize: 200, fontWeight: 800, lineHeight: 1, fontVariantNumeric: "tabular-nums", letterSpacing: -4 }}>{count}</span>
            <span style={{ fontSize: 76, fontWeight: 700, letterSpacing: -1 }}>clinics</span>
          </div>
          <MaskReveal delay={46}>
            <div style={{ fontSize: 42, fontWeight: 400, marginTop: 10, color: owc.soft }}>{area}</div>
          </MaskReveal>
        </div>

        <Rule start={62} marginTop={52} />

        <div style={{ ...eyebrow, marginTop: 48, fontSize: 30, letterSpacing: 6, opacity: fade(frame, 74, 12) }}>{clinicName} clinic</div>
        <div
          style={{
            marginTop: 20,
            padding: "28px 56px",
            borderRadius: 999,
            background: owc.white,
            color: owc.navy,
            fontSize: 50,
            fontWeight: 800,
            letterSpacing: 0.5,
            boxShadow: "0 24px 60px rgba(0,0,0,0.3)",
            opacity: pill,
            transform: `translateY(${(1 - pill) * 60}px) scale(${0.9 + pill * 0.1})`,
          }}
        >
          Call {phone}
        </div>
        <div style={{ marginTop: 40, textAlign: "center", opacity: fade(frame, 92, 14) }}>
          <div style={{ fontSize: 34, fontWeight: 400, color: owc.soft }}>See all of our locations at</div>
          <div style={{ fontSize: 40, fontWeight: 700, marginTop: 6 }}>{website}</div>
          <div style={{ fontSize: 32, fontWeight: 400, marginTop: 10, color: owc.soft, opacity: fade(frame, 102, 14) }}>or tap the link in our bio</div>
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
};

// ---------------------------------------------------------------------------------------------------------------
// Practitioner end card: who to book with, then each clinic they work at with its number and address.

export interface OwcClinic {
  name: string;
  phone: string;
  /** Address lines, shortest form that still finds the clinic. */
  address: string[];
}

export interface OwcProviderEndCardProps {
  background: string;
  logo: string;
  provider: string;
  role: string;
  clinics: OwcClinic[];
  footer: string;
}

export const OWC_PROVIDER_END_CARD_FRAMES = 285;

export const OwcProviderEndCard: React.FC<OwcProviderEndCardProps> = ({ background, logo, provider, role, clinics, footer }) => {
  const frame = useCurrentFrame();
  return (
    <Backdrop background={background} frames={OWC_PROVIDER_END_CARD_FRAMES}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 330 }}>
        <LogoCard logo={logo} width={640} padding="30px 38px" />

        <div style={{ marginTop: 64, textAlign: "center" }}>
          <MaskReveal delay={24}>
            <div style={{ ...eyebrow, fontSize: 32, letterSpacing: 7 }}>Book with</div>
          </MaskReveal>
          <MaskReveal delay={30} dur={24}>
            <div style={{ fontSize: 104, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>{provider}</div>
          </MaskReveal>
          <MaskReveal delay={40}>
            <div style={{ fontSize: 42, fontWeight: 400, marginTop: 4, color: owc.soft }}>{role}</div>
          </MaskReveal>
        </div>

        <Rule start={52} marginTop={48} />

        <div style={{ display: "flex", gap: 24, marginTop: 48 }}>
          {clinics.map((c, i) => (
            <ClinicCard key={c.name} clinic={c} delay={68 + i * 10} />
          ))}
        </div>

        <div style={{ marginTop: 44, fontSize: 34, fontWeight: 500, color: owc.soft, opacity: fade(frame, 100, 14) }}>{footer}</div>
      </AbsoluteFill>
    </Backdrop>
  );
};

const ClinicCard: React.FC<{ clinic: OwcClinic; delay: number }> = ({ clinic, delay }) => {
  const s = useSpring(delay, { damping: 13, stiffness: 120 });
  return (
    <div
      style={{
        width: 420,
        padding: "34px 24px 30px",
        borderRadius: 32,
        background: "rgba(255,255,255,0.10)",
        border: "2px solid rgba(255,255,255,0.22)",
        boxShadow: "0 24px 60px rgba(0,0,0,0.25)",
        textAlign: "center",
        opacity: s,
        transform: `translateY(${(1 - s) * 70}px) scale(${0.92 + s * 0.08})`,
      }}
    >
      <div style={{ ...eyebrow, fontSize: 28, letterSpacing: 6 }}>{clinic.name}</div>
      <div style={{ marginTop: 16, padding: "16px 0", borderRadius: 999, background: owc.white, color: owc.navy, fontSize: 40, fontWeight: 800, letterSpacing: 0.3, whiteSpace: "nowrap" }}>
        {clinic.phone}
      </div>
      <div style={{ marginTop: 18, fontSize: 26, lineHeight: 1.35, color: owc.soft, whiteSpace: "nowrap" }}>
        {clinic.address.map((l) => (
          <div key={l}>{l}</div>
        ))}
      </div>
    </div>
  );
};
