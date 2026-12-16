// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
/**
 * Views of time, cost and priority: spans on a shared axis (Gantt), a call
 * tree by cost (Flame), and items placed on two judgement axes (Quadrant).
 */

import { T, part, plural, useGT } from "gt-react";
import { useState } from "react";
import type { ElementNode } from "./parser.ts";
import {
  Legend,
  fmt,
  niceTicks,
  rowsOf,
  seriesColor,
  slotter,
  toNumber,
  withUnit,
} from "./chartkit.tsx";
import { list, oneOf, opt, str, tone, type Tone } from "./util.ts";

const TONE_MARK: Partial<Record<Tone, string>> = { success: "✓", warning: "!", danger: "×" };
const DAY = 864e5;

// ── Gantt ───────────────────────────────────────────────────────────────────

interface Span {
  label: string;
  start: number;
  end: number;
  depth: number;
  group: number | null;
  tone: Tone;
  progress: number | null;
}

const shortDate = (t: number) =>
  new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });

/** Tick positions for a date axis: whole days, weeks or months, whichever gives at most eight. */
function dateTicks(min: number, max: number): number[] {
  const days = (max - min) / DAY;
  const step = [1, 2, 7, 14].find((s) => days / s <= 8);
  const ticks: number[] = [];
  if (step) {
    for (let t = min; t <= max + 1; t += step * DAY) ticks.push(t);
    return ticks;
  }
  const every = Math.max(1, Math.ceil(days / 30 / 8));
  const d = new Date(min);
  let cur = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + (d.getUTCDate() > 1 ? 1 : 0), 1);
  while (cur <= max) {
    ticks.push(cur);
    const c = new Date(cur);
    cur = Date.UTC(c.getUTCFullYear(), c.getUTCMonth() + every, 1);
  }
  return ticks;
}

export function Gantt({ node }: { node: ElementNode }) {
  const gt = useGT();
  const other = gt({ context: "everything else in a list or chart" })`Other`;
  const unit = opt(node.props.unit);
  const [hover, setHover] = useState<number | null>(null);

  const model = (() => {
    const rows = rowsOf(node.props.items);
    const isNumber = (v: unknown) =>
      typeof v === "number" || /^\s*-?[\d.,]+\s*$/.test(String(v ?? ""));
    // Times are plain numbers (a trace, in `unit`) or dates (a schedule); one item with a real date decides it.
    const dates = rows.some((r) => {
      const v = r.start ?? r.at;
      return v != null && !isNumber(v) && Number.isFinite(Date.parse(String(v)));
    });
    const parse = (v: unknown) => (dates ? Date.parse(String(v)) : isNumber(v) ? toNumber(v) : NaN);
    const groups = slotter(other);
    const byId = new Map<string, Record<string, unknown>>();
    for (const r of rows) byId.set(str(r.id ?? r.label), r);
    const depthOf = (r: Record<string, unknown>) => {
      let depth = 0;
      for (let cur = r; cur.parent != null && depth < 6; depth++) {
        const up = byId.get(str(cur.parent));
        if (!up || up === r) break;
        cur = up;
      }
      return depth;
    };
    const spans: Span[] = [];
    for (const r of rows) {
      const start = parse(r.start ?? r.at);
      if (!Number.isFinite(start)) continue; // an item still arriving
      let end = start;
      if (r.end != null) {
        const e = parse(r.end);
        // A bare end date means "through that day".
        if (Number.isFinite(e)) end = dates && !/[T:]/.test(String(r.end)) ? e + DAY : e;
      } else if (r.duration != null) end = start + toNumber(r.duration) * (dates ? DAY : 1);
      spans.push({
        label: str(r.label ?? r.name ?? r.title),
        start,
        end: Math.max(end, start),
        depth: depthOf(r),
        group: r.group == null ? null : groups.of(r.group),
        tone: tone(r.tone),
        progress: r.progress == null ? null : Math.min(Math.max(toNumber(r.progress), 0), 100),
      });
    }
    if (!spans.length) return null;
    const lo = Math.min(...spans.map((s) => s.start));
    const hi = Math.max(...spans.map((s) => s.end));
    let ticks: number[];
    let min = lo;
    let max = hi > lo ? hi : lo + (dates ? DAY : 1);
    if (dates) ticks = dateTicks(min, max);
    else {
      ticks = niceTicks(Math.min(lo, 0) === 0 && lo < (hi - lo) * 0.5 ? 0 : lo, max, 5);
      min = ticks[0];
      max = ticks[ticks.length - 1];
    }
    return { spans, dates, min, max, ticks, groups: groups.names };
  })();

  if (!model) return <div className="g-skeleton" style={{ height: 120 }} />;
  const { spans, dates, min, max, ticks } = model;
  const pct = (t: number) => ((t - min) / (max - min)) * 100;
  const when = (t: number) => (dates ? shortDate(t) : withUnit(t, unit));
  const length = (s: Span) => {
    if (!dates) return withUnit(s.end - s.start, unit);
    const days = Math.round((s.end - s.start) / DAY);
    return gt`${plural({ count: days }, { one: part`${{ count: days }} day`, other: part`${{ count: days }} days` })}`;
  };
  const shown = hover != null ? spans[hover] : null;

  return (
    <figure className="g-chart g-gantt">
      {node.props.title != null && (
        <figcaption className="g-chart-title">{str(node.props.title)}</figcaption>
      )}
      {model.groups.length > 1 && <Legend names={model.groups} />}
      <div className="g-gantt-grid" onMouseLeave={() => setHover(null)}>
        <div />
        <div className="g-gantt-axis">
          {ticks.map((t, i) => (
            <span
              key={t}
              style={{ left: `${pct(t)}%` }}
              className={pct(t) > 96 ? "is-last" : i === 0 && pct(t) < 4 ? "is-first" : ""}
            >
              {dates ? shortDate(t) : fmt(t)}
            </span>
          ))}
        </div>
        {spans.map((s, i) => {
          const color = s.tone !== "neutral" ? `var(--${s.tone})` : seriesColor(s.group ?? 0);
          const left = pct(s.start);
          const width = pct(s.end) - left;
          const point = s.end === s.start;
          const side = left + width < 82 ? "after" : left > 18 ? "before" : "none";
          return (
            <div
              // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
              key={i}
              className={`g-gantt-row${hover === i ? " is-hover" : ""}`}
              onMouseEnter={() => setHover(i)}
            >
              {/* oxlint-disable-next-line t3code/no-native-title-tooltip -- full text of a clipped label; a chart has too many for a tooltip each */}
              <div className="g-gantt-label" style={{ paddingLeft: s.depth * 14 }} title={s.label}>
                {TONE_MARK[s.tone] && <b className={`g-tone-${s.tone}`}>{TONE_MARK[s.tone]} </b>}
                {s.label}
              </div>
              <div className="g-gantt-track">
                {ticks.map((t) => (
                  <i key={t} className="g-gantt-tick" style={{ left: `${pct(t)}%` }} />
                ))}
                {point ? (
                  <span className="g-gantt-point" style={{ left: `${left}%`, background: color }} />
                ) : (
                  <span
                    className="g-gantt-bar"
                    style={{
                      left: `${left}%`,
                      width: `${width}%`,
                      background:
                        s.progress == null
                          ? color
                          : `color-mix(in oklab, ${color} 32%, var(--surface))`,
                    }}
                  >
                    {s.progress != null && (
                      <span style={{ width: `${s.progress}%`, background: color }} />
                    )}
                  </span>
                )}
                {side !== "none" && (
                  <span
                    className="g-gantt-value"
                    style={
                      side === "after"
                        ? { left: `calc(${left + width}% + ${point ? 11 : 7}px)` }
                        : { right: `calc(${100 - left}% + ${point ? 11 : 7}px)` }
                    }
                  >
                    {point
                      ? when(s.start)
                      : s.progress != null
                        ? `${Math.round(s.progress)}%`
                        : length(s)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="g-heat-foot">
        {shown ? (
          <span>
            {shown.label}
            <b>
              {shown.end === shown.start
                ? when(shown.start)
                : `${when(shown.start)} → ${when(dates ? shown.end - DAY : shown.end)}`}
            </b>
            {shown.end !== shown.start && <span className="g-foot-extra">{length(shown)}</span>}
            {shown.progress != null && (
              <span className="g-foot-extra">
                {gt`${{ percent: Math.round(shown.progress) }}% done`}
              </span>
            )}
          </span>
        ) : (
          <span>
            {gt`${plural({ count: spans.length }, { one: part`${{ count: spans.length }} item`, other: part`${{ count: spans.length }} items` })}`}{" "}
            · {when(min)} → {when(dates ? max - DAY : max)}
          </span>
        )}
      </div>
    </figure>
  );
}

// ── Flame ───────────────────────────────────────────────────────────────────

interface Frame {
  path: string;
  name: string;
  value: number;
  self: number;
  depth: number;
  /** Left edge and width as fractions of the root. */
  x: number;
  w: number;
  parent: Frame | null;
}

const MAX_FRAMES = 1500;

export function Flame({ node }: { node: ElementNode }) {
  const gt = useGT();
  const unit = opt(node.props.unit);
  const variant = oneOf(node.props.variant, ["icicle", "flame"] as const);
  const [zoom, setZoom] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);

  const frames = (() => {
    interface Raw {
      name: string;
      value: number;
      kids: Raw[];
    }
    const read = (raw: unknown, depth: number): Raw | null => {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
      const it = raw as Record<string, unknown>;
      const name = str(it.name ?? it.label).trim();
      if (!name) return null;
      const kids =
        depth < 40
          ? list(it.children)
              .map((k) => read(k, depth + 1))
              .filter((k): k is Raw => !!k)
          : [];
      // A frame is at least as large as its children; with no value of its own it is their sum.
      return {
        name,
        kids,
        value: Math.max(
          toNumber(it.value),
          kids.reduce((a, k) => a + k.value, 0),
        ),
      };
    };
    const data = node.props.data;
    const roots = (Array.isArray(data) ? data : [data])
      .map((r) => read(r, 0))
      .filter((r): r is Raw => !!r);
    if (!roots.length) return [];
    const root: Raw =
      roots.length === 1
        ? roots[0]
        : { name: "all", kids: roots, value: roots.reduce((a, k) => a + k.value, 0) };
    const out: Frame[] = [];
    const place = (
      r: Raw,
      path: string,
      depth: number,
      x: number,
      w: number,
      parent: Frame | null,
    ) => {
      if (out.length >= MAX_FRAMES) return;
      const frame: Frame = {
        path,
        name: r.name,
        value: r.value,
        self: Math.max(r.value - r.kids.reduce((a, k) => a + k.value, 0), 0),
        depth,
        x,
        w,
        parent,
      };
      out.push(frame);
      let at = x;
      r.kids.forEach((k, i) => {
        const kw = r.value > 0 ? (k.value / r.value) * w : 0;
        if (kw > 0) place(k, `${path}.${i}`, depth + 1, at, kw, frame);
        at += kw;
      });
    };
    if (root.value > 0) place(root, "0", 0, 0, 1, null);
    return out;
  })();

  if (!frames.length) return <div className="g-skeleton" style={{ height: 120 }} />;

  const root = frames[0];
  const focus = frames.find((f) => f.path === zoom) ?? root;
  const ancestors = new Set<Frame>();
  for (let f = focus.parent; f; f = f.parent) ancestors.add(f);
  const visible = frames.filter(
    (f) => ancestors.has(f) || f === focus || f.path.startsWith(`${focus.path}.`),
  );
  const depth = Math.max(...visible.map((f) => f.depth));
  const maxSelf = Math.max(...frames.map((f) => f.self), 1e-9);
  const ROW = 24;
  const shown = frames.find((f) => f.path === hover);

  return (
    <figure className="g-chart g-flame">
      {node.props.title != null && (
        <figcaption className="g-chart-title">{str(node.props.title)}</figcaption>
      )}
      <div
        className="g-flame-plot"
        style={{ height: (depth + 1) * ROW }}
        onMouseLeave={() => setHover(null)}
      >
        {visible.map((f) => {
          const above = ancestors.has(f);
          const left = above ? 0 : (f.x - focus.x) / focus.w;
          const width = above ? 1 : f.w / focus.w;
          if (width < 0.002) return null;
          // Sequential: the more of the time a frame spends in its own code, the stronger the fill.
          const heat = Math.sqrt(f.self / maxSelf);
          return (
            <button
              key={f.path}
              type="button"
              className={`g-flame-frame${above ? " is-above" : ""}${hover === f.path ? " is-hover" : ""}`}
              style={{
                left: `${left * 100}%`,
                width: `${width * 100}%`,
                top: (variant === "flame" ? depth - f.depth : f.depth) * ROW,
                background: `color-mix(in oklab, var(--series-1) ${Math.round(12 + heat * 44)}%, var(--surface-2))`,
              }}
              onMouseEnter={() => setHover(f.path)}
              onFocus={() => setHover(f.path)}
              onClick={() => setZoom(f === focus ? (f.parent?.path ?? null) : f.path)}
            >
              <span>{f.name}</span>
            </button>
          );
        })}
      </div>
      <div className="g-heat-foot g-flame-foot">
        {shown ? (
          <span>
            {shown.name}
            <b>{withUnit(shown.value, unit)}</b>
            <span className="g-foot-extra">
              {gt`${{ percent: fmt((shown.value / root.value) * 100) }}% of total`}
            </span>
            <span className="g-foot-extra">
              {gt({
                context: "time a frame spends in its own code",
              })`self ${{ value: withUnit(shown.self, unit) }}`}
            </span>
          </span>
        ) : (
          <span>
            {focus === root
              ? gt`Width is total time; a stronger fill means more time in the frame itself. Click a frame to zoom.`
              : gt`Zoomed into ${{ name: focus.name }}.`}
          </span>
        )}
        {focus !== root && (
          <button type="button" className="g-copy" onClick={() => setZoom(null)}>
            <T>Reset zoom</T>
          </button>
        )}
      </div>
    </figure>
  );
}

// ── Quadrant ────────────────────────────────────────────────────────────────

export function Quadrant({ node }: { node: ElementNode }) {
  const [hover, setHover] = useState<number | null>(null);
  const names = list(node.props.quadrants).map((q) => str(q));
  const xLabel = opt(node.props.xLabel);
  const yLabel = opt(node.props.yLabel);

  const items = (() => {
    const rows = rowsOf(node.props.items).filter((r) => r.x != null && r.y != null);
    const peak = Math.max(0, ...rows.flatMap((r) => [toNumber(r.x), toNumber(r.y)]));
    const scale = peak <= 1 ? 1 : peak <= 10 ? 10 : 100;
    const clamp = (v: unknown) => Math.min(Math.max(toNumber(v) / scale, 0), 1) * 100;
    return rows.map((r) => ({
      label: str(r.label ?? r.name),
      note: opt(r.note),
      x: clamp(r.x),
      y: clamp(r.y),
      tone: tone(r.tone),
    }));
  })();

  const shown = hover != null ? items[hover] : null;
  return (
    <figure className="g-chart g-quadrant">
      {node.props.title != null && (
        <figcaption className="g-chart-title">{str(node.props.title)}</figcaption>
      )}
      {yLabel && <div className="g-quad-axis">↑ {yLabel}</div>}
      <div className="g-quad-plot" onMouseLeave={() => setHover(null)}>
        {[0, 1, 2, 3].map((q) => (
          <div key={q} className={`g-quad-cell is-q${q}`}>
            {names[q] && <span>{names[q]}</span>}
          </div>
        ))}
        {items.map((it, i) => (
          <div
            // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
            key={i}
            className={`g-quad-item${it.x > 62 ? " is-left" : ""}${hover === i ? " is-hover" : ""}${it.tone !== "neutral" ? ` g-quad-${it.tone}` : ""}`}
            style={{ left: `${4 + it.x * 0.92}%`, bottom: `${5 + it.y * 0.9}%` }}
            onMouseEnter={() => setHover(i)}
          >
            <i />
            <span>{it.label}</span>
          </div>
        ))}
      </div>
      {xLabel && <div className="g-quad-axis is-x">{xLabel} →</div>}
      <div className="g-heat-foot">
        {shown ? (
          <span>
            {shown.label}
            {shown.note && <span className="g-foot-extra">{shown.note}</span>}
          </span>
        ) : (
          <span>
            {items.length} {items.length === 1 ? "item" : "items"}
          </span>
        )}
      </div>
    </figure>
  );
}
