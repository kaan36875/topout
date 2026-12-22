import type { ModelElement } from "../ifc/types";
import { STATUS_CODES, STATUS_STYLES } from "./status";

/** Element counts indexed by status code. */
export type StatusCounts = [number, number, number, number];

export interface ProgressSummary {
  total: StatusCounts;
  storeys: StatusCounts[];
}

export function summarize(
  elements: readonly Pick<ModelElement, "storey">[],
  statuses: Uint8Array,
  storeyCount: number,
): ProgressSummary {
  const empty = (): StatusCounts => [0, 0, 0, 0];
  const total = empty();
  const storeys = Array.from({ length: storeyCount }, empty);
  elements.forEach(({ storey }, i) => {
    total[statuses[i]]++;
    if (storey >= 0) storeys[storey][statuses[i]]++;
  });
  return { total, storeys };
}

/**
 * Completed elements as a whole percentage of all elements. Rounds down, so
 * 100% always means that nothing is left.
 */
export function percentCompleted(counts: StatusCounts): number {
  const all = counts.reduce((sum, n) => sum + n, 0);
  return all === 0
    ? 0
    : Math.floor((counts[STATUS_CODES.completed] / all) * 100);
}

/** Such as "Completed: 12, Planned: 3". */
export function describeCounts(counts: StatusCounts): string {
  return STATUS_STYLES.filter(({ code }) => counts[code] > 0)
    .map(({ code, label }) => `${label}: ${counts[code].toLocaleString("en")}`)
    .join(", ");
}
