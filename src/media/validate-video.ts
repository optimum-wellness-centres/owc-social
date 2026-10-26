import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { stat, open } from "node:fs/promises";

const run = promisify(execFile);

// Source: Meta "IG User Media" reference, Reels video specifications (verified 2026-10-26).
export const REEL_SPECS = {
  minDurationS: 3,
  maxDurationS: 15 * 60,
  maxBytes: 300 * 1024 * 1024,
  minFps: 23,
  maxFps: 60,
  maxWidth: 1920,
  maxVideoBitrate: 25_000_000,
  maxAudioSampleRate: 48_000,
  containers: ["mp4", "mov"],
  videoCodecs: ["h264", "hevc"],
  audioCodecs: ["aac"],
};

export interface VideoReport {
  errors: string[];
  warnings: string[];
  info: Record<string, string>;
}

interface Probe {
  format: { format_name: string; duration?: string; size?: string; bit_rate?: string };
  streams: Array<{
    codec_type: string;
    codec_name?: string;
    width?: number;
    height?: number;
    avg_frame_rate?: string;
    r_frame_rate?: string;
    sample_rate?: string;
    channels?: number;
    pix_fmt?: string;
    bit_rate?: string;
    field_order?: string;
    tags?: { rotate?: string };
    side_data_list?: Array<{ rotation?: number }>;
  }>;
}

export async function ffprobe(file: string): Promise<Probe> {
  try {
    const { stdout } = await run("ffprobe", ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", file], { maxBuffer: 10_000_000 });
    return JSON.parse(stdout) as Probe;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") throw new Error("ffprobe not found. Install with: brew install ffmpeg");
    throw new Error(`ffprobe could not read the file: ${(e as Error).message}`);
  }
}

const fps = (r?: string) => {
  if (!r) return 0;
  const [n, d] = r.split("/").map(Number);
  return d ? n! / d : n!;
};

/** Is the moov atom before mdat? (Meta wants faststart.) */
async function hasFaststart(file: string): Promise<boolean | null> {
  const fh = await open(file, "r");
  try {
    let offset = 0n;
    const size = BigInt((await fh.stat()).size);
    const buf = Buffer.alloc(16);
    while (offset < size) {
      await fh.read(buf, 0, 16, Number(offset));
      let boxSize = BigInt(buf.readUInt32BE(0));
      const type = buf.toString("latin1", 4, 8);
      if (type === "moov") return true;
      if (type === "mdat") return false;
      if (boxSize === 1n) boxSize = buf.readBigUInt64BE(8);
      if (boxSize === 0n) return null;
      offset += boxSize;
    }
    return null;
  } finally {
    await fh.close();
  }
}

export async function validateVideo(file: string): Promise<VideoReport> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const info: Record<string, string> = {};
  const { size } = await stat(file);
  const p = await ffprobe(file);

  const formats = p.format.format_name.split(",");
  const container = formats.includes("mp4") ? "mp4" : formats.includes("mov") ? "mov" : p.format.format_name;
  info.container = p.format.format_name;
  if (!REEL_SPECS.containers.includes(container)) errors.push(`Container "${p.format.format_name}" is not MP4/MOV.`);

  const v = p.streams.find((s) => s.codec_type === "video");
  const a = p.streams.find((s) => s.codec_type === "audio");
  if (!v) return { errors: [...errors, "No video stream found."], warnings, info };

  const rotated = [Number(v.tags?.rotate ?? 0), ...(v.side_data_list ?? []).map((s) => Math.abs(s.rotation ?? 0))].some((r) => Math.abs(r) === 90 || Math.abs(r) === 270);
  const width = rotated ? v.height! : v.width!;
  const height = rotated ? v.width! : v.height!;
  const duration = Number(p.format.duration ?? 0);
  const frameRate = fps(v.avg_frame_rate) || fps(v.r_frame_rate);
  const bitrate = Number(v.bit_rate ?? p.format.bit_rate ?? 0);

  info.video = `${v.codec_name} ${width}x${height} @ ${frameRate.toFixed(2)}fps ${v.pix_fmt ?? ""}`.trim();
  info.audio = a ? `${a.codec_name} ${a.sample_rate}Hz ${a.channels}ch` : "none";
  info.duration = `${duration.toFixed(1)}s`;
  info.size = `${(size / 1024 / 1024).toFixed(1)} MB`;
  info.bitrate = bitrate ? `${(bitrate / 1e6).toFixed(1)} Mbps` : "unknown";

  if (!REEL_SPECS.videoCodecs.includes(v.codec_name ?? "")) errors.push(`Video codec "${v.codec_name}" unsupported (need H.264 or HEVC).`);
  if (v.pix_fmt && !/^yuv420p/.test(v.pix_fmt)) errors.push(`Pixel format "${v.pix_fmt}" — Meta needs 4:2:0 chroma subsampling (yuv420p).`);
  if (v.field_order && !["progressive", "unknown"].includes(v.field_order)) errors.push(`Video is ${v.field_order} (interlaced); progressive scan required.`);
  if (a) {
    if (!REEL_SPECS.audioCodecs.includes(a.codec_name ?? "")) errors.push(`Audio codec "${a.codec_name}" unsupported (need AAC).`);
    if (Number(a.sample_rate) > REEL_SPECS.maxAudioSampleRate) errors.push(`Audio sample rate ${a.sample_rate}Hz exceeds 48kHz.`);
    if ((a.channels ?? 2) > 2) errors.push("Audio must be mono or stereo.");
  } else {
    warnings.push("No audio track. Reels without sound tend to perform worse; fine for a text-on-screen Reel.");
  }
  if (duration < REEL_SPECS.minDurationS) errors.push(`Duration ${duration.toFixed(1)}s < ${REEL_SPECS.minDurationS}s minimum.`);
  if (duration > REEL_SPECS.maxDurationS) errors.push(`Duration ${duration.toFixed(0)}s > 15 min maximum.`);
  if (size > REEL_SPECS.maxBytes) errors.push(`File is ${(size / 1024 / 1024).toFixed(0)} MB; Reel limit is 300 MB.`);
  if (frameRate < REEL_SPECS.minFps || frameRate > REEL_SPECS.maxFps) errors.push(`Frame rate ${frameRate.toFixed(1)} fps outside 23–60.`);
  if (width > REEL_SPECS.maxWidth) errors.push(`Width ${width}px exceeds ${REEL_SPECS.maxWidth}px max.`);
  if (bitrate > REEL_SPECS.maxVideoBitrate) errors.push(`Video bitrate ${(bitrate / 1e6).toFixed(1)} Mbps exceeds 25 Mbps.`);

  const ratio = width / height;
  if (ratio < 0.01 || ratio > 10) errors.push(`Aspect ratio ${ratio.toFixed(2)} outside 0.01–10.`);
  else if (Math.abs(ratio - 9 / 16) > 0.02) warnings.push(`Aspect ratio is ${width}:${height}, not 9:16 — Instagram may crop or letterbox. 1080x1920 is ideal.`);
  if (width < 720) warnings.push(`Low resolution (${width}px wide); 1080x1920 recommended.`);

  const fast = await hasFaststart(file);
  if (fast === false) errors.push("moov atom is at the end of the file (no faststart). Run `pnpm reel:normalize` or `ffmpeg -i in.mp4 -c copy -movflags +faststart out.mp4`.");
  return { errors, warnings, info };
}
