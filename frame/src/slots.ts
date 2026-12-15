/**
 * Canvas frames, drawn by the host. A page in Paseo's HtmlFrame may not hold another frame, so a
 * Canvas only keeps its place here: the host lays a frame of its own over that place, with the same
 * isolation, and tells this page how tall it turned out.
 */
const places = new Map<string, { el: HTMLElement; html: string }>();
const listeners = new Map<string, (message: SlotMessage) => void>();
let last = "";
let queued = false;

export type SlotMessage =
  | { type: "slotHeight"; key: string; height: number }
  | { type: "slotSend"; key: string; text: string };

export const post = (message: unknown) => window.parent.postMessage(message, "*");

function report() {
  queued = false;
  const slots = [...places].flatMap(([key, { el, html }]) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1) return []; // in a folded section
    return [
      {
        key,
        html,
        x: Math.round(r.left + window.scrollX),
        y: Math.round(r.top + window.scrollY),
        width: Math.round(r.width),
        height: Math.round(r.height),
      },
    ];
  });
  const now = JSON.stringify(slots);
  if (now === last) return;
  last = now;
  post({ type: "slots", slots });
}

/** Anything that can move a place ends up here; the host hears about it once per frame, if at all. */
export function reportSlots() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(report);
}

export function openSlot(
  key: string,
  el: HTMLElement,
  html: string,
  listen: (message: SlotMessage) => void,
) {
  places.set(key, { el, html });
  listeners.set(key, listen);
  reportSlots();
  return () => {
    places.delete(key);
    listeners.delete(key);
    reportSlots();
  };
}

export const tellSlot = (message: SlotMessage) => listeners.get(message.key)?.(message);

/** The document a place stands for, so an exported file can hold it as a real frame. */
export const slotHtml = (key: string) => places.get(key)?.html;
