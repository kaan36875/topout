import type { Issue } from "./issue";
import {
  type IssueModel,
  parseIssues,
  serializeIssues,
} from "./issue-file";

/**
 * The file name is part of the key because discipline models of one building
 * often share a project GlobalId.
 */
const keyFor = ({ projectId, fileName }: IssueModel) =>
  `topout:issues:${projectId}:${fileName}`;

/** Issues saved for a model. Throws if they exist but cannot be read. */
export function loadIssues(storage: Storage, model: IssueModel): Issue[] {
  const text = storage.getItem(keyFor(model));
  return text === null ? [] : parseIssues(text, model.projectId);
}

/** Throws if the browser refuses, for example because storage is full. */
export function saveIssues(
  storage: Storage,
  model: IssueModel,
  issues: Issue[],
): void {
  if (issues.length === 0) storage.removeItem(keyFor(model));
  else storage.setItem(keyFor(model), serializeIssues(model, issues));
}
