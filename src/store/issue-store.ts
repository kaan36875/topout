import { create } from "zustand";
import type { Issue } from "../issues/issue";
import {
  type IssueModel,
  mergeIssues,
  parseIssues,
} from "../issues/issue-file";
import { loadIssues, saveIssues } from "../issues/issue-storage";

/** A pin that was placed but not saved yet. */
export type IssueDraft = Pick<
  Issue,
  "point" | "globalId" | "ifcType" | "storey"
>;

interface IssueState {
  model: IssueModel | null;
  issues: Issue[];
  /** True while the next click on the model places a pin. */
  placing: boolean;
  draft: IssueDraft | null;
  selectedId: string | null;
  showPins: boolean;
  showResolved: boolean;
  error: string | null;
  /** Switches to a model and restores its saved issues. */
  openModel: (model: IssueModel) => void;
  setPlacing: (placing: boolean) => void;
  setDraft: (draft: IssueDraft | null) => void;
  saveDraft: (title: string, note: string) => void;
  update: (
    id: string,
    changes: Partial<Pick<Issue, "title" | "note" | "status">>,
  ) => void;
  remove: (id: string) => void;
  select: (id: string | null) => void;
  setShowPins: (showPins: boolean) => void;
  setShowResolved: (showResolved: boolean) => void;
  importText: (text: string, fileName: string) => void;
}

export const useIssueStore = create<IssueState>((set, get) => {
  /** Shows the change even if it cannot be saved, and says so. */
  const commit = (issues: Issue[]) => {
    const { model } = get();
    let error: string | null = null;
    try {
      if (model) saveIssues(localStorage, model, issues);
    } catch {
      error =
        "The browser could not save the issues. Export them before you close this tab.";
    }
    set({ issues, error });
  };

  return {
    model: null,
    issues: [],
    placing: false,
    draft: null,
    selectedId: null,
    showPins: true,
    showResolved: false,
    error: null,

    openModel: (model) => {
      let issues: Issue[] = [];
      let error: string | null = null;
      try {
        issues = loadIssues(localStorage, model);
      } catch {
        error = "The issues saved for this model could not be read.";
      }
      set({
        model,
        issues,
        error,
        placing: false,
        draft: null,
        selectedId: null,
      });
    },
    setPlacing: (placing) =>
      set(
        placing
          ? { placing, draft: null, selectedId: null, showPins: true }
          : { placing },
      ),
    setDraft: (draft) => set({ draft, placing: false }),
    saveDraft: (title, note) => {
      const { draft, issues } = get();
      if (!draft) return;
      const now = new Date().toISOString();
      const issue: Issue = {
        ...draft,
        id: crypto.randomUUID(),
        title,
        note,
        status: "open",
        createdAt: now,
        updatedAt: now,
      };
      set({ draft: null });
      commit([...issues, issue]);
    },
    update: (id, changes) =>
      commit(
        get().issues.map((issue) =>
          issue.id === id
            ? { ...issue, ...changes, updatedAt: new Date().toISOString() }
            : issue,
        ),
      ),
    remove: (id) => {
      set({ selectedId: null });
      commit(get().issues.filter((issue) => issue.id !== id));
    },
    select: (selectedId) => set({ selectedId, draft: null, placing: false }),
    setShowPins: (showPins) => set({ showPins, placing: false }),
    setShowResolved: (showResolved) => set({ showResolved }),
    importText: (text, fileName) => {
      const { model, issues } = get();
      if (!model) return;
      try {
        commit(mergeIssues(issues, parseIssues(text, model.projectId)));
      } catch (error) {
        set({
          error: `"${fileName}" could not be imported. ${
            error instanceof Error ? error.message : String(error)
          }`,
        });
      }
    },
  };
});
