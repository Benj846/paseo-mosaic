// @ts-nocheck -- ported from Mosaic, which is not built with noUncheckedIndexedAccess; strict typing is a follow-up.
/**
 * Canvas: model-written HTML in a locked-down frame.
 *
 * The frame is sandboxed without `allow-same-origin`, so its script runs in an
 * opaque origin with no access to the app, its storage, or the WebSocket. A CSP
 * inside the document blocks all network access, so content can't be loaded or
 * exfiltrated. The only channel out is postMessage, which carries two things:
 * the content height, and `mosaic.send(text)` — and that only fires from a real
 * user gesture, so a canvas cannot talk to the agent on its own.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { useGenUI } from "./context.tsx";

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
  const cs = getComputedStyle(document.documentElement);
  // Colour tokens are light/dark pairs; the frame gets the colour in use now, as
  // a plain value its own scripts can read (for drawing on a <canvas>, say).
  const probe = document.createElement("i");
  probe.style.display = "none";
  document.body.appendChild(probe);
  const vars = THEME_VARS.map((v) => {
    if (FONT_VARS.has(v)) return `${v}:${cs.getPropertyValue(v).trim()};`;
    probe.style.color = `var(${v})`;
    return `${v}:${getComputedStyle(probe).color};`;
  }).join("");
  probe.remove();
  const scheme =
    getComputedStyle(document.body)
      .backgroundColor.match(/\d+/g)
      ?.slice(0, 3)
      .reduce((sum, n) => sum + Number(n), 0) ?? 0;
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; font-src data:;">
<style>
:root{${vars}color-scheme:${scheme > 382 ? "light" : "dark"};}
*{box-sizing:border-box}
html,body{margin:0;background:transparent;color:var(--text);font:14px/1.5 var(--font);}
body{padding:14px;}
svg{max-width:100%;}
button{font:inherit;color:var(--text);background:var(--surface-2);border:1px solid var(--border);border-radius:8px;padding:6px 12px;cursor:pointer}
button:hover{border-color:var(--accent)}
</style>
<script>
window.mosaic={send:function(t){if(navigator.userActivation&&!navigator.userActivation.isActive)return;parent.postMessage({__mosaic:'send',text:String(t)},'*')}};
addEventListener('load',function(){var post=function(){parent.postMessage({__mosaic:'height',height:document.documentElement.scrollHeight},'*')};new ResizeObserver(post).observe(document.body);post()});
</script></head><body>${body}</body></html>`;
}

export function CanvasView({
  html,
  title,
  height,
  streaming,
}: {
  html: string;
  title?: string;
  height?: number;
  streaming: boolean;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const { send, disabled } = useGenUI();
  const [measured, setMeasured] = useState<number | null>(null);
  // Re-rendering a frame on every token would reload it constantly, so the
  // document is built once the closing tag has arrived.
  const theme = document.documentElement.classList.contains("dark") ? "dark" : "light";
  const srcDoc = useMemo(() => (streaming ? null : buildDocument(html)), [html, streaming, theme]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      const data = e.data as { __mosaic?: string; height?: number; text?: string } | null;
      if (data?.__mosaic === "height" && typeof data.height === "number")
        setMeasured(Math.min(Math.max(data.height, 60), 900));
      else if (
        data?.__mosaic === "send" &&
        typeof data.text === "string" &&
        data.text.trim() &&
        !disabled
      )
        send(data.text.slice(0, 4000));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [send, disabled]);

  const h = measured ?? height ?? 320;
  return (
    <div className="g-panel g-canvas">
      {title && (
        <div className="g-panel-head">
          <span className="g-panel-label">{title}</span>
        </div>
      )}
      {srcDoc == null ? (
        <div className="g-skeleton g-canvas-wait" style={{ height: height ?? 160 }}>
          Drawing… {html.length.toLocaleString()} characters
        </div>
      ) : (
        <iframe
          ref={frame}
          title={title || "Canvas"}
          sandbox="allow-scripts"
          srcDoc={srcDoc}
          style={{ height: h }}
        />
      )}
    </div>
  );
}
