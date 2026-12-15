// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
import "./genui.css";
import { Component, memo, useMemo, type ReactNode } from "react";
import { expandRows } from "../lib/express.ts";
import { withProps } from "../lib/state.ts";
import { dedent, parseGenUI, type ElementNode, type UINode } from "./parser.ts";
import { Prose } from "./prose.tsx";
import { REGISTRY } from "./registry.tsx";
import { CanvasView } from "./canvas.tsx";
import { useGenUI } from "./context.tsx";
import { LiveBar } from "./live.tsx";
import { idOf } from "./persist.ts";
import { opt } from "./util.ts";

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

/** What goes on the board: the props without the parts that belong to the reply (its id, and the command, which a pin keeps itself). */
function pinnable(props: Record<string, unknown>): Record<string, unknown> {
  const { id: _id, source: _source, ...rest } = props;
  return rest;
}

/**
 * One component of a reply, as it stands now: its own props, then what later
 * Updates changed, then what the last refresh returned, then Updates written
 * after that refresh. A component the
 * project defined is drawn from its template; one with a `source` carries a
 * Refresh and Pin bar.
 */
function Element({ node }: { node: ElementNode }) {
  const g = useGenUI();
  const id = idOf(node.props);
  const source =
    typeof node.props.source === "string" && node.props.source.trim() && !node.streaming
      ? node.props.source
      : undefined;
  const live = source ? (g.live?.(source) ?? null) : null;
  const patch = id ? g.patches?.[id] : undefined;
  const refreshed = live?.props;
  const later = id && refreshed ? live?.later?.[id] : undefined;

  const shown = useMemo<ElementNode>(() => {
    if (!patch && !refreshed) return node;
    const props = { ...node.props, ...patch, ...refreshed, ...later };
    expandRows(node.name, props);
    return { ...node, props };
  }, [node, patch, refreshed, later]);

  const C = REGISTRY[node.name];
  const custom = C ? undefined : g.custom?.[node.name];
  let body: ReactNode = null;
  if (C) body = <C node={shown} />;
  else if (custom) {
    const { id: _id, source: _source, ...props } = shown.props;
    body = (
      <CanvasView
        html={withProps(custom.template, props)}
        title={opt(props.title)}
        bare
        height={Number(props.height) || undefined}
        streaming={node.streaming}
      />
    );
  }
  if (!body) return null;
  if (!source || !live) return <>{body}</>;
  return (
    <div className="g-live-wrap">
      {body}
      <LiveBar
        source={source}
        live={live}
        canPin={node.children.length === 0}
        what={{
          title: opt(shown.props.title) ?? id ?? node.name,
          name: node.name,
          props: pinnable(shown.props),
          ...(shown.raw != null ? { raw: shown.raw } : {}),
        }}
      />
    </div>
  );
}

export function renderNodes(nodes: UINode[]): ReactNode[] {
  const out: ReactNode[] = [];
  nodes.forEach((node, i) => {
    if (node.type === "text") {
      if (node.value.trim()) out.push(<Prose key={i} text={dedent(node.value)} />);
      return;
    }
    out.push(
      <Boundary key={i} name={node.name}>
        <Element node={node} />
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
  const { custom } = useGenUI();
  // The names change when the reader approves a component, so a reply written before then is read again.
  const names = useMemo(() => new Set(Object.keys(custom ?? {})), [custom]);
  const nodes = useMemo(() => parseGenUI(source, !streaming, names), [source, streaming, names]);
  return (
    <div className="genui g-flow">
      {renderNodes(nodes)}
      {streaming && <span className="g-stream-dot" aria-label="Writing" />}
    </div>
  );
});
