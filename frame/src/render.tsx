// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
import "./genui.css";
import { Component, memo, useMemo, type ReactNode } from "react";
import { dedent, parseGenUI, type UINode } from "./parser.ts";
import { Prose } from "./prose.tsx";
import { REGISTRY } from "./registry.tsx";

/** One broken component must never take down the rest of the reply. */
class Boundary extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return <div className="g-broken">Couldn’t render this {this.props.name}.</div>;
    return this.props.children;
  }
}

export function renderNodes(nodes: UINode[]): ReactNode[] {
  const out: ReactNode[] = [];
  nodes.forEach((node, i) => {
    if (node.type === "text") {
      if (node.value.trim()) out.push(<Prose key={i} text={dedent(node.value)} />);
      return;
    }
    const C = REGISTRY[node.name];
    if (!C) return;
    out.push(
      <Boundary key={i} name={node.name}>
        <C node={node} />
      </Boundary>,
    );
  });
  return out;
}

/**
 * Renders GenUI source. Re-parses on every change — the parser is linear and
 * prefix-stable, so component state (open tab, typed form values) survives
 * while the rest of the reply streams in.
 */
export const GenUI = memo(function GenUI({
  source,
  streaming,
}: {
  source: string;
  streaming: boolean;
}) {
  const nodes = useMemo(() => parseGenUI(source, !streaming), [source, streaming]);
  return (
    <div className="genui g-flow">
      {renderNodes(nodes)}
      {streaming && <span className="g-stream-dot" aria-label="Writing" />}
    </div>
  );
});
