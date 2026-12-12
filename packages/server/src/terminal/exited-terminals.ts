import { isSameOrDescendantPath } from "../server/path-utils.js";
import type { TerminalExitInfo } from "./terminal.js";

/**
 * A plain shell that fails within this long of starting stays open. After it, a non-zero exit is
 * usually the user typing `exit` once a command has failed, and the tab should just close.
 */
export const EARLY_FAILURE_WINDOW_MS = 30_000;

/** Exited terminals the daemon keeps at once. The oldest go first. */
export const MAX_EXITED_TERMINALS = 50;

/**
 * A terminal whose program ended by itself and failed. The daemon keeps it, apart from the live
 * terminals, so the user can read why and close it. It has no process, so nothing can attach.
 */
export interface ExitedTerminal {
  id: string;
  name: string;
  cwd: string;
  workspaceId: string;
  createdAt?: string;
  title?: string;
  exit: TerminalExitInfo & { exitedAt: string };
}

/**
 * Decides whether a terminal that ended stays open for the user to read.
 *
 * Closing it is what the user asked for, and so is a clean `exit`. Everything else leaves the
 * user guessing why a tab disappeared: a signal, a status lost with the worker, a launched
 * command that failed (a profile such as Codex), or a shell that failed as it started.
 */
export function shouldKeepExitedTerminal(input: {
  exit: TerminalExitInfo;
  killRequested: boolean;
  startedWithCommand: boolean;
  /** Milliseconds from creation to exit; null when the worker never reported a creation time. */
  lifetimeMs: number | null;
}): boolean {
  if (input.killRequested) return false;
  const { exitCode, signal } = input.exit;
  if (signal !== null || exitCode === null) return true;
  if (exitCode === 0) return false;
  return (
    input.startedWithCommand ||
    (input.lifetimeMs !== null && input.lifetimeMs < EARLY_FAILURE_WINDOW_MS)
  );
}

export interface ExitedTerminalFilter {
  /** Matches this directory and everything below it, like `getTerminals`. */
  cwd?: string;
  workspaceId?: string;
}

export interface ExitedTerminalStore {
  keep(terminal: ExitedTerminal): void;
  list(filter?: ExitedTerminalFilter): ExitedTerminal[];
  /** Forgets one. Returns it so the caller can announce the change for its directory. */
  dismiss(id: string): ExitedTerminal | undefined;
  clear(): void;
}

export function createExitedTerminalStore(maxEntries = MAX_EXITED_TERMINALS): ExitedTerminalStore {
  // A Map iterates in insertion order, so the first key is always the oldest.
  const terminalsById = new Map<string, ExitedTerminal>();
  return {
    keep(terminal) {
      terminalsById.delete(terminal.id);
      terminalsById.set(terminal.id, terminal);
      while (terminalsById.size > maxEntries) {
        const oldest = terminalsById.keys().next();
        if (oldest.done) break;
        terminalsById.delete(oldest.value);
      }
    },
    list(filter) {
      const terminals: ExitedTerminal[] = [];
      for (const terminal of terminalsById.values()) {
        if (filter?.cwd !== undefined && !isSameOrDescendantPath(filter.cwd, terminal.cwd))
          continue;
        if (filter?.workspaceId !== undefined && terminal.workspaceId !== filter.workspaceId) {
          continue;
        }
        terminals.push(terminal);
      }
      return terminals;
    },
    dismiss(id) {
      const terminal = terminalsById.get(id);
      terminalsById.delete(id);
      return terminal;
    },
    clear() {
      terminalsById.clear();
    },
  };
}
