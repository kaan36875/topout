import wasmUrl from "web-ifc/web-ifc.wasm?url";
import type { LoadProgress, ParsedModel } from "./types";
import type { WorkerMessage, WorkerRequest } from "./worker";

/** Starts a parser worker with its first request. */
export function startWorker(request: {
  type: "load" | "open";
  file: File;
}): Worker {
  const worker = new Worker(new URL("./worker.ts", import.meta.url), {
    type: "module",
  });
  const wasm = new URL(wasmUrl, window.location.href).href;
  worker.postMessage({ ...request, wasm } satisfies WorkerRequest);
  return worker;
}

/**
 * Parses a file in a dedicated worker. The worker is terminated afterwards,
 * which is the only way to give the wasm heap back to the browser.
 */
export function loadIfc(
  file: File,
  onProgress: (progress: LoadProgress) => void,
  signal: AbortSignal,
): Promise<ParsedModel> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Load cancelled", "AbortError"));
      return;
    }
    const worker = startWorker({ type: "load", file });
    const cancel = () => {
      worker.terminate();
      reject(new DOMException("Load cancelled", "AbortError"));
    };
    const finish = (settle: () => void) => {
      signal.removeEventListener("abort", cancel);
      worker.terminate();
      settle();
    };
    signal.addEventListener("abort", cancel, { once: true });

    worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
      if (data.type === "progress") onProgress(data.progress);
      else if (data.type === "done") finish(() => resolve(data.model));
      else if (data.type === "error") {
        finish(() => reject(new Error(data.message)));
      }
    };
    worker.onerror = (event) =>
      finish(() =>
        reject(new Error(event.message || "The IFC parser failed to start.")),
      );
  });
}
