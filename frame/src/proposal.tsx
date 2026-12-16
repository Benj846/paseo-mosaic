// @ts-nocheck -- element props come from a model; they are read through util.ts like the other renderers.
/** A component the agent proposes for this project. Nothing is saved until the reader says so. */
import {
  componentProblem,
  templateOf,
  withProps,
  type ComponentProblem,
} from "../lib/state.ts";
import { T, Var, msg, useGT, useMessages } from "gt-react";
import { useState } from "react";

import { CanvasView } from "./canvas.tsx";
import { CodeBlock } from "./code.tsx";
import { useGenUI } from "./context.tsx";
import type { ElementNode } from "./parser.ts";
import { str } from "./util.ts";

/** The web's copy of the reasons; the server answers with the English ones. */
const PROBLEM: Record<ComponentProblem, string> = {
  name: msg("The name must be PascalCase letters and digits, 3 to 32 characters."),
  taken: msg("This is the name of a built-in component. It needs another name."),
  brief: msg("The brief must say when to use it, in at most 300 characters."),
  props: msg("The prop list is too long."),
  empty: msg("The template is empty."),
  long: msg("The template is too long."),
  embed: msg("The template may not embed other pages or change the frame."),
};

export function NewComponent({ node }: { node: ElementNode }) {
  const gt = useGT();
  const resolve = useMessages();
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
  const reason = node.streaming ? null : componentProblem(def);
  const problem = reason && resolve(PROBLEM[reason]);
  const added = custom?.[def.name]?.template === def.template;
  const state = node.streaming
    ? gt`Writing…`
    : problem
      ? gt`Cannot be added`
      : added
        ? gt`Added to this project`
        : discarded
          ? gt`Discarded`
          : gt`Waiting for you`;

  const answer = async (run?: Promise<string | undefined>) => setError(await run);

  return (
    <div className="g-card g-flow g-proposal">
      <div className="g-card-title">
        <T>
          New component: <Var>{def.name || "…"}</Var>
        </T>{" "}
        <span className="g-proposal-state">{state}</span>
      </div>
      {def.brief && <p>{def.brief}</p>}
      {def.props && <code className="g-proposal-props">{`<${def.name} ${def.props} />`}</code>}
      {def.template && !sample && !node.streaming && (
        <p className="g-live-error" role="status">
          <T>No example values were given, so the preview below may be empty.</T>
        </p>
      )}
      {def.template &&
        (code ? (
          <CodeBlock code={def.template} lang="html" />
        ) : (
          <CanvasView
            html={withProps(def.template, sample ?? {})}
            title={sample ? gt`Preview with sample values` : gt`Preview with no values`}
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
              <T>Add to this project</T>
            </button>
            <button
              type="button"
              className="g-btn g-btn-secondary"
              onClick={() => setDiscarded(true)}
            >
              <T context="verb, turns a proposed component down">Discard</T>
            </button>
          </>
        )}
        {added && forget && (
          <button
            type="button"
            className="g-btn g-btn-secondary"
            onClick={() => void answer(forget(def.name))}
          >
            <T>Remove from this project</T>
          </button>
        )}
        {def.template && (
          <button type="button" className="g-btn g-btn-ghost" onClick={() => setCode(!code)}>
            {code ? gt`Show preview` : gt`Show code`}
          </button>
        )}
      </div>
    </div>
  );
}
