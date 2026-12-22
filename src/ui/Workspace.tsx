import { useMemo } from "react";
import { type LoadedModel, useAppStore } from "../store/app-store";
import { buildSchedule } from "../timeline/schedule";
import { resolveVisibility, SOLID } from "../viewer/visibility";
import { StoreyPanel } from "./StoreyPanel";
import { TimelineBar } from "./TimelineBar";
import { ViewerCanvas } from "./ViewerCanvas";

export function Workspace({ model }: { model: LoadedModel }) {
  const storey = useAppStore((s) => s.storey);
  const others = useAppStore((s) => s.others);
  const hiddenCategories = useAppStore((s) => s.hiddenCategories);
  const buildOrder = useAppStore((s) => s.buildOrder);
  const { elements, bounds } = model.data;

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

  return (
    <div className="grid min-h-0 max-md:grid-cols-[minmax(0,1fr)] max-md:grid-rows-[minmax(0,1fr)_35%] md:grid-cols-[19rem_minmax(0,1fr)]">
      <div className="contents max-md:[&>aside]:order-2">
        <StoreyPanel model={model} />
      </div>
      <div className="grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_auto]">
        <ViewerCanvas filtered={filtered} schedule={schedule} />
        <TimelineBar model={model} schedule={schedule} />
      </div>
    </div>
  );
}
