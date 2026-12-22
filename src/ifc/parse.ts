import * as WebIFC from "web-ifc";
import { categorize } from "./categories";
import { GeometryPacker, type PackedLocation } from "./geometry-packer";
import { assignStoreys, type SpatialIndex } from "./grouping";
import type {
  LoadProgress,
  ModelElement,
  ParsedModel,
  Storey,
} from "./types";
import { lengthScale, type RawUnit } from "./units";

export type ReadBytes = (offset: number, size: number) => Uint8Array;

interface Handle {
  value: number;
}

interface UniqueGeometry extends PackedLocation {
  /** Interleaved position + normal, kept for exact bounds. */
  vertices: Float32Array;
}

interface RawInstance {
  element: number;
  location: PackedLocation;
  /** Double precision: georeferenced files sit far from the origin. */
  matrix: number[];
  color: [number, number, number, number];
}

/**
 * Parses an IFC file into plain, transferable data. Runs in the load worker
 * and, for tests, directly in Node. Has no three.js or DOM dependency.
 */
export function parseIfc(
  api: WebIFC.IfcAPI,
  read: ReadBytes,
  onProgress: (progress: LoadProgress) => void = () => {},
): ParsedModel {
  onProgress({ stage: "opening", fraction: null });
  const header = new TextDecoder().decode(read(0, 1024));
  if (!header.includes("ISO-10303-21")) {
    throw new Error("The file does not contain IFC data.");
  }
  const model = api.OpenModelFromCallback(read);
  if (model < 0) throw new Error("This file could not be read as IFC.");
  try {
    return extract(api, model, onProgress);
  } finally {
    api.CloseModel(model);
  }
}

function extract(
  api: WebIFC.IfcAPI,
  model: number,
  onProgress: (progress: LoadProgress) => void,
): ParsedModel {
  const expected = Math.max(
    1,
    api.GetLineIDsWithType(model, WebIFC.IFCELEMENT, true).size(),
  );
  onProgress({ stage: "geometry", fraction: 0 });

  const packer = new GeometryPacker();
  const unique = new Map<number, UniqueGeometry | null>();
  const expressIds: number[] = [];
  const elementIndex = new Map<number, number>();
  const raw: RawInstance[] = [];
  const worldBounds: number[] = [];
  let lastReport = 0;

  api.StreamAllMeshes(model, (mesh) => {
    let element = elementIndex.get(mesh.expressID);

    for (let i = 0; i < mesh.geometries.size(); i++) {
      const placed = mesh.geometries.get(i);
      const geometry = readGeometry(api, model, placed, unique, packer);
      if (!geometry) continue;
      if (element === undefined) {
        element = expressIds.length;
        elementIndex.set(mesh.expressID, element);
        expressIds.push(mesh.expressID);
        worldBounds.push(
          Infinity,
          Infinity,
          Infinity,
          -Infinity,
          -Infinity,
          -Infinity,
        );
      }
      const matrix = Array.from(placed.flatTransformation);
      expandBounds(worldBounds, element * 6, geometry.vertices, matrix);
      const { x, y, z, w } = placed.color;
      raw.push({ element, location: geometry, matrix, color: [x, y, z, w] });
    }

    const fraction = Math.min(1, expressIds.length / expected);
    if (fraction - lastReport >= 0.01) {
      lastReport = fraction;
      onProgress({ stage: "geometry", fraction });
    }
  });
  if (raw.length === 0) {
    throw new Error("This IFC file contains no 3D geometry.");
  }
  unique.clear();

  onProgress({ stage: "structure", fraction: null });
  const origin = modelOrigin(worldBounds);
  const bounds = new Float32Array(worldBounds.length);
  for (let i = 0; i < bounds.length; i++) {
    bounds[i] = worldBounds[i] - origin[i % 3];
  }

  const storeys = readStoreys(api, model, origin[1]);
  const assignments = assignStoreys(
    expressIds.map((expressId, i) => ({ expressId, minY: bounds[i * 6 + 1] })),
    storeys.map((s) => ({ expressId: s.expressId, y: s.localY })),
    readSpatialIndex(api, model),
  );
  const elements = expressIds.map((expressId, i): ModelElement => {
    const line = api.GetLine(model, expressId);
    const ifcType = api.GetNameFromTypeCode(api.GetLineType(model, expressId));
    return {
      expressId,
      globalId: text(line?.GlobalId) ?? "",
      name: text(line?.Name) ?? "",
      ifcType,
      category: categorize(ifcType, text(line?.PredefinedType)),
      storey: assignments[i].storey,
      storeyEstimated: assignments[i].estimated,
    };
  });

  return {
    schema: api.GetModelSchema(model),
    projectId: readProjectId(api, model),
    origin,
    storeys,
    elements,
    bounds,
    chunks: packer.finish(),
    instances: buildInstances(raw, origin),
  };
}

function readGeometry(
  api: WebIFC.IfcAPI,
  model: number,
  placed: WebIFC.PlacedGeometry,
  unique: Map<number, UniqueGeometry | null>,
  packer: GeometryPacker,
): UniqueGeometry | null {
  const id = placed.geometryExpressID;
  const known = unique.get(id);
  if (known !== undefined) return known;

  const geometry = api.GetGeometry(model, id);
  // Copy out of the wasm heap: views are invalidated when it grows.
  const vertices = api
    .GetVertexArray(geometry.GetVertexData(), geometry.GetVertexDataSize())
    .slice();
  const indices = api
    .GetIndexArray(geometry.GetIndexData(), geometry.GetIndexDataSize())
    .slice();
  geometry.delete();

  const result =
    vertices.length === 0 || indices.length === 0
      ? null
      : { ...packer.add(vertices, indices), vertices };
  unique.set(id, result);
  return result;
}

function expandBounds(
  bounds: number[],
  at: number,
  vertices: Float32Array,
  m: number[],
): void {
  for (let v = 0; v < vertices.length; v += 6) {
    const x = vertices[v];
    const y = vertices[v + 1];
    const z = vertices[v + 2];
    for (let axis = 0; axis < 3; axis++) {
      const value =
        m[axis] * x + m[axis + 4] * y + m[axis + 8] * z + m[axis + 12];
      if (value < bounds[at + axis]) bounds[at + axis] = value;
      if (value > bounds[at + axis + 3]) bounds[at + axis + 3] = value;
    }
  }
}

/** Centre of the model in plan, bottom of the model in height. */
function modelOrigin(bounds: number[]): [number, number, number] {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < bounds.length; i += 6) {
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis], bounds[i + axis]);
      max[axis] = Math.max(max[axis], bounds[i + axis + 3]);
    }
  }
  return [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
}

function buildInstances(
  raw: RawInstance[],
  origin: [number, number, number],
): ParsedModel["instances"] {
  const count = raw.length;
  const table = {
    count,
    element: new Uint32Array(count),
    chunk: new Uint16Array(count),
    geometry: new Uint32Array(count),
    matrices: new Float32Array(count * 16),
    colors: new Float32Array(count * 4),
  };
  raw.forEach((instance, i) => {
    table.element[i] = instance.element;
    table.chunk[i] = instance.location.chunk;
    table.geometry[i] = instance.location.geometry;
    const matrix = instance.matrix;
    matrix[12] -= origin[0];
    matrix[13] -= origin[1];
    matrix[14] -= origin[2];
    table.matrices.set(matrix, i * 16);
    table.colors.set(instance.color, i * 4);
  });
  return table;
}

function readStoreys(
  api: WebIFC.IfcAPI,
  model: number,
  originY: number,
): Storey[] {
  const scale = readLengthScale(api, model);
  const storeys = ids(api, model, WebIFC.IFCBUILDINGSTOREY).map(
    (expressId): Storey => {
      const line = api.GetLine(model, expressId);
      const authored = Number(line.Elevation?.value);
      const placement = (line.ObjectPlacement as Handle | null)?.value;
      // The placement includes any site offset, as the geometry does, while
      // Elevation is relative to the building. IFC is Z up.
      const placedZ = placement
        ? api.GetWorldTransformMatrix(model, placement)[14]
        : undefined;
      const hasElevation = line.Elevation != null && Number.isFinite(authored);
      const elevation = hasElevation ? authored : (placedZ ?? 0);
      return {
        expressId,
        globalId: text(line.GlobalId) ?? "",
        name: text(line.Name) || text(line.LongName) || `Storey ${expressId}`,
        elevation: elevation * scale,
        localY: (placedZ ?? elevation) * scale - originY,
      };
    },
  );
  return storeys.sort((a, b) => a.localY - b.localY);
}

function readProjectId(api: WebIFC.IfcAPI, model: number): string {
  const project = ids(api, model, WebIFC.IFCPROJECT)[0];
  if (project === undefined) return "";
  return text(api.GetLine(model, project)?.GlobalId) ?? "";
}

function readLengthScale(api: WebIFC.IfcAPI, model: number): number {
  const project = ids(api, model, WebIFC.IFCPROJECT)[0];
  if (project === undefined) return 1;
  const assignment = api.GetLine(model, project)?.UnitsInContext as
    | Handle
    | null
    | undefined;
  if (!assignment) return 1;
  const units = api.GetLine(model, assignment.value, true)?.Units as
    | RawUnit[]
    | undefined;
  return lengthScale(units ?? []);
}

function readSpatialIndex(api: WebIFC.IfcAPI, model: number): SpatialIndex {
  const containedIn = new Map<number, number>();
  const parentOf = new Map<number, number>();
  const link = (
    type: number,
    childKey: string,
    parentKey: string,
    target: Map<number, number>,
  ) => {
    for (const id of ids(api, model, type)) {
      const line = api.GetLine(model, id);
      const parent = (line?.[parentKey] as Handle | null)?.value;
      if (parent === undefined) continue;
      const children = line[childKey] as Handle | Handle[] | null;
      for (const child of [children ?? []].flat()) {
        if (!target.has(child.value)) target.set(child.value, parent);
      }
    }
  };
  link(
    WebIFC.IFCRELCONTAINEDINSPATIALSTRUCTURE,
    "RelatedElements",
    "RelatingStructure",
    containedIn,
  );
  link(WebIFC.IFCRELAGGREGATES, "RelatedObjects", "RelatingObject", parentOf);
  link(WebIFC.IFCRELNESTS, "RelatedObjects", "RelatingObject", parentOf);
  link(
    WebIFC.IFCRELFILLSELEMENT,
    "RelatedBuildingElement",
    "RelatingOpeningElement",
    parentOf,
  );
  link(
    WebIFC.IFCRELVOIDSELEMENT,
    "RelatedOpeningElement",
    "RelatingBuildingElement",
    parentOf,
  );
  return { containedIn, parentOf };
}

function ids(api: WebIFC.IfcAPI, model: number, type: number): number[] {
  const vector = api.GetLineIDsWithType(model, type);
  return Array.from({ length: vector.size() }, (_, i) => vector.get(i));
}

function text(value: { value?: unknown } | null | undefined) {
  return typeof value?.value === "string" ? value.value : undefined;
}
