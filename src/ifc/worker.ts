import { IfcAPI, LogLevel } from "web-ifc";
import { parseIfc } from "./parse";
import type { LoadProgress, ParsedModel } from "./types";

/** Worker-only API, missing from TypeScript's DOM library. */
declare const FileReaderSync: new () => {
  readAsArrayBuffer(blob: Blob): ArrayBuffer;
};

export type WorkerMessage =
  | { type: "progress"; progress: LoadProgress }
  | { type: "done"; model: ParsedModel }
  | { type: "error"; message: string };

const send = (message: WorkerMessage, transfer: Transferable[] = []) =>
  self.postMessage(message, { transfer });

self.onmessage = async (event: MessageEvent<{ file: File; wasm: string }>) => {
  const { file, wasm } = event.data;
  try {
    const api = new IfcAPI();
    await api.Init(() => wasm, true);
    api.SetLogLevel(LogLevel.LOG_LEVEL_OFF);

    // Reads slices on demand, so the raw file is never held in memory twice.
    const reader = new FileReaderSync();
    const model = parseIfc(
      api,
      (offset, size) =>
        new Uint8Array(
          reader.readAsArrayBuffer(file.slice(offset, offset + size)),
        ),
      (progress) => send({ type: "progress", progress }),
    );
    send({ type: "done", model }, transferables(model));
  } catch (error) {
    send({
      type: "error",
      message: error instanceof Error ? error.message : String(error),
    });
  }
};

function transferables(model: ParsedModel): Transferable[] {
  const { element, chunk, geometry, matrices, colors } = model.instances;
  return [
    model.bounds,
    element,
    chunk,
    geometry,
    matrices,
    colors,
    ...model.chunks.flatMap((c) => [
      c.positions,
      c.normals,
      c.indices,
      c.ranges,
    ]),
  ].map((array) => array.buffer as ArrayBuffer);
}
