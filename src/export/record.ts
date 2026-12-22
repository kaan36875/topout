import { withDuration } from "./webm-duration";

export interface VideoFormat {
  mimeType: string;
  extension: "webm" | "mp4";
}

const FORMATS: VideoFormat[] = [
  // VP8 first: software VP9 cannot keep up with 1080p and freezes for seconds.
  { mimeType: "video/webm;codecs=vp8", extension: "webm" },
  { mimeType: "video/webm;codecs=vp9", extension: "webm" },
  { mimeType: "video/webm", extension: "webm" },
  // For browsers that cannot record WebM.
  { mimeType: "video/mp4", extension: "mp4" },
];

export interface VideoSize {
  id: string;
  label: string;
  width: number;
  height: number;
  bitsPerSecond: number;
}

export const VIDEO_SIZES: VideoSize[] = [
  {
    id: "1080p",
    label: "1080p (1920 × 1080)",
    width: 1920,
    height: 1080,
    bitsPerSecond: 12_000_000,
  },
  {
    id: "720p",
    label: "720p (1280 × 720)",
    width: 1280,
    height: 720,
    bitsPerSecond: 6_000_000,
  },
];

const FRAMES_PER_SECOND = 30;
/** Slack for display refreshes that land just before the next frame is due. */
const FRAME_SLACK_MS = 3;
/** The finished building stays on screen this long at the end. */
export const HOLD_SECONDS = 1.5;

export function findVideoFormat(): VideoFormat | null {
  if (
    typeof MediaRecorder === "undefined" ||
    !("captureStream" in HTMLCanvasElement.prototype)
  ) {
    return null;
  }
  return FORMATS.find((f) => MediaRecorder.isTypeSupported(f.mimeType)) ?? null;
}

export function videoFileName(
  modelName: string,
  size: VideoSize,
  format: VideoFormat,
): string {
  const base = modelName.replace(/\.ifc$/i, "") || "model";
  return `${base}-build-${size.id}.${format.extension}`;
}

interface RecordOptions {
  canvas: HTMLCanvasElement;
  format: VideoFormat;
  bitsPerSecond: number;
  /** Length of the animation, without the hold at the end. */
  seconds: number;
  /** Must draw to the canvas before returning. */
  draw: (progress: number) => void;
  onProgress: (fraction: number) => void;
  signal: AbortSignal;
}

/** Longer than the start-up stall measured in Chrome (about 1.5 s). */
const WARM_UP_MS = 2000;
let encoderWarm = false;

/**
 * The first recording of a session loses over a second of frames while the
 * browser starts its encoder. Spend that on a recording that is thrown away.
 */
async function warmUpEncoder(options: RecordOptions): Promise<void> {
  const { canvas, format, bitsPerSecond, draw, signal } = options;
  const stream = canvas.captureStream();
  const recorder = new MediaRecorder(stream, {
    mimeType: format.mimeType,
    videoBitsPerSecond: bitsPerSecond,
  });
  const timer = setInterval(() => draw(0), 1000 / FRAMES_PER_SECOND);
  try {
    recorder.start();
    await new Promise<void>((resolve, reject) => {
      setTimeout(resolve, WARM_UP_MS);
      recorder.onerror = () =>
        reject(new Error("The browser could not start recording."));
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      });
    });
    encoderWarm = true;
  } finally {
    clearInterval(timer);
    if (recorder.state !== "inactive") recorder.stop();
    for (const track of stream.getTracks()) track.stop();
  }
}

/**
 * Records the animation in real time. Progress follows the clock, so a slow
 * machine drops frames instead of stretching the video. Browsers stop
 * drawing in background tabs, so recording pauses there too.
 */
export async function recordBuild(options: RecordOptions): Promise<Blob> {
  const { canvas, format, seconds, draw, onProgress, signal } = options;
  signal.throwIfAborted();
  if (!encoderWarm) await warmUpEncoder(options);
  const stream = canvas.captureStream();
  const recorder = new MediaRecorder(stream, {
    mimeType: format.mimeType,
    videoBitsPerSecond: options.bitsPerSecond,
  });
  const parts: Blob[] = [];
  recorder.ondataavailable = ({ data }) => {
    if (data.size > 0) parts.push(data);
  };
  const total = seconds + HOLD_SECONDS;
  let elapsed = 0;
  let frame = 0;

  const syncPause = () => {
    if (document.hidden && recorder.state === "recording") recorder.pause();
    else if (!document.hidden && recorder.state === "paused") recorder.resume();
  };

  try {
    await new Promise<void>((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      });
      recorder.onerror = () =>
        reject(new Error("The browser stopped the recording."));
      recorder.onstop = () => resolve();

      draw(0);
      recorder.start(1000);
      document.addEventListener("visibilitychange", syncPause);
      syncPause();

      const interval = 1000 / FRAMES_PER_SECOND;
      let last = performance.now();
      let due = last;
      const step = (now: number) => {
        if (recorder.state === "recording") {
          // rAF timestamps can predate the start of the recording.
          elapsed += Math.max(0, now - last) / 1000;
        }
        last = now;
        // Every draw is captured, so drawing only when due sets the frame rate.
        if (now >= due - FRAME_SLACK_MS) {
          due = Math.max(due + interval, now);
          draw(Math.min(1, elapsed / seconds));
          onProgress(Math.min(1, elapsed / total));
        }
        if (elapsed >= total) recorder.stop();
        else frame = requestAnimationFrame(step);
      };
      const resetClock = () => {
        last = performance.now();
      };
      recorder.onresume = resetClock;
      frame = requestAnimationFrame(step);
    });
  } finally {
    cancelAnimationFrame(frame);
    document.removeEventListener("visibilitychange", syncPause);
    if (recorder.state !== "inactive") recorder.stop();
    for (const track of stream.getTracks()) track.stop();
  }

  const video = new Blob(parts, { type: format.mimeType });
  if (video.size === 0) throw new Error("The browser recorded no video.");
  if (format.extension !== "webm") return video;
  const patched = withDuration(
    new Uint8Array(await video.arrayBuffer()),
    elapsed * 1000,
  );
  return patched ? new Blob([patched], { type: format.mimeType }) : video;
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // The download has to start before its URL goes away.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
