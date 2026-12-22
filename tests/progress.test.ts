import { describe, expect, it } from "vitest";
import type { ModelElement } from "../src/ifc/types";
import { matchProgress } from "../src/progress/match";
import { decodeText, parseProgress } from "../src/progress/parse-progress";
import { parseStatus } from "../src/progress/status";
import { percentCompleted, summarize } from "../src/progress/summary";
import { progressTemplate } from "../src/progress/template";

const element = (
  globalId: string,
  storey: number,
  category: ModelElement["category"],
  ifcType: string,
) => ({ globalId, storey, category, ifcType });

const storeys = [{ name: "Zemin Kat" }, { name: "1. Kat" }, { name: "Çatı" }];
const elements = [
  element("A", 0, "column", "IfcColumn"),
  element("B", 0, "slab", "IfcSlab"),
  element("C", 1, "column", "IfcColumn"),
  element("D", 1, "other", "IfcDoor"),
];
const PLANNED = 1;
const MODELLED = 2;
const COMPLETED = 3;
const match = (csv: string) =>
  matchProgress(parseProgress(csv, "p.csv"), elements, storeys);

describe("parseProgress", () => {
  it("reads semicolon CSV with a byte order mark, quotes and CRLF", () => {
    const csv = '\uFEFFKat;Tip;Durum\r\n"Kat ""A""; sol";Kolon;Tamamlandı\r\n\r\n';
    expect(parseProgress(csv, "p.csv")).toEqual([
      {
        line: 2,
        globalId: "",
        storey: 'Kat "A"; sol',
        type: "Kolon",
        status: "Tamamlandı",
      },
    ]);
  });

  it("reads JSON lists and GlobalId maps", () => {
    const list = '[{"GlobalId":"A","status":"planned"}]';
    const map = '{"A":"planned"}';
    const expected = { line: 1, globalId: "A", status: "planned" };
    expect(parseProgress(list, "p.json")[0]).toMatchObject(expected);
    expect(parseProgress(map, "p.JSON")[0]).toMatchObject(expected);
  });

  it("explains unusable files", () => {
    expect(() => parseProgress("storey,type\nA,B", "p.csv")).toThrow("status");
    expect(() => parseProgress("status\nplanned", "p.csv")).toThrow("globalId");
    expect(() => parseProgress("{", "p.json")).toThrow("not valid JSON");
    expect(() => parseProgress("", "p.csv")).toThrow("no rows");
  });

  it("decodes Turkish Excel files", () => {
    // "ı" and "ş" in Windows-1254 are not valid UTF-8.
    expect(decodeText(new Uint8Array([0xfd, 0xfe]))).toBe("ış");
  });
});

it("knows statuses in English and Turkish, in any case", () => {
  expect(
    ["Planlandı", "MODELLENDİ", "TAMAMLANDI", "Modeled", "done", "?"].map(
      parseStatus,
    ),
  ).toEqual([
    "planned",
    "modelled",
    "completed",
    "modelled",
    "completed",
    null,
  ]);
});

describe("matchProgress", () => {
  it("lets specific rows win regardless of their order", () => {
    const { statuses, problems } = match(
      [
        "globalId,storey,type,status",
        "A,,,planned",
        ",Zemin Kat,kolon,modelled",
        ",ZEMİN KAT,,completed",
        ",,column,modelled",
      ].join("\n"),
    );
    expect([...statuses]).toEqual([PLANNED, COMPLETED, MODELLED, 0]);
    expect(problems).toEqual([]);
  });

  it("matches IFC class names and lets the last equal row win", () => {
    const { statuses } = match(
      "type,status\nIfcDoor,planned\nIfcDoor,completed",
    );
    expect([...statuses]).toEqual([0, 0, 0, COMPLETED]);
  });

  it("reports rows it cannot apply, with their line", () => {
    const { statuses, problems } = match(
      [
        "globalId,storey,type,status",
        "X,,,planned",
        ",5. Kat,,planned",
        ",,IfcRamp,planned",
        ",Zemin Kat,,maybe",
        ",,,planned",
      ].join("\n"),
    );
    expect(statuses.every((s) => s === 0)).toBe(true);
    expect(problems.map((p) => p.line)).toEqual([2, 3, 4, 5, 6]);
  });

  it("accepts an unfilled template and empty storeys", () => {
    expect(match(progressTemplate(elements, storeys)).problems).toEqual([]);
    expect(match("storey,status\nCati,planned").problems).toEqual([]);
  });
});

it("summarises per storey and never rounds up to 100%", () => {
  const { total, storeys: perStorey } = summarize(
    elements,
    new Uint8Array([COMPLETED, PLANNED, COMPLETED, COMPLETED]),
    3,
  );
  expect(total).toEqual([0, 1, 0, 3]);
  expect(perStorey.map(percentCompleted)).toEqual([50, 100, 0]);
  expect(percentCompleted([0, 1, 0, 999])).toBe(99);
});
