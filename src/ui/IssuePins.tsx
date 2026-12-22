import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { type Issue, type Point, toViewerPoint } from "../issues/issue";
import { useIssueStore } from "../store/issue-store";
import type { Viewer } from "../viewer/Viewer";

/** Pause between occlusion checks while the view keeps changing. */
const CHECK_INTERVAL_MS = 120;

interface Pin {
  id: string;
  point: Point;
  issue: Issue | null;
}

interface Props {
  viewer: Viewer;
  origin: Point;
}

/** HTML pins over the 3D view: constant size and visible through walls. */
export function IssuePins({ viewer, origin }: Props) {
  const issues = useIssueStore((s) => s.issues);
  const draft = useIssueStore((s) => s.draft);
  const selectedId = useIssueStore((s) => s.selectedId);
  const showPins = useIssueStore((s) => s.showPins);
  const showResolved = useIssueStore((s) => s.showResolved);
  const placing = useIssueStore((s) => s.placing);
  const select = useIssueStore((s) => s.select);
  const buttons = useRef(new Map<string, HTMLButtonElement>());

  const pins = useMemo(() => {
    const pins: Pin[] = [];
    if (showPins) {
      for (const issue of issues) {
        const visible =
          issue.status === "open" || showResolved || issue.id === selectedId;
        if (!visible) continue;
        const point = toViewerPoint(issue.point, origin);
        pins.push({ id: issue.id, point, issue });
      }
    }
    if (draft) {
      const point = toViewerPoint(draft.point, origin);
      pins.push({ id: "draft", point, issue: null });
    }
    return pins;
  }, [issues, draft, showPins, showResolved, selectedId, origin]);

  useLayoutEffect(() => {
    let timer = 0;
    let changed = false;
    const checkOcclusion = (index: number) => {
      const pin = pins[index];
      if (!pin) {
        timer = 0;
        if (changed) scheduleCheck();
        return;
      }
      const button = buttons.current.get(pin.id);
      if (button) button.dataset.behind = String(viewer.isBehind(pin.point));
      // One pin per task keeps large models responsive.
      timer = window.setTimeout(checkOcclusion, 0, index + 1);
    };
    const scheduleCheck = () => {
      changed = timer !== 0;
      if (timer === 0) {
        timer = window.setTimeout(checkOcclusion, CHECK_INTERVAL_MS, 0);
      }
    };
    const place = () => {
      for (const { id, point } of pins) {
        const button = buttons.current.get(id);
        if (!button) continue;
        const position = viewer.project(point);
        button.style.visibility = position ? "visible" : "hidden";
        if (!position) continue;
        button.style.transform = `translate(${position.x}px, ${position.y}px)`;
        // Nearer pins on top; depth is 0 at the camera and 1 far away.
        button.style.zIndex = String(Math.round((1 - position.depth) * 1e6));
      }
      if (pins.length > 0) scheduleCheck();
    };
    place();
    const unsubscribe = viewer.onRender(place);
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, [viewer, pins]);

  // A listener React attaches would be passive and could not stop scrolling.
  const layerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const layer = layerRef.current!;
    const forward = (event: WheelEvent) => {
      event.preventDefault();
      viewer.canvas.dispatchEvent(new WheelEvent(event.type, event));
    };
    layer.addEventListener("wheel", forward, { passive: false });
    return () => layer.removeEventListener("wheel", forward);
  }, [viewer]);

  return (
    <div
      ref={layerRef}
      className="pointer-events-none absolute inset-0 isolate overflow-hidden"
    >
      {pins.map(({ id, issue }) => (
        <button
          key={id}
          ref={(element) => {
            if (element) buttons.current.set(id, element);
            else buttons.current.delete(id);
          }}
          type="button"
          title={issue?.title}
          aria-label={issue ? `Issue: ${issue.title}` : "New issue"}
          aria-pressed={issue === null || id === selectedId}
          disabled={placing || issue === null}
          onClick={() => select(id === selectedId ? null : id)}
          className="issue-pin"
        >
          <PinIcon resolved={issue?.status === "resolved"} />
        </button>
      ))}
    </div>
  );
}

function PinIcon({ resolved }: { resolved: boolean }) {
  return (
    <svg
      viewBox="0 0 28 36"
      className={resolved ? "text-steel" : "text-primer"}
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        stroke="#fff"
        strokeWidth="2"
        d="M14 34.5C14 34.5 26 21.6 26 13.6A12 12 0 0 0 2 13.6C2 21.6 14 34.5 14 34.5Z"
      />
      {resolved ? (
        <path
          fill="none"
          stroke="#fff"
          strokeWidth="2.5"
          d="m8.5 14 4 4 7-8"
        />
      ) : (
        <circle cx="14" cy="13.5" r="4.5" fill="#fff" />
      )}
    </svg>
  );
}
