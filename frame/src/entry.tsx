import { createRoot } from "react-dom/client";
import { useEffect, useMemo, useRef, useState } from "react";
import { commandKey } from "../lib/state.ts";
import type { CustomComponent, GenUIRequest, Pin, ThreadGenUIState } from "../lib/state.ts";
import { Board, type BoardMessage } from "./board.tsx";
import { GenUIContext, type GenUIContextValue } from "./context.tsx";
import { EXPORT_NOTICE, fileNameFor, replyAsFile } from "./export.ts";
import { collectIds, collectPatches } from "./patches.ts";
import { GenUI } from "./render.tsx";
import { post, reportSlots, slotHtml, tellSlot, type SlotMessage } from "./slots.ts";
import "./genui.css";
import "./frame.css";

/** One reply and everything around it, as the host knows it now. */
interface RenderMessage {
  type: "render";
  source: string;
  streaming: boolean;
  disabled: boolean;
  title: string;
  theme?: Record<string, string>;
  /** What the server keeps for this agent; null until it has answered. */
  thread: ThreadGenUIState | null;
  replies: { id: string; text: string }[];
  commands: string[];
  pins: Pin[];
  busy: string[];
  errors: Record<string, string>;
  /** Whether this app can save a file. */
  canExport: boolean;
  kept: string;
}

type HostMessage =
  | RenderMessage
  | BoardMessage
  | SlotMessage
  | { type: "answer"; id: number; error?: string };

/** A request before the host adds which agent it is about. */
type Unaddressed<T> = T extends { threadId: string } ? Omit<T, "threadId"> : T;

// ── Talking to the host ─────────────────────────────────────────────────────

const waiting = new Map<number, (error?: string) => void>();
let requests = 0;

/** Asks the host to make a request of the server. Answers why it failed, if it did. */
const ask = (request: Unaddressed<GenUIRequest>) =>
  new Promise<string | undefined>((resolve) => {
    const id = ++requests;
    waiting.set(id, resolve);
    post({ type: "request", id, request });
  });

// A sandboxed page has no storage. live.tsx keeps the commands the reader allowed there, so the
// host holds that one value instead.
let kept = "[]";
Object.defineProperty(window, "localStorage", {
  value: {
    getItem: () => kept,
    setItem: (_key: string, value: string) => {
      kept = value;
      post({ type: "keep", value });
    },
  },
});

// ── Theme ───────────────────────────────────────────────────────────────────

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

/** Gives the host's theme the names genui.css builds its own colours from, so a reply looks native to Paseo. */
function themeCss(t?: Record<string, string>): string {
  if (!t) return "";
  const scheme = luminance(t.surface0 ?? "#fff") < 0.5 ? "dark" : "light";
  const set = (names: Record<string, string | undefined>) =>
    Object.entries(names)
      .map(([name, value]) => (value ? `${name}:${value};` : ""))
      .join("");
  // The scheme goes on body: a frame whose root has another scheme than its host is painted opaque.
  return `body{color-scheme:${scheme}}:root{${set({
    "--background": t.surface0,
    "--card": t.surface1,
    "--foreground": t.foreground,
    "--muted-foreground": t.foregroundMuted,
    "--primary": t.accent,
    "--primary-foreground": t.accentForeground,
  })}}.genui{${set({
    "--success": t.statusSuccess,
    "--warning": t.statusWarning,
    "--danger": t.statusDanger,
  })}}`;
}

// ── A reply ─────────────────────────────────────────────────────────────────

function Reply({ msg }: { msg: RenderMessage }) {
  const { thread, replies } = msg;
  const root = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);

  const value = useMemo(() => {
    const texts = replies.map((r) => r.text);
    const live: NonNullable<GenUIContextValue["live"]> = (source) => {
      if (!thread || !msg.commands.includes(commandKey(source))) return null;
      const refreshed = thread.refreshed[source];
      const last = refreshed ? replies.findIndex((r) => r.id === refreshed.after) : -1;
      const pinned = msg.pins.some((p) => p.cwd === thread.cwd && p.source === source);
      const error = msg.errors[source];
      return {
        cwd: thread.cwd,
        busy: msg.busy.includes(source),
        pinned,
        refresh: () => void ask({ op: "refresh", source, after: "" }),
        pin: (what) =>
          pinned ? post({ type: "openBoard" }) : void ask({ op: "pin", pin: { ...what, source } }),
        ...(error ? { error } : {}),
        ...(refreshed
          ? {
              at: refreshed.at,
              props: refreshed.props,
              later: collectPatches(texts.slice(last + 1)),
            }
          : {}),
      };
    };
    return {
      disabled: msg.disabled,
      send: (text: string) => post({ type: "send", text }),
      theme: JSON.stringify(msg.theme), // canvas.tsx draws again when it changes
      patches: collectPatches(texts),
      ids: collectIds(texts),
      live,
      ...(thread
        ? {
            ui: thread.ui,
            custom: Object.fromEntries(thread.components.map((c) => [c.name, c])),
            setUI: (id: string, next: unknown, summary: string, component: string) =>
              void ask({ op: "ui", id, entry: { value: next, summary, component } }),
            approve: (component: CustomComponent) => ask({ op: "approve", component }),
            forget: (name: string) => ask({ op: "forget", name }),
          }
        : {}),
    } as GenUIContextValue;
  }, [msg]);

  const save = () => {
    setSaving(false);
    if (!root.current) return;
    // In a file on its own, a Canvas can be the frame it is here drawn over.
    const copy = root.current.cloneNode(true) as HTMLElement;
    copy.querySelectorAll<HTMLElement>("[data-slot]").forEach((place) => {
      const frame = document.createElement("iframe");
      frame.setAttribute("sandbox", "allow-scripts");
      frame.srcdoc = slotHtml(place.dataset.slot ?? "") ?? "";
      frame.style.height = place.style.height;
      place.replaceWith(frame);
    });
    const title = msg.title || "Paseo reply";
    post({
      type: "export",
      name: fileNameFor(title),
      html: replyAsFile(copy, title).replace("</style>", "body{background:var(--background)}</style>"),
    });
  };

  return (
    <GenUIContext value={value}>
      <div ref={root}>
        <GenUI source={msg.source} streaming={msg.streaming} />
      </div>
      {!msg.streaming && msg.canExport && (
        <div className="genui g-reply-tools">
          {saving ? (
            <div className="g-live-ask" role="group" aria-label="Save this reply as a file">
              <span>{EXPORT_NOTICE}</span>
              <button type="button" className="g-btn g-btn-primary" onClick={save}>
                Save
              </button>
              <button type="button" className="g-btn g-btn-ghost" onClick={() => setSaving(false)}>
                Cancel
              </button>
            </div>
          ) : (
            <button type="button" className="g-copy" onClick={() => setSaving(true)}>
              Export
            </button>
          )}
        </div>
      )}
    </GenUIContext>
  );
}

function App() {
  const [msg, setMsg] = useState<RenderMessage | BoardMessage | null>(null);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== window.parent) return;
      const d = e.data as HostMessage | undefined;
      if (!d || typeof d !== "object") return;
      if (d.type === "render" || d.type === "board") {
        kept = d.kept;
        setMsg(d);
      } else if (d.type === "answer") {
        waiting.get(d.id)?.(d.error);
        waiting.delete(d.id);
      } else if (d.type === "slotHeight" || d.type === "slotSend") tellSlot(d);
    };
    window.addEventListener("message", onMessage);
    new ResizeObserver(reportSlots).observe(document.body);
    // The host holds messages until the page is up, but we register late: say so.
    post({ type: "ready" });
    return () => window.removeEventListener("message", onMessage);
  }, []);
  // A place can move without the page changing size, such as when a tab is switched.
  useEffect(() => {
    const seen = new MutationObserver(reportSlots);
    seen.observe(document.body, { childList: true, subtree: true, attributes: true });
    return () => seen.disconnect();
  }, []);

  if (!msg) return null;
  return (
    <>
      <style>{themeCss(msg.theme)}</style>
      {msg.type === "board" ? (
        <Board pins={msg.pins} error={msg.error} ask={ask as (r: GenUIRequest) => Promise<string | undefined>} />
      ) : (
        <Reply msg={msg} />
      )}
    </>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
