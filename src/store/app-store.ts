import { create } from "zustand";
import { useDetailsStore } from "./details-store";
import { useIssueStore } from "./issue-store";
import { isIssueFile } from "../issues/issue-file";
import { fetchDemoModel } from "../demo";
import { loadIfc } from "../ifc/client";
import type { Category, LoadProgress, ParsedModel } from "../ifc/types";
import { matchProgress, type MatchResult } from "../progress/match";
import { decodeText, parseProgress } from "../progress/parse-progress";
import { advance } from "../timeline/playback";
import type { BuildOrder } from "../timeline/schedule";
import type { ViewFilter } from "../viewer/visibility";

export interface LoadedModel {
  fileName: string;
  fileSize: number;
  data: ParsedModel;
  isDemo: boolean;
}

export interface LoadedStatus extends MatchResult {
  fileName: string;
}

interface AppState extends ViewFilter {
  model: LoadedModel | null;
  /** Set while a file is being read. */
  loading: {
    fileName: string;
    progress: LoadProgress | null;
    downloading: boolean;
  } | null;
  error: string | null;
  /** Progress file applied to the model. */
  status: LoadedStatus | null;
  statusError: string | null;
  colorByStatus: boolean;
  /** Position in the build animation; 1 is the finished model. */
  progress: number;
  playing: boolean;
  /** True while a video is recorded; files cannot be opened then. */
  recording: boolean;
  speed: number;
  buildOrder: BuildOrder;
  openFile: (file: File) => Promise<void>;
  openDemo: () => Promise<void>;
  openProgress: (file: File) => Promise<void>;
  clearProgress: () => void;
  setColorByStatus: (colorByStatus: boolean) => void;
  cancelLoad: () => void;
  selectStorey: (storey: number | null) => void;
  setOthers: (others: ViewFilter["others"]) => void;
  toggleCategory: (category: Category) => void;
  togglePlay: () => void;
  /** Moves the playhead by elapsed time and stops at the end. */
  tick: (seconds: number) => void;
  seek: (progress: number) => void;
  setSpeed: (speed: number) => void;
  setRecording: (recording: boolean) => void;
  setBuildOrder: (buildOrder: BuildOrder) => void;
}

let activeLoad: AbortController | null = null;

/** Loads a model, replacing the current one only when it succeeds. */
async function load(
  name: string,
  getFile: (signal: AbortSignal) => Promise<File>,
  isDemo: boolean,
): Promise<void> {
  const set = useAppStore.setState;
  activeLoad?.abort();
  const { signal } = (activeLoad = new AbortController());
  const loading = { fileName: name, progress: null, downloading: isDemo };
  set({ loading, error: null, playing: false });
  try {
    const file = await getFile(signal);
    const data = await loadIfc(
      file,
      (progress) =>
        set({ loading: { fileName: name, progress, downloading: false } }),
      signal,
    );
    useDetailsStore.getState().openModel(file);
    useIssueStore
      .getState()
      .openModel({ projectId: data.projectId, fileName: file.name });
    set({
      model: { fileName: file.name, fileSize: file.size, data, isDemo },
      loading: null,
      storey: null,
      hiddenCategories: new Set(),
      status: null,
      statusError: null,
      progress: 1,
      playing: false,
    });
  } catch (error) {
    if (signal.aborted) return;
    set({
      loading: null,
      error: `"${name}" could not be opened. ${
        error instanceof Error ? error.message : String(error)
      }`,
    });
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  model: null,
  loading: null,
  error: null,
  storey: null,
  others: "ghost",
  hiddenCategories: new Set(),
  status: null,
  statusError: null,
  colorByStatus: true,
  progress: 1,
  playing: false,
  recording: false,
  speed: 1,
  buildOrder: "height",

  openFile: async (file) => {
    if (get().recording) return;
    if (!file.name.toLowerCase().endsWith(".ifc")) {
      get().cancelLoad();
      set({
        error: `"${file.name}" is not an .ifc file. Export the model as IFC and try again.`,
      });
      return;
    }
    await load(file.name, async () => file, false);
  },
  openDemo: () => load("Demo model", fetchDemoModel, true),
  openProgress: async (file) => {
    const { model, recording } = get();
    if (!model || recording) return;
    try {
      const text = decodeText(new Uint8Array(await file.arrayBuffer()));
      // Both kinds of file can be JSON and be dropped on the window.
      if (isIssueFile(text)) {
        useIssueStore.getState().importText(text, file.name);
        return;
      }
      const { elements, storeys } = model.data;
      const result = matchProgress(
        parseProgress(text, file.name),
        elements,
        storeys,
      );
      // Another model may have been opened while the file was read.
      if (get().model !== model) return;
      set({
        status: { fileName: file.name, ...result },
        statusError: null,
        colorByStatus: true,
      });
    } catch (error) {
      set({
        statusError: `"${file.name}" could not be read. ${
          error instanceof Error ? error.message : String(error)
        }`,
      });
    }
  },
  clearProgress: () => set({ status: null, statusError: null }),
  setColorByStatus: (colorByStatus) => set({ colorByStatus }),
  cancelLoad: () => {
    activeLoad?.abort();
    activeLoad = null;
    set({ loading: null });
  },
  selectStorey: (storey) => set({ storey }),
  setOthers: (others) => set({ others }),
  toggleCategory: (category) =>
    set(({ hiddenCategories }) => {
      const next = new Set(hiddenCategories);
      if (!next.delete(category)) next.add(category);
      return { hiddenCategories: next };
    }),
  togglePlay: () =>
    set(({ playing, progress }) => ({
      playing: !playing,
      progress: !playing && progress >= 1 ? 0 : progress,
    })),
  tick: (seconds) =>
    set((state) => {
      if (!state.playing) return state;
      const progress = advance(state.progress, seconds, state.speed);
      return { progress, playing: progress < 1 };
    }),
  seek: (progress) => set({ progress, playing: false }),
  setSpeed: (speed) => set({ speed }),
  setRecording: (recording) => set({ recording }),
  setBuildOrder: (buildOrder) => set({ buildOrder }),
}));
