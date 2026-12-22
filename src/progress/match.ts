import type { Category, ModelElement, Storey } from "../ifc/types";
import type { ProgressRow } from "./parse-progress";
import { normalize, parseStatus, STATUS_CODES } from "./status";

const CATEGORY_NAMES: Record<string, Category> = {
  column: "column",
  columns: "column",
  kolon: "column",
  beam: "beam",
  beams: "beam",
  kiris: "beam",
  slab: "slab",
  slabs: "slab",
  doseme: "slab",
  wall: "wall",
  walls: "wall",
  duvar: "wall",
  perde: "wall",
  foundation: "foundation",
  foundations: "foundation",
  temel: "foundation",
  rebar: "rebar",
  donati: "rebar",
  other: "other",
  diger: "other",
};

export interface Problem {
  line: number;
  message: string;
}

export interface MatchResult {
  /** Status code per element; NO_DATA where no row applies. */
  statuses: Uint8Array;
  problems: Problem[];
}

/**
 * Applies progress rows to a model. Specific rows beat general ones, whatever
 * their order: GlobalId, then storey + type, then storey, then type. Among
 * equally specific rows the last one wins. Rows without a status are skipped,
 * so a partly filled template is valid.
 */
export function matchProgress(
  rows: ProgressRow[],
  elements: readonly Pick<
    ModelElement,
    "globalId" | "storey" | "category" | "ifcType"
  >[],
  storeys: readonly Pick<Storey, "name">[],
): MatchResult {
  const statuses = new Uint8Array(elements.length);
  const ranks = new Uint8Array(elements.length);
  const problems: Problem[] = [];

  const byGlobalId = groupBy(elements, (e) => e.globalId);
  const byStorey = groupBy(elements, (e) =>
    e.storey >= 0 ? normalize(storeys[e.storey].name) : null,
  );
  const byCategory = groupBy(elements, (e) => e.category);
  const byIfcType = groupBy(elements, (e) => normalize(e.ifcType));

  const select = (row: ProgressRow): number[] | string => {
    if (row.globalId) {
      return (
        byGlobalId.get(row.globalId) ??
        `GlobalId "${row.globalId}" is not in the model.`
      );
    }
    let storeyElements: number[] | undefined;
    if (row.storey) {
      const name = normalize(row.storey);
      storeyElements = byStorey.get(name);
      if (!storeyElements) {
        return storeys.some((s) => normalize(s.name) === name)
          ? []
          : `Storey "${row.storey}" is not in the model.`;
      }
    }
    if (!row.type) {
      return storeyElements ?? "The row has no GlobalId, storey or type.";
    }
    const type = normalize(row.type);
    const category = CATEGORY_NAMES[type];
    const typeElements = category
      ? (byCategory.get(category) ?? [])
      : byIfcType.get(type);
    if (!typeElements) return `Type "${row.type}" is not in the model.`;
    if (!storeyElements) return typeElements;
    const onStorey = new Set(storeyElements);
    return typeElements.filter((i) => onStorey.has(i));
  };

  for (const row of rows) {
    if (!row.status) continue;
    const status = parseStatus(row.status);
    if (!status) {
      problems.push({
        line: row.line,
        message: `Status "${row.status}" is not planned, modelled or completed.`,
      });
      continue;
    }
    const selected = select(row);
    if (typeof selected === "string") {
      problems.push({ line: row.line, message: selected });
      continue;
    }
    const rank = row.globalId ? 4 : (row.storey ? 2 : 0) + (row.type ? 1 : 0);
    for (const i of selected) {
      if (rank < ranks[i]) continue;
      ranks[i] = rank;
      statuses[i] = STATUS_CODES[status];
    }
  }
  return { statuses, problems };
}

function groupBy<T>(
  items: readonly T[],
  key: (item: T) => string | null,
): Map<string, number[]> {
  const groups = new Map<string, number[]>();
  items.forEach((item, i) => {
    const name = key(item);
    if (name === null) return;
    const group = groups.get(name);
    if (group) group.push(i);
    else groups.set(name, [i]);
  });
  return groups;
}
