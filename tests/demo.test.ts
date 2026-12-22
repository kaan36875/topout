import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { expect, it } from "vitest";
import { IfcAPI, LogLevel } from "web-ifc";
import { parseIfc } from "../src/ifc/parse";
import { matchProgress } from "../src/progress/match";
import { parseProgress } from "../src/progress/parse-progress";

const demo = (name: string) =>
  readFileSync(new URL(`../public/demo/${name}`, import.meta.url));

it("opens the demo model and applies its example progress", async () => {
  const api = new IfcAPI();
  await api.Init();
  api.SetLogLevel(LogLevel.LOG_LEVEL_OFF);
  const bytes = gunzipSync(demo("clinic-structural.ifc.gz"));
  const { elements, storeys } = parseIfc(api, (offset, size) =>
    bytes.subarray(offset, offset + size),
  );
  expect(elements).toHaveLength(1078);
  expect(storeys.map((s) => s.name)).toEqual([
    "TOF Footing",
    "First Floor",
    "Second Floor",
    "Roof - Main",
  ]);

  const csv = demo("clinic-structural-progress.csv").toString();
  const rows = parseProgress(csv, "progress.csv");
  expect(matchProgress(rows, elements, storeys).problems).toEqual([]);
}, 30_000);
