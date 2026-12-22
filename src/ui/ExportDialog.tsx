import { type RefObject, useEffect, useRef, useState } from "react";
import {
  downloadBlob,
  findVideoFormat,
  HOLD_SECONDS,
  recordBuild,
  VIDEO_SIZES,
  videoFileName,
} from "../export/record";
import { useAppStore } from "../store/app-store";
import { BUILD_SECONDS } from "../timeline/playback";
import type { Schedule } from "../timeline/schedule";
import type { Viewer } from "../viewer/Viewer";
import { frameAt } from "../viewer/visibility";

interface Props {
  viewerRef: RefObject<Viewer | null>;
  fileName: string;
  filtered: Uint8Array;
  schedule: Schedule;
  onClose: () => void;
}

export function ExportDialog({
  viewerRef,
  fileName,
  filtered,
  schedule,
  onClose,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const recordingRef = useRef<AbortController | null>(null);
  const speed = useAppStore((s) => s.speed);
  const setRecording = useAppStore((s) => s.setRecording);
  const [sizeId, setSizeId] = useState(VIDEO_SIZES[0].id);
  const [fraction, setFraction] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [format] = useState(findVideoFormat);
  const seconds = BUILD_SECONDS / speed;

  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => {
      recordingRef.current?.abort();
      dialog.close();
    };
  }, []);

  const start = async () => {
    const viewer = viewerRef.current;
    if (!viewer || !format) return;
    const size = VIDEO_SIZES.find((s) => s.id === sizeId)!;
    const recording = new AbortController();
    recordingRef.current = recording;
    setError(null);
    setFraction(0);
    setRecording(true);
    const canvas = viewer.beginCapture(size.width, size.height);
    try {
      const video = await recordBuild({
        canvas,
        format,
        bitsPerSecond: size.bitsPerSecond,
        seconds,
        draw: (progress) =>
          viewer.drawNow(frameAt(filtered, schedule, progress)),
        onProgress: setFraction,
        signal: recording.signal,
      });
      downloadBlob(video, videoFileName(fileName, size, format));
      onClose();
    } catch (cause) {
      if (!recording.signal.aborted) {
        const reason = cause instanceof Error ? ` ${cause.message}` : "";
        setError(`The video could not be recorded.${reason}`);
      }
    } finally {
      viewer.endCapture();
      viewer.show(frameAt(filtered, schedule, useAppStore.getState().progress));
      setRecording(false);
      setFraction(null);
    }
  };

  const recording = fraction !== null;
  const cancel = () => {
    if (recording) recordingRef.current?.abort();
    else onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="export-title"
      onCancel={(event) => {
        event.preventDefault();
        cancel();
      }}
      className="mx-auto mt-auto mb-24 w-[min(26rem,calc(100vw-2rem))] rounded-lg border border-line bg-white p-5 text-ink backdrop:bg-ink/15"
    >
      <h2 id="export-title" className="text-lg font-semibold">
        {recording ? "Recording video" : "Export video"}
      </h2>

      {recording ? (
        <>
          <p className="mt-1 text-sm text-steel">
            Keep this tab open. Recording pauses while it is in the background.
          </p>
          <progress
            className="load-bar mt-4"
            aria-label="Recording progress"
            max={1}
            value={fraction}
          />
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-steel">
            Records the build from the current camera angle, with the current
            filters. Takes {Math.ceil(seconds + HOLD_SECONDS)} seconds at{" "}
            {speed}× speed.
          </p>
          <fieldset className="mt-4 space-y-2">
            <legend className="sr-only">Resolution</legend>
            {VIDEO_SIZES.map(({ id, label }) => (
              <label key={id} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="video-size"
                  className="size-4 accent-primer"
                  checked={sizeId === id}
                  onChange={() => setSizeId(id)}
                />
                {label}
              </label>
            ))}
          </fieldset>
          {!format && (
            <p role="alert" className="mt-4 text-sm text-primer-dark">
              This browser cannot record video. Open the model in a current
              version of Chrome, Edge or Firefox.
            </p>
          )}
          {error && (
            <p role="alert" className="mt-4 text-sm text-primer-dark">
              {error}
            </p>
          )}
        </>
      )}

      <div className="mt-5 flex justify-end gap-2 text-sm font-medium">
        <button
          type="button"
          onClick={cancel}
          className="h-9 rounded-md border border-line px-3 hover:bg-mist"
        >
          Cancel
        </button>
        {!recording && (
          <button
            type="button"
            onClick={() => void start()}
            disabled={!format}
            className="h-9 rounded-md bg-primer px-3 text-white hover:bg-primer-dark disabled:opacity-50"
          >
            Record video
          </button>
        )}
      </div>
    </dialog>
  );
}
