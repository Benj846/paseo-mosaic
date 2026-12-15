import { useCallback, useEffect, useMemo } from "react";
import { Text } from "react-native";
import { useAgent, usePaseo, type PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { HtmlFrame } from "@getpaseo/plugin/client/ui";
import type { GenUIMessage } from "../shared/genui-message";
import { MosaicFrame } from "./mosaic-frame";
import { canSaveFile } from "./save-file";
import { load, readKept, useAgentState, usePins } from "./store";

/** One assistant reply, drawn as live components. A button in it sends the agent the next message. */
export function GenUIFrame({ agentId, item, theme }: PluginTimelineItemProps<GenUIMessage>) {
  const paseo = usePaseo();
  const state = useAgentState(agentId);
  const pins = usePins();
  const title = useAgent(agentId, (agent) => agent?.title) ?? "";
  const running = useAgent(agentId, (agent) => agent?.status === "running") ?? false;
  const streaming = item.data.phase === "streaming";

  // Read when a reply appears, and again after a turn: it may have run commands or written Updates.
  useEffect(() => {
    if (!running && !streaming) void load(agentId);
  }, [agentId, running, streaming]);

  const message = useMemo(
    () => ({
      type: "render",
      source: item.data.text,
      streaming,
      disabled: streaming,
      title,
      theme: theme.colors,
      thread: state.thread,
      replies: state.facts.replies,
      commands: state.facts.commands,
      pins,
      busy: state.busy,
      errors: state.errors,
      canExport: canSaveFile,
      kept: readKept(),
    }),
    [item.data.text, streaming, title, theme.colors, state, pins],
  );
  const send = useCallback(
    (text: string) => void paseo.agents.ref(agentId).send(text, { activeTurnBehavior: "queue" }),
    [agentId, paseo],
  );

  if (!HtmlFrame) {
    // An older Paseo app without HtmlFrame: show the raw reply instead of nothing.
    return <Text style={{ color: theme.colors.foreground }}>{item.data.text}</Text>;
  }
  return <MosaicFrame message={message} agentId={agentId} onSend={send} />;
}
