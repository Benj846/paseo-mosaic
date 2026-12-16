// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
/**
 * Charts as HTML/SVG. Series take the eight fixed categorical slots in order, never cycled: a ninth
 * folds into "Other". Text is always in text colours; the coloured mark beside it carries identity.
 */

import { T, part, plural, useGT } from "gt-react";
import { useState, type ReactNode } from "react";

import {
  Legend,
  MAX_SERIES,
  fmt,
  niceTicks,
  normalize,
  seriesColor,
  toNumber,
  useWidth,
  withUnit,
  type Normalized,
} from "./chartkit.tsx";
import {
  CalendarChart,
  FunnelChart,
  RadarChart,
  SankeyChart,
  TreemapChart,
  histogram,
} from "./charts-more.tsx";

// ── Bar: horizontal, so category labels of any length stay readable ─────────

function BarChart({ d, unit, stacked }: { d: Normalized; unit?: string; stacked?: boolean }) {
  const multi = d.series.length > 1;
  const totals = d.labels.map((_, i) => d.series.reduce((a, s) => a + Math.max(0, s.values[i]), 0));
  const max =
    (stacked && multi
      ? Math.max(...totals, 0)
      : Math.max(...d.series.flatMap((s) => s.values), 0)) || 1;
  if (stacked && multi) {
    return (
      <>
        <Legend names={d.series.map((s) => s.name)} />
        <div className="g-bars">
          {d.labels.map((label, i) => (
            // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
            <div key={i} className="g-bar-row">
              {/* oxlint-disable-next-line t3code/no-native-title-tooltip -- full text of a clipped label; a chart has too many for a tooltip each */}
              <div className="g-bar-label" title={label}>
                {label}
              </div>
              <div className="g-bar-track">
                {/* Segments are separated by a 2px gap in the surface colour, never by a stroke. */}
                <div className="g-bar-segs" style={{ width: `${(totals[i] / max) * 100}%` }}>
                  {d.series.map((s, si) =>
                    s.values[i] > 0 ? (
                      <div
                        key={s.name}
                        style={{ flex: s.values[i], background: seriesColor(si) }}
                        // oxlint-disable-next-line t3code/no-native-title-tooltip -- full text of a clipped label; a chart has too many for a tooltip each
                        title={`${label} · ${s.name}: ${withUnit(s.values[i], unit)}`}
                      />
                    ) : null,
                  )}
                </div>
                <span className="g-bar-value">{withUnit(totals[i], unit)}</span>
              </div>
            </div>
          ))}
        </div>
      </>
    );
  }
  return (
    <>
      {multi && <Legend names={d.series.map((s) => s.name)} />}
      <div className="g-bars">
        {d.labels.map((label, i) => (
          // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
          <div key={i} className="g-bar-row">
            {/* oxlint-disable-next-line t3code/no-native-title-tooltip -- full text of a clipped label; a chart has too many for a tooltip each */}
            <div className="g-bar-label" title={label}>
              {label}
            </div>
            <div className="g-bar-tracks">
              {d.series.map((s, si) => {
                const v = s.values[i];
                return (
                  <div
                    key={s.name}
                    className="g-bar-track"
                    // oxlint-disable-next-line t3code/no-native-title-tooltip -- full text of a clipped label; a chart has too many for a tooltip each
                    title={`${label}${multi ? ` · ${s.name}` : ""}: ${withUnit(v, unit)}`}
                  >
                    <div
                      className="g-bar"
                      style={{
                        width: `${Math.max(0, (v / max) * 100)}%`,
                        background: seriesColor(si),
                      }}
                    />
                    <span className="g-bar-value">{withUnit(v, unit)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

// ── Column: vertical bars, grouped or stacked, for short ordered labels ─────

/** A bar that is square at the baseline and rounded at its data end. */
export function capped(x: number, y: number, w: number, h: number, r = 4): string {
  const k = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + k}Q${x},${y} ${x + k},${y}H${x + w - k}Q${x + w},${y} ${x + w},${y + k}V${y + h}Z`;
}

function ColumnChart({
  d,
  unit,
  stacked,
  fill = false,
}: {
  d: Normalized;
  unit?: string;
  stacked: boolean;
  /** Bars fill their band (histogram bins) instead of staying thin. */ fill?: boolean;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const H = 220;
  const pad = { l: 44, r: 8, t: 20, b: 26 };
  const n = d.labels.length;
  const k = d.series.length;
  const stack = stacked && k > 1;
  const totals = d.labels.map((_, i) => d.series.reduce((a, s) => a + Math.max(0, s.values[i]), 0));
  const ticks = niceTicks(
    0,
    stack ? Math.max(...totals, 1) : Math.max(...d.series.flatMap((s) => s.values), 1),
  );
  const yMax = ticks[ticks.length - 1];
  const iw = Math.max(width - pad.l - pad.r, 10);
  const ih = H - pad.t - pad.b;
  const band = iw / Math.max(n, 1);
  const groups = stack ? 1 : k;
  const gap = 2;
  const bw = fill
    ? Math.max(2, band - gap)
    : Math.max(2, Math.min(24, (band * 0.72 - gap * (groups - 1)) / groups));
  const groupW = bw * groups + gap * (groups - 1);
  const y = (v: number) => pad.t + ih - (Math.max(0, v) / yMax) * ih;
  const cx = (i: number) => pad.l + band * (i + 0.5);
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 64))));
  const caps = (stack || k === 1) && band >= 38;

  return (
    <>
      {k > 1 && <Legend names={d.series.map((s) => s.name)} />}
      <div
        ref={ref}
        className="g-line-wrap"
        onMouseMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          setHover(Math.max(0, Math.min(n - 1, Math.floor((e.clientX - box.left - pad.l) / band))));
        }}
        onMouseLeave={() => setHover(null)}
      >
        {width > 0 && n > 0 && (
          <svg width={width} height={H} role="img">
            {hover != null && (
              <rect
                x={pad.l + band * hover}
                y={pad.t}
                width={band}
                height={ih}
                className="g-band"
              />
            )}
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} className="g-gridline" />
                <text x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className="g-axis">
                  {fmt(t)}
                </text>
              </g>
            ))}
            {d.labels.map((l, i) =>
              i % every === 0 ? (
                // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                <text key={i} x={cx(i)} y={H - 7} textAnchor="middle" className="g-axis">
                  {l.length > 10 ? `${l.slice(0, 9)}…` : l}
                </text>
              ) : null,
            )}
            {d.labels.map((_, i) => {
              const x0 = cx(i) - groupW / 2;
              if (!stack) {
                return d.series.map((s, si) => {
                  const v = Math.max(0, s.values[i]);
                  return v > 0 ? (
                    <path
                      // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                      key={`${i}-${si}`}
                      d={capped(x0 + si * (bw + gap), y(v), bw, y(0) - y(v))}
                      fill={seriesColor(si)}
                    />
                  ) : null;
                });
              }
              let acc = 0;
              const top = d.series.reduce((last, s, si) => (s.values[i] > 0 ? si : last), -1);
              return d.series.map((s, si) => {
                const v = Math.max(0, s.values[i]);
                if (!v) return null;
                const y0 = y(acc) - (acc > 0 ? gap : 0);
                acc += v;
                const h = Math.max(y0 - y(acc), 1);
                return si === top ? (
                  // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                  <path key={`${i}-${si}`} d={capped(x0, y0 - h, bw, h)} fill={seriesColor(si)} />
                ) : (
                  <rect
                    // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                    key={`${i}-${si}`}
                    x={x0}
                    y={y0 - h}
                    width={bw}
                    height={h}
                    fill={seriesColor(si)}
                  />
                );
              });
            })}
            {caps &&
              d.labels.map((_, i) => (
                <text
                  // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                  key={i}
                  x={cx(i)}
                  y={y(stack ? totals[i] : d.series[0].values[i]) - 6}
                  textAnchor="middle"
                  className="g-cap"
                >
                  {fmt(stack ? totals[i] : d.series[0].values[i])}
                </text>
              ))}
          </svg>
        )}
        {hover != null && width > 0 && (
          <div
            className="g-tooltip"
            style={
              cx(hover) > width / 2
                ? { right: width - cx(hover) + band / 2 + 6 }
                : { left: cx(hover) + band / 2 + 6 }
            }
          >
            <div className="g-tooltip-title">{d.labels[hover]}</div>
            {d.series.map((s, si) => (
              <div key={s.name} className="g-tooltip-row">
                <i style={{ background: seriesColor(si) }} />
                {k > 1 && <span>{s.name}</span>}
                <b>{withUnit(s.values[hover], unit)}</b>
              </div>
            ))}
            {stack && (
              <div className="g-tooltip-row g-tooltip-total">
                <span>
                  <T context="sum of the series at one point of a chart">Total</T>
                </span>
                <b>{withUnit(totals[hover], unit)}</b>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}

// ── Scatter: the relationship between two measures ──────────────────────────

interface Point {
  x: number;
  y: number;
  label?: string;
  group: number;
}

function ScatterChart({
  data,
  unit,
  xLabel,
  yLabel,
}: {
  data: unknown;
  unit?: string;
  xLabel?: string;
  yLabel?: string;
}) {
  const gt = useGT();
  const other = gt({ context: "everything else in a list or chart" })`Other`;
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const { points, groups } = (() => {
    const rows = (Array.isArray(data) ? data : []).filter(
      (r): r is Record<string, unknown> => !!r && typeof r === "object",
    );
    const names: string[] = [];
    const pts: Point[] = [];
    for (const r of rows) {
      if (r.x == null || r.y == null) continue; // a point still arriving
      let g = 0;
      if (r.group != null) {
        const name = String(r.group);
        g = names.indexOf(name);
        if (g === -1) {
          // A ninth group is never a generated hue: it folds into "Other".
          if (names.length >= MAX_SERIES) {
            names[MAX_SERIES - 1] = other;
            g = MAX_SERIES - 1;
          } else g = names.push(name) - 1;
        }
      }
      pts.push({
        x: toNumber(r.x),
        y: toNumber(r.y),
        label: r.label == null ? undefined : String(r.label),
        group: g,
      });
    }
    return { points: pts, groups: names };
  })();

  // The wrapper is always rendered so its width is measured before the first point arrives.
  const has = points.length > 0;
  const H = has ? 250 : 120;
  // The y-axis title sits above the plot, clear of the top gridline.
  const pad = { l: 46, r: 14, t: yLabel ? 28 : 10, b: xLabel ? 44 : 28 };
  const xs = has ? points.map((p) => p.x) : [0, 1];
  const ys = has ? points.map((p) => p.y) : [0, 1];
  const xt = niceTicks(Math.min(...xs), Math.max(...xs), 5);
  const yt = niceTicks(Math.min(...ys, 0), Math.max(...ys));
  const iw = Math.max(width - pad.l - pad.r, 10);
  const ih = H - pad.t - pad.b;
  const px = (v: number) => pad.l + ((v - xt[0]) / (xt[xt.length - 1] - xt[0])) * iw;
  const py = (v: number) => pad.t + ih - ((v - yt[0]) / (yt[yt.length - 1] - yt[0])) * ih;
  const shown = hover != null ? points[hover] : null;

  return (
    <>
      {groups.length > 1 && <Legend names={groups} />}
      <div
        ref={ref}
        className="g-line-wrap"
        style={{ height: H }}
        onMouseMove={(e) => {
          // Hit target is larger than the mark: the nearest point within 28px wins.
          const box = e.currentTarget.getBoundingClientRect();
          const mx = e.clientX - box.left;
          const my = e.clientY - box.top;
          let best: number | null = null;
          let bestD = 28 * 28;
          points.forEach((p, i) => {
            const dist = (px(p.x) - mx) ** 2 + (py(p.y) - my) ** 2;
            if (dist < bestD) {
              bestD = dist;
              best = i;
            }
          });
          setHover(best);
        }}
        onMouseLeave={() => setHover(null)}
      >
        {!has && <div className="g-skeleton" style={{ height: H }} />}
        {has && width > 0 && (
          <svg width={width} height={H} role="img">
            {yt.map((t) => (
              <g key={t}>
                <line x1={pad.l} x2={width - pad.r} y1={py(t)} y2={py(t)} className="g-gridline" />
                <text x={pad.l - 8} y={py(t)} dy="0.32em" textAnchor="end" className="g-axis">
                  {fmt(t)}
                </text>
              </g>
            ))}
            {xt.map((t) => (
              <text key={t} x={px(t)} y={pad.t + ih + 17} textAnchor="middle" className="g-axis">
                {fmt(t)}
              </text>
            ))}
            {xLabel && (
              <text
                x={pad.l + iw / 2}
                y={H - 6}
                textAnchor="middle"
                className="g-axis g-axis-title"
              >
                {xLabel}
              </text>
            )}
            {yLabel && (
              <text x={4} y={12} className="g-axis g-axis-title">
                {yLabel}
              </text>
            )}
            {points.map((p, i) => (
              <circle
                // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                key={i}
                cx={px(p.x)}
                cy={py(p.y)}
                r={i === hover ? 6 : 4.5}
                fill={seriesColor(p.group)}
                stroke="var(--surface)"
                strokeWidth={2}
              />
            ))}
          </svg>
        )}
        {shown && width > 0 && (
          <div
            className="g-tooltip"
            style={{
              top: Math.max(4, py(shown.y) - 30),
              ...(px(shown.x) > width / 2
                ? { right: width - px(shown.x) + 12 }
                : { left: px(shown.x) + 12 }),
            }}
          >
            <div className="g-tooltip-title">
              {shown.label ?? (groups.length > 1 ? groups[shown.group] : gt`Point`)}
              {shown.label && groups.length > 1 ? ` · ${groups[shown.group]}` : ""}
            </div>
            <div className="g-tooltip-row">
              <span>{xLabel || "x"}</span>
              <b>{fmt(shown.x)}</b>
            </div>
            <div className="g-tooltip-row">
              <span>{yLabel || "y"}</span>
              <b>{withUnit(shown.y, unit)}</b>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

// ── Heatmap: magnitude across two categorical dimensions ────────────────────

function HeatmapChart({ data, unit }: { data: unknown; unit?: string }) {
  const [hover, setHover] = useState<string | null>(null);
  const { xs, ys, cells, min, max } = (() => {
    const rows = (Array.isArray(data) ? data : []).filter(
      (r): r is Record<string, unknown> => !!r && typeof r === "object",
    );
    const xKeys: string[] = [];
    const yKeys: string[] = [];
    const map = new Map<string, number>();
    for (const r of rows) {
      if (r.x == null || r.y == null || r.value == null) continue;
      const x = String(r.x);
      const y = String(r.y);
      if (!xKeys.includes(x)) xKeys.push(x);
      if (!yKeys.includes(y)) yKeys.push(y);
      map.set(`${x}\u0000${y}`, toNumber(r.value));
    }
    const vals = [...map.values()];
    return { xs: xKeys, ys: yKeys, cells: map, min: Math.min(...vals), max: Math.max(...vals) };
  })();

  if (!cells.size) return <div className="g-skeleton" style={{ height: 120 }} />;

  // Sequential: one hue, receding to the surface at the low end (in both themes).
  const fill = (v: number) =>
    `color-mix(in oklab, var(--series-1) ${Math.round(10 + 90 * (max === min ? 1 : (v - min) / (max - min)))}%, var(--surface-2))`;
  const every = Math.max(1, Math.ceil(xs.length / 12));
  const hv = hover != null ? cells.get(hover) : undefined;

  return (
    <div className="g-heat">
      <div
        className="g-heat-grid"
        style={{ gridTemplateColumns: `max-content repeat(${xs.length}, minmax(0, 1fr))` }}
        onMouseLeave={() => setHover(null)}
      >
        {ys.map((yk) => (
          <div key={yk} className="g-heat-row">
            <div className="g-heat-y">{yk}</div>
            {xs.map((xk) => {
              const key = `${xk}\u0000${yk}`;
              const v = cells.get(key);
              return (
                <div
                  key={xk}
                  className={`g-heat-cell${hover === key ? " is-hover" : ""}${v == null ? " is-empty" : ""}`}
                  style={v == null ? undefined : { background: fill(v) }}
                  onMouseEnter={() => setHover(v == null ? null : key)}
                />
              );
            })}
          </div>
        ))}
        <div className="g-heat-row">
          <div />
          {xs.map((xk, i) => (
            <div key={xk} className="g-heat-x">
              {i % every === 0 ? xk : ""}
            </div>
          ))}
        </div>
      </div>
      <div className="g-heat-foot">
        {hover != null && hv != null ? (
          <span>
            {hover.split("\u0000").reverse().join(" · ")} <b>{withUnit(hv, unit)}</b>
          </span>
        ) : (
          <span className="g-heat-scale">
            {withUnit(min, unit)}
            <i style={{ background: `linear-gradient(90deg, ${fill(min)}, ${fill(max)})` }} />
            {withUnit(max, unit)}
          </span>
        )}
      </div>
    </div>
  );
}

// ── Sparkline: the trend inside a Stat ──────────────────────────────────────

export function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const yOf = (v: number) => (hi === lo ? 50 : 92 - ((v - lo) / (hi - lo)) * 84);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${yOf(v)}`).join(" L");
  return (
    <div className="g-spark" aria-hidden>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d={`M${pts}`} fill="none" vectorEffect="non-scaling-stroke" />
      </svg>
      <i style={{ top: `${yOf(values[values.length - 1])}%` }} />
    </div>
  );
}

// ── Line / area, with a crosshair + tooltip ─────────────────────────────────

function LineChart({ d, unit, area }: { d: Normalized; unit?: string; area: boolean }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const H = 220;
  const pad = { l: 44, r: 14, t: 10, b: 26 };
  const n = d.labels.length;
  const all = d.series.flatMap((s) => s.values);
  const lo = Math.min(...all, 0);
  const ticks = niceTicks(lo, Math.max(...all, 1));
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];
  const iw = Math.max(width - pad.l - pad.r, 10);
  const ih = H - pad.t - pad.b;
  const x = (i: number) => pad.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v: number) => pad.t + ih - ((v - yMin) / (yMax - yMin)) * ih;
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 72))));

  return (
    <>
      {d.series.length > 1 && <Legend names={d.series.map((s) => s.name)} />}
      <div
        ref={ref}
        className="g-line-wrap"
        onMouseMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const rel = (e.clientX - box.left - pad.l) / iw;
          setHover(Math.max(0, Math.min(n - 1, Math.round(rel * (n - 1)))));
        }}
        onMouseLeave={() => setHover(null)}
      >
        {width > 0 && n > 0 && (
          <svg width={width} height={H} role="img">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} className="g-gridline" />
                <text x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className="g-axis">
                  {fmt(t)}
                </text>
              </g>
            ))}
            {d.labels.map((l, i) =>
              i % every === 0 ? (
                // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                <text key={i} x={x(i)} y={H - 7} textAnchor="middle" className="g-axis">
                  {l.length > 10 ? `${l.slice(0, 9)}…` : l}
                </text>
              ) : null,
            )}
            {d.series.map((s, si) => {
              const pts = s.values.map((v, i) => `${x(i)},${y(v)}`).join(" L");
              return (
                <g key={s.name}>
                  {area && (
                    <path
                      d={`M${x(0)},${y(yMin)} L${pts} L${x(n - 1)},${y(yMin)} Z`}
                      fill={seriesColor(si)}
                      opacity={0.14}
                    />
                  )}
                  <path
                    d={`M${pts}`}
                    fill="none"
                    stroke={seriesColor(si)}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {(n <= 14 || hover != null) &&
                    s.values.map((v, i) =>
                      n <= 14 || i === hover ? (
                        <circle
                          // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                          key={i}
                          cx={x(i)}
                          cy={y(v)}
                          r={i === hover ? 4.5 : 3}
                          fill={seriesColor(si)}
                          stroke="var(--surface)"
                          strokeWidth={2}
                        />
                      ) : null,
                    )}
                </g>
              );
            })}
            {hover != null && (
              <line
                x1={x(hover)}
                x2={x(hover)}
                y1={pad.t}
                y2={pad.t + ih}
                className="g-crosshair"
              />
            )}
          </svg>
        )}
        {hover != null && width > 0 && (
          <div
            className="g-tooltip"
            style={
              x(hover) > width / 2 ? { right: width - x(hover) + 12 } : { left: x(hover) + 12 }
            }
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

// ── Donut ───────────────────────────────────────────────────────────────────

function DonutChart({ d, unit }: { d: Normalized; unit?: string }) {
  const gt = useGT();
  const other = gt({ context: "everything else in a list or chart" })`Other`;
  const [hover, setHover] = useState<number | null>(null);
  const slices = (() => {
    const values = d.series[0]?.values ?? [];
    let items = d.labels.map((label, i) => ({ label, value: Math.max(0, values[i] ?? 0) }));
    if (items.length > MAX_SERIES) {
      const rest = items.slice(MAX_SERIES - 1);
      items = [
        ...items.slice(0, MAX_SERIES - 1),
        { label: other, value: rest.reduce((a, b) => a + b.value, 0) },
      ];
    }
    return items;
  })();
  const total = slices.reduce((a, b) => a + b.value, 0) || 1;
  const R = 54;
  const C = 2 * Math.PI * R;
  const shown = hover != null ? slices[hover] : null;
  return (
    <div className="g-donut">
      <svg viewBox="0 0 140 140" width={148} height={148} role="img">
        <g transform="rotate(-90 70 70)">
          {slices.map((s, i) => {
            const len = (s.value / total) * C;
            const gap = slices.length > 1 ? 2 : 0; // surface-coloured spacer between segments
            const offset = slices.slice(0, i).reduce((a, b) => a + (b.value / total) * C, 0);
            return (
              <circle
                // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                key={i}
                cx={70}
                cy={70}
                r={R}
                fill="none"
                stroke={seriesColor(i)}
                strokeWidth={hover === i ? 20 : 16}
                strokeDasharray={`${Math.max(len - gap, 0.5)} ${C}`}
                strokeDashoffset={-offset}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              />
            );
          })}
        </g>
        <text x={70} y={68} textAnchor="middle" className="g-donut-total">
          {shown ? `${Math.round((shown.value / total) * 100)}%` : fmt(total)}
        </text>
        <text x={70} y={84} textAnchor="middle" className="g-axis">
          {shown
            ? shown.label.length > 14
              ? `${shown.label.slice(0, 13)}…`
              : shown.label
            : unit || gt({ context: "caption under the sum in a donut chart" })`total`}
        </text>
      </svg>
      <div className="g-donut-legend">
        {slices.map((s, i) => (
          <div
            // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
            key={i}
            className={`g-donut-row${hover === i ? " is-hover" : ""}`}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            <i style={{ background: seriesColor(i) }} />
            <span className="g-donut-label">{s.label}</span>
            <span className="g-donut-value">{withUnit(s.value, unit)}</span>
            <span className="g-donut-pct">{Math.round((s.value / total) * 100)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export interface ChartProps {
  type?: string;
  title?: string;
  unit?: string;
  data: unknown;
  series?: unknown;
  stacked?: boolean;
  xLabel?: string;
  yLabel?: string;
  /** Histogram only: how many bins to aim for. */
  bins?: unknown;
}

/** Types that read `data` in their own shape rather than as label + value rows. */
const OWN_SHAPE: Record<string, (p: ChartProps) => ReactNode> = {
  scatter: (p) => <ScatterChart data={p.data} unit={p.unit} xLabel={p.xLabel} yLabel={p.yLabel} />,
  heatmap: (p) => <HeatmapChart data={p.data} unit={p.unit} />,
  treemap: (p) => <TreemapChart data={p.data} unit={p.unit} />,
  sankey: (p) => <SankeyChart data={p.data} unit={p.unit} />,
  calendar: (p) => <CalendarChart data={p.data} unit={p.unit} />,
};

export function ChartView(props: ChartProps) {
  const gt = useGT();
  const { type = "bar", title, unit, data, series, stacked = false } = props;
  const d = normalize(data, series);
  const bins = type === "histogram" ? histogram(data, props.bins) : null;
  const empty = !d.labels.length || !d.series.length;
  const skeleton = <div className="g-skeleton" style={{ height: 120 }} />;
  return (
    <figure className="g-chart">
      {title && <figcaption className="g-chart-title">{title}</figcaption>}
      {OWN_SHAPE[type] ? (
        OWN_SHAPE[type](props)
      ) : type === "histogram" ? (
        bins ? (
          <>
            <ColumnChart d={bins.d} stacked={false} fill />
            <div className="g-heat-foot">
              {gt`${plural(
                { count: bins.count },
                {
                  one: part`${{ count: bins.count }} value · median ${{ median: bins.median }} · range ${{ low: bins.low }}–${{ high: bins.high }}`,
                  other: part`${{ count: bins.count }} values · median ${{ median: bins.median }} · range ${{ low: bins.low }}–${{ high: bins.high }}`,
                },
              )}`}
              {unit ? ` ${unit}` : ""}
            </div>
          </>
        ) : (
          skeleton
        )
      ) : empty ? (
        skeleton
      ) : type === "donut" || type === "pie" ? (
        <DonutChart d={d} unit={unit} />
      ) : type === "line" || type === "area" ? (
        <LineChart d={d} unit={unit} area={type === "area"} />
      ) : type === "column" ? (
        <ColumnChart d={d} unit={unit} stacked={stacked} />
      ) : type === "radar" && d.labels.length >= 3 ? (
        <RadarChart d={d} unit={unit} />
      ) : type === "funnel" ? (
        <FunnelChart d={d} unit={unit} />
      ) : (
        <BarChart d={d} unit={unit} stacked={stacked} />
      )}
    </figure>
  );
}
