import type { Category, ModelElement } from "../ifc/types";
import { highlightAt, type Schedule } from "../timeline/schedule";

export const HIDDEN = 0;
export const GHOST = 1;
export const SOLID = 2;

export interface ViewFilter {
  /** Storey index to isolate, or null for the whole model. */
  storey: number | null;
  /** How elements outside the isolated storey are drawn. */
  others: "ghost" | "hide";
  hiddenCategories: ReadonlySet<Category>;
}

/** Resolves the draw state of every element from the active filters. */
export function resolveVisibility(
  elements: readonly Pick<ModelElement, "storey" | "category">[],
  { storey, others, hiddenCategories }: ViewFilter,
): Uint8Array {
  const states = new Uint8Array(elements.length);
  const outside = others === "ghost" ? GHOST : HIDDEN;
  elements.forEach((element, i) => {
    if (hiddenCategories.has(element.category)) states[i] = HIDDEN;
    else if (storey === null || element.storey === storey) states[i] = SOLID;
    else states[i] = outside;
  });
  return states;
}

export interface Frame {
  states: Uint8Array;
  /** Highlight strength per element, 0..1. */
  highlights: Float32Array;
  /** Status code per element to colour by, or null for the IFC colours. */
  statuses: Uint8Array | null;
  /** Element to mark as selected. */
  selected: number | null;
}

/** Hides the solid elements that are not built yet at `progress`. */
export function frameAt(
  filtered: Uint8Array,
  schedule: Schedule,
  progress: number,
  statuses: Uint8Array | null = null,
  selected: number | null = null,
): Frame {
  const states = filtered.slice();
  const highlights = new Float32Array(filtered.length);
  for (let i = 0; i < states.length; i++) {
    if (states[i] !== SOLID) continue;
    const appearAt = schedule.appearAt[i];
    if (appearAt > progress) states[i] = HIDDEN;
    else highlights[i] = highlightAt(appearAt, progress);
  }
  return { states, highlights, statuses, selected };
}
