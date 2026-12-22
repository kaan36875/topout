import { useEffect, useMemo, useState } from "react";
import type { DetailGroup, DetailRow } from "../ifc/details";
import { NO_DATA, normalize, STATUS_STYLES } from "../progress/status";
import { type LoadedModel, useAppStore } from "../store/app-store";
import { useDetailsStore } from "../store/details-store";
import { useIssueStore } from "../store/issue-store";
import { formatValue } from "./format";

const LINK = "font-medium text-primer hover:text-primer-dark";

/** Properties of the element that was clicked in the 3D view. */
export function DetailsPanel({ model }: { model: LoadedModel }) {
  const selection = useDetailsStore((s) => s.selection);
  const details = useDetailsStore((s) => s.details);
  const error = useDetailsStore((s) => s.error);
  const clear = useDetailsStore((s) => s.clear);
  const status = useAppStore((s) => s.status);
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const open = selection !== null;
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") clear();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open, clear]);

  const groups = useMemo(
    () => filterGroups(details?.groups ?? [], query),
    [details, query],
  );

  if (!selection) return null;
  const { elements, storeys } = model.data;
  const element = elements[selection.element];
  const storey = storeys[element.storey]?.name ?? "";
  const code = status?.statuses[selection.element] ?? NO_DATA;
  const statusLabel = STATUS_STYLES.find((s) => s.code === code)?.label;

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(element.globalId);
      setCopiedId(element.globalId);
    } catch {
      setCopiedId(null);
    }
  };

  const facts: [label: string, value: string | undefined][] = [
    ["Storey", storey],
    ["Status", status ? statusLabel : undefined],
    ["Type", details?.typeName],
    ["Predefined type", details?.predefinedType],
    ["Description", details?.description],
    ["Tag", details?.tag],
  ];

  return (
    <section
      aria-label="Element details"
      className="absolute top-15 right-3 bottom-3 z-10 flex w-80 max-w-[calc(100%-1.5rem)] flex-col rounded-md border border-line bg-white text-sm"
    >
      <div className="border-b border-line p-4">
        <div className="flex items-start gap-3">
          <h2 className="min-w-0 flex-1 text-base leading-snug font-semibold break-words">
            {element.name || element.ifcType}
          </h2>
          <button
            type="button"
            aria-label="Close details"
            onClick={clear}
            className="-m-1.5 rounded-md p-1.5 text-steel hover:bg-mist"
          >
            <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
              <path
                stroke="currentColor"
                strokeWidth="1.75"
                d="m3 3 10 10M13 3 3 13"
              />
            </svg>
          </button>
        </div>
        <p className="mt-0.5 text-steel">{element.ifcType}</p>
        <div className="mt-3 flex gap-4">
          <button
            type="button"
            className={LINK}
            onClick={() =>
              useIssueStore.getState().setDraft({
                point: selection.point,
                globalId: element.globalId,
                ifcType: element.ifcType,
                storey,
              })
            }
          >
            Add issue here
          </button>
          <button type="button" className={LINK} onClick={() => void copyId()}>
            {copiedId === element.globalId ? "GlobalId copied" : "Copy GlobalId"}
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <dl className="space-y-1.5">
          {facts.map(([label, value]) =>
            value ? <Row key={label} name={label} value={value} /> : null,
          )}
          {details && details.materials.length > 0 && (
            <Row name="Material" value={details.materials.join(", ")} />
          )}
          <Row name="GlobalId" value={element.globalId} />
        </dl>

        {error ? (
          <p role="alert" className="mt-4 text-primer-dark">
            {error}
          </p>
        ) : !details ? (
          <p role="status" className="mt-4 text-steel">
            Reading properties
          </p>
        ) : details.groups.length === 0 ? (
          <p className="mt-4 text-steel">
            The file has no further properties for this element.
          </p>
        ) : (
          <>
            <input
              type="search"
              aria-label="Search properties"
              placeholder="Search properties"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="mt-4 block h-9 w-full rounded-md border border-line px-2.5 text-base"
            />
            {groups.length === 0 && (
              <p className="mt-3 text-steel">No property matches.</p>
            )}
            {groups.map((group, i) => (
              <div key={`${group.name} ${i}`} className="mt-4">
                <h3 className="font-semibold break-words">
                  {group.name}
                  {group.source !== "element" && (
                    <span className="font-normal text-steel">
                      {" "}
                      (from {group.source})
                    </span>
                  )}
                </h3>
                <dl className="mt-1.5 space-y-1.5">
                  {group.rows.map((row, j) => (
                    <Row
                      key={`${row.name} ${j}`}
                      name={row.name}
                      value={formatValue(row.value, row.unit)}
                    />
                  ))}
                </dl>
              </div>
            ))}
          </>
        )}
      </div>
    </section>
  );
}

function Row({ name, value }: { name: string; value: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,7fr)_minmax(0,11fr)] gap-3">
      <dt className="break-words text-steel">{name}</dt>
      <dd className="min-w-0 break-words">{value}</dd>
    </div>
  );
}

/** Keeps groups whose name matches, and otherwise only the matching rows. */
function filterGroups(groups: DetailGroup[], query: string): DetailGroup[] {
  const wanted = normalize(query);
  if (!wanted) return groups;
  const matches = (text: string) => normalize(text).includes(wanted);
  const rowMatches = (row: DetailRow) =>
    matches(row.name) || matches(formatValue(row.value, row.unit));
  return groups
    .map((group) =>
      matches(group.name)
        ? group
        : { ...group, rows: group.rows.filter(rowMatches) },
    )
    .filter((group) => group.rows.length > 0);
}
