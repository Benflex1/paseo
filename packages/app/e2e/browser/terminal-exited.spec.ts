import { test, expect, type Page } from "../support/fixtures";
import { TerminalE2EHarness } from "../support/helpers/terminal-dsl";
import { buildHostWorkspaceRoute } from "../../src/utils/host-routes";
import { getServerId } from "../support/helpers/server-id";

/**
 * Regression: a terminal whose program failed used to vanish. The host dropped it from its list
 * the moment the program exited, the tab was reconciled away, and the user was left with no
 * output and no exit status. The Codex terminal profile did exactly that: it exited with code 1
 * within half a second of starting.
 *
 * A program that fails now keeps its tab. The pane shows how it ended and what it last printed,
 * survives a reload, and goes away when the user closes it. A terminal the user closed, or a
 * program that exited cleanly, still disappears without a trace.
 */

const FAILING_PROGRAM = [
  "-e",
  "console.error('codex: the app server could not start'); process.exit(1)",
];

function tabFor(page: Page, terminalId: string) {
  return page.locator(`[data-testid="workspace-tab-terminal_${terminalId}"]`);
}

async function listTerminalIds(harness: TerminalE2EHarness): Promise<string[]> {
  const listed = await harness.client.listTerminals(harness.tempRepo.path, undefined, {
    workspaceId: harness.workspaceId,
  });
  return listed.terminals.map((terminal) => terminal.id);
}

async function findNewTerminalId(
  harness: TerminalE2EHarness,
  knownIds: Set<string>,
): Promise<string> {
  const ids = await listTerminalIds(harness);
  return ids.find((id) => !knownIds.has(id)) ?? "";
}

async function openWorkspace(page: Page, harness: TerminalE2EHarness): Promise<void> {
  await page.goto(buildHostWorkspaceRoute(getServerId(), harness.workspaceId));
  await expect(page.getByTestId("workspace-new-tab-button").filter({ visible: true })).toBeVisible({
    timeout: 30_000,
  });
}

test.describe("a terminal whose program failed", () => {
  let harness: TerminalE2EHarness;

  test.beforeEach(async () => {
    harness = await TerminalE2EHarness.create({ tempPrefix: "terminal-exited" });
  });

  test.afterEach(async () => {
    await harness.cleanup();
  });

  test("keeps its tab with the exit status and last output, across a reload, until it is closed", async ({
    page,
  }) => {
    await openWorkspace(page, harness);

    const terminal = await harness.createTerminal({
      name: "failing-profile",
      command: process.execPath,
      args: FAILING_PROGRAM,
    });

    await expect(tabFor(page, terminal.id)).toBeVisible({ timeout: 30_000 });
    await tabFor(page, terminal.id).click();
    const status = page.getByTestId("terminal-exited-status").filter({ visible: true });
    await expect(status).toHaveText("The process exited with code 1.");
    await expect(
      page.getByTestId("terminal-exited-output").filter({ visible: true }),
    ).toContainText("codex: the app server could not start");

    // The host keeps it, so a reload finds the same failure instead of an empty workspace.
    await page.reload();
    await expect(tabFor(page, terminal.id)).toBeVisible({ timeout: 30_000 });
    await tabFor(page, terminal.id).click();
    await expect(page.getByTestId("terminal-exited-status").filter({ visible: true })).toHaveText(
      "The process exited with code 1.",
    );
    expect(await listTerminalIds(harness)).toContain(terminal.id);

    // Nothing is running, so closing it asks nothing and forgets it on the host.
    await page.getByTestId("terminal-exited-close").filter({ visible: true }).click();
    await expect(tabFor(page, terminal.id)).toBeHidden();
    await expect.poll(() => listTerminalIds(harness)).not.toContain(terminal.id);
  });

  test("replaces the live terminal in place when its program fails while the tab is open", async ({
    page,
  }) => {
    await openWorkspace(page, harness);

    const terminal = await harness.createTerminal({
      name: "fails-while-open",
      command: process.execPath,
      args: ["-e", "console.log('still starting'); setTimeout(() => process.exit(2), 2500)"],
    });
    await expect(tabFor(page, terminal.id)).toBeVisible({ timeout: 30_000 });
    await tabFor(page, terminal.id).click();
    await expect(harness.terminalSurface(page).filter({ visible: true }).first()).toBeVisible();

    await expect(page.getByTestId("terminal-exited-status").filter({ visible: true })).toHaveText(
      "The process exited with code 2.",
      { timeout: 15_000 },
    );
    await expect(tabFor(page, terminal.id)).toBeVisible();
  });

  test("keeps a shell opened from the menu that fails, and closes one that exits cleanly", async ({
    page,
  }) => {
    await openWorkspace(page, harness);

    for (const code of [3, 0]) {
      const knownIds = new Set(await listTerminalIds(harness));
      await page.getByTestId("workspace-new-tab-button").filter({ visible: true }).click();
      await page
        .getByTestId("workspace-new-tab-menu-terminal")
        .filter({ visible: true })
        .first()
        .click();
      await expect(harness.terminalSurface(page).filter({ visible: true }).first()).toBeVisible({
        timeout: 30_000,
      });
      await expect.poll(() => findNewTerminalId(harness, knownIds)).not.toBe("");
      const terminalId = await findNewTerminalId(harness, knownIds);

      harness.client.sendTerminalInput(terminalId, { type: "input", data: `exit ${code}\r` });

      if (code === 0) {
        await expect(tabFor(page, terminalId)).toBeHidden({ timeout: 15_000 });
        expect(await listTerminalIds(harness)).not.toContain(terminalId);
      } else {
        await expect(
          page.getByTestId("terminal-exited-status").filter({ visible: true }),
        ).toHaveText(`The process exited with code ${code}.`, { timeout: 15_000 });
        await expect(tabFor(page, terminalId)).toBeVisible();
        await page.getByTestId("terminal-exited-close").filter({ visible: true }).click();
        await expect(tabFor(page, terminalId)).toBeHidden();
      }
    }
  });

  test("does not keep a terminal the user closed", async ({ page }) => {
    await openWorkspace(page, harness);
    const terminal = await harness.createTerminal({ name: "closed-by-user" });
    await expect(tabFor(page, terminal.id)).toBeVisible({ timeout: 30_000 });

    await harness.killTerminal(terminal.id);

    await expect(tabFor(page, terminal.id)).toBeHidden({ timeout: 15_000 });
    expect(await listTerminalIds(harness)).not.toContain(terminal.id);
  });
});
