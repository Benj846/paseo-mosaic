// Answers the one call the app makes (shared/rpc.ts).
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import type { Facts, Request, Response } from "../shared/rpc";
import { commandKey, commandKeys } from "../shared/state";
import * as store from "./store";

type Paseo = PluginHandlerContext["paseo"];

/** Components are approved for a project, so its worktrees share them. */
export async function projectOf(paseo: Paseo, workspaceId: string | null | undefined, cwd: string) {
  if (!workspaceId) return cwd;
  const workspace = await paseo.workspaces
    .ref(workspaceId)
    .refresh()
    .catch(() => null);
  return workspace?.projectId ?? cwd;
}

async function readAgent(paseo: Paseo, agentId: string) {
  const page = await paseo.agents
    .ref(agentId)
    .timeline.refetch({ direction: "tail", limit: 0, projection: "projected" });
  if (!page.agent) throw new store.Refusal("That agent no longer exists.");
  const entries = page.entries;
  // A reply still being written counts once it is finished.
  const writing = page.agent.status === "running" ? entries.at(-1) : undefined;
  const facts: Facts = { replies: [], commands: [] };
  for (const entry of entries) {
    const { item } = entry;
    if (item.type === "assistant_message" && entry !== writing)
      facts.replies.push({
        id: String(entry.seqStart),
        text: /<Update\b|\bid=/.test(item.text) ? item.text : "",
      });
    else if (item.type === "tool_call" && item.status === "completed" && item.detail.type === "shell")
      facts.commands.push(...commandKeys(item.detail.command, page.agent.cwd));
  }
  const cwd = page.agent.cwd;
  return { cwd, facts, project: await projectOf(paseo, page.agent.workspaceId, cwd) };
}

export async function handle(request: Request, paseo: Paseo): Promise<Response> {
  switch (request.op) {
    case "board":
      return { pins: store.readPins() };
    case "unpin":
      store.removePin(request.id);
      return { pins: store.readPins() };
    case "refreshPin":
      await store.refreshPin(request.id);
      return { pins: store.readPins() };
  }

  const agentId = String(request.threadId);
  const { cwd, facts, project } = await readAgent(paseo, agentId);
  // Only a command the agent already ran and finished runs again.
  const requireRan = (source: string) => {
    if (!facts.commands.includes(commandKey(source)))
      throw new store.Refusal("Only a command the agent already ran can be run.");
  };
  let error: string | undefined;
  switch (request.op) {
    case "thread":
      break;
    case "ui":
      store.setUI(agentId, String(request.id), request.entry);
      break;
    case "approve":
      store.approve(project, request.component);
      break;
    case "forget":
      store.forget(project, String(request.name));
      break;
    case "pin":
      if (request.pin.source) requireRan(request.pin.source);
      store.addPin(cwd, request.pin);
      break;
    case "refresh": {
      requireRan(request.source);
      const result = await store.runSource(cwd, request.source);
      if (typeof result === "string") error = result;
      else store.setRefreshed(agentId, request.source, result, facts.replies.at(-1)?.id ?? "");
      break;
    }
    default:
      throw new store.Refusal("Unknown request.");
  }
  return {
    ...(error === undefined ? {} : { error }),
    thread: { cwd, ...store.readAgent(agentId), components: store.readComponents(project) },
    pins: store.readPins(),
    facts,
  };
}
