import { loadFont as loadArapey } from "@remotion/google-fonts/Arapey";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";

const arapey = loadArapey("normal", { weights: ["400"], subsets: ["latin"] });
const arapeyItalic = loadArapey("italic", { weights: ["400"], subsets: ["latin"] });
const inter = loadInter("normal", { weights: ["400", "500", "600"], subsets: ["latin"] });

/** OMMC visual identity. Mirrors the Shopify theme: Arapey headlines, Inter accents, #4e6aa6 blue. */
export const theme = {
  color: {
    ink: "#0f1211",
    inkLift: "#181d1c",
    paper: "#f3f1ea",
    muted: "#9aa3a0",
    accent: "#4e6aa6",
    accentSoft: "#b8c3d9",
    mint: "#c0dcdc",
  },
  font: {
    serif: `${arapey.fontFamily}, Georgia, serif`,
    sans: `${inter.fontFamily}, system-ui, sans-serif`,
  },
  /** Keep text clear of Instagram's UI chrome (top bar, bottom caption, right action rail). */
  safe: { top: 230, bottom: 400, left: 84, right: 130 },
};
void arapeyItalic;
