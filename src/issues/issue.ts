export type Point = [x: number, y: number, z: number];

/** A note pinned to a point of a model. */
export interface Issue {
  id: string;
  title: string;
  note: string;
  status: "open" | "resolved";
  /** Position in the IFC file's world coordinates: metres, Z up. */
  point: Point;
  /** The element the pin was placed on. */
  globalId: string;
  ifcType: string;
  storey: string;
  /** ISO 8601 timestamps. */
  createdAt: string;
  updatedAt: string;
}

/**
 * Viewer space is Y up and centred on the model. Issues are stored in the
 * file's own coordinates instead, so they survive changes to the model's
 * extent and can be used by other tools.
 */
export function toIfcPoint([x, y, z]: Point, origin: Point): Point {
  return [x + origin[0], -(z + origin[2]), y + origin[1]];
}

export function toViewerPoint([x, y, z]: Point, origin: Point): Point {
  return [x - origin[0], z - origin[1], -y - origin[2]];
}
