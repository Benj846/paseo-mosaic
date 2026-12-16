// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
/**
 * The second wave of catalog components: more ways to give content a shape
 * (events in time, alternatives side by side, a chain of stages, work in
 * columns, data as a tree) so a reply is not limited to cards and tables.
 */

import { T, part, plural, useGT } from "gt-react";
import { Fragment, useState, type ReactNode } from "react";
import type { ElementNode } from "./parser.ts";
import { parseRelaxed } from "./relaxed.ts";
import { renderNodes } from "./render.tsx";
import { Inline } from "./prose.tsx";
import { CopyButton, Panel } from "./code.tsx";
import { useGenUI } from "./context.tsx";
import { elements, flag, list, oneOf, opt, records, safeHref, safeSrc, str, tone } from "./util.ts";

/** Items may be written as bare strings or as objects; normalise to objects keyed by `key`. */
const asRecords = (v: unknown, key: string): Record<string, unknown>[] =>
  list(v)
    .filter((x) => x != null && !Array.isArray(x))
    .map((x) => (typeof x === "object" ? (x as Record<string, unknown>) : { [key]: x }));

// ── Accordion ───────────────────────────────────────────────────────────────

export function Accordion({ node }: { node: ElementNode }) {
  const gt = useGT();
  const sections = elements(node, "Section");
  const multiple = flag(node.props.multiple);
  // Only what the reader has toggled is stored, so sections that stream in later still honour their own `open`.
  const [touched, setTouched] = useState<Record<number, boolean>>({});
  const isOpen = (i: number) => touched[i] ?? flag(sections[i].props.open);
  const toggle = (i: number) =>
    setTouched((prev) => {
      const next = !isOpen(i);
      if (multiple || !next) return { ...prev, [i]: next };
      return Object.fromEntries(sections.map((_, k) => [k, k === i]));
    });
  return (
    <div className="g-accordion">
      {sections.map((s, i) => {
        const open = isOpen(i);
        const t = tone(s.props.tone);
        const badge = opt(s.props.badge);
        return (
          // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
          <div key={i} className={`g-acc-item${open ? " is-open" : ""}`}>
            <button
              type="button"
              className="g-acc-head"
              aria-expanded={open}
              onClick={() => toggle(i)}
            >
              <span className={`g-fold-mark${open ? " is-open" : ""}`} aria-hidden />
              <span className="g-acc-title">
                <Inline text={str(s.props.title, gt`Section ${{ number: i + 1 }}`)} />
              </span>
              {badge && <span className={`g-badge g-tone-${t}`}>{badge}</span>}
            </button>
            {open && <div className="g-flow g-acc-body">{renderNodes(s.children)}</div>}
          </div>
        );
      })}
    </div>
  );
}

// ── Divider ─────────────────────────────────────────────────────────────────

export function Divider({ node }: { node: ElementNode }) {
  const label = opt(node.props.label);
  return (
    <div className="g-divider" role="separator">
      {label && (
        <span>
          <Inline text={label} />
        </span>
      )}
    </div>
  );
}

// ── Timeline ────────────────────────────────────────────────────────────────

export function Timeline({ node }: { node: ElementNode }) {
  const items = records(node.props.items);
  return (
    <ol className="g-timeline">
      {items.map((it, i) => (
        // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
        <li key={i} className={`g-tl-item g-tl-${tone(it.tone)}`}>
          <span className="g-tl-time">{str(it.time)}</span>
          <span className="g-tl-dot" aria-hidden />
          <div className="g-tl-body">
            <div className="g-tl-title">
              <Inline text={it.title ?? it.label} />
            </div>
            {it.detail != null && (
              <div className="g-tl-detail">
                <Inline text={it.detail} />
              </div>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

// ── Badges ──────────────────────────────────────────────────────────────────

export function Badges({ node }: { node: ElementNode }) {
  const variant = oneOf(node.props.variant, ["soft", "outline", "dot"] as const);
  return (
    <div className={`g-badges g-badges-${variant}`}>
      {asRecords(node.props.items, "text").map((it, i) => (
        // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
        <span key={i} className={`g-badge g-tone-${tone(it.tone)}`}>
          {variant === "dot" && <i aria-hidden />}
          <span>{str(it.text ?? it.label)}</span>
        </span>
      ))}
    </div>
  );
}

// ── Quote ───────────────────────────────────────────────────────────────────

export function Quote({ node }: { node: ElementNode }) {
  const source = opt(node.props.source);
  const href = safeHref(node.props.href);
  return (
    <figure className="g-quoteblock">
      <blockquote className="g-flow">{renderNodes(node.children)}</blockquote>
      {(source || href) && (
        <figcaption>
          {href ? (
            <a href={href} target="_blank" rel="noreferrer">
              {source ?? href.replace(/^https?:\/\//, "")}
            </a>
          ) : (
            <Inline text={source} />
          )}
        </figcaption>
      )}
    </figure>
  );
}

// ── Image ───────────────────────────────────────────────────────────────────

export function ImageBlock({ node }: { node: ElementNode }) {
  const gt = useGT();
  const src = safeSrc(node.props.src);
  const href = safeHref(node.props.href);
  const caption = opt(node.props.caption);
  const alt = str(node.props.alt, caption ?? "");
  const width =
    typeof node.props.width === "number" || /^\d+$/.test(str(node.props.width))
      ? Number(node.props.width)
      : undefined;
  const [failed, setFailed] = useState(false);
  // While the tag is still streaming in, `src` may be half-written: show nothing rather than a broken picture.
  if (!src)
    return node.streaming ? null : (
      <div className="g-image-missing">
        <T>No image</T>
      </div>
    );
  const img = failed ? (
    <div className="g-image-missing">
      {alt ? gt`Could not load ${{ name: alt }}` : gt`Could not load image`}
    </div>
  ) : (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
  return (
    <figure className="g-image" style={width ? { maxWidth: width } : undefined}>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer">
          {img}
        </a>
      ) : (
        img
      )}
      {caption && (
        <figcaption>
          <Inline text={caption} />
        </figcaption>
      )}
    </figure>
  );
}

// ── Compare ─────────────────────────────────────────────────────────────────

export function Compare({ node }: { node: ElementNode }) {
  const gt = useGT();
  const { send, disabled } = useGenUI();
  const [picked, setPicked] = useState<number | null>(null);
  const options = elements(node, "Option");
  const locked = disabled || node.streaming || picked != null;
  const points = (v: unknown, kind: "pro" | "con") =>
    list(v).map((p, k) => (
      // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
      <li key={`${kind}${k}`} className={`g-cmp-${kind}`}>
        <span aria-hidden>{kind === "pro" ? "+" : "−"}</span>
        <span>
          <Inline text={p} />
        </span>
      </li>
    ));
  return (
    <div
      className="g-grid g-compare"
      style={{ ["--cols" as string]: Math.min(Math.max(options.length, 1), 4) }}
    >
      {options.map((o, i) => {
        const body = renderNodes(o.children);
        const message = opt(o.props.send);
        const recommended = flag(o.props.recommended);
        return (
          <section
            // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
            key={i}
            className={`g-card g-cmp-option${recommended ? " is-recommended" : ""}${picked === i ? " is-picked" : ""}`}
          >
            <header className="g-card-head">
              <span className="g-card-headings">
                <span className="g-card-title">
                  <Inline text={str(o.props.title, gt`Option ${{ number: i + 1 }}`)} />
                </span>
                {o.props.subtitle != null && (
                  <span className="g-card-subtitle">
                    <Inline text={o.props.subtitle} />
                  </span>
                )}
              </span>
              {recommended && (
                <span className="g-badge g-tone-info">
                  <T>Recommended</T>
                </span>
              )}
            </header>
            {body.length > 0 && <div className="g-flow">{body}</div>}
            {(list(o.props.pros).length > 0 || list(o.props.cons).length > 0) && (
              <ul className="g-cmp-points">
                {points(o.props.pros, "pro")}
                {points(o.props.cons, "con")}
              </ul>
            )}
            {message && (
              <button
                type="button"
                className={`g-btn ${recommended ? "g-btn-primary" : "g-btn-secondary"} g-cmp-pick${picked === i ? " is-sent" : ""}`}
                disabled={locked}
                onClick={() => {
                  setPicked(i);
                  send(message);
                }}
              >
                {picked === i ? gt`Chosen` : gt`Choose this`}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}

// ── Flow ────────────────────────────────────────────────────────────────────

export function Flow({ node }: { node: ElementNode }) {
  const direction = oneOf(node.props.direction, ["row", "column"] as const);
  const items = asRecords(node.props.items, "label");
  return (
    <div className={`g-flowchart g-flowchart-${direction}`} role="list">
      {items.map((it, i) => (
        // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
        <Fragment key={i}>
          {i > 0 && (
            <div className="g-flow-edge" aria-hidden={it.edge == null}>
              {it.edge != null && <span className="g-flow-edge-label">{str(it.edge)}</span>}
              <span className="g-flow-arrow">{direction === "row" ? "→" : "↓"}</span>
            </div>
          )}
          <div className={`g-flow-node g-flow-${tone(it.tone)}`} role="listitem">
            <div className="g-flow-label">
              <Inline text={it.label ?? it.title} />
            </div>
            {it.note != null && (
              <div className="g-flow-note">
                <Inline text={it.note} />
              </div>
            )}
          </div>
        </Fragment>
      ))}
    </div>
  );
}

// ── Board ───────────────────────────────────────────────────────────────────

export function Board({ node }: { node: ElementNode }) {
  const gt = useGT();
  const columns = records(node.props.columns);
  return (
    <div className="g-board">
      {columns.map((col, i) => {
        const cards = asRecords(col.items, "title");
        return (
          // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
          <section key={i} className="g-board-col">
            <header className={`g-board-head g-tone-${tone(col.tone)}`}>
              <i aria-hidden />
              <span className="g-board-title">
                {str(col.title, gt`Column ${{ number: i + 1 }}`)}
              </span>
              <span className="g-board-count">{cards.length}</span>
            </header>
            <div className="g-board-cards">
              {cards.map((c, k) => (
                // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                <div key={k} className={`g-board-card g-flow-${tone(c.tone)}`}>
                  <div>
                    <Inline text={c.title ?? c.label} />
                  </div>
                  {c.note != null && (
                    <div className="g-board-note">
                      <Inline text={c.note} />
                    </div>
                  )}
                  {c.tag != null && (
                    <span className={`g-badge g-tone-${tone(c.tone)}`}>{str(c.tag)}</span>
                  )}
                </div>
              ))}
              {cards.length === 0 && (
                <div className="g-board-empty">
                  <T>Nothing here</T>
                </div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

// ── Links ───────────────────────────────────────────────────────────────────

const hostOf = (url: string) => {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return "";
  }
};

export function Links({ node }: { node: ElementNode }) {
  return (
    <div className="g-links">
      {records(node.props.items).map((it, i) => {
        const href = safeHref(it.url ?? it.href);
        const inner = (
          <>
            <span className="g-link-title">{str(it.title ?? it.label, href ?? "")}</span>
            {href && <span className="g-link-host">{hostOf(href)} ↗</span>}
            {it.description != null && (
              <span className="g-link-desc">
                <Inline text={it.description} />
              </span>
            )}
          </>
        );
        // A URL that is not http(s) is shown as text, never as something to click.
        return href ? (
          // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
          <a key={i} className="g-link" href={href} target="_blank" rel="noreferrer">
            {inner}
          </a>
        ) : (
          // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
          <div key={i} className="g-link">
            {inner}
          </div>
        );
      })}
    </div>
  );
}

// ── Json ────────────────────────────────────────────────────────────────────

function JsonValue({ value }: { value: unknown }) {
  if (value === null) return <span className="g-json-null">null</span>;
  if (typeof value === "string") return <span className="g-json-str">{JSON.stringify(value)}</span>;
  if (typeof value === "number") return <span className="g-json-num">{String(value)}</span>;
  if (typeof value === "boolean") return <span className="g-json-bool">{String(value)}</span>;
  return <span className="g-json-null">{String(value)}</span>;
}

function JsonNode({
  label,
  value,
  depth,
  expand,
}: {
  label?: string;
  value: unknown;
  depth: number;
  expand: number;
}) {
  const gt = useGT();
  const isBranch = value !== null && typeof value === "object";
  const [open, setOpen] = useState(depth < expand);
  const key = label != null && <span className="g-json-key">{label}: </span>;
  if (!isBranch) {
    return (
      <div className="g-json-row" style={{ paddingLeft: depth * 16 + 16 }}>
        {key}
        <JsonValue value={value} />
      </div>
    );
  }
  const isArray = Array.isArray(value);
  const entries: [string, unknown][] = isArray
    ? (value as unknown[]).map((v, i) => [String(i), v])
    : Object.entries(value as Record<string, unknown>);
  const count = entries.length;
  const summary = isArray
    ? `[ ${gt`${plural({ count }, { one: part`${{ count }} item`, other: part`${{ count }} items` })}`} ]`
    : `{ ${gt`${plural({ count }, { one: part`${{ count }} key`, other: part`${{ count }} keys` })}`} }`;
  let rows: ReactNode = null;
  if (open) {
    // Very long arrays are capped so one huge response cannot stall the page.
    const shown = entries.slice(0, 200);
    rows = (
      <>
        {shown.map(([k, v]) => (
          <JsonNode
            key={k}
            label={isArray ? undefined : k}
            value={v}
            depth={depth + 1}
            expand={expand}
          />
        ))}
        {entries.length > shown.length && (
          <div className="g-json-row g-json-null" style={{ paddingLeft: (depth + 1) * 16 + 16 }}>
            {gt`… ${{ count: entries.length - shown.length }} more`}
          </div>
        )}
      </>
    );
  }
  return (
    <>
      <button
        type="button"
        className="g-json-row g-json-branch"
        style={{ paddingLeft: depth * 16 }}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="g-json-fold">
          <span className={`g-fold-mark${open ? " is-open" : ""}`} aria-hidden />
        </span>
        {key}
        <span className="g-json-null">{open ? (isArray ? "[" : "{") : summary}</span>
      </button>
      {rows}
      {open && (
        <div className="g-json-row g-json-null" style={{ paddingLeft: depth * 16 + 16 }}>
          {isArray ? "]" : "}"}
        </div>
      )}
    </>
  );
}

export function Json({ node }: { node: ElementNode }) {
  const raw = (node.raw ?? "").trim();
  // The relaxed parser accepts a value that is still arriving, so the tree grows while it streams.
  const value = (() => {
    if (!raw) return undefined;
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      return parseRelaxed(raw).value;
    }
  })();
  const depth =
    Number.isFinite(Number(node.props.depth)) && node.props.depth !== true
      ? Math.max(Number(node.props.depth), 0)
      : 2;
  return (
    <Panel
      className="g-json"
      label={opt(node.props.title) ?? "JSON"}
      actions={<CopyButton text={raw} />}
    >
      <div className="g-json-body">
        {value === undefined ? (
          <span className="g-json-null">{raw || "…"}</span>
        ) : (
          <JsonNode value={value} depth={0} expand={depth} />
        )}
      </div>
    </Panel>
  );
}
