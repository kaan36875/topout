import { describe, expect, it } from "vitest";
import { categorize } from "../src/ifc/categories";
import {
  assignStoreys,
  findStorey,
  storeyByHeight,
} from "../src/ifc/grouping";

const storeys = [
  { expressId: 10, y: 0 },
  { expressId: 20, y: 3 },
  { expressId: 30, y: 6 },
];
const empty = { containedIn: new Map(), parentOf: new Map() };

describe("storey grouping", () => {
  it("uses direct containment even when the height disagrees", () => {
    const index = { containedIn: new Map([[1, 20]]), parentOf: new Map() };
    expect(assignStoreys([{ expressId: 1, minY: 0 }], storeys, index)).toEqual([
      { storey: 1, estimated: false },
    ]);
  });

  it("climbs from a part through its assembly and a space", () => {
    const index = {
      containedIn: new Map([[2, 5]]),
      parentOf: new Map([
        [1, 2],
        [5, 30],
      ]),
    };
    expect(findStorey(1, index, new Map([[30, 2]]))).toBe(2);
  });

  it("does not hang on cyclic relations", () => {
    const parentOf = new Map([
      [1, 2],
      [2, 1],
    ]);
    expect(findStorey(1, { ...empty, parentOf }, new Map())).toBeNull();
  });

  it("falls back to height and marks the result as estimated", () => {
    expect(
      assignStoreys([{ expressId: 1, minY: 3.1 }], storeys, empty),
    ).toEqual([{ storey: 1, estimated: true }]);
  });

  it("keeps a slab hanging below its level on that level", () => {
    expect(storeyByHeight(2.75, storeys)).toBe(1);
  });

  it("puts elements below every storey on the lowest one", () => {
    expect(storeyByHeight(-8, storeys)).toBe(0);
  });

  it("reports no storey when the model has none", () => {
    expect(assignStoreys([{ expressId: 1, minY: 0 }], [], empty)).toEqual([
      { storey: -1, estimated: false },
    ]);
  });
});

describe("type grouping", () => {
  it.each([
    ["IfcColumn", "column"],
    ["IfcBeam", "beam"],
    ["IFCSLAB", "slab"],
    ["IfcWallStandardCase", "wall"],
    ["IfcPile", "foundation"],
    ["IfcReinforcingBar", "rebar"],
    ["IfcDoor", "other"],
  ])("maps %s to %s", (type, category) => {
    expect(categorize(type)).toBe(category);
  });

  it("treats base slabs as foundations", () => {
    expect(categorize("IfcSlab", "BASESLAB")).toBe("foundation");
    expect(categorize("IfcSlab", "FLOOR")).toBe("slab");
  });
});
