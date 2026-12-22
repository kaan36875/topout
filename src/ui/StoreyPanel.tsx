import { useMemo } from "react";
import type { Issue } from "../issues/issue";
import {
  describeCounts,
  type ProgressSummary,
  percentCompleted,
} from "../progress/summary";
import { type LoadedModel, useAppStore } from "../store/app-store";
import { formatElevation, formatSize } from "./format";
import { IssuePanel } from "./IssuePanel";
import { ProgressPanel } from "./ProgressPanel";
import { StatusBar } from "./StatusBar";
import { TypeFilter } from "./TypeFilter";

interface Props {
  model: LoadedModel;
  summary: ProgressSummary | null;
  onOpenIssue: (issue: Issue) => void;
}

export function StoreyPanel({ model, summary, onOpenIssue }: Props) {
  const storey = useAppStore((s) => s.storey);
  const others = useAppStore((s) => s.others);
  const selectStorey = useAppStore((s) => s.selectStorey);
  const setOthers = useAppStore((s) => s.setOthers);
  const { storeys, elements, schema } = model.data;

  const { counts, estimated } = useMemo(() => {
    const counts = new Array<number>(storeys.length).fill(0);
    let estimated = 0;
    for (const element of elements) {
      if (element.storey >= 0) counts[element.storey]++;
      if (element.storeyEstimated) estimated++;
    }
    return { counts, estimated };
  }, [storeys, elements]);

  // Highest storey first, like a building section.
  const rows = storeys.map((s, index) => ({ ...s, index })).reverse();

  return (
    <aside className="min-h-0 border-line bg-white overflow-y-auto md:flex md:flex-col max-md:border-t md:border-r">
      <div className="border-b border-line px-4 py-3">
        <h2 className="truncate font-semibold" title={model.fileName}>
          {model.fileName}
        </h2>
        <p className="mt-0.5 text-sm text-steel">
          {schema}, {formatSize(model.fileSize)},{" "}
          {elements.length.toLocaleString("en")} elements
        </p>
      </div>

      <div className="shrink-0 py-2 md:min-h-56 md:flex-1 md:shrink md:overflow-y-auto">
        <button
          type="button"
          aria-pressed={storey === null}
          onClick={() => selectStorey(null)}
          className="storey-row"
        >
          <span className="flex-1 truncate">Whole model</span>
        </button>
        {rows.length === 0 && (
          <p className="px-4 py-2 text-sm text-steel">
            This file does not define any storeys.
          </p>
        )}
        <ul>
          {rows.map((row) => (
            <li key={row.expressId}>
              <button
                type="button"
                aria-pressed={storey === row.index}
                onClick={() =>
                  selectStorey(storey === row.index ? null : row.index)
                }
                className="storey-row"
              >
                <span className="w-13 shrink-0 text-right font-numeric tabular-nums text-steel">
                  {formatElevation(row.elevation)}
                </span>
                <span className="level-mark" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate" title={row.name}>
                  {row.name}
                </span>
                {summary ? (
                  <span
                    className="flex w-12 shrink-0 flex-col items-end gap-1"
                    title={describeCounts(summary.storeys[row.index])}
                  >
                    <span className="font-numeric text-sm leading-none tabular-nums text-steel">
                      {counts[row.index] > 0
                        ? `${percentCompleted(summary.storeys[row.index])}%`
                        : "\u2013"}
                    </span>
                    {counts[row.index] > 0 && (
                      <StatusBar counts={summary.storeys[row.index]} />
                    )}
                  </span>
                ) : (
                  <span
                    className="font-numeric tabular-nums text-steel"
                    title={`${counts[row.index]} elements`}
                  >
                    {counts[row.index].toLocaleString("en")}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <IssuePanel onOpen={onOpenIssue} />
      <ProgressPanel model={model} summary={summary} />
      <TypeFilter elements={elements} />

      <div className="space-y-2 border-t border-line px-4 py-3 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            className="size-4 accent-primer"
            checked={others === "ghost"}
            onChange={(e) => setOthers(e.target.checked ? "ghost" : "hide")}
          />
          Show other storeys as transparent
        </label>
        {estimated > 0 && (
          <p className="text-steel">
            {estimated.toLocaleString("en")} elements have no storey in the file
            and were placed by height.
          </p>
        )}
      </div>
    </aside>
  );
}
