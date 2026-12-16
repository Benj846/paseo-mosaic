// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
/**
 * The text between components: the inline marks the agent is told about, and what models fall back
 * to (headings, fences, pipe tables), drawn with the component a tag would have produced.
 */

import { Fragment, memo, type ReactNode } from "react";
import { CodeBlock } from "./code.tsx";
import { TableView } from "./table.tsx";

const INLINE =
  /(`[^`\n]+`)|(\*\*[^\n]+?\*\*)|(~~[^~\n]+~~)|(\*[^*\s](?:[^*\n]*[^*\s])?\*)|(\[[^\]\n]+\]\([^)\s]+\))|(https?:\/\/[^\s<>)\]]+)/g;

const safeHref = (url: string) => (/^(https?:|mailto:)/i.test(url) ? url : undefined);

export function renderInline(text: string, keyPrefix = "i"): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let k = 0;
  // matchAll works on a private copy of the regex, so the recursive calls below
  // (bold containing code, etc.) can't disturb this loop's position.
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    const key = `${keyPrefix}${k++}`;
    if (m[1]) out.push(<code key={key}>{tok.slice(1, -1)}</code>);
    else if (m[2]) out.push(<strong key={key}>{renderInline(tok.slice(2, -2), `${key}-`)}</strong>);
    else if (m[3]) out.push(<del key={key}>{tok.slice(2, -2)}</del>);
    else if (m[4]) out.push(<em key={key}>{renderInline(tok.slice(1, -1), `${key}-`)}</em>);
    else if (m[5]) {
      const split = tok.lastIndexOf("](");
      const href = safeHref(tok.slice(split + 2, -1));
      const label = tok.slice(1, split);
      out.push(
        href ? (
          <a key={key} href={href} target="_blank" rel="noreferrer">
            {renderInline(label, `${key}-`)}
          </a>
        ) : (
          label
        ),
      );
    } else if (m[6]) {
      out.push(
        <a key={key} href={tok} target="_blank" rel="noreferrer">
          {tok}
        </a>,
      );
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

type Block =
  | { t: "p"; text: string }
  | { t: "h"; level: number; text: string }
  | { t: "hr" }
  | { t: "quote"; text: string }
  | { t: "code"; lang: string; code: string; open: boolean }
  | { t: "list"; items: { depth: number; marker: string | null; text: string }[] }
  | { t: "table"; columns: string[]; rows: string[][] };

const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const splitRow = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());

function parseBlocks(src: string): Block[] {
  const lines = src.split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) {
      i++;
      continue;
    }

    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim();
      const body: string[] = [];
      i++;
      let open = true;
      while (i < lines.length) {
        if (lines[i].trim().startsWith("```")) {
          open = false;
          i++;
          break;
        }
        body.push(lines[i++]);
      }
      blocks.push({ t: "code", lang, code: body.join("\n"), open });
      continue;
    }

    const h = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (h) {
      blocks.push({ t: "h", level: h[1].length, text: h[2].replace(/\s+#+$/, "") });
      i++;
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ t: "hr" });
      i++;
      continue;
    }

    if (trimmed.startsWith("|") && /^\|?\s*:?-{2,}/.test(lines[i + 1]?.trim() ?? "")) {
      const columns = splitRow(trimmed);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(splitRow(lines[i++]));
      blocks.push({ t: "table", columns, rows });
      continue;
    }

    if (LIST_ITEM.test(line)) {
      const items: { depth: number; marker: string | null; text: string }[] = [];
      while (i < lines.length) {
        const m = LIST_ITEM.exec(lines[i]);
        if (m) {
          items.push({
            depth: Math.floor(m[1].replace(/\t/g, "  ").length / 2),
            marker: /\d/.test(m[2]) ? m[2] : null,
            text: m[3],
          });
          i++;
        } else if (lines[i].trim() && /^\s+/.test(lines[i]) && items.length) {
          items[items.length - 1].text += ` ${lines[i].trim()}`; // wrapped continuation line
          i++;
        } else break;
      }
      blocks.push({ t: "list", items });
      continue;
    }

    if (trimmed.startsWith(">")) {
      const body: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">"))
        body.push(lines[i++].trim().replace(/^>\s?/, ""));
      blocks.push({ t: "quote", text: body.join(" ") });
      continue;
    }

    const para: string[] = [];
    while (i < lines.length) {
      const l = lines[i];
      const tr = l.trim();
      if (
        !tr ||
        tr.startsWith("```") ||
        /^#{1,6}\s/.test(tr) ||
        LIST_ITEM.test(l) ||
        tr.startsWith(">")
      )
        break;
      if (tr.startsWith("|") && /^\|?\s*:?-{2,}/.test(lines[i + 1]?.trim() ?? "")) break;
      para.push(tr);
      i++;
    }
    blocks.push({ t: "p", text: para.join(" ") });
  }
  return blocks;
}

export const Prose = memo(function Prose({ text }: { text: string }) {
  const blocks = parseBlocks(text);
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.t) {
          case "p":
            // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
            return <p key={i}>{renderInline(b.text)}</p>;
          case "h":
            return (
              <div
                // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                key={i}
                className={`g-heading g-h${Math.min(b.level, 3)}`}
                role="heading"
                aria-level={b.level}
              >
                {renderInline(b.text)}
              </div>
            );
          case "hr":
            // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
            return <hr key={i} className="g-hr" />;
          case "quote":
            return (
              // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
              <blockquote key={i} className="g-quote">
                {renderInline(b.text)}
              </blockquote>
            );
          case "code":
            // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
            return <CodeBlock key={i} code={b.code} lang={b.lang} streaming={b.open} />;
          case "table":
            // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
            return <TableView key={i} columns={b.columns} rows={b.rows} />;
          case "list":
            return (
              // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
              <div key={i} className="g-list" role="list">
                {b.items.map((it, j) => (
                  <div
                    // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
                    key={j}
                    className="g-li"
                    role="listitem"
                    style={{ marginLeft: it.depth * 18 }}
                  >
                    <span className={it.marker ? "g-li-num" : "g-li-dot"}>
                      {it.marker
                        ? `${b.items.slice(0, j + 1).filter((x) => x.marker).length}.`
                        : ""}
                    </span>
                    <span>{renderInline(it.text)}</span>
                  </div>
                ))}
              </div>
            );
        }
      })}
    </>
  );
});

/** Inline-formatted text for places that take a single line (titles, cells). */
export function Inline({ text }: { text: unknown }) {
  if (text == null) return null;
  return <Fragment>{renderInline(String(text))}</Fragment>;
}
