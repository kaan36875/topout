const SI_PREFIX: Record<string, number> = {
  EXA: 1e18,
  PETA: 1e15,
  TERA: 1e12,
  GIGA: 1e9,
  MEGA: 1e6,
  KILO: 1e3,
  HECTO: 1e2,
  DECA: 1e1,
  DECI: 1e-1,
  CENTI: 1e-2,
  MILLI: 1e-3,
  MICRO: 1e-6,
  NANO: 1e-9,
  PICO: 1e-12,
  FEMTO: 1e-15,
  ATTO: 1e-18,
};

/** The parts of a flattened IfcSIUnit / IfcConversionBasedUnit we read. */
export interface RawUnit {
  UnitType?: { value?: unknown } | null;
  Prefix?: { value?: unknown } | null;
  Name?: { value?: unknown } | null;
  ConversionFactor?: {
    ValueComponent?: { value?: unknown } | null;
    UnitComponent?: RawUnit | null;
  } | null;
}

/** Metres per unit for a length unit, or null if it is not a length unit. */
export function metresPerUnit(unit: RawUnit): number | null {
  if (unit.UnitType?.value !== "LENGTHUNIT") return null;
  const conversion = unit.ConversionFactor;
  if (conversion) {
    const factor = Number(conversion.ValueComponent?.value);
    if (!Number.isFinite(factor) || factor <= 0) return null;
    const base = conversion.UnitComponent
      ? metresPerUnit(conversion.UnitComponent)
      : 1;
    return base === null ? null : factor * base;
  }
  const prefix = unit.Prefix?.value;
  return typeof prefix === "string" ? (SI_PREFIX[prefix] ?? null) : 1;
}

/** Length scale of a project's unit assignment; IFC defaults to metres. */
export function lengthScale(units: RawUnit[]): number {
  for (const unit of units) {
    const scale = metresPerUnit(unit);
    if (scale !== null) return scale;
  }
  return 1;
}

const PREFIX_SYMBOL: Record<string, string> = {
  GIGA: "G",
  MEGA: "M",
  KILO: "k",
  HECTO: "h",
  DECI: "d",
  CENTI: "c",
  MILLI: "m",
  MICRO: "µ",
  NANO: "n",
};

const UNIT_SYMBOL: Record<string, string> = {
  METRE: "m",
  SQUARE_METRE: "m²",
  CUBIC_METRE: "m³",
  GRAM: "g",
  SECOND: "s",
  RADIAN: "rad",
  DEGREE: "°",
  DEGREE_CELSIUS: "°C",
  KELVIN: "K",
  NEWTON: "N",
  PASCAL: "Pa",
  WATT: "W",
  JOULE: "J",
  INCH: "in",
  FOOT: "ft",
  SQUARE_INCH: "in²",
  SQUARE_FOOT: "ft²",
  CUBIC_INCH: "in³",
  CUBIC_FOOT: "ft³",
  POUND: "lb",
};

/** Symbol such as "mm" or "ft²"; the unit's own name if it is not known. */
export function unitSymbol(unit: RawUnit): string {
  const name = unit.Name?.value;
  if (typeof name !== "string") return "";
  const known = UNIT_SYMBOL[name.toUpperCase().replaceAll(" ", "_")];
  if (!known) return name.toLowerCase().replaceAll("_", " ");
  const prefix = unit.Prefix?.value;
  return typeof prefix === "string"
    ? (PREFIX_SYMBOL[prefix] ?? "") + known
    : known;
}
