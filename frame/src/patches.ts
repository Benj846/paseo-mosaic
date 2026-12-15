/**
 * `<Update id="…" …props />` changes a component the agent showed earlier.
 * Only the props written in the Update change, and a later Update wins over an
 * earlier one. Patches are read from finished replies, in order, so what the
 * reader sees is the thread as it stands now rather than as it was written.
 */
import { parseGenUI, type UINode } from "./parser.ts";

export type Patches = Record<string, Record<string, unknown>>;

/** The ids of components shown so far, so an Update that names none of them can say so. */
export function collectIds(replies: ReadonlyArray<string>): ReadonlySet<string> {
  const out = new Set<string>();
  const visit = (nodes: ReadonlyArray<UINode>) => {
    for (const node of nodes) {
      if (node.type !== "element") continue;
      if (node.name !== "Update" && typeof node.props.id === "string") out.add(node.props.id);
      visit(node.children);
    }
  };
  for (const text of replies) if (/\bid=/.test(text)) visit(parseGenUI(text, true));
  return out;
}

const cache = new Map<string, ReadonlyArray<readonly [string, Record<string, unknown>]>>();
const CACHE_MAX = 200;

function walk(nodes: ReadonlyArray<UINode>, out: Array<[string, Record<string, unknown>]>) {
  for (const node of nodes) {
    if (node.type !== "element") continue;
    if (node.name === "Update" && typeof node.props.id === "string" && node.props.id) {
      const { id, ...rest } = node.props;
      out.push([String(id), rest]);
    }
    walk(node.children, out);
  }
}

function updatesIn(text: string) {
  if (!text.includes("<Update")) return [];
  let found = cache.get(text);
  if (!found) {
    const read: Array<[string, Record<string, unknown>]> = [];
    walk(parseGenUI(text, true), read);
    found = read;
    const oldest = cache.keys().next().value;
    if (cache.size >= CACHE_MAX && oldest !== undefined) cache.delete(oldest);
    cache.set(text, found);
  }
  return found;
}

/** The props each component id has been given since, from the texts of finished replies in order. */
export function collectPatches(replies: ReadonlyArray<string>): Patches {
  const out: Patches = {};
  for (const text of replies)
    for (const [id, props] of updatesIn(text)) out[id] = { ...out[id], ...props };
  return out;
}
