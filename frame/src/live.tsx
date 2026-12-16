/**
 * The bar under a component with a `source` command: Refresh and Pin. The first run of a command
 * from here is shown to the reader; the server still runs only commands the agent ran in the thread.
 */

import { T, useGT } from "gt-react";
import { useState } from "react";
import type { LiveControl, PinInput } from "./context.tsx";

const ALLOWED_KEY = "mosaic.live.allowed";
const ALLOWED_MAX = 200;

const allowKey = (cwd: string, source: string) => `${cwd}\n${source}`;

function readAllowed(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(ALLOWED_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function isAllowed(cwd: string, source: string): boolean {
  return readAllowed().includes(allowKey(cwd, source));
}

export function allow(cwd: string, source: string) {
  try {
    const next = [
      ...readAllowed().filter((k) => k !== allowKey(cwd, source)),
      allowKey(cwd, source),
    ].slice(-ALLOWED_MAX);
    localStorage.setItem(ALLOWED_KEY, JSON.stringify(next));
  } catch {
    // Without storage the reader is simply asked again next time.
  }
}

export function clockTime(at: number): string {
  return new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function LiveBar({
  source,
  live,
  what,
  canPin = true,
}: {
  source: string;
  live: LiveControl;
  what: PinInput;
  canPin?: boolean;
}) {
  const gt = useGT();
  const [asking, setAsking] = useState(false);

  const refresh = () => {
    if (live.busy) return;
    if (isAllowed(live.cwd, source)) live.refresh();
    else setAsking(true);
  };

  return (
    <div className="g-live">
      <div className="g-live-row">
        <button
          type="button"
          className="g-btn g-btn-ghost"
          onClick={refresh}
          disabled={live.busy}
          // oxlint-disable-next-line t3code/no-native-title-tooltip -- short hint on a button; exported replies have no tooltip provider
          title={gt`Run the command again and update this with its output`}
        >
          {live.busy ? <i className="g-spinner" /> : "↻"}{" "}
          <T context="verb, runs the command again">Refresh</T>
        </button>
        {canPin && (
          <button
            type="button"
            className="g-btn g-btn-ghost"
            onClick={() => live.pin(what)}
            // oxlint-disable-next-line t3code/no-native-title-tooltip -- short hint on a button; exported replies have no tooltip provider
            title={live.pinned ? gt`Open the board` : gt`Keep this on the board`}
          >
            {live.pinned ? "▣" : "▢"}{" "}
            {live.pinned
              ? gt({ context: "already on the board" })`Pinned`
              : gt({ context: "verb, keeps it on the board" })`Pin`}
          </button>
        )}
        {live.at != null && !live.error && (
          <span className="g-live-time">{gt`Updated ${{ time: clockTime(live.at) }}`}</span>
        )}
        {live.error && (
          <span className="g-live-error" role="alert">
            {live.error}
          </span>
        )}
      </div>
      {asking && (
        <div className="g-live-ask" role="group" aria-label={gt`Allow this command to run`}>
          <span>{gt`Run this in ${{ folder: live.cwd }}?`}</span>
          <code>{source}</code>
          <button
            type="button"
            className="g-btn g-btn-primary"
            onClick={() => {
              allow(live.cwd, source);
              setAsking(false);
              live.refresh();
            }}
          >
            <T context="verb, runs a command">Run</T>
          </button>
          <button type="button" className="g-btn g-btn-ghost" onClick={() => setAsking(false)}>
            <T>Cancel</T>
          </button>
        </div>
      )}
    </div>
  );
}
