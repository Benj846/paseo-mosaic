import { defineAgentTool, type PluginServerContext } from "@getpaseo/plugin/server";
import { z } from "zod";
import { handle, projectOf } from "./server/handle";
import { GENUI_PROMPT } from "./server/prompt-text";
import * as store from "./server/store";
import { genuiRpc } from "./shared/rpc";
import { stateDigest } from "./shared/state";

/** The agent asks for this itself: a plugin cannot add to a message the user types. */
const stateTool = defineAgentTool({
  name: "mosaic_state",
  title: "Read what the user set",
  description:
    "Returns what the user has ticked, filled in or refreshed in the components of your earlier replies, and this project's own approved components. Call it when the user's message may depend on any of that, and before you Update such a component.",
  input: z.object({}),
  async execute(_input, { agent, paseo }) {
    const project = await projectOf(paseo, agent.workspaceId, agent.cwd);
    const text = stateDigest({
      ...store.readAgent(agent.id),
      components: store.readComponents(project),
    });
    return { text: text || "The user has not set anything, and the project has no own components." };
  },
});

export default function contribute(server: PluginServerContext) {
  server.handle(genuiRpc, async (request, { paseo }) => {
    try {
      return await handle(request, paseo);
    } catch (error) {
      if (error instanceof store.Refusal) return { error: error.message };
      console.error("mosaic-genui:", error);
      return { error: "The request failed. The daemon log says why." };
    }
  });

  // Every agent Paseo opens gets the generative-UI instructions appended to its system prompt.
  server.addHook("agent.open.before", async ({ request }, { paseo }) => {
    if (request.background) return;
    if (request.appendSystemPrompt?.includes(GENUI_PROMPT)) return;
    const project = await projectOf(paseo, request.workspaceId, request.cwd);
    const own = stateDigest({ ui: {}, refreshed: {}, components: store.readComponents(project) });
    return {
      ...request,
      appendSystemPrompt: [
        ...(request.appendSystemPrompt ?? []),
        GENUI_PROMPT,
        ...(own ? [own] : []),
      ],
      tools: request.capabilities.tools ? [...request.tools, stateTool] : request.tools,
    };
  });
  return () => {};
}
