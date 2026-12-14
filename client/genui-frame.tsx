import { useCallback, useEffect, useRef } from "react";
import { Text } from "react-native";
import { usePaseo, type PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { HtmlFrame, type HtmlFrameHandle } from "@getpaseo/plugin/client/ui";
import { FRAME_HTML } from "./frame-html";
import type { GenUIMessage } from "../shared/genui-message";

/**
 * Renders one assistant reply as live components inside Paseo's sandboxed HtmlFrame.
 * The page announces itself with `ready`, takes `render` messages in, and posts `send` out when
 * the reader presses a button, which is relayed to the agent as the next user message.
 */
export function GenUIFrame({ agentId, item, theme }: PluginTimelineItemProps<GenUIMessage>) {
  const paseo = usePaseo();
  const frame = useRef<HtmlFrameHandle>(null);
  const ready = useRef(false);
  const streaming = item.data.phase === "streaming";

  const push = useCallback(() => {
    if (!ready.current) return;
    frame.current?.postMessage({
      type: "render",
      source: item.data.text,
      streaming,
      disabled: streaming,
      theme: theme.colors,
    });
  }, [item.data.text, streaming, theme.colors]);

  useEffect(push, [push]);

  const onMessage = useCallback(
    (message: unknown) => {
      if (!message || typeof message !== "object") return;
      const m = message as { type?: unknown; text?: unknown };
      if (m.type === "ready") {
        ready.current = true;
        push();
      } else if (m.type === "send" && typeof m.text === "string" && m.text.trim()) {
        void paseo.agents.ref(agentId).send(m.text, { activeTurnBehavior: "queue" });
      }
    },
    [agentId, paseo, push],
  );

  if (!HtmlFrame) {
    // An older Paseo app without HtmlFrame: show the raw reply instead of nothing.
    return <Text style={{ color: theme.colors.foreground }}>{item.data.text}</Text>;
  }
  return (
    <HtmlFrame
      ref={frame}
      html={FRAME_HTML}
      autoHeight={{ min: 40, max: 4000 }}
      onMessage={onMessage}
    />
  );
}
