// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
import { useGT } from "gt-react";
import { memo, useState, type ReactNode } from "react";
import hljs from "highlight.js/lib/common";

const ALIASES: Record<string, string> = {
  tsx: "typescript",
  jsx: "javascript",
  sh: "bash",
  zsh: "bash",
  shell: "bash",
  yml: "yaml",
  py: "python",
  rs: "rust",
  md: "markdown",
  html: "xml",
  vue: "xml",
  svelte: "xml",
};

const EXT_LANG: Record<string, string> = {
  ts: "typescript",
  tsx: "typescript",
  js: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  py: "python",
  rs: "rust",
  go: "go",
  rb: "ruby",
  java: "java",
  kt: "kotlin",
  swift: "swift",
  c: "c",
  h: "c",
  cpp: "cpp",
  cs: "csharp",
  php: "php",
  sh: "bash",
  json: "json",
  yaml: "yaml",
  yml: "yaml",
  toml: "ini",
  md: "markdown",
  html: "xml",
  xml: "xml",
  css: "css",
  scss: "scss",
  sql: "sql",
};

export function langFromPath(path: string | undefined): string {
  const ext = path?.split(".").pop()?.toLowerCase() ?? "";
  return EXT_LANG[ext] ?? "";
}

function highlight(code: string, lang: string): string | null {
  const name = ALIASES[lang.toLowerCase()] ?? lang.toLowerCase();
  if (!name || !hljs.getLanguage(name) || code.length > 200_000) return null;
  try {
    return hljs.highlight(code, { language: name, ignoreIllegals: true }).value;
  } catch {
    return null;
  }
}

export function CopyButton({ text }: { text: string }) {
  const gt = useGT();
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="g-copy"
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        });
      }}
    >
      {copied ? gt`Copied` : gt`Copy`}
    </button>
  );
}

export function Panel({
  label,
  meta,
  actions,
  children,
  className = "",
}: {
  label?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`g-panel ${className}`}>
      {(label || meta || actions) && (
        <div className="g-panel-head">
          <span className="g-panel-label">{label}</span>
          {meta && <span className="g-panel-meta">{meta}</span>}
          <span className="g-panel-actions">{actions}</span>
        </div>
      )}
      {children}
    </div>
  );
}

export interface CodeProps {
  code: string;
  lang?: string;
  file?: string;
  streaming?: boolean;
  /** Show a line-number gutter, counting from `start`. */
  lines?: boolean;
  start?: number;
  /** Line numbers (in the same numbering as the gutter) to mark. Implies `lines`. */
  highlight?: number[];
  /** Wrap long lines instead of scrolling. Turns the gutter off, since wrapped rows no longer map to lines. */
  wrap?: boolean;
}

export const CodeBlock = memo(function CodeBlock({
  code,
  lang = "",
  file,
  streaming,
  lines,
  start = 1,
  highlight: marks,
  wrap,
}: CodeProps) {
  const gt = useGT();
  const language = lang || langFromPath(file);
  const html = highlight(code, language);
  const count = code.split("\n").length;
  const gutter = !wrap && (lines || (marks?.length ?? 0) > 0);
  const marked = new Set(marks);
  const body =
    html != null ? <code dangerouslySetInnerHTML={{ __html: html }} /> : <code>{code}</code>;
  return (
    <Panel
      label={
        file ? (
          <span className="g-file">{file}</span>
        ) : (
          language || gt({ context: "code block without a language" })`text`
        )
      }
      meta={file && language ? language : undefined}
      actions={<CopyButton text={code} />}
    >
      {gutter ? (
        <pre className="g-code has-lines">
          <span className="g-gutter" aria-hidden>
            {Array.from({ length: count }, (_, i) => (
              <span key={i} className={marked.has(start + i) ? "is-marked" : undefined}>
                {start + i}
                {"\n"}
              </span>
            ))}
          </span>
          <span className="g-code-body">
            {/* Highlight stripes sit behind the text, positioned by line so multi-line tokens stay intact. */}
            {[...marked]
              .filter((n) => n >= start && n < start + count)
              .map((n) => (
                <span key={n} className="g-code-mark" style={{ top: `${(n - start) * 1.6}em` }} />
              ))}
            {body}
            {streaming && <span className="g-caret" />}
          </span>
        </pre>
      ) : (
        <pre className={`g-code${wrap ? " is-wrap" : ""}`}>
          {body}
          {streaming && <span className="g-caret" />}
        </pre>
      )}
    </Panel>
  );
});

// ── Diff ────────────────────────────────────────────────────────────────────

interface DiffLine {
  kind: "add" | "del" | "ctx" | "hunk";
  text: string;
  oldNo?: number;
  newNo?: number;
}

function parseDiff(src: string): {
  lines: DiffLine[];
  added: number;
  removed: number;
  file?: string;
} {
  const lines: DiffLine[] = [];
  let oldNo = 0;
  let newNo = 0;
  let added = 0;
  let removed = 0;
  let file: string | undefined;
  let numbered = false;
  for (const raw of src.split("\n")) {
    if (raw.startsWith("diff --git") || raw.startsWith("index ") || raw.startsWith("\\ No newline"))
      continue;
    if (raw.startsWith("+++ ") || raw.startsWith("--- ")) {
      const p = raw
        .slice(4)
        .trim()
        .replace(/^[ab]\//, "");
      if (raw.startsWith("+++ ") && p !== "/dev/null") file = p;
      continue;
    }
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/.exec(raw);
    if (hunk) {
      oldNo = Number(hunk[1]);
      newNo = Number(hunk[2]);
      numbered = true;
      lines.push({ kind: "hunk", text: hunk[3].trim() });
      continue;
    }
    if (raw.startsWith("@@")) {
      lines.push({ kind: "hunk", text: "" });
      continue;
    }
    if (raw.startsWith("+")) {
      lines.push({ kind: "add", text: raw.slice(1), newNo: numbered ? newNo++ : undefined });
      added++;
    } else if (raw.startsWith("-")) {
      lines.push({ kind: "del", text: raw.slice(1), oldNo: numbered ? oldNo++ : undefined });
      removed++;
    } else {
      lines.push({
        kind: "ctx",
        text: raw.startsWith(" ") ? raw.slice(1) : raw,
        oldNo: numbered ? oldNo++ : undefined,
        newNo: numbered ? newNo++ : undefined,
      });
    }
  }
  if (lines[0]?.kind === "hunk" && !lines[0].text) lines.shift();
  return { lines, added, removed, file };
}

type SplitRow = { hunk: string } | { left?: DiffLine; right?: DiffLine };

/** Pairs each run of removals with the additions that follow it, so rewritten lines sit side by side. */
function toSplit(lines: DiffLine[]): SplitRow[] {
  const rows: SplitRow[] = [];
  let dels: DiffLine[] = [];
  let adds: DiffLine[] = [];
  const flush = () => {
    for (let i = 0; i < Math.max(dels.length, adds.length); i++)
      rows.push({ left: dels[i], right: adds[i] });
    dels = [];
    adds = [];
  };
  for (const l of lines) {
    if (l.kind === "del") {
      if (adds.length) flush();
      dels.push(l);
    } else if (l.kind === "add") adds.push(l);
    else {
      flush();
      rows.push(l.kind === "hunk" ? { hunk: l.text } : { left: l, right: l });
    }
  }
  flush();
  return rows;
}

function SplitSide({ line, side }: { line?: DiffLine; side: "old" | "new" }) {
  const kind = !line ? "none" : line.kind;
  return (
    <>
      <span className={`g-diff-no g-diff-${kind}`}>
        {(side === "old" ? line?.oldNo : line?.newNo) ?? ""}
      </span>
      <span className={`g-diff-text g-diff-${kind}`}>{line ? line.text || " " : ""}</span>
    </>
  );
}

export const DiffView = memo(function DiffView({
  diff,
  file,
  view = "unified",
}: {
  diff: string;
  file?: string;
  view?: "unified" | "split";
}) {
  const parsed = parseDiff(diff);
  const name = file ?? parsed.file;
  const meta = (
    <>
      <span className="g-tone-success">+{parsed.added}</span>{" "}
      <span className="g-tone-danger">−{parsed.removed}</span>
    </>
  );
  if (view === "split") {
    return (
      <Panel label={name ? <span className="g-file">{name}</span> : "diff"} meta={meta}>
        <div className="g-diff g-diff-split">
          {toSplit(parsed.lines).map((row, i) =>
            "hunk" in row ? (
              // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
              <div key={i} className="g-diff-hunk">
                {row.hunk || "⋯"}
              </div>
            ) : (
              // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
              <div key={i} className="g-diff-row">
                <SplitSide line={row.left} side="old" />
                <SplitSide line={row.right} side="new" />
              </div>
            ),
          )}
        </div>
      </Panel>
    );
  }
  return (
    <Panel label={name ? <span className="g-file">{name}</span> : "diff"} meta={meta}>
      <div className="g-diff">
        {parsed.lines.map((l, i) =>
          l.kind === "hunk" ? (
            // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
            <div key={i} className="g-diff-hunk">
              {l.text || "⋯"}
            </div>
          ) : (
            // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
            <div key={i} className={`g-diff-line g-diff-${l.kind}`}>
              <span className="g-diff-no">{l.oldNo ?? ""}</span>
              <span className="g-diff-no">{l.newNo ?? ""}</span>
              <span className="g-diff-sign">
                {l.kind === "add" ? "+" : l.kind === "del" ? "−" : ""}
              </span>
              <span className="g-diff-text">{l.text || " "}</span>
            </div>
          ),
        )}
      </div>
    </Panel>
  );
});

/** Builds a unified diff body for a single replaced region (used for Edit tool calls). */
export function replacementDiff(before: string, after: string): string {
  const a = before.split("\n");
  const b = after.split("\n");
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (
    tail < a.length - head &&
    tail < b.length - head &&
    a[a.length - 1 - tail] === b[b.length - 1 - tail]
  )
    tail++;
  const ctx = (lines: string[]) => lines.map((l) => ` ${l}`);
  return [
    ...ctx(a.slice(Math.max(0, head - 3), head)),
    ...a.slice(head, a.length - tail).map((l) => `-${l}`),
    ...b.slice(head, b.length - tail).map((l) => `+${l}`),
    ...ctx(a.slice(a.length - tail, a.length - tail + 3)),
  ].join("\n");
}

// ── Terminal ────────────────────────────────────────────────────────────────

const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;

export const TerminalView = memo(function TerminalView({
  text,
  title,
  command,
  streaming,
}: {
  text: string;
  title?: string;
  command?: string;
  streaming?: boolean;
}) {
  const gt = useGT();
  const clean = text.replace(ANSI, "");
  return (
    <Panel
      className="g-terminal"
      label={title || gt`Terminal`}
      actions={<CopyButton text={command ? `${command}\n${clean}` : clean} />}
    >
      <pre className="g-code g-term-body">
        {command && (
          <span className="g-term-cmd">
            <span className="g-term-prompt">$ </span>
            {command}
            {"\n"}
          </span>
        )}
        {clean}
        {streaming && <span className="g-caret" />}
      </pre>
    </Panel>
  );
});
