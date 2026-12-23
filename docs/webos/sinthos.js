/* Sinth OS — Linux real no navegador (kernel 7.3 + distro Sinth, base Alpine).
   Emulador v86 (x86 -> WebAssembly). Nada aqui é terminal simulado:
   o que você digita vai para a serial de um kernel Linux de verdade. */
(function () {
  "use strict";
  var V86_BASE = "https://cdn.jsdelivr.net/npm/v86@0.5.494/build/";
  var BIOS_BASE = "https://cdn.jsdelivr.net/gh/copy/v86@master/bios/";
  var desktop = document.getElementById("sinthDesktop");
  var win = document.getElementById("termWin");
  var bar = document.getElementById("winBar");
  var termEl = document.getElementById("xterm");
  var bootEl = document.getElementById("bootOverlay");
  var bootMsg = document.getElementById("bootMsg");
  var bootBar = document.getElementById("bootBarFill");
  var statusEl = document.getElementById("termStatus");
  var emulator = null, term = null, fit = null, booted = false, booting = false;

  function setStatus(t) { if (statusEl) statusEl.textContent = t; }
  function progress(pct, msg) {
    if (bootBar) bootBar.style.width = Math.round(pct) + "%";
    if (bootMsg && msg) bootMsg.textContent = msg;
  }

  /* ---------- service worker: cache do payload + repositório local ---------- */
  function ensureSW() {
    if (!("serviceWorker" in navigator)) return Promise.resolve(false);
    return navigator.serviceWorker.register("sw.js").then(function () {
      if (navigator.serviceWorker.controller) return true;
      return new Promise(function (resolve) {
        var done = false;
        navigator.serviceWorker.addEventListener("controllerchange", function () {
          if (!done) { done = true; resolve(true); }
        });
        setTimeout(function () { if (!done) { done = true; resolve(!!navigator.serviceWorker.controller); } }, 2500);
      });
    }).catch(function () { return false; });
  }

  /* ---------- payload em chunks base64 (kernel + initramfs) ---------- */
  function b64ToBuffer(b64) {
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }
  function loadPart(manifest, key, label, from, to) {
    var part = manifest[key], texts = new Array(part.chunks.length), done = 0;
    return Promise.all(part.chunks.map(function (fn, i) {
      return fetch("payload/" + fn).then(function (r) {
        if (!r.ok) throw new Error("chunk " + fn + " HTTP " + r.status);
        return r.text();
      }).then(function (t) {
        texts[i] = t; done++;
        progress(from + (to - from) * done / part.chunks.length,
          label + " (" + done + "/" + part.chunks.length + ")");
      });
    })).then(function () { return b64ToBuffer(texts.join("")); });
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src; s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  function makeTerm() {
    term = new window.Terminal({
      cursorBlink: true, fontSize: 14, lineHeight: 1.25,
      fontFamily: '"Ubuntu Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      theme: { background: "#101310", foreground: "#e8e8e3", cursor: "#92b372",
               selectionBackground: "rgba(146,179,114,.35)" },
      scrollback: 5000, allowProposedApi: true
    });
    fit = new window.FitAddon.FitAddon();
    term.loadAddon(fit);
    term.open(termEl);
    fit.fit();
    term.onData(function (data) {
      if (emulator) emulator.serial0_send(data);
    });
    /* Ctrl+Shift+C/V copiam/colam; Ctrl+C sozinho é SIGINT, como no Linux */
    term.attachCustomKeyEventHandler(function (e) {
      if (e.type !== "keydown") return true;
      if (e.ctrlKey && e.shiftKey && (e.key === "C" || e.key === "c")) {
        var sel = term.getSelection();
        if (sel && navigator.clipboard) navigator.clipboard.writeText(sel);
        return false;
      }
      if (e.ctrlKey && e.shiftKey && (e.key === "V" || e.key === "v")) {
        if (navigator.clipboard) navigator.clipboard.readText().then(function (t) {
          if (t && emulator) emulator.serial0_send(t);
        });
        return false;
      }
      return true;
    });
    new ResizeObserver(function () { try { fit.fit(); } catch (e) {} }).observe(termEl);
  }

  function boot() {
    if (booted || booting) return;
    booting = true;
    bootEl.classList.remove("done");
    progress(2, "Preparando o Sinth OS…");
    ensureSW().then(function () {
      progress(5, "Baixando o emulador…");
      return Promise.all([
        loadScript(V86_BASE + "libv86.js"),
        fetch("payload/manifest.json").then(function (r) { return r.json(); })
      ]);
    }).then(function (res) {
      var manifest = res[1];
      return loadPart(manifest, "kernel", "Baixando o kernel Linux 7.3", 8, 38)
        .then(function (kernel) {
          return loadPart(manifest, "initramfs", "Baixando o Sinth OS", 38, 92)
            .then(function (initramfs) { return { kernel: kernel, initramfs: initramfs }; });
        });
    }).then(function (img) {
      progress(95, "Ligando a máquina…");
      if (!term) makeTerm();
      emulator = new window.V86({
        wasm_path: V86_BASE + "v86.wasm",
        memory_size: 512 * 1024 * 1024,
        vga_memory_size: 8 * 1024 * 1024,
        bios: { url: BIOS_BASE + "seabios.bin" },
        vga_bios: { url: BIOS_BASE + "vgabios.bin" },
        bzimage: { buffer: img.kernel },
        initrd: { buffer: img.initramfs },
        cmdline: "console=tty0 console=ttyS0,115200 rdinit=/init",
        net_device: { type: "ne2k", relay_url: "fetch",
                      cors_proxy: "repo-proxy?url=" },
        autostart: true
      });
      var buf = "";
      emulator.add_listener("serial0-output-byte", function (b) {
        var ch = String.fromCharCode(b);
        term.write(ch);
        if (!booted) {
          buf += ch;
          if (buf.indexOf("SINTH-OS-BOOT-OK") >= 0) {
            booted = true; booting = false;
            progress(100, "Sinth OS no ar.");
            setTimeout(function () { bootEl.classList.add("done"); }, 350);
            setStatus("Sinth OS 1.0 · kernel Linux 7.3 · xcape@sinth");
            term.focus();
          }
        }
      });
      emulator.add_listener("emulator-ready", function () {
        progress(97, "Boot do kernel Linux… (pode levar alguns segundos)");
      });
    }).catch(function (err) {
      booting = false;
      progress(0, "Falha ao baixar o sistema: " + err.message + " — toque no Terminal para tentar de novo.");
      setStatus("Erro de download — toque no Terminal para tentar de novo");
    });
  }

  /* ---------- janela: foco, arrastar, minimizar/maximizar/fechar ---------- */
  function focusWin() {
    win.classList.remove("hidden");
    win.classList.add("focused");
    document.getElementById("dockTerminal").classList.add("running");
    if (term) setTimeout(function () { term.focus(); }, 30);
  }
  function openTerminal() { focusWin(); boot(); }
  document.getElementById("deskTerminal").addEventListener("click", openTerminal);
  document.getElementById("dockTerminal").addEventListener("click", openTerminal);
  document.getElementById("winClose").addEventListener("click", function () {
    win.classList.add("hidden");
    document.getElementById("dockTerminal").classList.remove("running");
  });
  document.getElementById("winMin").addEventListener("click", function () {
    win.classList.add("hidden");
  });
  document.getElementById("winMax").addEventListener("click", function () {
    win.classList.toggle("max");
    setTimeout(function () { if (fit) fit.fit(); }, 280);
  });
  win.addEventListener("pointerdown", function () { win.classList.add("focused"); });
  desktop.addEventListener("pointerdown", function (e) {
    if (!win.contains(e.target)) win.classList.remove("focused");
  });
  var drag = null;
  bar.addEventListener("pointerdown", function (e) {
    if (e.target.closest(".win-btns") || win.classList.contains("max")) return;
    var r = win.getBoundingClientRect(), d = desktop.getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, d: d };
    win.style.transform = "none";
    win.style.left = (r.left - d.left) + "px";
    win.style.top = (r.top - d.top) + "px";
    bar.setPointerCapture(e.pointerId);
  });
  bar.addEventListener("pointermove", function (e) {
    if (!drag) return;
    var x = e.clientX - drag.d.left - drag.dx;
    var y = Math.max(0, e.clientY - drag.d.top - drag.dy);
    win.style.left = x + "px"; win.style.top = y + "px";
  });
  bar.addEventListener("pointerup", function () { drag = null; });

  /* ---------- atalhos padrão Linux (janela focada captura) ---------- */
  document.addEventListener("keydown", function (e) {
    var inDesktop = desktop.contains(document.activeElement) ||
                    win.classList.contains("focused");
    if (e.ctrlKey && e.altKey && (e.key === "t" || e.key === "T")) {
      e.preventDefault(); openTerminal(); return;
    }
    if (!inDesktop) return;
    if (e.altKey && e.key === "Tab") {
      e.preventDefault();
      if (win.classList.contains("hidden")) focusWin();
      else win.classList.add("hidden");
      return;
    }
    if (e.key === "Meta" || e.key === "Super") {
      e.preventDefault(); openTerminal(); return;
    }
    if (e.altKey && e.key === "F4") {
      e.preventDefault(); win.classList.add("hidden"); return;
    }
    if (e.altKey && e.key === "F10") {
      e.preventDefault(); win.classList.toggle("max");
      setTimeout(function () { if (fit) fit.fit(); }, 280);
    }
  }, true);
})();
