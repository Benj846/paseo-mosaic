// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
/**
 * Streaming parser for GenUI source: prose mixed with JSX-like component tags.
 *
 *   The build is 18% smaller.
 *   <Grid cols={2}><Stat label="Before" value="412 kB" /><Stat label="After" value="338 kB" /></Grid>
 *
 * Design constraints, all driven by the fact that this runs on every streamed
 * token of a model's reply:
 *
 *  - It never throws. Anything it does not understand is prose.
 *  - It is prefix-stable: parsing `src.slice(0, k)` yields a tree whose shape is
 *    a prefix of the final tree, so React keeps component state while content
 *    streams in (open tags are auto-closed and flagged `streaming`).
 *  - A half-arrived tag (`<Car`, `</Ste`) is held back instead of flashing as
 *    literal text.
 *  - Only names in the catalog are tags. `<T>` or `<div>` in prose stays prose,
 *    and nothing inside `inline code` or ``` fences is interpreted.
 */

import { CATALOG_NAMES, RAW_TAGS } from "../lib/catalog.ts";
import { expandRows } from "../lib/express.ts";
import { parseRelaxed } from "./relaxed.ts";

export interface TextNode {
  type: "text";
  value: string;
}

export interface ElementNode {
  type: "element";
  name: string;
  props: Record<string, unknown>;
  children: UINode[];
  /** Literal body, for raw tags (Code, Diff, Terminal, Canvas). */
  raw?: string;
  /** The closing tag has not arrived yet. */
  streaming: boolean;
  /** The opening tag itself is still arriving (props may be partial). */
  pending: boolean;
}

export type UINode = TextNode | ElementNode;

const OPEN_TAG = /^<([A-Z][A-Za-z0-9]*)(?=[\s/>])/;
const CLOSE_TAG = /^<\/([A-Z][A-Za-z0-9]*)\s*>/;
const PARTIAL_TAG = /^<\/?[A-Za-z0-9]*\s*$/;
const ATTR_NAME = /^[A-Za-z_][\w-]*/;

const ENTITIES: Record<string, string> = {
  quot: '"',
  amp: "&",
  lt: "<",
  gt: ">",
  apos: "'",
  "#39": "'",
};
const decodeEntities = (s: string) =>
  s.indexOf("&") === -1
    ? s
    : s.replace(/&(quot|amp|lt|gt|apos|#39);/g, (_, e: string) => ENTITIES[e]);

function atLineStart(src: string, i: number): boolean {
  for (let j = i - 1; j >= 0; j--) {
    const c = src[j];
    if (c === "\n") return true;
    if (c !== " " && c !== "\t") return false;
  }
  return true;
}

type TagEnd = "open" | "self" | "eof";

/** Parses attributes starting at `i`; fills `props`; reports how the tag ended. */
function parseAttrs(
  src: string,
  start: number,
  props: Record<string, unknown>,
): { end: number; kind: TagEnd } {
  const n = src.length;
  let i = start;
  for (;;) {
    while (i < n && /\s/.test(src[i])) i++;
    if (i >= n) return { end: n, kind: "eof" };
    if (src[i] === ">") return { end: i + 1, kind: "open" };
    if (src[i] === "/") {
      if (i + 1 >= n) return { end: n, kind: "eof" };
      if (src[i + 1] === ">") return { end: i + 2, kind: "self" };
      i++;
      continue;
    }
    const m = ATTR_NAME.exec(src.slice(i, i + 64));
    if (!m) {
      i++;
      continue;
    }
    const name = m[0];
    i += name.length;
    if (i >= n) return { end: n, kind: "eof" }; // name may still be arriving
    while (i < n && /\s/.test(src[i])) i++;
    if (src[i] !== "=") {
      props[name] = true;
      continue;
    }
    i++;
    while (i < n && /\s/.test(src[i])) i++;
    if (i >= n) return { end: n, kind: "eof" };

    const q = src[i];
    if (q === '"' || q === "'") {
      let j = i + 1;
      let out = "";
      let closed = false;
      while (j < n) {
        const c = src[j];
        if (c === "\\" && src[j + 1] === q) {
          out += q;
          j += 2;
          continue;
        }
        if (c === q) {
          closed = true;
          break;
        }
        out += c;
        j++;
      }
      props[name] = decodeEntities(out);
      if (!closed) return { end: n, kind: "eof" };
      i = j + 1;
    } else if (q === "{") {
      const r = parseRelaxed(src, i + 1);
      if (r.value !== undefined) props[name] = r.value;
      let j = r.end;
      while (j < n && /\s/.test(src[j])) j++;
      if (j >= n) return { end: n, kind: "eof" };
      if (src[j] !== "}") {
        // Trailing junk inside the braces: resync on the next closing brace.
        const k = src.indexOf("}", j);
        if (k === -1) return { end: n, kind: "eof" };
        j = k;
      }
      i = j + 1;
    } else {
      let j = i;
      while (j < n && !/[\s>]/.test(src[j]) && !(src[j] === "/" && src[j + 1] === ">")) j++;
      props[name] = src.slice(i, j);
      if (j >= n) return { end: n, kind: "eof" };
      i = j;
    }
  }
}

/**
 * @param final  false while the text is still streaming. Controls whether a
 *               dangling tag fragment is held back (streaming) or shown (final).
 * @param custom Names of the project's own components, which are tags too.
 */
export function parseGenUI(src: string, final = true, custom?: ReadonlySet<string>): UINode[] {
  const known = (name: string) => CATALOG_NAMES.has(name) || !!custom?.has(name);
  const root: UINode[] = [];
  const stack: ElementNode[] = [];
  const n = src.length;
  let text = "";
  let i = 0;

  const sink = () => (stack.length ? stack[stack.length - 1].children : root);
  const flush = () => {
    if (text) {
      sink().push({ type: "text", value: text });
      text = "";
    }
  };

  while (i < n) {
    const top = stack[stack.length - 1];

    // Inside a raw tag: everything up to its closing tag is literal.
    if (top && RAW_TAGS.has(top.name)) {
      const close = `</${top.name}>`;
      const j = src.indexOf(close, i);
      if (j === -1) {
        let raw = src.slice(i);
        if (!final) {
          const lt = raw.lastIndexOf("<");
          if (lt !== -1 && close.startsWith(raw.slice(lt))) raw = raw.slice(0, lt);
        }
        top.raw = raw;
        i = n;
        break;
      }
      top.raw = src.slice(i, j);
      top.streaming = false;
      stack.pop();
      i = j + close.length;
      continue;
    }

    const c = src[i];

    if (c === "`") {
      if (src.startsWith("```", i) && atLineStart(src, i)) {
        const j = src.indexOf("\n```", i + 3);
        if (j === -1) {
          text += src.slice(i);
          i = n;
          break;
        }
        const eol = src.indexOf("\n", j + 4);
        const end = eol === -1 ? n : eol;
        text += src.slice(i, end);
        i = end;
        continue;
      }
      const nl = src.indexOf("\n", i + 1);
      const j = src.indexOf("`", i + 1);
      if (j !== -1 && (nl === -1 || j < nl)) {
        text += src.slice(i, j + 1);
        i = j + 1;
        continue;
      }
      text += c;
      i++;
      continue;
    }

    if (c === "<") {
      const head = src.slice(i, i + 48);

      const open = OPEN_TAG.exec(head);
      if (open && known(open[1])) {
        flush();
        const el: ElementNode = {
          type: "element",
          name: open[1],
          props: {},
          children: [],
          streaming: true,
          pending: false,
        };
        sink().push(el);
        const r = parseAttrs(src, i + open[0].length, el.props);
        // Positional rows become records here, so renderers only ever see one shape.
        expandRows(el.name, el.props);
        if (r.kind === "eof") {
          el.pending = true;
          i = n;
          break;
        }
        if (r.kind === "self") {
          el.streaming = false;
        } else {
          if (RAW_TAGS.has(el.name)) el.raw = "";
          stack.push(el);
        }
        i = r.end;
        continue;
      }

      const close = CLOSE_TAG.exec(head);
      if (close && known(close[1])) {
        let depth = -1;
        for (let k = stack.length - 1; k >= 0; k--) {
          if (stack[k].name === close[1]) {
            depth = k;
            break;
          }
        }
        if (depth !== -1) {
          flush();
          // Closes the match and anything left open inside it.
          while (stack.length > depth) stack.pop()!.streaming = false;
        }
        // An unmatched closing tag is dropped: it is never meaningful prose.
        i += close[0].length;
        continue;
      }

      // Possibly the start of a tag whose name hasn't fully arrived.
      if (!final && PARTIAL_TAG.test(src.slice(i))) {
        i = n;
        break;
      }
    }

    text += c;
    i++;
  }

  flush();
  if (final) for (const el of stack) el.streaming = false;
  return root;
}

/** Strips the common leading indentation and surrounding blank lines. */
export function dedent(s: string): string {
  const lines = s.replace(/\r\n/g, "\n").split("\n");
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  let min = Infinity;
  for (const l of lines) {
    if (!l.trim()) continue;
    const indent = /^[ \t]*/.exec(l)![0].length;
    if (indent < min) min = indent;
  }
  if (!Number.isFinite(min) || min === 0) return lines.join("\n");
  return lines.map((l) => l.slice(min)).join("\n");
}
