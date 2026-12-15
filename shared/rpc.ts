import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
import type { GenUIRequest, GenUIResponse } from "./state";

/** What the agent's timeline says: finished replies, and the commands that ran. */
export interface Facts {
  /** In order. `text` is empty for a reply no component can refer to. */
  replies: { id: string; text: string }[];
  commands: string[];
}

export type Request = GenUIRequest;
export type Response = GenUIResponse & { facts?: Facts };

/** One call for everything a reply keeps. `threadId` in a request is the agent's id. */
export const genuiRpc = defineRpc({
  name: "genui",
  input: z.custom<Request>((v) => typeof v === "object" && v !== null && "op" in v),
  output: z.custom<Response>((v) => typeof v === "object" && v !== null),
});
