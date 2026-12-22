import type { Category, ModelElement, Storey } from "../ifc/types";

/** CSV with one row per storey and type in the model, status left empty. */
export function progressTemplate(
  elements: readonly Pick<ModelElement, "storey" | "category">[],
  storeys: readonly Pick<Storey, "name">[],
): string {
  const lines = ["storey,type,status"];
  storeys.forEach((storey, index) => {
    const categories = new Set<Category>();
    for (const element of elements) {
      if (element.storey === index) categories.add(element.category);
    }
    for (const category of [...categories].sort()) {
      lines.push(`${quote(storey.name)},${category},`);
    }
  });
  // The byte order mark makes Excel read the file as UTF-8.
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

function quote(text: string): string {
  return /[",;\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
