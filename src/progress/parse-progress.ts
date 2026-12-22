import { normalize } from "./status";

/** One line of a progress file, still as written by the user. */
export interface ProgressRow {
  /** Line (CSV) or entry number (JSON) for messages. */
  line: number;
  globalId: string;
  storey: string;
  type: string;
  status: string;
}

type Field = Exclude<keyof ProgressRow, "line">;

const FIELD_NAMES: Record<string, Field> = {
  globalid: "globalId",
  "global id": "globalId",
  guid: "globalId",
  ifcguid: "globalId",
  storey: "storey",
  story: "storey",
  level: "storey",
  floor: "storey",
  kat: "storey",
  type: "type",
  category: "type",
  "ifc type": "type",
  ifctype: "type",
  tip: "type",
  status: "status",
  durum: "status",
};

/** Decodes a file as UTF-8, or as Windows-1254 as saved by Turkish Excel. */
export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1254").decode(bytes);
  }
}

export function parseProgress(text: string, fileName: string): ProgressRow[] {
  const rows = /\.json$/i.test(fileName) ? fromJson(text) : fromCsv(text);
  if (rows.length === 0) throw new Error("The file has no rows.");
  return rows;
}

function fromJson(text: string): ProgressRow[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("The file is not valid JSON.");
  }
  if (Array.isArray(data)) {
    return data.map((entry, i) => {
      if (typeof entry !== "object" || entry === null) {
        throw new Error(`Entry ${i + 1} is not an object.`);
      }
      const row = emptyRow(i + 1);
      for (const [key, value] of Object.entries(entry)) {
        const field = FIELD_NAMES[normalize(key)];
        if (field && value != null) row[field] = String(value).trim();
      }
      return row;
    });
  }
  if (typeof data === "object" && data !== null) {
    // Short form: { "<GlobalId>": "completed" }
    return Object.entries(data).map(([globalId, status], i) => ({
      ...emptyRow(i + 1),
      globalId,
      status: String(status),
    }));
  }
  throw new Error("Expected a list of entries.");
}

function fromCsv(text: string): ProgressRow[] {
  const lines = splitCsv(text.replace(/^\uFEFF/, ""));
  const header = lines.shift();
  if (!header) return [];
  const fields = header.cells.map((name) => FIELD_NAMES[normalize(name)]);
  if (!fields.includes("status")) {
    throw new Error('The first line needs a "status" column.');
  }
  if (!fields.some((field) => field && field !== "status")) {
    throw new Error(
      'The first line needs a "globalId", "storey" or "type" column.',
    );
  }
  return lines.map(({ line, cells }) => {
    const row = emptyRow(line);
    cells.forEach((cell, i) => {
      const field = fields[i];
      if (field) row[field] = cell.trim();
    });
    return row;
  });
}

function emptyRow(line: number): ProgressRow {
  return { line, globalId: "", storey: "", type: "", status: "" };
}

interface CsvLine {
  line: number;
  cells: string[];
}

/** RFC 4180 with the separator (comma, semicolon or tab) detected. */
function splitCsv(text: string): CsvLine[] {
  const firstLine = text.slice(0, text.search(/[\r\n]|$/));
  const count = (separator: string) => firstLine.split(separator).length;
  const separator = [",", ";", "\t"].reduce((best, candidate) =>
    count(candidate) > count(best) ? candidate : best,
  );

  const lines: CsvLine[] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let startLine = 1;
  const endLine = () => {
    cells.push(cell);
    if (cells.some((c) => c.trim() !== "")) {
      lines.push({ line: startLine, cells });
    }
    cells = [];
    cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === "\n") line++;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (char === '"' && cell === "") {
      quoted = true;
    } else if (char === separator) {
      cells.push(cell);
      cell = "";
    } else if (char === "\n") {
      endLine();
      startLine = line;
    } else if (char !== "\r") {
      cell += char;
    }
  }
  endLine();
  return lines;
}
