import { useMemo } from "react";
import type { Category, ModelElement } from "../ifc/types";
import { useAppStore } from "../store/app-store";

const TYPES: { id: Category; label: string }[] = [
  { id: "column", label: "Columns" },
  { id: "beam", label: "Beams" },
  { id: "slab", label: "Slabs" },
  { id: "wall", label: "Walls" },
  { id: "foundation", label: "Foundations" },
  { id: "rebar", label: "Rebar" },
  { id: "other", label: "Other" },
];

export function TypeFilter({ elements }: { elements: ModelElement[] }) {
  const hidden = useAppStore((s) => s.hiddenCategories);
  const toggle = useAppStore((s) => s.toggleCategory);
  const counts = useMemo(() => {
    const counts = new Map<Category, number>();
    for (const { category } of elements) {
      counts.set(category, (counts.get(category) ?? 0) + 1);
    }
    return counts;
  }, [elements]);

  return (
    <fieldset className="border-t border-line px-4 pt-3 pb-3">
      <legend className="sr-only">Element types</legend>
      <div className="grid grid-cols-2 gap-x-5 gap-y-1.5 text-sm">
        {TYPES.map(({ id, label }) => {
          const count = counts.get(id) ?? 0;
          return (
            <label
              key={id}
              className={`flex items-center gap-2 ${count === 0 ? "text-steel/60" : ""}`}
            >
              <input
                type="checkbox"
                className="size-4 accent-primer"
                checked={count > 0 && !hidden.has(id)}
                disabled={count === 0}
                onChange={() => toggle(id)}
              />
              <span className="flex-1 truncate">{label}</span>
              <span className="font-numeric tabular-nums text-steel">
                {count.toLocaleString("en")}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
