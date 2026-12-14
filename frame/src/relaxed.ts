// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
/**
 * A forgiving, streaming-tolerant parser for the values inside `prop={…}`.
 *
 * Models writing JSX-like markup drift between strict JSON and JS object
 * literals (unquoted keys, single quotes, trailing commas), and while a
 * response is streaming the value is usually cut off mid-token. This parser
 * accepts all of that and returns whatever has arrived so far, so a table can
 * fill in row by row instead of popping in when its closing brace lands.
 *
 * It never evaluates code — it only builds plain data.
 */

export interface RelaxedResult {
  value: unknown;
  /** Index just past the parsed value. */
  end: number;
  /** False if the input ran out before the value was finished. */
  complete: boolean;
}

/** Sentinel for "nothing usable was parsed here" (distinct from null/undefined). */
const NONE = Symbol("none");

const ESCAPES: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", "0": "\0" };

export function parseRelaxed(src: string, start = 0): RelaxedResult {
  const n = src.length;
  let i = start;
  let complete = true;

  const skipSpace = () => {
    while (i < n) {
      const c = src.charCodeAt(i);
      if (c === 32 || c === 10 || c === 9 || c === 13) i++;
      else if (c === 47 && src.charCodeAt(i + 1) === 47) {
        while (i < n && src.charCodeAt(i) !== 10) i++;
      } else break;
    }
  };

  const readString = (quote: string): string => {
    i++; // opening quote
    let out = "";
    while (i < n) {
      const c = src[i];
      if (c === "\\") {
        const d = src[i + 1];
        if (d === undefined) {
          i++;
          break;
        }
        if (d === "u") {
          const hex = src.slice(i + 2, i + 6);
          if (hex.length < 4) {
            i = n;
            break;
          }
          out += String.fromCharCode(parseInt(hex, 16) || 0xfffd);
          i += 6;
          continue;
        }
        out += ESCAPES[d] ?? d;
        i += 2;
        continue;
      }
      if (c === quote) {
        i++;
        return out;
      }
      out += c;
      i++;
    }
    complete = false;
    return out;
  };

  const readValue = (): unknown => {
    skipSpace();
    if (i >= n) {
      complete = false;
      return NONE;
    }
    const c = src[i];

    if (c === "{") {
      i++;
      const obj: Record<string, unknown> = {};
      for (;;) {
        skipSpace();
        if (i >= n) {
          complete = false;
          return obj;
        }
        const k = src[i];
        if (k === "}") {
          i++;
          return obj;
        }
        if (k === ",") {
          i++;
          continue;
        }
        let key: string;
        if (k === '"' || k === "'" || k === "`") {
          key = readString(k);
        } else {
          const m = /^[A-Za-z_$][\w$-]*/.exec(src.slice(i, i + 64));
          if (!m) {
            i++; // unrecognised character — skip it rather than loop forever
            continue;
          }
          key = m[0];
          i += key.length;
        }
        skipSpace();
        if (i >= n) {
          complete = false;
          return obj;
        }
        if (src[i] !== ":") {
          obj[key] = true; // shorthand / stray key
          continue;
        }
        i++;
        const v = readValue();
        if (v !== NONE) obj[key] = v;
      }
    }

    if (c === "[") {
      i++;
      const arr: unknown[] = [];
      for (;;) {
        skipSpace();
        if (i >= n) {
          complete = false;
          return arr;
        }
        const k = src[i];
        if (k === "]") {
          i++;
          return arr;
        }
        if (k === ",") {
          i++;
          continue;
        }
        const before = i;
        const v = readValue();
        if (v !== NONE) arr.push(v);
        if (i === before) i++; // guarantee progress on junk
      }
    }

    if (c === '"' || c === "'" || c === "`") return readString(c);

    const num = /^-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(src.slice(i, i + 40));
    if (num) {
      i += num[0].length;
      if (i >= n) complete = false;
      return Number(num[0]);
    }

    const word = /^[A-Za-z_$][\w$.-]*/.exec(src.slice(i, i + 64));
    if (word) {
      i += word[0].length;
      if (i >= n) {
        // Could be a literal that is still arriving ("tru"); don't guess.
        complete = false;
        return NONE;
      }
      switch (word[0]) {
        case "true":
          return true;
        case "false":
          return false;
        case "null":
          return null;
        case "undefined":
          return NONE;
        default:
          return word[0]; // a bare identifier — treat it as a string
      }
    }

    return NONE;
  };

  const value = readValue();
  return { value: value === NONE ? undefined : value, end: i, complete };
}
