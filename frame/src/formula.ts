// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
/**
 * A small arithmetic evaluator for Calculator formulas.
 *
 * Formulas come from the model, so nothing here uses eval or touches object
 * properties: a formula is numbers, names of inputs, operators, and a fixed
 * list of functions. Anything else fails to compile and the output shows "—".
 */

export type Vars = Record<string, number>;
export type Compiled = (vars: Vars) => number;

type Token =
  | { kind: "num"; value: number }
  | { kind: "name"; value: string }
  | { kind: "op"; value: string };

const TOKEN =
  /\s*(?:(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+)|([A-Za-z_][A-Za-z0-9_]*)|(<=|>=|==|!=|&&|\|\||[-+*/^%(),<>?:!]))/y;
const MAX_TOKENS = 400;

function tokenize(src: string): Token[] | null {
  const out: Token[] = [];
  let at = 0;
  while (at < src.length) {
    if (!src.slice(at).trim()) break;
    TOKEN.lastIndex = at;
    const m = TOKEN.exec(src);
    if (!m || out.length >= MAX_TOKENS) return null;
    if (m[1] != null) out.push({ kind: "num", value: Number(m[1]) });
    else if (m[2] != null) out.push({ kind: "name", value: m[2] });
    else out.push({ kind: "op", value: m[3] });
    at = TOKEN.lastIndex;
  }
  return out;
}

/** Payment per period on a loan of `principal` over `periods` at `rate` per period. */
const pmt = (rate: number, periods: number, principal: number) =>
  rate === 0 ? principal / periods : (principal * rate) / (1 - (1 + rate) ** -periods);
/** Value after `periods` of a starting amount plus a payment made every period. */
const fv = (rate: number, periods: number, payment: number, start = 0) =>
  rate === 0
    ? start + payment * periods
    : start * (1 + rate) ** periods + (payment * ((1 + rate) ** periods - 1)) / rate;

const FUNCTIONS: Record<string, (...a: number[]) => number> = {
  min: (...a) => Math.min(...a),
  max: (...a) => Math.max(...a),
  round: (x, digits = 0) => Math.round(x * 10 ** digits) / 10 ** digits,
  floor: Math.floor,
  ceil: Math.ceil,
  abs: Math.abs,
  sqrt: Math.sqrt,
  pow: Math.pow,
  log: Math.log,
  log10: Math.log10,
  exp: Math.exp,
  if: (test, yes, no) => (test ? yes : no),
  pmt,
  fv,
};
const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };

const BINARY: Record<string, (a: number, b: number) => number> = {
  "+": (a, b) => a + b,
  "-": (a, b) => a - b,
  "*": (a, b) => a * b,
  "/": (a, b) => a / b,
  "%": (a, b) => a % b,
  "<": (a, b) => Number(a < b),
  ">": (a, b) => Number(a > b),
  "<=": (a, b) => Number(a <= b),
  ">=": (a, b) => Number(a >= b),
  "==": (a, b) => Number(a === b),
  "!=": (a, b) => Number(a !== b),
  "&&": (a, b) => Number(!!a && !!b),
  "||": (a, b) => Number(!!a || !!b),
};

/** Binary operators from loosest to tightest. */
const LEVELS = [["||"], ["&&"], ["<", ">", "<=", ">=", "==", "!="], ["+", "-"], ["*", "/", "%"]];

/** Compiles a formula, or returns null when it is not a valid one (including one still being typed). */
export function compile(src: unknown): Compiled | null {
  if (typeof src !== "string" && typeof src !== "number") return null;
  const tokens = tokenize(String(src));
  if (!tokens?.length) return null;
  let at = 0;
  let depth = 0;
  const fail = (): never => {
    throw new SyntaxError("formula");
  };
  const peek = (op: string) => tokens[at]?.kind === "op" && tokens[at].value === op;
  const take = (op: string) => (peek(op) ? (at++, true) : false);

  const ternary = (): Compiled => {
    if (++depth > 60) fail();
    const test = binary(0);
    let out = test;
    if (take("?")) {
      const yes = ternary();
      if (!take(":")) fail();
      const no = ternary();
      out = (v) => (test(v) ? yes(v) : no(v));
    }
    depth--;
    return out;
  };
  const binary = (level: number): Compiled => {
    if (level === LEVELS.length) return unary();
    let left = binary(level + 1);
    for (;;) {
      const tok = tokens[at];
      if (tok?.kind !== "op" || !LEVELS[level].includes(tok.value)) return left;
      at++;
      const fn = BINARY[tok.value];
      const a = left;
      const b = binary(level + 1);
      left = (v) => fn(a(v), b(v));
    }
  };
  const unary = (): Compiled => {
    if (take("-")) {
      const x = unary();
      return (v) => -x(v);
    }
    if (take("+")) return unary();
    if (take("!")) {
      const x = unary();
      return (v) => Number(!x(v));
    }
    const base = primary();
    if (!take("^")) return base;
    const power = unary(); // right-associative, and binds tighter than a leading minus: -2^2 is -4
    return (v) => base(v) ** power(v);
  };
  const primary = (): Compiled => {
    const tok = tokens[at++];
    if (!tok) return fail();
    if (tok.kind === "num") {
      const n = tok.value;
      return () => n;
    }
    if (tok.kind === "op") {
      if (tok.value !== "(") return fail();
      const inner = ternary();
      if (!take(")")) fail();
      return inner;
    }
    const name = tok.value;
    if (!take("(")) {
      // Own-property lookups only, so a name like "constructor" is just an unknown input.
      return (v) =>
        Object.hasOwn(v, name) ? v[name] : Object.hasOwn(CONSTANTS, name) ? CONSTANTS[name] : NaN;
    }
    const fn = Object.hasOwn(FUNCTIONS, name) ? FUNCTIONS[name] : fail();
    const args: Compiled[] = [];
    if (!take(")")) {
      do args.push(ternary());
      while (take(","));
      if (!take(")")) fail();
    }
    return (v) => fn(...args.map((a) => a(v)));
  };

  try {
    const out = ternary();
    return at === tokens.length ? out : null;
  } catch {
    return null;
  }
}

/** Evaluates a formula with the given inputs. NaN when it does not compile or uses an unknown name. */
export function evaluate(src: unknown, vars: Vars): number {
  const fn = compile(src);
  if (!fn) return NaN;
  const n = fn(vars);
  return typeof n === "number" ? n : NaN;
}
