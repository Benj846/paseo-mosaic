// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
import { T, part, plural, useGT } from "gt-react";
import { useState } from "react";
import { Inline } from "./prose.tsx";
import { safeSrc } from "./util.ts";

const isNumeric = (v: unknown) =>
  typeof v === "number" ||
  (typeof v === "string" && /^[-+]?[\d,.]+\s?(%|[a-zA-Zµ]{1,4})?$/.test(v.trim()) && /\d/.test(v));

function Cell({ value }: { value: unknown }) {
  if (value == null || value === "") return <span className="g-faint">-</span>;
  if (typeof value === "boolean")
    return <span className={value ? "g-tone-success" : "g-faint"}>{value ? "✓" : "-"}</span>;
  if (typeof value === "object") {
    const v = value as { text?: unknown; tone?: unknown; image?: unknown; alt?: unknown };
    if (v.image != null) {
      const src = safeSrc(v.image);
      return src ? (
        <span className="g-cell-image">
          <img
            src={src}
            alt={String(v.alt ?? v.text ?? "")}
            loading="lazy"
            referrerPolicy="no-referrer"
          />
          {v.text != null && <small>{String(v.text)}</small>}
        </span>
      ) : (
        <span className="g-faint">-</span>
      );
    }
    if (v.text != null)
      return (
        <span className={`g-badge g-tone-${String(v.tone ?? "neutral")}`}>{String(v.text)}</span>
      );
    return <code>{JSON.stringify(value)}</code>;
  }
  return <Inline text={value} />;
}

/** What a cell sorts by: its number if it reads as one, otherwise its text. */
function sortKey(value: unknown, numeric: boolean): number | string {
  const text =
    value && typeof value === "object"
      ? String((value as { text?: unknown }).text ?? "")
      : String(value ?? "");
  if (!numeric) return text.replace(/[`*]/g, "").toLowerCase();
  const n = parseFloat(text.replace(/,/g, ""));
  return Number.isFinite(n) ? n : Number.NEGATIVE_INFINITY;
}

export interface TableProps {
  columns: unknown[];
  rows: unknown[];
  caption?: string;
  variant?: "plain" | "striped" | "bordered";
  dense?: boolean;
  sortable?: boolean;
  /** A filter box above the table; matches any cell. */
  searchable?: boolean;
  /** Show this many rows at a time, with a pager. */
  pageSize?: number;
}

const cellText = (value: unknown) =>
  value && typeof value === "object"
    ? String((value as { text?: unknown }).text ?? (value as { alt?: unknown }).alt ?? "")
    : String(value ?? "");

export function TableView({
  columns,
  rows,
  caption,
  variant = "plain",
  dense = false,
  sortable = false,
  searchable = false,
  pageSize,
}: TableProps) {
  const gt = useGT();
  const [sort, setSort] = useState<{ col: number; dir: 1 | -1 } | null>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const body = rows.map((r) =>
    Array.isArray(r)
      ? r
      : r && typeof r === "object"
        ? columns.map((c) => (r as Record<string, unknown>)[String(c)])
        : [r],
  );
  const width = Math.max(columns.length, ...body.map((r) => r.length), 1);
  // Right-align a column when every filled cell in it reads as a number.
  const numeric = Array.from({ length: width }, (_, c) => {
    const cells = body.map((r) => r[c]).filter((v) => v != null && v !== "");
    return cells.length > 0 && cells.every(isNumeric);
  });
  // Column alignment is decided on all rows, so it does not shift as the reader filters.
  const matching = (() => {
    const q = query.trim().toLowerCase();
    return q ? body.filter((r) => r.some((c) => cellText(c).toLowerCase().includes(q))) : body;
  })();
  const ordered = (() => {
    if (!sort) return matching;
    const isNum = numeric[sort.col];
    return matching
      .map((r, i) => ({ r, i, k: sortKey(r[sort.col], isNum) }))
      .sort((a, b) => (a.k < b.k ? -sort.dir : a.k > b.k ? sort.dir : a.i - b.i))
      .map((x) => x.r);
  })();

  // First click sorts ascending (descending for numbers, where "largest first" is the usual question), then flips, then clears.
  const cycle = (col: number) =>
    setSort((cur) => {
      const first: 1 | -1 = numeric[col] ? -1 : 1;
      if (!cur || cur.col !== col) return { col, dir: first };
      return cur.dir === first ? { col, dir: first === 1 ? -1 : 1 } : null;
    });

  const pages = pageSize ? Math.max(Math.ceil(ordered.length / pageSize), 1) : 1;
  const current = Math.min(page, pages - 1);
  const visible = pageSize ? ordered.slice(current * pageSize, (current + 1) * pageSize) : ordered;

  return (
    <figure className={`g-table-wrap g-table-${variant}${dense ? " is-dense" : ""}`}>
      {searchable && (
        <div className="g-table-tools">
          <input
            type="search"
            value={query}
            placeholder={gt`Filter rows`}
            aria-label={gt`Filter rows`}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
          />
          <span>
            {query.trim()
              ? gt`${{ shown: matching.length }} of ${{ total: body.length }}`
              : gt`${plural(
                  { count: body.length },
                  {
                    one: part`${{ count: body.length }} row`,
                    other: part`${{ count: body.length }} rows`,
                  },
                )}`}
          </span>
        </div>
      )}
      <div className="g-table-scroll">
        <table className="g-table">
          {columns.length > 0 && (
            <thead>
              <tr>
                {columns.map((c, i) => (
                  <th
                    // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                    key={i}
                    className={numeric[i] ? "num" : undefined}
                    aria-sort={
                      sort?.col === i ? (sort.dir === 1 ? "ascending" : "descending") : undefined
                    }
                  >
                    {sortable ? (
                      <button type="button" className="g-sort" onClick={() => cycle(i)}>
                        <Inline text={c} />
                        <span className="g-sort-mark">
                          {sort?.col === i ? (sort.dir === 1 ? "↑" : "↓") : "↕"}
                        </span>
                      </button>
                    ) : (
                      <Inline text={c} />
                    )}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {visible.map((r, i) => (
              // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
              <tr key={i}>
                {Array.from({ length: width }, (_, c) => (
                  <td key={c} className={numeric[c] ? "num" : undefined}>
                    <Cell value={r[c]} />
                  </td>
                ))}
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={width} className="g-table-none">
                  <T>No rows match</T>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {pageSize != null && ordered.length > pageSize && (
        <div className="g-table-pager">
          <span>
            {gt`${{ from: current * pageSize + 1 }}–${{ to: Math.min((current + 1) * pageSize, ordered.length) }} of ${{ total: ordered.length }}`}
          </span>
          <button
            type="button"
            className="g-copy"
            disabled={current === 0}
            onClick={() => setPage(current - 1)}
          >
            <T context="previous page of a table">Previous</T>
          </button>
          <button
            type="button"
            className="g-copy"
            disabled={current >= pages - 1}
            onClick={() => setPage(current + 1)}
          >
            <T context="next page of a table">Next</T>
          </button>
        </div>
      )}
      {caption && <figcaption className="g-caption">{caption}</figcaption>}
    </figure>
  );
}
