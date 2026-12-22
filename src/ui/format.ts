export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Drawing-style level: +3.00, -1.20, ±0.00 (metres). */
export function formatElevation(metres: number): string {
  const rounded = Math.round(metres * 100) / 100;
  if (rounded === 0) return "±0.00";
  return `${rounded > 0 ? "+" : "\u2212"}${Math.abs(rounded).toFixed(2)}`;
}

/** Property value with its unit; numbers are cut to a readable precision. */
export function formatValue(
  value: string | number | boolean | null,
  unit: string,
): string {
  if (value === null || value === "") return "\u2013";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string") return unit ? `${value} ${unit}` : value;
  const small = value !== 0 && Math.abs(value) < 0.001;
  const number = value.toLocaleString(
    "en",
    small ? { maximumSignificantDigits: 3 } : { maximumFractionDigits: 3 },
  );
  if (!unit) return number;
  return unit === "°" ? `${number}°` : `${number} ${unit}`;
}
