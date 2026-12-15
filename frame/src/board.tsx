/** The board: components pinned from a reply. Each keeps its own props, so it outlives its agent. */
import { useState } from "react";
import type { GenUIRequest, Pin } from "../lib/state.ts";
import { GenUIContext, type GenUIContextValue } from "./context.tsx";
import { LiveBar } from "./live.tsx";
import { renderNodes } from "./render.tsx";

const READ_ONLY: GenUIContextValue = { send: () => {}, disabled: true };

export interface BoardMessage {
  type: "board";
  pins: Pin[];
  error?: string;
  kept: string;
  theme?: Record<string, string>;
}

type Ask = (request: GenUIRequest) => Promise<string | undefined>;

function PinCard({ pin, ask }: { pin: Pin; ask: Ask }) {
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const run = async (request: GenUIRequest) => {
    setBusy(true);
    await ask(request);
    setBusy(false);
  };
  const node = {
    type: "element" as const,
    name: pin.name,
    props: pin.props,
    children: [],
    streaming: false,
    pending: false,
    ...(pin.raw === undefined ? {} : { raw: pin.raw }),
  };
  return (
    <section className="g-card g-pin">
      <header className="g-pin-head">
        <div>
          <div className="g-card-title">{pin.title}</div>
          <div className="g-live-time">{pin.cwd}</div>
        </div>
        {removing ? (
          <span>
            <button
              type="button"
              className="g-btn g-btn-danger"
              disabled={busy}
              onClick={() => void run({ op: "unpin", id: pin.id })}
            >
              Remove
            </button>
            <button type="button" className="g-btn g-btn-ghost" onClick={() => setRemoving(false)}>
              Keep
            </button>
          </span>
        ) : (
          <button type="button" className="g-btn g-btn-ghost" onClick={() => setRemoving(true)}>
            Remove
          </button>
        )}
      </header>
      <div className="g-flow">{renderNodes([node])}</div>
      {pin.source !== undefined && (
        <LiveBar
          source={pin.source}
          canPin={false}
          what={{ title: pin.title, name: pin.name, props: pin.props }}
          live={{
            cwd: pin.cwd,
            busy,
            at: pin.updatedAt,
            pinned: true,
            refresh: () => void run({ op: "refreshPin", id: pin.id }),
            pin: () => {},
            ...(pin.error === undefined ? {} : { error: pin.error }),
          }}
        />
      )}
    </section>
  );
}

export function Board({ pins, error, ask }: { pins: Pin[]; error?: string; ask: Ask }) {
  return (
    <GenUIContext value={READ_ONLY}>
      <div className="genui">
        {error && (
          <p className="g-live-error" role="alert">
            {error}
          </p>
        )}
        {pins.length === 0 ? (
          <p className="g-live-time">
            Nothing is pinned yet. When a reply has a table or chart with a Refresh button, Pin keeps
            it here.
          </p>
        ) : (
          <div className="g-board-pins">
            {pins.map((pin) => (
              <PinCard key={pin.id} pin={pin} ask={ask} />
            ))}
          </div>
        )}
      </div>
    </GenUIContext>
  );
}
