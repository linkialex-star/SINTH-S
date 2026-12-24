const { test, expect } = require("@playwright/test");

const URL = process.env.WEBOS_URL || "https://linkialex-star.github.io/SINTH-S/webos/";

test.describe("Sinth WebOS browser regression", () => {
  test("desktop, app launchers, window controls and exposed apps", async ({ page }) => {
    test.setTimeout(120000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(URL + "?e2e=1", { waitUntil: "domcontentloaded", timeout: 90000 });
    await expect(page.locator("#sinthDesktop")).toBeVisible({ timeout: 30000 });
    await expect(page.locator("#menuBtn")).toBeVisible();
    await expect(page.locator("#splashConsole")).toBeAttached();

    await page.locator("#menuBtn").click();
    const menuApps = page.locator("#menuApps .menu-app[data-app]");
    const ids = await menuApps.evaluateAll(nodes => [...new Set(nodes.map(n => n.dataset.app))]);
    expect(ids.length).toBeGreaterThanOrEqual(19);
    await page.locator("#menuBtn").click(); // close menu before the launch loop

    // Launch every application exposed in the Start menu.
    for (const id of ids.filter(id => id !== "terminal")) {
      await page.locator("#menuBtn").click();
      await page.locator(`#menuApps [data-app="${id}"]`).click();
      const win = page.locator(`#winLayer .win[data-app="${id}"]`);
      await expect(win).toBeVisible({ timeout: 15000 });
      await expect(win.locator(".win-title")).toBeVisible();
      await expect(win.locator(".win-body")).not.toBeEmpty();
      if (id === "cinnamon") {
        await expect(win.locator(".sinth-linux-screen canvas")).toHaveCount(1);
        await expect(win.getByRole("button", { name: "Instalar Cinnamon real pelo APT" })).toBeVisible();
        await expect(win.getByRole("button", { name: "Iniciar Cinnamon" })).toBeVisible();
      }

      await win.getByRole("button", { name: "Minimizar" }).click();
      await expect(win).toHaveClass(/hidden/);
      await page.locator(`#panelTasks .task`).filter({ hasText: await win.locator(".win-title").innerText() }).first().click();
      await expect(win).toBeVisible();
      await win.getByRole("button", { name: "Maximizar" }).click();
      await expect(win).toHaveClass(/max/);
      await win.getByRole("button", { name: "Maximizar" }).click();
      await win.getByRole("button", { name: "Fechar" }).click();
      await expect(win).toHaveCount(0);
    }

    // Exercise all 22 optional apps from the application store as well.
    const storeApps = await page.evaluate(() => window.__SINTH_TEST__.storeApps.map(a => a.id));
    expect(storeApps.length).toBe(22);
    for (const id of storeApps) {
      await page.evaluate(id => window.__SINTH_TEST__.installStoreApp(id), id);
      await page.evaluate(id => window.__SINTH_TEST__.openApp(id), id);
      const win = page.locator(`#winLayer .win[data-app="${id}"]`);
      await expect(win).toBeVisible({ timeout: 15000 });
      await expect(win.locator(".win-body")).not.toBeEmpty();
      await win.getByRole("button", { name: "Fechar" }).click();
      await expect(win).toHaveCount(0);
    }

    // Start menu search and launch.
    await page.locator("#menuBtn").click();
    await page.locator("#menuSearch").fill("calculadora");
    await expect(page.locator("#menuApps .menu-app")).toHaveCount(1);
    await page.locator("#menuApps .menu-app").click();
    await expect(page.locator("#winLayer .win")).toBeVisible();

    // Control panel, quick settings, brightness and show-desktop behavior.
    await page.evaluate(() => window.__SINTH_TEST__.openApp("painel"));
    const control = page.locator('#winLayer .win[data-app="painel"]');
    await expect(control).toBeVisible();
    for (const label of ["Som","Rede","Bluetooth","Localização","Tela e brilho","Aplicativos"]) {
      await expect(control.getByText(label,{exact:true})).toBeVisible();
    }
    await page.locator("#trayQuick").click();
    await expect(page.locator("#quickPanel")).not.toHaveClass(/hidden/);
    await expect(page.locator("#quickCalendar .cal-grid")).toBeVisible();
    await page.locator("#quickBrightness").fill("85");
    await expect(page.locator("#quickBrightnessValue")).toHaveText("85%");
    await page.locator("#quickClose").click();
    await page.locator("#showDesktop").click();
    await expect(control).toHaveClass(/hidden/);
    await page.locator("#showDesktop").click();
    await expect(control).toBeVisible();

    // Clock/calendar and network tray.
    await page.locator("#trayClock").click();
    await expect(page.locator("#calendar")).not.toHaveClass(/hidden/);
    await page.locator("#trayClock").click();
    await page.locator("#trayNet").click();
    await expect(page.locator('#winLayer .win[data-app="rede"]')).toBeVisible();

    await page.evaluate(() => window.__SINTH_TEST__.openApp("loja"));
    const storeWin = page.locator('#winLayer .win[data-app="loja"]');
    await expect(storeWin).toBeVisible();
    for (const category of ["todas","internet","escritorio","desenvolvimento","graficos","multimedia","sistema","utilidades","produtividade","jogos"]) {
      await expect(storeWin.locator('[data-storecat="' + category + '"]')).toBeVisible();
    }
    await expect(storeWin.getByText("Mais usados no Linux")).toBeVisible();
    await storeWin.locator('[data-storecat="desenvolvimento"]').click();
    await expect(storeWin.getByText("Desenvolvimento", { exact: false }).first()).toBeVisible();
    await storeWin.locator('[data-storecat="todas"]').click();
    await storeWin.locator("#storeSearch").fill("tree");
    await expect(storeWin.locator('[data-pkginst="tree"]')).toBeVisible();
    await storeWin.locator("#storeSearch").fill("cinnamon-core");
    await expect(storeWin.locator('[data-pkginst="cinnamon-core"]')).toBeVisible();
    expect(errors, "browser runtime errors").toEqual([]);
  });

  test("terminal boots Debian and accepts common Linux commands", async ({ page }) => {
    test.setTimeout(900000);
    test.setTimeout(900000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(URL + "?e2e=1", { waitUntil: "domcontentloaded", timeout: 90000 });
    // The Debian VM must finish booting during mount, before the user opens Terminal.
    await expect.poll(async () => page.evaluate(() => window.__SINTH_TEST__?.state().booted), { timeout: 600000 }).toBe(true);
    await page.locator('#deskIcons [data-app="terminal"]').click();
    await expect(page.locator("#termStatus")).toContainText("Debian 13", { timeout: 30000 });
    // Commands run in the same guest that was started during system mount.
    const commands = [
      ["whoami", "xcape"],
      ["id", "uid=1000"],
      ["cat /etc/os-release", "Debian GNU/Linux 13"],
      ["uname -a", "Linux"],
      ["uname -m", "x86_64"],
      ["pwd", "/home/xcape"],
      ["ls -la /", "etc"],
      ["echo SINTH_TERMINAL_OK", "SINTH_TERMINAL_OK"],
      ["mkdir -p /tmp/sinth-test && touch /tmp/sinth-test/file && test -f /tmp/sinth-test/file && echo FS_OK", "FS_OK"],
      ["cp /tmp/sinth-test/file /tmp/sinth-test/copy && mv /tmp/sinth-test/copy /tmp/sinth-test/moved && test -f /tmp/sinth-test/moved && echo COPY_MOVE_OK", "COPY_MOVE_OK"],
      ["grep root /etc/passwd", "root:"],
      ["find /tmp/sinth-test -maxdepth 1 -type f", "file"],
      ["ip addr show lo", "127.0.0.1"],
      ["ps", "PID"],
      ["df -h /", "Filesystem"],
      ["free -h", "Mem:"],
      ["sudo -n true && echo SUDO_OK", "SUDO_OK"],
      ["dpkg --print-architecture", "amd64"],
      ["gcc --version", "gcc"],
      ["apt --version", "apt "]
    ];
    for (const [cmd, expected] of commands) {
      const output = await page.evaluate(async cmd => await window.__SINTH_TEST__.runCommand(cmd, 45000), cmd);
      expect(output, `command: ${cmd}`).toContain(expected);
    }
    const aptUpdate = await page.evaluate(async () => await window.__SINTH_TEST__.runCommand("sudo apt-get update", 180000));
    expect(aptUpdate, "apt-get update should fetch Debian package indexes").not.toMatch(/Could not resolve|Temporary failure|Failed to fetch|404 Not Found/);
    // Install a real Debian program through the graphical App Store, not by bypassing its UI.
    await page.evaluate(() => window.__SINTH_TEST__.openApp("loja"));
    const store = page.locator('#winLayer .win[data-app="loja"]');
    await expect(store).toBeVisible();
    await store.locator("#storeSearch").fill("tree");
    const installTree = store.locator('[data-pkginst="tree"]');
    await expect(installTree).toBeVisible();
    await installTree.click();
    await expect(store.getByText("tree instalado com sucesso.", { exact: false })).toBeVisible({ timeout: 240000 });
    const installed = await page.evaluate(async () => await window.__SINTH_TEST__.runCommand("dpkg-query -W -f='\${Status}' tree", 60000));
    expect(installed, "the Store must install the real Debian package").toContain("install ok installed");

    // Use the installed application in the Debian guest.
    const used = await page.evaluate(async () => await window.__SINTH_TEST__.runCommand("tree -L 1 /etc", 60000));
    expect(used, "the installed tree application must execute in Debian").toContain("/etc");

    // Add user data so the backup/restore validates more than just package names.
    await page.evaluate(() => window.__SINTH_TEST__.openApp("notas"));
    const notesWin = page.locator('#winLayer .win[data-app="notas"]');
    await notesWin.getByRole("button", { name: /Nota/ }).click();
    await notesWin.locator("textarea").first().fill("SESSION_RESTORE_SENTINEL");

    // Export the live session, including the actual Debian package list and user notes.
    const downloadPromise = page.waitForEvent("download");
    await page.evaluate(() => window.__SINTH_TEST__.exportSession());
    const download = await downloadPromise;
    const backupPath = await download.path();
    const backup = JSON.parse(require("fs").readFileSync(backupPath, "utf8"));
    expect(backup.formato).toBe("sinth-webos-sessao");
    expect(backup.versao).toBe(2);
    expect(backup.pacotesDebian).toContain("tree");
    expect(backup.arquivos?.type).toBe("dir");
    expect(backup.notas).toContain("SESSION_RESTORE_SENTINEL");
    await notesWin.getByRole("button", { name: "Fechar" }).click();
    await expect(notesWin).toHaveCount(0);

    // Remove the program and clear the note, proving the restore is doing real work.
    await page.evaluate(() => window.__SINTH_TEST__.openApp("loja"));
    const removeTree = store.locator('[data-pkgun="tree"]');
    await expect(removeTree).toBeVisible();
    await removeTree.click();
    await expect(store.getByText("tree removido com sucesso.", { exact: false })).toBeVisible({ timeout: 240000 });
    const removed = await page.evaluate(async () => await window.__SINTH_TEST__.runCommand("dpkg-query -W -f='\${Status}' tree 2>&1", 60000));
    expect(removed).not.toContain("install ok installed");
    await page.evaluate(() => localStorage.removeItem("sinthos-notes"));
    expect(await page.evaluate(() => localStorage.getItem("sinthos-notes"))).toBeNull();

    // Import the exact backup generated above. Accept the APT restore confirmation.
    page.on("dialog", dialog => dialog.accept());
    await page.evaluate(() => window.__SINTH_TEST__.importSession());
    await page.locator('input[type="file"][accept=".config,application/json"]').setInputFiles(backupPath);
    await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem("sinthos-notes") || "[]").includes("SESSION_RESTORE_SENTINEL")), { timeout: 30000 }).toBe(true);
    await page.evaluate(() => window.__SINTH_TEST__.openApp("notas"));
    const restoredNotes = page.locator('#winLayer .win[data-app="notas"] textarea').first();
    await expect(restoredNotes).toHaveValue("SESSION_RESTORE_SENTINEL");
    await expect.poll(async () => page.evaluate(async () => await window.__SINTH_TEST__.runCommand("dpkg-query -W -f='\${Status}' tree 2>&1", 60000)), { timeout: 300000, intervals: [5000, 10000, 15000] }).toContain("install ok installed");
    const helpOutput = await page.evaluate(async () => await window.__SINTH_TEST__.runCommand("help", 60000));
    expect(helpOutput, "Debian bash help command").toContain("Manual do Sinth WebOS");
    const manOutput = await page.evaluate(async () => await window.__SINTH_TEST__.runCommand("man apt", 60000));
    expect(manOutput, "Debian man command").toContain("sudo apt update");
    expect(errors, "terminal runtime errors").toEqual([]);
  });
});


test("responsive layout: phone, tablet portrait/landscape and desktop", async ({ page }) => {
  test.setTimeout(120000);
  // The responsive test exercises the WebOS shell independently from the large Debian image download.
  await page.route("**/payload/**", route => route.abort());
  const sizes = [
    { name: "phone-small", width: 320, height: 740 },
    { name: "phone", width: 390, height: 844 },
    { name: "tablet-portrait", width: 768, height: 1024 },
    { name: "tablet-landscape", width: 1024, height: 768 },
    { name: "desktop", width: 1366, height: 768 }
  ];

  await page.goto(URL + "?e2e=1&responsive=1", { waitUntil: "domcontentloaded", timeout: 90000 });
  await expect(page.locator("#sinthDesktop")).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!window.__SINTH_TEST__)).toBe(true);

  for (const size of sizes) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.waitForTimeout(150);
    const metrics = await page.evaluate(() => ({
      viewport: { width: innerWidth, height: innerHeight },
      document: { width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight },
      panel: (() => { const r = document.querySelector("#panel").getBoundingClientRect(); return { left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:r.height }; })()
    }));
    expect(metrics.document.width, size.name + ": no horizontal page overflow").toBeLessThanOrEqual(size.width);
    expect(metrics.panel.left, size.name + ": taskbar starts inside viewport").toBeGreaterThanOrEqual(0);
    expect(metrics.panel.right, size.name + ": taskbar ends inside viewport").toBeLessThanOrEqual(size.width + 1);
    expect(metrics.panel.bottom, size.name + ": taskbar stays at bottom").toBeLessThanOrEqual(size.height + 1);

    await page.locator("#menuBtn").click();
    const menuRect = await page.locator("#mainMenu").evaluate(el => { const r=el.getBoundingClientRect(); return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}; });
    expect(menuRect.left, size.name + ": start menu left bound").toBeGreaterThanOrEqual(0);
    expect(menuRect.right, size.name + ": start menu right bound").toBeLessThanOrEqual(size.width + 1);
    expect(menuRect.top, size.name + ": start menu top bound").toBeGreaterThanOrEqual(0);
    expect(menuRect.bottom, size.name + ": start menu above taskbar").toBeLessThanOrEqual(size.height + 1);
    await page.locator("#menuBtn").click();

    await page.evaluate(() => window.__SINTH_TEST__.openApp("painel"));
    const win = page.locator('#winLayer .win[data-app="painel"]');
    await expect(win).toBeVisible();
    const winRect = await win.evaluate(el => { const r=el.getBoundingClientRect(); return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}; });
    expect(winRect.left, size.name + ": window left bound").toBeGreaterThanOrEqual(-1);
    expect(winRect.right, size.name + ": window right bound").toBeLessThanOrEqual(size.width + 1);
    expect(winRect.top, size.name + ": window top bound").toBeGreaterThanOrEqual(-1);
    expect(winRect.bottom, size.name + ": window stays above taskbar").toBeLessThanOrEqual(size.height - metrics.panel.height + 1);

    await page.locator("#trayQuick").click();
    const quickRect = await page.locator("#quickPanel").evaluate(el => { const r=el.getBoundingClientRect(); return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}; });
    expect(quickRect.left, size.name + ": quick panel left bound").toBeGreaterThanOrEqual(0);
    expect(quickRect.right, size.name + ": quick panel right bound").toBeLessThanOrEqual(size.width + 1);
    expect(quickRect.top, size.name + ": quick panel top bound").toBeGreaterThanOrEqual(0);
    expect(quickRect.bottom, size.name + ": quick panel above taskbar").toBeLessThanOrEqual(size.height + 1);
    await page.locator("#quickClose").click();
    await win.getByRole("button", { name: "Fechar" }).click();
  }
});
