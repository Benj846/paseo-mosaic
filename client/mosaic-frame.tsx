import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { HtmlFrame, type HtmlFrameHandle } from "@getpaseo/plugin/client/ui";
import type { GenUIRequest } from "../shared/state";
import { saveFile } from "./save-file";
import { FRAME_HTML } from "./frame-html";
import { keep, openBoard, run } from "./store";

interface Slot {
  key: string;
  html: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The page keeps this much room at its sides (frame/src/frame.css), so nothing is cut off at its edge. */
const GUTTER = 14;

type FrameMessage =
  | { type: "ready" }
  | { type: "send"; text: string }
  | { type: "request"; id: number; request: GenUIRequest }
  | { type: "slots"; slots: Slot[] }
  | { type: "export"; name: string; html: string }
  | { type: "openBoard" }
  | { type: "keep"; value: string };

/**
 * The renderer (frame/) inside Paseo's sandboxed HtmlFrame. It announces itself with `ready` and
 * takes `message` in. Requests it makes go to the plugin's server half. Canvases it has a place for
 * are drawn here, each in a frame of its own laid over that place.
 */
export function MosaicFrame({
  message,
  agentId,
  onSend,
}: {
  message: unknown;
  /** The agent that requests are about. The frame never names one itself. */
  agentId?: string;
  onSend?: (text: string) => void;
}) {
  const frame = useRef<HtmlFrameHandle>(null);
  const ready = useRef(false);
  const [slots, setSlots] = useState<Slot[]>([]);

  useEffect(() => {
    if (ready.current) frame.current?.postMessage(message);
  }, [message]);

  const onMessage = useCallback(
    async (raw: unknown) => {
      if (!raw || typeof raw !== "object") return;
      const m = raw as FrameMessage;
      switch (m.type) {
        case "ready":
          ready.current = true;
          frame.current?.postMessage(message);
          return;
        case "send":
          if (typeof m.text === "string" && m.text.trim()) onSend?.(m.text);
          return;
        case "request": {
          const error = await run({ ...m.request, ...(agentId ? { threadId: agentId } : {}) });
          frame.current?.postMessage({ type: "answer", id: m.id, error });
          return;
        }
        case "slots":
          setSlots(m.slots);
          return;
        case "export":
          saveFile(m.name, m.html);
          return;
        case "openBoard":
          openBoard();
          return;
        case "keep":
          keep(m.value);
      }
    },
    [agentId, message, onSend],
  );

  return (
    <View style={{ marginHorizontal: -GUTTER }}>
      <HtmlFrame
        ref={frame}
        html={FRAME_HTML}
        autoHeight={{ min: 40, max: 20_000 }}
        onMessage={onMessage}
      />
      {slots.map((slot) => (
        <View
          key={slot.key}
          style={{
            position: "absolute",
            left: slot.x,
            top: slot.y,
            width: slot.width,
            height: slot.height,
          }}
        >
          <HtmlFrame
            html={slot.html}
            autoHeight={{ min: 60, max: 900 }}
            onContentHeight={({ height }) =>
              frame.current?.postMessage({ type: "slotHeight", key: slot.key, height })
            }
            onMessage={(raw) => {
              const m = raw as { type?: unknown; text?: unknown } | null;
              // Only shown: the reader sends it with a button of ours.
              if (m?.type === "send" && typeof m.text === "string")
                frame.current?.postMessage({ type: "slotSend", key: slot.key, text: m.text });
            }}
          />
        </View>
      ))}
    </View>
  );
}
