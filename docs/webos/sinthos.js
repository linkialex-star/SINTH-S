/* Sinth WebOS — desktop minimalista e futurista em aero glass (preto,
   branco, azul claro e cinza), em programação web,
   com Linux de verdade dentro: kernel 7.3 bootando em emulador x86 (v86/
   WebAssembly), distro Sinth OS leve estilo Termux sobre base Alpine.
   Nada aqui é shell simulado: o Terminal fala com a serial do kernel.
   O painel é só do sistema — sem barra para outros projetos. */
(function () {
  "use strict";
  var V86_BASE = "https://cdn.jsdelivr.net/npm/v86@0.5.494/build/";
  var BIOS_BASE = "https://cdn.jsdelivr.net/gh/copy/v86@master/bios/";
  var desktop = document.getElementById("sinthDesktop");
  var winLayer = document.getElementById("winLayer");
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------- configurações e arquivos (guardados no navegador) ---------- */
  var settings = { wallpaper: "wp-espaco", ram: "auto", installed: [], pkgInstalled: [], browser: "firefox" };
  try { Object.assign(settings, JSON.parse(localStorage.getItem("sinthos-settings") || "{}")); } catch (e) {}
  /* identidade nova: papéis antigos (verde/roxo) viram o espaço */
  if (["wp-espaco", "wp-azul", "wp-grafite", "wp-gelo"].indexOf(settings.wallpaper) < 0)
    settings.wallpaper = "wp-espaco";
  function saveSettings() { try { localStorage.setItem("sinthos-settings", JSON.stringify(settings)); } catch (e) {} }
  desktop.className = "desktop " + settings.wallpaper;

  var FS_KEY = "sinthos-fs-v1";
  var fsRoot;
  try { fsRoot = JSON.parse(localStorage.getItem(FS_KEY)); } catch (e) {}
  if (!fsRoot || fsRoot.type !== "dir") {
    fsRoot = { name: "xcape", type: "dir", children: [
      { name: "Documentos", type: "dir", children: [
        { name: "boas-vindas.txt", type: "file", content: "Bem-vindo ao Sinth WebOS.\n\nEste é um desktop minimalista e futurista rodando no navegador.\nBotão direito no desktop (ou pressionar e segurar no toque)\nabre o menu de contexto.\nO Terminal boota um kernel Linux de verdade: experimente\n\n  neofetch\n  sudo apt update\n  pkg install tree\n\nOs arquivos daqui ficam guardados neste navegador.\n" }
      ] },
      { name: "Notas", type: "dir", children: [] },
      { name: "leia-me.txt", type: "file", content: "Sinth OS 1.0 (WebOS Edition)\nKernel Linux 7.3 · distro leve estilo Termux\nUsuário: xcape\n" }
    ] };
    saveFs();
  }
  function saveFs() { try { localStorage.setItem(FS_KEY, JSON.stringify(fsRoot)); } catch (e) {} }

  /* ---------- hardware do PC, dentro do que o navegador expõe ---------- */
  function hw() {
    var dm = navigator.deviceMemory || 0;
    var mobile = /Android|iPhone|iPad/i.test(navigator.userAgent || "");
    return {
      mobile: mobile,
      cores: navigator.hardwareConcurrency || 0,
      deviceMemoryGB: dm,
      touch: ("ontouchstart" in window) || navigator.maxTouchPoints > 0,
      screen: screen.width + "×" + screen.height + " @" + (window.devicePixelRatio || 1) + "x",
      online: navigator.onLine,
      wasm: typeof WebAssembly !== "undefined",
      fullscreen: !!document.documentElement.requestFullscreen
    };
  }
  function guestRamMB() {
    if (settings.ram !== "auto") return parseInt(settings.ram, 10);
    var h = hw();
    if (h.deviceMemoryGB && h.deviceMemoryGB <= 2) return 256;
    if (h.mobile) return h.deviceMemoryGB && h.deviceMemoryGB <= 4 ? 320 : 384;
    if (h.deviceMemoryGB >= 8 && h.cores >= 8) return 768;
    return 512;
  }

  /* ---------- programas ---------- */
  var APPS = [
    { id: "terminal", name: "Terminal", icon: "&gt;_", desc: "Kernel Linux real", w: 860, h: 540, desk: true, pin: true },
    { id: "firefox", name: "Firefox", icon: "🦊", desc: "Navegador padrão do sistema", w: 920, h: 600, desk: true, pin: true },
    { id: "loja", name: "Loja de Apps", icon: "🛍️", desc: "Instalar apps e pacotes reais", w: 820, h: 580, desk: true, pin: true },
    { id: "remoto", name: "Área de Trabalho Remota", icon: "🖥️", desc: "Conectar via VNC (noVNC)", w: 900, h: 620, desk: true, pin: false },
    { id: "dispositivos", name: "USB e Arquivos", icon: "🔌", desc: "Reconhecer USB e abrir arquivos do aparelho", w: 760, h: 560, desk: true, pin: false },
    { id: "gerenciador", name: "Gerenciador do Sistema", icon: "📊", desc: "Uso de recursos e hardware", w: 780, h: 580, desk: true, pin: true },
    { id: "arquivos", name: "Arquivos", icon: "🗂️", desc: "Pastas e documentos", w: 760, h: 500, desk: true, pin: true },
    { id: "editor", name: "Editor de Texto", icon: "📝", desc: "Escrever e salvar", w: 720, h: 520, desk: true, pin: false },
    { id: "calculadora", name: "Calculadora", icon: "🧮", desc: "Contas rápidas", w: 360, h: 520, desk: false, pin: false },
    { id: "configuracoes", name: "Configurações", icon: "⚙️", desc: "Papel de parede, memória, tela", w: 720, h: 560, desk: true, pin: true },
    { id: "sobre", name: "Sobre o Sistema", icon: "💻", desc: "Kernel, hardware e limites", w: 680, h: 560, desk: true, pin: false }
  ];
  function appById(id) { return APPS.filter(function (a) { return a.id === id; })[0]; }

  /* ---------- gerenciador de janelas ---------- */
  var wins = {};       /* id -> {root, task, app} */
  var zTop = 10, cascade = 0, focusedId = null;
  function focusWin(id) {
    focusedId = id;
    Object.keys(wins).forEach(function (k) {
      wins[k].root.classList.toggle("focused", k === id);
      wins[k].task.classList.toggle("active", k === id && !wins[k].root.classList.contains("hidden"));
    });
    if (wins[id]) wins[id].root.style.zIndex = ++zTop;
  }
  function refreshPins() {
    document.querySelectorAll(".pin").forEach(function (p) {
      p.classList.toggle("running", !!wins[p.dataset.app]);
    });
  }
  function openApp(id, opts) {
    opts = opts || {};
    var app = appById(id);
    if (wins[id]) {
      wins[id].root.classList.remove("hidden");
      wins[id].task.classList.remove("hidden");
      focusWin(id);
      if (wins[id].onShow) wins[id].onShow(opts);
      return wins[id];
    }
    var layerW = winLayer.clientWidth, layerH = winLayer.clientHeight;
    var w = Math.min(app.w, layerW - 12), h = Math.min(app.h, layerH - 12);
    if (layerW < 640) { w = layerW - 8; h = layerH - 8; }
    var root = el("div", "win");
    root.style.width = w + "px"; root.style.height = h + "px";
    root.style.left = Math.max(4, (layerW - w) / 2 + (cascade % 5) * 28 - 56) + "px";
    root.style.top = Math.max(4, (layerH - h) / 2 + (cascade % 5) * 22 - 44) + "px";
    cascade++;
    var bar = el("div", "win-bar");
    bar.innerHTML = '<span class="win-ico">' + app.icon + '</span>' +
      '<span class="win-title">' + esc(opts.title || app.name) + "</span>";
    var btns = el("span", "win-btns");
    var bMin = el("button", "", "−"); bMin.title = "Minimizar"; bMin.setAttribute("aria-label", "Minimizar");
    var bMax = el("button", "", "▢"); bMax.title = "Maximizar"; bMax.setAttribute("aria-label", "Maximizar");
    var bClose = el("button", "close", "✕"); bClose.title = "Fechar"; bClose.setAttribute("aria-label", "Fechar");
    btns.append(bMin, bMax, bClose); bar.appendChild(btns);
    var body = el("div", "win-body");
    var grip = el("div", "resize-handle");
    root.append(bar, body, grip);
    winLayer.appendChild(root);

    var task = el("button", "task", app.icon + "<span>" + esc(app.name) + "</span>");
    task.type = "button";
    $("panelTasks").appendChild(task);
    var rec = { root: root, task: task, app: app, bar: bar, body: body };
    wins[id] = rec;

    task.addEventListener("click", function () {
      if (root.classList.contains("hidden")) { root.classList.remove("hidden"); focusWin(id); }
      else if (focusedId === id) { root.classList.add("hidden"); task.classList.remove("active"); }
      else focusWin(id);
      if (rec.onShow && !root.classList.contains("hidden")) rec.onShow({});
    });
    bMin.addEventListener("click", function () {
      root.classList.add("hidden"); task.classList.remove("active");
    });
    function toggleMax() {
      root.classList.toggle("max");
      setTimeout(function () { if (rec.onResize) rec.onResize(); }, 60);
    }
    bMax.addEventListener("click", toggleMax);
    bar.addEventListener("dblclick", function (e) { if (!e.target.closest(".win-btns")) toggleMax(); });
    bClose.addEventListener("click", function () { closeApp(id); });
    root.addEventListener("pointerdown", function () { focusWin(id); }, true);

    /* arrastar pela barra de título */
    var drag = null;
    bar.addEventListener("pointerdown", function (e) {
      if (e.target.closest(".win-btns") || root.classList.contains("max")) return;
      drag = { dx: e.clientX - root.offsetLeft, dy: e.clientY - root.offsetTop };
      bar.setPointerCapture(e.pointerId);
    });
    bar.addEventListener("pointermove", function (e) {
      if (!drag) return;
      var x = Math.min(Math.max(e.clientX - drag.dx, -root.offsetWidth + 90), winLayer.clientWidth - 60);
      var y = Math.min(Math.max(e.clientY - drag.dy, 0), winLayer.clientHeight - 38);
      root.style.left = x + "px"; root.style.top = y + "px";
    });
    bar.addEventListener("pointerup", function () { drag = null; });

    /* redimensionar pelo canto */
    var rez = null;
    grip.addEventListener("pointerdown", function (e) {
      if (root.classList.contains("max")) return;
      rez = { x: e.clientX, y: e.clientY, w: root.offsetWidth, h: root.offsetHeight };
      grip.setPointerCapture(e.pointerId); e.stopPropagation();
    });
    grip.addEventListener("pointermove", function (e) {
      if (!rez) return;
      root.style.width = Math.max(280, rez.w + e.clientX - rez.x) + "px";
      root.style.height = Math.max(200, rez.h + e.clientY - rez.y) + "px";
      if (rec.onResize) rec.onResize();
    });
    grip.addEventListener("pointerup", function () { rez = null; });

    BUILDERS[id](rec, opts);
    focusWin(id); refreshPins();
    if (rec.onShow) rec.onShow(opts);
    return rec;
  }
  function closeApp(id) {
    var rec = wins[id];
    if (!rec) return;
    if (id === "terminal" && emulator) {
      /* fechar a janela não mata o kernel: a sessão segue viva e reabre
         do mesmo ponto (declarado em Sobre o Sistema). */
      rec.root.classList.add("hidden");
      rec.task.classList.add("hidden");
      rec.task.classList.remove("active");
      return;
    }
    if (rec.onClose) rec.onClose();
    rec.root.remove(); rec.task.remove();
    delete wins[id];
    var rest = Object.keys(wins).filter(function (k) { return !wins[k].root.classList.contains("hidden"); });
    if (rest.length) focusWin(rest[rest.length - 1]); else focusedId = null;
    refreshPins();
  }

  /* ---------- kernel Linux real (Sinth OS) ---------- */
  var emulator = null, term = null, fit = null, booted = false, booting = false;
  var bootEl, bootMsg, bootBar, statusEl, termEl;
  function setStatus(t) { if (statusEl) statusEl.textContent = t; }
  var splash = $("bootSplash");
  function splashProgress(pct, msg) {
    var fill = $("splashBarFill"), m = $("splashMsg"), p = $("splashPct");
    if (fill) fill.style.width = Math.round(pct) + "%";
    if (m && msg) m.textContent = msg;
    if (p) p.textContent = Math.round(pct) + "%";
  }
  function showSplash(msg) {
    if (!splash) return;
    splash.classList.remove("done");
    /* reinicia a animação de abertura (planeta, metálico, WebOS surgindo) */
    var stage = splash.querySelector(".splash-stage");
    if (stage) { stage.style.animation = "none"; void stage.offsetWidth; stage.style.animation = ""; }
    splashProgress(2, msg || "Carregando o sistema…");
  }
  function hideSplash() { if (splash) splash.classList.add("done"); }
  function progress(pct, msg) {
    if (bootBar) bootBar.style.width = Math.round(pct) + "%";
    if (bootMsg && msg) bootMsg.textContent = msg;
    splashProgress(pct, msg);
  }
  function ensureSW() {
    if (!("serviceWorker" in navigator)) return Promise.resolve(false);
    return navigator.serviceWorker.register("sw.js?v=20261223-9", { updateViaCache: "none" })
      .then(function () { return true; }).catch(function () { return false; });
  }
  /* repositório de pacotes servido pela própria página (nunca só pelo SW:
     foi essa a causa do apt falhar no celular) */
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
        return origFetch(target, init).catch(function () {
          return origFetch("https://api.codetabs.com/v1/proxy/?quest=" +
            encodeURIComponent(target), init);
        });
      }
      var file = m[1];
      if (!repoCache[file]) {
        repoCache[file] = origFetch("repo-data/" + file + ".b64.txt")
          .then(function (r) { if (!r.ok) throw new Error("repo HTTP " + r.status); return r.text(); })
          .then(function (t) { return b64ToBuffer(t.trim()); });
      }
      return repoCache[file].then(function (buf) {
        return new Response(buf.slice(0), { status: 200, headers: { "Content-Type": "application/octet-stream" } });
      }).catch(function (err) {
        delete repoCache[file];
        return new Response("repo error: " + err.message, { status: 502 });
      });
    };
  }
  function b64ToBuffer(b64) {
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }
  function loadPart(manifest, key, label, from, to) {
    var part = manifest[key];
    var out = new Uint8Array(part.size);
    var done = 0, next = 0, offsets = part.chunks.map(function () { return 0; });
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
          part._pending = part._pending || {};
          part._pending[i] = bin;
          done++;
          progress(from + (to - from) * done / part.chunks.length,
            label + " (" + done + "/" + part.chunks.length + ")");
          return worker();
        });
      }
      Promise.all([worker(), worker(), worker()]).then(function () {
        var pos = 0;
        for (var i = 0; i < part.chunks.length; i++) {
          var bin = part._pending && part._pending[i];
          if (bin) for (var k = 0; k < bin.length; k++) out[pos + k] = bin.charCodeAt(k);
          pos += offsets[i];
        }
        delete part._pending;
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
      theme: { background: "#030812", foreground: "#eaf4ff", cursor: "#7ec8ff",
               selectionBackground: "rgba(126,200,255,.35)" },
      scrollback: 5000, allowProposedApi: true
    });
    fit = new window.FitAddon.FitAddon();
    term.loadAddon(fit);
    term.open(termEl);
    fit.fit();
    term.onData(function (data) { if (emulator) emulator.serial0_send(data); });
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
    if (!hw().wasm) {
      progress(0, "Este navegador não tem WebAssembly — o kernel não consegue bootar aqui.");
      setStatus("Sem WebAssembly neste navegador");
      return;
    }
    booting = true;
    showSplash("Ligando o Sinth OS…");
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
      var h = hw();
      emulator = new window.V86({
        wasm_path: V86_BASE + "v86.wasm",
        memory_size: guestRamMB() * 1024 * 1024,
        vga_memory_size: (h.mobile ? 8 : 16) * 1024 * 1024,
        bios: { url: BIOS_BASE + "seabios.bin" },
        vga_bios: { url: BIOS_BASE + "vgabios.bin" },
        bzimage: { buffer: img.kernel },
        initrd: { buffer: img.initramfs },
        cmdline: "console=tty0 console=ttyS0,115200 rdinit=/init",
        net_device: { type: "ne2k", relay_url: "fetch", cors_proxy: "repo-proxy?url=" },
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
            setTimeout(function () { bootEl.classList.add("done"); hideSplash(); }, 550);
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
      progress(0, "Falha ao baixar o sistema: " + ((err && err.message) || err || "rede indisponível") + " — toque para fechar e reabra o Terminal.");
      if (splash) splash.onclick = function () { hideSplash(); splash.onclick = null; };
      setTimeout(hideSplash, 3500);
      setStatus("Erro de download — reabra o Terminal");
    });
  }

  function buildTerminal(rec) {
    var wrap = el("div", "app");
    var termBox = el("div", "term");
    termEl = el("div"); termEl.id = "xterm";
    termEl.setAttribute("aria-label", "Terminal do Sinth OS");
    bootEl = el("div", "boot-overlay");
    bootEl.innerHTML = '<div class="boot-logo" aria-hidden="true">&gt;_</div>' +
      '<p id="bootMsg">Ligando o Sinth OS…</p>' +
      '<div class="boot-bar"><div id="bootBarFill"></div></div>' +
      '<p class="boot-note">Primeira vez baixa o sistema (~22 MB) e guarda em cache. O boot do kernel leva alguns segundos.</p>';
    termBox.append(termEl, bootEl);
    wrap.appendChild(termBox);
    bootMsg = bootEl.querySelector("#bootMsg");
    bootBar = bootEl.querySelector("#bootBarFill");

    /* teclas extras para toque: o teclado do celular não tem Ctrl/Tab/setas */
    if (hw().touch) {
      var keys = el("div", "term-keys");
      var ctrlOn = false;
      [["Esc", "\x1b"], ["Tab", "\t"], ["Ctrl", null], ["↑", "\x1b[A"], ["↓", "\x1b[B"],
       ["←", "\x1b[D"], ["→", "\x1b[C"], ["|", "|"], ["~", "~"], ["/", "/"], ["-", "-"]]
      .forEach(function (k) {
        var b = el("button", "", esc(k[0])); b.type = "button";
        b.addEventListener("click", function () {
          if (k[0] === "Ctrl") { ctrlOn = !ctrlOn; b.classList.toggle("on", ctrlOn); return; }
          if (!emulator) return;
          var data = k[1];
          if (ctrlOn && data.length === 1) {
            data = String.fromCharCode(data.toUpperCase().charCodeAt(0) & 31);
            ctrlOn = false; keys.querySelectorAll("button").forEach(function (x) { x.classList.remove("on"); });
          }
          emulator.serial0_send(data);
          if (term) term.focus();
        });
        keys.appendChild(b);
      });
      wrap.appendChild(keys);
    }
    var status = el("div", "term-status",
      '<span id="termStatus"><b>Sinth OS</b> · ligando…</span>' +
      '<span class="hint">Ctrl+Alt+T terminal · Alt+Tab alterna · Ctrl+Shift+C/V copia/cola</span>');
    wrap.appendChild(status);
    statusEl = status.querySelector("#termStatus");
    rec.body.appendChild(wrap);
    rec.onResize = function () { if (fit) try { fit.fit(); } catch (e) {} };
    rec.onShow = function () {
      boot();
      setTimeout(function () { if (fit) try { fit.fit(); } catch (e) {} if (term) term.focus(); }, 60);
    };
  }

  /* ---------- Arquivos + Editor (guardados neste navegador) ---------- */
  var editorState = { node: null, path: "" };
  function buildArquivos(rec) {
    var wrap = el("div", "app");
    var bar = el("div", "toolbar");
    var bUp = el("button", "", "↑ Voltar"); bUp.type = "button";
    var bNewDir = el("button", "", "＋ Pasta"); bNewDir.type = "button";
    var bNewFile = el("button", "", "＋ Arquivo"); bNewFile.type = "button";
    var bDel = el("button", "", "🗑 Excluir"); bDel.type = "button";
    var pathEl = el("span", "path");
    bar.append(bUp, bNewDir, bNewFile, bDel, pathEl);
    var grid = el("div", "file-grid");
    wrap.append(bar, grid);
    rec.body.appendChild(wrap);

    var stack = [fsRoot], selected = null;
    function cur() { return stack[stack.length - 1]; }
    function render() {
      pathEl.textContent = "/home/" + stack.map(function (n) { return n.name; }).join("/");
      grid.innerHTML = ""; selected = null;
      cur().children.slice().sort(function (a, b) {
        return a.type === b.type ? a.name.localeCompare(b.name) : a.type === "dir" ? -1 : 1;
      }).forEach(function (node) {
        var item = el("button", "file-item",
          '<span class="glyph">' + (node.type === "dir" ? "📁" : "📄") + "</span><span>" + esc(node.name) + "</span>");
        item.type = "button";
        item.addEventListener("click", function () {
          grid.querySelectorAll(".file-item").forEach(function (x) { x.classList.remove("sel"); });
          item.classList.add("sel"); selected = node;
        });
        item.addEventListener("dblclick", function () { openNode(node); });
        var lastTap = 0;
        item.addEventListener("pointerup", function () {
          var now = Date.now();
          if (now - lastTap < 350) openNode(node);
          lastTap = now;
        });
        grid.appendChild(item);
      });
      if (!cur().children.length)
        grid.appendChild(el("p", "", "Pasta vazia. Use ＋ Pasta ou ＋ Arquivo."));
    }
    function openNode(node) {
      if (node.type === "dir") { stack.push(node); render(); }
      else openApp("editor", { node: node, path: pathEl.textContent + "/" + node.name });
    }
    bUp.addEventListener("click", function () { if (stack.length > 1) { stack.pop(); render(); } });
    function uniqueName(base) {
      var name = base, i = 2;
      while (cur().children.some(function (n) { return n.name === name; })) name = base + " " + (i++);
      return name;
    }
    bNewDir.addEventListener("click", function () {
      var name = prompt("Nome da pasta:", uniqueName("Nova pasta"));
      if (!name) return;
      cur().children.push({ name: name, type: "dir", children: [] }); saveFs(); render();
    });
    bNewFile.addEventListener("click", function () {
      var name = prompt("Nome do arquivo:", uniqueName("novo.txt"));
      if (!name) return;
      var node = { name: name, type: "file", content: "" };
      cur().children.push(node); saveFs(); render(); openNode(node);
    });
    bDel.addEventListener("click", function () {
      if (!selected) { alert("Selecione um item primeiro."); return; }
      if (!confirm("Excluir “" + selected.name + "”?")) return;
      cur().children = cur().children.filter(function (n) { return n !== selected; });
      saveFs(); render();
    });
    rec.onShow = render;
    render();
  }
  function buildEditor(rec, opts) {
    var wrap = el("div", "app");
    var bar = el("div", "toolbar");
    var bSave = el("button", "", "💾 Salvar"); bSave.type = "button";
    var bDown = el("button", "", "⬇ Baixar"); bDown.type = "button";
    var pathEl = el("span", "path");
    bar.append(bSave, bDown, pathEl);
    var area = el("textarea", "editor");
    area.placeholder = "Escreva aqui…";
    area.setAttribute("aria-label", "Editor de texto");
    wrap.append(bar, area);
    rec.body.appendChild(wrap);
    function load(o) {
      if (o && o.node) { editorState = { node: o.node, path: o.path || o.node.name }; }
      if (!editorState.node) {
        editorState = { node: { name: "sem-titulo.txt", type: "file", content: "" }, path: "sem-titulo.txt (novo)" };
      }
      area.value = editorState.node.content || "";
      pathEl.textContent = editorState.path;
      rec.bar.querySelector(".win-title").textContent = "Editor — " + editorState.node.name;
    }
    bSave.addEventListener("click", function () {
      editorState.node.content = area.value;
      if (fsRoot.children.indexOf(editorState.node) < 0 &&
          !JSON.stringify(fsRoot).includes(JSON.stringify(editorState.node.name))) {
        fsRoot.children.push(editorState.node);
      }
      saveFs();
      pathEl.textContent = editorState.path + " · salvo ✓";
    });
    bDown.addEventListener("click", function () {
      var a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([area.value], { type: "text/plain;charset=utf-8" }));
      a.download = editorState.node.name;
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    });
    rec.onShow = load;
    load(opts);
  }

  function buildCalculadora(rec) {
    var wrap = el("div", "calc");
    var disp = el("div", "calc-display", "0");
    var grid = el("div", "calc-grid");
    wrap.append(disp, grid);
    rec.body.appendChild(wrap);
    var expr = "";
    function show() { disp.textContent = expr || "0"; }
    ["C", "⌫", "%", "÷", "7", "8", "9", "×", "4", "5", "6", "−",
     "1", "2", "3", "+", "±", "0", ",", "="].forEach(function (k) {
      var b = el("button", /[÷×−+%]/.test(k) ? "op" : k === "=" ? "eq" : "", k);
      b.type = "button";
      b.addEventListener("click", function () {
        if (k === "C") expr = "";
        else if (k === "⌫") expr = expr.slice(0, -1);
        else if (k === "±") expr = expr.startsWith("-") ? expr.slice(1) : "-" + expr;
        else if (k === "=") {
          try {
            var js = expr.replace(/,/g, ".").replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
            if (!/^[0-9+\-*/.%() ]+$/.test(js)) throw new Error("inválido");
            var val = Function('"use strict";return(' + js + ")")();
            expr = String(Math.round(val * 1e10) / 1e10).replace(".", ",");
          } catch (e) { expr = "Erro"; }
        } else expr = (expr === "Erro" ? "" : expr) + k;
        show();
      });
      grid.appendChild(b);
    });
    show();
  }

  function hwRows() {
    var h = hw();
    return [
      ["Sistema", "Sinth OS 1.0 (WebOS Edition)"],
      ["Kernel", "Linux 7.3 real, em PC x86 emulado (v86/WebAssembly)"],
      ["Distro", "Sinth OS leve estilo Termux, base Alpine"],
      ["Memória do guest", guestRamMB() + " MB" + (settings.ram === "auto" ? " (automática)" : " (escolhida)")],
      ["Processadores do aparelho", h.cores ? h.cores + " núcleos lógicos" : "não informado pelo navegador"],
      ["Memória do aparelho", h.deviceMemoryGB ? "≈ " + h.deviceMemoryGB + " GB" : "não informada pelo navegador"],
      ["Tela", h.screen],
      ["Toque", h.touch ? "sim — teclas extras no Terminal" : "não detectado"],
      ["Rede", h.online ? "online" : "offline agora"],
      ["WebAssembly", h.wasm ? "sim — o kernel boota aqui" : "não — sem boot neste navegador"]
    ];
  }
  function buildConfiguracoes(rec) {
    var wrap = el("div", "scroll");
    rec.body.appendChild(wrap);
    function render() {
      var wps = [["wp-espaco", "Espaço"], ["wp-azul", "Azul claro"], ["wp-grafite", "Grafite"], ["wp-gelo", "Gelo"]];
      var rams = [["auto", "Automática"], ["256", "256 MB"], ["384", "384 MB"], ["512", "512 MB"], ["768", "768 MB"]];
      wrap.innerHTML = "<h2>Configurações</h2>" +
        "<h3>Papel de parede</h3><div class='wp-row'>" +
        wps.map(function (w) {
          return "<button type='button' class='wp-swatch " + w[0] + (settings.wallpaper === w[0] ? " sel" : "") +
            "' data-wp='" + w[0] + "'>" + w[1] + "</button>";
        }).join("") + "</div>" +
        "<h3>Memória do Linux (guest)</h3><p>Vale no próximo boot do Terminal. Automática lê a memória e os núcleos do aparelho: celular recebe menos, PC forte recebe mais.</p>" +
        "<div class='seg'>" + rams.map(function (r) {
          return "<button type='button' data-ram='" + r[0] + "'" +
            (String(settings.ram) === r[0] ? " class='on'" : "") + ">" + r[1] + "</button>";
        }).join("") + "</div>" +
                "<h3>Navegador padrão</h3><p>🦊 <b>Firefox</b> — links do sistema abrem nele.</p>" +
        "<h3>Sessão</h3><p><button type='button' id='cfgSave' style='padding:9px 16px;border-radius:8px;background:rgba(255,255,255,.1)'>💾 Salvar sessão (.config)</button> " +
        "<button type='button' id='cfgImport' style='padding:9px 16px;border-radius:8px;background:rgba(255,255,255,.1)'>📥 Importar sessão</button></p>" +
"<h3>Tela</h3><p><button type='button' id='cfgFull' style='padding:9px 16px;border-radius:8px;background:rgba(255,255,255,.1)'>⛶ Alternar tela cheia</button></p>" +
        "<h3>Hardware detectado</h3><table>" +
        hwRows().map(function (r) { return "<tr><td>" + esc(r[0]) + "</td><td>" + esc(r[1]) + "</td></tr>"; }).join("") +
        "</table><p id='cfgStorage'></p>";
      wrap.querySelectorAll("[data-wp]").forEach(function (b) {
        b.addEventListener("click", function () {
          settings.wallpaper = b.dataset.wp; saveSettings();
          desktop.className = "desktop " + settings.wallpaper; render();
        });
      });
      wrap.querySelectorAll("[data-ram]").forEach(function (b) {
        b.addEventListener("click", function () {
          settings.ram = b.dataset.ram; saveSettings(); render();
        });
      });
      wrap.querySelector("#cfgFull").addEventListener("click", toggleFullscreen);
      wrap.querySelector("#cfgSave").addEventListener("click", exportSession);
      wrap.querySelector("#cfgImport").addEventListener("click", importSession);
      if (navigator.storage && navigator.storage.estimate) {
        navigator.storage.estimate().then(function (est) {
          var p = wrap.querySelector("#cfgStorage");
          if (p && est.quota) p.textContent = "Armazenamento do navegador para este site: " +
            Math.round((est.usage || 0) / 1048576) + " MB usados de ≈ " +
            Math.round(est.quota / 1048576) + " MB (cache do sistema e seus arquivos).";
        }).catch(function () {});
      }
    }
    rec.onShow = render;
    render();
  }
  function buildSobre(rec) {
    var wrap = el("div", "scroll");
    rec.body.appendChild(wrap);
    function render() {
      wrap.innerHTML = "<h2>Sinth WebOS</h2>" +
        "<p>Desktop minimalista e futurista em aero glass, em programação web, com <b>Linux de verdade</b> dentro: " +
        "o Terminal boota um kernel Linux real, com bash, sudo e pacotes reais " +
        "(<b>pkg</b> e <b>sudo apt update</b>). Usuário: <b>xcape</b>.</p>" +
        "<h3>Este computador</h3><table>" +
        hwRows().map(function (r) { return "<tr><td>" + esc(r[0]) + "</td><td>" + esc(r[1]) + "</td></tr>"; }).join("") +
        "</table><p id='sobreBattery'></p>" +
        "<h3>Limites honestos</h3>" +
        "<p>• O navegador não entrega o hardware de verdade: o Linux roda num PC x86 emulado (WebAssembly), " +
        "com RAM adaptada ao aparelho, rede pelo navegador (sites externos podem barrar por CORS) e sem acesso a USB, disco ou GPU reais.</p>" +
        "<p>• A sessão do Linux vive na memória: recarregar a página reinicia o sistema. " +
        "Fechar a janela do Terminal não mata o kernel — reabrir volta à mesma sessão.</p>" +
        "<p>• Os arquivos do programa Arquivos ficam guardados neste navegador, separados do sistema de arquivos do guest.</p>" +
        "<p>• Primeiro boot baixa o sistema (~22 MB) e guarda em cache; depois abre rápido.</p>";
      if (navigator.getBattery) {
        navigator.getBattery().then(function (bat) {
          var p = wrap.querySelector("#sobreBattery");
          if (p) p.textContent = "Bateria do aparelho: " + Math.round(bat.level * 100) + "%" +
            (bat.charging ? " (carregando)" : "") + ".";
        }).catch(function () {});
      }
    }
    rec.onShow = render;
    render();
  }


  /* ---------- Loja de Apps: desktop instalável + pacotes do sistema ---------- */
  var STORE_APPS = [
    { id: "desenho", name: "Desenho", icon: "🎨", desc: "Quadro para desenhar e baixar PNG", w: 760, h: 540 },
    { id: "cronometro", name: "Cronômetro", icon: "⏱️", desc: "Cronômetro e temporizador", w: 420, h: 520 },
    { id: "conversor", name: "Conversor", icon: "🔁", desc: "Unidades: comprimento, massa, temperatura", w: 520, h: 520 },
    { id: "senhas", name: "Gerador de Senhas", icon: "🔐", desc: "Senhas fortes geradas no aparelho", w: 520, h: 520 },
    { id: "notas", name: "Notas Adesivas", icon: "🗒️", desc: "Notas rápidas guardadas no navegador", w: 560, h: 520 },
    { id: "memoria", name: "Jogo da Memória", icon: "🃏", desc: "Pares com símbolos do sistema", w: 560, h: 560 }
  ];
  var STORE_PKGS = [
    ["git","Controle de versão"],["tmux","Multiplexador de terminal"],["tree","Árvore de diretórios"],
    ["rsync","Sincronização de arquivos"],["wget","Baixar arquivos pela rede"],["sqlite","Banco de dados SQLite"],
    ["strace","Rastrear chamadas do sistema"],["socat","Relay de sockets"],["ncdu","Uso de disco interativo"],
    ["openssh","Cliente SSH"],["lua5.4","Linguagem Lua 5.4"],["net-tools","Ferramentas de rede clássicas"]
  ];
  function syncInstalledApps() {
    STORE_APPS.forEach(function (a) {
      var has = !!appById(a.id), want = settings.installed.indexOf(a.id) >= 0;
      if (want && !has) APPS.push({ id: a.id, name: a.name, icon: a.icon, desc: a.desc, w: a.w, h: a.h, desk: true, pin: false });
      if (!want && has) { closeApp(a.id); APPS = APPS.filter(function (x) { return x.id !== a.id; }); }
    });
  }
  function buildDesenho(rec) {
    var wrap = el("div", "app");
    var bar = el("div", "toolbar");
    var color = el("input"); color.type = "color"; color.value = "#7ec8ff"; color.title = "Cor";
    var size = el("input"); size.type = "range"; size.min = 1; size.max = 40; size.value = 5; size.title = "Espessura";
    var bClear = el("button", "", "Limpar"); bClear.type = "button";
    var bDown = el("button", "", "⬇ Baixar PNG"); bDown.type = "button";
    bar.append(color, size, bClear, bDown);
    var cv = el("canvas", "draw-canvas"); cv.width = 900; cv.height = 600;
    wrap.append(bar, cv); rec.body.appendChild(wrap);
    var ctx = cv.getContext("2d"); ctx.fillStyle = "#0b1626"; ctx.fillRect(0,0,900,600);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    var drawing = false, last = null;
    function pos(e) { var r = cv.getBoundingClientRect();
      return { x: (e.clientX-r.left)*900/r.width, y: (e.clientY-r.top)*600/r.height }; }
    cv.addEventListener("pointerdown", function (e) { drawing = true; last = pos(e); cv.setPointerCapture(e.pointerId); });
    cv.addEventListener("pointermove", function (e) { if (!drawing) return; var p = pos(e);
      ctx.strokeStyle = color.value; ctx.lineWidth = +size.value;
      ctx.beginPath(); ctx.moveTo(last.x,last.y); ctx.lineTo(p.x,p.y); ctx.stroke(); last = p; });
    ["pointerup","pointercancel"].forEach(function (ev) { cv.addEventListener(ev, function () { drawing = false; }); });
    bClear.addEventListener("click", function () { ctx.fillStyle = "#0b1626"; ctx.fillRect(0,0,900,600); });
    bDown.addEventListener("click", function () { var a = document.createElement("a");
      a.href = cv.toDataURL("image/png"); a.download = "desenho-sinth.png"; a.click(); });
  }
  function buildCronometro(rec) {
    var wrap = el("div", "scroll store-app");
    wrap.innerHTML = "<h2>Cronômetro</h2><p class='big-clock' id='croTime'>00:00,0</p>" +
      "<p><button type='button' class='btn' id='croToggle'>Iniciar</button> " +
      "<button type='button' class='btn' id='croLap'>Volta</button> " +
      "<button type='button' class='btn' id='croReset'>Zerar</button></p><ol id='croLaps'></ol>";
    rec.body.appendChild(wrap);
    var t0 = 0, acc = 0, timer = null;
    function fmt(ms) { var m = Math.floor(ms/60000), s2 = Math.floor(ms%60000/1000), d = Math.floor(ms%1000/100);
      return String(m).padStart(2,"0")+":"+String(s2).padStart(2,"0")+","+d; }
    function paint() { wrap.querySelector("#croTime").textContent = fmt(acc + (timer ? Date.now()-t0 : 0)); }
    wrap.querySelector("#croToggle").addEventListener("click", function () {
      if (timer) { acc += Date.now()-t0; clearInterval(timer); timer = null; this.textContent = "Continuar"; }
      else { t0 = Date.now(); timer = setInterval(paint, 50); this.textContent = "Pausar"; } paint(); });
    wrap.querySelector("#croLap").addEventListener("click", function () {
      var li = el("li", "", wrap.querySelector("#croTime").textContent);
      wrap.querySelector("#croLaps").appendChild(li); });
    wrap.querySelector("#croReset").addEventListener("click", function () {
      acc = 0; clearInterval(timer); timer = null;
      wrap.querySelector("#croToggle").textContent = "Iniciar";
      wrap.querySelector("#croLaps").innerHTML = ""; paint(); });
    rec.onClose = function () { clearInterval(timer); };
  }
  function buildConversor(rec) {
    var wrap = el("div", "scroll store-app");
    wrap.innerHTML = "<h2>Conversor de unidades</h2>" +
      "<p><input id='cvVal' type='number' value='1' style='width:110px'> " +
      "<select id='cvFrom'></select> → <select id='cvTo'></select></p>" +
      "<p class='big-clock' id='cvOut'></p>";
    rec.body.appendChild(wrap);
    var units = { "m":1,"km":1000,"cm":0.01,"milha":1609.344,"kg":1,"g":0.001,"lb":0.453592 };
    var from = wrap.querySelector("#cvFrom"), to = wrap.querySelector("#cvTo");
    Object.keys(units).concat(["°C","°F"]).forEach(function (u) {
      from.appendChild(el("option","",u)); to.appendChild(el("option","",u)); });
    to.value = "km";
    function conv() {
      var v = parseFloat(wrap.querySelector("#cvVal").value) || 0, out;
      if (from.value === "°C" || from.value === "°F" || to.value === "°C" || to.value === "°F") {
        var c = from.value === "°F" ? (v-32)*5/9 : v;
        out = to.value === "°F" ? c*9/5+32 : c;
      } else out = v * units[from.value] / units[to.value];
      wrap.querySelector("#cvOut").textContent =
        (Math.round(out*1e6)/1e6).toLocaleString("pt-BR") + " " + to.value;
    }
    wrap.querySelectorAll("input,select").forEach(function (n) { n.addEventListener("input", conv); });
    conv();
  }
  function buildSenhas(rec) {
    var wrap = el("div", "scroll store-app");
    wrap.innerHTML = "<h2>Gerador de Senhas</h2><p>Gerada no aparelho, nada sai daqui.</p>" +
      "<p>Tamanho: <input id='pwLen' type='range' min='8' max='40' value='16'> <b id='pwLenV'>16</b></p>" +
      "<p class='pw-out' id='pwOut'></p><p><button type='button' class='btn' id='pwGen'>Gerar outra</button> " +
      "<button type='button' class='btn' id='pwCopy'>Copiar</button></p>";
    rec.body.appendChild(wrap);
    function gen() {
      var n = +wrap.querySelector("#pwLen").value;
      wrap.querySelector("#pwLenV").textContent = n;
      var chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*+-_";
      var buf = new Uint32Array(n); crypto.getRandomValues(buf);
      wrap.querySelector("#pwOut").textContent =
        Array.from(buf).map(function (x) { return chars[x % chars.length]; }).join("");
    }
    wrap.querySelector("#pwGen").addEventListener("click", gen);
    wrap.querySelector("#pwLen").addEventListener("input", gen);
    wrap.querySelector("#pwCopy").addEventListener("click", function () {
      if (navigator.clipboard) navigator.clipboard.writeText(wrap.querySelector("#pwOut").textContent);
      this.textContent = "Copiada ✓"; });
    gen();
  }
  function buildNotas(rec) {
    var wrap = el("div", "app");
    var bar = el("div", "toolbar");
    var bNew = el("button", "", "＋ Nota"); bNew.type = "button";
    bar.appendChild(bNew);
    var grid = el("div", "notes-grid");
    wrap.append(bar, grid); rec.body.appendChild(wrap);
    var notes = [];
    try { notes = JSON.parse(localStorage.getItem("sinthos-notes") || "[]"); } catch (e) {}
    function save() { try { localStorage.setItem("sinthos-notes", JSON.stringify(notes)); } catch (e) {} }
    function render() {
      grid.innerHTML = "";
      notes.forEach(function (n, i) {
        var card = el("div", "note-card");
        var ta = el("textarea"); ta.value = n; ta.placeholder = "Escreva…";
        ta.addEventListener("input", function () { notes[i] = ta.value; save(); });
        var del = el("button", "", "✕"); del.type = "button"; del.title = "Apagar nota";
        del.addEventListener("click", function () { notes.splice(i,1); save(); render(); });
        card.append(ta, del); grid.appendChild(card);
      });
      if (!notes.length) grid.appendChild(el("p", "", "Nenhuma nota. Toque em ＋ Nota."));
    }
    bNew.addEventListener("click", function () { notes.unshift(""); save(); render(); });
    render();
  }
  function buildMemoria(rec) {
    var wrap = el("div", "scroll store-app");
    wrap.innerHTML = "<h2>Jogo da Memória</h2><p id='memMsg'>Encontre os pares.</p>" +
      "<div class='mem-grid' id='memGrid'></div>" +
      "<p><button type='button' class='btn' id='memAgain'>Embaralhar de novo</button></p>";
    rec.body.appendChild(wrap);
    function deal() {
      var syms = ["🦊","🌌","🐧","🛍️","⚙️","💻","🗂️","📝"];
      var deck = syms.concat(syms).sort(function () { return Math.random()-0.5; });
      var grid = wrap.querySelector("#memGrid"); grid.innerHTML = "";
      var open = [], done = 0, lock = false;
      wrap.querySelector("#memMsg").textContent = "Encontre os pares.";
      deck.forEach(function (sym) {
        var b = el("button", "mem-card", "S"); b.type = "button"; b.dataset.sym = sym;
        b.addEventListener("click", function () {
          if (lock || b.classList.contains("open")) return;
          b.textContent = sym; b.classList.add("open"); open.push(b);
          if (open.length === 2) {
            if (open[0].dataset.sym === open[1].dataset.sym) {
              open.forEach(function (x) { x.classList.add("done"); }); open = []; done++;
              if (done === syms.length) wrap.querySelector("#memMsg").textContent = "Você venceu! 🎉";
            } else { lock = true;
              setTimeout(function () { open.forEach(function (x) { x.textContent = "S"; x.classList.remove("open"); });
                open = []; lock = false; }, 750); }
          }
        });
        grid.appendChild(b);
      });
    }
    wrap.querySelector("#memAgain").addEventListener("click", deal);
    deal();
  }

  /* ---------- Firefox: navegador padrão do sistema ---------- */
  function buildFirefox(rec, opts) {
    var wrap = el("div", "app firefox");
    var bar = el("div", "toolbar ff-bar");
    var bHome = el("button", "", "⌂"); bHome.type = "button"; bHome.title = "Página inicial";
    var bReload = el("button", "", "↻"); bReload.type = "button"; bReload.title = "Recarregar";
    var addr = el("input", "ff-addr"); addr.type = "url"; addr.placeholder = "Pesquisar ou digitar endereço";
    addr.setAttribute("aria-label", "Endereço");
    var bGo = el("button", "", "Ir"); bGo.type = "button";
    var bExt = el("button", "", "↗"); bExt.type = "button"; bExt.title = "Abrir no navegador do aparelho";
    bar.append(bHome, bReload, addr, bGo, bExt);
    var frame = el("iframe", "ff-frame");
    frame.title = "Firefox — página";
    frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-popups");
    var note = el("p", "ff-note",
      "Firefox é o navegador padrão do Sinth WebOS. Páginas que proíbem incorporação " +
      "(X-Frame-Options/CSP) não abrem dentro da janela — use ↗ para abrir no navegador do aparelho.");
    wrap.append(bar, frame, note); rec.body.appendChild(wrap);
    var current = "";
    function startPage() {
      current = "";
      addr.value = "";
      frame.removeAttribute("src");
      frame.srcdoc = "<!doctype html><html lang='pt-BR'><meta charset='utf-8'>" +
        "<body style='margin:0;font-family:system-ui;background:linear-gradient(160deg,#0a1830,#123a63);color:#eaf4ff;padding:34px'>" +
        "<h1 style='font-weight:300'>🦊 Firefox</h1><p>Navegador padrão do Sinth WebOS.</p>" +
        "<p>Atalhos que abrem dentro da janela:</p><ul style='line-height:2'>" +
        "<li><a style='color:#a8dcff' href='https://pt.wikipedia.org/wiki/Wikip%C3%A9dia:P%C3%A1gina_principal'>Wikipédia</a></li>" +
        "<li><a style='color:#a8dcff' href='https://www.openstreetmap.org/export/embed.html'>OpenStreetMap</a></li>" +
        "<li><a style='color:#a8dcff' href='https://example.org'>example.org</a></li></ul>" +
        "<p>Digite um endereço ou pesquisa na barra acima.</p></body></html>";
    }
    function go(raw) {
      var q = String(raw || "").trim();
      if (!q) { startPage(); return; }
      var url = /^https?:\/\//i.test(q) ? q
        : (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(q) ? "https://" + q
        : "https://html.duckduckgo.com/html/?q=" + encodeURIComponent(q));
      current = url; addr.value = url;
      frame.removeAttribute("srcdoc");
      frame.src = url;
    }
    bHome.addEventListener("click", startPage);
    bReload.addEventListener("click", function () { if (current) frame.src = current; else startPage(); });
    bGo.addEventListener("click", function () { go(addr.value); });
    addr.addEventListener("keydown", function (e) { if (e.key === "Enter") go(addr.value); });
    bExt.addEventListener("click", function () { if (current) window.open(current, "_blank", "noopener"); });
    rec.onShow = function (o) { if (o && o.url) go(o.url); };
    if (opts && opts.url) go(opts.url); else startPage();
  }
  function openLink(url) { openApp("firefox", { url: url }); }

  function buildLoja(rec) {
    var wrap = el("div", "scroll store");
    rec.body.appendChild(wrap);
    function pkgCmd(action, name) {
      openApp("terminal");
      var tries = 0;
      (function send() {
        if (booted && emulator) {
          emulator.serial0_send("sudo apt " + action + " " + name + "\n");
          return;
        }
        if (++tries < 90) setTimeout(send, 1000);
      })();
    }
    function render() {
      wrap.innerHTML = "<h2>🛍️ Loja de Apps</h2>" +
        "<p>Apps do desktop instalam aqui mesmo; pacotes do sistema instalam no Linux real pelo repositório Sinth (o Terminal mostra a instalação).</p>" +
        "<h3>Apps do desktop</h3><div class='store-grid'>" +
        STORE_APPS.map(function (a) {
          var inst = settings.installed.indexOf(a.id) >= 0;
          return "<div class='store-card'><span class='glyph'>" + a.icon + "</span><b>" + esc(a.name) + "</b>" +
            "<small>" + esc(a.desc) + "</small>" +
            (inst
              ? "<span><button type='button' class='btn' data-open='" + a.id + "'>Abrir</button> " +
                "<button type='button' class='btn danger' data-uninst='" + a.id + "'>Desinstalar</button></span>"
              : "<button type='button' class='btn primary' data-inst='" + a.id + "'>Instalar</button>") +
            "</div>";
        }).join("") + "</div>" +
        "<h3>Pacotes do sistema (Linux real)</h3><div class='store-grid'>" +
        STORE_PKGS.map(function (pk) {
          var inst = settings.pkgInstalled.indexOf(pk[0]) >= 0;
          return "<div class='store-card'><span class='glyph'>📦</span><b>" + esc(pk[0]) + "</b>" +
            "<small>" + esc(pk[1]) + "</small>" +
            (inst
              ? "<span><button type='button' class='btn' data-pkgopen='" + pk[0] + "'>Ver no Terminal</button> " +
                "<button type='button' class='btn danger' data-pkgun='" + pk[0] + "'>Remover</button></span>"
              : "<button type='button' class='btn primary' data-pkginst='" + pk[0] + "'>Instalar</button>") +
            "</div>";
        }).join("") + "</div>";
      wrap.querySelectorAll("[data-inst]").forEach(function (b) {
        b.addEventListener("click", function () {
          settings.installed.push(b.dataset.inst); saveSettings();
          syncInstalledApps(); renderDeskIcons(); render(); });
      });
      wrap.querySelectorAll("[data-uninst]").forEach(function (b) {
        b.addEventListener("click", function () {
          settings.installed = settings.installed.filter(function (x) { return x !== b.dataset.uninst; });
          saveSettings(); syncInstalledApps(); renderDeskIcons(); render(); });
      });
      wrap.querySelectorAll("[data-open]").forEach(function (b) {
        b.addEventListener("click", function () { openApp(b.dataset.open); });
      });
      wrap.querySelectorAll("[data-pkginst]").forEach(function (b) {
        b.addEventListener("click", function () {
          if (settings.pkgInstalled.indexOf(b.dataset.pkginst) < 0)
            settings.pkgInstalled.push(b.dataset.pkginst);
          saveSettings(); render(); pkgCmd("install", b.dataset.pkginst); });
      });
      wrap.querySelectorAll("[data-pkgun]").forEach(function (b) {
        b.addEventListener("click", function () {
          settings.pkgInstalled = settings.pkgInstalled.filter(function (x) { return x !== b.dataset.pkgun; });
          saveSettings(); render(); pkgCmd("remove", b.dataset.pkgun); });
      });
      wrap.querySelectorAll("[data-pkgopen]").forEach(function (b) {
        b.addEventListener("click", function () { openApp("terminal"); });
      });
    }
    rec.onShow = render;
    render();
  }

  /* ---------- sessão do usuário: salvar / importar (.config) ---------- */
  function exportSession() {
    var data = {
      formato: "sinth-webos-sessao", versao: 1,
      exportadoEm: new Date().toISOString(), usuario: "xcape",
      settings: settings, arquivos: fsRoot,
      notas: (function () { try { return JSON.parse(localStorage.getItem("sinthos-notes") || "[]"); } catch (e) { return []; } })()
    };
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)],
      { type: "application/json;charset=utf-8" }));
    a.download = "sinth-webos-xcape.config";
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  var importInput = null;
  function importSession() {
    if (!importInput) {
      importInput = el("input"); importInput.type = "file";
      importInput.accept = ".config,application/json";
      importInput.style.display = "none";
      document.body.appendChild(importInput);
      importInput.addEventListener("change", function () {
        var f = importInput.files && importInput.files[0];
        importInput.value = "";
        if (!f) return;
        f.text().then(function (t) {
          var data = JSON.parse(t);
          if (!data || data.formato !== "sinth-webos-sessao")
            throw new Error("arquivo não é uma sessão do Sinth WebOS");
          if (data.settings) { Object.assign(settings, data.settings); saveSettings(); }
          if (data.arquivos && data.arquivos.type === "dir") { fsRoot = data.arquivos; saveFs(); }
          if (Array.isArray(data.notas)) {
            try { localStorage.setItem("sinthos-notes", JSON.stringify(data.notas)); } catch (e) {}
          }
          desktop.className = "desktop " + settings.wallpaper;
          syncInstalledApps(); renderDeskIcons(); renderPins();
          alert("Sessão importada: personalizações, apps instalados e arquivos restaurados.");
        }).catch(function (err) {
          alert("Não consegui importar: " + ((err && err.message) || err));
        });
      });
    }
    importInput.click();
  }


  /* ---------- Área de Trabalho Remota (VNC de verdade, via noVNC) ---------- */
  function buildRemoto(rec) {
    var wrap = el("div", "app");
    var bar = el("div", "toolbar");
    var addr = el("input", "ff-addr");
    addr.placeholder = "wss://servidor:porta/websockify";
    addr.setAttribute("aria-label", "Endereço do servidor VNC (WebSocket)");
    addr.value = settings.vncUrl || "";
    var pass = el("input"); pass.type = "password"; pass.placeholder = "Senha (se houver)";
    pass.style.cssText = "padding:9px 12px;border-radius:99px;border:1px solid rgba(220,242,255,.3);background:rgba(255,255,255,.12);color:#fff";
    var bConn = el("button", "btn primary", "Conectar"); bConn.type = "button";
    var bDisc = el("button", "btn", "Desconectar"); bDisc.type = "button";
    bar.append(addr, pass, bConn, bDisc);
    var screenEl = el("div", "vnc-screen");
    screenEl.innerHTML = "<p class='vnc-hint'>Informe o endereço WebSocket de um servidor VNC " +
      "(websockify/noVNC) e toque em Conectar. A área de trabalho remota aparece aqui, " +
      "com mouse e teclado. Servidores VNC comuns (TCP 5900) precisam de um proxy websockify " +
      "na frente — o navegador não abre TCP direto.</p>";
    var status = el("p", "ff-note", "Desconectado.");
    wrap.append(bar, screenEl, status); rec.body.appendChild(wrap);
    var rfb = null;
    function setSt(t) { status.textContent = t; }
    bDisc.addEventListener("click", function () {
      if (rfb) { try { rfb.disconnect(); } catch (e) {} rfb = null; setSt("Desconectado."); }
    });
    bConn.addEventListener("click", function () {
      var url = addr.value.trim();
      if (!/^wss?:\/\//i.test(url)) { setSt("Endereço inválido: use ws:// ou wss:// (ex.: wss://meu-servidor:6080/websockify)."); return; }
      settings.vncUrl = url; saveSettings();
      setSt("Carregando o cliente VNC e conectando em " + url + " …");
      import("https://cdn.jsdelivr.net/gh/novnc/noVNC@v1.5.0/core/rfb.js")
        .then(function (mod) {
          var RFB = mod.default;
          screenEl.innerHTML = "";
          rfb = new RFB(screenEl, url, { credentials: { password: pass.value || undefined } });
          rfb.scaleViewport = true; rfb.resizeSession = false;
          rfb.addEventListener("connect", function () {
            setSt("Conectado ✓ — área de trabalho remota ao vivo (mouse e teclado ativos).");
          });
          rfb.addEventListener("disconnect", function (e) {
            setSt(e.detail && e.detail.clean ? "Desconectado." :
              "Conexão encerrada/falhou — confira o endereço websockify e a senha.");
            rfb = null;
          });
          rfb.addEventListener("credentialsrequired", function () {
            setSt("O servidor pede senha: digite e conecte de novo.");
          });
          rfb.addEventListener("desktopname", function (e) {
            setSt("Conectado ✓ — " + e.detail.name);
          });
        })
        .catch(function (err) {
          setSt("Não consegui carregar o cliente VNC: " + ((err && err.message) || err));
        });
    });
    rec.onClose = function () { if (rfb) try { rfb.disconnect(); } catch (e) {} };
  }

  /* ---------- USB e arquivos do aparelho ---------- */
  function buildDispositivos(rec) {
    var wrap = el("div", "scroll");
    rec.body.appendChild(wrap);
    function render(extra) {
      var usbOk = "usb" in navigator, fsOk = "showOpenFilePicker" in window;
      wrap.innerHTML = "<h2>🔌 USB e Arquivos</h2>" +
        "<h3>Dispositivos USB</h3>" +
        (usbOk
          ? "<p>WebUSB disponível neste navegador. Conecte um dispositivo e autorize: o sistema reconhece fabricante, produto e IDs.</p>" +
            "<p><button type='button' class='btn primary' id='usbAdd'>Reconhecer dispositivo USB</button></p><div id='usbList'></div>"
          : "<p>Este navegador não expõe WebUSB (comum no celular). No Chrome/Edge de desktop funciona; aqui, use a abertura de arquivos abaixo.</p>") +
        "<h3>Arquivos do aparelho</h3>" +
        "<p>Abra arquivos reais do aparelho" + (fsOk ? " (File System Access)" : " (seletor do navegador)") +
        ": texto abre no Editor; outros tipos são copiados para Arquivos.</p>" +
        "<p><button type='button' class='btn primary' id='fileOpen'>Abrir arquivo do aparelho</button> " +
        "<button type='button' class='btn' id='dirOpen'>Abrir pasta do aparelho</button></p>" +
        "<p id='devMsg'>" + (extra || "") + "</p>";
      function listUsb() {
        if (!usbOk) return;
        navigator.usb.getDevices().then(function (devs) {
          var box = wrap.querySelector("#usbList");
          if (!box) return;
          box.innerHTML = devs.length ? "<table>" + devs.map(function (d) {
            return "<tr><td>🔌 " + esc(d.productName || "Dispositivo USB") + "</td><td>" +
              esc(d.manufacturerName || "") + " · VID " + d.vendorId.toString(16) +
              " · PID " + d.productId.toString(16) + "</td></tr>";
          }).join("") + "</table>"
          : "<p>Nenhum dispositivo USB autorizado ainda.</p>";
        }).catch(function () {});
      }
      listUsb();
      var bUsb = wrap.querySelector("#usbAdd");
      if (bUsb) bUsb.addEventListener("click", function () {
        navigator.usb.requestDevice({ filters: [] }).then(function (d) {
          render("Reconhecido ✓ " + (d.productName || "dispositivo USB") +
            " (" + (d.manufacturerName || "fabricante não informado") + ").");
        }).catch(function (err) {
          render("USB não reconhecido: " + ((err && err.message) || err) +
            " (cancelado ou sem dispositivo).");
        });
      });
      function handleFile(file) {
        if (!file) return;
        if (/^text\/|\.(txt|md|json|config|log|csv)$/i.test(file.type + file.name)) {
          file.text().then(function (t) {
            var node = { name: file.name, type: "file", content: t };
            fsRoot.children.push(node); saveFs();
            openApp("editor", { node: node, path: "/home/xcape/" + file.name });
            render("Arquivo aberto no Editor ✓ " + file.name);
          });
        } else {
          render("Arquivo reconhecido: " + file.name + " (" +
            Math.round(file.size / 1024) + " KB, " + (file.type || "tipo não informado") +
            "). Binários não abrem no Editor; use Salvar sessão para guardar suas personalizações.");
        }
      }
      wrap.querySelector("#fileOpen").addEventListener("click", function () {
        if (fsOk) {
          window.showOpenFilePicker().then(function (hs) { return hs[0].getFile(); })
            .then(handleFile)
            .catch(function () { render("Abertura cancelada."); });
        } else {
          var inp = el("input"); inp.type = "file"; inp.style.display = "none";
          document.body.appendChild(inp);
          inp.addEventListener("change", function () { handleFile(inp.files[0]); inp.remove(); });
          inp.click();
        }
      });
      wrap.querySelector("#dirOpen").addEventListener("click", function () {
        if ("showDirectoryPicker" in window) {
          window.showDirectoryPicker().then(function (dir) {
            var names = [];
            var it = dir.values();
            (function next() {
              it.next().then(function (r) {
                if (r.done || names.length >= 30) {
                  render("Pasta reconhecida ✓ " + dir.name + ": " +
                    (names.join(", ") || "vazia") + (names.length >= 30 ? " …" : ""));
                  return;
                }
                names.push((r.value.kind === "directory" ? "📁 " : "📄 ") + r.value.name);
                next();
              });
            })();
          }).catch(function () { render("Abertura de pasta cancelada."); });
        } else {
          render("Este navegador não expõe abertura de pasta (File System Access). Use “Abrir arquivo do aparelho”.");
        }
      });
    }
    rec.onShow = function () { render(); };
    render();
  }

  /* ---------- Gerenciador do Sistema ---------- */
  function buildGerenciador(rec) {
    var wrap = el("div", "scroll");
    rec.body.appendChild(wrap);
    var timer = null, lastCpu = null;
    function bar(label, pct, detail) {
      pct = Math.max(0, Math.min(100, pct || 0));
      return "<div class='res-row'><span>" + esc(label) + "</span>" +
        "<span class='res-bar'><i style='width:" + Math.round(pct) + "%'></i></span>" +
        "<b>" + esc(detail) + "</b></div>";
    }
    function render() {
      var h = hw();
      var mem = performance.memory
        ? Math.round(performance.memory.usedJSHeapSize / 1048576) + " MB de " +
          Math.round(performance.memory.jsHeapSizeLimit / 1048576) + " MB (heap da página)"
        : "não exposta por este navegador";
      var memPct = performance.memory
        ? performance.memory.usedJSHeapSize / performance.memory.jsHeapSizeLimit * 100 : 0;
      var openApps = Object.keys(wins).map(function (k) { return wins[k].app.name; });
      wrap.innerHTML = "<h2>📊 Gerenciador do Sistema</h2>" +
        "<h3>Recursos agora</h3>" +
        bar("Kernel Linux (guest)", booted ? 100 : booting ? 50 : 0,
            booted ? "no ar · " + guestRamMB() + " MB RAM" : booting ? "bootando…" : "desligado") +
        bar("Memória da página", memPct, mem) +
        bar("Janelas abertas", openApps.length / Math.max(APPS.length, 1) * 100,
            openApps.length + " — " + (openApps.join(", ") || "nenhuma")) +
        "<p id='gmStorage'>Armazenamento: medindo…</p>" +
        "<p id='gmBattery'></p>" +
        "<h3>Hardware detectado</h3><table>" +
        hwRows().map(function (r) { return "<tr><td>" + esc(r[0]) + "</td><td>" + esc(r[1]) + "</td></tr>"; }).join("") +
        "</table>" +
        "<h3>Programas</h3><table>" +
        APPS.map(function (a) {
          return "<tr><td>" + a.icon + " " + esc(a.name) + "</td><td>" +
            (wins[a.id] ? "aberto" : "fechado") + "</td></tr>";
        }).join("") + "</table>" +
        "<p>Atualiza sozinho a cada 2 segundos. O navegador não expõe uso real de CPU/GPU do aparelho — nada aqui é inventado.</p>";
      if (navigator.storage && navigator.storage.estimate) {
        navigator.storage.estimate().then(function (est) {
          var p = wrap.querySelector("#gmStorage");
          if (p && est.quota) p.textContent = "Armazenamento do site: " +
            Math.round((est.usage || 0) / 1048576) + " MB de ≈ " +
            Math.round(est.quota / 1048576) + " MB.";
        }).catch(function () {});
      }
      if (navigator.getBattery) {
        navigator.getBattery().then(function (bat) {
          var p = wrap.querySelector("#gmBattery");
          if (p) p.textContent = "Bateria: " + Math.round(bat.level * 100) + "%" +
            (bat.charging ? " (carregando)" : "") + ".";
        }).catch(function () {});
      }
    }
    rec.onShow = function () {
      render();
      clearInterval(timer); timer = setInterval(render, 2000);
    };
    rec.onClose = function () { clearInterval(timer); };
    render();
  }

  var BUILDERS = {
    terminal: buildTerminal, arquivos: buildArquivos, editor: buildEditor,
    calculadora: buildCalculadora, configuracoes: buildConfiguracoes, sobre: buildSobre,
    firefox: buildFirefox, loja: buildLoja,
    desenho: buildDesenho, cronometro: buildCronometro, conversor: buildConversor,
    senhas: buildSenhas, notas: buildNotas, memoria: buildMemoria,
    remoto: buildRemoto, dispositivos: buildDispositivos, gerenciador: buildGerenciador
  };

  /* ---------- ícones, painel, menu ---------- */
  function renderDeskIcons() {
    var box = $("deskIcons"); box.innerHTML = "";
    APPS.filter(function (a) { return a.desk; }).forEach(function (app) {
      var b = el("button", "desk-icon",
        '<span class="glyph">' + app.icon + "</span><span>" + esc(app.name) + "</span>");
      b.type = "button"; b.dataset.app = app.id;
      b.addEventListener("click", function () { openApp(app.id); });
      box.appendChild(b);
    });
    [["💾", "Salvar sessão", exportSession], ["📥", "Importar sessão", importSession]]
    .forEach(function (it) {
      var b = el("button", "desk-icon",
        '<span class="glyph">' + it[0] + "</span><span>" + esc(it[1]) + "</span>");
      b.type = "button"; b.title = it[1] + " (.config)";
      b.addEventListener("click", it[2]);
      box.appendChild(b);
    });
  }
  function renderPins() {
    var box = $("panelPins"); box.innerHTML = "";
    APPS.filter(function (a) { return a.pin; }).forEach(function (app) {
      var b = el("button", "pin", app.icon + '<span class="dot"></span>');
      b.type = "button"; b.title = app.name; b.dataset.app = app.id;
      b.setAttribute("aria-label", app.name);
      b.addEventListener("click", function () { openApp(app.id); });
      box.appendChild(b);
    });
    refreshPins();
  }
  syncInstalledApps();
  renderDeskIcons();
  renderPins();

  var menu = $("mainMenu"), menuBtn = $("menuBtn");
  function renderMenuApps(filter) {
    var box = $("menuApps"); box.innerHTML = "";
    APPS.filter(function (a) {
      return !filter || (a.name + " " + a.desc).toLowerCase().includes(filter.toLowerCase());
    }).forEach(function (app) {
      var b = el("button", "menu-app",
        '<span class="glyph">' + app.icon + "</span><span>" + esc(app.name) + "</span>");
      b.type = "button"; b.title = app.desc;
      b.addEventListener("click", function () { toggleMenu(false); openApp(app.id); });
      box.appendChild(b);
    });
    if (!filter) {
      [["💾", "Salvar sessão", exportSession], ["📥", "Importar sessão", importSession]]
      .forEach(function (it) {
        var b = el("button", "menu-app",
          '<span class="glyph">' + it[0] + "</span><span>" + esc(it[1]) + "</span>");
        b.type = "button"; b.title = it[1] + " (.config)";
        b.addEventListener("click", function () { toggleMenu(false); it[2](); });
        box.appendChild(b);
      });
    }
    if (!box.children.length) box.appendChild(el("p", "menu-note", "Nenhum programa encontrado."));
  }
  function toggleMenu(show) {
    var open = show != null ? show : menu.classList.contains("hidden");
    menu.classList.toggle("hidden", !open);
    menuBtn.setAttribute("aria-expanded", String(open));
    if (open) { renderMenuApps($("menuSearch").value); $("menuSearch").focus(); }
  }
  menuBtn.addEventListener("click", function (e) { e.stopPropagation(); toggleMenu(); });
  $("menuSearch").addEventListener("input", function () { renderMenuApps(this.value); });
  $("menuSearch").addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      var first = $("menuApps").querySelector(".menu-app");
      if (first) first.click();
    }
  });
  document.addEventListener("pointerdown", function (e) {
    if (!menu.classList.contains("hidden") && !menu.contains(e.target) && e.target !== menuBtn)
      toggleMenu(false);
    var cal = $("calendar");
    if (!cal.classList.contains("hidden") && !cal.contains(e.target) && !$("trayClock").contains(e.target))
      cal.classList.add("hidden");
  });

  /* energia: bloquear, reiniciar, desligar */
  var lock = $("lockScreen");
  function showLock(mode) {
    lock.classList.remove("hidden");
    lock.classList.toggle("off", mode === "off");
    $("lockClock").textContent = mode === "off" ? "" :
      new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    $("lockBtn").textContent = mode === "off" ? "Ligar" : "Entrar";
    $("lockNote").textContent = mode === "off"
      ? "Sinth WebOS desligado. Ligar recarrega o sistema."
      : "Tela bloqueada. O Linux segue rodando atrás.";
    lock.dataset.mode = mode;
  }
  document.querySelectorAll("[data-power]").forEach(function (b) {
    b.addEventListener("click", function () {
      toggleMenu(false);
      if (b.dataset.power === "lock") showLock("lock");
      else if (b.dataset.power === "restart") location.reload();
      else {
        if (emulator && emulator.stop) try { emulator.stop(); } catch (e) {}
        showLock("off");
      }
    });
  });
  $("lockBtn").addEventListener("click", function () {
    if (lock.dataset.mode === "off") location.reload();
    else lock.classList.add("hidden");
  });

  /* relógio, calendário, rede, tela cheia */
  function tickClock() {
    var now = new Date();
    $("trayClock").innerHTML =
      now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) + "<br>" +
      now.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
    if (!lock.classList.contains("hidden") && lock.dataset.mode !== "off")
      $("lockClock").textContent = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }
  tickClock(); setInterval(tickClock, 15000);
  $("trayClock").addEventListener("click", function () {
    var cal = $("calendar");
    if (!cal.classList.contains("hidden")) { cal.classList.add("hidden"); return; }
    var now = new Date(), y = now.getFullYear(), m = now.getMonth();
    var first = new Date(y, m, 1), start = first.getDay();
    var days = new Date(y, m + 1, 0).getDate(), prev = new Date(y, m, 0).getDate();
    var html = "<h3>" + now.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }) + "</h3>" +
      "<p class='cal-sub'>" + now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }) + "</p>" +
      "<div class='cal-grid'>" + ["D", "S", "T", "Q", "Q", "S", "S"].map(function (d) { return "<b>" + d + "</b>"; }).join("");
    for (var i = start - 1; i >= 0; i--) html += "<span class='dim'>" + (prev - i) + "</span>";
    for (var d = 1; d <= days; d++)
      html += "<span" + (d === now.getDate() ? " class='today'" : "") + ">" + d + "</span>";
    cal.innerHTML = html + "</div>";
    cal.classList.remove("hidden");
  });
  function paintNet() {
    var on = navigator.onLine;
    $("trayNet").textContent = on ? "🛜" : "🚫";
    $("trayNet").title = on ? "Rede: online (clique para detalhes)" : "Rede: offline";
  }
  paintNet();
  window.addEventListener("online", paintNet);
  window.addEventListener("offline", paintNet);
  $("trayNet").addEventListener("click", function () { openApp("sobre"); });
  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
  }
  $("trayFull").addEventListener("click", toggleFullscreen);


  /* ---------- menu de contexto: botão direito / pressionar e segurar ---------- */
  var ctxMenu = $("ctxMenu");
  var WALLPAPERS = ["wp-espaco", "wp-azul", "wp-grafite", "wp-gelo"];
  function hideCtx() { if (ctxMenu) ctxMenu.classList.add("hidden"); }
  function ctxItems(appId) {
    var items = [];
    if (appId) {
      var app = appById(appId);
      items.push({ icon: app.icon, label: "Abrir " + app.name, act: function () { openApp(appId); } });
      items.push({ sep: true });
    }
    items.push({ head: "Área de trabalho" });
    if (appId !== "terminal") items.push({ icon: "&gt;_", label: "Abrir Terminal", key: "Ctrl+Alt+T", act: function () { openApp("terminal"); } });
    if (appId !== "arquivos") items.push({ icon: "🗂️", label: "Arquivos", act: function () { openApp("arquivos"); } });
    items.push({ icon: "📝", label: "Novo documento de texto", act: function () {
      var node = { name: "novo.txt", type: "file", content: "" }, i = 2;
      while (fsRoot.children.some(function (n) { return n.name === node.name; }))
        node.name = "novo " + (i++) + ".txt";
      fsRoot.children.push(node); saveFs();
      openApp("editor", { node: node, path: "/home/xcape/" + node.name });
    } });
    items.push({ icon: "🧮", label: "Calculadora", act: function () { openApp("calculadora"); } });
    if (appId !== "firefox") items.push({ icon: "🦊", label: "Firefox", act: function () { openApp("firefox"); } });
    if (appId !== "loja") items.push({ icon: "🛍️", label: "Loja de Apps", act: function () { openApp("loja"); } });
    items.push({ icon: "💾", label: "Salvar sessão (.config)", act: exportSession });
    items.push({ icon: "📥", label: "Importar sessão (.config)", act: importSession });
    items.push({ sep: true });
    items.push({ icon: "🌌", label: "Trocar papel de parede", act: function () {
      var next = WALLPAPERS[(WALLPAPERS.indexOf(settings.wallpaper) + 1) % WALLPAPERS.length];
      settings.wallpaper = next; saveSettings();
      desktop.className = "desktop " + next;
    } });
    if (appId !== "configuracoes") items.push({ icon: "⚙️", label: "Configurações", act: function () { openApp("configuracoes"); } });
    if (appId !== "sobre") items.push({ icon: "💻", label: "Sobre o Sistema", act: function () { openApp("sobre"); } });
    items.push({ sep: true });
    items.push({ icon: "⛶", label: "Tela cheia", act: toggleFullscreen });
    items.push({ icon: "🔒", label: "Bloquear a tela", act: function () { showLock("lock"); } });
    return items;
  }
  function showCtx(x, y, appId) {
    if (!ctxMenu) return;
    ctxMenu.innerHTML = "";
    ctxItems(appId).forEach(function (it) {
      if (it.sep) { ctxMenu.appendChild(el("div", "ctx-sep")); return; }
      if (it.head) { ctxMenu.appendChild(el("div", "ctx-head", esc(it.head))); return; }
      var b = el("button", "ctx-item",
        '<span class="ctx-ico">' + it.icon + "</span><span>" + esc(it.label) + "</span>" +
        (it.key ? '<span class="ctx-key">' + esc(it.key) + "</span>" : ""));
      b.type = "button"; b.setAttribute("role", "menuitem");
      b.addEventListener("click", function () { hideCtx(); it.act(); });
      ctxMenu.appendChild(b);
    });
    ctxMenu.classList.remove("hidden");
    var r = desktop.getBoundingClientRect();
    var w = ctxMenu.offsetWidth, h = ctxMenu.offsetHeight;
    ctxMenu.style.left = Math.max(6, Math.min(x - r.left, r.width - w - 6)) + "px";
    ctxMenu.style.top = Math.max(6, Math.min(y - r.top, r.height - h - 52)) + "px";
    var first = ctxMenu.querySelector(".ctx-item");
    if (first) first.focus({ preventScroll: true });
  }
  function ctxTargetApp(e) {
    var icon = e.target.closest ? e.target.closest(".desk-icon") : null;
    return icon ? icon.dataset.app : null;
  }
  function ctxAllowed(e) {
    /* só na área de trabalho e nos ícones: janelas, painel, menus e campos
       mantêm o comportamento normal do navegador/sistema */
    return !e.target.closest(".win, .panel, .menu, .calendar, .lock, .boot-splash, .ctx-menu, input, textarea");
  }
  desktop.addEventListener("contextmenu", function (e) {
    if (!ctxAllowed(e)) return;
    e.preventDefault();
    toggleMenu(false);
    showCtx(e.clientX, e.clientY, ctxTargetApp(e));
  });
  /* pressionar e segurar no touch-screen = botão direito */
  var pressTimer = null, pressStart = null, pressFired = false;
  desktop.addEventListener("pointerdown", function (e) {
    if (e.pointerType !== "touch" || !ctxAllowed(e)) return;
    pressFired = false;
    pressStart = { x: e.clientX, y: e.clientY, app: ctxTargetApp(e) };
    clearTimeout(pressTimer);
    pressTimer = setTimeout(function () {
      pressFired = true;
      if (navigator.vibrate) navigator.vibrate(12);
      toggleMenu(false);
      showCtx(pressStart.x, pressStart.y, pressStart.app);
    }, 550);
  });
  desktop.addEventListener("pointermove", function (e) {
    if (pressStart && Math.hypot(e.clientX - pressStart.x, e.clientY - pressStart.y) > 12) {
      clearTimeout(pressTimer); pressStart = null;
    }
  });
  ["pointerup", "pointercancel"].forEach(function (ev) {
    desktop.addEventListener(ev, function () { clearTimeout(pressTimer); });
  });
  /* o clique que vem depois do toque longo não abre o ícone por baixo */
  desktop.addEventListener("click", function (e) {
    if (pressFired) { pressFired = false; e.preventDefault(); e.stopPropagation(); return; }
    if (!ctxMenu.classList.contains("hidden") && !ctxMenu.contains(e.target)) hideCtx();
  }, true);
  window.addEventListener("resize", hideCtx);

  /* atalhos padrão Linux */
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey && e.altKey && (e.key === "t" || e.key === "T")) {
      e.preventDefault(); openApp("terminal"); return;
    }
    if (e.key === "Meta" || e.key === "Super") {
      e.preventDefault(); toggleMenu(); return;
    }
    if (e.altKey && e.key === "Tab") {
      e.preventDefault();
      var ids = Object.keys(wins);
      if (!ids.length) return;
      var i = ids.indexOf(focusedId);
      var next = ids[(i + 1) % ids.length];
      wins[next].root.classList.remove("hidden");
      wins[next].task.classList.remove("hidden");
      focusWin(next);
      if (wins[next].onShow) wins[next].onShow({});
      return;
    }
    if (e.altKey && e.key === "F4" && focusedId) { e.preventDefault(); closeApp(focusedId); return; }
    if (e.altKey && e.key === "F10" && focusedId && wins[focusedId]) {
      e.preventDefault();
      wins[focusedId].root.classList.toggle("max");
      if (wins[focusedId].onResize) setTimeout(wins[focusedId].onResize, 60);
    }
    if (e.key === "Escape") { toggleMenu(false); $("calendar").classList.add("hidden"); hideCtx(); }
  }, true);

  /* abertura: o kernel carrega na inicialização, durante a tela de
     carregamento — o Terminal abre depois já com o sistema pronto */
  splashProgress(4, "Ligando o Sinth OS…");
  var bootWin = openApp("terminal");
  bootWin.root.classList.add("hidden");
  bootWin.task.classList.add("hidden");
  bootWin.task.classList.remove("active");
  focusedId = null;
  ensureSW();
})();
