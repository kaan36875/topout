import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { IfcAPI, LogLevel } from "web-ifc";
import { parseIfc } from "../src/ifc/parse";
import type { LoadProgress, ParsedModel } from "../src/ifc/types";

let api: IfcAPI;
const parse = (bytes: Uint8Array, onProgress?: (p: LoadProgress) => void) =>
  parseIfc(
    api,
    (offset, size) => bytes.subarray(offset, offset + size),
    onProgress,
  );

beforeAll(async () => {
  api = new IfcAPI();
  await api.Init();
  api.SetLogLevel(LogLevel.LOG_LEVEL_OFF);
});

describe("parseIfc", () => {
  const stages: LoadProgress["stage"][] = [];
  let model: ParsedModel;
  beforeAll(() => {
    const file = readFileSync(
      new URL("./fixtures/building-structural.ifc", import.meta.url),
    );
    model = parse(file, (p) => stages.push(p.stage));
  });

  it("reads storeys, elements and types", () => {
    expect(model.schema).toBe("IFC4");
    expect(model.projectId).toHaveLength(22);
    expect(model.origin.every(Number.isFinite)).toBe(true);
    expect(model.storeys.map((s) => s.name)).toEqual(["00 groundfloor"]);
    expect(model.elements).toHaveLength(16);
    const count = (c: string) =>
      model.elements.filter((e) => e.category === c).length;
    expect([count("wall"), count("beam"), count("foundation")]).toEqual([
      4, 6, 1,
    ]);
    expect(model.elements.every((e) => e.globalId.length === 22)).toBe(true);
    expect(model.elements.every((e) => e.storey === 0)).toBe(true);
  });

  it("places the model on the ground, centred, in metres", () => {
    const axis = (i: number) =>
      model.elements.map((_, e) => model.bounds[e * 6 + i]);
    expect(Math.min(...axis(1))).toBeCloseTo(0);
    expect(Math.min(...axis(0)) + Math.max(...axis(3))).toBeCloseTo(0, 3);
    expect(Math.max(...axis(4))).toBeLessThan(20);
    expect(model.storeys[0].localY).toBeGreaterThan(0);
    expect(model.storeys[0].localY).toBeLessThan(5);
  });

  it("produces consistent geometry ranges", () => {
    for (const chunk of model.chunks) {
      for (let g = 0; g < chunk.ranges.length; g += 4) {
        const [, vCount, iStart, iCount] = chunk.ranges.subarray(g, g + 4);
        const indices = chunk.indices.subarray(iStart, iStart + iCount);
        expect(indices.length).toBe(iCount);
        expect(indices.every((i) => i < vCount)).toBe(true);
      }
    }
  });

  it("reports progress in order", () => {
    expect([...new Set(stages)]).toEqual(["opening", "geometry", "structure"]);
  });

  it("rejects files that are not IFC", () => {
    const junk = new TextEncoder().encode("this is not a model");
    expect(() => parse(junk)).toThrow("does not contain IFC data");
  });
});
