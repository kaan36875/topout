import type { Category } from "./types";

const BY_TYPE: Record<string, Category> = {
  ifccolumn: "column",
  ifccolumnstandardcase: "column",
  ifcbeam: "beam",
  ifcbeamstandardcase: "beam",
  ifcslab: "slab",
  ifcslabstandardcase: "slab",
  ifcslabelementedcase: "slab",
  ifcwall: "wall",
  ifcwallstandardcase: "wall",
  ifcwallelementedcase: "wall",
  ifcfooting: "foundation",
  ifcpile: "foundation",
  ifcdeepfoundation: "foundation",
  ifccaissonfoundation: "foundation",
  ifcreinforcingbar: "rebar",
  ifcreinforcingmesh: "rebar",
};

/**
 * Maps an IFC class to a filter category. Foundation slabs are commonly
 * exported as IfcSlab with PredefinedType BASESLAB, so that is checked too.
 */
export function categorize(ifcType: string, predefinedType?: string): Category {
  const category = BY_TYPE[ifcType.toLowerCase()] ?? "other";
  if (category === "slab" && predefinedType?.toUpperCase() === "BASESLAB") {
    return "foundation";
  }
  return category;
}
