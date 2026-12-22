import type { ModelElement } from "../ifc/types";

/** "height": strictly bottom to top. "storey": finish each storey first. */
export type BuildOrder = "height" | "storey";

/** Share of the timeline during which a new element stays highlighted. */
export const HIGHLIGHT_SPAN = 0.04;

/** Elements starting within this height (metres) count as one layer. */
const LAYER_HEIGHT = 0.1;

export interface Schedule {
  /** Element indices in build order. */
  order: Uint32Array;
  /** Per element: progress (0..1) at which it appears; Infinity if excluded. */
  appearAt: Float32Array;
}

/**
 * Spreads the included elements evenly over the timeline. Elements in one
 * layer appear as a sweep across the plan instead of in file order.
 */
export function buildSchedule(
  elements: readonly Pick<ModelElement, "storey">[],
  bounds: Float32Array,
  buildOrder: BuildOrder,
  include: (element: number) => boolean,
): Schedule {
  const included: number[] = [];
  for (let i = 0; i < elements.length; i++) if (include(i)) included.push(i);

  const layer = (i: number) => Math.round(bounds[i * 6 + 1] / LAYER_HEIGHT);
  const sweep = (i: number) =>
    bounds[i * 6] + bounds[i * 6 + 3] + bounds[i * 6 + 2] + bounds[i * 6 + 5];
  included.sort(
    (a, b) =>
      // Storeys are already sorted from lowest to highest.
      (buildOrder === "storey" ? elements[a].storey - elements[b].storey : 0) ||
      layer(a) - layer(b) ||
      sweep(a) - sweep(b) ||
      a - b,
  );

  const appearAt = new Float32Array(elements.length).fill(Infinity);
  included.forEach((element, rank) => {
    appearAt[element] = ((rank + 1) / included.length) * (1 - HIGHLIGHT_SPAN);
  });
  return { order: Uint32Array.from(included), appearAt };
}

/** Number of elements that have appeared at the given progress. */
export function builtCount(schedule: Schedule, progress: number): number {
  let low = 0;
  let high = schedule.order.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (schedule.appearAt[schedule.order[middle]] <= progress) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** Highlight strength of an element: 1 when it appears, fading to 0. */
export function highlightAt(appearAt: number, progress: number): number {
  if (progress < appearAt) return 0;
  return Math.max(0, 1 - (progress - appearAt) / HIGHLIGHT_SPAN);
}
