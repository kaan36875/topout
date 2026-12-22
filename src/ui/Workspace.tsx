import { useCallback, useMemo, useRef, useState } from "react";
import { toViewerPoint } from "../issues/issue";
import { summarize } from "../progress/summary";
import { type LoadedModel, useAppStore } from "../store/app-store";
import { useDetailsStore } from "../store/details-store";
import { useIssueStore } from "../store/issue-store";
import { buildSchedule } from "../timeline/schedule";
import { frameAt, resolveVisibility, SOLID } from "../viewer/visibility";
import type { Viewer } from "../viewer/Viewer";
import { ExportDialog } from "./ExportDialog";
import { StoreyPanel } from "./StoreyPanel";
import { TimelineBar } from "./TimelineBar";
import { ViewerCanvas } from "./ViewerCanvas";

export default function Workspace({ model }: { model: LoadedModel }) {
  const storey = useAppStore((s) => s.storey);
  const others = useAppStore((s) => s.others);
  const hiddenCategories = useAppStore((s) => s.hiddenCategories);
  const buildOrder = useAppStore((s) => s.buildOrder);
  const status = useAppStore((s) => s.status);
  const colorByStatus = useAppStore((s) => s.colorByStatus);
  const { elements, bounds, storeys } = model.data;
  const viewerRef = useRef<Viewer | null>(null);
  const [exporting, setExporting] = useState(false);

  const filtered = useMemo(
    () => resolveVisibility(elements, { storey, others, hiddenCategories }),
    [elements, storey, others, hiddenCategories],
  );
  // Only what the filters leave solid is built, so there are no idle gaps.
  const schedule = useMemo(
    () =>
      buildSchedule(elements, bounds, buildOrder, (i) => filtered[i] === SOLID),
    [elements, bounds, buildOrder, filtered],
  );
  const selected = useDetailsStore((s) => s.selection?.element ?? null);
  const statuses = colorByStatus ? (status?.statuses ?? null) : null;
  const frameFor = useCallback(
    (progress: number) =>
      frameAt(filtered, schedule, progress, statuses, selected),
    [filtered, schedule, statuses, selected],
  );
  const summary = useMemo(
    () => status && summarize(elements, status.statuses, storeys.length),
    [elements, storeys, status],
  );

  return (
    <div className="grid min-h-0 max-md:grid-cols-[minmax(0,1fr)] max-md:grid-rows-[minmax(0,1fr)_35%] md:grid-cols-[19rem_minmax(0,1fr)]">
      <div className="contents max-md:[&>aside]:order-2">
        <StoreyPanel
          model={model}
          summary={summary}
          onOpenIssue={(issue) => {
            const { select, setShowPins } = useIssueStore.getState();
            setShowPins(true);
            select(issue.id);
            viewerRef.current?.lookAtPoint(
              toViewerPoint(issue.point, model.data.origin),
            );
          }}
        />
      </div>
      <div className="grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_auto]">
        <ViewerCanvas viewerRef={viewerRef} frameFor={frameFor} />
        <TimelineBar
          model={model}
          schedule={schedule}
          onExport={() => {
            const { seek, progress } = useAppStore.getState();
            seek(progress);
            // The selection colour does not belong in the video.
            useDetailsStore.getState().clear();
            setExporting(true);
          }}
        />
      </div>
      {exporting && (
        <ExportDialog
          viewerRef={viewerRef}
          fileName={model.fileName}
          frameFor={frameFor}
          onClose={() => setExporting(false)}
        />
      )}
    </div>
  );
}
