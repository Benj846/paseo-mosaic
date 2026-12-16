// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
/**
 * Chart types for data that is not one value per category. Colour follows charts.tsx: categorical
 * slots in fixed order for identity, one hue for magnitude, text in text colours.
 */

import { T, Var, part, plural, useGT } from "gt-react";
import { useState } from "react";
import {
  Legend,
  fitText,
  fmt,
  niceTicks,
  rowsOf,
  seriesColor,
  slotter,
  toNumber,
  useWidth,
  withUnit,
  type Normalized,
} from "./chartkit.tsx";
import { layoutSankey, squarify } from "./layout.ts";

/** One hue, receding to the surface at the low end. `t` is 0…1. */
const sequential = (t: number) =>
  `color-mix(in oklab, var(--series-1) ${Math.round(10 + 90 * Math.min(Math.max(t, 0), 1))}%, var(--surface-2))`;

// ── Radar ───────────────────────────────────────────────────────────────────

export function RadarChart({ d, unit }: { d: Normalized; unit?: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const n = d.labels.length;
  // Wider than it is tall: the axis labels sit beside the plot, so they need the width more than the plot does.
  const S = 300;
  const W = Math.min(Math.max(width, 240), 560);
  const cx = W / 2;
  const c = S / 2;
  const R = Math.min(c - 30, W / 2 - 70);
  const ticks = niceTicks(0, Math.max(...d.series.flatMap((s) => s.values), 1), 4).filter(
    (t) => t > 0,
  );
  const max = ticks[ticks.length - 1];
  const angle = (i: number) => -Math.PI / 2 + (i / n) * Math.PI * 2;
  const at = (i: number, v: number) => ({
    x: cx + Math.cos(angle(i)) * (Math.max(v, 0) / max) * R,
    y: c + Math.sin(angle(i)) * (Math.max(v, 0) / max) * R,
  });
  const ring = (v: number) => d.labels.map((_, i) => `${at(i, v).x},${at(i, v).y}`).join(" ");

  return (
    <>
      {d.series.length > 1 && <Legend names={d.series.map((s) => s.name)} />}
      <div
        ref={ref}
        className="g-radar"
        style={{ height: S }}
        onMouseMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const a =
            Math.atan2(e.clientY - box.top - c, e.clientX - box.left - box.width / 2) + Math.PI / 2;
          setHover(((Math.round((a / (Math.PI * 2)) * n) % n) + n) % n);
        }}
        onMouseLeave={() => setHover(null)}
      >
        {width > 0 && (
          <svg width={W} height={S} role="img">
            {ticks.map((t) => (
              <polygon key={t} points={ring(t)} className="g-gridline" fill="none" />
            ))}
            {d.labels.map((label, i) => {
              const edge = at(i, max);
              const cos = Math.cos(angle(i));
              const sin = Math.sin(angle(i));
              return (
                // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                <g key={i}>
                  <line
                    x1={cx}
                    y1={c}
                    x2={edge.x}
                    y2={edge.y}
                    className={hover === i ? "g-crosshair" : "g-gridline"}
                  />
                  <text
                    x={cx + cos * (R + 10)}
                    y={c + sin * (R + 10)}
                    dy={sin > 0.5 ? "0.8em" : sin < -0.5 ? "-0.2em" : "0.32em"}
                    textAnchor={cos > 0.3 ? "start" : cos < -0.3 ? "end" : "middle"}
                    className={`g-axis${hover === i ? " g-axis-on" : ""}`}
                  >
                    {fitText(
                      label,
                      Math.abs(cos) > 0.3 ? cx - Math.abs(cos) * (R + 10) - 2 : 140,
                      "11px system-ui",
                    )}
                  </text>
                </g>
              );
            })}
            {ticks.slice(0, -1).map((t) => (
              <text key={t} x={cx + 4} y={at(0, t).y} dy="-0.25em" className="g-axis">
                {fmt(t)}
              </text>
            ))}
            {d.series.map((s, si) => (
              <g key={s.name}>
                <polygon
                  points={s.values.map((v, i) => `${at(i, v).x},${at(i, v).y}`).join(" ")}
                  fill={seriesColor(si)}
                  fillOpacity={0.12}
                  stroke={seriesColor(si)}
                  strokeWidth={2}
                  strokeLinejoin="round"
                />
                {s.values.map((v, i) => (
                  <circle
                    // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                    key={i}
                    cx={at(i, v).x}
                    cy={at(i, v).y}
                    r={i === hover ? 4.5 : 3}
                    fill={seriesColor(si)}
                    stroke="var(--surface)"
                    strokeWidth={2}
                  />
                ))}
              </g>
            ))}
          </svg>
        )}
        {hover != null && width > 0 && (
          <div
            className="g-tooltip"
            style={Math.cos(angle(hover)) > 0 ? { left: 0 } : { right: 0 }}
          >
            <div className="g-tooltip-title">{d.labels[hover]}</div>
            {d.series.map((s, si) => (
              <div key={s.name} className="g-tooltip-row">
                <i style={{ background: seriesColor(si) }} />
                {d.series.length > 1 && <span>{s.name}</span>}
                <b>{withUnit(s.values[hover], unit)}</b>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

// ── Funnel ──────────────────────────────────────────────────────────────────

export function FunnelChart({ d, unit }: { d: Normalized; unit?: string }) {
  const gt = useGT();
  const values = d.series[0].values.map((v) => Math.max(v, 0));
  const max = Math.max(...values, 0) || 1;
  const first = values[0] || 1;
  return (
    <div className="g-funnel">
      {d.labels.map((label, i) => (
        // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
        <div key={i} className="g-funnel-row">
          {/* oxlint-disable-next-line t3code/no-native-title-tooltip -- full text of a clipped label; a chart has too many for a tooltip each */}
          <div className="g-bar-label" title={label}>
            {label}
          </div>
          <div className="g-funnel-track">
            <div
              style={{ width: `${(values[i] / max) * 100}%` }}
              // oxlint-disable-next-line t3code/no-native-title-tooltip -- full text of a clipped label; a chart has too many for a tooltip each
              title={`${label}: ${withUnit(values[i], unit)}`}
            />
          </div>
          <div className="g-funnel-value">
            <b>{withUnit(values[i], unit)}</b>
            <span>
              {i === 0
                ? gt({ context: "first stage of a funnel chart" })`start`
                : gt`${{ percent: fmt((values[i] / first) * 100) }}% of start`}
            </span>
            {i > 0 && values[i - 1] > 0 && (
              <span className="g-funnel-step">
                {gt`${{ percent: fmt((values[i] / values[i - 1]) * 100) }}% of previous`}
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Treemap ─────────────────────────────────────────────────────────────────

export function TreemapChart({ data, unit }: { data: unknown; unit?: string }) {
  const gt = useGT();
  const other = gt({ context: "everything else in a list or chart" })`Other`;
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const H = 280;

  const model = (() => {
    const groups = slotter(other);
    const items = rowsOf(data)
      .map((r) => ({
        label: String(r.label ?? r.name ?? ""),
        value: toNumber(r.value),
        group: r.group == null ? null : groups.of(r.group),
      }))
      .filter((it) => it.value > 0);
    return { items, groups: groups.names, total: items.reduce((a, it) => a + it.value, 0) };
  })();

  const cells = (() => {
    const { items, groups } = model;
    const frame = { x: 0, y: 0, w: width, h: H };
    if (!width) return [];
    if (!groups.length)
      return squarify(
        items.map((it) => it.value),
        frame,
      );
    // Two levels: an area per group, then that group's items inside it.
    const boxes = squarify(
      groups.map((_, g) => items.filter((it) => it.group === g).reduce((a, it) => a + it.value, 0)),
      frame,
    );
    const out = items.map(() => ({ x: 0, y: 0, w: 0, h: 0 }));
    groups.forEach((_, g) => {
      const members = items.map((it, i) => ({ it, i })).filter((m) => m.it.group === g);
      squarify(
        members.map((m) => m.it.value),
        boxes[g],
      ).forEach((b, k) => (out[members[k].i] = b));
    });
    return out;
  })();

  if (!model.items.length) return <div className="g-skeleton" style={{ height: 120 }} />;
  const shown = hover != null ? model.items[hover] : null;

  return (
    <>
      {model.groups.length > 1 && <Legend names={model.groups} />}
      <div
        ref={ref}
        className="g-treemap"
        style={{ height: H }}
        onMouseLeave={() => setHover(null)}
      >
        {cells.map((b, i) => {
          const it = model.items[i];
          if (b.w < 3 || b.h < 3) return null;
          return (
            // Cells are inset by 1px each, which leaves a 2px gap in the surface colour between neighbours.
            <div
              // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
              key={i}
              className={`g-treemap-cell${hover === i ? " is-hover" : ""}`}
              style={{
                left: b.x + 1,
                top: b.y + 1,
                width: b.w - 2,
                height: b.h - 2,
                ["--hue" as string]: seriesColor(it.group ?? 0),
              }}
              onMouseEnter={() => setHover(i)}
            >
              {b.w > 58 && b.h > 26 && <span className="g-treemap-label">{it.label}</span>}
              {b.w > 58 && b.h > 44 && (
                <span className="g-treemap-value">{withUnit(it.value, unit)}</span>
              )}
            </div>
          );
        })}
      </div>
      <div className="g-heat-foot">
        {shown ? (
          <span>
            {shown.group != null && model.groups.length > 1
              ? `${model.groups[shown.group]} · `
              : ""}
            {shown.label}
            <b>{withUnit(shown.value, unit)}</b>
            <span className="g-foot-extra">
              {gt`${{ percent: fmt((shown.value / model.total) * 100) }}% of total`}
            </span>
          </span>
        ) : (
          <span>
            {gt`${plural(
              { count: model.items.length },
              {
                one: part`${{ count: model.items.length }} item`,
                other: part`${{ count: model.items.length }} items`,
              },
            )}`}{" "}
            ·{" "}
            <T context="sum of a chart, after the number of items">
              total{" "}
              <b>
                <Var>{withUnit(model.total, unit)}</Var>
              </b>
            </T>
          </span>
        )}
      </div>
    </>
  );
}

// ── Sankey ──────────────────────────────────────────────────────────────────

export function SankeyChart({ data, unit }: { data: unknown; unit?: string }) {
  const gt = useGT();
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<{ link?: number; node?: string } | null>(null);

  const links = rowsOf(data)
    .filter((r) => (r.from ?? r.source) != null && (r.to ?? r.target) != null && r.value != null)
    .map((r) => ({
      from: String(r.from ?? r.source),
      to: String(r.to ?? r.target),
      value: toNumber(r.value),
    }));
  const names = new Set(links.flatMap((l) => [l.from, l.to]));
  const H = Math.min(Math.max(names.size * 30, 200), 380);
  const layout = layoutSankey(links, width, H - 8);

  if (!links.length) return <div className="g-skeleton" style={{ height: 120 }} />;
  const lastColumn = Math.max(0, ...layout.nodes.map((n) => n.column));
  const lit = (i: number, from: string, to: string) =>
    hover == null || hover.link === i || hover.node === from || hover.node === to;
  const shownLink =
    hover?.link != null ? layout.ribbons.find((r) => r.index === hover.link) : undefined;
  const shownNode = hover?.node != null ? layout.nodes.find((n) => n.id === hover.node) : undefined;

  return (
    <>
      <div ref={ref} className="g-sankey" style={{ height: H }} onMouseLeave={() => setHover(null)}>
        {width > 0 && (
          <svg width={width} height={H} role="img">
            <g transform="translate(0,4)">
              {layout.ribbons.map((rb) => {
                const x0 = rb.from.x + rb.from.w;
                const x1 = rb.to.x;
                const m = (x0 + x1) / 2;
                const t = Math.max(rb.thick, 1);
                return (
                  <path
                    key={rb.index}
                    className={`g-sankey-link${lit(rb.index, rb.from.id, rb.to.id) ? "" : " is-dim"}${hover?.link === rb.index ? " is-hover" : ""}`}
                    d={`M${x0},${rb.y0} C${m},${rb.y0} ${m},${rb.y1} ${x1},${rb.y1} V${rb.y1 + t} C${m},${rb.y1 + t} ${m},${rb.y0 + t} ${x0},${rb.y0 + t} Z`}
                    onMouseEnter={() => setHover({ link: rb.index })}
                  />
                );
              })}
              {layout.nodes.map((n) => {
                const right = n.column === lastColumn && lastColumn > 0;
                return (
                  <g
                    key={n.id}
                    onMouseEnter={() => setHover({ node: n.id })}
                    className={
                      hover?.node != null && hover.node !== n.id
                        ? "g-sankey-node is-dim"
                        : "g-sankey-node"
                    }
                  >
                    <rect x={n.x} y={n.y} width={n.w} height={Math.max(n.h, 2)} rx={2} />
                    <text
                      x={right ? n.x - 7 : n.x + n.w + 7}
                      y={n.y + n.h / 2}
                      dy="0.32em"
                      textAnchor={right ? "end" : "start"}
                    >
                      {fitText(n.id, Math.max(width / (lastColumn + 1) - 60, 60), "12px system-ui")}
                      <tspan className="g-axis" dx={6}>
                        {fmt(n.value)}
                      </tspan>
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        )}
      </div>
      <div className="g-heat-foot">
        {shownLink ? (
          <span>
            {shownLink.from.id} → {shownLink.to.id}
            <b>{withUnit(shownLink.value, unit)}</b>
            <span className="g-foot-extra">
              {gt`${{ percent: fmt((shownLink.value / (shownLink.from.value || 1)) * 100) }}% of ${{ stage: shownLink.from.id }}`}
            </span>
          </span>
        ) : shownNode ? (
          <span>
            {shownNode.id}
            <b>{withUnit(shownNode.value, unit)}</b>
          </span>
        ) : (
          <span>
            <T>Width is volume. Hover a band or a stage for its figure.</T>
          </span>
        )}
      </div>
    </>
  );
}

// ── Calendar ────────────────────────────────────────────────────────────────

const DAY = 864e5;
const MAX_WEEKS = 53;
const weekday = (t: number) =>
  new Date(t).toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" });

export function CalendarChart({ data, unit }: { data: unknown; unit?: string }) {
  const gt = useGT();
  const [hover, setHover] = useState<number | null>(null);
  const model = (() => {
    const byDay = new Map<number, number>();
    for (const r of rowsOf(data)) {
      const t = Date.parse(String(r.date ?? r.x ?? r.label ?? ""));
      if (!Number.isFinite(t) || r.value == null) continue;
      const day = Math.floor(t / DAY) * DAY;
      byDay.set(day, (byDay.get(day) ?? 0) + toNumber(r.value));
    }
    if (!byDay.size) return null;
    const last = Math.max(...byDay.keys());
    // Weeks start on Monday. A range longer than a year keeps its most recent 53 weeks.
    const monday = (t: number) => t - ((new Date(t).getUTCDay() + 6) % 7) * DAY;
    const first = Math.max(Math.min(...byDay.keys()), monday(last) - (MAX_WEEKS - 1) * 7 * DAY);
    const start = monday(first);
    const weeks = Math.round((monday(last) - start) / (7 * DAY)) + 1;
    const values = [...byDay].filter(([t]) => t >= first).map(([, v]) => v);
    return { byDay, first, last, start, weeks, min: Math.min(...values), max: Math.max(...values) };
  })();

  if (!model) return <div className="g-skeleton" style={{ height: 120 }} />;
  const { byDay, first, last, start, weeks, min, max } = model;
  const heat = (v: number) => sequential(max === min ? 1 : (v - min) / (max - min));
  const months = Array.from({ length: weeks }, (_, w) => {
    const d = new Date(start + w * 7 * DAY);
    const prev = new Date(start + (w - 1) * 7 * DAY);
    return w === 0 || d.getUTCMonth() !== prev.getUTCMonth()
      ? d.toLocaleDateString(undefined, { month: "short", timeZone: "UTC" })
      : "";
  });
  const hv = hover != null ? byDay.get(hover) : undefined;

  return (
    <>
      <div className="g-cal-scroll">
        <div className="g-cal" onMouseLeave={() => setHover(null)}>
          <div className="g-cal-days">
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i}>{i % 2 === 0 && i < 6 ? weekday(start + i * DAY) : ""}</span>
            ))}
          </div>
          <div>
            <div className="g-cal-months" style={{ gridTemplateColumns: `repeat(${weeks}, 12px)` }}>
              {months.map((m, i) => (
                // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                <span key={i}>{months[i + 1] ? "" : m}</span>
              ))}
            </div>
            <div className="g-cal-grid">
              {Array.from({ length: weeks * 7 }, (_, i) => {
                const t = start + i * DAY;
                if (t < first || t > last) return <i key={i} className="is-out" />;
                const v = byDay.get(t);
                return (
                  <i
                    key={i}
                    className={`${v == null ? "is-empty" : ""}${hover === t ? " is-hover" : ""}`}
                    style={v == null ? undefined : { background: heat(v) }}
                    onMouseEnter={() => setHover(t)}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <div className="g-heat-foot">
        {hover != null ? (
          <span>
            {new Date(hover).toLocaleDateString(undefined, {
              weekday: "short",
              month: "short",
              day: "numeric",
              year: "numeric",
              timeZone: "UTC",
            })}
            <b>{hv == null ? gt`no data` : withUnit(hv, unit)}</b>
          </span>
        ) : (
          <span className="g-heat-scale">
            {withUnit(min, unit)}
            <i style={{ background: `linear-gradient(90deg, ${heat(min)}, ${heat(max)})` }} />
            {withUnit(max, unit)}
          </span>
        )}
      </div>
    </>
  );
}

// ── Histogram ───────────────────────────────────────────────────────────────

/** Bins raw values into equal, round-numbered ranges. Returns the bins as a one-series dataset plus the figures for a summary. */
export function histogram(
  data: unknown,
  binsProp: unknown,
): { d: Normalized; count: number; median: string; low: string; high: string } | null {
  const values = (Array.isArray(data) ? data : [])
    .map((v) => (v && typeof v === "object" ? (v as Record<string, unknown>).value : v))
    .filter((v) => v != null && v !== "")
    .map(toNumber)
    .sort((a, b) => a - b);
  if (values.length < 2) return null;
  const lo = values[0];
  const hi = values[values.length - 1];
  const want =
    Number(binsProp) > 0
      ? Math.min(Math.round(Number(binsProp)), 40)
      : Math.min(Math.max(Math.ceil(Math.log2(values.length)) + 1, 5), 24);
  const edges = niceTicks(lo, hi, want);
  while (edges.length > 2 && edges[edges.length - 2] > hi) edges.pop();
  const counts = Array.from({ length: edges.length - 1 }, () => 0);
  for (const v of values)
    counts[
      Math.min(Math.max(Math.floor((v - edges[0]) / (edges[1] - edges[0])), 0), counts.length - 1)
    ]++;
  const median =
    values.length % 2
      ? values[(values.length - 1) / 2]
      : (values[values.length / 2 - 1] + values[values.length / 2]) / 2;
  return {
    d: {
      labels: counts.map((_, i) => `${fmt(edges[i])}–${fmt(edges[i + 1])}`),
      series: [{ name: "count", values: counts }],
    },
    count: values.length,
    median: fmt(median),
    low: fmt(lo),
    high: fmt(hi),
  };
}
