import {
  type MouseEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { toIfcPoint } from "../issues/issue";
import { useAppStore } from "../store/app-store";
import { useDetailsStore } from "../store/details-store";
import { useIssueStore } from "../store/issue-store";
import { combinedBounds } from "../viewer/bounds";
import { Viewer, type ViewPreset } from "../viewer/Viewer";
import type { Frame } from "../viewer/visibility";
import { DetailsPanel } from "./DetailsPanel";
import { IssueCard } from "./IssueCard";
import { IssuePins } from "./IssuePins";

const PRESETS: { id: ViewPreset; label: string }[] = [
  { id: "iso", label: "Isometric" },
  { id: "front", label: "Front" },
  { id: "top", label: "Top" },
];

const BUTTON =
  "h-9 px-3 text-sm font-medium max-md:px-2 hover:bg-mist disabled:text-steel/50 disabled:hover:bg-transparent";

/** Moving further than this, in pixels, is a camera drag and not a click. */
const CLICK_TOLERANCE = 4;

interface Props {
  viewerRef: RefObject<Viewer | null>;
  /** What to draw at a point of the build animation. */
  frameFor: (progress: number) => Frame;
}

export function ViewerCanvas({ viewerRef, frameFor }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const model = useAppStore((s) => s.model);
  const storey = useAppStore((s) => s.storey);
  const progress = useAppStore((s) => s.progress);
  const recording = useAppStore((s) => s.recording);
  const placing = useIssueStore((s) => s.placing);
  const { setPlacing, setDraft } = useIssueStore.getState();
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [missed, setMissed] = useState(false);
  const pressedAt = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const viewer = new Viewer(containerRef.current!);
    viewerRef.current = viewer;
    setViewer(viewer);
    return () => {
      viewer.dispose();
      viewerRef.current = null;
      setViewer(null);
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
    viewerRef.current?.show(frameFor(progress));
  }, [viewerRef, model, frameFor, progress]);

  useEffect(() => {
    if (!placing) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPlacing(false);
    };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [placing, setPlacing]);

  const onModelClick = (event: MouseEvent) => {
    if (!model || !viewer) return;
    // A stray click must not throw away an issue that is being written.
    if (useIssueStore.getState().draft) return;
    const { x, y } = pressedAt.current;
    const moved = Math.hypot(event.clientX - x, event.clientY - y);
    if (moved > CLICK_TOLERANCE) return;
    const hit = viewer.pick(event.clientX, event.clientY);
    if (!hit) {
      if (placing) setMissed(true);
      else useDetailsStore.getState().clear();
      return;
    }
    const { elements, storeys, origin } = model.data;
    const element = elements[hit.element];
    const point = toIfcPoint(hit.point.toArray(), origin);
    if (!placing) {
      const selection = { element: hit.element, point };
      void useDetailsStore.getState().select(selection, element.expressId);
      return;
    }
    setDraft({
      point,
      globalId: element.globalId,
      ifcType: element.ifcType,
      storey: storeys[element.storey]?.name ?? "",
    });
  };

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
        className={`absolute inset-0 overflow-hidden ${placing ? "cursor-crosshair" : ""}`}
        role="img"
        aria-label="3D model view"
        onPointerDown={(event) => {
          pressedAt.current = { x: event.clientX, y: event.clientY };
        }}
        onClick={onModelClick}
      />
      {viewer && model && !recording && (
        <IssuePins viewer={viewer} origin={model.data.origin} />
      )}
      <button
        type="button"
        aria-pressed={placing}
        onClick={() => {
          setMissed(false);
          setPlacing(!placing);
        }}
        className={`absolute top-3 left-3 h-9.5 rounded-md border px-3 text-sm font-medium max-md:px-2 ${
          placing
            ? "border-primer bg-primer text-white hover:bg-primer-dark"
            : "border-line bg-white hover:bg-mist"
        }`}
      >
        {placing ? "Cancel" : "Add issue"}
      </button>
      {placing && (
        <p
          role="status"
          className="pointer-events-none absolute top-15 left-3 rounded-md bg-ink px-3 py-2 text-sm text-white"
        >
          {missed
            ? "Nothing there. Click a point on the model."
            : "Click a point on the model."}
        </p>
      )}
      <IssueCard />
      {model && <DetailsPanel model={model} />}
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
