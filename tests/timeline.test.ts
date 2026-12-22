import { describe, expect, it } from "vitest";
import { advance, BUILD_SECONDS } from "../src/timeline/playback";
import {
  buildSchedule,
  builtCount,
  highlightAt,
} from "../src/timeline/schedule";
import { frameAt, GHOST, HIDDEN, SOLID } from "../src/viewer/visibility";

// A tall ground-floor wall, an upper beam hung low, a footing, a second footing.
const elements = [{ storey: 1 }, { storey: 2 }, { storey: 0 }, { storey: 0 }];
const box = (x: number, y: number) => [x, y, 0, x + 1, y + 1, 1];
const bounds = new Float32Array([
  ...box(0, 3),
  ...box(0, 2),
  ...box(5, 0.02),
  ...box(1, 0),
]);
const all = () => true;

describe("buildSchedule", () => {
  it("builds from the lowest element up, sweeping across a layer", () => {
    const { order } = buildSchedule(elements, bounds, "height", all);
    expect([...order]).toEqual([3, 2, 1, 0]);
  });

  it("finishes a storey before starting the next", () => {
    const { order } = buildSchedule(elements, bounds, "storey", all);
    expect([...order]).toEqual([3, 2, 0, 1]);
  });

  it("starts empty, ends complete and ends without highlights", () => {
    const schedule = buildSchedule(elements, bounds, "height", all);
    expect(builtCount(schedule, 0)).toBe(0);
    expect(builtCount(schedule, 0.5)).toBe(2);
    expect(builtCount(schedule, 1)).toBe(4);
    for (const at of schedule.appearAt) {
      expect(highlightAt(at, at)).toBe(1);
      expect(highlightAt(at, 1)).toBeCloseTo(0, 5);
    }
  });

  it("leaves out excluded elements", () => {
    const schedule = buildSchedule(elements, bounds, "height", (i) => i !== 3);
    expect([...schedule.order]).toEqual([2, 1, 0]);
    expect(schedule.appearAt[3]).toBe(Infinity);
  });

  it("handles an empty selection", () => {
    const schedule = buildSchedule(elements, bounds, "height", () => false);
    expect(builtCount(schedule, 1)).toBe(0);
  });
});

it("hides unbuilt elements but keeps filtered ones as they are", () => {
  const filtered = new Uint8Array([SOLID, GHOST, SOLID, HIDDEN]);
  const schedule = buildSchedule(
    elements,
    bounds,
    "height",
    (i) => filtered[i] === SOLID,
  );
  expect([...frameAt(filtered, schedule, 0.5).states]).toEqual([
    HIDDEN,
    GHOST,
    SOLID,
    HIDDEN,
  ]);
  expect([...frameAt(filtered, schedule, 1).states]).toEqual([...filtered]);
});

it("advances with speed and stops at the end", () => {
  expect(advance(0, BUILD_SECONDS / 4, 2)).toBeCloseTo(0.5);
  expect(advance(0.9, BUILD_SECONDS, 1)).toBe(1);
});
