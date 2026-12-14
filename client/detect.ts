import { GENUI_TAGS } from "./tags";

const TAG = new RegExp(`<(${GENUI_TAGS.join("|")})(?=[\\s/>])`);

/** True when the reply contains at least one Mosaic component tag, so plain replies stay native. */
export function hasGenUI(text: string): boolean {
  return TAG.test(text);
}
