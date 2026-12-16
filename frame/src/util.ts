// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
/** Small prop-coercion helpers shared by the component renderers. Model output is untyped; nothing here throws. */

import type { ElementNode } from "./parser.ts";

export const str = (v: unknown, fallback = "") => (v == null || v === true ? fallback : String(v));
export const opt = (v: unknown) => (v == null || v === true || v === "" ? undefined : String(v));
export const flag = (v: unknown) => v === true || v === "true";
export const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const records = (v: unknown) =>
  list(v).filter(
    (x): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x),
  );

/** Picks a variant from a closed set; anything else falls back to the default. */
export const oneOf = <T extends string>(
  v: unknown,
  allowed: readonly T[],
  fallback: T = allowed[0],
): T => (allowed.includes(String(v) as T) ? (String(v) as T) : fallback);

export const TONES = ["neutral", "info", "success", "warning", "danger"] as const;
export type Tone = (typeof TONES)[number];
export const tone = (v: unknown, fallback: Tone = "neutral"): Tone => oneOf(v, TONES, fallback);

export const elements = (node: ElementNode, name: string) =>
  node.children.filter((c): c is ElementNode => c.type === "element" && c.name === name);

export const safeHref = (url: unknown) =>
  typeof url === "string" && /^(https?:|mailto:)/i.test(url.trim()) ? url.trim() : undefined;

/** An image source that is safe to load: an http(s) URL or an inline raster image. */
export const safeSrc = (url: unknown) =>
  typeof url === "string" &&
  /^(https?:\/\/|data:image\/(png|jpe?g|gif|webp);base64,)/i.test(url.trim())
    ? url.trim()
    : undefined;

const CURRENCY_SIGN = /^[$€£¥₩₹₽₺₫฿]/;
/** True for a unit that is written before the number ("$", "€", "US$"). */
export const isCurrency = (unit: string | undefined) =>
  !!unit && (CURRENCY_SIGN.test(unit) || /^[A-Z]{1,3}\$$/.test(unit));

/** A grouped number: 1,234.5. Whole numbers and large amounts drop the decimals unless `decimals` says otherwise. */
export function grouped(n: number, decimals?: number): string {
  const d =
    decimals ?? (Number.isInteger(n) || Math.abs(n) >= 1000 ? 0 : Math.abs(n) >= 10 ? 1 : 2);
  return Math.abs(n).toLocaleString("en-US", {
    minimumFractionDigits: decimals ?? 0,
    maximumFractionDigits: d,
  });
}

/** An amount of money: $1,234 or 1,234 SEK. */
export function money(n: number, currency = "$", decimals?: number): string {
  if (!Number.isFinite(n)) return "-";
  const d = decimals ?? (Number.isInteger(n) || Math.abs(n) >= 1000 ? 0 : 2);
  const digits = Math.abs(n).toLocaleString("en-US", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });
  const sign = n < 0 ? "−" : "";
  return isCurrency(currency) ? `${sign}${currency}${digits}` : `${sign}${digits} ${currency}`;
}

/** A number with its unit: $1,200, 4.5%, 30 years. */
export function quantity(n: number, unit?: string, decimals?: number): string {
  if (!Number.isFinite(n)) return "-";
  if (isCurrency(unit)) return money(n, unit, decimals);
  const text = `${n < 0 ? "−" : ""}${grouped(n, decimals)}`;
  return !unit ? text : /^[%°]/.test(unit) ? `${text}${unit}` : `${text} ${unit}`;
}

/** A finite number from a prop, or null (a value still streaming in, a missing one, or text). */
export function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string" || !/^\s*-?[\d,]*\.?\d+\s*$/.test(v)) return null;
  const n = Number(v.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}
