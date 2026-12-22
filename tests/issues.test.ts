import { beforeEach, describe, expect, it } from "vitest";
import {
  type Issue,
  type Point,
  toIfcPoint,
  toViewerPoint,
} from "../src/issues/issue";
import {
  isIssueFile,
  mergeIssues,
  parseIssues,
  serializeIssues,
} from "../src/issues/issue-file";
import { loadIssues, saveIssues } from "../src/issues/issue-storage";
import { useIssueStore } from "../src/store/issue-store";

const issue = (id: string, changes: Partial<Issue> = {}): Issue => ({
  id,
  title: `Issue ${id}`,
  note: "",
  status: "open",
  point: [1, 2, 3],
  globalId: "2O2Fr$t4X7Zf8NOew3FLOH",
  ifcType: "IfcBeam",
  storey: "L1",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...changes,
});
const model = { projectId: "P1", fileName: "a.ifc" };

class MemoryStorage implements Storage {
  full = false;
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  clear = () => this.items.clear();
  key = (i: number) => [...this.items.keys()][i] ?? null;
  getItem = (key: string) => this.items.get(key) ?? null;
  removeItem = (key: string) => void this.items.delete(key);
  setItem = (key: string, value: string) => {
    if (this.full) throw new Error("QuotaExceededError");
    this.items.set(key, value);
  };
}

it("converts between viewer and IFC coordinates", () => {
  const origin: Point = [100, 20, -50];
  // Viewer Y is IFC Z; viewer Z is IFC minus Y.
  expect(toIfcPoint([1, 2, 3], origin)).toEqual([101, 47, 22]);
  expect(toViewerPoint([101, 47, 22], origin)).toEqual([1, 2, 3]);
});

describe("issue files", () => {
  it("round-trip", () => {
    const text = serializeIssues(model, [issue("1")]);
    expect(isIssueFile(text)).toBe(true);
    expect(parseIssues(text, "P1")).toEqual([issue("1")]);
  });

  it("rejects other models, other JSON and damaged issues", () => {
    const text = serializeIssues(model, [issue("1")]);
    expect(() => parseIssues(text, "P2")).toThrow("another model");
    expect(() => parseIssues('{"A":"planned"}', "P1")).toThrow("not a Topout");
    const damaged = serializeIssues(model, [
      issue("1", { point: [1, 2] as unknown as Point }),
    ]);
    expect(() => parseIssues(damaged, "P1")).toThrow("damaged");
  });

  it("keeps the most recent edit when merging", () => {
    const newer = issue("1", {
      title: "Edited",
      updatedAt: "2026-02-01T00:00:00.000Z",
    });
    expect(mergeIssues([issue("1")], [newer, issue("2")])).toEqual([
      newer,
      issue("2"),
    ]);
    expect(mergeIssues([newer], [issue("1")])).toEqual([newer]);
  });
});

it("saves issues per model", () => {
  const storage = new MemoryStorage();
  saveIssues(storage, model, [issue("1")]);
  expect(loadIssues(storage, model)).toEqual([issue("1")]);
  expect(loadIssues(storage, { ...model, fileName: "b.ifc" })).toEqual([]);
  saveIssues(storage, model, []);
  expect(storage.length).toBe(0);
});

describe("issue store", () => {
  const storage = new MemoryStorage();
  const store = useIssueStore;
  beforeEach(() => {
    storage.full = false;
    storage.clear();
    globalThis.localStorage = storage;
    store.getState().openModel(model);
  });
  const add = () => {
    const { point, globalId, ifcType, storey } = issue("x");
    store.getState().setPlacing(true);
    store.getState().setDraft({ point, globalId, ifcType, storey });
    store.getState().saveDraft("Leak", "At the joint");
    return store.getState().issues[0].id;
  };

  it("adds, edits, restores and removes an issue", () => {
    const id = add();
    expect(store.getState()).toMatchObject({ placing: false, draft: null });
    store.getState().update(id, { status: "resolved" });
    store.getState().openModel(model);
    expect(store.getState().issues).toMatchObject([
      { id, title: "Leak", note: "At the joint", status: "resolved" },
    ]);
    store.getState().remove(id);
    store.getState().openModel(model);
    expect(store.getState().issues).toEqual([]);
  });

  it("keeps an issue on screen and warns when saving fails", () => {
    storage.full = true;
    add();
    expect(store.getState().issues).toHaveLength(1);
    expect(store.getState().error).toContain("could not save");
  });
});
