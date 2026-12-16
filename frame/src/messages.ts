// Stands in for the fork's i18n/messages.ts, which sync.mjs points the widgets at. The fork's
// version resolves a message in the language on screen; this page only has English (see gt.tsx).
import { resolve, type M } from "./gt.tsx";

export type MessageResolver = M;

/** Resolves a message from `msg()` outside React. */
export const m: M = resolve;

/** The language for Intl formatting outside React. */
export function getActiveLocale(): string {
  return "en";
}
