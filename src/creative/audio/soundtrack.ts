import { execFile } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { promisify } from "node:util";
import { NPN_DURATION_SECONDS, NPN_TIMELINE as T } from "../timeline.js";

const run = promisify(execFile);
const SR = 48000;

/** One synthesized sound at time `at` (seconds). */
interface Cue { at: number; src: string; filters: string }

const sine = (f: number, d: number) => `sine=frequency=${f}:duration=${d}:sample_rate=${SR}`;
const noise = (d: number) => `anoisesrc=color=pink:duration=${d}:sample_rate=${SR}:amplitude=0.6`;

const thump = (at: number, vol = 0.55): Cue => ({ at, src: sine(58, 0.7), filters: `afade=t=in:d=0.01,afade=t=out:st=0.05:d=0.65:curve=exp,volume=${vol}` });
const whoosh = (at: number, dur = 0.7, vol = 0.22): Cue => ({ at, src: noise(dur), filters: `highpass=f=300,lowpass=f=2600,afade=t=in:d=${dur * 0.55},afade=t=out:st=${dur * 0.55}:d=${dur * 0.45},volume=${vol}` });
const tick = (at: number, f: number, vol = 0.28): Cue => ({ at, src: sine(f, 0.09), filters: `afade=t=in:d=0.003,afade=t=out:st=0.004:d=0.085:curve=exp,volume=${vol}` });
const pop = (at: number, f = 560, vol = 0.3): Cue => ({ at, src: sine(f, 0.22), filters: `afade=t=in:d=0.005,afade=t=out:st=0.01:d=0.2:curve=exp,volume=${vol}` });
/** Two-partial glass chime. */
const chime = (at: number, f = 1318.5, dur = 1.6, vol = 0.16): Cue[] => [
  { at, src: sine(f, dur), filters: `afade=t=in:d=0.004,afade=t=out:st=0.01:d=${dur - 0.01}:curve=exp,volume=${vol}` },
  { at, src: sine(f * 1.5, dur), filters: `afade=t=in:d=0.004,afade=t=out:st=0.01:d=${dur * 0.7}:curve=exp,volume=${vol * 0.55}` },
];

function cues(): Cue[] {
  const c: Cue[] = [];
  // Hook
  c.push(thump(T.hook[0] + 0.28), whoosh(0.12, 0.8, 0.2));
  // The number: badge pop, eight ticks climbing, then "Eight digits."
  const look = T.look[0];
  c.push(pop(look + 0.28, 520));
  for (let i = 0; i < 8; i++) c.push(tick(look + 0.65 + i * 0.1, 1500 + i * 110));
  c.push(whoosh(look + 1.1, 0.6, 0.16), pop(look + 1.28, 440, 0.22), pop(look + 1.6, 380, 0.16));
  // What it means: headline sweep, then one soft pop per card (matches 14 + 18i frame delays)
  const ex = T.explain[0];
  c.push(whoosh(ex, 0.6, 0.14));
  for (let i = 0; i < 3; i++) c.push(pop(ex + (14 + 18 * i) / 30 + 0.03, 500 + i * 70, 0.26));
  // Check the label: grid cells land, all four rings draw together, one chime; then the hero swap
  const lb = T.label[0];
  c.push(whoosh(lb, 0.7, 0.18));
  for (let i = 0; i < 4; i++) c.push(pop(lb + (6 + 5 * i + 8) / 30, 480 + i * 40, 0.16));
  for (let i = 0; i < 4; i++) c.push(tick(lb + 1.2 + i * 0.067, 900 + i * 90, 0.22));
  c.push(...chime(lb + 1.55, 1318.5, 1.4, 0.15));
  c.push(whoosh(lb + 3.45, 0.6, 0.16), thump(lb + 3.9, 0.3));
  c.push(pop(lb + 3.9 + 0.6, 700, 0.2), ...chime(lb + 3.9 + 1.0, 1568, 1.4, 0.14), pop(lb + 3.9 + 1.3, 480, 0.2));
  // Sign-off: soft low hit and a long chime
  const out = T.outro[0];
  c.push(thump(out + 0.05, 0.4), whoosh(out, 0.9, 0.14), ...chime(out + 0.55, 1174.7, 2.2, 0.17));
  return c;
}

/** Ambient bed: a soft Dmaj9 pad, slightly detuned pairs, slow tremolo, gentle low-pass. */
function bed(dur: number) {
  const notes = [146.83, 220, 329.63, 369.99, 554.37];
  return notes.flatMap((f, i) => [f, f * 1.0035].map((ff) => ({ src: sine(Math.round(ff * 100) / 100, dur), vol: i === 0 ? 0.03 : 0.014 })));
}

/** Synthesizes the whole soundtrack to a WAV, normalized to about -16 LUFS. Fully original; no licensing. */
export async function makeSoundtrack(outPath: string, dur = NPN_DURATION_SECONDS): Promise<void> {
  await mkdir(dirname(outPath), { recursive: true });
  const pad = bed(dur);
  const cs = cues();
  const inputs: string[] = [];
  const chains: string[] = [];
  const labels: string[] = [];
  pad.forEach((p, i) => {
    inputs.push("-f", "lavfi", "-i", p.src);
    chains.push(`[${i}]volume=${p.vol},afade=t=in:d=2.2,afade=t=out:st=${dur - 2.4}:d=2.4[p${i}]`);
    labels.push(`[p${i}]`);
  });
  const padMix = `${labels.join("")}amix=inputs=${pad.length}:normalize=0,lowpass=f=1500,tremolo=f=0.18:d=0.25[bed]`;
  const sfx: string[] = [];
  cs.forEach((c, i) => {
    const idx = pad.length + i;
    inputs.push("-f", "lavfi", "-i", c.src);
    const ms = Math.round(c.at * 1000);
    chains.push(`[${idx}]${c.filters},adelay=${ms}|${ms}[s${i}]`);
    sfx.push(`[s${i}]`);
  });
  const graph = [...chains, padMix, `[bed]${sfx.join("")}amix=inputs=${sfx.length + 1}:normalize=0,atrim=0:${dur},apad=whole_dur=${dur},loudnorm=I=-16:TP=-1.5:LRA=7,aformat=sample_rates=${SR}:channel_layouts=stereo[out]`].join(";");
  await run("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", graph, "-map", "[out]", "-ar", String(SR), outPath], { maxBuffer: 20_000_000 });
}
