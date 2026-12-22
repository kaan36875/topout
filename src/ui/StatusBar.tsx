import { STATUS_STYLES } from "../progress/status";
import {
  describeCounts,
  percentCompleted,
  type StatusCounts,
} from "../progress/summary";

/** Thin segmented bar: how the elements split between statuses. */
export function StatusBar({ counts }: { counts: StatusCounts }) {
  return (
    <span
      role="img"
      aria-label={`${percentCompleted(counts)}% completed. ${describeCounts(counts)}`}
      className="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full"
    >
      {STATUS_STYLES.map(({ code, color }) =>
        counts[code] > 0 ? (
          <span
            key={code}
            className="min-w-0.5"
            style={{ flex: `${counts[code]} 0 0`, background: color }}
          />
        ) : null,
      )}
    </span>
  );
}
