// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
import { createContext, useContext } from "react";

export interface GenUIContextValue {
  /** Sends text to the agent as the user's next message. */
  send: (text: string) => void;
  /** True while a turn is running (or in read-only surfaces): interactive components lock. */
  disabled: boolean;
}

export const GenUIContext = createContext<GenUIContextValue>({ send: () => {}, disabled: true });
export const useGenUI = () => useContext(GenUIContext);
