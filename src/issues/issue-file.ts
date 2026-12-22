import type { Issue, Point } from "./issue";

const FORMAT = "topout-issues";
const VERSION = 1;

/** Identifies the model that issues belong to. */
export interface IssueModel {
  /** GlobalId of the IfcProject; empty if the file has none. */
  projectId: string;
  fileName: string;
}

export function serializeIssues(model: IssueModel, issues: Issue[]): string {
  return JSON.stringify(
    { format: FORMAT, version: VERSION, model, issues },
    null,
    2,
  );
}

/** Tells an issue file from a progress file, which can be JSON as well. */
export function isIssueFile(text: string): boolean {
  try {
    const data: unknown = JSON.parse(text);
    return isRecord(data) && data.format === FORMAT;
  } catch {
    return false;
  }
}

export function parseIssues(text: string, projectId: string): Issue[] {
  if (!isIssueFile(text)) throw new Error("This is not a Topout issue file.");
  const data = JSON.parse(text) as Record<string, unknown>;
  if (data.version !== VERSION) {
    throw new Error("The file was made by a newer version of this app.");
  }
  const source = isRecord(data.model) ? data.model.projectId : undefined;
  if (source !== projectId) {
    throw new Error("These issues belong to another model.");
  }
  if (!Array.isArray(data.issues) || !data.issues.every(isIssue)) {
    throw new Error("The file is damaged.");
  }
  return data.issues;
}

/** Combines two lists; for the same issue the most recent edit wins. */
export function mergeIssues(current: Issue[], incoming: Issue[]): Issue[] {
  const byId = new Map(current.map((issue) => [issue.id, issue]));
  for (const issue of incoming) {
    const known = byId.get(issue.id);
    if (!known || Date.parse(issue.updatedAt) > Date.parse(known.updatedAt)) {
      byId.set(issue.id, issue);
    }
  }
  return [...byId.values()].sort(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const TEXT_FIELDS = [
  "id",
  "title",
  "note",
  "globalId",
  "ifcType",
  "storey",
] as const satisfies (keyof Issue)[];

function isIssue(value: unknown): value is Issue {
  return (
    isRecord(value) &&
    TEXT_FIELDS.every((field) => typeof value[field] === "string") &&
    (value.status === "open" || value.status === "resolved") &&
    isPoint(value.point) &&
    isDate(value.createdAt) &&
    isDate(value.updatedAt)
  );
}

function isPoint(value: unknown): value is Point {
  return (
    Array.isArray(value) && value.length === 3 && value.every(Number.isFinite)
  );
}

function isDate(value: unknown): boolean {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}
