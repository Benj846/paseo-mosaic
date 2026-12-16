// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
/**
 * Maps every catalog name to the React component that renders it.
 * (The catalog itself, with names, usage and docs, lives in packages/genui.)
 */

import { T, Var, select, useGT } from "gt-react";
import { Fragment, useState, type ComponentType, type ReactNode } from "react";
import { dedent, type ElementNode } from "./parser.ts";
import { renderNodes } from "./render.tsx";
import { Inline } from "./prose.tsx";
import { CodeBlock, DiffView, TerminalView } from "./code.tsx";
import { TableView } from "./table.tsx";
import { ChartView, Sparkline } from "./charts.tsx";
import { CanvasView } from "./canvas.tsx";
import { Actions, Choices, Confirm, Form } from "./interactive.tsx";
import {
  Accordion,
  Badges,
  Board,
  Compare,
  Divider,
  Flow,
  ImageBlock,
  Json,
  Links,
  Quote,
  Timeline,
} from "./extra.tsx";
import { Graph, Schema, Sequence, Tree } from "./diagrams.tsx";
import { Flame, Gantt, Quadrant } from "./viz.tsx";
import { Walkthrough } from "./walkthrough.tsx";
import {
  Budget,
  Define,
  Draft,
  Event,
  Itinerary,
  Picks,
  Planner,
  Rating,
  Recipe,
  Weather,
} from "./everyday.tsx";
import { Calculator, Flashcards, Quiz, Timer } from "./tools.tsx";
import { UNNAMED } from "../lib/state.ts";
import { useGenUI } from "./context.tsx";
import { idOf, usePersisted } from "./persist.ts";
import { NewComponent } from "./proposal.tsx";
import { readTicks, tickKeys, type Ticks } from "./ticks.ts";
import { elements, flag, list, oneOf, opt, records, str, tone } from "./util.ts";

export type GenUIComponent = ComponentType<{ node: ElementNode }>;

const TONE_ICON: Record<string, string> = {
  info: "i",
  success: "✓",
  warning: "!",
  danger: "×",
  neutral: "•",
};

function Card({ node }: { node: ElementNode }) {
  const t = tone(node.props.tone);
  const variant = oneOf(node.props.variant, ["surface", "outline", "filled"] as const);
  const collapsible = flag(node.props.collapsible);
  const [folded, setFolded] = useState<boolean | null>(null);
  const open = !collapsible || !(folded ?? node.props.open === false);
  const badge = opt(node.props.badge);
  const hasHead =
    node.props.title != null || node.props.subtitle != null || badge != null || collapsible;
  const head = (
    <>
      <span className="g-card-headings">
        {node.props.title != null && (
          <span className="g-card-title">
            <Inline text={node.props.title} />
          </span>
        )}
        {node.props.subtitle != null && (
          <span className="g-card-subtitle">
            <Inline text={node.props.subtitle} />
          </span>
        )}
      </span>
      {badge && <span className={`g-badge g-tone-${t === "neutral" ? "info" : t}`}>{badge}</span>}
      {collapsible && <span className={`g-fold-mark${open ? " is-open" : ""}`} aria-hidden />}
    </>
  );
  return (
    <section className={`g-card g-card-v-${variant}${t !== "neutral" ? ` g-card-${t}` : ""}`}>
      {hasHead &&
        (collapsible ? (
          <button
            type="button"
            className="g-card-head is-button"
            aria-expanded={open}
            onClick={() => setFolded(open)}
          >
            {head}
          </button>
        ) : (
          <header className="g-card-head">{head}</header>
        ))}
      {open && <div className="g-flow">{renderNodes(node.children)}</div>}
    </section>
  );
}

function Grid({ node }: { node: ElementNode }) {
  const count = node.children.filter((c) => c.type === "element").length;
  const gap = oneOf(node.props.gap, ["md", "sm", "lg"] as const);
  // cols="2:1" gives unequal columns; cols={3} gives equal ones.
  const ratio =
    typeof node.props.cols === "string" && /^\d+(\s*:\s*\d+){1,3}$/.test(node.props.cols.trim())
      ? node.props.cols.split(":").map((n) => Math.max(Number(n), 1))
      : null;
  if (ratio) {
    return (
      <div
        className={`g-grid g-grid-ratio g-gap-${gap}`}
        style={{ ["--tpl" as string]: ratio.map((n) => `minmax(0, ${n}fr)`).join(" ") }}
      >
        {renderNodes(node.children)}
      </div>
    );
  }
  const cols = Math.min(Math.max(Number(node.props.cols) || Math.min(count, 3) || 1, 1), 4);
  return (
    <div className={`g-grid g-gap-${gap}`} style={{ ["--cols" as string]: cols }}>
      {renderNodes(node.children)}
    </div>
  );
}

function Tabs({ node }: { node: ElementNode }) {
  const gt = useGT();
  const tabs = elements(node, "Tab");
  const [active, setActive] = useState(0);
  const current = tabs[Math.min(active, tabs.length - 1)];
  const variant = oneOf(node.props.variant, ["line", "pills", "segmented"] as const);
  return (
    <div className={`g-tabs g-tabs-${variant}`}>
      <div className={variant === "segmented" ? "g-segmented" : "g-tablist"} role="tablist">
        {tabs.map((t, i) => (
          <button
            // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
            key={i}
            type="button"
            role="tab"
            aria-selected={t === current}
            className={t === current ? "is-on" : ""}
            onClick={() => setActive(i)}
          >
            <Inline text={str(t.props.label, gt`Tab ${{ number: i + 1 }}`)} />
          </button>
        ))}
      </div>
      {current && (
        <div className="g-flow g-tabpanel" role="tabpanel">
          {renderNodes(current.children)}
        </div>
      )}
    </div>
  );
}

function Callout({ node }: { node: ElementNode }) {
  const t = tone(node.props.tone, "info");
  const variant = oneOf(node.props.variant, ["soft", "outline", "solid"] as const);
  return (
    <aside className={`g-callout g-callout-${t} g-callout-v-${variant}`}>
      <span className="g-callout-icon" aria-hidden>
        {TONE_ICON[t]}
      </span>
      <div className="g-callout-body">
        {node.props.title != null && (
          <div className="g-callout-title">
            <Inline text={node.props.title} />
          </div>
        )}
        <div className="g-flow">{renderNodes(node.children)}</div>
      </div>
    </aside>
  );
}

function Stat({ node }: { node: ElementNode }) {
  const t = tone(node.props.tone);
  const delta = opt(node.props.delta);
  const variant = oneOf(node.props.variant, ["card", "plain"] as const);
  const gt = useGT();
  const trend = oneOf(node.props.trend, ["", "up", "down", "flat"] as const);
  const spark = list(node.props.spark).map(Number).filter(Number.isFinite);
  return (
    <div className={`g-stat g-stat-${variant}`}>
      <div className="g-stat-label">{str(node.props.label)}</div>
      <div className="g-stat-value">
        {str(node.props.value, "-")}
        {(delta || trend) && (
          <span className={`g-stat-delta g-tone-${t}`}>
            {trend && (
              <span
                aria-label={gt`${select({ trend }, { up: "trending up", down: "trending down", other: "steady" })}`}
              >
                {TREND_ICON[trend]}{" "}
              </span>
            )}
            {delta}
          </span>
        )}
      </div>
      {spark.length > 1 && <Sparkline values={spark} />}
      {node.props.hint != null && (
        <div className="g-stat-hint">
          <Inline text={node.props.hint} />
        </div>
      )}
    </div>
  );
}

const TREND_ICON: Record<string, string> = { up: "↑", down: "↓", flat: "→" };

const STEP_ICON: Record<string, ReactNode> = {
  done: "✓",
  failed: "×",
  active: <i className="g-spinner" />,
  pending: "",
};

function Steps({ node }: { node: ElementNode }) {
  const gt = useGT();
  const steps = elements(node, "Step");
  const variant = oneOf(node.props.variant, ["vertical", "horizontal", "compact"] as const);
  return (
    <ol className={`g-steps g-steps-${variant}`}>
      {steps.map((s, i) => {
        const status = ["done", "active", "pending", "failed"].includes(String(s.props.status))
          ? String(s.props.status)
          : "pending";
        const body = renderNodes(s.children);
        return (
          // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
          <li key={i} className={`g-step g-step-${status}`}>
            <span className="g-step-mark">{STEP_ICON[status] || i + 1}</span>
            <div className="g-step-body">
              <div className="g-step-title">
                <Inline text={str(s.props.title, gt`Step ${{ number: i + 1 }}`)} />
              </div>
              {body.length > 0 && <div className="g-flow g-step-detail">{body}</div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Table({ node }: { node: ElementNode }) {
  return (
    <TableView
      columns={list(node.props.columns)}
      rows={list(node.props.rows)}
      caption={opt(node.props.caption)}
      variant={oneOf(node.props.variant, ["plain", "striped", "bordered"] as const)}
      dense={flag(node.props.dense)}
      sortable={flag(node.props.sortable)}
      searchable={flag(node.props.searchable)}
      pageSize={
        Number(node.props.pageSize) > 0 ? Math.floor(Number(node.props.pageSize)) : undefined
      }
    />
  );
}

function Chart({ node }: { node: ElementNode }) {
  return (
    <ChartView
      type={opt(node.props.type)}
      title={opt(node.props.title)}
      unit={opt(node.props.unit)}
      data={node.props.data}
      series={node.props.series}
      stacked={flag(node.props.stacked)}
      xLabel={opt(node.props.xLabel)}
      yLabel={opt(node.props.yLabel)}
      bins={node.props.bins}
    />
  );
}

function KeyValue({ node }: { node: ElementNode }) {
  const variant = oneOf(node.props.variant, ["rows", "grid", "inline"] as const);
  return (
    <dl className={`g-kv g-kv-${variant}`}>
      {records(node.props.items).map((it, i) => (
        // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
        <div key={i} className="g-kv-row">
          <dt>{str(it.key ?? it.label)}</dt>
          <dd>
            <Inline text={it.value} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

const CHECK_ICON: Record<string, ReactNode> = {
  todo: "",
  done: "✓",
  failed: "×",
  skipped: "–",
  active: <i className="g-spinner" />,
};

/** Models forget the id. Ticks must still last, so such a list is known by its first item. */
const unnamedChecklist = (first: string) => `${UNNAMED}"${first.slice(0, 45)}"`;

function Checklist({ node }: { node: ElementNode }) {
  const gt = useGT();
  const tickable = flag(node.props.tickable);
  // Only the reader's own changes are kept, so items still streaming in keep the state the model gave them.
  const rows = records(node.props.items);
  const keys = tickKeys(rows.map((it) => str(it.label)));
  const [ticks, setTicks] = usePersisted<Ticks>(
    idOf(node.props) ??
      (tickable && rows.length ? unnamedChecklist(str(rows[0].label)) : undefined),
    "Checklist",
    {},
    (raw) => readTicks(raw, keys),
    (t) => {
      const done = (i: number, it: Record<string, unknown>) =>
        t[keys[i]] ?? (it.status === "done" || flag(it.done));
      const names = rows.flatMap((it, i) => (done(i, it) ? [str(it.label)] : []));
      return `ticked ${names.length} of ${rows.length}${names.length ? `: ${names.join(", ")}` : ""}`;
    },
  );
  const items = rows.map((it, i) => {
    const given = oneOf(
      it.status,
      ["todo", "done", "failed", "skipped", "active"] as const,
      flag(it.done) ? "done" : "todo",
    );
    return {
      it,
      status: tickable ? ((ticks[keys[i]] ?? given === "done") ? "done" : "todo") : given,
    };
  });
  const text = (it: Record<string, unknown>) => (
    <span>
      <Inline text={it.label} />
      {it.note != null && (
        <span className="g-check-note">
          <Inline text={it.note} />
        </span>
      )}
    </span>
  );
  return (
    <ul className={`g-checklist${tickable ? " is-tickable" : ""}`}>
      {items.map(({ it, status }, i) => {
        const group = opt(it.group);
        const heading = group && group !== opt(items[i - 1]?.it.group) ? group : null;
        return (
          // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
          <Fragment key={i}>
            {heading && <li className="g-checklist-group">{heading}</li>}
            {tickable ? (
              <li className={`is-${status}`}>
                <button
                  type="button"
                  className="g-tick"
                  aria-pressed={status === "done"}
                  onClick={() => setTicks({ ...ticks, [keys[i]]: status !== "done" })}
                >
                  <span className="g-check">{CHECK_ICON[status]}</span>
                  {text(it)}
                </button>
              </li>
            ) : (
              <li className={`is-${status}`}>
                <span className="g-check">{CHECK_ICON[status]}</span>
                {text(it)}
              </li>
            )}
          </Fragment>
        );
      })}
      {tickable && items.length > 0 && (
        <li className="g-checklist-count">
          {gt`${{ done: items.filter((x) => x.status === "done").length }} of ${{ total: items.length }} done`}
        </li>
      )}
    </ul>
  );
}

function Progress({ node }: { node: ElementNode }) {
  const max = Math.max(Number(node.props.max) || 100, 1);
  const value = Math.min(Math.max(Number(node.props.value) || 0, 0), max);
  const pct = (value / max) * 100;
  const variant = oneOf(node.props.variant, ["bar", "ring", "segments"] as const);
  const t = tone(node.props.tone);
  const cls = `g-progress g-progress-${variant}${t !== "neutral" ? ` g-meter-${t}` : ""}`;
  const figure = max === 100 ? `${Math.round(value)}%` : `${value} / ${max}`;
  const hint = node.props.hint != null && (
    <div className="g-stat-hint">
      <Inline text={node.props.hint} />
    </div>
  );
  const aria = {
    role: "progressbar",
    "aria-valuenow": value,
    "aria-valuemin": 0,
    "aria-valuemax": max,
    "aria-label": str(node.props.label) || undefined,
  } as const;

  if (variant === "ring") {
    const R = 24;
    const C = 2 * Math.PI * R;
    return (
      <div className={cls}>
        <svg viewBox="0 0 60 60" width={60} height={60} {...aria}>
          <circle cx={30} cy={30} r={R} className="g-ring-track" />
          <circle
            cx={30}
            cy={30}
            r={R}
            className="g-ring-fill"
            strokeDasharray={`${(pct / 100) * C} ${C}`}
            transform="rotate(-90 30 30)"
          />
          <text x={30} y={30} dy="0.35em" textAnchor="middle" className="g-ring-text">
            {Math.round(pct)}%
          </text>
        </svg>
        <div>
          <div className="g-ring-label">{str(node.props.label)}</div>
          {max !== 100 && <div className="g-stat-hint">{figure}</div>}
          {hint}
        </div>
      </div>
    );
  }

  const count = Math.min(Math.round(max), 24);
  return (
    <div className={cls}>
      <div className="g-progress-head">
        <span>{str(node.props.label)}</span>
        <b>{figure}</b>
      </div>
      {variant === "segments" ? (
        <div className="g-progress-segs" {...aria}>
          {Array.from({ length: count }, (_, i) => (
            <i key={i} className={i < Math.round((value / max) * count) ? "is-on" : ""} />
          ))}
        </div>
      ) : (
        <div className="g-progress-track" {...aria}>
          <div style={{ width: `${pct}%` }} />
        </div>
      )}
      {hint}
    </div>
  );
}

// ── FileTree ────────────────────────────────────────────────────────────────

interface TreeNode {
  name: string;
  children: Map<string, TreeNode>;
  status?: string;
  note?: unknown;
  isFile: boolean;
}

function buildTree(items: Record<string, unknown>[]): TreeNode {
  const root: TreeNode = { name: "", children: new Map(), isFile: false };
  for (const it of items) {
    const parts = str(it.path).split("/").filter(Boolean);
    let cur = root;
    parts.forEach((part, i) => {
      let next = cur.children.get(part);
      if (!next) {
        next = { name: part, children: new Map(), isFile: false };
        cur.children.set(part, next);
      }
      if (i === parts.length - 1) {
        next.isFile = !str(it.path).endsWith("/");
        next.status = opt(it.status);
        next.note = it.note;
      }
      cur = next;
    });
  }
  return root;
}

const STATUS_MARK: Record<string, string> = {
  added: "A",
  modified: "M",
  deleted: "D",
  renamed: "R",
};

function TreeRows({ node, depth }: { node: TreeNode; depth: number }) {
  const entries = [...node.children.values()].sort(
    (a, b) => Number(a.isFile) - Number(b.isFile) || a.name.localeCompare(b.name),
  );
  return (
    <>
      {entries.map((e) => {
        // Collapse single-child directory chains: src/genui/… on one row.
        let label = e.name;
        let cur = e;
        while (!cur.isFile && cur.children.size === 1) {
          const only = [...cur.children.values()][0];
          if (only.isFile) break;
          label += `/${only.name}`;
          cur = only;
        }
        return (
          <div key={e.name}>
            <div
              className={`g-tree-row${cur.status ? ` g-tree-${cur.status}` : ""}`}
              style={{ paddingLeft: 10 + depth * 16 }}
            >
              <span className="g-tree-icon">{cur.isFile ? "" : "▸"}</span>
              <span className={`g-tree-name${cur.isFile ? "" : " is-dir"}`}>{label}</span>
              {cur.note != null && (
                <span className="g-tree-note">
                  <Inline text={cur.note} />
                </span>
              )}
              {cur.status && (
                <span className="g-tree-status">{STATUS_MARK[cur.status] ?? cur.status}</span>
              )}
            </div>
            {!cur.isFile && <TreeRows node={cur} depth={depth + 1} />}
          </div>
        );
      })}
    </>
  );
}

function FileTree({ node }: { node: ElementNode }) {
  const tree = buildTree(records(node.props.items));
  return (
    <div className="g-panel g-tree">
      {node.props.title != null && (
        <div className="g-panel-head">
          <span className="g-panel-label">{str(node.props.title)}</span>
        </div>
      )}
      <div className="g-tree-body">
        <TreeRows node={tree} depth={0} />
      </div>
    </div>
  );
}

// ── Raw-bodied components ───────────────────────────────────────────────────

const Code = ({ node }: { node: ElementNode }) => (
  <CodeBlock
    code={dedent(node.raw ?? "")}
    lang={opt(node.props.lang)}
    file={opt(node.props.file) ?? opt(node.props.title)}
    streaming={node.streaming}
    lines={flag(node.props.lines)}
    start={
      Number.isFinite(Number(node.props.start)) && node.props.start !== true
        ? Math.max(Math.floor(Number(node.props.start)), 0)
        : 1
    }
    highlight={list(node.props.highlight).map(Number).filter(Number.isFinite)}
    wrap={flag(node.props.wrap)}
  />
);
const Diff = ({ node }: { node: ElementNode }) => (
  <DiffView
    diff={dedent(node.raw ?? "")}
    file={opt(node.props.file)}
    view={oneOf(node.props.view, ["unified", "split"] as const)}
  />
);
const Terminal = ({ node }: { node: ElementNode }) => (
  <TerminalView
    text={dedent(node.raw ?? "")}
    title={opt(node.props.title)}
    streaming={node.streaming}
  />
);
const Canvas = ({ node }: { node: ElementNode }) => (
  <CanvasView
    html={node.raw ?? ""}
    title={opt(node.props.title)}
    height={Number(node.props.height) || undefined}
    streaming={node.streaming}
  />
);

/** Children that only make sense inside their parent render nothing on their own. */
const Orphan = () => null;

/** An Update changes an earlier component; this only tells the reader that it did. */
const Update = ({ node }: { node: ElementNode }) => {
  const { patches, ids } = useGenUI();
  const id = str(node.props.id);
  // Only known once the reply is finished; until then the Update is taken at its word.
  if (patches?.[id] && ids && !ids.has(id))
    return (
      <div className="g-update-note">
        <T>
          Nothing here is called{" "}
          <code>
            <Var>{id}</Var>
          </code>
          , so this update changed nothing.
        </T>
      </div>
    );
  return (
    <div className="g-update-note">
      ↻{" "}
      <T context="this reply changed an earlier component">
        Updated{" "}
        <code>
          <Var>{id}</Var>
        </code>
      </T>
    </div>
  );
};

export const REGISTRY: Record<string, GenUIComponent> = {
  // Layout
  Card,
  Grid,
  Tabs,
  Tab: Orphan,
  Accordion,
  Section: Orphan,
  Divider,
  // Content
  Callout,
  Stat,
  Steps,
  Step: Orphan,
  Timeline,
  KeyValue,
  Checklist,
  Progress,
  Badges,
  Quote,
  Image: ImageBlock,
  Compare,
  Option: Orphan,
  Flow,
  Board,
  Links,
  FileTree,
  // Everyday
  Picks,
  Rating,
  Recipe,
  Itinerary,
  Planner,
  Event,
  Weather,
  Budget,
  Draft,
  Define,
  // Tools
  Calculator,
  Quiz,
  Flashcards,
  Timer,
  // Data
  Table,
  Chart,
  Gantt,
  Flame,
  Quadrant,
  // Diagram
  Graph,
  Sequence,
  Tree,
  Schema,
  // Code
  Code,
  Diff,
  Terminal,
  Json,
  Walkthrough,
  Canvas,
  // Interactive
  Choices,
  Choice: Orphan,
  Actions,
  Button: Orphan,
  Confirm,
  Form,
  Field: Orphan,
  // Changes to what is already on screen
  Update,
  NewComponent,
};
