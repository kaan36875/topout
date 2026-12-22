import * as WebIFC from "web-ifc";
import { unitSymbol, type RawUnit } from "./units";

export interface DetailRow {
  name: string;
  /** Null when the file states that the value is unknown or leaves it out. */
  value: string | number | boolean | null;
  /** Unit symbol for numbers, or an empty string. */
  unit: string;
}

export interface DetailGroup {
  name: string;
  /**
   * Where the group is defined: on the element, on its type, or on the whole
   * it is a part of, such as the roof of a roof slab.
   */
  source: "element" | "type" | "assembly";
  rows: DetailRow[];
}

export interface ElementDetails {
  description: string;
  tag: string;
  predefinedType: string;
  typeName: string;
  materials: string[];
  groups: DetailGroup[];
}

/** Which definitions apply to an element, as express ids. */
interface Links {
  propertySets: number[];
  types: number[];
  materials: number[];
  /** The assemblies this element is a part of. */
  assemblies: number[];
}

/** A web-ifc line: attributes are wrapped values, handles or lists. */
type Line = Record<string, unknown> & { type: number; expressID: number };
interface Wrapped {
  type: number;
  value?: unknown;
  /** IFC type of a value, such as IFCLENGTHMEASURE. */
  name?: string;
}

const SPATIAL = new Set<number>([
  WebIFC.IFCPROJECT,
  WebIFC.IFCSITE,
  WebIFC.IFCBUILDING,
  WebIFC.IFCBUILDINGSTOREY,
  WebIFC.IFCSPACE,
]);

const HANDLE = 5;
/** Guards against files whose property references form a loop. */
const MAX_DEPTH = 6;

/** Measure types whose unit comes from the project, by unit type. */
const MEASURE_UNITS: Record<string, string> = {
  IFCLENGTHMEASURE: "LENGTHUNIT",
  IFCPOSITIVELENGTHMEASURE: "LENGTHUNIT",
  IFCNONNEGATIVELENGTHMEASURE: "LENGTHUNIT",
  IFCAREAMEASURE: "AREAUNIT",
  IFCVOLUMEMEASURE: "VOLUMEUNIT",
  IFCMASSMEASURE: "MASSUNIT",
  IFCTIMEMEASURE: "TIMEUNIT",
  IFCPLANEANGLEMEASURE: "PLANEANGLEUNIT",
  IFCPOSITIVEPLANEANGLEMEASURE: "PLANEANGLEUNIT",
  IFCTHERMODYNAMICTEMPERATUREMEASURE: "THERMODYNAMICTEMPERATUREUNIT",
  IFCFORCEMEASURE: "FORCEUNIT",
  IFCPRESSUREMEASURE: "PRESSUREUNIT",
  IFCPOWERMEASURE: "POWERUNIT",
};

const QUANTITY_VALUES = [
  ["LengthValue", "LENGTHUNIT"],
  ["AreaValue", "AREAUNIT"],
  ["VolumeValue", "VOLUMEUNIT"],
  ["WeightValue", "MASSUNIT"],
  ["TimeValue", "TIMEUNIT"],
  ["CountValue", ""],
  ["NumberValue", ""],
] as const;

/** Reads the properties of single elements from an open model on demand. */
export class DetailsReader {
  private readonly api: WebIFC.IfcAPI;
  private readonly model: number;
  private readonly links = new Map<number, Links>();
  private readonly units = new Map<string, string>();

  /** Indexes which definitions belong to which element; no values are read. */
  constructor(api: WebIFC.IfcAPI, model: number) {
    this.api = api;
    this.model = model;
    this.readUnits();
    this.link(
      WebIFC.IFCRELDEFINESBYPROPERTIES,
      "RelatingPropertyDefinition",
      "propertySets",
    );
    this.link(WebIFC.IFCRELDEFINESBYTYPE, "RelatingType", "types");
    this.link(
      WebIFC.IFCRELASSOCIATESMATERIAL,
      "RelatingMaterial",
      "materials",
    );
    this.link(WebIFC.IFCRELAGGREGATES, "RelatingObject", "assemblies");
  }

  read(expressId: number): ElementDetails {
    const line = this.line(expressId);
    const links = this.links.get(expressId);
    const types = (links?.types ?? []).map((id) => this.line(id));

    // Storeys and buildings aggregate too, but do not describe the element.
    const assemblies = (links?.assemblies ?? []).filter(
      (id) => !SPATIAL.has(this.api.GetLineType(this.model, id)),
    );
    const materialsOf = (ids: number[]) =>
      ids.flatMap((id) => this.links.get(id)?.materials ?? []);
    // The most specific assignment replaces the others.
    const materialIds =
      [[expressId], links?.types ?? [], assemblies]
        .map(materialsOf)
        .find((ids) => ids.length > 0) ?? [];
    const groups = [
      ...this.readGroups(links?.propertySets ?? [], "element"),
      ...types.flatMap((type) =>
        this.readGroups(handles(type.HasPropertySets), "type"),
      ),
      ...assemblies.flatMap((id) =>
        this.readGroups(this.links.get(id)?.propertySets ?? [], "assembly"),
      ),
    ];
    return {
      description: text(line.Description),
      tag: text(line.Tag),
      predefinedType: text(line.PredefinedType),
      typeName:
        types.map((type) => text(type.Name)).find(Boolean) ??
        text(line.ObjectType),
      materials: [
        ...new Set(materialIds.flatMap((id) => this.readMaterial(id))),
      ],
      groups: groups.filter((group) => group.rows.length > 0),
    };
  }

  private line(expressId: number): Line {
    return (this.api.GetLine(this.model, expressId) ?? {}) as Line;
  }

  private ids(type: number): number[] {
    const vector = this.api.GetLineIDsWithType(this.model, type);
    return Array.from({ length: vector.size() }, (_, i) => vector.get(i));
  }

  private link(type: number, parentKey: string, kind: keyof Links): void {
    for (const id of this.ids(type)) {
      const relation = this.line(id);
      const parents = handles(relation[parentKey]);
      for (const child of handles(relation.RelatedObjects)) {
        let links = this.links.get(child);
        if (!links) {
          links = { propertySets: [], types: [], materials: [], assemblies: [] };
          this.links.set(child, links);
        }
        links[kind].push(...parents);
      }
    }
  }

  private readUnits(): void {
    const [project] = this.ids(WebIFC.IFCPROJECT);
    if (project === undefined) return;
    const [assignment] = handles(this.line(project).UnitsInContext);
    if (assignment === undefined) return;
    for (const id of handles(this.line(assignment).Units)) {
      const unit = this.line(id);
      this.units.set(text(unit.UnitType), unitSymbol(unit as RawUnit));
    }
  }

  private readGroups(
    ids: number[],
    source: DetailGroup["source"],
  ): DetailGroup[] {
    return ids.map((id) => {
      const set = this.line(id);
      const rows = [
        ...handles(set.HasProperties),
        ...handles(set.Quantities),
      ].flatMap((member) => this.readRows(member, "", 0));
      return { name: text(set.Name) || "Properties", source, rows };
    });
  }

  private readRows(id: number, prefix: string, depth: number): DetailRow[] {
    const line = this.line(id);
    const name = prefix + text(line.Name);
    const members = [
      ...handles(line.HasProperties),
      ...handles(line.HasQuantities),
    ];
    if (members.length > 0) {
      if (depth >= MAX_DEPTH) return [];
      return members.flatMap((member) =>
        this.readRows(member, `${name} / `, depth + 1),
      );
    }

    const [ownUnit] = handles(line.Unit);
    const unitOf = (unitType: string | undefined) =>
      ownUnit !== undefined
        ? unitSymbol(this.line(ownUnit) as RawUnit)
        : (this.units.get(unitType ?? "") ?? "");

    for (const [key, unitType] of QUANTITY_VALUES) {
      const wrapped = line[key] as Wrapped | null | undefined;
      if (wrapped) {
        return [{ name, value: scalar(wrapped), unit: unitOf(unitType) }];
      }
    }

    const single = line.NominalValue as Wrapped | null | undefined;
    if (single) {
      const value = scalar(single);
      const unit =
        typeof value === "number" ? unitOf(MEASURE_UNITS[single.name ?? ""]) : "";
      return [{ name, value, unit }];
    }

    const list = (line.EnumerationValues ?? line.ListValues) as
      | Wrapped[]
      | null
      | undefined;
    if (Array.isArray(list)) {
      const unit = unitOf(MEASURE_UNITS[list[0]?.name ?? ""]);
      return [{ name, value: list.map(scalar).join(", "), unit }];
    }

    const lower = line.LowerBoundValue as Wrapped | null | undefined;
    const upper = line.UpperBoundValue as Wrapped | null | undefined;
    if (lower || upper) {
      const from = lower ? String(scalar(lower)) : "";
      const to = upper ? String(scalar(upper)) : "";
      const unit = unitOf(MEASURE_UNITS[(lower ?? upper)?.name ?? ""]);
      return [{ name, value: `${from} \u2013 ${to}`.trim(), unit }];
    }
    return [{ name, value: null, unit: "" }];
  }

  /** Material names; layers include their thickness. */
  private readMaterial(id: number, depth = 0): string[] {
    if (depth > MAX_DEPTH) return [];
    const line = this.line(id);
    const inner = [
      line.ForLayerSet,
      line.ForProfileSet,
      line.MaterialLayers,
      line.MaterialProfiles,
      line.MaterialConstituents,
      line.Materials,
      line.Material,
    ].flatMap(handles);
    if (inner.length === 0) return [text(line.Name)].filter(Boolean);

    const names = inner.flatMap((next) => this.readMaterial(next, depth + 1));
    const thickness = line.LayerThickness as Wrapped | null | undefined;
    if (!thickness) return names;
    const size = Number(Number(thickness.value).toPrecision(6));
    const unit = this.units.get("LENGTHUNIT") ?? "";
    return names.map((name) => `${name} (${size} ${unit})`);
  }
}

function handles(value: unknown): number[] {
  const items = (Array.isArray(value) ? value : [value]) as (
    | Wrapped
    | null
    | undefined
  )[];
  return items.flatMap((item) =>
    item?.type === HANDLE ? [item.value as number] : [],
  );
}

function text(value: unknown): string {
  const inner = (value as Wrapped | null | undefined)?.value;
  return typeof inner === "string" ? inner : "";
}

function scalar({ value }: Wrapped): DetailRow["value"] {
  return typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
    ? value
    : null;
}
