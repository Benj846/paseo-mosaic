// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
/**
 * Diagrams: structure the reader needs to see rather than read. Each one is
 * drawn as SVG from plain data, laid out automatically (see layout.ts), and
 * redrawn as its data streams in.
 */

import { useGT } from "gt-react";
import { useState, type ReactNode } from "react";
import type { ElementNode } from "./parser.ts";
import { Legend, fitText, seriesColor, slotter, textWidth, useWidth } from "./chartkit.tsx";
import {
  layoutGraph,
  layoutTree,
  routeMiddle,
  routePath,
  type Pt,
  type TreeInput,
} from "./layout.ts";
import { flag, list, oneOf, opt, records, str, tone, type Tone } from "./util.ts";

const UI = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const LABEL_FONT = `560 13px ${UI}`;
const NOTE_FONT = `11.5px ${UI}`;
const MONO_FONT = '12px ui-monospace, "SF Mono", Menlo, Consolas, monospace';

/** Items may be bare strings or objects. */
const asRecords = (v: unknown, key: string): Record<string, unknown>[] =>
  list(v)
    .filter((x) => x != null && !Array.isArray(x))
    .map((x) => (typeof x === "object" ? (x as Record<string, unknown>) : { [key]: x }));

/** The frame every diagram shares: optional title, optional legend, and a body that scrolls sideways if it must. */
function Diagram({
  title,
  legend,
  children,
  foot,
}: {
  title?: string;
  legend?: string[];
  children: ReactNode;
  foot?: ReactNode;
}) {
  return (
    <figure className="g-chart g-diagram">
      {title && <figcaption className="g-chart-title">{title}</figcaption>}
      {legend && legend.length > 1 && <Legend names={legend} />}
      <div className="g-diagram-scroll">{children}</div>
      {foot}
    </figure>
  );
}

/** Scales down to fit its column, but never below 70%: past that it scrolls instead of becoming unreadable. */
const fit = (width: number) => ({
  width,
  minWidth: Math.min(width, Math.max(width * 0.7, 280)),
  maxWidth: "100%",
  height: "auto" as const,
});

/** A triangle with its tip at `tip`, pointing along (dx, dy). */
function arrowHead(tip: Pt, dx: number, dy: number, size = 7): string {
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const bx = tip.x - ux * size * 1.25;
  const by = tip.y - uy * size * 1.25;
  return `${tip.x},${tip.y} ${bx - uy * size * 0.5},${by + ux * size * 0.5} ${bx + uy * size * 0.5},${by - ux * size * 0.5}`;
}

// ── Graph ───────────────────────────────────────────────────────────────────

const SHAPES = ["box", "pill", "diamond", "cylinder"] as const;
type Shape = (typeof SHAPES)[number];

interface GNode {
  id: string;
  label: string;
  note?: string;
  tone: Tone;
  shape: Shape;
  group: number | null;
  w: number;
  h: number;
}

function NodeShape({ shape, w, h }: { shape: Shape; w: number; h: number }) {
  if (shape === "diamond")
    return (
      <path
        className="g-node-shape"
        d={`M${w / 2},0 L${w},${h / 2} L${w / 2},${h} L0,${h / 2} Z`}
      />
    );
  if (shape === "cylinder") {
    const ry = 6;
    return (
      <>
        <path
          className="g-node-shape"
          d={`M0,${ry} A${w / 2},${ry} 0 0 1 ${w},${ry} V${h - ry} A${w / 2},${ry} 0 0 1 0,${h - ry} Z`}
        />
        <path className="g-node-shape is-line" d={`M0,${ry} A${w / 2},${ry} 0 0 0 ${w},${ry}`} />
      </>
    );
  }
  return <rect className="g-node-shape" width={w} height={h} rx={shape === "pill" ? h / 2 : 7} />;
}

export function Graph({ node }: { node: ElementNode }) {
  const gt = useGT();
  const other = gt({ context: "everything else in a list or chart" })`Other`;
  const direction = oneOf(node.props.direction, ["down", "right"] as const);
  const [hover, setHover] = useState<string | null>(null);

  const model = (() => {
    const groups = slotter(other);
    const nodes = new Map<string, GNode>();
    const add = (it: Record<string, unknown>) => {
      const id = str(it.id ?? it.label ?? it.name).trim();
      if (!id || nodes.has(id)) return;
      const label = str(it.label ?? it.name, id);
      const note = opt(it.note);
      const shape = oneOf(it.shape, SHAPES);
      const group = it.group == null ? null : groups.of(it.group);
      const inner = Math.min(
        Math.max(textWidth(label, LABEL_FONT), note ? textWidth(note, NOTE_FONT) : 0),
        190,
      );
      const dot = group == null ? 0 : 14;
      const w = Math.max(inner + dot + (shape === "diamond" ? 64 : shape === "pill" ? 36 : 28), 64);
      const h = (note ? 52 : 36) + (shape === "diamond" ? 24 : shape === "cylinder" ? 10 : 0);
      nodes.set(id, { id, label, note, tone: tone(it.tone), shape, group, w, h });
    };
    asRecords(node.props.nodes, "id").forEach(add);
    const edges = records(node.props.edges)
      .map((e) => ({
        from: str(e.from ?? e.source).trim(),
        to: str(e.to ?? e.target).trim(),
        label: opt(e.label),
        dashed: e.style === "dashed" || flag(e.dashed),
        tone: tone(e.tone),
      }))
      .filter((e) => e.from && e.to);
    // An edge may name a node that was never declared; it gets a plain box.
    for (const e of edges) {
      add({ id: e.from });
      add({ id: e.to });
    }
    const labelWidth = Math.max(
      0,
      ...edges.map((e) => (e.label ? textWidth(e.label, NOTE_FONT) : 0)),
    );
    const rankGap =
      direction === "right" ? Math.max(48, Math.min(labelWidth, 150) + 30) : labelWidth ? 58 : 44;
    // A labelled edge that passes other nodes on its way reserves room for its label beside them.
    const sized = edges.map((e) => ({
      from: e.from,
      to: e.to,
      room: e.label
        ? direction === "right"
          ? 18
          : Math.min(textWidth(e.label, NOTE_FONT), 150) + 12
        : 0,
    }));
    const layout = layoutGraph([...nodes.values()], sized, {
      direction,
      rankGap,
      nodeGap: direction === "right" ? 18 : 28,
    });
    return { nodes, edges, layout, groups: groups.names };
  })();

  const { nodes, edges, layout } = model;
  if (!nodes.size) return <div className="g-skeleton" style={{ height: 120 }} />;

  // A self-loop sits on the side of its node that edges do not use: beside it when flow runs down, above it when flow runs right.
  const hasLoop = layout.edges.some((r) => r.loop);
  const pad = 10;
  const loopTop = hasLoop && direction === "right" ? 30 : 0;
  const W = layout.width + pad * 2 + (hasLoop && direction === "down" ? 70 : 0);
  const H = layout.height + pad * 2 + loopTop;
  // Hovering a node keeps it, its edges and its neighbours; everything else recedes.
  const near = new Set<string>();
  if (hover) {
    near.add(hover);
    for (const e of edges) {
      if (e.from === hover) near.add(e.to);
      if (e.to === hover) near.add(e.from);
    }
  }

  return (
    <Diagram title={opt(node.props.title)} legend={model.groups}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={fit(W)}
        role="img"
        className="g-graph"
        onMouseLeave={() => setHover(null)}
      >
        <g transform={`translate(${pad},${pad + loopTop})`}>
          {layout.edges.map((route) => {
            const e = edges[route.index];
            const dim = hover != null && e.from !== hover && e.to !== hover;
            const cls = `g-edge${e.dashed ? " is-dashed" : ""}${e.tone !== "neutral" ? ` g-edge-${e.tone}` : ""}${dim ? " is-dim" : ""}`;
            if (route.loop) {
              const b = layout.nodes.get(e.from)!;
              if (direction === "right") {
                const x0 = b.x + b.w / 2 - 12;
                const x1 = b.x + b.w / 2 + 12;
                return (
                  <g key={route.index} className={cls}>
                    <path
                      d={`M${x0},${b.y} C${x0 - 8},${b.y - 24} ${x1 + 8},${b.y - 24} ${x1},${b.y - 1}`}
                    />
                    <polygon points={arrowHead({ x: x1, y: b.y }, -0.25, 1)} />
                    {e.label && (
                      <text x={x1 + 12} y={b.y - 14} dy="0.32em" className="g-edge-label">
                        {fitText(e.label, 90, NOTE_FONT)}
                      </text>
                    )}
                  </g>
                );
              }
              const x = b.x + b.w;
              const y0 = b.y + b.h * 0.3;
              const y1 = b.y + b.h * 0.7;
              return (
                <g key={route.index} className={cls}>
                  <path d={`M${x},${y0} C${x + 30},${y0 - 6} ${x + 30},${y1 + 6} ${x + 1},${y1}`} />
                  <polygon points={arrowHead({ x, y: y1 }, -1, -0.2)} />
                  {e.label && (
                    <text x={x + 28} y={(y0 + y1) / 2} dy="0.32em" className="g-edge-label">
                      {fitText(e.label, 44, NOTE_FONT)}
                    </text>
                  )}
                </g>
              );
            }
            const pts = route.points;
            const end = pts[pts.length - 1];
            const prev = pts[pts.length - 2];
            const mid = routeMiddle(pts);
            const text = e.label ? fitText(e.label, 150, NOTE_FONT) : "";
            const tw = text ? textWidth(text, NOTE_FONT) + 10 : 0;
            return (
              <g key={route.index} className={cls}>
                <path d={routePath(pts, direction)} />
                <polygon
                  points={
                    direction === "right"
                      ? arrowHead(end, end.x - prev.x, 0)
                      : arrowHead(end, 0, end.y - prev.y)
                  }
                />
                {text && (
                  <>
                    <rect
                      x={mid.x - tw / 2}
                      y={mid.y - 9}
                      width={tw}
                      height={18}
                      rx={4}
                      className="g-edge-label-bg"
                    />
                    <text
                      x={mid.x}
                      y={mid.y}
                      dy="0.32em"
                      textAnchor="middle"
                      className="g-edge-label"
                    >
                      {text}
                    </text>
                  </>
                )}
              </g>
            );
          })}
          {[...nodes.values()].map((n) => {
            const b = layout.nodes.get(n.id);
            if (!b) return null;
            const dot = n.group == null ? 0 : 14;
            const room = n.w - dot - (n.shape === "diamond" ? 56 : 20);
            const cx = n.w / 2 + dot / 2;
            return (
              <g
                key={n.id}
                transform={`translate(${b.x},${b.y})`}
                className={`g-node g-node-${n.tone}${hover != null && !near.has(n.id) ? " is-dim" : ""}${hover === n.id ? " is-hover" : ""}`}
                onMouseEnter={() => setHover(n.id)}
              >
                <title>{n.note ? `${n.label}: ${n.note}` : n.label}</title>
                <NodeShape shape={n.shape} w={n.w} h={n.h} />
                {n.group != null && (
                  <circle
                    cx={n.shape === "diamond" ? 30 : 14}
                    cy={n.h / 2}
                    r={4}
                    fill={seriesColor(n.group)}
                  />
                )}
                <text
                  x={cx}
                  y={n.note ? n.h / 2 - 8 : n.h / 2}
                  dy="0.34em"
                  textAnchor="middle"
                  className="g-node-label"
                >
                  {fitText(n.label, room, LABEL_FONT)}
                </text>
                {n.note && (
                  <text
                    x={cx}
                    y={n.h / 2 + 10}
                    dy="0.34em"
                    textAnchor="middle"
                    className="g-node-note"
                  >
                    {fitText(n.note, room, NOTE_FONT)}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>
    </Diagram>
  );
}

// ── Sequence ────────────────────────────────────────────────────────────────

interface SeqRow {
  type: "message" | "note";
  text: string;
  /** Actor indexes: sender and receiver, or the first and last actor a note spans. */
  a: number;
  b: number;
  kind: "call" | "reply" | "async";
  tone: Tone;
}

export function Sequence({ node }: { node: ElementNode }) {
  const [ref, measured] = useWidth<HTMLDivElement>();
  const numbered = flag(node.props.numbered);

  const model = (() => {
    const actors: { id: string; label: string }[] = [];
    const index = (name: unknown): number => {
      const id = str(name).trim();
      if (!id) return -1;
      let i = actors.findIndex((a) => a.id === id || a.label === id);
      if (i === -1) i = actors.push({ id, label: id }) - 1;
      return i;
    };
    for (const a of asRecords(node.props.actors, "label")) {
      const label = str(a.label ?? a.name ?? a.id).trim();
      const id = str(a.id ?? label).trim();
      if (id && !actors.some((x) => x.id === id)) actors.push({ id, label: label || id });
    }
    let count = 0;
    const rows: SeqRow[] = [];
    for (const m of records(node.props.messages)) {
      if (m.note != null) {
        const over = (Array.isArray(m.over) ? m.over : m.over == null ? [] : [m.over])
          .map(index)
          .filter((i) => i >= 0);
        // A note with no `over` spans every actor; the span is resolved once all actors are known.
        rows.push({
          type: "note",
          text: str(m.note),
          a: over.length ? Math.min(...over) : 0,
          b: over.length ? Math.max(...over) : -1,
          kind: "call",
          tone: tone(m.tone),
        });
        continue;
      }
      const a = index(m.from);
      const b = index(m.to);
      if (a < 0 || b < 0) continue; // a message whose ends are still arriving
      count++;
      const text = str(m.text ?? m.label);
      rows.push({
        type: "message",
        text: numbered && text ? `${count}. ${text}` : text,
        a,
        b,
        kind: oneOf(m.kind, ["call", "reply", "async"] as const),
        tone: tone(m.tone),
      });
    }
    for (const r of rows) if (r.b < 0) r.b = actors.length - 1;
    return { actors, rows };
  })();

  const { actors, rows } = model;
  if (!actors.length) return <div className="g-skeleton" style={{ height: 120 }} />;

  // Columns are as wide as the longest label per actor gap needs, within limits, and never narrower than the frame allows.
  const want = Math.max(
    120,
    ...actors.map((a) => textWidth(a.label, LABEL_FONT) + 36),
    ...rows.map((r) =>
      r.type === "message"
        ? (textWidth(r.text, NOTE_FONT) + 32) / Math.max(Math.abs(r.a - r.b), 1)
        : 0,
    ),
  );
  const col = Math.max(Math.min(want, 240), measured ? Math.min(measured / actors.length, 240) : 0);
  const W = col * actors.length;
  const x = (i: number) => col * (i + 0.5);
  const head = 34;
  const placed: ((typeof rows)[number] & { y: number })[] = [];
  let y = head + 16;
  for (const r of rows) {
    placed.push({ ...r, y });
    y += r.type === "note" ? 36 : r.a === r.b ? 46 : 38;
  }
  const H = y + 10;

  return (
    <Diagram title={opt(node.props.title)}>
      <div ref={ref}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          style={{ width: W, maxWidth: "none", height: H, display: "block", margin: "0 auto" }}
          role="img"
          className="g-sequence"
        >
          {actors.map((a, i) => (
            <g key={a.id}>
              <line x1={x(i)} x2={x(i)} y1={head} y2={H - 4} className="g-lifeline" />
              <rect
                x={x(i) - col / 2 + 8}
                y={0}
                width={col - 16}
                height={head}
                rx={7}
                className="g-actor"
              />
              <text x={x(i)} y={head / 2} dy="0.34em" textAnchor="middle" className="g-node-label">
                {fitText(a.label, col - 32, LABEL_FONT)}
              </text>
            </g>
          ))}
          {placed.map((r, i) => {
            if (r.type === "note") {
              const x0 = x(r.a) - col / 2 + 14;
              const w = x(r.b) - x(r.a) + col - 28;
              return (
                // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                <g key={i} className={`g-seq-note g-node-${r.tone}`}>
                  <rect x={x0} y={r.y} width={w} height={24} rx={5} className="g-node-shape" />
                  <text
                    x={x0 + w / 2}
                    y={r.y + 12}
                    dy="0.34em"
                    textAnchor="middle"
                    className="g-node-note"
                  >
                    {fitText(r.text, w - 16, NOTE_FONT)}
                  </text>
                </g>
              );
            }
            const cls = `g-edge${r.kind === "reply" ? " is-dashed" : ""}${r.tone !== "neutral" ? ` g-edge-${r.tone}` : ""}`;
            const open = r.kind !== "call";
            if (r.a === r.b) {
              // The loop opens away from the edge of the diagram, so its label has a whole column of room.
              const side = r.a === actors.length - 1 && actors.length > 1 ? -1 : 1;
              const x0 = x(r.a);
              const y0 = r.y + 10;
              const y1 = r.y + 34;
              return (
                // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                <g key={i} className={cls}>
                  <path d={`M${x0},${y0} H${x0 + side * 26} V${y1} H${x0 + side * 2}`} />
                  <Head tip={{ x: x0 + side, y: y1 }} dir={side === 1 ? -1 : 1} open={open} />
                  <text
                    x={x0 + side * 34}
                    y={(y0 + y1) / 2}
                    dy="0.34em"
                    textAnchor={side === 1 ? "start" : "end"}
                    className="g-edge-label"
                  >
                    {fitText(r.text, col - 48, NOTE_FONT)}
                  </text>
                </g>
              );
            }
            const dir = r.b > r.a ? 1 : -1;
            const x0 = x(r.a);
            const x1 = x(r.b);
            const ly = r.y + 26;
            return (
              // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
              <g key={i} className={cls}>
                <text x={(x0 + x1) / 2} y={r.y + 14} textAnchor="middle" className="g-edge-label">
                  {fitText(r.text, Math.abs(x1 - x0) - 20, NOTE_FONT)}
                </text>
                <line x1={x0} x2={x1 - dir * 2} y1={ly} y2={ly} />
                <Head tip={{ x: x1 - dir, y: ly }} dir={dir} open={open} />
              </g>
            );
          })}
        </svg>
      </div>
    </Diagram>
  );
}

/** A filled head for a call, an open one for replies and async messages. */
function Head({ tip, dir, open }: { tip: Pt; dir: 1 | -1; open: boolean }) {
  return open ? (
    <polyline
      points={`${tip.x - dir * 8},${tip.y - 4.5} ${tip.x},${tip.y} ${tip.x - dir * 8},${tip.y + 4.5}`}
      className="g-edge-open"
    />
  ) : (
    <polygon points={arrowHead(tip, dir, 0)} />
  );
}

// ── Tree ────────────────────────────────────────────────────────────────────

interface TNode {
  path: string;
  label: string;
  note?: string;
  tone: Tone;
  kids: number;
  folded: boolean;
}

export function Tree({ node }: { node: ElementNode }) {
  const direction = oneOf(node.props.direction, ["right", "down"] as const);
  const depthLimit =
    Number.isFinite(Number(node.props.depth)) &&
    node.props.depth !== true &&
    node.props.depth != null
      ? Math.max(Number(node.props.depth), 1)
      : Infinity;
  // Only what the reader toggled is stored, so the default (`depth`) still applies to nodes that stream in later.
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  const model = (() => {
    const build = (raw: unknown, path: string, depth: number): TreeInput<TNode> | null => {
      const it =
        typeof raw === "string" || typeof raw === "number"
          ? { label: raw }
          : raw && typeof raw === "object" && !Array.isArray(raw)
            ? (raw as Record<string, unknown>)
            : null;
      if (!it) return null;
      const label = str(it.label ?? it.name ?? it.title).trim();
      if (!label) return null;
      const note = opt(it.note);
      const kids = list(it.children);
      const folded = kids.length > 0 && (touched[path] ?? depth + 1 >= depthLimit);
      const w =
        Math.min(
          Math.max(textWidth(label, LABEL_FONT), note ? textWidth(note, NOTE_FONT) : 0),
          200,
        ) +
        24 +
        (kids.length ? 20 : 0);
      return {
        data: { path, label, note, tone: tone(it.tone), kids: kids.length, folded },
        w: Math.max(w, 56),
        h: note ? 46 : 30,
        children: folded
          ? []
          : kids
              .map((k, i) => build(k, `${path}.${i}`, depth + 1))
              .filter((k): k is TreeInput<TNode> => !!k),
      };
    };
    const data = node.props.data ?? node.props.items;
    const roots = (Array.isArray(data) ? data : data == null ? [] : [data])
      .map((r, i) => build(r, String(i), 0))
      .filter((r): r is TreeInput<TNode> => !!r);
    return layoutTree(roots, {
      direction,
      siblingGap: direction === "right" ? 8 : 14,
      levelGap: direction === "right" ? 34 : 30,
    });
  })();

  if (!model.nodes.length) return <div className="g-skeleton" style={{ height: 120 }} />;
  const pad = 6;
  const W = model.width + pad * 2;
  const H = model.height + pad * 2;

  return (
    <Diagram title={opt(node.props.title)}>
      <svg viewBox={`0 0 ${W} ${H}`} style={fit(W)} role="img" className="g-treeviz">
        <g transform={`translate(${pad},${pad})`}>
          {model.nodes.map((n) => {
            const p = n.parent;
            if (!p) return null;
            const pts =
              direction === "right"
                ? [
                    { x: p.x + p.w, y: p.y + p.h / 2 },
                    { x: n.x, y: n.y + n.h / 2 },
                  ]
                : [
                    { x: p.x + p.w / 2, y: p.y + p.h },
                    { x: n.x + n.w / 2, y: n.y },
                  ];
            return (
              <path key={`e${n.data.path}`} d={routePath(pts, direction)} className="g-tree-link" />
            );
          })}
          {model.nodes.map((n) => {
            const d = n.data;
            const mark = d.kids ? 20 : 0;
            const body = (
              <>
                <title>{d.note ? `${d.label}: ${d.note}` : d.label}</title>
                <rect className="g-node-shape" width={n.w} height={n.h} rx={7} />
                <text
                  x={12}
                  y={d.note ? n.h / 2 - 8 : n.h / 2}
                  dy="0.34em"
                  className="g-node-label"
                >
                  {fitText(d.label, n.w - 24 - mark, LABEL_FONT)}
                </text>
                {d.note && (
                  <text x={12} y={n.h / 2 + 9} dy="0.34em" className="g-node-note">
                    {fitText(d.note, n.w - 24 - mark, NOTE_FONT)}
                  </text>
                )}
                {d.kids > 0 && (
                  <text
                    x={n.w - 13}
                    y={n.h / 2}
                    dy="0.34em"
                    textAnchor="middle"
                    className="g-tree-toggle"
                  >
                    {d.folded ? `+${d.kids}` : "−"}
                  </text>
                )}
              </>
            );
            const cls = `g-node g-node-${d.tone}${d.kids ? " is-button" : ""}`;
            return d.kids ? (
              <g
                key={d.path}
                transform={`translate(${n.x},${n.y})`}
                className={cls}
                role="button"
                tabIndex={0}
                aria-expanded={!d.folded}
                onClick={() => setTouched((t) => ({ ...t, [d.path]: !d.folded }))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setTouched((t) => ({ ...t, [d.path]: !d.folded }));
                  }
                }}
              >
                {body}
              </g>
            ) : (
              <g key={d.path} transform={`translate(${n.x},${n.y})`} className={cls}>
                {body}
              </g>
            );
          })}
        </g>
      </svg>
    </Diagram>
  );
}

// ── Schema ──────────────────────────────────────────────────────────────────

const ROW = 24;
const TABLE_HEAD = 32;
const MAX_COLUMNS = 14;

interface Column {
  name: string;
  type: string;
  key: "" | "pk" | "fk";
  ref?: { table: string; column: string };
  note?: string;
}

export function Schema({ node }: { node: ElementNode }) {
  const gt = useGT();
  const [hover, setHover] = useState<string | null>(null);

  const model = (() => {
    const tables = new Map<
      string,
      { name: string; note?: string; columns: Column[]; hidden: number; w: number; h: number }
    >();
    for (const t of records(node.props.tables)) {
      const name = str(t.name ?? t.table).trim();
      if (!name || tables.has(name)) continue;
      const all: Column[] = asRecords(t.columns, "name")
        .map((c) => {
          const [table, column] = str(c.ref ?? c.references).split(".");
          const ref = table && column ? { table: table.trim(), column: column.trim() } : undefined;
          const key = oneOf(
            String(c.key ?? "").toLowerCase(),
            ["", "pk", "fk"] as const,
            flag(c.pk) ? "pk" : ref ? "fk" : "",
          );
          return { name: str(c.name).trim(), type: str(c.type), key, ref, note: opt(c.note) };
        })
        .filter((c) => c.name);
      const columns = all.slice(0, MAX_COLUMNS);
      const w = Math.max(
        textWidth(name, LABEL_FONT) + 28,
        ...columns.map(
          (c) => 34 + textWidth(c.name, MONO_FONT) + 18 + textWidth(c.type, NOTE_FONT) + 12,
        ),
      );
      const hidden = all.length - columns.length;
      tables.set(name, {
        name,
        note: opt(t.note),
        columns,
        hidden,
        w: Math.min(Math.max(w, 150), 300),
        h: TABLE_HEAD + (columns.length + (hidden ? 1 : 0)) * ROW + 4,
      });
    }
    // A foreign key is drawn from the table it points at (left) to the table that holds it (right).
    const links = [...tables.values()].flatMap((t) =>
      t.columns.flatMap((c, row) => {
        const target = c.ref && tables.get(c.ref.table);
        if (!target) return [];
        const toRow = target.columns.findIndex((k) => k.name === c.ref!.column);
        return [{ from: target.name, to: t.name, fromRow: toRow, toRow: row }];
      }),
    );
    const layout = layoutGraph(
      [...tables.values()].map((t) => ({ id: t.name, w: t.w, h: t.h })),
      links,
      { direction: "right", rankGap: 64, nodeGap: 22 },
    );
    return { tables, links, layout };
  })();

  const { tables, links, layout } = model;
  if (!tables.size) return <div className="g-skeleton" style={{ height: 120 }} />;
  const pad = 8;
  const loops = layout.edges.some((r) => r.loop);
  const W = layout.width + pad * 2 + (loops ? 30 : 0);
  const H = layout.height + pad * 2;
  const rowY = (table: string, row: number) => {
    const b = layout.nodes.get(table)!;
    return row < 0 ? b.y + TABLE_HEAD / 2 : b.y + TABLE_HEAD + row * ROW + ROW / 2;
  };

  return (
    <Diagram title={opt(node.props.title)}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={fit(W)}
        role="img"
        className="g-schema"
        onMouseLeave={() => setHover(null)}
      >
        <g transform={`translate(${pad},${pad})`}>
          {[...tables.values()].map((t) => {
            const b = layout.nodes.get(t.name);
            if (!b) return null;
            return (
              <g
                key={t.name}
                transform={`translate(${b.x},${b.y})`}
                className={`g-node g-schema-table${hover === t.name ? " is-hover" : ""}`}
                onMouseEnter={() => setHover(t.name)}
              >
                <rect className="g-schema-body" width={t.w} height={t.h} rx={8} />
                <path
                  className="g-schema-head"
                  d={`M0,${TABLE_HEAD} V8 Q0,0 8,0 H${t.w - 8} Q${t.w},0 ${t.w},8 V${TABLE_HEAD} Z`}
                />
                <text x={12} y={TABLE_HEAD / 2} dy="0.34em" className="g-node-label">
                  {fitText(t.name, t.w - 24, LABEL_FONT)}
                </text>
                {t.columns.map((c, i) => {
                  const y = TABLE_HEAD + i * ROW + ROW / 2;
                  const typeW = textWidth(c.type, NOTE_FONT);
                  return (
                    <g key={c.name}>
                      {c.note && <title>{c.note}</title>}
                      {c.key && (
                        <text x={10} y={y} dy="0.34em" className={`g-schema-key is-${c.key}`}>
                          {c.key.toUpperCase()}
                        </text>
                      )}
                      <text x={34} y={y} dy="0.34em" className="g-schema-col">
                        {fitText(c.name, t.w - 34 - typeW - 22, MONO_FONT)}
                      </text>
                      <text x={t.w - 10} y={y} dy="0.34em" textAnchor="end" className="g-node-note">
                        {c.type}
                      </text>
                    </g>
                  );
                })}
                {t.hidden > 0 && (
                  <text
                    x={34}
                    y={TABLE_HEAD + t.columns.length * ROW + ROW / 2}
                    dy="0.34em"
                    className="g-node-note"
                  >
                    {gt`+ ${{ count: t.hidden }} more`}
                  </text>
                )}
                {/* The outline is drawn last, so the header fill cannot cover half of its stroke. */}
                <rect className="g-node-shape is-line" width={t.w} height={t.h} rx={8} />
              </g>
            );
          })}
          {layout.edges.map((route) => {
            const l = links[route.index];
            const cls = `g-edge${hover != null && l.from !== hover && l.to !== hover ? " is-dim" : ""}${hover != null && (l.from === hover || l.to === hover) ? " is-on" : ""}`;
            if (route.loop) {
              // A table that references itself: a short loop down its right edge.
              const b = layout.nodes.get(l.from)!;
              const x = b.x + b.w;
              const y0 = rowY(l.to, l.toRow);
              const y1 = rowY(l.from, l.fromRow);
              return (
                <g key={route.index} className={cls}>
                  <path d={`M${x},${y0} C${x + 26},${y0} ${x + 26},${y1} ${x},${y1}`} />
                  <circle cx={x} cy={y0} r={3} />
                  <polygon points={arrowHead({ x, y: y1 }, -1, 0)} />
                </g>
              );
            }
            const pts = route.points.map((p) => ({ ...p }));
            pts[0].y = rowY(l.from, l.fromRow);
            pts[pts.length - 1].y = rowY(l.to, l.toRow);
            const last = pts[pts.length - 1];
            return (
              <g key={route.index} className={cls}>
                <path d={routePath(pts, "right")} />
                <polygon points={arrowHead(pts[0], pts[0].x - pts[1].x, 0)} />
                <circle cx={last.x} cy={last.y} r={3} />
              </g>
            );
          })}
        </g>
      </svg>
    </Diagram>
  );
}
