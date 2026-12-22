import { startWorker } from "./client";
import type { ElementDetails } from "./details";
import type { WorkerMessage } from "./worker";

/** An open model takes several times its file size in memory. */
const IDLE_MS = 5 * 60_000;

interface Pending {
  resolve: (details: ElementDetails) => void;
  reject: (error: Error) => void;
}

/**
 * Keeps a model open in a worker of its own to answer property lookups. The
 * worker is dropped after a while without use and reopened when needed.
 */
export class DetailsSession {
  private readonly file: File;
  private worker: Worker | null = null;
  private readonly pending = new Map<number, Pending>();
  private idleTimer = 0;
  private closed = false;

  constructor(file: File) {
    this.file = file;
    this.open();
  }

  read(expressId: number): Promise<ElementDetails> {
    if (this.closed) return Promise.reject(new Error("The model was closed."));
    const worker = this.worker ?? this.open();
    this.restartIdleTimer();
    return new Promise((resolve, reject) => {
      // A repeated click replaces the lookup that is still running.
      this.pending
        .get(expressId)
        ?.reject(new DOMException("Replaced", "AbortError"));
      this.pending.set(expressId, { resolve, reject });
      worker.postMessage({ type: "details", expressId });
    });
  }

  close(): void {
    this.closed = true;
    this.release(new DOMException("Model closed", "AbortError"));
  }

  private open(): Worker {
    const worker = startWorker({ type: "open", file: this.file });
    worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
      if (data.type === "details") {
        this.pending.get(data.expressId)?.resolve(data.details);
        this.pending.delete(data.expressId);
      } else if (data.type === "error") {
        this.release(new Error(data.message));
      }
    };
    worker.onerror = () =>
      this.release(new Error("The property reader stopped."));
    this.worker = worker;
    this.restartIdleTimer();
    return worker;
  }

  private restartIdleTimer(): void {
    window.clearTimeout(this.idleTimer);
    this.idleTimer = window.setTimeout(() => {
      if (this.pending.size > 0) this.restartIdleTimer();
      else this.release(new Error("Idle"));
    }, IDLE_MS);
  }

  private release(reason: Error): void {
    window.clearTimeout(this.idleTimer);
    this.worker?.terminate();
    this.worker = null;
    for (const { reject } of this.pending.values()) reject(reason);
    this.pending.clear();
  }
}
