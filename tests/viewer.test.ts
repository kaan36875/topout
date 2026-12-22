import type { BatchedMesh } from "three";
import { Color, Matrix4, Raycaster, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import type { Category, ModelElement, ParsedModel } from "../src/ifc/types";
import { combinedBounds } from "../src/viewer/bounds";
import { ModelBatches } from "../src/viewer/model-batches";
import {
  GHOST,
  HIDDEN,
  resolveVisibility,
  SOLID,
} from "../src/viewer/visibility";

const elements: Pick<ModelElement, "storey" | "category">[] = [
  { storey: 0, category: "column" },
  { storey: 1, category: "beam" },
  { storey: 1, category: "slab" },
];
const hiddenCategories = new Set<Category>();

describe("resolveVisibility", () => {
  it("shows everything without a storey selection", () => {
    const states = resolveVisibility(elements, {
      storey: null,
      others: "hide",
      hiddenCategories,
    });
    expect([...states]).toEqual([SOLID, SOLID, SOLID]);
  });
  it("ghosts or hides the other storeys", () => {
    expect([
      ...resolveVisibility(elements, { storey: 1, others: "ghost", hiddenCategories }),
    ]).toEqual([GHOST, SOLID, SOLID]);
    expect([
      ...resolveVisibility(elements, { storey: 0, others: "hide", hiddenCategories }),
    ]).toEqual([SOLID, HIDDEN, HIDDEN]);
  });
  it("hides switched-off types on every storey", () => {
    const states = resolveVisibility(elements, {
      storey: 0,
      others: "ghost",
      hiddenCategories: new Set<Category>(["column", "beam"]),
    });
    expect([...states]).toEqual([HIDDEN, HIDDEN, GHOST]);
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
    projectId: "",
    origin: [0, 0, 0],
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

  it("picks the nearest solid element and looks through ghosts", () => {
    const highlights = new Float32Array(2);
    const pickAt = (x: number) =>
      batches.pick(
        new Raycaster(new Vector3(x, 0.2, 5), new Vector3(0, 0, -1)),
      );
    batches.apply({
      states: new Uint8Array([SOLID, SOLID]),
      highlights,
      statuses: null,
      selected: null,
    });
    expect(pickAt(0.2)).toMatchObject({ element: 0, distance: 5 });
    expect(pickAt(5.2)?.element).toBe(1);
    expect(pickAt(5.2)?.point.x).toBeCloseTo(5.2);
    expect(pickAt(3)).toBeNull();
    batches.apply({
      states: new Uint8Array([GHOST, HIDDEN]),
      highlights,
      statuses: null,
      selected: null,
    });
    expect(pickAt(0.2)).toBeNull();
    expect(pickAt(5.2)).toBeNull();
  });

  it("moves elements between passes", () => {
    const highlights = new Float32Array(2);
    batches.apply({ states: new Uint8Array([GHOST, HIDDEN]), highlights, statuses: null, selected: null });
    expect(opaque.visible).toBe(false);
    expect(visible(translucent)).toEqual([true, false]);
    batches.apply({ states: new Uint8Array([SOLID, HIDDEN]), highlights, statuses: null, selected: null });
    expect(opaque.visible).toBe(true);
    expect(translucent.visible).toBe(false);
  });

  it("tints highlighted elements and restores their colour", () => {
    const states = new Uint8Array([SOLID, SOLID]);
    const color = new Color();
    batches.apply({ states, highlights: new Float32Array([1, 0]), statuses: null, selected: null });
    expect(opaque.getColorAt(0, color).getHex()).toBe(0xf26a21);
    batches.apply({ states, highlights: new Float32Array(2), statuses: null, selected: null });
    expect(opaque.getColorAt(0, color).getHex()).toBe(0xffffff);
  });

  it("marks the selected element above every other colour", () => {
    const states = new Uint8Array([SOLID, SOLID]);
    const highlights = new Float32Array([1, 0]);
    const statuses = new Uint8Array([3, 0]);
    const color = new Color();
    batches.apply({ states, highlights, statuses, selected: 0 });
    expect(opaque.getColorAt(0, color).getHex()).toBe(0x19b5c9);
    batches.apply({ states, highlights, statuses, selected: null });
    expect(opaque.getColorAt(0, color).getHex()).toBe(0xf26a21);
  });

  it("colours elements by status and back", () => {
    const states = new Uint8Array([SOLID, SOLID]);
    const highlights = new Float32Array(2);
    const color = new Color();
    batches.apply({ states, highlights, statuses: new Uint8Array([3, 0]), selected: null });
    expect(opaque.getColorAt(0, color).getHex()).toBe(0x2e8b57);
    batches.apply({ states, highlights, statuses: null, selected: null });
    expect(opaque.getColorAt(0, color).getHex()).toBe(0xffffff);
  });
});
