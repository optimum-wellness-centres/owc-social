import { buildFirstReel } from "./first-reel.js";
import type { ProjectBuild } from "./types.js";

/** Add new creatives here. Eventually a planner emits CreativeInputs instead of hand-written projects. */
export const PROJECTS: Record<string, () => Promise<ProjectBuild>> = {
  "first-reel": buildFirstReel,
};
