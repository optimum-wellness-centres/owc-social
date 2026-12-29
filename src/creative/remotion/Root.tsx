import React from "react";
import { Composition } from "remotion";
import { FORMATS, type CompositionProps } from "../types";
import { NPN_DURATION_SECONDS, NpnEducation } from "./compositions/NpnEducation";
import { OMMC_STORE_END_CARD_FRAMES, OmmcStoreEndCard, type OmmcStoreEndCardProps } from "./compositions/OmmcStoreEndCard";
import { OWC_END_CARD_FRAMES, OWC_PROVIDER_END_CARD_FRAMES, OwcEndCard, OwcProviderEndCard, type OwcEndCardProps, type OwcProviderEndCardProps } from "./compositions/OwcEndCard";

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
    <Composition
      id="owc-end-card"
      component={OwcEndCard as unknown as React.FC<Record<string, unknown>>}
      defaultProps={{
        background: "last.png",
        logo: "logo.jpg",
        clinics: 14,
        area: "Calgary & surrounding areas",
        clinicName: "Crowfoot",
        phone: "Clinic phone",
        website: "optimumwellnesscentres.com",
      } satisfies OwcEndCardProps}
      width={1080}
      height={1920}
      fps={30}
      durationInFrames={OWC_END_CARD_FRAMES}
    />
    <Composition
      id="owc-provider-end-card"
      component={OwcProviderEndCard as unknown as React.FC<Record<string, unknown>>}
      defaultProps={{
        background: "last.png",
        logo: "logo.jpg",
        provider: "Practitioner",
        role: "Practitioner",
        clinics: [
          { name: "Crowfoot", phone: "Clinic phone", address: ["Clinic address"] },
          { name: "Airdrie", phone: "Clinic phone", address: ["Clinic address"] },
        ],
        footer: "Book online at the link in our bio",
      } satisfies OwcProviderEndCardProps}
      width={1080}
      height={1920}
      fps={30}
      durationInFrames={OWC_PROVIDER_END_CARD_FRAMES}
    />
    <Composition
      id="ommc-store-end-card"
      component={OmmcStoreEndCard as unknown as React.FC<Record<string, unknown>>}
      defaultProps={{
        background: "last.png",
        hero: "hero.jpg",
        focusX: 62,
        logo: "logo.png",
        headline: "Website link below!",
      } satisfies OmmcStoreEndCardProps}
      width={1080}
      height={1920}
      fps={30}
      durationInFrames={OMMC_STORE_END_CARD_FRAMES}
    />
    <Composition
      id="ommc-store-end-card-pops"
      component={OmmcStoreEndCard as unknown as React.FC<Record<string, unknown>>}
      defaultProps={{
        background: "last.png",
        hero: "hero.jpg",
        focusX: 62,
        logo: "logo.png",
        headline: "Website link in bio!",
        arrow: false,
        products: [
          { src: "products/optimum-relief-cream.png", x: 150, y: 665, height: 380, rotate: -12, at: 18 },
          { src: "products/pro-hd.png", x: 900, y: 700, height: 330, rotate: 9, at: 21 },
          { src: "products/ultraflora-spectrum-probiotic.png", x: 170, y: 1030, height: 260, rotate: 7, at: 24 },
          { src: "products/spm-active.png", x: 890, y: 1010, height: 280, rotate: -8, at: 27 },
          { src: "products/moon-magnesium-tallow-whip.png", x: 210, y: 1540, height: 250, rotate: -7, at: 30 },
          { src: "products/sleep-hd.png", x: 870, y: 1530, height: 220, rotate: 8, at: 33 },
          { src: "products/magnesium-body-spray.png", x: 545, y: 1650, height: 360, rotate: 3, at: 36 },
        ],
        stamp: { lines: ["Black Friday", "Sale"], y: 800, at: 40 },
      } satisfies OmmcStoreEndCardProps}
      width={1080}
      height={1920}
      fps={30}
      durationInFrames={135}
    />
  </>
);
