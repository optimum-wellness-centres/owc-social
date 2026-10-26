export type AspectRatio = "9:16" | "4:5" | "1:1" | "16:9" | "3:4" | "adaptive";

export interface GenerateImageOptions {
  prompt: string;
  aspectRatio?: AspectRatio;
  /** Local file paths or public URLs used as references (edit / compose). */
  referenceImages?: string[];
  /** Use the cheaper flash model. */
  fast?: boolean;
  /** Where to save the result. */
  outPath: string;
}

export interface GenerateVideoOptions {
  prompt: string;
  aspectRatio?: AspectRatio;
  duration?: number;
  resolution?: "480p" | "720p" | "1080p";
  /** Local path / URL / data URI. Mutually exclusive with referenceImages (Ark does not allow mixing modes). */
  firstFrame?: string;
  lastFrame?: string;
  referenceImages?: string[];
  generateAudio?: boolean;
  fast?: boolean;
  outPath: string;
  /** Skip the cost confirmation. */
  yes?: boolean;
}

export type TaskStatus = "queued" | "running" | "succeeded" | "failed" | "expired" | "cancelled";

export interface VideoTask {
  id: string;
  model: string;
  status: TaskStatus;
  content?: { video_url?: string; last_frame_url?: string };
  usage?: { completion_tokens?: number; total_tokens?: number };
  error?: { code?: string; message?: string };
}
