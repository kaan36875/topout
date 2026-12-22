import { useRef } from "react";
import { downloadBlob } from "../download";
import type { Issue } from "../issues/issue";
import { serializeIssues } from "../issues/issue-file";
import { useIssueStore } from "../store/issue-store";

const LINK = "font-medium text-primer hover:text-primer-dark";

export function IssuePanel({ onOpen }: { onOpen: (issue: Issue) => void }) {
  const model = useIssueStore((s) => s.model);
  const issues = useIssueStore((s) => s.issues);
  const selectedId = useIssueStore((s) => s.selectedId);
  const showPins = useIssueStore((s) => s.showPins);
  const showResolved = useIssueStore((s) => s.showResolved);
  const error = useIssueStore((s) => s.error);
  const { importText, setShowPins, setShowResolved } =
    useIssueStore.getState();
  const inputRef = useRef<HTMLInputElement>(null);

  const open = issues.filter((issue) => issue.status === "open").length;
  const resolved = issues.length - open;
  const listed = issues.filter(
    (issue) => issue.status === "open" || showResolved,
  );

  const exportIssues = () => {
    if (!model) return;
    downloadBlob(
      new Blob([serializeIssues(model, issues)], { type: "application/json" }),
      `${model.fileName.replace(/\.ifc$/i, "")}-issues.json`,
    );
  };

  return (
    <section
      aria-label="Issues"
      className="border-t border-line px-4 py-3 text-sm"
    >
      <input
        ref={inputRef}
        type="file"
        accept=".json"
        className="hidden"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) importText(await file.text(), file.name);
        }}
      />
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-base font-semibold">Issues</h3>
        {issues.length > 0 && (
          <span className="text-steel">
            {open} open, {resolved} resolved
          </span>
        )}
      </div>

      {issues.length === 0 ? (
        <p className="mt-0.5 text-steel">
          Use Add issue in the 3D view to pin a note to the model. Issues are
          saved in this browser.
        </p>
      ) : (
        <>
          {listed.length > 0 && (
            <ul className="-mx-4 mt-1 max-h-44 overflow-y-auto">
              {listed.map((issue) => (
                <li key={issue.id}>
                  <button
                    type="button"
                    aria-pressed={issue.id === selectedId}
                    onClick={() => onOpen(issue)}
                    className="storey-row"
                  >
                    <span
                      className={`min-w-0 flex-1 truncate ${issue.status === "resolved" ? "text-steel line-through" : ""}`}
                      title={issue.title}
                    >
                      {issue.title}
                    </span>
                    <span className="max-w-24 shrink-0 truncate text-steel">
                      {issue.storey}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-2 space-y-1.5">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-primer"
                checked={showPins}
                onChange={(event) => setShowPins(event.target.checked)}
              />
              Show issues in the 3D view
            </label>
            {resolved > 0 && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 accent-primer"
                  checked={showResolved}
                  onChange={(event) => setShowResolved(event.target.checked)}
                />
                Include resolved issues
              </label>
            )}
          </div>
        </>
      )}
      <div className="mt-2 flex gap-4">
        {issues.length > 0 && (
          <button type="button" className={LINK} onClick={exportIssues}>
            Export issues
          </button>
        )}
        <button
          type="button"
          className={LINK}
          onClick={() => inputRef.current?.click()}
        >
          Import issues
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-primer-dark">
          {error}
        </p>
      )}
    </section>
  );
}
