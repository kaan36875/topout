import { APP_NAME } from "../config";
import { DEMO } from "../demo";
import { useAppStore } from "../store/app-store";

export function OpenScreen({ onBrowse }: { onBrowse: () => void }) {
  const error = useAppStore((s) => s.error);
  const openDemo = useAppStore((s) => s.openDemo);
  return (
    <main className="flex h-full items-center justify-center p-6">
      <div className="w-full max-w-xl">
        <div className="rounded-lg border-2 border-dashed border-steel/40 bg-white px-8 py-12 max-sm:px-5">
          <h1 className="text-4xl font-semibold tracking-tight">{APP_NAME}</h1>
          <p className="mt-3 text-lg text-steel">
            Drop an IFC file here to watch the building go up, storey by storey,
            and show how far construction has come. The file stays on your
            computer and is never uploaded.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onBrowse}
              className="h-11 rounded-md bg-primer px-5 font-medium text-white hover:bg-primer-dark"
            >
              Choose IFC file
            </button>
            <button
              type="button"
              onClick={() => void openDemo()}
              className="h-11 rounded-md border border-line px-5 font-medium hover:bg-mist"
            >
              Open demo model
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-5 text-primer-dark">
              {error}
            </p>
          )}
        </div>
        <p className="mt-3 px-1 text-sm text-steel">
          Demo:{" "}
          <a className="underline hover:text-ink" href={DEMO.source}>
            {DEMO.title}
          </a>
          , buildingSMART International,{" "}
          <a className="underline hover:text-ink" href={DEMO.license}>
            CC BY 4.0
          </a>
        </p>
      </div>
    </main>
  );
}
