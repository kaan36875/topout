import type { BatchedMesh } from "three";
import { Matrix4 } from "three";
import { describe, expect, it } from "vitest";
import type { ParsedModel } from "../src/ifc/types";
import { combinedBounds } from "../src/viewer/bounds";
import { ModelBatches } from "../src/viewer/model-batches";
import {
  GHOST,
  HIDDEN,
  resolveVisibility,
  SOLID,
} from "../src/viewer/visibility";

const elements = [{ storey: 0 }, { storey: 1 }, { storey: 1 }];

describe("resolveVisibility", () => {
  it("shows everything without a storey selection", () => {
    const states = resolveVisibility(elements, { storey: null, others: "hide" });
    expect([...states]).toEqual([SOLID, SOLID, SOLID]);
  });
  it("ghosts or hides the other storeys", () => {
    expect([
      ...resolveVisibility(elements, { storey: 1, others: "ghost" }),
    ]).toEqual([GHOST, SOLID, SOLID]);
    expect([
      ...resolveVisibility(elements, { storey: 0, others: "hide" }),
    ]).toEqual([SOLID, HIDDEN, HIDDEN]);
  });
});

it("combines bounds per storey", () => {
  const bounds = new Float32Array([
    0, 0, 0, 1, 1, 1, 2, 3, 2, 3, 4, 3, -1, 3, 0, 0, 5, 1,
  ]);
  expect(combinedBounds(elements, bounds, 1)).toEqual([-1, 3, 0, 3, 5, 3]);
  expect(combinedBounds(elements, bounds, 7)).toBeNull();
});

// Guards the BatchedMesh internals that ModelBatches relies on.
describe("ModelBatches", () => {
  const identity = new Matrix4().toArray();
  const moved = new Matrix4().makeTranslation(5, 0, 0).toArray();
  const model: ParsedModel = {
    schema: "IFC4",
    storeys: [],
    elements: [],
    bounds: new Float32Array(),
    chunks: [
      {
        positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
        normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
        indices: new Uint32Array([0, 1, 2]),
        ranges: new Uint32Array([0, 3, 0, 3]),
      },
    ],
    instances: {
      count: 2,
      element: new Uint32Array([0, 1]),
      chunk: new Uint16Array(2),
      geometry: new Uint32Array(2),
      matrices: new Float32Array([...identity, ...moved]),
      colors: new Float32Array([1, 1, 1, 1, 1, 1, 1, 0.4]),
    },
  };
  const batches = new ModelBatches({
    ...model,
    elements: [{}, {}] as ParsedModel["elements"],
  });
  const [opaque, translucent] = batches.group.children as BatchedMesh[];
  const visible = (mesh: BatchedMesh) =>
    [0, 1].map((id) => mesh.getVisibleAt(id));

  it("shares buffers and matrices between both passes", () => {
    expect(translucent.geometry).toBe(opaque.geometry);
    expect(translucent.getMatrixAt(1, new Matrix4()).elements[12]).toBe(5);
    expect(translucent.getGeometryRangeAt(0)).toEqual(
      opaque.getGeometryRangeAt(0),
    );
  });

  it("draws glass in the translucent pass", () => {
    expect(visible(opaque)).toEqual([true, false]);
    expect(visible(translucent)).toEqual([false, true]);
  });

  it("moves elements between passes", () => {
    batches.setStates(new Uint8Array([GHOST, HIDDEN]));
    expect(opaque.visible).toBe(false);
    expect(visible(translucent)).toEqual([true, false]);
  });
});
