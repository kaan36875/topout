/** Spatial relations of a model, reduced to express ids. */
export interface SpatialIndex {
  /** Element -> spatial structure element that directly contains it. */
  containedIn: ReadonlyMap<number, number>;
  /** Part -> whole (IfcRelAggregates, IfcRelNests, fills/voids). */
  parentOf: ReadonlyMap<number, number>;
}

export interface StoreyRef {
  expressId: number;
  /** Height in the same space and unit as the element heights. */
  y: number;
}

export interface StoreyAssignment {
  storey: number;
  estimated: boolean;
}

/** Slabs hang just below their level, so allow a little slack in metres. */
const LEVEL_TOLERANCE = 0.5;

/** Climbs containment and aggregation links until a storey is reached. */
export function findStorey(
  expressId: number,
  index: SpatialIndex,
  storeyIndexById: ReadonlyMap<number, number>,
): number | null {
  const visited = new Set<number>();
  let current: number | undefined = expressId;
  while (current !== undefined && !visited.has(current)) {
    const storey = storeyIndexById.get(current);
    if (storey !== undefined) return storey;
    visited.add(current);
    current = index.containedIn.get(current) ?? index.parentOf.get(current);
  }
  return null;
}

/** Highest storey at or below the given height, or the lowest storey. */
export function storeyByHeight(minY: number, storeys: StoreyRef[]): number {
  let best = -1;
  let lowest = -1;
  storeys.forEach((storey, i) => {
    if (lowest < 0 || storey.y < storeys[lowest].y) lowest = i;
    if (storey.y > minY + LEVEL_TOLERANCE) return;
    if (best < 0 || storey.y > storeys[best].y) best = i;
  });
  return best >= 0 ? best : lowest;
}

export function assignStoreys(
  elements: { expressId: number; minY: number }[],
  storeys: StoreyRef[],
  index: SpatialIndex,
): StoreyAssignment[] {
  const byId = new Map(storeys.map((s, i) => [s.expressId, i]));
  return elements.map(({ expressId, minY }) => {
    const storey = findStorey(expressId, index, byId);
    if (storey !== null) return { storey, estimated: false };
    if (storeys.length === 0) return { storey: -1, estimated: false };
    return { storey: storeyByHeight(minY, storeys), estimated: true };
  });
}
