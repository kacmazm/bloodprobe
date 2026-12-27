export const VOLATILE_HEADER_PRESET = ["date", "age", "cf-ray", "report-to"] as const;

export function normalizeHeaderName(value: string): string | null {
  const name = value.trim();
  return name && /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name) ? name.toLowerCase() : null;
}

export function toggleHeaderName(headers: string[], name: string, enabled: boolean): string[] {
  const normalized = normalizeHeaderName(name);
  if (!normalized) return headers;
  const withoutName = headers.filter((header) => normalizeHeaderName(header) !== normalized);
  return enabled ? [...withoutName, normalized] : withoutName;
}
