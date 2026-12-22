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
