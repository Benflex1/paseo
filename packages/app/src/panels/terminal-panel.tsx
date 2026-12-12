import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import Terminal from "lucide-react-native/icons/terminal";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import { Text, View } from "react-native";
import invariant from "tiny-invariant";
import type { ListTerminalsResponse } from "@getpaseo/protocol/messages";
import { deriveTerminalActivityStatusBucket } from "@getpaseo/protocol/terminal-activity";
import { TerminalExitedView, terminalExitMessage } from "@/components/terminal-exited-view";
import { openUrlInWorkspaceBrowser } from "@/desktop/browser/open-url-in-workspace";
import { usePaneContext, usePaneFocus } from "@/panels/pane-context";
import { createLazyPanel } from "@/panels/lazy-panel";
import { PanelLoading } from "@/panels/panel-loading";
import { definePanel, type PanelDescriptor } from "@/panels/panel-registry";
import { terminalTabLabel } from "@/panels/tab-labels";
import { queryClient } from "@/data/query-client";
import { buildTerminalsQueryKey } from "@/screens/workspace/terminals/state";
import { showExplorerSidebar } from "@/workspace-tabs/explorer-sidebar";
import { buildWorkspaceTabPersistenceKey } from "@/workspace-tabs/model";
import { useIsCompactFormFactor } from "@/constants/layout";
import { useSessionStore } from "@/stores/session-store";
import { useWorkspaceDirectory, useWorkspaceFields } from "@/stores/session-store-hooks";

// The pane pulls in xterm, so it loads the first time a terminal tab renders instead of
// shipping in the entry bundle.
const TerminalPane = createLazyPanel(
  async () => (await import("@/components/terminal-pane")).TerminalPane,
  <PanelLoading testID="terminal-panel-loading" />,
);

type ListTerminalsPayload = ListTerminalsResponse["payload"];

const CENTERED_PADDED_STYLE = {
  flex: 1,
  alignItems: "center",
  justifyContent: "center",
  padding: 16,
} as const;

/** The host's entry for one terminal, from the same list its tabs are reconciled against. */
function useTerminalListEntry(input: {
  serverId: string;
  workspaceId: string;
  terminalId: string;
}) {
  const client = useSessionStore((state) => state.sessions[input.serverId]?.client ?? null);
  const workspaceDirectory = useWorkspaceDirectory(input.serverId, input.workspaceId);
  const terminalsQuery = useQuery(
    {
      queryKey: buildTerminalsQueryKey(
        input.serverId,
        workspaceDirectory,
        input.workspaceId || null,
      ),
      enabled: Boolean(client && workspaceDirectory),
      queryFn: async (): Promise<ListTerminalsPayload> => {
        if (!client || !workspaceDirectory) {
          throw new Error("Workspace directory not found");
        }
        return client.listTerminals(workspaceDirectory, undefined, {
          workspaceId: input.workspaceId || undefined,
        });
      },
      staleTime: 5_000,
    },
    queryClient,
  );
  const terminal =
    terminalsQuery.data?.terminals.find((entry) => entry.id === input.terminalId) ?? null;
  return { terminal, isPending: terminalsQuery.isPending };
}

function useTerminalPanelDescriptor(
  target: { kind: "terminal"; terminalId: string },
  context: { serverId: string; workspaceId: string },
): PanelDescriptor {
  const { t } = useTranslation();
  const { terminal, isPending } = useTerminalListEntry({
    serverId: context.serverId,
    workspaceId: context.workspaceId,
    terminalId: target.terminalId,
  });
  const label = terminalTabLabel(terminal, t("workspace.tabs.fallback.terminal"));
  const exit = terminal?.exit ?? null;

  return {
    label,
    subtitle: exit
      ? t("workspace.terminal.exited.tabSubtitle")
      : t("workspace.tabs.fallback.terminal"),
    tooltip: exit ? `${label}: ${terminalExitMessage(t, exit)}` : label,
    titleState: isPending ? "loading" : "ready",
    icon: exit ? TriangleAlert : Terminal,
    statusBucket: deriveTerminalActivityStatusBucket(terminal?.activity),
  };
}

function TerminalPanel() {
  const { serverId, workspaceId, target, openFileInWorkspace, closeCurrentTab } = usePaneContext();
  invariant(target.kind === "terminal", "TerminalPanel requires terminal target");
  const { terminal } = useTerminalListEntry({
    serverId,
    workspaceId,
    terminalId: target.terminalId,
  });
  const { isWorkspaceFocused, isPaneFocused } = usePaneFocus();
  const workspaceFields = useWorkspaceFields(serverId, workspaceId, (w) => ({
    workspaceDirectory: w.workspaceDirectory,
  }));
  const workspaceDirectory = workspaceFields?.workspaceDirectory || null;
  const isCompact = useIsCompactFormFactor();
  const handleOpenFileExplorer = useCallback(() => {
    if (!workspaceDirectory) {
      return;
    }
    showExplorerSidebar({
      isCompact,
      workspaceKey: buildWorkspaceTabPersistenceKey({ serverId, workspaceId }),
    });
  }, [isCompact, serverId, workspaceId, workspaceDirectory]);
  const handleOpenBrowserUrl = useCallback(
    (url: string) => openUrlInWorkspaceBrowser({ serverId, workspaceId, url }),
    [serverId, workspaceId],
  );

  if (!workspaceDirectory) {
    return (
      <View style={CENTERED_PADDED_STYLE}>
        <Text>Workspace directory not found.</Text>
      </View>
    );
  }

  // The program is gone and the host kept what it printed. There is nothing to attach to.
  if (terminal?.exit) {
    return <TerminalExitedView exit={terminal.exit} onClose={closeCurrentTab} />;
  }

  return (
    <TerminalPane
      serverId={serverId}
      cwd={workspaceDirectory}
      terminalId={target.terminalId}
      isWorkspaceFocused={isWorkspaceFocused}
      isPaneFocused={isPaneFocused}
      onOpenFileExplorer={handleOpenFileExplorer}
      onOpenWorkspaceFile={openFileInWorkspace}
      onOpenBrowserUrl={handleOpenBrowserUrl}
    />
  );
}

export const terminalPanelRegistration = definePanel("terminal", {
  component: TerminalPanel,
  useDescriptor: useTerminalPanelDescriptor,
});
