import { describe, expect, it } from "vitest";
import { VIDEO_SIZES, videoFileName } from "../src/export/record";
import { withDuration } from "../src/export/webm-duration";

const EBML = [0x1a, 0x45, 0xdf, 0xa3, 0x81, 0x00];
const SEGMENT = [
  0x18, 0x53, 0x80, 0x67, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
];
const SCALE = [0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40]; // 1,000,000 ns
const INFO = [0x15, 0x49, 0xa9, 0x66, 0x87, ...SCALE];
const CLUSTER = [0x1f, 0x43, 0xb6, 0x75, 0x81, 0x07];

describe("withDuration", () => {
  it("adds the duration to a streamed file and keeps the rest", () => {
    const source = new Uint8Array([...EBML, ...SEGMENT, ...INFO, ...CLUSTER]);
    const result = withDuration(source, 21_500)!;
    const infoSize = EBML.length + SEGMENT.length + 4;
    expect([...result.subarray(infoSize, infoSize + 8)]).toEqual([
      0x01, 0, 0, 0, 0, 0, 0, 18,
    ]);
    const duration = infoSize + 8 + SCALE.length;
    expect([...result.subarray(duration, duration + 3)]).toEqual([
      0x44, 0x89, 0x88,
    ]);
    expect(new DataView(result.buffer).getFloat64(duration + 3)).toBe(21_500);
    expect([...result.subarray(-CLUSTER.length)]).toEqual(CLUSTER);
    expect(withDuration(result, 1)).toBeNull();
  });

  it("leaves other data alone", () => {
    expect(withDuration(new Uint8Array(), 1)).toBeNull();
    expect(withDuration(new Uint8Array([1, 2, 3, 4, 5]), 1)).toBeNull();
    expect(
      withDuration(new Uint8Array([...EBML, ...SEGMENT, ...CLUSTER]), 1),
    ).toBeNull();
  });
});

it("names the video after the model", () => {
  const webm = { mimeType: "video/webm", extension: "webm" } as const;
  expect(videoFileName("Tower A.IFC", VIDEO_SIZES[0], webm)).toBe(
    "Tower A-build-1080p.webm",
  );
});
