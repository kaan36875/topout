import { useRef } from "react";
import { fetchDemoProgress } from "../demo";
import { downloadBlob } from "../download";
import { STATUS_STYLES } from "../progress/status";
import { type ProgressSummary, percentCompleted } from "../progress/summary";
import { progressTemplate } from "../progress/template";
import { type LoadedModel, useAppStore } from "../store/app-store";
import { StatusBar } from "./StatusBar";

const MAX_LISTED_PROBLEMS = 20;

const LINK = "font-medium text-primer hover:text-primer-dark";

interface Props {
  model: LoadedModel;
  summary: ProgressSummary | null;
}

export function ProgressPanel({ model, summary }: Props) {
  const status = useAppStore((s) => s.status);
  const error = useAppStore((s) => s.statusError);
  const colorByStatus = useAppStore((s) => s.colorByStatus);
  const { openProgress, clearProgress, setColorByStatus } =
    useAppStore.getState();
  const inputRef = useRef<HTMLInputElement>(null);

  const downloadTemplate = () => {
    const { elements, storeys } = model.data;
    const base = model.fileName.replace(/\.ifc$/i, "");
    downloadBlob(
      new Blob([progressTemplate(elements, storeys)], { type: "text/csv" }),
      `${base}-progress.csv`,
    );
  };

  const openDemoProgress = async () => {
    try {
      await openProgress(await fetchDemoProgress());
    } catch {
      useAppStore.setState({
        statusError: "The example could not be downloaded. Try again.",
      });
    }
  };

  return (
    <section
      aria-label="Progress"
      className="border-t border-line px-4 py-3 text-sm"
    >
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.json"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void openProgress(file);
        }}
      />

      {status && summary ? (
        <>
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="shrink-0 text-base font-semibold">
              {percentCompleted(summary.total)}% completed
            </h3>
            <span className="min-w-0 truncate text-steel" title={status.fileName}>
              {status.fileName}
            </span>
          </div>
          <div className="mt-2">
            <StatusBar counts={summary.total} />
          </div>
          <ul className="mt-2 grid grid-cols-2 gap-x-5 gap-y-1">
            {STATUS_STYLES.map(({ code, label, color }) => (
              <li key={code} className="flex items-center gap-2">
                <span
                  className="size-2.5 shrink-0 rounded-xs"
                  style={{ background: color }}
                  aria-hidden="true"
                />
                <span className="flex-1">{label}</span>
                <span className="font-numeric tabular-nums text-steel">
                  {summary.total[code].toLocaleString("en")}
                </span>
              </li>
            ))}
          </ul>
          <label className="mt-3 flex items-center gap-2">
            <input
              type="checkbox"
              className="size-4 accent-primer"
              checked={colorByStatus}
              onChange={(event) => setColorByStatus(event.target.checked)}
            />
            Colour elements by status
          </label>
          {status.problems.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-primer-dark">
                {status.problems.length === 1
                  ? "1 row was not applied"
                  : `${status.problems.length.toLocaleString("en")} rows were not applied`}
              </summary>
              <ul className="mt-1 max-h-28 space-y-1 overflow-y-auto text-steel">
                {status.problems
                  .slice(0, MAX_LISTED_PROBLEMS)
                  .map(({ line, message }) => (
                    <li key={line} className="break-words">
                      Row {line}: {message}
                    </li>
                  ))}
                {status.problems.length > MAX_LISTED_PROBLEMS && (
                  <li>
                    And {status.problems.length - MAX_LISTED_PROBLEMS} more.
                  </li>
                )}
              </ul>
            </details>
          )}
          <div className="mt-2 flex gap-4">
            <button
              type="button"
              className={LINK}
              onClick={() => inputRef.current?.click()}
            >
              Replace file
            </button>
            <button type="button" className={LINK} onClick={clearProgress}>
              Remove
            </button>
          </div>
        </>
      ) : (
        <>
          <h3 className="text-base font-semibold">Progress</h3>
          <p className="mt-0.5 text-steel">
            Colour elements by status from a CSV or JSON file.
          </p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            <button
              type="button"
              className={LINK}
              onClick={() => inputRef.current?.click()}
            >
              Open progress file
            </button>
            <button type="button" className={LINK} onClick={downloadTemplate}>
              Download template
            </button>
            {model.isDemo && (
              <button
                type="button"
                className={LINK}
                onClick={() => void openDemoProgress()}
              >
                Use example progress
              </button>
            )}
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="mt-2 text-primer-dark">
          {error}
        </p>
      )}
    </section>
  );
}
