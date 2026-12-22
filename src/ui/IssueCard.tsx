import { type ReactNode, useState } from "react";
import type { Issue } from "../issues/issue";
import { type IssueDraft, useIssueStore } from "../store/issue-store";

const FIELD =
  "mt-1 block w-full rounded-md border border-line px-2.5 py-1.5 text-base";
const BUTTON = "h-9 rounded-md px-3 text-sm font-medium";
const SECONDARY = `${BUTTON} border border-line hover:bg-mist`;
const PRIMARY = `${BUTTON} bg-primer text-white hover:bg-primer-dark disabled:opacity-50`;

/** Editor for the new or the selected issue. */
export function IssueCard() {
  const draft = useIssueStore((s) => s.draft);
  const issue = useIssueStore((s) =>
    s.issues.find(({ id }) => id === s.selectedId),
  );
  if (draft) return <NewIssue draft={draft} />;
  if (issue) return <ExistingIssue key={issue.id} issue={issue} />;
  return null;
}

function Card({
  place,
  onClose,
  children,
}: {
  place: IssueDraft;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <section
      aria-label="Issue"
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
      className="absolute top-15 left-3 z-10 max-h-[calc(100%-4.5rem)] w-72 overflow-y-auto max-w-[calc(100%-1.5rem)] rounded-md border border-line bg-white p-4 text-sm"
    >
      <p className="mb-3 text-steel">
        {[place.ifcType, place.storey].filter(Boolean).join(", ")}
      </p>
      {children}
    </section>
  );
}

function NewIssue({ draft }: { draft: IssueDraft }) {
  const { saveDraft, setDraft } = useIssueStore.getState();
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const cancel = () => setDraft(null);
  return (
    <Card place={draft} onClose={cancel}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (title.trim()) saveDraft(title.trim(), note.trim());
        }}
      >
        <label className="block font-medium">
          Title
          <input
            autoFocus
            className={FIELD}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <label className="mt-3 block font-medium">
          Note
          <textarea
            rows={4}
            className={`${FIELD} max-md:h-14`}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className={SECONDARY} onClick={cancel}>
            Cancel
          </button>
          <button type="submit" className={PRIMARY} disabled={!title.trim()}>
            Save issue
          </button>
        </div>
      </form>
    </Card>
  );
}

function ExistingIssue({ issue }: { issue: Issue }) {
  const { update, remove, select } = useIssueStore.getState();
  const [title, setTitle] = useState(issue.title);
  const [note, setNote] = useState(issue.note);
  const [confirming, setConfirming] = useState(false);
  const close = () => select(null);
  const resolved = issue.status === "resolved";

  // Edits are saved as they are typed; an issue always keeps a title.
  const editTitle = (value: string) => {
    setTitle(value);
    if (value.trim()) update(issue.id, { title: value.trim() });
  };
  const editNote = (value: string) => {
    setNote(value);
    update(issue.id, { note: value.trim() });
  };

  return (
    <Card place={issue} onClose={close}>
      <label className="block font-medium">
        Title
        <input
          className={FIELD}
          value={title}
          onChange={(event) => editTitle(event.target.value)}
          onBlur={() => {
            if (!title.trim()) setTitle(issue.title);
          }}
        />
      </label>
      <label className="mt-3 block font-medium">
        Note
        <textarea
          rows={4}
          className={`${FIELD} max-md:h-14`}
          value={note}
          onChange={(event) => editNote(event.target.value)}
        />
      </label>
      <p className="mt-2 text-steel">
        {resolved ? "Resolved" : "Open"}, added{" "}
        {new Date(issue.createdAt).toLocaleDateString("en", {
          dateStyle: "medium",
        })}
      </p>
      {confirming ? (
        <div className="mt-4 flex items-center justify-end gap-2">
          <span className="mr-auto">Delete this issue?</span>
          <button
            type="button"
            className={SECONDARY}
            onClick={() => setConfirming(false)}
          >
            Keep
          </button>
          <button
            type="button"
            className={PRIMARY}
            onClick={() => remove(issue.id)}
          >
            Delete
          </button>
        </div>
      ) : (
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            className="mr-auto font-medium text-primer hover:text-primer-dark"
            onClick={() => setConfirming(true)}
          >
            Delete
          </button>
          <button
            type="button"
            className={SECONDARY}
            onClick={() =>
              update(issue.id, { status: resolved ? "open" : "resolved" })
            }
          >
            {resolved ? "Reopen" : "Resolve"}
          </button>
          <button type="button" className={PRIMARY} onClick={close}>
            Done
          </button>
        </div>
      )}
    </Card>
  );
}
