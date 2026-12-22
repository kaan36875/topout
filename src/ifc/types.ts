/** Element groups the UI can filter by. */
export type Category =
  | "column"
  | "beam"
  | "slab"
  | "wall"
  | "foundation"
  | "rebar"
  | "other";

export interface Storey {
  expressId: number;
  globalId: string;
  name: string;
  /** Elevation as authored in the file, in metres. */
  elevation: number;
  /** Elevation in viewer space (metres, Y up, model base at 0). */
  localY: number;
}

export interface ModelElement {
  expressId: number;
  globalId: string;
  name: string;
  ifcType: string;
  category: Category;
  /** Index into `ParsedModel.storeys`, or -1 when the model has no storeys. */
  storey: number;
  /** True when the storey was guessed from the element's height. */
  storeyEstimated: boolean;
}

/** A block of unique geometries packed into shared buffers. */
export interface GeometryChunk {
  positions: Float32Array;
  normals: Float32Array;
  /** Indices relative to the first vertex of their own geometry. */
  indices: Uint32Array;
  /** Per geometry: vertexStart, vertexCount, indexStart, indexCount. */
  ranges: Uint32Array;
}

export interface InstanceTable {
  count: number;
  /** Index into `ParsedModel.elements`. */
  element: Uint32Array;
  chunk: Uint16Array;
  /** Index of the geometry inside its chunk. */
  geometry: Uint32Array;
  /** Column-major 4x4 matrices in viewer space. */
  matrices: Float32Array;
  /** sRGB colour and alpha, 0..1. */
  colors: Float32Array;
}

export interface ParsedModel {
  schema: string;
  /** GlobalId of the IfcProject; empty if there is none. */
  projectId: string;
  /**
   * Viewer-space zero point in the file's world coordinates (metres, Y up).
   */
  origin: [x: number, y: number, z: number];
  storeys: Storey[];
  elements: ModelElement[];
  /** Per element: minX, minY, minZ, maxX, maxY, maxZ in viewer space. */
  bounds: Float32Array;
  chunks: GeometryChunk[];
  instances: InstanceTable;
}

export type LoadStage = "opening" | "geometry" | "structure";

export interface LoadProgress {
  stage: LoadStage;
  /** 0..1 inside the stage, or null when it cannot be measured. */
  fraction: number | null;
}
