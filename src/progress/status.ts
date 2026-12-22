export type Status = "planned" | "modelled" | "completed";

/** Element status codes as stored per element. */
export const NO_DATA = 0;
export const STATUS_CODES: Record<Status, number> = {
  planned: 1,
  modelled: 2,
  completed: 3,
};

export interface StatusStyle {
  code: number;
  label: string;
  color: string;
}

/**
 * Most to least advanced, the order bars are stacked in. The colours were
 * checked for colour-blind separation; keep numbers next to them, because
 * the amber has little contrast on white.
 */
export const STATUS_STYLES: StatusStyle[] = [
  { code: STATUS_CODES.completed, label: "Completed", color: "#2e8b57" },
  { code: STATUS_CODES.modelled, label: "Modelled", color: "#3b7dd8" },
  { code: STATUS_CODES.planned, label: "Planned", color: "#e0a526" },
  { code: NO_DATA, label: "No data", color: "#c5ccd3" },
];

/** Lower case without accents, so "Tamamlandı" and "TAMAMLANDI" match. */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("ı", "i")
    .replace(/[\s_-]+/g, " ")
    .trim();
}

const STATUS_NAMES: Record<string, Status> = {
  planned: "planned",
  planlandi: "planned",
  modelled: "modelled",
  modeled: "modelled",
  modellendi: "modelled",
  completed: "completed",
  complete: "completed",
  done: "completed",
  built: "completed",
  tamamlandi: "completed",
};

export function parseStatus(text: string): Status | null {
  return STATUS_NAMES[normalize(text)] ?? null;
}
