import { z } from "zod";

export const GENUI_KIND = "mosaic-genui";

/** The timeline item data: the whole reply so far, and whether it is still streaming. */
export const genuiMessageSchema = z.object({
  text: z.string(),
  phase: z.enum(["streaming", "complete"]),
});
export type GenUIMessage = z.output<typeof genuiMessageSchema>;
