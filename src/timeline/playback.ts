/** Length of the whole build at 1x speed. */
export const BUILD_SECONDS = 20;
export const SPEEDS = [0.5, 1, 2, 4] as const;

/** Progress (0..1) after `seconds` of playback. */
export function advance(
  progress: number,
  seconds: number,
  speed: number,
): number {
  return Math.min(1, progress + (Math.max(0, seconds) * speed) / BUILD_SECONDS);
}
