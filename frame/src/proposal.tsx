// @ts-nocheck -- element props come from a model; they are read through util.ts like the other renderers.
/** A component the agent proposes for this project. Nothing is saved until the reader says so. */
import { checkComponent, templateOf, withProps } from "../lib/state.ts";
import { useState } from "react";

import { CanvasView } from "./canvas.tsx";
import { CodeBlock } from "./code.tsx";
import { useGenUI } from "./context.tsx";
import type { ElementNode } from "./parser.ts";
import { str } from "./util.ts";

export function NewComponent({ node }: { node: ElementNode }) {
  const { custom, approve, forget } = useGenUI();
  const [code, setCode] = useState(false);
  const [discarded, setDiscarded] = useState(false);
  const [error, setError] = useState<string>();
  const def = {
    name: str(node.props.name),
    props: str(node.props.props),
    brief: str(node.props.brief),
    template: templateOf(node.raw ?? ""),
  };
  const example = node.props.example;
  const sample =
    example && typeof example === "object" && !Array.isArray(example) ? example : undefined;
  const problem = node.streaming ? null : checkComponent(def);
  const added = custom?.[def.name]?.template === def.template;
  const state = node.streaming
    ? "Writing…"
    : problem
      ? "Cannot be added"
      : added
        ? "Added to this project"
        : discarded
          ? "Discarded"
          : "Waiting for you";

  const answer = async (run?: Promise<string | undefined>) => setError(await run);

  return (
    <div className="g-card g-flow g-proposal">
      <div className="g-card-title">
        New component: {def.name || "…"} <span className="g-proposal-state">{state}</span>
      </div>
      {def.brief && <p>{def.brief}</p>}
      {def.props && <code className="g-proposal-props">{`<${def.name} ${def.props} />`}</code>}
      {def.template &&
        (code ? (
          <CodeBlock code={def.template} lang="html" />
        ) : (
          <CanvasView
            html={withProps(def.template, sample ?? {})}
            title={sample ? "Preview with sample values" : "Preview with no values"}
            streaming={node.streaming}
            height={220}
          />
        ))}
      {(error ?? problem) && (
        <div className="g-live-error" role="alert">
          {error ?? problem}
        </div>
      )}
      <div className="g-actions">
        {!node.streaming && !problem && !added && !discarded && approve && (
          <>
            <button
              type="button"
              className="g-btn g-btn-primary"
              onClick={() => void answer(approve(def))}
            >
              Add to this project
            </button>
            <button
              type="button"
              className="g-btn g-btn-secondary"
              onClick={() => setDiscarded(true)}
            >
              Discard
            </button>
          </>
        )}
        {added && forget && (
          <button
            type="button"
            className="g-btn g-btn-secondary"
            onClick={() => void answer(forget(def.name))}
          >
            Remove from this project
          </button>
        )}
        {def.template && (
          <button type="button" className="g-btn g-btn-ghost" onClick={() => setCode(!code)}>
            {code ? "Show preview" : "Show code"}
          </button>
        )}
      </div>
    </div>
  );
}
