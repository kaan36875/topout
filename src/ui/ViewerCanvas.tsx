import { type RefObject, useEffect, useRef } from "react";
import type { Schedule } from "../timeline/schedule";
import { useAppStore } from "../store/app-store";
import { combinedBounds } from "../viewer/bounds";
import { Viewer, type ViewPreset } from "../viewer/Viewer";
import { frameAt } from "../viewer/visibility";

const PRESETS: { id: ViewPreset; label: string }[] = [
  { id: "iso", label: "Isometric" },
  { id: "front", label: "Front" },
  { id: "top", label: "Top" },
];

const BUTTON =
  "h-9 px-3 text-sm font-medium max-md:px-2 hover:bg-mist disabled:text-steel/50 disabled:hover:bg-transparent";

interface Props {
  viewerRef: RefObject<Viewer | null>;
  /** Element states after the storey and type filters. */
  filtered: Uint8Array;
  schedule: Schedule;
}

export function ViewerCanvas({ viewerRef, filtered, schedule }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const model = useAppStore((s) => s.model);
  const storey = useAppStore((s) => s.storey);
  const progress = useAppStore((s) => s.progress);

  useEffect(() => {
    const viewer = new Viewer(containerRef.current!);
    viewerRef.current = viewer;
    return () => {
      viewer.dispose();
      viewerRef.current = null;
    };
  }, [viewerRef]);

  useEffect(() => {
    if (!model) return;
    const { elements, bounds } = model.data;
    const total = combinedBounds(elements, bounds, null);
    if (total) viewerRef.current?.setModel(model.data, total);
  }, [viewerRef, model]);

  useEffect(() => {
    if (!model) return;
    viewerRef.current?.show(frameAt(filtered, schedule, progress));
  }, [viewerRef, model, filtered, schedule, progress]);

  const frame = (target: number | null, preset?: ViewPreset) => {
    if (!model) return;
    const bounds = combinedBounds(
      model.data.elements,
      model.data.bounds,
      target,
    );
    if (bounds) viewerRef.current?.lookAt(bounds, preset);
  };

  return (
    <div className="relative h-full min-h-0 min-w-0">
      <div
        ref={containerRef}
        className="absolute inset-0 overflow-hidden"
        role="img"
        aria-label="3D model view"
      />
      <div
        role="toolbar"
        aria-label="Camera"
        className="absolute top-3 right-3 flex divide-x divide-line overflow-hidden rounded-md border border-line bg-white"
      >
        {PRESETS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className={BUTTON}
            onClick={() => frame(null, id)}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          className={BUTTON}
          disabled={storey === null}
          onClick={() => frame(storey)}
        >
          Focus storey
        </button>
      </div>
    </div>
  );
}
