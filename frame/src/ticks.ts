/**
 * Which items of a Checklist the reader ticked, kept by the item's own label.
 * An Update may insert, drop or reorder items, and a tick has to stay with the
 * thing it was given to. Two items with the same label are told apart by order.
 */

export type Ticks = Record<string, boolean>;

export function tickKeys(labels: string[]): string[] {
  const seen = new Map<string, number>();
  return labels.map((label) => {
    const n = seen.get(label) ?? 0;
    seen.set(label, n + 1);
    return n === 0 ? label : `${label}#${n + 1}`;
  });
}

/** Reads stored ticks. They were once kept by position, so a record of plain positions is matched to today's labels. */
export function readTicks(raw: unknown, keys: string[]): Ticks | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw).filter(
    (e): e is [string, boolean] => typeof e[1] === "boolean",
  );
  const byPosition =
    entries.length > 0 && entries.every(([k]) => /^\d+$/.test(k) && !keys.includes(k));
  if (!byPosition) return Object.fromEntries(entries);
  return Object.fromEntries(
    entries.flatMap(([k, v]) => (keys[Number(k)] === undefined ? [] : [[keys[Number(k)], v]])),
  );
}
