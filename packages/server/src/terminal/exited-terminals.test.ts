import { describe, expect, test } from "vitest";
import {
  createExitedTerminalStore,
  EARLY_FAILURE_WINDOW_MS,
  shouldKeepExitedTerminal,
  type ExitedTerminal,
} from "./exited-terminals.js";

function exitedTerminal(id: string, overrides: Partial<ExitedTerminal> = {}): ExitedTerminal {
  return {
    id,
    name: "Shell",
    cwd: "/work/repo",
    workspaceId: "ws-1",
    exit: { exitCode: 1, signal: null, lastOutputLines: [], exitedAt: "2026-01-01T00:00:00.000Z" },
    ...overrides,
  };
}

describe("shouldKeepExitedTerminal", () => {
  const input = {
    exit: { exitCode: 1, signal: null, lastOutputLines: [] as string[] },
    killRequested: false,
    startedWithCommand: false,
    lifetimeMs: 400,
  };

  test.each([
    ["a program that failed at once (Codex exits 1 at 0.4s)", {}, true],
    [
      "a launched program that failed long after it started",
      { startedWithCommand: true, lifetimeMs: 3_600_000 },
      true,
    ],
    ["a plain shell that failed as it started", { lifetimeMs: EARLY_FAILURE_WINDOW_MS - 1 }, true],
    [
      "a plain shell whose user typed exit after a failed command",
      { lifetimeMs: EARLY_FAILURE_WINDOW_MS },
      false,
    ],
    ["a plain shell of unknown age that failed", { lifetimeMs: null }, false],
    ["a clean exit", { exit: { exitCode: 0, signal: null, lastOutputLines: [] } }, false],
    [
      "a clean exit of a launched program",
      { exit: { exitCode: 0, signal: null, lastOutputLines: [] }, startedWithCommand: true },
      false,
    ],
    [
      "a program ended by a signal nobody sent",
      { exit: { exitCode: 0, signal: 9, lastOutputLines: [] }, lifetimeMs: 3_600_000 },
      true,
    ],
    [
      "a status lost with the worker",
      { exit: { exitCode: null, signal: null, lastOutputLines: [] }, lifetimeMs: null },
      true,
    ],
    [
      "a terminal the user closed",
      { killRequested: true, exit: { exitCode: null, signal: 1, lastOutputLines: [] } },
      false,
    ],
  ] as const)("%s", (_name, overrides, expected) => {
    expect(shouldKeepExitedTerminal({ ...input, ...overrides })).toBe(expected);
  });
});

describe("createExitedTerminalStore", () => {
  test("lists by directory tree and workspace, and forgets a dismissed terminal", () => {
    const store = createExitedTerminalStore();
    store.keep(exitedTerminal("root", { cwd: "/work/repo" }));
    store.keep(exitedTerminal("nested", { cwd: "/work/repo/packages/app" }));
    store.keep(exitedTerminal("other-repo", { cwd: "/work/other" }));
    store.keep(exitedTerminal("other-workspace", { cwd: "/work/repo", workspaceId: "ws-2" }));

    expect(store.list({ cwd: "/work/repo" }).map((terminal) => terminal.id)).toEqual([
      "root",
      "nested",
      "other-workspace",
    ]);
    expect(
      store.list({ cwd: "/work/repo", workspaceId: "ws-1" }).map((terminal) => terminal.id),
    ).toEqual(["root", "nested"]);
    expect(store.list().map((terminal) => terminal.id)).toEqual([
      "root",
      "nested",
      "other-repo",
      "other-workspace",
    ]);

    expect(store.dismiss("nested")?.cwd).toBe("/work/repo/packages/app");
    expect(store.dismiss("nested")).toBeUndefined();
    expect(store.list({ cwd: "/work/repo" }).map((terminal) => terminal.id)).toEqual([
      "root",
      "other-workspace",
    ]);
  });

  test("drops the oldest terminal past its limit", () => {
    const store = createExitedTerminalStore(2);
    store.keep(exitedTerminal("first"));
    store.keep(exitedTerminal("second"));
    store.keep(exitedTerminal("third"));

    expect(store.list().map((terminal) => terminal.id)).toEqual(["second", "third"]);
  });
});
