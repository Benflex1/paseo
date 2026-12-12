import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { openSettings } from "../support/helpers/app";
import { clickSettingsBackToWorkspace, openSettingsSection } from "../support/helpers/settings";
import { TerminalE2EHarness } from "../support/helpers/terminal-dsl";
import { waitForTerminalContent } from "../support/helpers/terminal-perf";
import { terminalVisibleText } from "../support/helpers/terminal-probes";

const OUTPUT = "RENDERER-READY the quick brown fox jumps over the lazy dog 0123456789";
// A cursor block alone paints a few hundred pixels at most. A line of text paints thousands.
const MIN_INK_PIXELS = 800;

async function openOutputTerminal(harness: TerminalE2EHarness, page: Page): Promise<void> {
  const terminal = await harness.createTerminal({
    name: "renderer",
    command: process.execPath,
    args: [
      "-e",
      `process.stdout.write(${JSON.stringify(`${OUTPUT}\r\n`)});setInterval(()=>{},1000)`,
    ],
  });
  await harness.openTerminal(page, { terminalId: terminal.id });
  await waitForTerminalContent(page, (text) => text.includes("RENDERER-READY"), 10_000);
}

async function expectRowsToShowOutput(page: Page): Promise<void> {
  await expect.poll(() => terminalVisibleText(page)).toContain(OUTPUT);
}

/** Which renderer paints the terminal the user is looking at. */
async function visibleRenderer(page: Page): Promise<"dom" | "webgl" | "none"> {
  return page.evaluate(() => {
    const surface = Array.from(document.querySelectorAll('[data-testid="terminal-surface"]')).find(
      (element) => element.getClientRects().length > 0,
    );
    if (!surface) return "none";
    const webgl = Array.from(surface.querySelectorAll(".xterm-screen canvas")).some(
      (canvas) => canvas instanceof HTMLCanvasElement && canvas.getContext("webgl2") !== null,
    );
    if (webgl) return "webgl";
    return surface.querySelector(".xterm-rows > div") ? "dom" : "none";
  });
}

/** Count the pixels of the terminal, as a screenshot sees it, that differ from its background. */
async function visibleInk(page: Page): Promise<number> {
  const png = await page
    .locator('[data-testid="terminal-surface"]')
    .filter({ visible: true })
    .first()
    .screenshot();
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Pixel capture is unavailable");
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    let ink = 0;
    for (let offset = 0; offset < data.length; offset += 4) {
      const difference =
        Math.abs(data[offset]! - data[0]!) +
        Math.abs(data[offset + 1]! - data[1]!) +
        Math.abs(data[offset + 2]! - data[2]!);
      if (difference > 90) ink += 1;
    }
    return ink;
  }, png.toString("base64"));
}

test.describe("terminal renderer", () => {
  let harness: TerminalE2EHarness;

  test.beforeEach(async () => {
    harness = await TerminalE2EHarness.create({ tempPrefix: "terminal-renderer-" });
  });

  test.afterEach(async () => {
    await harness.cleanup();
  });

  for (const scale of [1, 1.25]) {
    test.describe(`at device pixel ratio ${scale}`, () => {
      test.use({ deviceScaleFactor: scale });

      test("a new terminal shows its output with the DOM renderer", async ({ page }) => {
        await openOutputTerminal(harness, page);

        expect(await visibleRenderer(page)).toBe("dom");
        await expectRowsToShowOutput(page);
        expect(await visibleInk(page)).toBeGreaterThan(MIN_INK_PIXELS);
      });
    });
  }

  test("WebGL is an opt-in setting that survives a reload", async ({ page }) => {
    await openOutputTerminal(harness, page);
    expect(await visibleRenderer(page)).toBe("dom");

    await openSettings(page);
    await openSettingsSection(page, "chat");
    await page.getByRole("button", { name: "Terminal renderer: DOM", exact: true }).click();
    await page.getByRole("menuitem", { name: "WebGL", exact: true }).click();
    await clickSettingsBackToWorkspace(page);

    await expect.poll(() => visibleRenderer(page)).toBe("webgl");
    expect(await visibleInk(page)).toBeGreaterThan(MIN_INK_PIXELS);

    await page.reload();
    await waitForTerminalContent(page, (text) => text.includes("RENDERER-READY"), 10_000);
    await expect.poll(() => visibleRenderer(page)).toBe("webgl");
    expect(await visibleInk(page)).toBeGreaterThan(MIN_INK_PIXELS);
  });
});
