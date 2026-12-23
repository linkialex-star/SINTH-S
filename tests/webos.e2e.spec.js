const { test, expect } = require("@playwright/test");

const URL = process.env.WEBOS_URL || "https://linkialex-star.github.io/SINTH-S/webos/";

test.describe("Sinth WebOS browser regression", () => {
  test("desktop, app launchers, window controls and exposed apps", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 90000 });
    await expect(page.locator("#sinthDesktop")).toBeVisible({ timeout: 30000 });
    await expect(page.locator("#menuBtn")).toBeVisible();

    const appButtons = page.locator("#deskIcons .desk-icon[data-app], #panelPins .pin[data-app]");
    const ids = await appButtons.evaluateAll(nodes => [...new Set(nodes.map(n => n.dataset.app))]);
    expect(ids.length).toBeGreaterThan(0);

    // Launch each distinct app from its desktop icon or pinned launcher.
    for (const id of ids) {
      const launcher = page.locator(`[data-app="${id}"]`).first();
      await launcher.click({ timeout: 10000 });
      const win = page.locator(`#winLayer .win[data-app="${id}"]`);
      await expect(win).toBeVisible({ timeout: 15000 });
      await expect(win.locator(".win-title")).toBeVisible();
      await expect(win.locator(".win-body")).not.toBeEmpty();

      // Exercise minimize, restore through taskbar, maximize and close.
      await win.getByRole("button", { name: "Minimizar" }).click();
      await expect(win).toHaveClass(/hidden/);
      const task = page.locator("#panelTasks .task").filter({ hasText: await win.locator(".win-title").innerText() }).first();
      if (await task.count()) await task.click();
      await expect(win).toBeVisible();
      await win.getByRole("button", { name: "Maximizar" }).click();
      await expect(win).toHaveClass(/max/);
      await win.getByRole("button", { name: "Maximizar" }).click();
      await win.getByRole("button", { name: "Fechar" }).click();
      await expect(win).toHaveCount(0);
    }

    // Start menu search and launch.
    await page.locator("#menuBtn").click();
    await page.locator("#menuSearch").fill("calculadora");
    await expect(page.locator("#menuApps .menu-app")).toHaveCount(1);
    await page.locator("#menuApps .menu-app").click();
    await expect(page.locator("#winLayer .win")).toBeVisible();

    // Clock/calendar and network tray.
    await page.locator("#trayClock").click();
    await expect(page.locator("#calendar")).not.toHaveClass(/hidden/);
    await page.locator("#trayClock").click();
    await page.locator("#trayNet").click();
    await expect(page.locator('#winLayer .win[data-app="rede"]')).toBeVisible();

    expect(errors, "browser runtime errors").toEqual([]);
  });

  test("terminal boots Debian and accepts common Linux commands", async ({ page }) => {
    test.setTimeout(600000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 90000 });
    await page.locator('#deskIcons [data-app="terminal"]').click();
    await expect(page.locator("#termStatus")).toContainText("Debian 12", { timeout: 600000 });
    await expect(page.locator("#bootMsg")).toHaveCount(0, { timeout: 30000 }).catch(() => {});
    // The serial console is the real guest shell; type into xterm and verify its output.
    const input = page.locator(".xterm-helper-textarea");
    await input.click();
    const commands = [
      ["whoami", "xcape"],
      ["id", "uid=1000"],
      ["cat /etc/os-release", "Debian GNU/Linux 12"],
      ["uname -a", "Linux"],
      ["pwd", "/home/xcape"],
      ["ls /", "etc"],
      ["echo SINTH_TERMINAL_OK", "SINTH_TERMINAL_OK"],
      ["mkdir -p /tmp/sinth-test && touch /tmp/sinth-test/file && test -f /tmp/sinth-test/file && echo FS_OK", "FS_OK"],
      ["ip addr show lo", "127.0.0.1"],
      ["ps", "PID"],
      ["sudo -n true && echo SUDO_OK", "SUDO_OK"],
      ["dpkg --print-architecture", "i386"],
      ["apt --version", "apt"]
    ];
    for (const [cmd, expected] of commands) {
      await input.fill(cmd);
      await input.press("Enter");
      await expect(page.locator(".xterm-screen")).toContainText(expected, { timeout: 45000 });
    }
    expect(errors, "terminal runtime errors").toEqual([]);
  });
});
