// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { i18n } from "@/i18n/i18next";
import { describe, expect, it, vi } from "vitest";
import { DaemonConnectionError, type DaemonClient } from "@getpaseo/client/internal/daemon-client";
import { useWorkspaceTerminals } from "./use-workspace-terminals";

vi.mock("@/utils/terminal-default-colors", () => ({
  getActiveTerminalDefaultColors: () => ({ foreground: "#ffffff", background: "#000000" }),
}));

const noop = () => {};

function renderWorkspaceTerminals(
  overrides?: Partial<Parameters<typeof useWorkspaceTerminals>[0]>,
) {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </I18nextProvider>
  );
  const input = {
    client: null,
    isConnected: false,
    isRouteFocused: true,
    normalizedServerId: "server",
    normalizedWorkspaceId: "workspace",
    workspaceDirectory: null,
    workspaceScripts: [],
    hasHydratedWorkspaces: false,
    isMissingWorkspaceDirectory: false,
    onTerminalCreated: noop,
    onScriptTerminalSelected: noop,
    onWorkspacePathUnavailable: noop,
    onTerminalCreateQueued: noop,
    onTerminalCreateFailed: noop,
    ...overrides,
  };
  return renderHook(() => useWorkspaceTerminals(input), { wrapper });
}

describe("useWorkspaceTerminals", () => {
  it("refreshes the workspace after a lost create reply without creating a second terminal", async () => {
    const existing = { id: "created-on-host", name: "Terminal 1" };
    const listTerminals = vi
      .fn()
      .mockResolvedValueOnce({ terminals: [] })
      .mockResolvedValue({
        terminals: [existing],
      });
    const createTerminal = vi.fn().mockRejectedValue(
      new DaemonConnectionError("Connection lost", "DAEMON_CONNECTION_LOST", {
        outcome: "unknown",
      }),
    );
    const onTerminalCreateFailed = vi.fn();
    const { result } = renderWorkspaceTerminals({
      client: { listTerminals, createTerminal } as unknown as DaemonClient,
      isConnected: true,
      workspaceDirectory: "/workspace",
      onTerminalCreateFailed,
    });
    await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
    act(() => result.current.createTerminal({ destination: { kind: "open" } }));
    await waitFor(() => expect(result.current.liveTerminalIds).toEqual([existing.id]));
    expect(createTerminal).toHaveBeenCalledTimes(1);
    expect(onTerminalCreateFailed).toHaveBeenCalledWith(
      expect.stringMatching(/check the workspace terminals/i),
    );
  });

  // Every workspace header and pane takes createTerminal through its menus, so a
  // new function on an unrelated render re-renders every pane.
  it("keeps createTerminal stable when the workspace screen re-renders", () => {
    const { result, rerender } = renderWorkspaceTerminals();
    const firstCreateTerminal = result.current.createTerminal;

    rerender();

    expect(result.current.createTerminal).toBe(firstCreateTerminal);
  });
});
