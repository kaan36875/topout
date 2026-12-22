import type { LoadProgress } from "../ifc/types";
import { useAppStore } from "../store/app-store";

const STAGES: Record<LoadProgress["stage"], string> = {
  opening: "Reading file",
  geometry: "Building geometry",
  structure: "Sorting elements into storeys",
};

export function LoadingOverlay() {
  const loading = useAppStore((s) => s.loading);
  const cancelLoad = useAppStore((s) => s.cancelLoad);
  if (!loading) return null;

  const { progress, fileName, downloading } = loading;
  const fraction = progress?.fraction ?? null;
  const percent = fraction === null ? null : Math.round(fraction * 100);
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-mist/90 p-6">
      <div className="w-full max-w-sm">
        <p className="truncate font-semibold">{fileName}</p>
        <div className="mt-1 flex justify-between text-steel">
          <span role="status">
            {downloading
              ? "Downloading"
              : progress
                ? STAGES[progress.stage]
                : "Starting"}
          </span>
          {percent !== null && (
            <span className="font-numeric tabular-nums">{percent}%</span>
          )}
        </div>
        <progress
          className="load-bar mt-3"
          aria-label="Loading model"
          max={1}
          value={fraction ?? undefined}
        />
        <button
          type="button"
          onClick={cancelLoad}
          className="mt-4 font-medium text-primer hover:text-primer-dark"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
