// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
/** Helpers shared by every chart and diagram: number formatting, axis ticks, the series colour slots, width measurement. */

import { useLayoutEffect, useRef, useState } from "react";
import { observeResize } from "../lib/observeResize.ts";

export const MAX_SERIES = 8;
export const seriesColor = (i: number) => `var(--series-${(i % MAX_SERIES) + 1})`;

export interface Normalized {
  labels: string[];
  series: { name: string; values: number[] }[];
}

export const toNumber = (v: unknown): number => {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const n = parseFloat(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

export function normalize(data: unknown, seriesProp: unknown): Normalized {
  const rows = (Array.isArray(data) ? data : []).filter(
    (r): r is Record<string, unknown> => !!r && typeof r === "object",
  );
  const labelKey =
    ["label", "name", "x", "date", "category"].find((k) => rows.some((r) => k in r)) ?? "label";
  let keys = Array.isArray(seriesProp) ? seriesProp.map(String) : [];
  if (!keys.length) {
    keys = rows.some((r) => "value" in r)
      ? ["value"]
      : [...new Set(rows.flatMap((r) => Object.keys(r)))].filter(
          (k) => k !== labelKey && rows.some((r) => typeof r[k] === "number"),
        );
  }
  keys = keys.slice(0, MAX_SERIES);
  return {
    labels: rows.map((r, i) => String(r[labelKey] ?? i + 1)),
    series: keys.map((k) => ({ name: k, values: rows.map((r) => toNumber(r[k])) })),
  };
}

export const fmt = (n: number) => {
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${+(n / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${+(n / 1e6).toFixed(1)}M`;
  if (abs >= 1e4) return `${+(n / 1e3).toFixed(1)}k`;
  return String(+n.toFixed(abs < 10 ? 2 : 1));
};
export const withUnit = (n: number, unit?: string) =>
  unit
    ? /^[%°]/.test(unit)
      ? `${fmt(n)}${unit}`
      : /^[$€£¥]/.test(unit)
        ? `${unit}${fmt(n)}`
        : `${fmt(n)} ${unit}`
    : fmt(n);

/** Round axis ticks covering [min, max]. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) max = min + 1;
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 0.999; v += step) ticks.push(+v.toPrecision(12));
  return ticks;
}

export function Legend({ names }: { names: string[] }) {
  return (
    <div className="g-legend">
      {names.map((n, i) => (
        <span key={n} className="g-legend-item">
          <i style={{ background: seriesColor(i) }} />
          {n}
        </span>
      ))}
    </div>
  );
}

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- follows the size of a DOM node while mounted
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    return observeResize(el, () => setWidth(el.clientWidth));
  }, []);
  return [ref, width] as const;
}

/** Plain-object rows of a data prop; anything else (including a value still streaming in) is dropped. */
export const rowsOf = (data: unknown): Record<string, unknown>[] =>
  (Array.isArray(data) ? data : []).filter(
    (r): r is Record<string, unknown> => !!r && typeof r === "object" && !Array.isArray(r),
  );

/**
 * Assigns each distinct name a categorical slot in order of first appearance.
 * A ninth name is never a generated hue: it shares the last slot, relabelled `other`.
 */
export function slotter(other: string) {
  const names: string[] = [];
  return {
    names,
    of(name: unknown): number {
      const key = String(name);
      let i = names.indexOf(key);
      if (i !== -1) return i;
      if (names.length >= MAX_SERIES) {
        names[MAX_SERIES - 1] = other;
        return MAX_SERIES - 1;
      }
      i = names.push(key) - 1;
      return i;
    },
  };
}

let ruler: CanvasRenderingContext2D | null | undefined;
/** Width of `text` in px at the given CSS font. Falls back to an estimate where there is no canvas (tests). */
export function textWidth(
  text: string,
  font = "13px system-ui, -apple-system, sans-serif",
): number {
  if (ruler === undefined)
    ruler =
      typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  if (!ruler) return text.length * 7;
  ruler.font = font;
  return ruler.measureText(text).width;
}

/** Shortens `text` with an ellipsis until it fits `max` px. */
export function fitText(text: string, max: number, font?: string): string {
  if (textWidth(text, font) <= max) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (textWidth(`${text.slice(0, mid)}…`, font) <= max) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? `${text.slice(0, lo).trimEnd()}…` : "";
}
