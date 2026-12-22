import { useEffect } from "react";
import { type LoadedModel, useAppStore } from "../store/app-store";
import { SPEEDS } from "../timeline/playback";
import {
  type BuildOrder,
  builtCount,
  type Schedule,
} from "../timeline/schedule";

/** A longer gap means the tab was in the background; do not jump ahead. */
const MAX_FRAME_SECONDS = 0.25;

const SELECT =
  "h-9 rounded-md border border-line bg-white px-2 text-sm font-medium";

interface Props {
  model: LoadedModel;
  schedule: Schedule;
  onExport: () => void;
}

export function TimelineBar({ model, schedule, onExport }: Props) {
  const progress = useAppStore((s) => s.progress);
  const playing = useAppStore((s) => s.playing);
  const speed = useAppStore((s) => s.speed);
  const buildOrder = useAppStore((s) => s.buildOrder);
  const { togglePlay, tick, seek, setSpeed, setBuildOrder } =
    useAppStore.getState();

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      tick(Math.min((now - last) / 1000, MAX_FRAME_SECONDS));
      last = now;
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, tick]);

  const total = schedule.order.length;
  const built = builtCount(schedule, progress);
  const latest = built > 0 ? schedule.order[built - 1] : null;
  const storey =
    latest === null
      ? undefined
      : model.data.storeys[model.data.elements[latest].storey];

  return (
    <section
      aria-label="Build animation"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-white px-4 py-2.5"
    >
      <button
        type="button"
        onClick={togglePlay}
        disabled={total === 0}
        className="flex h-9 w-24 items-center justify-center gap-2 rounded-md bg-primer text-sm font-medium text-white hover:bg-primer-dark disabled:opacity-50"
      >
        <svg viewBox="0 0 12 12" className="size-3" aria-hidden="true">
          <path
            fill="currentColor"
            d={playing ? "M1 0h3.5v12H1zM7.5 0H11v12H7.5z" : "M1.5 0 12 6 1.5 12z"}
          />
        </svg>
        {playing ? "Pause" : "Build"}
      </button>

      <div className="min-w-48 flex-1">
        <input
          type="range"
          aria-label="Build progress"
          aria-valuetext={`${built} of ${total} elements`}
          min={0}
          max={1}
          step={0.001}
          value={progress}
          onChange={(event) => seek(Number(event.target.value))}
          className="block w-full accent-primer"
        />
        <div className="mt-0.5 flex justify-between gap-3 text-sm text-steel">
          <span className="truncate">{storey?.name}</span>
          <span className="shrink-0 font-numeric tabular-nums">
            {built.toLocaleString("en")} / {total.toLocaleString("en")}
          </span>
        </div>
      </div>

      <select
        aria-label="Build order"
        className={SELECT}
        value={buildOrder}
        onChange={(event) => setBuildOrder(event.target.value as BuildOrder)}
      >
        <option value="height">Bottom to top</option>
        <option value="storey">Storey by storey</option>
      </select>
      <select
        aria-label="Speed"
        className={SELECT}
        value={speed}
        onChange={(event) => setSpeed(Number(event.target.value))}
      >
        {SPEEDS.map((value) => (
          <option key={value} value={value}>
            {value}×
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={onExport}
        disabled={total === 0}
        className="h-9 rounded-md border border-line px-3 text-sm font-medium hover:bg-mist disabled:opacity-50"
      >
        Export video
      </button>
    </section>
  );
}
