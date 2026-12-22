import { expect, it } from "vitest";
import { lengthScale } from "../src/ifc/units";
import { formatElevation } from "../src/ui/format";

const metre = { UnitType: { value: "LENGTHUNIT" }, Prefix: null };
const area = { UnitType: { value: "AREAUNIT" } };

it("reads SI prefixes and skips other unit types", () => {
  expect(lengthScale([area, metre])).toBe(1);
  expect(lengthScale([{ ...metre, Prefix: { value: "MILLI" } }])).toBe(0.001);
});

it("reads conversion based units such as feet", () => {
  const feet = {
    UnitType: { value: "LENGTHUNIT" },
    ConversionFactor: {
      ValueComponent: { value: 0.3048 },
      UnitComponent: metre,
    },
  };
  expect(lengthScale([feet])).toBeCloseTo(0.3048);
});

it("defaults to metres", () => {
  expect(lengthScale([])).toBe(1);
});

it("formats elevations like a drawing", () => {
  expect([3, -1.2, -1e-9].map(formatElevation)).toEqual([
    "+3.00",
    "\u22121.20",
    "±0.00",
  ]);
});
