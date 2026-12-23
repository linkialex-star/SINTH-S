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

  /* ---------- service worker: SÓ cache (nunca caminho crítico) ----------
     Correção 2026-12-23: o apt dependia do SW controlar a página; no
     celular ele pode demorar/não controlar, e o pedido do guest caía no
     404 do GitHub Pages. Agora o repositório é servido pela própria
     página (installRepoRelay abaixo) e o SW só acelera o cache. */
  function ensureSW() {
    if (!("serviceWorker" in navigator)) return Promise.resolve(false);
    return navigator.serviceWorker.register("sw.js?v=20261223-3", { updateViaCache: "none" })
      .then(function () { return true; })
      .catch(function () { return false; });
  }

  /* ---------- repositório de pacotes servido pela página ----------
     O guest pede http(s)://dl-cdn.alpinelinux.org/sinth/main/x86/<arq>;
     o relay de rede do v86 transforma em fetch("repo-proxy?url=...").
     Interceptamos esse fetch aqui e respondemos com os .apk reais de
     repo-data/ — sem depender de service worker. */
  var repoCache = {};
  function installRepoRelay() {
    if (window.__sinthRepoRelay) return;
    window.__sinthRepoRelay = true;
    var origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      var marker = "repo-proxy?url=";
      var at = url.indexOf(marker);
      if (at < 0) return origFetch(input, init);
      var target = decodeURIComponent(url.slice(at + marker.length));
      var m = target.match(/dl-cdn\.alpinelinux\.org\/sinth\/main\/x86\/([^/?#]+)$/);
      if (!m) {
        /* rede online do guest: direto; CORS pode barrar conforme o site */
        return origFetch(target, init).catch(function () {
          return origFetch("https://api.codetabs.com/v1/proxy/?quest=" +
            encodeURIComponent(target), init);
        });
      }
      var file = m[1];
      if (!repoCache[file]) {
        repoCache[file] = origFetch("repo-data/" + file + ".b64.txt")
          .then(function (r) {
            if (!r.ok) throw new Error("repo HTTP " + r.status);
            return r.text();
          })
          .then(function (t) { return b64ToBuffer(t.trim()); });
      }
      return repoCache[file].then(function (buf) {
        return new Response(buf.slice(0), {
          status: 200,
          headers: { "Content-Type": "application/octet-stream" }
        });
      }).catch(function (err) {
        delete repoCache[file];
        return new Response("repo error: " + err.message, { status: 502 });
      });
    };
  }

  /* ---------- RAM adaptativa: celular recebe menos, desktop mais ---------- */
  function guestRamMB() {
    var dm = navigator.deviceMemory || 0; /* GB, Chrome/Android */
    var mobile = /Android|iPhone|iPad/i.test(navigator.userAgent || "");
    if (dm && dm <= 2) return 256;
    if (mobile) return dm && dm <= 4 ? 320 : 384;
    return 512;
  }

  /* ---------- payload em chunks base64 (kernel + initramfs) ---------- */
  function b64ToBuffer(b64) {
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }
  function loadPart(manifest, key, label, from, to) {
    /* 3 chunks por vez, decodificando cada um direto no buffer final:
       nao segura 28 MB de texto base64 nem abre 20 conexoes no celular. */
    var part = manifest[key];
    var out = new Uint8Array(part.size);
    var done = 0, next = 0, offset = 0;
    var offsets = part.chunks.map(function () { return 0; });
    return new Promise(function (resolve, reject) {
      function worker() {
        if (next >= part.chunks.length) return Promise.resolve();
        var i = next++, fn = part.chunks[i];
        return fetch("payload/" + fn).then(function (r) {
          if (!r.ok) throw new Error("chunk " + fn + " HTTP " + r.status);
          return r.text();
        }).then(function (t) {
          var bin = atob(t.trim());
          offsets[i] = bin.length;
          var pos = 0;
          for (var j = 0; j < i; j++) pos += offsets[j];
          /* chunks fora de ordem: guarda e monta no fim se preciso */
          if (pos + bin.length <= out.length && offsets.slice(0, i).every(function (v) { return v > 0; })) {
            for (var k = 0; k < bin.length; k++) out[pos + k] = bin.charCodeAt(k);
          } else {
            part._pending = part._pending || {};
            part._pending[i] = bin;
          }
          done++;
          progress(from + (to - from) * done / part.chunks.length,
            label + " (" + done + "/" + part.chunks.length + ")");
          return worker();
        });
      }
      Promise.all([worker(), worker(), worker()]).then(function () {
        if (part._pending) {
          var pos = 0;
          for (var i = 0; i < part.chunks.length; i++) {
            var bin = part._pending[i];
            if (bin) for (var k = 0; k < bin.length; k++) out[pos + k] = bin.charCodeAt(k);
            pos += offsets[i];
          }
          delete part._pending;
        }
        resolve(out.buffer);
      }, reject);
    });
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
    installRepoRelay();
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
        memory_size: guestRamMB() * 1024 * 1024,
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
            setStatus("Sinth OS 1.0 · kernel Linux 7.3 · " + guestRamMB() + " MB RAM · xcape@sinth");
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
