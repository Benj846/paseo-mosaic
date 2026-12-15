import { useEffect, useMemo, useState } from "react";
import { ScrollView, Text } from "react-native";
import type { PluginScreenProps, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { MosaicFrame } from "./mosaic-frame";
import { readKept, run, usePins } from "./store";

/** Components pinned from a reply. They keep their own props, so they outlive the agent. */
export function BoardScreen({ theme }: PluginScreenProps) {
  const pins = usePins();
  const [error, setError] = useState<string>();
  useEffect(() => {
    void run({ op: "board" }).then(setError);
  }, []);
  const message = useMemo(
    () => ({ type: "board", pins, error, theme: theme.colors, kept: readKept() }),
    [pins, error, theme.colors],
  );
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.surface0 }}
      contentContainerStyle={{ padding: 24, gap: 16, width: "100%", maxWidth: 1040, alignSelf: "center" }}
    >
      <Text style={{ color: theme.colors.foregroundMuted }}>
        Tables and charts you pinned from a reply. Refresh runs the command the agent ran, in its
        folder.
      </Text>
      <MosaicFrame message={message} />
    </ScrollView>
  );
}

export function BoardSidebarItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  return (
    <SidebarRow
      icon="LayoutDashboard"
      active={currentScreen?.screenId === "board"}
      onPress={() => openScreen({ screenId: "board" })}
    />
  );
}
