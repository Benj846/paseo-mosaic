/**
 * Canvas: model-written HTML in a locked-down frame that the host draws (see slots.ts).
 *
 * The frame has no access to the app, its storage or the network. The only channel out is
 * `mosaic.send(text)`. The frame's own gesture check cannot be trusted (the frame is the untrusted
 * party), so a message from it is never sent on its own: the text is shown above the frame with a
 * Send button, and only a click on that button, which the frame cannot make, sends it.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useGenUI } from "./context.tsx";
import { openSlot } from "./slots.ts";

const THEME_VARS = [
  "--bg",
  "--surface",
  "--surface-2",
  "--border",
  "--text",
  "--muted",
  "--accent",
  "--success",
  "--warning",
  "--danger",
  "--info",
  "--font",
  "--mono",
];

const FONT_VARS = new Set(["--font", "--mono"]);

function buildDocument(body: string): string {
  // Colour tokens are light/dark pairs; the frame gets the colour in use now, as
  // a plain value its own scripts can read (for drawing on a <canvas>, say).
  // They are defined on .genui, so that is where they have to be read.
  const host = document.createElement("div");
  host.className = "genui";
  host.style.display = "none";
  const probe = host.appendChild(document.createElement("i"));
  document.body.appendChild(host);
  const cs = getComputedStyle(host);
  const vars = THEME_VARS.map((v) => {
    if (FONT_VARS.has(v)) return `${v}:${cs.getPropertyValue(v).trim()};`;
    probe.style.color = `var(${v})`;
    return `${v}:${getComputedStyle(probe).color};`;
  }).join("");
  host.remove();
  // Set by entry.tsx from the host's theme. It goes on body here too: on :root it would paint the frame opaque.
  const scheme = getComputedStyle(document.body).colorScheme;
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; font-src data:;">
<style>
:root{${vars}}
body{color-scheme:${scheme};}
*{box-sizing:border-box}
html,body{margin:0;background:transparent;color:var(--text);font:14px/1.5 var(--font);}
body{padding:14px;}
svg{max-width:100%;}
button{font:inherit;color:var(--text);background:var(--surface-2);border:1px solid var(--border);border-radius:8px;padding:6px 12px;cursor:pointer}
button:hover{border-color:var(--accent)}
</style>
<script>
window.mosaic={send:function(t){if(navigator.userActivation&&!navigator.userActivation.isActive)return;parent.postMessage({type:'send',text:String(t)},'*')}};
</script></head><body>${body}</body></html>`;
}

/** @param bare  The template draws its own title, so it is only used to name the frame. */
export function CanvasView({
  html,
  title,
  bare,
  height,
  streaming,
}: {
  html: string;
  title?: string;
  bare?: boolean;
  height?: number;
  streaming: boolean;
}) {
  const key = useId();
  const place = useRef<HTMLDivElement>(null);
  const { send, disabled, theme } = useGenUI();
  const [measured, setMeasured] = useState<number | null>(null);
  /** What the frame asked to send, held until the reader confirms it. */
  const [proposed, setProposed] = useState<string | null>(null);
  // Built once the closing tag has arrived: a new document reloads the frame.
  // Built after the commit, when the host's theme is in the page for it to read.
  const [doc, setDoc] = useState<string | null>(null);
  useLayoutEffect(() => setDoc(streaming ? null : buildDocument(html)), [html, streaming, theme]);
  const locked = useRef(disabled);
  locked.current = disabled;

  useEffect(() => {
    if (!doc || !place.current) return;
    return openSlot(key, place.current, doc, (message) => {
      if (message.type === "slotHeight") setMeasured(Math.min(Math.max(message.height, 60), 900));
      else if (message.text.trim() && !locked.current) setProposed(message.text.slice(0, 4000));
    });
  }, [key, doc]);

  // A turn that starts meanwhile makes the held message stale.
  useEffect(() => {
    if (disabled) setProposed(null);
  }, [disabled]);

  return (
    <div className="g-panel g-canvas">
      {title && !bare && (
        <div className="g-panel-head">
          <span className="g-panel-label">{title}</span>
        </div>
      )}
      {proposed != null && (
        <div className="g-canvas-send" role="group" aria-label="This canvas wants to send a message">
          <span className="g-canvas-send-label">This canvas wants to send:</span>
          <q className="g-canvas-send-text">{proposed}</q>
          <button
            type="button"
            className="g-btn g-btn-primary"
            onClick={() => {
              send(proposed);
              setProposed(null);
            }}
          >
            Send
          </button>
          <button type="button" className="g-btn g-btn-ghost" onClick={() => setProposed(null)}>
            Dismiss
          </button>
        </div>
      )}
      {doc ? (
        <div
          ref={place}
          data-slot={key}
          role="img"
          aria-label={title ?? "Canvas"}
          style={{ height: measured ?? height ?? 320 }}
        />
      ) : (
        <div className="g-skeleton g-canvas-wait" style={{ height: height ?? 160 }}>
          Drawing… {html.length.toLocaleString()} characters
        </div>
      )}
    </div>
  );
}
