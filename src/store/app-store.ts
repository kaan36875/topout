import { create } from "zustand";
import { loadIfc } from "../ifc/client";
import type { LoadProgress, ParsedModel } from "../ifc/types";
import type { ViewFilter } from "../viewer/visibility";

export interface LoadedModel {
  fileName: string;
  fileSize: number;
  data: ParsedModel;
}

interface AppState extends ViewFilter {
  model: LoadedModel | null;
  /** Set while a file is being read. */
  loading: { fileName: string; progress: LoadProgress | null } | null;
  error: string | null;
  openFile: (file: File) => Promise<void>;
  cancelLoad: () => void;
  selectStorey: (storey: number | null) => void;
  setOthers: (others: ViewFilter["others"]) => void;
}

let activeLoad: AbortController | null = null;

export const useAppStore = create<AppState>((set) => ({
  model: null,
  loading: null,
  error: null,
  storey: null,
  others: "ghost",

  openFile: async (file) => {
    activeLoad?.abort();
    if (!file.name.toLowerCase().endsWith(".ifc")) {
      activeLoad = null;
      set({
        loading: null,
        error: `"${file.name}" is not an .ifc file. Export the model as IFC and try again.`,
      });
      return;
    }
    const load = new AbortController();
    activeLoad = load;
    set({ loading: { fileName: file.name, progress: null }, error: null });
    try {
      const data = await loadIfc(
        file,
        (progress) => set({ loading: { fileName: file.name, progress } }),
        load.signal,
      );
      set({
        model: { fileName: file.name, fileSize: file.size, data },
        loading: null,
        storey: null,
      });
    } catch (error) {
      if (load.signal.aborted) return;
      set({
        loading: null,
        error: `"${file.name}" could not be opened. ${
          error instanceof Error ? error.message : String(error)
        }`,
      });
    }
  },
  cancelLoad: () => {
    activeLoad?.abort();
    activeLoad = null;
    set({ loading: null });
  },
  selectStorey: (storey) => set({ storey }),
  setOthers: (others) => set({ others }),
}));
