import { create } from "zustand";
import type { ElementDetails } from "../ifc/details";
import { DetailsSession } from "../ifc/details-session";
import type { Point } from "../issues/issue";
import { useIssueStore } from "./issue-store";

export interface Selection {
  /** Index into the model's elements. */
  element: number;
  /** Clicked point in IFC coordinates. */
  point: Point;
}

interface DetailsState {
  selection: Selection | null;
  details: ElementDetails | null;
  error: string | null;
  /** Prepares lookups in a newly opened file. */
  openModel: (file: File) => void;
  select: (selection: Selection, expressId: number) => Promise<void>;
  clear: () => void;
}

let session: DetailsSession | null = null;

export const useDetailsStore = create<DetailsState>((set, get) => ({
  selection: null,
  details: null,
  error: null,

  openModel: (file) => {
    session?.close();
    session = new DetailsSession(file);
    get().clear();
  },
  select: async (selection, expressId) => {
    useIssueStore.getState().select(null);
    set({ selection, details: null, error: null });
    try {
      const details = await session!.read(expressId);
      if (get().selection === selection) set({ details });
    } catch (error) {
      if (get().selection !== selection) return;
      const reason = error instanceof Error ? error.message : String(error);
      set({
        error: `The properties could not be read. ${reason} If the file was moved or changed, open it again.`,
      });
    }
  },
  clear: () => set({ selection: null, details: null, error: null }),
}));

// The issue card and the details panel are not shown at the same time.
useIssueStore.subscribe(({ placing, draft, selectedId }) => {
  if (!placing && !draft && !selectedId) return;
  if (useDetailsStore.getState().selection) useDetailsStore.getState().clear();
});
