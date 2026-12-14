import type { PluginServerContext } from "@getpaseo/plugin/server";
import { GENUI_PROMPT } from "./server/prompt-text";

export default function contribute(server: PluginServerContext) {
  // Every agent Paseo opens gets the generative-UI instructions appended to its system prompt.
  server.addHook("agent.open.before", async ({ request }) => {
    if (request.background) return;
    if (request.appendSystemPrompt?.includes(GENUI_PROMPT)) return;
    return {
      ...request,
      appendSystemPrompt: [...(request.appendSystemPrompt ?? []), GENUI_PROMPT],
    };
  });
  return () => {};
}
