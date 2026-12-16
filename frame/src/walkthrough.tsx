// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
/**
 * Walkthrough: one piece of code explained in steps. Each step marks the lines
 * it is about; choosing a step scrolls the code to them.
 */

import { T, useGT } from "gt-react";
import { useEffect, useRef, useState } from "react";
import { dedent, type ElementNode } from "./parser.ts";
import { CodeBlock } from "./code.tsx";
import { Inline } from "./prose.tsx";
import { opt, records, str } from "./util.ts";

/** "3-7", "3, 9-11", 4, or [3, 4, 5] → line numbers. */
function parseLines(v: unknown): number[] {
  if (Array.isArray(v)) return v.map(Number).filter(Number.isFinite);
  const out: number[] = [];
  for (const part of String(v ?? "").split(",")) {
    const m = /^\s*(\d+)\s*(?:[-–]\s*(\d+))?\s*$/.exec(part);
    if (!m) continue;
    const a = Number(m[1]);
    const b = Math.min(m[2] ? Number(m[2]) : a, a + 400);
    for (let n = a; n <= b; n++) out.push(n);
  }
  return out;
}

export function Walkthrough({ node }: { node: ElementNode }) {
  const gt = useGT();
  const steps = records(node.props.steps).map((s, i) => ({
    title: str(s.title, gt`Step ${{ number: i + 1 }}`),
    text: s.text ?? s.detail,
    lines: parseLines(s.lines ?? s.line),
  }));
  const [picked, setPicked] = useState(0);
  const active = Math.min(picked, Math.max(steps.length - 1, 0));
  const codeRef = useRef<HTMLDivElement>(null);
  const start =
    Number.isFinite(Number(node.props.start)) &&
    node.props.start != null &&
    node.props.start !== true
      ? Math.max(Math.floor(Number(node.props.start)), 0)
      : 1;

  // Inside the code panel, not the page.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- scrolls the code panel, a DOM node, to the step shown
  useEffect(() => {
    const pre = codeRef.current?.querySelector("pre");
    const mark = pre?.querySelector<HTMLElement>(".g-code-mark");
    if (pre && mark) pre.scrollTo({ top: Math.max(mark.offsetTop - 36, 0), behavior: "smooth" });
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a new step moves the mark this reads from the DOM
  }, [active]);

  return (
    <div className="g-walk">
      <div ref={codeRef} className="g-walk-code">
        <CodeBlock
          code={dedent(node.raw ?? "")}
          lang={opt(node.props.lang)}
          file={opt(node.props.file) ?? opt(node.props.title)}
          streaming={node.streaming}
          lines
          start={start}
          highlight={steps[active]?.lines ?? []}
        />
      </div>
      {steps.length > 0 && (
        <div className="g-walk-steps">
          <ol>
            {steps.map((s, i) => (
              // oxlint-disable-next-line react/no-array-index-key -- rows of a reply have no id and keep their order
              <li key={i} className={i === active ? "is-on" : ""}>
                <button
                  type="button"
                  aria-current={i === active ? "step" : undefined}
                  onClick={() => setPicked(i)}
                >
                  <span className="g-walk-num">{i + 1}</span>
                  <span className="g-walk-title">
                    <Inline text={s.title} />
                    {s.lines.length > 0 && (
                      <span className="g-walk-lines">
                        {s.lines.length === 1
                          ? gt`line ${{ number: s.lines[0] }}`
                          : gt`lines ${{ from: Math.min(...s.lines) }}–${{ to: Math.max(...s.lines) }}`}
                      </span>
                    )}
                  </span>
                </button>
                {i === active && s.text != null && (
                  <div className="g-walk-text">
                    <Inline text={s.text} />
                  </div>
                )}
              </li>
            ))}
          </ol>
          <div className="g-walk-nav">
            <button
              type="button"
              className="g-btn g-btn-secondary"
              disabled={active === 0}
              onClick={() => setPicked(active - 1)}
            >
              <T context="previous step">Previous</T>
            </button>
            <span>{gt`${{ current: active + 1 }} of ${{ total: steps.length }}`}</span>
            <button
              type="button"
              className="g-btn g-btn-secondary"
              disabled={active >= steps.length - 1}
              onClick={() => setPicked(active + 1)}
            >
              <T context="next step">Next</T>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
