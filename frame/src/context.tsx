// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
import { createContext, useContext } from "react";
import type { CustomComponent, UIStateEntry } from "../lib/state.ts";

export interface PinInput {
  title: string;
  name: string;
  props: Record<string, unknown>;
  raw?: string;
}

/** What a component with a `source` command can do, as the surface it sits in allows. */
export interface LiveControl {
  /** Where the command runs, shown when the reader is asked to allow it. */
  cwd: string;
  busy: boolean;
  /** When the props were last refreshed. */
  at?: number;
  error?: string;
  /** Props from the last refresh; they replace the ones in the reply. */
  props?: Record<string, unknown>;
  /** What later Updates changed since that refresh, by component id. */
  later?: Record<string, Record<string, unknown>>;
  pinned: boolean;
  refresh: () => void;
  /** Pins this component as it stands, or opens the board when it already is. */
  pin: (what: PinInput) => void;
}

export interface GenUIContextValue {
  /** Sends text to the agent as the user's next message. */
  send: (text: string) => void;
  /** True while a turn is running (or in read-only surfaces): interactive components lock. */
  disabled: boolean;
  /** Props from later `<Update>` tags, by component id. */
  patches?: Record<string, Record<string, unknown>>;
  /** The ids of the components in this thread's finished replies. */
  ids?: ReadonlySet<string>;
  /** What the reader set in components that carry an `id`. */
  ui?: Record<string, UIStateEntry>;
  /** Records a change to such a component; the agent hears about it with the next message. */
  setUI?: (id: string, value: unknown, summary: string, component: string) => void;
  /** The project's own components, by name. */
  custom?: Record<string, CustomComponent>;
  /** Refresh and pin for a component's `source`, or null where that is not offered. */
  live?: (source: string) => LiveControl | null;
  /** Adds a proposed component to the project; answers why it was refused, if it was. */
  approve?: (component: CustomComponent) => Promise<string | undefined>;
  forget?: (name: string) => Promise<string | undefined>;
}

export const GenUIContext = createContext<GenUIContextValue>({ send: () => {}, disabled: true });
export const useGenUI = () => useContext(GenUIContext);
