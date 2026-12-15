import { CATALOG_NAMES } from "../shared/tags";

/**
 * True when the reply contains at least one Mosaic component tag, so plain replies stay native.
 *
 * Paseo asks once per message, before the plugin can know which components a project approved. So a
 * tag of any name counts when it starts a line outside a code block: the frame draws the ones it
 * knows and shows the others as text.
 */
export function hasGenUI(text: string): boolean {
  for (const [, name] of text.matchAll(/<([A-Z][A-Za-z0-9]*)(?=[\s/>])/g))
    if (name && CATALOG_NAMES.has(name)) return true;
  const prose = text.replace(/^ *(```+|~~~+)[\s\S]*?(^ *\1|$(?![\s\S]))/gm, "");
  return /^ *<[A-Z][A-Za-z0-9]*[\s/>]/m.test(prose);
}
