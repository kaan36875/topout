import { type DragEvent, lazy, Suspense, useRef, useState } from "react";
import { APP_NAME } from "./config";
import { useAppStore } from "./store/app-store";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { LoadingOverlay } from "./ui/LoadingOverlay";
import { OpenScreen } from "./ui/OpenScreen";

// Keeps three.js out of the first download.
const Workspace = lazy(() => import("./ui/Workspace"));

export function App() {
  const model = useAppStore((s) => s.model);
  const error = useAppStore((s) => s.error);
  const openFile = useAppStore((s) => s.openFile);
  const openProgress = useAppStore((s) => s.openProgress);
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const browse = () => inputRef.current?.click();

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (!file) return;
    if (model && /\.(csv|json)$/i.test(file.name)) void openProgress(file);
    else void openFile(file);
  };

  return (
    <div
      className="relative h-dvh"
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setDragging(false);
        }
      }}
      onDrop={onDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".ifc"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void openFile(file);
        }}
      />
      {model ? (
        <div className="grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)]">
          <header className="flex items-center gap-4 border-b border-line bg-white px-4 py-2">
            <span className="text-lg font-semibold tracking-tight">
              {APP_NAME}
            </span>
            {error && (
              <p role="alert" className="min-w-0 truncate text-primer-dark">
                {error}
              </p>
            )}
            <button
              type="button"
              onClick={browse}
              className="ml-auto h-9 shrink-0 rounded-md border border-line px-3 text-sm font-medium hover:bg-mist"
            >
              Open another file
            </button>
          </header>
          <ErrorBoundary>
            <Suspense>
              <Workspace model={model} />
            </Suspense>
          </ErrorBoundary>
        </div>
      ) : (
        <OpenScreen onBrowse={browse} />
      )}
      <LoadingOverlay />
      {dragging && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center border-4 border-primer bg-white/80 text-2xl font-semibold">
          Drop to open
        </div>
      )}
    </div>
  );
}
