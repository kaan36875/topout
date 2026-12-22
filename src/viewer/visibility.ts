import type { ModelElement } from "../ifc/types";

export const HIDDEN = 0;
export const GHOST = 1;
export const SOLID = 2;

export interface ViewFilter {
  /** Storey index to isolate, or null for the whole model. */
  storey: number | null;
  /** How elements outside the isolated storey are drawn. */
  others: "ghost" | "hide";
}

/** Resolves the draw state of every element from the active filters. */
export function resolveVisibility(
  elements: readonly Pick<ModelElement, "storey">[],
  { storey, others }: ViewFilter,
): Uint8Array {
  const states = new Uint8Array(elements.length);
  const outside = others === "ghost" ? GHOST : HIDDEN;
  elements.forEach((element, i) => {
    states[i] = storey === null || element.storey === storey ? SOLID : outside;
  });
  return states;
}
