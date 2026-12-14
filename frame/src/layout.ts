// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
/**
 * Layout algorithms for the diagram components. Pure functions over plain
 * data: no DOM, no React, nothing here throws on odd input (cycles, unknown
 * ids, empty sets), because the input is model output that may still be
 * streaming in.
 */

export interface Pt {
  x: number;
  y: number;
}
export interface Box extends Pt {
  w: number;
  h: number;
}

// ── Layered graph layout ────────────────────────────────────────────────────
//
// The classic layered ("Sugiyama") pipeline, kept small:
//   1. reverse the edges that close a cycle, so the rest is a DAG
//   2. give each node a rank by longest path
//   3. thread edges that span several ranks through invisible waypoints
//   4. order each rank to reduce crossings (barycentre sweeps, best kept)
//   5. place nodes along each rank, pulling them towards their neighbours
//   6. route each edge from border to border through its waypoints

export interface GraphNode {
  id: string;
  w: number;
  h: number;
}
export interface GraphEdge {
  from: string;
  to: string;
  /** Room to keep clear across the rank where this edge passes other nodes (the size of its label). */
  room?: number;
}
export interface GraphOptions {
  /** Which way ranks advance. */
  direction?: "down" | "right";
  /** Space between neighbours in a rank. */
  nodeGap?: number;
  /** Space between ranks. */
  rankGap?: number;
}
export interface EdgeRoute {
  /** Index into the edges passed in. */
  index: number;
  /** From the source's border to the target's border, through any waypoints. */
  points: Pt[];
  /** A self-loop: `points` is empty and the caller draws it on the node. */
  loop: boolean;
}
export interface GraphLayout {
  width: number;
  height: number;
  nodes: Map<string, Box>;
  edges: EdgeRoute[];
}

interface Vert {
  id: string;
  /** Size across the rank, and along the direction of flow. */
  cross: number;
  main: number;
  rank: number;
  order: number;
  pos: number;
  dummy: boolean;
  up: Vert[];
  down: Vert[];
}

export function layoutGraph(
  nodes: GraphNode[],
  edges: GraphEdge[],
  opts: GraphOptions = {},
): GraphLayout {
  const direction = opts.direction ?? "down";
  const nodeGap = opts.nodeGap ?? 28;
  const rankGap = opts.rankGap ?? 48;
  const horizontal = direction === "right";

  const verts = new Map<string, Vert>();
  for (const n of nodes) {
    if (verts.has(n.id)) continue;
    verts.set(n.id, {
      id: n.id,
      cross: horizontal ? n.h : n.w,
      main: horizontal ? n.w : n.h,
      rank: 0,
      order: 0,
      pos: 0,
      dummy: false,
      up: [],
      down: [],
    });
  }
  const real = [...verts.values()];
  if (!real.length) return { width: 0, height: 0, nodes: new Map(), edges: [] };

  // 1. Classify edges: self-loops are drawn by the caller, unknown endpoints are skipped, cycle-closing edges are reversed.
  const usable = edges
    .map((e, index) => ({ index, room: e.room ?? 0, from: verts.get(e.from), to: verts.get(e.to) }))
    .filter((e): e is { index: number; room: number; from: Vert; to: Vert } => !!e.from && !!e.to);
  const loops = usable.filter((e) => e.from === e.to);
  const links = usable.filter((e) => e.from !== e.to).map((e) => ({ ...e, reversed: false }));
  {
    const out = new Map<Vert, typeof links>();
    for (const l of links) out.set(l.from, [...(out.get(l.from) ?? []), l]);
    const state = new Map<Vert, 1 | 2>(); // 1 = on the current path, 2 = finished
    const visit = (v: Vert) => {
      state.set(v, 1);
      for (const l of out.get(v) ?? []) {
        if (state.get(l.to) === 1) l.reversed = true;
        else if (!state.has(l.to)) visit(l.to);
      }
      state.set(v, 2);
    };
    for (const v of real) if (!state.has(v)) visit(v);
  }
  const dag = links.map((l) => ({
    ...l,
    a: l.reversed ? l.to : l.from,
    b: l.reversed ? l.from : l.to,
  }));

  // 2. Rank by longest path, then pull sources down next to what they feed so their edges are short.
  {
    const indeg = new Map<Vert, number>(real.map((v) => [v, 0]));
    const succ = new Map<Vert, Vert[]>();
    for (const e of dag) {
      indeg.set(e.b, (indeg.get(e.b) ?? 0) + 1);
      succ.set(e.a, [...(succ.get(e.a) ?? []), e.b]);
    }
    const queue = real.filter((v) => !indeg.get(v));
    for (let i = 0; i < queue.length; i++) {
      const v = queue[i];
      for (const s of succ.get(v) ?? []) {
        s.rank = Math.max(s.rank, v.rank + 1);
        indeg.set(s, indeg.get(s)! - 1);
        if (!indeg.get(s)) queue.push(s);
      }
    }
    const fed = new Set(dag.map((e) => e.b));
    for (const v of real) {
      const next = succ.get(v);
      if (!fed.has(v) && next?.length) v.rank = Math.min(...next.map((s) => s.rank)) - 1;
    }
  }

  // 3. Waypoints: an edge from rank r to rank r+k gets k-1 invisible vertices, one per rank it crosses.
  const all: Vert[] = [...real];
  const chains = dag.map((e) => {
    const chain: Vert[] = [e.a];
    for (let r = e.a.rank + 1; r < e.b.rank; r++) {
      const d: Vert = {
        id: `\u0000${e.index}:${r}`,
        cross: e.room,
        main: 0,
        rank: r,
        order: 0,
        pos: 0,
        dummy: true,
        up: [],
        down: [],
      };
      all.push(d);
      chain.push(d);
    }
    chain.push(e.b);
    for (let i = 0; i + 1 < chain.length; i++) {
      chain[i].down.push(chain[i + 1]);
      chain[i + 1].up.push(chain[i]);
    }
    return { ...e, chain };
  });

  const rankCount = Math.max(...all.map((v) => v.rank)) + 1;
  const ranks: Vert[][] = Array.from({ length: rankCount }, () => []);
  for (const v of all) ranks[v.rank].push(v);
  const renumber = () => ranks.forEach((r) => r.forEach((v, i) => (v.order = i)));
  renumber();

  // 4. Ordering. Each sweep sorts a rank by the mean position of its neighbours in the rank before it.
  const crossings = () => {
    let total = 0;
    for (const rank of ranks) {
      const segs = rank.flatMap((v) => v.down.map((d) => [v.order, d.order] as const));
      for (let i = 0; i < segs.length; i++)
        for (let j = i + 1; j < segs.length; j++)
          if ((segs[i][0] - segs[j][0]) * (segs[i][1] - segs[j][1]) < 0) total++;
    }
    return total;
  };
  const mean = (vs: Vert[], fallback: number) =>
    vs.length ? vs.reduce((a, v) => a + v.order, 0) / vs.length : fallback;
  let best = ranks.map((r) => [...r]);
  let bestCount = crossings();
  for (let sweep = 0; sweep < 12 && bestCount > 0; sweep++) {
    const downward = sweep % 2 === 0;
    for (let k = 1; k < rankCount; k++) {
      const r = downward ? k : rankCount - 1 - k;
      const key = new Map(ranks[r].map((v) => [v, mean(downward ? v.up : v.down, v.order)]));
      ranks[r].sort((a, b) => key.get(a)! - key.get(b)! || a.order - b.order);
      ranks[r].forEach((v, i) => (v.order = i));
    }
    const count = crossings();
    if (count < bestCount) {
      bestCount = count;
      best = ranks.map((r) => [...r]);
    }
  }
  best.forEach((r, i) => (ranks[i] = r));
  renumber();

  // 5. Placement across each rank. Start packed and centred, then repeatedly move every vertex towards the
  //    mean of its neighbours, restoring the minimum spacing by averaging a left-packed and a right-packed pass.
  const sep = (a: Vert, b: Vert) =>
    (a.cross + b.cross) / 2 +
    (a.dummy && b.dummy ? nodeGap / 2 : a.dummy || b.dummy ? nodeGap * 0.9 : nodeGap);
  for (const rank of ranks) {
    let x = 0;
    rank.forEach((v, i) => {
      if (i > 0) x += sep(rank[i - 1], v);
      v.pos = x;
    });
    rank.forEach((v) => (v.pos -= x / 2));
  }
  const settle = (rank: Vert[], want: number[]) => {
    const left = want.slice();
    const right = want.slice();
    for (let i = 1; i < rank.length; i++)
      left[i] = Math.max(left[i], left[i - 1] + sep(rank[i - 1], rank[i]));
    for (let i = rank.length - 2; i >= 0; i--)
      right[i] = Math.min(right[i], right[i + 1] - sep(rank[i], rank[i + 1]));
    rank.forEach((v, i) => (v.pos = (left[i] + right[i]) / 2));
  };
  const avg = (vs: Vert[]) => vs.reduce((a, v) => a + v.pos, 0) / vs.length;
  for (let pass = 0; pass < 24; pass++) {
    const downward = pass % 2 === 0;
    for (let k = 0; k < rankCount; k++) {
      const rank = ranks[downward ? k : rankCount - 1 - k];
      settle(
        rank,
        rank.map((v) => {
          const near = downward ? v.up : v.down;
          const far = downward ? v.down : v.up;
          if (near.length && far.length) return (avg(near) * 2 + avg(far)) / 3;
          if (near.length) return avg(near);
          if (far.length) return avg(far);
          return v.pos;
        }),
      );
    }
  }

  // Convert to screen coordinates.
  const minCross = Math.min(...all.map((v) => v.pos - v.cross / 2));
  const crossSize = Math.max(...all.map((v) => v.pos + v.cross / 2)) - minCross;
  const rankStart: number[] = [];
  const rankSize: number[] = [];
  let cursor = 0;
  ranks.forEach((rank, i) => {
    rankStart[i] = cursor;
    rankSize[i] = Math.max(...rank.map((v) => v.main), 0);
    cursor += rankSize[i] + rankGap;
  });
  const mainSize = cursor - rankGap;
  const at = (cross: number, main: number): Pt =>
    horizontal ? { x: main, y: cross } : { x: cross, y: main };
  const centre = (v: Vert) => ({
    cross: v.pos - minCross,
    main: rankStart[v.rank] + rankSize[v.rank] / 2,
  });

  const placed = new Map<string, Box>();
  for (const v of real) {
    const c = centre(v);
    const p = at(c.cross - v.cross / 2, c.main - v.main / 2);
    placed.set(v.id, {
      x: p.x,
      y: p.y,
      w: horizontal ? v.main : v.cross,
      h: horizontal ? v.cross : v.main,
    });
  }

  // 6. Routes. Edges sharing a side of a node fan out across the middle of that side, ordered by where they are going.
  const ports = new Map<string, { chain: Vert[]; end: 0 | 1; toward: number }[]>();
  for (const c of chains) {
    const first = c.chain[0];
    const last = c.chain[c.chain.length - 1];
    const k1 = `${first.id}\u0001down`;
    const k2 = `${last.id}\u0001up`;
    ports.set(k1, [...(ports.get(k1) ?? []), { chain: c.chain, end: 0, toward: c.chain[1].pos }]);
    ports.set(k2, [
      ...(ports.get(k2) ?? []),
      { chain: c.chain, end: 1, toward: c.chain[c.chain.length - 2].pos },
    ]);
  }
  const offset = new Map<Vert[], [number, number]>();
  for (const [key, list] of ports) {
    const v = verts.get(key.split("\u0001")[0])!;
    list.sort((a, b) => a.toward - b.toward);
    const span = Math.min(v.cross * 0.6, (list.length - 1) * 14);
    list.forEach((p, i) => {
      const cur = offset.get(p.chain) ?? [0, 0];
      cur[p.end] = list.length === 1 ? 0 : -span / 2 + (span * i) / (list.length - 1);
      offset.set(p.chain, cur);
    });
  }

  const routes: EdgeRoute[] = chains.map((c) => {
    const [o0, o1] = offset.get(c.chain) ?? [0, 0];
    const pts = c.chain.flatMap((v, i) => {
      const p = centre(v);
      if (i === 0) return [at(p.cross + o0, p.main + v.main / 2)];
      if (i === c.chain.length - 1) return [at(p.cross + o1, p.main - v.main / 2)];
      // A waypoint spans its whole rank, so the edge runs straight past the nodes there and only bends between ranks.
      return [at(p.cross, rankStart[v.rank]), at(p.cross, rankStart[v.rank] + rankSize[v.rank])];
    });
    return { index: c.index, points: c.reversed ? pts.reverse() : pts, loop: false };
  });
  for (const l of loops) routes.push({ index: l.index, points: [], loop: true });
  routes.sort((a, b) => a.index - b.index);

  return {
    width: horizontal ? mainSize : crossSize,
    height: horizontal ? crossSize : mainSize,
    nodes: placed,
    edges: routes,
  };
}

/**
 * A smooth path through route points. Each segment leaves and arrives along
 * the direction of flow, so lines meet node borders squarely.
 */
export function routePath(points: Pt[], direction: "down" | "right"): string {
  if (points.length < 2) return "";
  let d = `M${r(points[0].x)},${r(points[0].y)}`;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (direction === "right") {
      const m = (a.x + b.x) / 2;
      d += `C${r(m)},${r(a.y)} ${r(m)},${r(b.y)} ${r(b.x)},${r(b.y)}`;
    } else {
      const m = (a.y + b.y) / 2;
      d += `C${r(a.x)},${r(m)} ${r(b.x)},${r(m)} ${r(b.x)},${r(b.y)}`;
    }
  }
  return d;
}

/** The point halfway along a route, for an edge label. */
export function routeMiddle(points: Pt[]): Pt {
  if (!points.length) return { x: 0, y: 0 };
  if (points.length % 2 === 1) return points[(points.length - 1) / 2];
  const a = points[points.length / 2 - 1];
  const b = points[points.length / 2];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

const r = (n: number) => Math.round(n * 10) / 10;

// ── Tree layout ─────────────────────────────────────────────────────────────

export interface TreeInput<T> {
  data: T;
  w: number;
  h: number;
  children: TreeInput<T>[];
}
export interface TreePlaced<T> extends Box {
  data: T;
  depth: number;
  parent: TreePlaced<T> | null;
}

/**
 * Places a forest so that every parent is centred on its children and no two
 * subtrees overlap. `right` grows left to right (best for long labels), `down`
 * grows top to bottom.
 */
export function layoutTree<T>(
  roots: TreeInput<T>[],
  opts: { direction?: "right" | "down"; siblingGap?: number; levelGap?: number } = {},
) {
  const horizontal = (opts.direction ?? "right") === "right";
  const siblingGap = opts.siblingGap ?? 10;
  const levelGap = opts.levelGap ?? 36;
  const cross = (n: TreeInput<T>) => (horizontal ? n.h : n.w);
  const main = (n: TreeInput<T>) => (horizontal ? n.w : n.h);

  const levelSize: number[] = [];
  const extent = new Map<TreeInput<T>, number>();
  const measure = (n: TreeInput<T>, depth: number): number => {
    levelSize[depth] = Math.max(levelSize[depth] ?? 0, main(n));
    const kids = n.children.reduce((a, c) => a + measure(c, depth + 1), 0);
    const size = Math.max(cross(n) + siblingGap, kids);
    extent.set(n, size);
    return size;
  };
  roots.forEach((n) => measure(n, 0));
  const levelStart: number[] = [];
  levelSize.reduce((acc, size, i) => ((levelStart[i] = acc), acc + size + levelGap), 0);

  const out: TreePlaced<T>[] = [];
  const place = (n: TreeInput<T>, depth: number, start: number, parent: TreePlaced<T> | null) => {
    const size = extent.get(n)!;
    const c = start + size / 2 - cross(n) / 2;
    const m = levelStart[depth];
    const placed: TreePlaced<T> = {
      data: n.data,
      depth,
      parent,
      w: n.w,
      h: n.h,
      x: horizontal ? m : c,
      y: horizontal ? c : m,
    };
    out.push(placed);
    const kids = n.children.reduce((a, k) => a + extent.get(k)!, 0);
    let at = start + (size - kids) / 2;
    for (const k of n.children) {
      place(k, depth + 1, at, placed);
      at += extent.get(k)!;
    }
  };
  let at = 0;
  for (const n of roots) {
    place(n, 0, at, null);
    at += extent.get(n)!;
  }
  const crossSize = Math.max(at - siblingGap, 0);
  const mainSize = levelSize.length
    ? levelStart[levelSize.length - 1] + levelSize[levelSize.length - 1]
    : 0;
  // The extents include one trailing gap per subtree; shift by half of it so the drawing is centred in its box.
  for (const p of out) {
    if (horizontal) p.y -= siblingGap / 2;
    else p.x -= siblingGap / 2;
  }
  return {
    nodes: out,
    width: horizontal ? mainSize : crossSize,
    height: horizontal ? crossSize : mainSize,
  };
}

// ── Treemap (squarified) ────────────────────────────────────────────────────

/**
 * Splits `box` into one rectangle per value, areas in proportion, keeping the
 * rectangles as close to square as it can. Returns boxes in input order;
 * values that are not positive get an empty box.
 */
export function squarify(values: number[], box: Box): Box[] {
  const out: Box[] = values.map(() => ({ x: box.x, y: box.y, w: 0, h: 0 }));
  const items = values
    .map((v, i) => ({ v: Math.max(0, Number.isFinite(v) ? v : 0), i }))
    .filter((it) => it.v > 0);
  const total = items.reduce((a, it) => a + it.v, 0);
  if (!total || box.w <= 0 || box.h <= 0) return out;
  items.sort((a, b) => b.v - a.v);
  const scale = (box.w * box.h) / total;
  let { x, y, w, h } = box;
  let i = 0;
  while (i < items.length) {
    const side = Math.min(w, h);
    // Grow the row while its worst aspect ratio keeps improving.
    let sum = 0;
    let end = i;
    let worst = Infinity;
    while (end < items.length) {
      const next = sum + items[end].v * scale;
      const lo = items[end].v * scale;
      const hi = items[i].v * scale;
      const ratio = Math.max(
        (side * side * hi) / (next * next),
        (next * next) / (side * side * lo),
      );
      if (ratio > worst) break;
      worst = ratio;
      sum = next;
      end++;
    }
    const thick = sum / side;
    let along = 0;
    for (let k = i; k < end; k++) {
      const len = (items[k].v * scale) / thick;
      out[items[k].i] =
        w >= h ? { x, y: y + along, w: thick, h: len } : { x: x + along, y, w: len, h: thick };
      along += len;
    }
    if (w >= h) {
      x += thick;
      w -= thick;
    } else {
      y += thick;
      h -= thick;
    }
    i = end;
  }
  return out;
}

// ── Sankey ──────────────────────────────────────────────────────────────────

export interface SankeyLink {
  from: string;
  to: string;
  value: number;
}
export interface SankeyNode extends Box {
  id: string;
  value: number;
  column: number;
}
export interface SankeyRibbon {
  index: number;
  from: SankeyNode;
  to: SankeyNode;
  value: number;
  /** Top edge at the source and at the target, and the ribbon's thickness. */
  y0: number;
  y1: number;
  thick: number;
}

export function layoutSankey(
  links: SankeyLink[],
  width: number,
  height: number,
  opts: { nodeWidth?: number; gap?: number } = {},
) {
  const nodeWidth = opts.nodeWidth ?? 10;
  const gap = opts.gap ?? 12;
  const ids: string[] = [];
  const good = links
    .map((l, index) => ({ ...l, index }))
    .filter((l) => l.from !== l.to && l.value > 0 && Number.isFinite(l.value));
  for (const l of good) for (const id of [l.from, l.to]) if (!ids.includes(id)) ids.push(id);
  if (!ids.length || width <= 0 || height <= 0)
    return { nodes: [] as SankeyNode[], ribbons: [] as SankeyRibbon[] };

  // Columns by longest path; a link that would close a cycle is dropped.
  const column = new Map<string, number>(ids.map((id) => [id, 0]));
  const kept: typeof good = [];
  const reach = (from: string, target: string, seen = new Set<string>()): boolean => {
    if (from === target) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    return kept.some((l) => l.from === from && reach(l.to, target, seen));
  };
  for (const l of good) if (!reach(l.to, l.from)) kept.push(l);
  for (let pass = 0; pass < ids.length; pass++) {
    let moved = false;
    for (const l of kept) {
      if (column.get(l.to)! <= column.get(l.from)!) {
        column.set(l.to, column.get(l.from)! + 1);
        moved = true;
      }
    }
    if (!moved) break;
  }
  const columns = Math.max(...column.values()) + 1;

  const nodes = new Map<string, SankeyNode>();
  for (const id of ids) {
    const inflow = kept.filter((l) => l.to === id).reduce((a, l) => a + l.value, 0);
    const outflow = kept.filter((l) => l.from === id).reduce((a, l) => a + l.value, 0);
    nodes.set(id, {
      id,
      value: Math.max(inflow, outflow),
      column: column.get(id)!,
      x: 0,
      y: 0,
      w: nodeWidth,
      h: 0,
    });
  }
  const cols: SankeyNode[][] = Array.from({ length: columns }, () => []);
  for (const n of nodes.values()) cols[n.column].push(n);

  // One scale for the whole diagram, set by the fullest column.
  const scale = Math.min(
    ...cols.map((c) => (height - gap * (c.length - 1)) / (c.reduce((a, n) => a + n.value, 0) || 1)),
  );
  const k = Math.max(scale, 0);
  const step = columns > 1 ? (width - nodeWidth) / (columns - 1) : 0;
  const stack = (col: SankeyNode[]) => {
    const used = col.reduce((a, n) => a + n.value * k, 0) + gap * (col.length - 1);
    let y = (height - used) / 2;
    for (const n of col) {
      n.h = n.value * k;
      n.y = y;
      y += n.h + gap;
    }
  };
  cols.forEach((col, i) => {
    col.forEach((n) => (n.x = i * step));
    stack(col);
  });
  // Reorder each column by the weighted position of what it connects to, to untangle ribbons.
  const mid = (n: SankeyNode) => n.y + n.h / 2;
  for (let sweep = 0; sweep < 6; sweep++) {
    const forward = sweep % 2 === 0;
    for (let i = 1; i < columns; i++) {
      const col = cols[forward ? i : columns - 1 - i];
      const key = new Map(
        col.map((n) => {
          const near = kept.filter((l) => (forward ? l.to === n.id : l.from === n.id));
          const weight = near.reduce((a, l) => a + l.value, 0);
          return [
            n,
            weight
              ? near.reduce((a, l) => a + mid(nodes.get(forward ? l.from : l.to)!) * l.value, 0) /
                weight
              : mid(n),
          ] as const;
        }),
      );
      col.sort((a, b) => key.get(a)! - key.get(b)!);
      stack(col);
    }
  }

  // Ribbons leave and arrive in the vertical order of their other end, so they do not cross at the node.
  const outAt = new Map<string, number>();
  const inAt = new Map<string, number>();
  const ribbons: SankeyRibbon[] = kept.map((l) => ({
    index: l.index,
    from: nodes.get(l.from)!,
    to: nodes.get(l.to)!,
    value: l.value,
    y0: 0,
    y1: 0,
    thick: l.value * k,
  }));
  for (const rb of [...ribbons].sort((a, b) => mid(a.to) - mid(b.to))) {
    rb.y0 = rb.from.y + (outAt.get(rb.from.id) ?? 0);
    outAt.set(rb.from.id, (outAt.get(rb.from.id) ?? 0) + rb.thick);
  }
  for (const rb of [...ribbons].sort((a, b) => mid(a.from) - mid(b.from))) {
    rb.y1 = rb.to.y + (inAt.get(rb.to.id) ?? 0);
    inAt.set(rb.to.id, (inAt.get(rb.to.id) ?? 0) + rb.thick);
  }
  return { nodes: [...nodes.values()], ribbons };
}
