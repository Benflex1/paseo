import { describe, expect, it } from "vitest";
import { shouldUseWebglRenderer } from "./webgl-renderer-policy";

describe("shouldUseWebglRenderer", () => {
  it("uses WebGL at whole-number device pixel ratios", () => {
    expect(shouldUseWebglRenderer(1)).toBe(true);
    expect(shouldUseWebglRenderer(2)).toBe(true);
  });

  it("keeps the DOM renderer at fractional device pixel ratios", () => {
    // xterm's WebGL renderer paints nothing at these ratios on some browsers.
    expect(shouldUseWebglRenderer(1.25)).toBe(false);
    expect(shouldUseWebglRenderer(1.5)).toBe(false);
    expect(shouldUseWebglRenderer(1.75)).toBe(false);
  });
});
