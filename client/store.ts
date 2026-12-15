// What the app knows about each agent's components. The server holds it, and answers every request
// with the state after it, so there is no second copy to merge.
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { useSyncExternalStore } from "react";
import { genuiRpc, type Facts, type Request, type Response } from "../shared/rpc";
import type { GenUIRequest, Pin, ThreadGenUIState } from "../shared/state";

export interface AgentState {
  thread: ThreadGenUIState | null;
  facts: Facts;
  /** Commands being refreshed, and why the last refresh of one failed. */
  busy: string[];
  errors: Record<string, string>;
}

const EMPTY: AgentState = { thread: null, facts: { replies: [], commands: [] }, busy: [], errors: {} };
const NO_PINS: Pin[] = [];

let client: PluginClientContext | null = null;
const agents = new Map<string, AgentState>();
let pins: Pin[] = NO_PINS;
/** The commands the reader allowed to run, until the app is closed. */
let kept = "[]";

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const emit = () => listeners.forEach((listener) => listener());

function patch(agentId: string, next: Partial<AgentState>) {
  agents.set(agentId, { ...(agents.get(agentId) ?? EMPTY), ...next });
  emit();
}

export const useAgentState = (agentId: string) =>
  useSyncExternalStore(subscribe, () => agents.get(agentId) ?? EMPTY);
export const usePins = () => useSyncExternalStore(subscribe, () => pins);

export const readKept = () => kept;
export const keep = (value: string) => void (kept = value);

async function call(request: Request): Promise<Response> {
  if (!client) return { error: "The plugin is not running." };
  try {
    const answer = await client.rpc(genuiRpc, request);
    if (answer.pins) {
      pins = answer.pins;
      emit();
    }
    return answer;
  } catch {
    return { error: "The daemon could not be reached." };
  }
}

export function connect(context: PluginClientContext) {
  client = context;
  return () => {
    client = null;
    agents.clear();
    pins = NO_PINS;
  };
}

export const openBoard = () => client?.openScreen({ screenId: "board" });

/** Sends a request and keeps what comes back. Answers why it failed, if it did. */
export async function run(request: GenUIRequest): Promise<string | undefined> {
  if (!("threadId" in request)) return (await call(request)).error;
  const agentId = request.threadId;
  const source = request.op === "refresh" ? request.source : undefined;
  const before = agents.get(agentId) ?? EMPTY;
  if (source) {
    if (before.busy.includes(source)) return;
    patch(agentId, { busy: [...before.busy, source] });
  }
  const { error, thread, facts } = await call(request);
  const now = agents.get(agentId) ?? EMPTY;
  const { [source ?? ""]: _old, ...errors } = now.errors;
  patch(agentId, {
    ...(thread ? { thread } : {}),
    ...(facts ? { facts } : {}),
    ...(source
      ? {
          busy: now.busy.filter((s) => s !== source),
          errors: error === undefined ? errors : { ...errors, [source]: error },
        }
      : {}),
  });
  return error;
}

const loading = new Set<string>();

/** Every reply on screen asks for the same state, so requests made meanwhile are dropped. */
export async function load(agentId: string) {
  if (loading.has(agentId)) return;
  loading.add(agentId);
  // Tried again for a while: the daemon may still be starting or reconnecting.
  for (const wait of [1_000, 3_000, 10_000, 0]) {
    const error = await run({ op: "thread", threadId: agentId });
    if (error === undefined || wait === 0) break;
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
  loading.delete(agentId);
}
