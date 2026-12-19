/** Parse a query-string boolean. Accepts 1/true/yes (case-insensitive) and arrays from Express. */
export function parseFlag(value: unknown): boolean {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof value === 'boolean') return value;
  if (raw === undefined || raw === null) return false;
  return ['1', 'true', 'yes', 'on'].includes(String(raw).trim().toLowerCase());
}
