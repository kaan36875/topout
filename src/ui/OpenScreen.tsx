import { APP_NAME } from "../config";
import { useAppStore } from "../store/app-store";

export function OpenScreen({ onBrowse }: { onBrowse: () => void }) {
  const error = useAppStore((s) => s.error);
  return (
    <main className="flex h-full items-center justify-center p-6">
      <div className="w-full max-w-xl rounded-lg border-2 border-dashed border-steel/40 bg-white px-8 py-14">
        <h1 className="text-4xl font-semibold tracking-tight">{APP_NAME}</h1>
        <p className="mt-3 max-w-md text-lg text-steel">
          Drop an IFC file here to view it storey by storey. The file stays on
          your computer and is never uploaded.
        </p>
        <button
          type="button"
          onClick={onBrowse}
          className="mt-8 h-11 rounded-md bg-primer px-5 font-medium text-white hover:bg-primer-dark"
        >
          Choose IFC file
        </button>
        {error && (
          <p role="alert" className="mt-5 text-primer-dark">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
