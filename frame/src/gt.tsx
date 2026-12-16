// The part of gt-react that the synced widgets use, answering with the English source text.
// build.mjs aliases "gt-react" to this file, so the widgets stay as they are in the T3 Code fork,
// where the same calls pick a translation. Paseo has its own translation system for the plugin's
// host side, and a page in HtmlFrame has no provider to read a language from.
//
// What a message may hold, as in gt-react:
//   ${value}                  any text or number
//   ${{ name: value }}        a named value (exactly one key); null and undefined give nothing
//   ${plural({ count }, { one: part`...`, other: part`...`, "=0": "..." })}
//   ${select({ kind }, { a: "...", other: "..." })}
// A name that gt-react would reject (two keys in one object) throws here too, so a mistake in
// the fork shows up in a render instead of as text with a hole in it.
import type { ReactNode } from "react";

/** Tags the objects below, so a named value is not mistaken for one. */
const KIND = "__gt";

type Branch = string | Part;
interface Part {
  [KIND]: "part";
  strings: readonly string[];
  holes: readonly unknown[];
}
interface Choice {
  [KIND]: "plural" | "select";
  name: string | undefined;
  value: unknown;
  branches: Record<string, Branch | undefined>;
}
/** A message with values in it, as `msg` returns it; one without values is just its string. */
export interface Msg {
  [KIND]: "msg";
  strings: readonly string[];
  holes: readonly unknown[];
}
type Values = Record<string, unknown>;

const isTemplate = (value: unknown): value is TemplateStringsArray =>
  Array.isArray(value) && "raw" in value;
const kindOf = (value: unknown): string | undefined =>
  typeof value === "object" && value !== null ? (value as Record<string, string>)[KIND] : undefined;

/** `{ name: value }`, as written in a template: the name and the value. */
function named(hole: object): [name: string, value: unknown] {
  const keys = Object.keys(hole);
  if (keys.length !== 1)
    throw new Error(
      `A placeholder is a named value with one key, such as \${{ name }}; got {${keys.join(", ")}}.`,
    );
  return [keys[0]!, (hole as Values)[keys[0]!]];
}

const plurals = new Intl.PluralRules("en");

function choose(choice: Choice, values: Values | undefined): string {
  let value = choice.value;
  if (choice.name !== undefined && values && choice.name in values) value = values[choice.name];
  const { branches } = choice;
  let branch: Branch | undefined;
  if (choice[KIND] === "plural") {
    const count = Number(value);
    branch = branches[`=${count}`] ?? branches[plurals.select(count)];
  } else {
    branch = branches[String(value)];
  }
  branch ??= branches.other;
  if (branch === undefined) throw new Error(`No branch for ${String(value)}, and no "other".`);
  return typeof branch === "string" ? branch : fill(branch.strings, branch.holes, values);
}

function fill(strings: readonly string[], holes: readonly unknown[], values?: Values): string {
  let out = strings[0]!;
  holes.forEach((hole, i) => {
    out += text(hole, values) + strings[i + 1]!;
  });
  return out;
}

function text(hole: unknown, values: Values | undefined): string {
  if (hole === null || hole === undefined) return "";
  if (typeof hole !== "object") return String(hole);
  switch (kindOf(hole)) {
    case "part":
      return fill((hole as Part).strings, (hole as Part).holes, values);
    case "plural":
    case "select":
      return choose(hole as Choice, values);
    case "msg":
      return fill((hole as Msg).strings, (hole as Msg).holes, values);
    case undefined: {
      if (Array.isArray(hole)) return String(hole);
      const [name, value] = named(hole);
      const given = values && name in values ? values[name] : value;
      return given === null || given === undefined ? "" : String(given);
    }
    default:
      return String(hole);
  }
}

// ── Components ──────────────────────────────────────────────────────────────

/** Translated JSX: here, its children as written. `context` only helps a translator. */
export function T({ children }: { children?: ReactNode; context?: string; id?: string }) {
  return <>{children}</>;
}
/** A value inside `<T>` that is not translated. */
export function Var({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

// ── Message templates ───────────────────────────────────────────────────────

export function part(strings: TemplateStringsArray, ...holes: unknown[]): Part {
  return { [KIND]: "part", strings, holes };
}

/** The value is a number, or `{ name: number }`. Branches are `one`, `other`, `=0` and so on. */
export function plural(
  value: number | Record<string, number>,
  branches: Record<string, Branch>,
): Choice {
  const [name, count] = typeof value === "object" ? named(value) : [undefined, value];
  return { [KIND]: "plural", name, value: count, branches };
}

export function select(
  value: string | Record<string, string>,
  branches: Record<string, Branch>,
): Choice {
  const [name, picked] = typeof value === "object" ? named(value) : [undefined, value];
  return { [KIND]: "select", name, value: picked, branches };
}

interface Options {
  context?: string;
  [key: string]: unknown;
}
type Tag<R> = (strings: TemplateStringsArray, ...holes: unknown[]) => R;

/** Text now: gt`...` or gt({ context })`...`. */
export type GT = Tag<string> & ((options: Options) => Tag<string>);

const gt = ((first: TemplateStringsArray | Options, ...holes: unknown[]) =>
  isTemplate(first) ? fill(first, holes) : (strings: TemplateStringsArray, ...rest: unknown[]) =>
    fill(strings, rest)) as GT;

export function useGT(): GT {
  return gt;
}

/** Text for later: msg("text"), msg`...` or msg({ context })`...`. Resolve it with useMessages(). */
export function msg(message: string): string;
export function msg(strings: TemplateStringsArray, ...holes: unknown[]): string | Msg;
export function msg(options: Options): Tag<string | Msg>;
export function msg(
  first: string | TemplateStringsArray | Options,
  ...holes: unknown[]
): string | Msg | Tag<string | Msg> {
  if (typeof first === "string") return first;
  if (!isTemplate(first)) return (strings, ...rest) => msg(strings, ...rest);
  return holes.length === 0 ? first.join("") : { [KIND]: "msg", strings: first, holes };
}

export function isMsg(value: unknown): value is Msg {
  return kindOf(value) === "msg";
}

export type M = (message: string | Msg | null | undefined, values?: Values) => string;

/** A message in English, with `values` standing in for named values of the same name. */
export const resolve = ((message, values) => {
  if (message === null || message === undefined) return message;
  if (typeof message === "string") return message;
  return fill(message.strings, message.holes, values);
}) as M;

export function useMessages(): M {
  return resolve;
}
