import { IfcAPI, LogLevel } from "web-ifc";
import { DetailsReader, type ElementDetails } from "./details";
import { parseIfc, type ReadBytes } from "./parse";
import type { LoadProgress, ParsedModel } from "./types";

/** Worker-only API, missing from TypeScript's DOM library. */
declare const FileReaderSync: new () => {
  readAsArrayBuffer(blob: Blob): ArrayBuffer;
};

export type WorkerRequest =
  /** Parse a file into geometry and structure. */
  | { type: "load"; file: File; wasm: string }
  /** Keep a file open for "details" requests. */
  | { type: "open"; file: File; wasm: string }
  | { type: "details"; expressId: number };

export type WorkerMessage =
  | { type: "progress"; progress: LoadProgress }
  | { type: "done"; model: ParsedModel }
  | { type: "details"; expressId: number; details: ElementDetails }
  | { type: "error"; message: string };

const send = (message: WorkerMessage, transfer: Transferable[] = []) =>
  self.postMessage(message, { transfer });

let reader: Promise<DetailsReader> | null = null;

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    if (data.type === "load") {
      const api = await createApi(data.wasm);
      const model = parseIfc(api, readFrom(data.file), (progress) =>
        send({ type: "progress", progress }),
      );
      send({ type: "done", model }, transferables(model));
    } else if (data.type === "open") {
      reader = openForDetails(data.file, data.wasm);
      await reader;
    } else {
      if (!reader) throw new Error("No model is open.");
      const { expressId } = data;
      const details = (await reader).read(expressId);
      send({ type: "details", expressId, details });
    }
  } catch (error) {
    send({
      type: "error",
      message: error instanceof Error ? error.message : String(error),
    });
  }
};

async function createApi(wasm: string): Promise<IfcAPI> {
  const api = new IfcAPI();
  await api.Init(() => wasm, true);
  api.SetLogLevel(LogLevel.LOG_LEVEL_OFF);
  return api;
}

async function openForDetails(
  file: File,
  wasm: string,
): Promise<DetailsReader> {
  const api = await createApi(wasm);
  const model = api.OpenModelFromCallback(readFrom(file));
  if (model < 0) throw new Error("The file could not be read again.");
  return new DetailsReader(api, model);
}

/** Reads slices on demand, so the raw file is never held in memory twice. */
function readFrom(file: File): ReadBytes {
  const fileReader = new FileReaderSync();
  return (offset, size) =>
    new Uint8Array(
      fileReader.readAsArrayBuffer(file.slice(offset, offset + size)),
    );
}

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
