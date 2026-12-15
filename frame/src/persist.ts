/**
 * State a reader sets inside a component, kept when the component has an `id`.
 *
 * The value lives on the server with the thread, so it survives a reload, and a
 * one-line summary of it goes to the agent with the next message. Without an
 * `id` the component keeps its state in the page only, as before.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useGenUI } from "./context.tsx";

const SAVE_DELAY_MS = 500;

export function idOf(props: Record<string, unknown>): string | undefined {
  return typeof props.id === "string" && props.id ? props.id : undefined;
}

/**
 * @param restore  Checks what was stored (it came off the wire) and returns it, or undefined to start fresh.
 * @param summarize  One line for the agent, written when the reader changes something.
 */
export function usePersisted<T>(
  id: string | undefined,
  component: string,
  empty: T,
  restore: (raw: unknown) => T | undefined,
  summarize: (value: T) => string,
): [T, (next: T) => void] {
  const { ui, setUI } = useGenUI();
  // The stored value can arrive after the reply is on screen, so it counts until the reader sets one here.
  const [own, setOwn] = useState<{ value: T } | null>(null);
  const stored = id === undefined ? undefined : ui?.[id];
  const value = own ? own.value : stored ? (restore(stored.value) ?? empty) : empty;
  const pending = useRef<{ value: T } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef({ id, component, setUI, summarize });
  latest.current = { id, component, setUI, summarize };

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const p = pending.current;
    pending.current = null;
    const { id, component, setUI, summarize } = latest.current;
    if (p && id && setUI) setUI(id, p.value, summarize(p.value), component);
  }, []);

  useEffect(() => flush, [flush]); // leaving the page with a change still waiting must not lose it

  const set = useCallback(
    (next: T) => {
      setOwn({ value: next });
      if (!latest.current.id) return;
      pending.current = { value: next };
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    [flush],
  );
  return [value, set];
}

export const asRecord = (raw: unknown): Record<string, unknown> | undefined =>
  raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : undefined;
