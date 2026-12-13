/**
 * Split the Attributes free-text field on comma+space (", ").
 * Extra spaces must not create empty or duplicate entries.
 * Example: "Mortise handle, Door lock, Interlock, lock, automatic lock"
 */
export function parseAttributesList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const cleaned = raw.replace(/<\/?[^>]+>/g, " ");
  const parts = cleaned
    .split(/,\s+/)
    .map((part) => part.trim().replace(/\s+/g, " "))
    .filter(Boolean);

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const part of parts) {
    const key = part.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(part);
  }
  return unique;
}

export function attributesListToText(list: string[] | null | undefined) {
  return (list ?? []).join(", ");
}
