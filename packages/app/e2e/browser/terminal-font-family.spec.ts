import { test, expect } from "../support/fixtures";
import { TerminalE2EHarness, withTerminalInApp } from "../support/helpers/terminal-dsl";
import { pinTerminalRenderer, waitForTerminalContent } from "../support/helpers/terminal-perf";

const CODE_FONT = "monospace";
const INTERFACE_FONT = "serif";

test("terminal text keeps the code font when an interface font is set", async ({ page }) => {
  // The DOM renderer styles its rows with CSS, so they can inherit the interface font.
  await pinTerminalRenderer(page, "dom");
  await page.addInitScript(
    (fonts) => {
      const saved = JSON.parse(localStorage.getItem("@paseo:app-settings") ?? "{}");
      localStorage.setItem("@paseo:app-settings", JSON.stringify({ ...saved, ...fonts }));
    },
    { monoFontFamily: CODE_FONT, uiFontFamily: INTERFACE_FONT },
  );

  const harness = await TerminalE2EHarness.create({ tempPrefix: "terminal-font-family-" });
  try {
    await withTerminalInApp(page, harness, { name: "font-family" }, async () => {
      await harness.setupPrompt(page);
      await harness
        .terminalSurface(page)
        .pressSequentially("clear; printf 'iiiiiiiiii\\nWWWWWWWWWW\\n'\n", { delay: 0 });
      await waitForTerminalContent(page, (text) => text.includes("WWWWWWWWWW"), 10_000);

      await harness
        .terminalSurface(page)
        .screenshot({ path: test.info().outputPath("terminal-font-family.png") });

      const rowFont = await page
        .locator(".xterm-rows")
        .evaluate((rows) => getComputedStyle(rows).fontFamily);
      expect(rowFont).toBe(CODE_FONT);
    });
  } finally {
    await harness.cleanup();
  }
});
