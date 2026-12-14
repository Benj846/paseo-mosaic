import { createRoot } from "react-dom/client";
import { useEffect, useMemo, useState } from "react";
import { GenUI } from "./render.tsx";
import { GenUIContext } from "./context.tsx";
import "./genui.css";
import "./frame.css";

/** Messages the host sends in: the reply text, whether it is still streaming, the Paseo theme. */
interface RenderMessage {
  type: "render";
  source: string;
  streaming: boolean;
  disabled: boolean;
  theme?: Record<string, string>;
}

function luminance(color: string): number {
  const c = color.trim();
  let r = 255, g = 255, b = 255;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})/i.exec(c);
  const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(c);
  if (hex) {
    const h = hex[1]!.length === 3 ? hex[1]!.replace(/./g, "$&$&") : hex[1]!;
    const n = parseInt(h, 16);
    [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
  } else if (rgb) {
    [r, g, b] = [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  }
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** Maps the host theme onto the GenUI tokens so the reply looks native to Paseo. */
function themeCss(t?: Record<string, string>): string {
  if (!t) return "";
  const dark = luminance(t.surface0 ?? "#fff") < 0.5;
  const v = (name: string, value?: string) => (value ? `${name}:${value} !important;` : "");
  return `.genui{color-scheme:${dark ? "dark" : "light"} !important;${v("--bg", t.surface0)}${v("--surface", t.surface1)}${v("--surface-2", t.surface2)}${v("--border", t.border)}${v("--text", t.foreground)}${v("--muted", t.foregroundMuted)}${v("--accent", t.accent)}${v("--accent-ink", t.accentForeground)}${v("--success", t.statusSuccess)}${v("--warning", t.statusWarning)}${v("--danger", t.statusDanger)}}`;
}

function App() {
  const [msg, setMsg] = useState<RenderMessage | null>(null);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== window.parent) return;
      const d = e.data as RenderMessage | undefined;
      if (d && d.type === "render") setMsg(d);
    };
    window.addEventListener("message", onMessage);
    // The host holds messages until the page is up, but we register late: say so.
    window.parent.postMessage({ type: "ready" }, "*");
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const ctx = useMemo(
    () => ({
      disabled: msg?.disabled ?? true,
      send: (text: string) => window.parent.postMessage({ type: "send", text }, "*"),
    }),
    [msg?.disabled],
  );

  if (!msg) return null;
  return (
    <GenUIContext value={ctx}>
      <style>{themeCss(msg.theme)}</style>
      <GenUI source={msg.source} streaming={msg.streaming} />
    </GenUIContext>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
