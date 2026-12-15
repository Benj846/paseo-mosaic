import type { PluginClientContext } from "@getpaseo/plugin/client";
import { BoardScreen, BoardSidebarItem } from "./client/board-screen";
import { hasGenUI } from "./client/detect";
import { GenUIFrame } from "./client/genui-frame";
import { connect } from "./client/store";
import { GENUI_KIND, genuiMessageSchema } from "./shared/genui-message";

export default function contribute(client: PluginClientContext) {
  client.addTimelineTransformer({
    id: "mosaic-genui",
    query: { itemType: "assistant_message" },
    transform({ item, phase }) {
      // Keep Paseo's native Markdown for replies without a component tag.
      if (!hasGenUI(item.text)) return;
      return {
        items: [{ type: "plugin", kind: GENUI_KIND, version: 1, data: { text: item.text, phase } }],
      };
    },
  });
  client.addTimelineRenderer({
    kind: GENUI_KIND,
    version: 1,
    schema: genuiMessageSchema,
    Component: GenUIFrame,
  });
  client.addScreen({ id: "board", title: "Board", Component: BoardScreen });
  client.addSidebarHeaderItem({ id: "board", title: "Board", Component: BoardSidebarItem });
  return connect(client);
}
