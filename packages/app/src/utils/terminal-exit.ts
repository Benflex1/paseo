import type { TerminalExit } from "@getpaseo/protocol/messages";

// Only signals that have the same number on Linux and macOS. The host that ran the program may
// be either, and a wrong name is worse than a bare number.
const PORTABLE_SIGNAL_NAMES: Record<number, string> = {
  1: "SIGHUP",
  2: "SIGINT",
  3: "SIGQUIT",
  4: "SIGILL",
  6: "SIGABRT",
  8: "SIGFPE",
  9: "SIGKILL",
  11: "SIGSEGV",
  13: "SIGPIPE",
  14: "SIGALRM",
  15: "SIGTERM",
};

export type TerminalExitSummary =
  | { kind: "exit-code"; exitCode: number }
  | { kind: "signal"; signal: number; name: string | null }
  | { kind: "unknown" };

/** How a failed program ended. A signal wins: the exit code that comes with one means nothing. */
export function summarizeTerminalExit(
  exit: Pick<TerminalExit, "exitCode" | "signal">,
): TerminalExitSummary {
  if (exit.signal !== null) {
    return {
      kind: "signal",
      signal: exit.signal,
      name: PORTABLE_SIGNAL_NAMES[exit.signal] ?? null,
    };
  }
  if (exit.exitCode !== null) {
    return { kind: "exit-code", exitCode: exit.exitCode };
  }
  return { kind: "unknown" };
}
