import { describe, expect, it } from "vitest";
import { summarizeTerminalExit } from "./terminal-exit";

describe("summarizeTerminalExit", () => {
  it("reports the exit code of a program that failed", () => {
    expect(summarizeTerminalExit({ exitCode: 127, signal: null })).toEqual({
      kind: "exit-code",
      exitCode: 127,
    });
  });

  it("names a signal both Linux and macOS number the same way", () => {
    expect(summarizeTerminalExit({ exitCode: 0, signal: 9 })).toEqual({
      kind: "signal",
      signal: 9,
      name: "SIGKILL",
    });
  });

  it("keeps a signal without a portable name as a number", () => {
    expect(summarizeTerminalExit({ exitCode: 0, signal: 7 })).toEqual({
      kind: "signal",
      signal: 7,
      name: null,
    });
  });

  it("does not invent a status the worker never reported", () => {
    expect(summarizeTerminalExit({ exitCode: null, signal: null })).toEqual({ kind: "unknown" });
  });
});
