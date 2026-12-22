import type { ModelElement } from "../ifc/types";

export type Bounds = [number, number, number, number, number, number];

/** Combined bounds of all elements, or of one storey. Null when empty. */
export function combinedBounds(
  elements: readonly Pick<ModelElement, "storey">[],
  bounds: Float32Array,
  storey: number | null,
): Bounds | null {
  const total: Bounds = [
    Infinity,
    Infinity,
    Infinity,
    -Infinity,
    -Infinity,
    -Infinity,
  ];
  elements.forEach((element, i) => {
    if (storey !== null && element.storey !== storey) return;
    for (let axis = 0; axis < 3; axis++) {
      total[axis] = Math.min(total[axis], bounds[i * 6 + axis]);
      total[axis + 3] = Math.max(total[axis + 3], bounds[i * 6 + axis + 3]);
    }
  });
  return total[0] <= total[3] ? total : null;
}
