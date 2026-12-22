import wasmUrl from "web-ifc/web-ifc.wasm?url";
import type { LoadProgress, ParsedModel } from "./types";
import type { WorkerMessage } from "./worker";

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
    const worker = new Worker(new URL("./worker.ts", import.meta.url), {
      type: "module",
    });
    const cancel = () => {
      worker.terminate();
      reject(new DOMException("Load cancelled", "AbortError"));
    };
    const finish = (settle: () => void) => {
      signal.removeEventListener("abort", cancel);
      worker.terminate();
      settle();
    };
    if (signal.aborted) return cancel();
    signal.addEventListener("abort", cancel, { once: true });

    worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
      if (data.type === "progress") onProgress(data.progress);
      else if (data.type === "done") finish(() => resolve(data.model));
      else finish(() => reject(new Error(data.message)));
    };
    worker.onerror = (event) =>
      finish(() =>
        reject(new Error(event.message || "The IFC parser failed to start.")),
      );
    const wasm = new URL(wasmUrl, window.location.href).href;
    worker.postMessage({ file, wasm });
  });
}
