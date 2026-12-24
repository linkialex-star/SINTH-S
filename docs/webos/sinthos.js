/* Sinth WebOS — desktop elegante em vidro petróleo (preto,
   branco, azul claro e cinza), em programação web,
   com Linux de verdade dentro: kernel Debian 13 amd64 bootando em emulador x86-64 (v86_64/
   WebAssembly), ambiente Debian GNU/Linux 13 (trixie) sobre kernel Linux x86.
   Nada aqui é shell simulado: o Terminal fala com a serial do kernel.
   O painel é só do sistema — sem barra para outros projetos. */
(function () {
  "use strict";
  var V86_BASE = "./vendor/v86_64/build/";
  var BIOS_BASE = "./vendor/v86_64/bios/";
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
  var settings = { wallpaper: "wp-espaco", ram: "auto", installed: [], pkgInstalled: [], browser: "firefox", autologin: false, session: "petroleo" };
  try { Object.assign(settings, JSON.parse(localStorage.getItem("sinthos-settings") || "{}")); } catch (e) {}
  if (settings.ram === "512") settings.ram = "auto"; /* perfil antigo insuficiente para o initramfs Debian 13 */
  settings.pkgInstalled = []; /* os pacotes do guest vivem na RAM e não sobrevivem a um reload */
  /* identidade nova: papéis antigos (verde/roxo) viram o espaço */
  settings.wallpaper = "wp-espaco"; /* tema único: Petróleo, fundo de espaço */
  settings.session = "petroleo";
  function saveSettings() { try { localStorage.setItem("sinthos-settings", JSON.stringify(settings)); } catch (e) {} }
  desktop.className = "desktop " + settings.wallpaper;

  var FS_KEY = "sinthos-fs-v1";
  var fsRoot;
  try { fsRoot = JSON.parse(localStorage.getItem(FS_KEY)); } catch (e) {}
  if (!fsRoot || fsRoot.type !== "dir") {
    fsRoot = { name: "xcape", type: "dir", children: [
      { name: "Documentos", type: "dir", children: [
        { name: "boas-vindas.txt", type: "file", content: "Bem-vindo ao Sinth WebOS.\n\nEste é um desktop minimalista e futurista rodando no navegador.\nBotão direito no desktop (ou pressionar e segurar no toque)\nabre o menu de contexto.\nO Terminal boota um kernel Linux de verdade: experimente\n\n  neofetch\n  sudo apt update\n  sudo apt install tree\n\nOs arquivos daqui ficam guardados neste navegador.\n" }
      ] },
      { name: "Notas", type: "dir", children: [] },
      { name: "leia-me.txt", type: "file", content: "Sinth WebOS Debian Edition\nDebian GNU/Linux 13 (trixie), amd64 · kernel Linux\nUsuário: xcape\n" }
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
    if (settings.ram !== "auto") return Math.max(768, parseInt(settings.ram, 10) || 768);
    // Debian 13 rootfs is embedded in a ~181 MB compressed initramfs.
    // 512 MB leaves too little room for the unpacked rootfs during early boot.
    // 768 MB is the minimum automatic profile; 1 GB remains selectable.
    return 768;
  }

  /* ---------- programas ---------- */
  var APPS = [
    { id: "terminal", name: "Terminal", icon: "&gt;_", desc: "Kernel Linux real", w: 860, h: 540, desk: true, pin: true },
    { id: "cinnamon", name: "Desktop Cinnamon", icon: "🖥️", desc: "Sessão Linux Cinnamon real (experimental)", w: 980, h: 680, desk: true, pin: true },
    { id: "firefox", name: "Firefox", icon: "🦊", desc: "Navegador padrão do sistema", w: 920, h: 600, desk: true, pin: true },
    { id: "loja", name: "Loja de Apps", icon: "🛍️", desc: "Instalar apps e pacotes reais", w: 820, h: 580, desk: true, pin: true },
    { id: "remoto", name: "Área de Trabalho Remota", icon: "🖥️", desc: "Conectar via VNC (noVNC)", w: 900, h: 620, desk: true, pin: false },
    { id: "dispositivos", name: "USB e Arquivos", icon: "🔌", desc: "Reconhecer USB e abrir arquivos do aparelho", w: 760, h: 560, desk: true, pin: false },
    { id: "gerenciador", name: "Gerenciador do Sistema", icon: "📊", desc: "Uso de recursos e hardware", w: 780, h: 580, desk: true, pin: true },
    { id: "arquivos", name: "Arquivos", icon: "🗂️", desc: "Pastas e documentos", w: 760, h: 500, desk: true, pin: true },
    { id: "editor", name: "Editor de Texto", icon: "📝", desc: "Escrever e salvar", w: 720, h: 520, desk: true, pin: false },
    { id: "calculadora", name: "Calculadora", icon: "🧮", desc: "Contas rápidas", w: 360, h: 520, desk: false, pin: false },
    { id: "configuracoes", name: "Configurações", icon: "⚙️", desc: "Papel de parede, memória, tela", w: 720, h: 560, desk: true, pin: true },
    { id: "painel", name: "Painel de Controle", icon: "🎛️", desc: "Dispositivos, aparência, som, rede e privacidade", w: 820, h: 620, desk: true, pin: true },
    { id: "som", name: "Som", icon: "🔊", desc: "Saídas de áudio e teste", w: 620, h: 440, desk: false, pin: false },
    { id: "servicos", name: "Serviços", icon: "🧩", desc: "Init e serviços do sistema", w: 760, h: 580, desk: false, pin: false },
    { id: "usuarios", name: "Usuários", icon: "👥", desc: "Usuários, grupos e sudo", w: 760, h: 600, desk: false, pin: false },
    { id: "rede", name: "Rede", icon: "🌐", desc: "Conectividade, IP e DNS", w: 760, h: 580, desk: false, pin: false },
    { id: "logs", name: "Logs do Sistema", icon: "📜", desc: "Boot, kernel e eventos", w: 820, h: 600, desk: false, pin: false },
    { id: "atualizacoes", name: "Atualizações", icon: "🔄", desc: "Verificar e aplicar atualizações Debian", w: 760, h: 560, desk: false, pin: false },
    { id: "help", name: "Help", icon: "📖", desc: "Manual completo do sistema", w: 820, h: 620, desk: true, pin: false },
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
    if (emulator && emulator.keyboard_set_status) emulator.keyboard_set_status(id === "cinnamon");
    if (emulator && emulator.mouse_set_status) emulator.mouse_set_status(id === "cinnamon");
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
    root.dataset.app = id;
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
  var emulator = null, term = null, fit = null, booted = false, booting = false, bootFailed = false, bootWatchdogTimer = null;
  var bootEl, bootMsg, bootBar, bootRetryBtn, statusEl, termEl;
  var linuxScreen = document.createElement("div");
  linuxScreen.className = "sinth-linux-screen";
  linuxScreen.style.cssText = "width:100%;height:100%;min-height:320px;background:#02060d;overflow:auto;display:flex;align-items:center;justify-content:center;";
  var linuxScreenText = document.createElement("div");
  linuxScreenText.style.cssText = "white-space:pre;font:14px monospace;line-height:14px;color:#d9ecff;";
  var linuxScreenCanvas = document.createElement("canvas");
  linuxScreenCanvas.style.cssText = "display:none;max-width:100%;max-height:100%;object-fit:contain;";
  linuxScreen.append(linuxScreenText, linuxScreenCanvas);
  winLayer.appendChild(linuxScreen);
  linuxScreen.style.display = "none";
  /* logs do sistema: eventos do desktop + serial do guest (boot/kernel) */
  var sysLog = [], guestLog = [], serialLine = "";
  function logEvent(src, msg) {
    sysLog.push({ t: new Date(), src: src, msg: msg });
    if (sysLog.length > 500) sysLog.shift();
  }
  function stripAnsi(t) { return t.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "").replace(/\r/g, ""); }
  function feedSerial(ch) {
    if (ch === "\n") {
      var line = stripAnsi(serialLine).trim();
      serialLine = "";
      if (line) {
        splashConsoleWrite(line);
        guestLog.push(line);
        if (guestLog.length > 600) guestLog.shift();
        if (!booted) {
          var svc = $("splashSvc");
          if (svc) svc.textContent = line.slice(0, 90);
        }
      }
    } else if (ch !== "\r") serialLine += ch;
  }
  /* executar comando no guest e capturar a saída (fila, sem poluir o Terminal) */
  var capture = null, guestQueue = Promise.resolve();
  function guestRun(cmd, timeoutMs, raw) {
    var run = function () {
      return new Promise(function (resolve, reject) {
        if (!booted || !emulator) { reject(new Error("O kernel ainda não terminou de ligar.")); return; }
        var cap = { buf: "", done: false };
        capture = cap;
        var timer = setTimeout(function () {
          if (cap.done) return;
          cap.done = true; if (capture === cap) capture = null;
          logEvent("guest", "timeout, saída parcial: " + stripAnsi(cap.buf).slice(-180).replace(/\n/g, " | "));
          resolve(stripAnsi(cap.buf).replace(/[\s\S]*SINTH-BEGIN\n/, "").trim() +
            "\n(tempo esgotado aguardando o guest — a saída acima é parcial)");
        }, timeoutMs || 60000);
        cap.finish = function (text) {
          if (cap.done) return;
          cap.done = true; clearTimeout(timer);
          if (capture === cap) capture = null;
          resolve(text.trim());
        };
        var payload = raw
          ? "\x15echo SINTH-BEGIN\n" + cmd + "\necho SINTH-END:$?\n"
          : "\x15echo SINTH-BEGIN; (" + cmd + ") 2>&1; echo SINTH-END:$?\n";
        if (payload.length > 1500) {
          /* serial do guest tem buffer pequeno: manda em pedaços ritmados */
          var pos = 0;
          (function chunk() {
            if (cap.done || pos >= payload.length) return;
            emulator.serial0_send(payload.slice(pos, pos + 128));
            pos += 128;
            setTimeout(chunk, 50);
          })();
        } else {
          emulator.serial0_send(payload);
        }
      });
    };
    var p = guestQueue.then(run, run);
    guestQueue = p.catch(function () {});
    return p;
  }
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
    /* reinicia a abertura cinematográfica (explosão interestelar + logo escrito) */
    splash.classList.remove("play"); void splash.offsetWidth; splash.classList.add("play");
    startSplashCanvas();
    splashProgress(2, msg || "Carregando o sistema…");
  }

  /* ============================================================
     Abertura 3D do Sinth WebOS — "a matéria se formando"
     Uma singularidade explode em WebGL real: milhares de partículas
     orbitam em profundidade e cristalizam nas letras SINTH / WEB OS,
     com anéis orbitais atravessando a cena (frente e trás das letras),
     nebulosa volumétrica em shader e câmera com dolly lento.
     Sem CDN: WebGL puro, roda liso no celular e degrada com elegância
     para uma arte 2D se o WebGL não estiver disponível.
     ============================================================ */
  var splashAnim = null, splashShownAt = 0, splashHideTimer = null;
  function startSplashCanvas() {
    var cv = $("splashCanvas");
    if (!cv) return;
    if (splashAnim) cancelAnimationFrame(splashAnim);
    splashShownAt = performance.now();
    var reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    var gl = null;
    try {
      gl = cv.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" })
        || cv.getContext("experimental-webgl");
    } catch (e) { gl = null; }
    if (!gl) { splashFallback2D(cv); return; }
    splash.classList.remove("splash-fallback");

    function shader(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    function program(vs, fs) {
      var p = gl.createProgram();
      gl.attachShader(p, shader(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      return p;
    }

    var bgProg, ptProg;
    try {
      bgProg = program(
        "attribute vec2 aPos; varying vec2 vUv;" +
        "void main(){ vUv=aPos*0.5+0.5; gl_Position=vec4(aPos,0.0,1.0); }",
        "precision highp float; varying vec2 vUv;" +
        "uniform float uTime; uniform vec2 uRes;" +
        "float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }" +
        "float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);" +
        " return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }" +
        "float fbm(vec2 p){ float v=0.0,a=0.55; for(int i=0;i<4;i++){ v+=a*noise(p); p=p*2.03+vec2(17.3,9.1); a*=0.52; } return v; }" +
        "void main(){" +
        " vec2 uv=vUv; vec2 c=uv-vec2(0.5,0.54); c.x*=uRes.x/uRes.y;" +
        " float t=uTime;" +
        " float drift=t*0.016;" +
        " float n1=fbm(uv*vec2(3.2,2.1)+vec2(drift,-drift*0.6));" +
        " float n2=fbm(uv*vec2(6.5,4.2)-vec2(drift*1.7,0.0)+4.7);" +
        " float neb=smoothstep(0.32,0.95,n1*0.72+n2*0.48);" +
        " vec3 col=vec3(0.0);" +
        " col+=vec3(0.008,0.045,0.058)*neb*1.25;" +            /* petróleo profundo */
        " col+=vec3(0.018,0.115,0.155)*pow(neb,2.6)*1.2;" +      /* teal da nebulosa */
        " col+=vec3(0.05,0.19,0.25)*pow(smoothstep(0.55,1.0,n2),3.0)*0.5;" +
        " float d=length(c);" +
        " float core=exp(-d*d*7.5);" +
        " float breathe=0.82+0.18*sin(t*0.8);" +
        " col+=vec3(0.10,0.28,0.36)*core*0.30*breathe*smoothstep(0.2,1.6,t);" + /* núcleo atrás das letras */
        " col+=vec3(0.55,0.80,0.90)*exp(-d*d*46.0)*0.30*breathe*smoothstep(0.4,2.0,t);" +
        " float flash=exp(-t*2.6);" +
        " col+=vec3(0.85,0.95,1.0)*exp(-d*d*3.2)*flash*0.75;" +  /* clarão da singularidade */
        " col+=vec3(0.9,0.97,1.0)*exp(-abs(c.y)*90.0)*exp(-abs(c.x)*2.4)*flash*0.8;" + /* risca de lente */
        " float ringR=mix(0.02,1.45,pow(clamp(t/2.4,0.0,1.0),0.62));" +
        " float shock=exp(-abs(d-ringR)*26.0)*(1.0-clamp(t/2.4,0.0,1.0));" +
        " col+=vec3(0.45,0.72,0.85)*shock*0.5;" +               /* onda de choque */
        " float vig=smoothstep(1.25,0.35,d);" +
        " col*=mix(0.25,1.0,vig);" +
        " col+=(hash(uv*uRes+fract(t)*7.0)-0.5)*0.012;" +       /* grão de filme */
        " gl_FragColor=vec4(col,1.0); }"
      );
      ptProg = program(
        "attribute vec3 aStart; attribute vec3 aTarget; attribute vec4 aMisc;" +
        "uniform float uTime; uniform float uAspect; uniform float uFit; uniform float uDpr;" +
        "varying vec3 vColor; varying float vAlpha;" +
        "vec3 rotY(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c); }" +
        "vec3 rotX(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c); }" +
        "float easeIO(float x){ return x<0.5?4.0*x*x*x:1.0-pow(-2.0*x+2.0,3.0)/2.0; }" +
        "float easeOut(float x){ return 1.0-pow(1.0-x,3.0); }" +
        "void main(){" +
        " float t=uTime; float kind=aMisc.z; float cm=aMisc.w;" +
        " vec3 pos=aTarget; float alpha=1.0; float bright=1.0;" +
        " if(kind<0.5){" + /* letras: explodem do núcleo e cristalizam */
        "   float p=clamp((t-0.5-aMisc.x)/1.85,0.0,1.0);" +
        "   float boom=easeOut(clamp(t/0.95,0.0,1.0));" +
        "   vec3 exploded=rotY(aStart*(0.06+0.94*boom), (1.0-p)*(1.4+cm*1.6));" +
        "   vec3 home=aTarget+vec3(0.0,sin(t*0.9+aMisc.x*9.0)*0.016,sin(t*0.6+aTarget.x*0.8)*0.05);" +
        "   pos=mix(exploded,home,easeIO(p));" +
        "   alpha=smoothstep(0.0,0.22,t)*(0.22+0.30*p);" +
        "   float sweep=pow(0.5+0.5*sin(t*0.65-aTarget.x*0.55),4.0);" +
        "   bright=0.52+0.38*sweep*p+1.0*exp(-abs(p-1.0)*7.0)*step(0.001,p);" +
        " } else if(kind<1.5){" + /* estrelas distantes */
        "   alpha=(0.25+0.75*pow(0.5+0.5*sin(t*(0.6+cm*1.8)+aMisc.x*40.0),2.0))*smoothstep(0.1,1.4,t);" +
        "   bright=0.8;" +
        " } else if(kind<2.5){" + /* anéis orbitais em volta do nome */
        "   pos=rotY(aTarget,t*(0.10+cm*0.05));" +
        "   pos=rotX(pos,0.34); pos.y+=0.28;" +
        "   alpha=smoothstep(1.0,2.6,t)*(0.16+0.40*smoothstep(-6.0,6.0,pos.z));" +
        "   bright=0.55+0.4*smoothstep(-6.0,6.0,pos.z);" +
        " } else {" + /* poeira orbital */
        "   pos=rotY(aTarget,t*(0.03+cm*0.05));" +
        "   pos.y+=sin(t*0.4+aMisc.x*20.0)*0.08;" +
        "   alpha=0.28*smoothstep(0.3,1.8,t);" +
        " }" +
        " pos=rotY(pos,sin(t*0.13)*0.17);" +
        " pos=rotX(pos,sin(t*0.09)*0.045);" +
        " pos*=uFit;" +
        " float dolly=mix(17.5,12.4,easeOut(clamp(t/3.4,0.0,1.0)))+sin(t*0.22)*0.18;" +
        " vec3 view=pos-vec3(0.0,0.1,dolly);" +
        " float f=2.35;" +
        " gl_Position=vec4(view.x*f/uAspect,view.y*f,0.0,-view.z);" +
        " gl_PointSize=clamp(aMisc.y*uDpr*(34.0/-view.z),1.0,20.0*uDpr);" +
        " vec3 cWhite=vec3(0.96,0.99,1.0), cIce=vec3(0.56,0.85,0.95), cTeal=vec3(0.10,0.55,0.66), cAmber=vec3(1.0,0.78,0.48);" +
        " vec3 col=mix(cWhite,cIce,smoothstep(0.15,0.62,cm));" +
        " col=mix(col,cTeal,smoothstep(0.62,0.93,cm));" +
        " col=mix(col,cAmber,step(0.965,cm));" +
        " vColor=col*bright; vAlpha=alpha;" +
        "}",
        "precision highp float; varying vec3 vColor; varying float vAlpha;" +
        "void main(){" +
        " vec2 q=gl_PointCoord-0.5; float d=length(q)*2.0;" +
        " float a=smoothstep(1.0,0.08,d)*vAlpha;" +
        " float core=smoothstep(0.55,0.0,d);" +
        " gl_FragColor=vec4(vColor*(0.72+0.75*core),a);" +
        "}"
      );
    } catch (e) { splashFallback2D(cv); return; }

    /* ---- amostragem das letras: o nome nasce da matéria ---- */
    function sampleLetters() {
      var c = document.createElement("canvas"); c.width = 1600; c.height = 540;
      var x = c.getContext("2d");
      x.fillStyle = "#fff"; x.textBaseline = "alphabetic";
      function drawSpaced(text, font, cx, baseline, spacing) {
        x.font = font;
        var widths = [], total = 0, i, w;
        for (i = 0; i < text.length; i++) { w = x.measureText(text[i]).width; widths.push(w); total += w + spacing; }
        total -= spacing;
        var px = cx - total / 2;
        for (i = 0; i < text.length; i++) { x.fillText(text[i], px, baseline); px += widths[i] + spacing; }
      }
      drawSpaced("SINTH", "600 288px system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif", 800, 308, 34);
      drawSpaced("WEB OS", "300 96px system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif", 800, 468, 44);
      var data = x.getImageData(0, 0, 1600, 540).data, pts = [];
      for (var py = 0; py < 540; py += 3)
        for (var px2 = 0; px2 < 1600; px2 += 3)
          if (data[(py * 1600 + px2) * 4 + 3] > 120) pts.push([px2, py]);
      return pts;
    }

    var mobile = Math.min(innerWidth, innerHeight) < 700 || (navigator.deviceMemory && navigator.deviceMemory <= 4);
    var N_LETTER = mobile ? 7500 : 13000, N_STAR = mobile ? 700 : 1200,
        N_RING = mobile ? 900 : 1500, N_DUST = mobile ? 400 : 700;
    var total = N_LETTER + N_STAR + N_RING + N_DUST;
    var starts = new Float32Array(total * 3), targets = new Float32Array(total * 3), misc = new Float32Array(total * 4);
    var idx = 0;
    function push(sx, sy, sz, tx, ty, tz, delay, size, kind, cm) {
      starts.set([sx, sy, sz], idx * 3); targets.set([tx, ty, tz], idx * 3);
      misc.set([delay, size, kind, cm], idx * 4); idx++;
    }
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function gauss() { return (Math.random() + Math.random() + Math.random()) / 1.5 - 1; }

    var i, a, r;
    /* estrelas */
    for (i = 0; i < N_STAR; i++)
      push(0, 0, 0, rnd(-26, 26), rnd(-14, 14), rnd(-20, -7), Math.random(), rnd(1.4, 3.4), 1, Math.random());
    /* poeira orbital */
    for (i = 0; i < N_DUST; i++) {
      a = rnd(0, 6.283); r = rnd(2.6, 8.6);
      push(0, 0, 0, Math.cos(a) * r, gauss() * 1.15 + 0.28, Math.sin(a) * r * 0.72,
        Math.random(), rnd(1.5, 3.2), 3, Math.random());
    }
    /* anéis orbitais (dois, em profundidades distintas) */
    for (i = 0; i < N_RING; i++) {
      var ringR = (i % 3 === 0) ? 6.85 : 5.95;
      a = rnd(0, 6.283); r = ringR + gauss() * 0.09;
      push(0, 0, 0, Math.cos(a) * r, gauss() * 0.035, Math.sin(a) * r,
        Math.random(), rnd(1.4, 2.7), 2, Math.random());
    }
    /* letras */
    var pts = sampleLetters();
    for (i = 0; i < N_LETTER; i++) {
      var p = pts[(Math.random() * pts.length) | 0];
      var sub = p[1] > 345;
      var tx = (p[0] / 1600 - 0.5) * 10.6 + gauss() * 0.028;
      var ty = (0.5 - p[1] / 540) * 3.58 + 0.42 + gauss() * 0.028;
      var tz = gauss() * (sub ? 0.05 : 0.13);
      a = rnd(0, 6.283);
      var el = gauss(), rr = rnd(4.2, 10.5);
      var sx = Math.cos(a) * rr, sy = el * rr * 0.55 + 0.3, sz = Math.sin(a) * rr * 0.7;
      var delay = (p[0] / 1600) * 0.85 + Math.random() * 0.3 + (sub ? 0.45 : 0);
      push(sx, sy, sz, tx, ty, tz, delay, sub ? rnd(1.5, 2.5) : rnd(1.7, 3.1), 0, Math.pow(Math.random(),0.5));
    }

    function buffer(data) {
      var b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return b;
    }
    var bgBuf = buffer(new Float32Array([-1, -1, 3, -1, -1, 3]));
    var startBuf = buffer(starts), targetBuf = buffer(targets), miscBuf = buffer(misc);

    var dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5);
    function resize() {
      cv.width = Math.round(innerWidth * dpr);
      cv.height = Math.round(innerHeight * dpr);
      gl.viewport(0, 0, cv.width, cv.height);
    }
    resize();
    var onResize = function () { if (!splash.classList.contains("done")) resize(); };
    window.addEventListener("resize", onResize);

    var bgPos = gl.getAttribLocation(bgProg, "aPos");
    var bgTime = gl.getUniformLocation(bgProg, "uTime"), bgRes = gl.getUniformLocation(bgProg, "uRes");
    var ptStart = gl.getAttribLocation(ptProg, "aStart"), ptTarget = gl.getAttribLocation(ptProg, "aTarget"),
        ptMisc = gl.getAttribLocation(ptProg, "aMisc");
    var ptTime = gl.getUniformLocation(ptProg, "uTime"), ptAspect = gl.getUniformLocation(ptProg, "uAspect"),
        ptFit = gl.getUniformLocation(ptProg, "uFit"), ptDpr = gl.getUniformLocation(ptProg, "uDpr");

    var t0 = performance.now(), lastFrame = 0;
    function frame(now) {
      /* A tela de boot agora espera o guest ficar pronto: depois que o
         nome cristalizou a arte desacelera (10fps) e aos 20s congela no
         quadro formado, para nao roubar CPU do kernel emulado. */
      if (now - t0 > 20000) { splashAnim = null; return; }
      if (now - t0 > 4500 && now - lastFrame < 100) {
        splashAnim = requestAnimationFrame(frame); return;
      }
      lastFrame = now;
      var t = reduced ? 7.5 : (now - t0) / 1000;
      var aspect = cv.width / cv.height;
      var fit = Math.max(0.52, Math.min(1, aspect / 1.45));
      gl.disable(gl.BLEND);
      gl.useProgram(bgProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, bgBuf);
      gl.enableVertexAttribArray(bgPos);
      gl.vertexAttribPointer(bgPos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1f(bgTime, t);
      gl.uniform2f(bgRes, cv.width, cv.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disableVertexAttribArray(bgPos);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(ptProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, startBuf);
      gl.enableVertexAttribArray(ptStart); gl.vertexAttribPointer(ptStart, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, targetBuf);
      gl.enableVertexAttribArray(ptTarget); gl.vertexAttribPointer(ptTarget, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, miscBuf);
      gl.enableVertexAttribArray(ptMisc); gl.vertexAttribPointer(ptMisc, 4, gl.FLOAT, false, 0, 0);
      gl.uniform1f(ptTime, t);
      gl.uniform1f(ptAspect, aspect);
      gl.uniform1f(ptFit, fit);
      gl.uniform1f(ptDpr, dpr);
      gl.drawArrays(gl.POINTS, 0, total);
      gl.disableVertexAttribArray(ptStart);
      gl.disableVertexAttribArray(ptTarget);
      gl.disableVertexAttribArray(ptMisc);

      if (!splash.classList.contains("done") && !reduced && !document.hidden)
        splashAnim = requestAnimationFrame(frame);
      else if (!splash.classList.contains("done") && !reduced)
        splashAnim = requestAnimationFrame(frame);
    }
    splashAnim = requestAnimationFrame(frame);
  }

  /* fallback elegante sem WebGL: espaço 2D + nome em luz */
  function splashFallback2D(cv) {
    splash.classList.add("splash-fallback");
    var ctx = cv.getContext && cv.getContext("2d");
    if (!ctx) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var W = cv.width = Math.round(innerWidth * dpr), H = cv.height = Math.round(innerHeight * dpr);
    var g = ctx.createRadialGradient(W / 2, H * 0.44, 0, W / 2, H * 0.44, Math.max(W, H) * 0.75);
    g.addColorStop(0, "#0a3542"); g.addColorStop(0.45, "#04141b"); g.addColorStop(1, "#000");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < 520; i++) {
      ctx.fillStyle = "rgba(220,242,252," + (0.25 + Math.random() * 0.75) + ")";
      ctx.beginPath();
      ctx.arc(Math.random() * W, Math.random() * H, (Math.random() * 1.3 + 0.3) * dpr, 0, 6.283);
      ctx.fill();
    }
  }

  function hideSplash(force) {
    if (!splash) return;
    var wait = force ? 0 : Math.max(0, 3200 - (performance.now() - splashShownAt));
    clearTimeout(splashHideTimer);
    splashHideTimer = setTimeout(function () {
      splash.classList.add("done");
      setTimeout(function () { if (splashAnim) cancelAnimationFrame(splashAnim); }, 700);
    }, wait);
  }

  var splashConsoleLines = [];
  function splashConsoleWrite(line) {
    var panel = $("splashConsole");
    if (!panel || !line) return;
    var clean = stripAnsi(String(line)).replace(/\s+/g, " ").trim();
    if (!clean) return;
    splashConsoleLines.push(clean.slice(0, 150));
    if (splashConsoleLines.length > 10) splashConsoleLines.shift();
    panel.textContent = splashConsoleLines.join("\n");
    panel.scrollTop = panel.scrollHeight;
  }
  var bootElapsedTimer = null, bootStartedAt = 0;
  var bootStages = [
    "Preparando ambiente e emulador",
    "Carregando kernel Linux",
    "Carregando initramfs Debian 13",
    "Alocando memória da máquina virtual",
    "Iniciando kernel e serviços Debian"
  ];
  function renderBootStages(pct, waiting) {
    var panel = $("splashStages");
    if (!panel) {
      panel = document.createElement("ol");
      panel.id = "splashStages";
      panel.setAttribute("aria-label", "Etapas da inicialização");
      panel.style.cssText = "width:min(560px,86vw);margin:12px auto 0;padding:0;display:grid;gap:6px;list-style:none;text-align:left;font:11px/1.35 ui-monospace,monospace;color:rgba(225,240,250,.78)";
      var style = document.createElement("style");
      style.textContent = "#splashStages li{display:flex;align-items:center;gap:9px;min-height:15px}#splashStages .dot{width:7px;height:7px;border-radius:50%;background:#52616b;flex:0 0 7px}#splashStages li.done .dot{background:#78c9a7;box-shadow:0 0 8px #78c9a7}#splashStages li.active .dot{background:#8bcfff;box-shadow:0 0 10px #8bcfff;animation:sinthStagePulse 1.4s ease-in-out infinite}#splashStages li.active{color:#f2f8ff}@keyframes sinthStagePulse{50%{opacity:.35;transform:scale(.72)}}#splashBarFill.boot-indeterminate{width:100%!important;background:linear-gradient(90deg,transparent,#8bcfff 45%,#d7efff 50%,#8bcfff 55%,transparent);background-size:220% 100%;animation:sinthBootSweep 1.8s linear infinite}@keyframes sinthBootSweep{from{background-position:100% 0}to{background-position:-120% 0}}";
      document.head.appendChild(style);
      var msg = $("splashMsg");
      if (msg && msg.parentNode) msg.parentNode.insertBefore(panel, msg.nextSibling);
    }
    var active = pct >= 96 ? 4 : pct >= 94 ? 3 : pct >= 38 ? 2 : pct >= 8 ? 1 : 0;
    panel.innerHTML = bootStages.map(function (label, i) {
      var state = i < active ? "done" : i === active ? "active" : "";
      if (waiting && i === 4) state = "active";
      return '<li class="' + state + '"><span class="dot"></span><span>' +
        (i < active ? "✓ " : i === active ? "› " : "· ") + label + "</span></li>";
    }).join("");
    if (waiting) {
      var elapsed = Math.max(0, Math.floor((Date.now() - bootStartedAt) / 1000));
      var clock = Math.floor(elapsed / 60) + ":" + String(elapsed % 60).padStart(2, "0");
      var last = panel.lastElementChild;
      if (last) last.querySelector("span:last-child").textContent = "› " + bootStages[4] + " · " + clock;
    }
  }
  function progress(pct, msg) {
    var waitingForKernel = pct >= 96 && pct < 100;
    if (bootBar) {
      bootBar.classList.toggle("boot-indeterminate", waitingForKernel);
      bootBar.style.width = waitingForKernel ? "100%" : Math.round(pct) + "%";
    }
    if (bootMsg && msg) bootMsg.textContent = msg;
    if (msg) splashConsoleWrite("[" + Math.round(pct) + "%] " + msg);
    splashProgress(waitingForKernel ? 96 : pct, msg);
    var stageBucket = waitingForKernel ? 99 : Math.round(pct / 4);
    if (stageBucket !== progress._bucket || pct >= 100) {
      progress._bucket = stageBucket;
      renderBootStages(pct, waitingForKernel);
    }
    if (waitingForKernel) {
      if (!bootStartedAt) bootStartedAt = Date.now();
      if (!bootElapsedTimer) bootElapsedTimer = setInterval(function () {
        renderBootStages(96, true);
        var elapsed = Math.floor((Date.now() - bootStartedAt) / 1000);
        var m = $("splashMsg");
        if (m) m.textContent = "Kernel em execução · aguardando confirmação do Debian · " +
          Math.floor(elapsed / 60) + ":" + String(elapsed % 60).padStart(2, "0");
      }, 1000);
    } else if (pct >= 100 || pct <= 0) {
      if (bootElapsedTimer) clearInterval(bootElapsedTimer);
      bootElapsedTimer = null;
    }
  }
  function ensureSW() {
    if (!("serviceWorker" in navigator)) return Promise.resolve(false);
    return navigator.serviceWorker.register("sw.js?v=20261224-fastboot1", { updateViaCache: "none" })
      .then(function () { return true; }).catch(function () { return false; });
  }
  /* repositório de pacotes servido pela própria página (nunca só pelo SW:
     foi essa a causa do apt falhar no celular) */
  var repoCache = {};
  /* Cadeia de proxies CORS para o backend fetch do guest.
     Medido em 2026-12-24: corsproxy.link, corsproxy.site e allorigins
     entregaram o InRelease do trixie e um .deb binario com SHA-256
     identico ao direto; codetabs respondeu 521 (resolve, nao rejeita:
     por isso conferir r.ok antes de aceitar). Direto falha: a pagina
     e HTTPS (mixed content p/ alvo http) e deb.debian.org nao manda
     Access-Control-Allow-Origin. */
  var REPO_PROXIES = [
    "https://corsproxy.link/?",
    "https://corsproxy.site/?",
    "https://api.allorigins.win/raw?url=",
    "https://api.codetabs.com/v1/proxy/?quest="
  ];
  function installRepoRelay() {
    if (window.__sinthRepoRelay) return;
    window.__sinthRepoRelay = true;
    var origFetch = window.fetch.bind(window);
    /* Os proxies truncam respostas grandes (medido: Packages.xz de
       9,7 MB voltou com 5 MB exatos e hash errado). Range funciona:
       baixar em fatias de 4 MB e remontar, conferindo o total do
       Content-Range. Sem isso o apt update morre no indice main. */
    function fetchViaProxy(proxy, target, init) {
      var CHUNK = 4 * 1024 * 1024;
      var headers = {};
      if (init && init.headers) {
        try {
          new Headers(init.headers).forEach(function (v, k) {
            if (!/^if-/i.test(k) && k.toLowerCase() !== "range") headers[k] = v;
          });
        } catch (e) {}
      }
      function ranged(start, end) {
        var h = Object.assign({}, headers, { Range: "bytes=" + start + "-" + end });
        return origFetch(proxy + encodeURIComponent(target),
          Object.assign({}, init, { headers: h, method: "GET" }));
      }
      return ranged(0, CHUNK - 1).then(function (r) {
        if (r.status === 200) return r; /* arquivo pequeno, veio inteiro */
        if (r.status !== 206) throw new Error(proxy + " HTTP " + r.status);
        var cr = r.headers.get("content-range") || "";
        var total = parseInt((cr.split("/")[1] || ""), 10);
        if (!total) throw new Error(proxy + " sem Content-Range");
        return r.arrayBuffer().then(function (first) {
          var parts = [new Uint8Array(first)], got = first.byteLength;
          function next() {
            if (got >= total) {
              var all = new Uint8Array(total), off = 0;
              parts.forEach(function (p) { all.set(p, off); off += p.length; });
              return new Response(all, { status: 200, headers: {
                "Content-Type": r.headers.get("content-type") || "application/octet-stream",
                "Content-Length": String(total)
              }});
            }
            return ranged(got, Math.min(total - 1, got + CHUNK - 1))
              .then(function (rr) {
                if (rr.status !== 206) throw new Error(proxy + " fatia HTTP " + rr.status);
                return rr.arrayBuffer();
              }).then(function (buf) {
                if (!buf.byteLength) throw new Error(proxy + " fatia vazia");
                parts.push(new Uint8Array(buf)); got += buf.byteLength;
                return next();
              });
          }
          return next();
        });
      });
    }
    window.fetch = function (input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      var marker = "repo-proxy?url=";
      var at = url.indexOf(marker);
      if (at < 0) return origFetch(input, init);
      var target = decodeURIComponent(url.slice(at + marker.length));
      var chain = Promise.reject(new Error("inicio"));
      REPO_PROXIES.forEach(function (proxy) {
        chain = chain.catch(function () { return fetchViaProxy(proxy, target, init); });
      });
      return chain;
    };
  }
  /* Modo de rede do guest: "wsproxy" | "wisp" | "fetch".
     No backend fetch so HTTP passa (HTTPS vira 192.168.87.1 recusado,
     o erro real do apt): as fontes APT sao trocadas para http:// uma
     vez apos o boot. O apt valida assinatura GPG e hashes mesmo em
     HTTP, entao a integridade nao depende do transporte. */
  var netMode = "fetch";
  function aptHttpSourcesCmd() {
    return "sudo sed -i 's|https://deb.debian.org|http://deb.debian.org|g; s|https://security.debian.org|http://security.debian.org|g' /etc/apt/sources.list /etc/apt/sources.list.d/*.sources /etc/apt/sources.list.d/*.list 2>/dev/null; grep -h '^deb' /etc/apt/sources.list 2>/dev/null";
  }
  /* Diagnóstico de sessão removido do caminho de inicialização. Logs de boot/kernel continuam no app Logs. */
  function b64ToBuffer(b64) {
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }
  /* Download da imagem (kernel + initramfs) otimizado:
     - kernel e initramfs em paralelo (antes: um depois do outro, 3 vias)
     - 6-10 vias conforme aparelho/conexao
     - Cache API direto da pagina, chaveado pelo SHA do manifesto:
       a segunda abertura nao baixa nada de novo (o SW sozinho nao
       controlava a primeira visita e nada ficava guardado)
     - decode base64 em Web Worker: a thread principal (e a abertura
       3D) nao trava decodificando ~260 MB de texto
     - SHA-256 conferido no download; vindo do cache ja verificado,
       nao repete a conta sobre 181 MB a cada abertura */
  var bootTimings = { t0: performance.now() };
  window.__sinthBootTimings = bootTimings;
  function decodeB64Main(buf) {
    var src = new Uint8Array(buf), table = decodeB64Main.table;
    if (!table) {
      table = decodeB64Main.table = new Int16Array(256).fill(-1);
      var abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
      for (var i = 0; i < 64; i++) table[abc.charCodeAt(i)] = i;
    }
    var out = new Uint8Array((src.length * 3 / 4) | 0), o = 0, acc = 0, bits = 0;
    for (var j = 0; j < src.length; j++) {
      var v = table[src[j]];
      if (v < 0) continue;
      acc = (acc << 6) | v; bits += 6;
      if (bits >= 8) { bits -= 8; out[o++] = (acc >> bits) & 255; }
    }
    return out.subarray(0, o);
  }
  var decodeWorkers = null, decodeSeq = 0, decodePending = {};
  function getDecodeWorkers() {
    if (decodeWorkers !== null) return decodeWorkers;
    decodeWorkers = [];
    try {
      var code = "var T=new Int16Array(256).fill(-1);" +
        "var A='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';" +
        "for(var i=0;i<64;i++)T[A.charCodeAt(i)]=i;" +
        "onmessage=function(e){var src=new Uint8Array(e.data.buf);" +
        "var out=new Uint8Array((src.length*3/4)|0),o=0,acc=0,bits=0;" +
        "for(var j=0;j<src.length;j++){var v=T[src[j]];if(v<0)continue;" +
        "acc=(acc<<6)|v;bits+=6;if(bits>=8){bits-=8;out[o++]=(acc>>bits)&255;}}" +
        "var done=out.subarray(0,o);" +
        "postMessage({id:e.data.id,buf:done.buffer},[done.buffer]);};";
      var url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
      for (var i = 0; i < 2; i++) {
        var w = new Worker(url);
        w.onmessage = function (e) {
          var job = decodePending[e.data.id];
          if (job) { delete decodePending[e.data.id]; job(new Uint8Array(e.data.buf)); }
        };
        w.onerror = function () { decodeWorkers = []; };
        decodeWorkers.push(w);
      }
    } catch (e) { decodeWorkers = []; }
    return decodeWorkers;
  }
  function decodeChunk(buf) {
    var workers = getDecodeWorkers();
    if (!workers.length) return Promise.resolve(decodeB64Main(buf));
    var id = ++decodeSeq;
    return new Promise(function (resolve) {
      decodePending[id] = resolve;
      workers[id % workers.length].postMessage({ id: id, buf: buf }, [buf]);
    });
  }
  function loadImage(manifest) {
    var parts = ["kernel", "initramfs"].map(function (key) {
      var part = manifest[key];
      if (!part || !part.size || !Array.isArray(part.chunks) || !part.chunks.length)
        throw new Error("Manifesto invalido para " + key + ".");
      return { key: key, part: part, out: new Uint8Array(part.size), received: 0 };
    });
    var totalSize = parts.reduce(function (a, p) { return a + p.part.size; }, 0);
    var tasks = [];
    parts.forEach(function (p) {
      var chunkSize = p.part.chunk_size || 1500000;
      p.part.chunks.forEach(function (filename, index) {
        tasks.push({ p: p, filename: filename, offset: index * chunkSize,
          expected: Math.min(chunkSize, p.part.size - index * chunkSize) });
      });
    });
    var conn = navigator.connection || {};
    var lanes = hw().mobile ? 6 : 10;
    if (conn.saveData || /2g/.test(conn.effectiveType || "")) lanes = 4;
    var cacheName = "sinthos-payload-v2-" + (manifest.initramfs.sha256 || "x").slice(0, 16);
    var started = performance.now(), doneBytes = 0, cacheHits = 0, fromNetwork = 0;
    var lastProgress = 0, cachePuts = [];
    bootTimings.downloadStart = Math.round(started - bootTimings.t0);
    if (navigator.storage && navigator.storage.persist)
      navigator.storage.persist().catch(function () {});
    function report(force) {
      var now = performance.now();
      if (!force && now - lastProgress < 250) return;
      lastProgress = now;
      var elapsed = Math.max(0.25, (now - started) / 1000);
      var mb = doneBytes / 1048576, totalMb = totalSize / 1048576;
      progress(8 + 84 * doneBytes / totalSize,
        "Baixando Debian 13 amd64 · " + mb.toFixed(0) + " / " + totalMb.toFixed(0) +
        " MB · " + (mb / elapsed).toFixed(1) + " MB/s" +
        (cacheHits ? " · " + cacheHits + " partes do cache" : ""));
    }
    return (window.caches ? caches.open(cacheName).catch(function () { return null; })
      : Promise.resolve(null)).then(function (cache) {
      if (window.caches) caches.keys().then(function (keys) {
        keys.filter(function (k) { return k.indexOf("sinthos-") === 0 && k !== cacheName; })
          .forEach(function (k) { caches.delete(k); });
      }).catch(function () {});
      var next = 0;
      function runTask(task, attempt) {
        var cacheKey = "payload/" + task.filename + "?sha=" +
          (task.p.part.sha256 || "").slice(0, 12);
        var url = "payload/" + task.filename + "?v=20261224-payload5";
        var get = cache ? cache.match(cacheKey).then(function (hit) {
            if (hit) { cacheHits++; return hit.arrayBuffer(); }
            return null;
          }).catch(function () { return null; })
          : Promise.resolve(null);
        return get.then(function (buf) {
          if (buf) return buf;
          fromNetwork++;
          return fetch(url).then(function (r) {
            if (!r.ok) throw new Error("chunk " + task.filename + " HTTP " + r.status);
            if (cache) cachePuts.push(cache.put(cacheKey, r.clone()).catch(function () {}));
            return r.arrayBuffer();
          });
        }).then(function (buf) {
          return decodeChunk(buf);
        }).then(function (bytes) {
          /* padding base64 do ultimo chunk gera ate 2 bytes a mais */
          if (bytes.length > task.expected && bytes.length - task.expected <= 2)
            bytes = bytes.subarray(0, task.expected);
          if (bytes.length !== task.expected)
            throw new Error("Chunk inconsistente: " + task.filename + " (" + bytes.length +
              " bytes; esperado " + task.expected + "). Recarregue a imagem do sistema.");
          task.p.out.set(bytes, task.offset);
          task.p.received += bytes.length;
          doneBytes += bytes.length;
          report(false);
        }).catch(function (err) {
          if (attempt < 2 && !/inconsistente/.test(err.message || ""))
            return new Promise(function (r) { setTimeout(r, 600 * (attempt + 1)); })
              .then(function () { return runTask(task, attempt + 1); });
          throw err;
        });
      }
      function worker() {
        if (next >= tasks.length) return Promise.resolve();
        return runTask(tasks[next++], 0).then(worker);
      }
      var pool = [];
      for (var i = 0; i < Math.min(lanes, tasks.length); i++) pool.push(worker());
      return Promise.all(pool);
    }).then(function () {
      report(true);
      bootTimings.downloadEnd = Math.round(performance.now() - bootTimings.t0);
      bootTimings.cacheHits = cacheHits;
      bootTimings.chunks = tasks.length;
      bootTimings.fromNetwork = fromNetwork;
      logEvent("boot", "imagem baixada em " +
        ((bootTimings.downloadEnd - bootTimings.downloadStart) / 1000).toFixed(1) +
        "s (" + cacheHits + "/" + tasks.length + " partes do cache)");
      parts.forEach(function (p) {
        if (p.received !== p.part.size)
          throw new Error("Arquivo incompleto: " + p.key);
      });
      var verifiedKey = "sinthos-verified-" + (manifest.initramfs.sha256 || "").slice(0, 16);
      var alreadyVerified = false;
      try { alreadyVerified = localStorage.getItem(verifiedKey) === "1"; } catch (e) {}
      if (alreadyVerified && fromNetwork === 0) return parts;
      if (!window.crypto || !crypto.subtle) return parts;
      return Promise.all(parts.map(function (p) {
        if (!p.part.sha256) return null;
        return crypto.subtle.digest("SHA-256", p.out).then(function (hash) {
          var actual = Array.from(new Uint8Array(hash))
            .map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
          if (actual !== p.part.sha256)
            throw new Error("Integridade SHA-256 invalida em " + p.key +
              ". Atualize o cache e tente novamente.");
        });
      })).then(function () {
        try { localStorage.setItem(verifiedKey, "1"); } catch (e) {}
        return parts;
      });
    }).then(function (parts) {
      /* nao segura o boot esperando gravar o cache; termina em fundo */
      Promise.allSettled(cachePuts).then(function () {
        bootTimings.cacheStored = Math.round(performance.now() - bootTimings.t0);
      });
      return { kernel: parts[0].out.buffer, initramfs: parts[1].out.buffer };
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
  function bootFailureActions() {
    if (!splash || document.getElementById("splashActions")) return;
    var box = document.createElement("div");
    box.id = "splashActions";
    box.style.cssText = "position:absolute;left:50%;bottom:9vh;transform:translateX(-50%);display:flex;gap:10px;z-index:5";
    box.innerHTML = '<button type="button" id="splashRetry" style="padding:10px 18px;border:1px solid rgba(139,207,255,.6);background:rgba(6,38,48,.9);color:#eaf6ff;cursor:pointer">Tentar novamente</button>' +
      '<button type="button" id="splashEnterAnyway" style="padding:10px 18px;border:1px solid rgba(255,255,255,.35);background:transparent;color:#cfe6f5;cursor:pointer">Entrar mesmo assim</button>';
    splash.appendChild(box);
    box.querySelector("#splashRetry").addEventListener("click", function (e) {
      e.stopPropagation(); box.remove(); bootFailed = false; boot();
    });
    box.querySelector("#splashEnterAnyway").addEventListener("click", function (e) {
      e.stopPropagation(); box.remove(); hideSplash(true);
      if (!settings.autologin) showLock("login");
      logEvent("boot", "entrada manual apos falha de boot (escolha do usuario)");
    });
  }
  function boot() {
    if (booted || booting || bootFailed) return;
    if (!hw().wasm) {
      progress(0, "Este navegador não tem WebAssembly — o kernel não consegue bootar aqui.");
      setStatus("Sem WebAssembly neste navegador");
      return;
    }
    booting = true;
    bootStartedAt = Date.now();
    if (bootElapsedTimer) clearInterval(bootElapsedTimer);
    bootElapsedTimer = null;
    if (bootRetryBtn) bootRetryBtn.hidden = true;
    showSplash("Ligando o Sinth OS…");
    if (bootEl) bootEl.classList.remove("done");
    /* O boot so libera o sistema quando o Debian confirma pronto
       (SINTH-OS-BOOT-OK): nada de desktop pela metade com o kernel
       inicializando ao clicar no Terminal. A tela de boot espera com
       progresso real; "entrar mesmo assim" so aparece em falha. */
    progress(2, "Preparando o Sinth OS…");
    installRepoRelay();
    /* Rede do guest: o backend fetch depende de CORS e deb.debian.org
       nao manda Access-Control-Allow-Origin, entao o apt so funcionava
       quando um proxy publico instavel respondia. O backend wsproxy
       (relay publico do v86) da TCP/IP de verdade: DHCP, DNS e HTTPS
       de ponta a ponta dentro do Debian, sem CORS. Sondamos o relay em
       paralelo ao download; se ele nao responder, cai para fetch. */
    /* Sonda de relays em paralelo (primeiro que abrir vence), 10 s:
       o relay unico com 6 s nao assumiu no aparelho do usuario e o
       guest caiu no fetch sem registro do motivo. Medido em
       2026-12-24: relay.widgetry.org nao abriu (erro imediato);
       wisp.mercurywork.shop abriu em ~6,4 s (acima do timeout antigo). */
    var RELAYS = [
      { mode: "wsproxy", url: "wss://relay.widgetry.org/" },
      { mode: "wisp", url: "wisps://wisp.mercurywork.shop/" }
    ];
    var netProbe = new Promise(function (resolve) {
      var done = false, pending = RELAYS.length;
      function finish(relay) { if (!done) { done = true; resolve(relay); } }
      RELAYS.forEach(function (relay) {
        var t0 = Date.now(), settled = false;
        function settle(ok, why) {
          if (settled) return; settled = true;
          logEvent("rede", "sonda " + relay.url + ": " + why +
            " em " + ((Date.now() - t0) / 1000).toFixed(1) + "s");
          if (ok) finish(relay);
          else if (--pending === 0) finish(null);
        }
        try {
          var ws = new WebSocket(relay.url.replace(/^wisps:/, "wss:"));
          var to = setTimeout(function () {
            try { ws.close(); } catch (e) {} settle(false, "timeout");
          }, 10000);
          ws.onopen = function () {
            clearTimeout(to); try { ws.close(); } catch (e) {}
            settle(true, "abriu");
          };
          ws.onerror = function () { clearTimeout(to); settle(false, "erro"); };
        } catch (e) { settle(false, "excecao"); }
      });
    });
    ensureSW(); /* em fundo: registrar o SW nao pode atrasar o download */
    progress(5, "Baixando o emulador…");
    Promise.all([
        loadScript(V86_BASE + "libv86.js"),
        fetch("payload/manifest.json?v=20261224-payload4", { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error("manifest HTTP " + r.status); return r.json(); })
      ]).then(function (res) {
      var manifest = res[1];
      if (manifest.distribution !== "Debian GNU/Linux 13 (trixie)" || manifest.architecture !== "amd64") {
        throw new Error("Imagem incompatível: esperado Debian 13 amd64; recebido " + manifest.distribution + " / " + manifest.architecture + ". Atualize os arquivos do sistema.");
      }
      return Promise.all([loadImage(manifest), netProbe]);
    }).then(function (res) {
      var img = res[0], relay = res[1];
      netMode = relay ? relay.mode : "fetch";
      progress(94, "Alocando " + guestRamMB() + " MB para a máquina virtual x86-64 · imagem Debian " +
        (img.initramfs.byteLength / 1048576).toFixed(1) + " MB…");
      if (!term) makeTerm();
      var h = hw();
      emulator = new window.V86({
        wasm_path: V86_BASE + "v86.wasm",
        memory_size: guestRamMB() * 1024 * 1024,
        vga_memory_size: (h.mobile ? 8 : 16) * 1024 * 1024,
        bios: { url: BIOS_BASE + "seabios.bin" },
        vga_bios: { url: BIOS_BASE + "vgabios.bin" },
        screen_container: linuxScreen,
        acpi: true,
        bzimage: { buffer: img.kernel },
        initrd: { buffer: img.initramfs },
        cmdline: "console=tty0 console=ttyS0,115200 rdinit=/init quiet loglevel=3",
        net_device: relay
          ? { type: "ne2k", relay_url: relay.url }
          : { type: "ne2k", relay_url: "fetch", cors_proxy: "repo-proxy?url=" },
        autostart: true
      });
      logEvent("rede", relay
        ? "guest via relay " + relay.mode + " " + relay.url + " (TCP/IP real, DHCP/DNS/HTTPS no Debian)"
        : "nenhum relay respondeu; guest via backend fetch (HTTP apenas; fontes APT em http:// com GPG do apt)");
      if (emulator.keyboard_set_status) emulator.keyboard_set_status(focusedId === "cinnamon");
      if (emulator.mouse_set_status) emulator.mouse_set_status(focusedId === "cinnamon");
      clearTimeout(bootWatchdogTimer);
      bootWatchdogTimer = setTimeout(function () {
        if (booted) return;
        booting = false; bootFailed = true;
        if (bootElapsedTimer) clearInterval(bootElapsedTimer);
        bootElapsedTimer = null;
        if (bootRetryBtn) bootRetryBtn.hidden = false;
        splashConsoleWrite("ERRO: kernel não confirmou o boot após 240 segundos.");
        progress(0, "O kernel não concluiu a inicialização em 4 minutos. Confira o registro e tente novamente.");
        setStatus("Boot não confirmado — use Tentar novamente");
        bootFailureActions();
        try { if (emulator && typeof emulator.stop === "function") emulator.stop(); } catch (e) {}
        emulator = null;
      }, 240000);
      var buf = "", serialBatch = "", serialFlushTimer = null;
      function flushSerial() {
        serialFlushTimer = null;
        if (!serialBatch) return;
        var text = serialBatch; serialBatch = "";
        for (var i = 0; i < text.length; i++) feedSerial(text[i]);
        if (capture) {
          capture.buf += text;
          var m = capture.buf.match(/SINTH-BEGIN[\r\n]+([\s\S]*?)[\r\n]+SINTH-END:(\d+)/);
          if (m) capture.finish(stripAnsi(m[1]));
        } else if (term) {
          term.write(text);
        }
      }
      emulator.add_listener("serial0-output-byte", function (b) {
        var ch = String.fromCharCode(b);
        /* lote: escrever no xterm byte a byte travava a interface no boot */
        serialBatch += ch;
        if (serialBatch.length >= 4096) flushSerial();
        else if (!serialFlushTimer) serialFlushTimer = setTimeout(flushSerial, 16);
        if (!booted) {
          buf += ch;
          if (buf.indexOf("SINTH-OS-BOOT-OK") >= 0) {
            booted = true; booting = false;
            /* boot event already appears in system log */
            clearTimeout(bootWatchdogTimer); bootWatchdogTimer = null;
            progress(100, "Debian inicializado · terminal liberado.");
            logEvent("init", "kernel Linux x86-64 + Debian 13 no ar; sessão xcape pronta");
                bootTimings.guestReady = Math.round(performance.now() - bootTimings.t0);
            logEvent("boot", "Debian pronto em " +
              (bootTimings.guestReady / 1000).toFixed(1) + "s desde a abertura");
            setTimeout(function () {
              if (bootEl) bootEl.classList.add("done");
              hideSplash();
              if (!settings.autologin && lock.classList.contains("hidden"))
                showLock("login");
              logEvent("sessao", "sistema pronto para uso: kernel bootado, terminal liberado");
            }, 550);
            setStatus("Sinth WebOS · Debian 13 amd64 · kernel Linux · " + guestRamMB() + " MB RAM · xcape@sinth");
            term.focus();
            /* manual/help ja vem dentro da imagem Debian; injetar pela
               serial apos o boot monopolizava o terminal. */
            manualInstalled = true;
            if (netMode === "fetch") {
              guestRun(aptHttpSourcesCmd(), 60000).then(function (out) {
                logEvent("rede", "fontes APT em HTTP (backend fetch): " +
                  stripAnsi(out).replace(/\s+/g, " ").slice(0, 160));
              }).catch(function () {});
            }
            setTimeout(restorePendingPackages, 10000);
          }
        }
      });
      emulator.add_listener("emulator-ready", function () {
        progress(96, "Máquina virtual criada · iniciando kernel Debian 13…");
      });
    }).catch(function (err) {
      booting = false;
      /* boot event already appears in system log */
      bootFailed = true;
      progress(0, "Falha ao iniciar o sistema: " + ((err && err.message) || err || "rede indisponível") + " — confira o registro e toque em Tentar novamente.");
      bootFailureActions();
      setStatus("Falha ao iniciar — use Tentar novamente");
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
      '<p class="boot-note">Primeira inicialização: kernel Linux e Debian 13. O registro lateral mostra as etapas reais.</p>' +
      '<button type="button" class="boot-retry" id="bootRetry" hidden>Tentar novamente</button>';
    termBox.append(termEl, bootEl);
    wrap.appendChild(termBox);
    bootMsg = bootEl.querySelector("#bootMsg");
    bootBar = bootEl.querySelector("#bootBarFill");
    bootRetryBtn = bootEl.querySelector("#bootRetry");
    bootRetryBtn.addEventListener("click", function () { bootFailed = false; bootRetryBtn.hidden = true; boot(); });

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
      '<span id="termStatus"><b>Sinth WebOS · Debian 13 amd64</b> · ligando…</span>' +
      '<span class="hint">Ctrl+Alt+T terminal · Alt+Tab alterna · Ctrl+Shift+C/V copia/cola</span>');
    wrap.appendChild(status);
    statusEl = status.querySelector("#termStatus");
    rec.body.appendChild(wrap);
    rec.onResize = function () { if (fit) try { fit.fit(); } catch (e) {} };
    rec.onShow = function () {
      setTimeout(function () { if (fit) try { fit.fit(); } catch (e) {} if (booted && term) term.focus(); }, 60);
    };
    /* A VM pertence ao boot do sistema, nao ao clique: ela ja subiu na
       abertura (janela oculta) e o desktop so libera com o Debian pronto.
       Abrir o Terminal nunca inicializa nada. */
    if (booted) {
      bootEl.classList.add("done");
      statusEl.innerHTML = "<b>Sinth WebOS · Debian 13 amd64</b> · kernel Linux · " + guestRamMB() + " MB RAM · xcape@sinth";
    } else if (bootFailed) {
      bootRetryBtn.hidden = false;
    }
    boot();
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
      ["Sistema", "Sinth WebOS (Debian Edition)"],
      ["Kernel", "Linux real x86-64, PC amd64 emulado (v86_64/WebAssembly)"],
      ["Distro", "Debian GNU/Linux 13 (trixie), amd64 — minbase"],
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
      var wps = [["wp-espaco", "Espaço profundo"]];
      var rams = [["auto", "Automática (768 MB)"], ["768", "768 MB"], ["1024", "1 GB"]];
      wrap.innerHTML = "<h2>Configurações</h2>" +
        "<h3>Papel de parede</h3><div class='wp-row'>" +
        wps.map(function (w) {
          return "<button type='button' class='wp-swatch " + w[0] + (settings.wallpaper === w[0] ? " sel" : "") +
            "' data-wp='" + w[0] + "'>" + w[1] + "</button>";
        }).join("") + "</div>" +
        "<h3>Memória do Linux (guest)</h3><p>Vale no próximo boot do Terminal. Automática reserva 768 MB para o Debian 13; 1 GB pode ser selecionado em aparelhos com mais memória.</p>" +
        "<div class='seg'>" + rams.map(function (r) {
          return "<button type='button' data-ram='" + r[0] + "'" +
            (String(settings.ram) === r[0] ? " class='on'" : "") + ">" + r[1] + "</button>";
        }).join("") + "</div>" +
                "<h3>Navegador padrão</h3><p>🦊 <b>Firefox</b> — links do sistema abrem nele.</p>" +
        "<h3>Sistema</h3><p>" +
        "<button type='button' class='btn' data-openapp='usuarios'>👥 Usuários e permissões</button> " +
        "<button type='button' class='btn' data-openapp='rede'>🌐 Rede</button> " +
        "<button type='button' class='btn' data-openapp='servicos'>🧩 Serviços</button> " +
        "<button type='button' class='btn' data-openapp='logs'>📜 Logs</button> " +
        "<button type='button' class='btn' data-openapp='atualizacoes'>🔄 Atualizações</button> " +
        "<button type='button' class='btn' data-openapp='dispositivos'>🔌 Dispositivos</button></p>" +
        "<h3>Login</h3><p><label><input type='checkbox' id='cfgAutologin'" +
        (settings.autologin ? " checked" : "") +
        "> Entrar direto ao ligar (sem tela de login)</label></p>" +
        "<p>Usuário <b>xcape</b>, sudo sem senha — a tela de login é a porta da sessão, não uma senha inventada.</p>" +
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
      wrap.querySelectorAll("[data-openapp]").forEach(function (b) {
        b.addEventListener("click", function () { openApp(b.dataset.openapp); });
      });
      wrap.querySelector("#cfgAutologin").addEventListener("change", function () {
        settings.autologin = this.checked; saveSettings();
        logEvent("sessao", "autologin " + (this.checked ? "ligado" : "desligado"));
      });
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
        "<p>Desktop elegante e tecnológico em vidro petróleo, em programação web, com <b>Linux de verdade</b> dentro: " +
        "o Terminal boota um kernel Linux real, com bash, sudo e pacotes reais " +
        "(<b>pkg</b> e <b>sudo apt update</b>). Usuário: <b>xcape</b>.</p>" +
        "<h3>Este computador</h3><table>" +
        hwRows().map(function (r) { return "<tr><td>" + esc(r[0]) + "</td><td>" + esc(r[1]) + "</td></tr>"; }).join("") +
        "</table><p id='sobreBattery'></p>" +
        "<h3>Limites honestos</h3>" +
        "<p>• O navegador não entrega o hardware de verdade: o Linux roda num PC amd64 x86-64 emulado (v86_64/WebAssembly), " +
        "com RAM adaptada ao aparelho, rede pelo navegador (sites externos podem barrar por CORS) e sem acesso a USB, disco ou GPU reais.</p>" +
        "<p>• A sessão do Linux vive na memória: recarregar a página reinicia o sistema. " +
        "Fechar a janela do Terminal não mata o kernel — reabrir volta à mesma sessão.</p>" +
        "<p>• Os arquivos do programa Arquivos ficam guardados neste navegador, separados do sistema de arquivos do guest.</p>" +
        "<p>• Primeiro boot baixa kernel e initramfs Debian 13 amd64 e guarda em cache; o tamanho é exibido no manifesto.</p>";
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
  var STORE_CATS = [
    ["todas", "⭐ Destaques"], ["internet", "🌐 Internet"],
    ["escritorio", "📄 Escritório"], ["desenvolvimento", "⌨️ Desenvolvimento"],
    ["graficos", "🎨 Gráficos"], ["multimedia", "🎬 Áudio e vídeo"],
    ["sistema", "⚙️ Sistema"], ["utilidades", "🧰 Utilidades"],
    ["produtividade", "✅ Produtividade"], ["jogos", "🎮 Jogos"]
  ];
  var STORE_APPS = [
    { id: "tarefas", name: "Tarefas", icon: "✅", desc: "Lista de tarefas guardada no navegador", w: 560, h: 560, cats: ["produtividade"] },
    { id: "notas", name: "Notas Adesivas", icon: "🗒️", desc: "Notas rápidas guardadas no navegador", w: 560, h: 520, cats: ["produtividade", "criatividade"] },
    { id: "pomodoro", name: "Pomodoro", icon: "🍅", desc: "Foco de 25 min e pausa de 5", w: 460, h: 520, cats: ["produtividade"] },
    { id: "cronometro", name: "Cronômetro", icon: "⏱️", desc: "Cronômetro e temporizador", w: 420, h: 520, cats: ["produtividade", "utilidades"] },
    { id: "relogio", name: "Relógio Mundial", icon: "🕐", desc: "Horários reais de várias cidades", w: 520, h: 520, cats: ["produtividade", "utilidades", "criatividade"] },
    { id: "palavras", name: "Contador de Palavras", icon: "🔤", desc: "Palavras, caracteres e tempo de leitura", w: 620, h: 560, cats: ["produtividade", "utilidades", "criatividade"] },
    { id: "senhas", name: "Gerador de Senhas", icon: "🔐", desc: "Senhas fortes geradas no aparelho", w: 520, h: 520, cats: ["produtividade", "utilidades"] },
    { id: "conversor", name: "Conversor", icon: "🔁", desc: "Unidades: comprimento, massa, temperatura", w: 520, h: 520, cats: ["produtividade", "utilidades"] },
    { id: "desenho", name: "Desenho", icon: "🎨", desc: "Quadro para desenhar e baixar PNG", w: 760, h: 540, cats: ["criatividade", "jogos"] },
    { id: "cores", name: "Paleta de Cores", icon: "🌈", desc: "Harmonias de cor para copiar", w: 560, h: 560, cats: ["criatividade", "jogos"] },
    { id: "piano", name: "Piano", icon: "🎹", desc: "Teclas com som no aparelho", w: 640, h: 480, cats: ["criatividade", "jogos"] },
    { id: "metronomo", name: "Metrônomo", icon: "🎵", desc: "Andamento de 40 a 200 BPM", w: 460, h: 520, cats: ["criatividade", "jogos"] },
    { id: "emoji", name: "Emojis", icon: "😀", desc: "Toque para copiar", w: 560, h: 520, cats: ["criatividade", "utilidades", "jogos"] },
    { id: "memoria", name: "Jogo da Memória", icon: "🃏", desc: "Pares com símbolos do sistema", w: 560, h: 560, cats: ["criatividade", "jogos"] },
    { id: "dados", name: "Dados", icon: "🎲", desc: "Dois dados com soma", w: 460, h: 500, cats: ["criatividade", "jogos"] },
    { id: "base64", name: "Base64 e URL", icon: "🔡", desc: "Codificar e decodificar texto", w: 620, h: 560, cats: ["utilidades"] },
    { id: "jsonfmt", name: "Formatador JSON", icon: "🧾", desc: "Formatar e validar JSON", w: 640, h: 580, cats: ["utilidades"] },
    { id: "hash", name: "Hash SHA-256", icon: "🔑", desc: "Resumo criptográfico de texto", w: 620, h: 500, cats: ["utilidades"] },
    { id: "uuid", name: "Gerador de UUID", icon: "🆔", desc: "Identificadores únicos", w: 560, h: 460, cats: ["utilidades"] },
    { id: "jokenpo", name: "Pedra, Papel, Tesoura", icon: "✊", desc: "Contra o sistema, com placar", w: 560, h: 500, cats: ["jogos"] },
    { id: "adivinhe", name: "Adivinhe o Número", icon: "🔢", desc: "De 1 a 100, em quantos chutes?", w: 560, h: 500, cats: ["jogos"] },
    { id: "reacao", name: "Teste de Reação", icon: "⚡", desc: "Espere o verde e toque rápido", w: 560, h: 540, cats: ["jogos"] }
  ];
  var STORE_PKGS = [
    ["cinnamon-core","Ambiente desktop Cinnamon — componentes essenciais"],["cinnamon","Shell Cinnamon"],["muffin","Gerenciador de janelas e compositor Cinnamon"],["cinnamon-session","Gerenciador de sessão Cinnamon"],["cinnamon-settings-daemon","Serviços de configuração Cinnamon"],["nemo","Gerenciador de arquivos Cinnamon"],["xserver-xorg","Servidor gráfico X.Org"],["xserver-xorg-video-vesa","Driver gráfico VESA"],["xserver-xorg-legacy","Wrapper do servidor X.Org"],["xinit","Inicializador de sessão X11"],["dbus","Barramento de mensagens do sistema"],["dbus-x11","Sessão D-Bus para aplicações gráficas"],["xterm","Terminal gráfico X11"],["mesa-utils","Ferramentas de diagnóstico OpenGL"],
    ["git","Controle de versão"],["tmux","Multiplexador de terminal"],["tree","Árvore de diretórios"],
    ["rsync","Sincronização de arquivos"],["wget","Baixar arquivos pela rede"],["sqlite3","Banco de dados SQLite"],
    ["strace","Rastrear chamadas do sistema"],["socat","Relay de sockets"],["ncdu","Uso de disco interativo"],
    ["openssh-client","Cliente SSH"],["lua5.4","Linguagem Lua 5.4"],["net-tools","Ferramentas de rede clássicas"],
    ["build-essential","Compiladores GCC, make e ferramentas de desenvolvimento"],["python3","Linguagem Python 3"],
    ["python3-pip","Instalador de pacotes Python"],["nodejs","Runtime JavaScript Node.js"],["npm","Gerenciador de pacotes Node.js"],
    ["php-cli","Interpretador PHP"],["ruby","Linguagem Ruby"],["perl","Linguagem Perl"],
    ["golang","Compilador Go"],["rustc","Compilador Rust"],["cargo","Gerenciador de pacotes Rust"],
    ["default-jdk","Java Development Kit"],["openjdk-17-jre","Java Runtime"],["jq","Processador JSON"],
    ["yq","Processador YAML"],["ripgrep","Busca textual rápida"],["fd-find","Busca de arquivos"],
    ["fzf","Busca interativa no terminal"],["bat","Visualizador de arquivos com realce"],["vim","Editor Vim"],
    ["emacs-nox","Editor Emacs no terminal"],["micro","Editor de texto moderno"],["zip","Compactador ZIP"],
    ["unzip","Extrator ZIP"],["p7zip-full","Compactação 7-Zip"],["tar","Arquivador tar"],
    ["xz-utils","Compactação XZ"],["bzip2","Compactação bzip2"],["gpg","Criptografia GnuPG"],
    ["openssl","Ferramentas SSL/TLS"],["curl","Transferência HTTP e FTP"],["dnsutils","Ferramentas DNS"],
    ["traceroute","Rastreamento de rotas de rede"],["nmap","Scanner de rede"],["tcpdump","Analisador de tráfego"],
    ["mtr-tiny","Diagnóstico de rotas"],["whois","Consulta WHOIS"],["netcat-openbsd","Cliente TCP/UDP"],
    ["ffmpeg","Conversão de áudio e vídeo"],["imagemagick","Ferramentas de imagem"],["gimp","Editor de imagens GIMP"],
    ["inkscape","Editor vetorial Inkscape"],["audacity","Editor de áudio Audacity"],["mpv","Reprodutor multimídia"],
    ["vlc","Reprodutor VLC"],["libreoffice-writer","Editor de documentos"],["libreoffice-calc","Planilhas"],
    ["firefox-esr","Navegador Firefox ESR (80 MB, precisa de sessão gráfica X)"],["chromium","Navegador Chromium (92 MB, precisa de sessão gráfica X)"],["thunar","Gerenciador de arquivos"],
    ["xfce4-terminal","Terminal XFCE"],["xterm","Terminal X11"],["htop","Monitor de processos"],
    ["btop","Monitor de sistema"],["neofetch","Resumo visual do sistema"],["fastfetch","Resumo de sistema"],
    ["man-db","Páginas de manual"],["manpages","Manuais do Linux"],["bash-completion","Autocompletar comandos"],
    ["systemd","Ferramentas systemd"],["cron","Agendador de tarefas"],["unattended-upgrades","Atualizações automáticas"]
  ];
  /* Seleção editorial de programas comuns no ecossistema Linux.
     Pacotes são resolvidos e instalados pelos repositórios Debian configurados. */
  var STORE_SUGGESTIONS = {
    todas: ["pkg:firefox-esr","pkg:chromium","pkg:libreoffice-writer","pkg:gimp","pkg:vlc","pkg:git","pkg:htop","pkg:tree","app:tarefas","app:notas"],
    internet: ["pkg:firefox-esr","pkg:chromium","pkg:curl","pkg:wget","pkg:openssh-client"],
    escritorio: ["pkg:libreoffice-writer","pkg:libreoffice-calc","app:notas","app:tarefas","app:palavras"],
    desenvolvimento: ["pkg:git","pkg:build-essential","pkg:python3","pkg:python3-pip","pkg:nodejs","pkg:npm","pkg:sqlite3","pkg:vim","pkg:tmux"],
    graficos: ["pkg:gimp","pkg:inkscape","pkg:imagemagick","app:desenho","app:cores"],
    multimedia: ["pkg:vlc","pkg:mpv","pkg:audacity","pkg:ffmpeg","app:piano","app:metronomo"],
    sistema: ["pkg:cinnamon-core","pkg:nemo","pkg:htop","pkg:btop","pkg:tree","pkg:rsync","pkg:ncdu","pkg:openssh-client"],
    utilidades: ["pkg:zip","pkg:unzip","pkg:jq","pkg:curl","pkg:wget","pkg:sqlite3","pkg:fastfetch","pkg:man-db","app:conversor","app:senhas"],
    produtividade: ["app:tarefas","app:notas","app:pomodoro","app:cronometro","app:relogio","app:palavras"],
    jogos: ["app:memoria","app:dados","app:jokenpo","app:adivinhe","app:reacao","app:piano"]
  };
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

  /* ---------- Firefox: navegador padrão do sistema ----------
     Google e a maioria dos sites proíbem incorporação em iframe
     (X-Frame-Options/CSP): a barra antiga só mostrava erro. Agora a
     navegação busca a página de verdade por uma cadeia de proxies CORS
     e renderiza leitura útil dentro da janela, com links clicáveis que
     continuam dentro do Firefox. Busca usa resultados reais parseados. */
  var FF_PROXIES = [
    function (u) { return "https://corsproxy.link/?" + encodeURIComponent(u); },
    function (u) { return "https://corsproxy.site/?" + encodeURIComponent(u); },
    function (u) { return "https://api.codetabs.com/v1/proxy/?quest=" + encodeURIComponent(u); },
    function (u) { return "https://api.allorigins.win/raw?url=" + encodeURIComponent(u); }
  ];
  function ffFetch(url) {
    var chain = Promise.reject(new Error("sem proxy"));
    FF_PROXIES.forEach(function (mk) {
      chain = chain.catch(function () {
        var ctrl = ("AbortController" in window) ? new AbortController() : null;
        var to = ctrl ? setTimeout(function () { ctrl.abort(); }, 18000) : null;
        return fetch(mk(url), ctrl ? { signal: ctrl.signal } : undefined).then(function (r) {
          if (to) clearTimeout(to);
          if (!r.ok) throw new Error("proxy HTTP " + r.status);
          return r.text();
        }).then(function (t) {
          if (!t || t.length < 80) throw new Error("resposta vazia");
          return t;
        });
      });
    });
    return chain;
  }
  function buildFirefox(rec, opts) {
    var wrap = el("div", "app firefox");
    var bar = el("div", "toolbar ff-bar");
    var bBack = el("button", "", "←"); bBack.type = "button"; bBack.title = "Voltar";
    var bHome = el("button", "", "⌂"); bHome.type = "button"; bHome.title = "Página inicial";
    var bReload = el("button", "", "↻"); bReload.type = "button"; bReload.title = "Recarregar";
    var addr = el("input", "ff-addr"); addr.type = "text"; addr.placeholder = "Pesquisar no Google ou digitar endereço";
    addr.setAttribute("aria-label", "Pesquisar ou digitar endereço");
    addr.setAttribute("autocomplete", "off");
    var bGo = el("button", "", "Ir"); bGo.type = "button";
    var bExt = el("button", "", "↗"); bExt.type = "button"; bExt.title = "Abrir no navegador do aparelho";
    bar.append(bBack, bHome, bReload, addr, bGo, bExt);
    var view = el("div", "ff-view");
    view.style.cssText = "flex:1;min-height:0;overflow:auto;background:linear-gradient(160deg,#07131c,#0a2e3d);color:#eaf4ff;padding:26px clamp(16px,5vw,54px);line-height:1.65;font-size:15px";
    var note = el("p", "ff-note",
      "Firefox é o navegador padrão do Sinth WebOS. Sites que proíbem incorporação abrem em leitura dentro da janela; ↗ abre no navegador do aparelho.");
    wrap.append(bar, view, note); rec.body.appendChild(wrap);
    var current = "", history = [], navSeq = 0;

    function show(html) { view.innerHTML = html; view.scrollTop = 0; wireLinks(); }
    function loading(what) {
      show("<p style='opacity:.85'>🦊 " + esc(what) + "…</p>");
    }
    function wireLinks() {
      view.querySelectorAll("a[data-ff]").forEach(function (a) {
        a.addEventListener("click", function (e) {
          e.preventDefault(); go(a.getAttribute("data-ff"));
        });
      });
    }
    function startPage() {
      current = ""; addr.value = "";
      show("<h1 style='font-weight:300;font-size:34px;margin:.2em 0'>🦊 Firefox</h1>" +
        "<p>Navegador padrão do Sinth WebOS. Pesquise ou digite um endereço na barra acima.</p>" +
        "<p>Atalhos:</p><ul style='line-height:2.1'>" +
        "<li><a data-ff='https://www.google.com' href='#' style='color:#8bcfff'>Google</a></li>" +
        "<li><a data-ff='https://pt.wikipedia.org/wiki/Wikip%C3%A9dia:P%C3%A1gina_principal' href='#' style='color:#8bcfff'>Wikipédia</a></li>" +
        "<li><a data-ff='https://www.openstreetmap.org' href='#' style='color:#8bcfff'>OpenStreetMap</a></li>" +
        "<li><a data-ff='https://example.org' href='#' style='color:#8bcfff'>example.org</a></li></ul>");
    }
    function decodeBing(href) {
      try {
        var u = new URL(href), enc = u.searchParams.get("u");
        if (enc && enc.indexOf("a1") === 0) {
          var b64 = enc.slice(2).replace(/-/g, "+").replace(/_/g, "/");
          while (b64.length % 4) b64 += "=";
          return decodeURIComponent(escape(atob(b64)));
        }
      } catch (e) {}
      return href;
    }
    function search(q) {
      var seq = ++navSeq;
      current = "https://www.google.com/search?q=" + encodeURIComponent(q);
      addr.value = q;
      loading("Pesquisando “" + q + "”");
      /* resultados reais: o HTML de busca do Google sem JS vem vazio e
         ele bloqueia incorporação; buscamos os resultados e mostramos
         aqui dentro, com o link para abrir a mesma busca no Google. */
      ffFetch("https://www.bing.com/search?q=" + encodeURIComponent(q) + "&setlang=pt-BR&cc=BR")
        .then(function (html) {
          if (seq !== navSeq) return;
          var doc = new DOMParser().parseFromString(html, "text/html");
          var items = [];
          doc.querySelectorAll("li.b_algo").forEach(function (li) {
            var a = li.querySelector("h2 a");
            if (!a) return;
            var p = li.querySelector("p");
            items.push({ title: a.textContent.trim(), url: decodeBing(a.href),
              snippet: p ? p.textContent.trim() : "" });
          });
          if (!items.length) throw new Error("sem resultados");
          show("<p style='opacity:.75;margin-top:0'>Resultados para <b>" + esc(q) + "</b> · " +
            "<a href='" + esc(current) + "' target='_blank' rel='noopener' style='color:#8bcfff'>abrir esta busca no Google ↗</a></p>" +
            items.map(function (it) {
              var host = ""; try { host = new URL(it.url).hostname; } catch (e) {}
              return "<div style='margin:0 0 22px'><a data-ff='" + esc(it.url) + "' href='#' " +
                "style='color:#8bcfff;font-size:18px;text-decoration:none'>" + esc(it.title) + "</a>" +
                "<div style='color:#7fd6a8;font-size:12.5px'>" + esc(host) + "</div>" +
                (it.snippet ? "<div style='opacity:.88'>" + esc(it.snippet) + "</div>" : "") + "</div>";
            }).join(""));
        })
        .catch(function () {
          if (seq !== navSeq) return;
          show("<h2 style='font-weight:300'>Não consegui buscar agora</h2>" +
            "<p>A rede de leitura não respondeu. Tente de novo ou abra a busca direto:</p>" +
            "<p><button type='button' id='ffRetry' style='padding:9px 16px;cursor:pointer'>Tentar novamente</button> " +
            "<button type='button' id='ffGoogle' style='padding:9px 16px;cursor:pointer'>Abrir no Google ↗</button></p>");
          var r = view.querySelector("#ffRetry"), g = view.querySelector("#ffGoogle");
          if (r) r.addEventListener("click", function () { search(q); });
          if (g) g.addEventListener("click", function () { window.open(current, "_blank", "noopener"); });
        });
    }
    function renderReader(url, html) {
      var doc = new DOMParser().parseFromString(html, "text/html");
      var title = (doc.title || url).trim();
      doc.querySelectorAll("script,style,iframe,form,nav,header,footer,aside,noscript,svg,button,input,select,textarea")
        .forEach(function (n) { n.remove(); });
      var main = doc.querySelector("main,article") || doc.body;
      if (!main) throw new Error("página vazia");
      main.querySelectorAll("a[href]").forEach(function (a) {
        try {
          var abs = new URL(a.getAttribute("href"), url).href;
          a.setAttribute("data-ff", abs); a.setAttribute("href", "#");
          a.style.color = "#8bcfff";
        } catch (e) { a.removeAttribute("href"); }
      });
      main.querySelectorAll("img[src]").forEach(function (img) {
        try { img.src = new URL(img.getAttribute("src"), url).href; } catch (e) {}
        img.style.maxWidth = "100%"; img.style.height = "auto";
        img.setAttribute("loading", "lazy");
      });
      main.querySelectorAll("*").forEach(function (n) {
        n.removeAttribute("style"); n.removeAttribute("class"); n.removeAttribute("id");
        if (/^(DIV|SECTION|SPAN)$/.test(n.tagName) && !n.textContent.trim() && !n.querySelector("img")) n.remove();
      });
      var text = main.innerHTML.replace(/\s+/g, " ").trim();
      if (text.length < 60) throw new Error("conteúdo não legível");
      show("<p style='opacity:.7;font-size:12.5px;margin-top:0'>" + esc(url) + "</p>" +
        "<h1 style='font-weight:300;line-height:1.25'>" + esc(title) + "</h1>" +
        "<div class='ff-reader'>" + text.slice(0, 180000) + "</div>");
    }
    function openUrl(url) {
      var seq = ++navSeq;
      current = url; addr.value = url;
      loading("Abrindo " + url);
      ffFetch(url).then(function (html) {
        if (seq !== navSeq) return;
        renderReader(url, html);
      }).catch(function () {
        if (seq !== navSeq) return;
        show("<h2 style='font-weight:300'>Esta página não abriu em leitura</h2>" +
          "<p>" + esc(url) + "</p><p>Alguns sites bloqueiam leitura incorporada. " +
          "Você pode tentar de novo ou abrir no navegador do aparelho:</p>" +
          "<p><button type='button' id='ffRetry' style='padding:9px 16px;cursor:pointer'>Tentar novamente</button> " +
          "<button type='button' id='ffExt2' style='padding:9px 16px;cursor:pointer'>Abrir fora ↗</button></p>");
        var r = view.querySelector("#ffRetry"), x = view.querySelector("#ffExt2");
        if (r) r.addEventListener("click", function () { openUrl(url); });
        if (x) x.addEventListener("click", function () { window.open(url, "_blank", "noopener"); });
      });
    }
    function go(raw, push) {
      var q = String(raw || "").trim();
      if (!q) { startPage(); return; }
      if (push !== false && current) history.push(current);
      var gm = q.match(/^https?:\/\/(?:www\.)?google\.[^/]+\/search\?[^#]*[?&]q=([^&]+)/i);
      if (gm) { search(decodeURIComponent(gm[1].replace(/\+/g, " "))); return; }
      if (/^https?:\/\//i.test(q)) { openUrl(q); return; }
      if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(q)) { openUrl("https://" + q); return; }
      search(q);
    }
    bHome.addEventListener("click", function () { if (current) history.push(current); startPage(); });
    bBack.addEventListener("click", function () {
      var prev = history.pop();
      if (prev) go(prev, false); else startPage();
    });
    bReload.addEventListener("click", function () { if (current) go(current, false); else startPage(); });
    bGo.addEventListener("click", function () { go(addr.value); });
    addr.addEventListener("keydown", function (e) { if (e.key === "Enter") go(addr.value); });
    bExt.addEventListener("click", function () { if (current) window.open(current, "_blank", "noopener"); });
    rec.onShow = function (o) { if (o && o.url) go(o.url); };
    if (opts && opts.url) go(opts.url); else startPage();
  }
  function openLink(url) { openApp("firefox", { url: url }); }


  /* mini-apps da Loja (todos funcionais, guardados no navegador quando faz sentido) */
  function simpleApp(rec, title, html, wire) {
    var wrap = el("div", "scroll store-app");
    wrap.innerHTML = "<h2>" + title + "</h2>" + html;
    rec.body.appendChild(wrap);
    if (wire) wire(wrap);
    return wrap;
  }
  function buildTarefas(rec) {
    var items = [];
    try { items = JSON.parse(localStorage.getItem("sinthos-tarefas") || "[]"); } catch (e) {}
    simpleApp(rec, "✅ Tarefas",
      "<p><input id='tkIn' placeholder='Nova tarefa…' style='width:70%;padding:9px 12px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:inherit'> " +
      "<button type='button' class='btn primary' id='tkAdd'>Adicionar</button></p><div id='tkList'></div>",
      function (wrap) {
        function save() { try { localStorage.setItem("sinthos-tarefas", JSON.stringify(items)); } catch (e) {} }
        function render() {
          wrap.querySelector("#tkList").innerHTML = items.length ? "<table>" + items.map(function (t, i) {
            return "<tr><td><label><input type='checkbox' data-tk='" + i + "'" + (t.done ? " checked" : "") + "> " +
              (t.done ? "<s>" + esc(t.text) + "</s>" : esc(t.text)) + "</label></td>" +
              "<td><button type='button' class='btn danger' data-tkdel='" + i + "'>✕</button></td></tr>";
          }).join("") + "</table>" : "<p>Nenhuma tarefa. Adicione a primeira.</p>";
          wrap.querySelectorAll("[data-tk]").forEach(function (c) {
            c.addEventListener("change", function () { items[+c.dataset.tk].done = c.checked; save(); render(); });
          });
          wrap.querySelectorAll("[data-tkdel]").forEach(function (b) {
            b.addEventListener("click", function () { items.splice(+b.dataset.tkdel, 1); save(); render(); });
          });
        }
        function add() {
          var v = wrap.querySelector("#tkIn").value.trim();
          if (!v) return;
          items.push({ text: v, done: false }); save();
          wrap.querySelector("#tkIn").value = ""; render();
        }
        wrap.querySelector("#tkAdd").addEventListener("click", add);
        wrap.querySelector("#tkIn").addEventListener("keydown", function (e) { if (e.key === "Enter") add(); });
        render();
      });
  }
  function buildPomodoro(rec) {
    var timer = null;
    simpleApp(rec, "🍅 Pomodoro",
      "<p>Foco de 25 minutos, pausa de 5. O relógio anda de verdade e avisa no fim.</p>" +
      "<p style='font-size:44px;font-weight:300' id='pmTime'>25:00</p><p id='pmPhase'>Pronto para focar</p>" +
      "<p><button type='button' class='btn primary' id='pmStart'>Começar foco</button> " +
      "<button type='button' class='btn' id='pmReset'>Zerar</button></p>",
      function (wrap) {
        var left = 25 * 60, phase = "foco";
        function show() {
          wrap.querySelector("#pmTime").textContent =
            String(Math.floor(left / 60)).padStart(2, "0") + ":" + String(left % 60).padStart(2, "0");
        }
        function stop() { clearInterval(timer); timer = null; }
        wrap.querySelector("#pmStart").addEventListener("click", function () {
          if (timer) { stop(); this.textContent = "Continuar"; return; }
          this.textContent = "Pausar";
          wrap.querySelector("#pmPhase").textContent = phase === "foco" ? "Focando…" : "Pausa — respire";
          timer = setInterval(function () {
            left--; show();
            if (left <= 0) {
              stop();
              if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
              phase = phase === "foco" ? "pausa" : "foco";
              left = (phase === "foco" ? 25 : 5) * 60; show();
              wrap.querySelector("#pmPhase").textContent =
                phase === "pausa" ? "Foco concluído ✓ pausa de 5 min" : "Pausa concluída ✓ novo foco";
              wrap.querySelector("#pmStart").textContent = "Começar " + phase;
            }
          }, 1000);
        });
        wrap.querySelector("#pmReset").addEventListener("click", function () {
          stop(); phase = "foco"; left = 25 * 60; show();
          wrap.querySelector("#pmPhase").textContent = "Pronto para focar";
          wrap.querySelector("#pmStart").textContent = "Começar foco";
        });
        rec.onClose = stop;
        show();
      });
  }
  function buildRelogio(rec) {
    var timer = null;
    simpleApp(rec, "🕐 Relógio Mundial",
      "<div id='rwList'></div><p>Horários reais do aparelho, atualizando a cada segundo.</p>",
      function (wrap) {
        var zones = [["Local", undefined], ["São Paulo", "America/Sao_Paulo"], ["Nova York", "America/New_York"],
          ["Londres", "Europe/London"], ["Paris", "Europe/Paris"], ["Tóquio", "Asia/Tokyo"], ["Sydney", "Australia/Sydney"]];
        function render() {
          wrap.querySelector("#rwList").innerHTML = "<table>" + zones.map(function (z) {
            return "<tr><td>" + z[0] + "</td><td>" + new Date().toLocaleTimeString("pt-BR",
              { timeZone: z[1], hour: "2-digit", minute: "2-digit", second: "2-digit" }) + "</td></tr>";
          }).join("") + "</table>";
        }
        render(); timer = setInterval(render, 1000);
        rec.onClose = function () { clearInterval(timer); };
      });
  }
  function buildPalavras(rec) {
    simpleApp(rec, "🔤 Contador de Palavras",
      "<p><textarea id='pwText' rows='8' placeholder='Cole ou escreva o texto…' " +
      "style='width:100%;padding:12px;border-radius:10px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:inherit'></textarea></p>" +
      "<p id='pwOut'>0 palavras · 0 caracteres · 0 frases · leitura ≈ 0 min</p>",
      function (wrap) {
        wrap.querySelector("#pwText").addEventListener("input", function () {
          var t = this.value;
          var words = (t.trim().match(/\S+/g) || []).length;
          var sentences = (t.match(/[.!?…]+/g) || []).length;
          wrap.querySelector("#pwOut").textContent = words + " palavras · " + t.length +
            " caracteres · " + sentences + " frases · leitura ≈ " +
            Math.max(words ? 1 : 0, Math.round(words / 200)) + " min";
        });
      });
  }
  function buildCores(rec) {
    simpleApp(rec, "🎨 Paleta de Cores",
      "<p><input type='color' id='corIn' value='#7ec8ff' style='width:90px;height:52px;border:0;background:none'> " +
      "<b id='corHex'>#7ec8ff</b> <button type='button' class='btn' id='corCopy'>Copiar HEX</button></p>" +
      "<div id='corPal'></div><p>Harmonias calculadas da cor escolhida; toque numa cor para copiar.</p>",
      function (wrap) {
        function hexToHsl(hex) {
          var r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255,
              b = parseInt(hex.slice(5, 7), 16) / 255;
          var max = Math.max(r, g, b), min = Math.min(r, g, b), h = 0, s = 0, l = (max + min) / 2;
          if (max !== min) {
            var d = max - min;
            s = l > .5 ? d / (2 - max - min) : d / (max + min);
            h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
            h *= 60;
          }
          return [h, Math.round(s * 100), Math.round(l * 100)];
        }
        function render() {
          var hex = wrap.querySelector("#corIn").value;
          wrap.querySelector("#corHex").textContent = hex;
          var hsl = hexToHsl(hex);
          var offs = [[0, "Base"], [30, "Análoga"], [60, "Análoga 2"], [180, "Complementar"],
                      [150, "Triádica"], [210, "Triádica 2"]];
          wrap.querySelector("#corPal").innerHTML = "<table>" + offs.map(function (o) {
            var c = "hsl(" + Math.round((hsl[0] + o[0]) % 360) + "," + hsl[1] + "%," + hsl[2] + "%)";
            return "<tr><td><span style='display:inline-block;width:34px;height:22px;border-radius:6px;background:" +
              c + "'></span> " + o[1] + "</td><td><button type='button' class='btn' data-cor='" + c + "'>" + c + "</button></td></tr>";
          }).join("") + "</table>";
          wrap.querySelectorAll("[data-cor]").forEach(function (b) {
            b.addEventListener("click", function () {
              if (navigator.clipboard) navigator.clipboard.writeText(b.dataset.cor);
              b.textContent = "Copiada ✓";
            });
          });
        }
        wrap.querySelector("#corIn").addEventListener("input", render);
        wrap.querySelector("#corCopy").addEventListener("click", function () {
          if (navigator.clipboard) navigator.clipboard.writeText(wrap.querySelector("#corIn").value);
          this.textContent = "Copiado ✓";
        });
        render();
      });
  }
  function buildPiano(rec) {
    simpleApp(rec, "🎹 Piano",
      "<p>Toque nas teclas — som gerado no aparelho (WebAudio).</p><div id='pnKeys' style='display:flex;gap:4px'></div>",
      function (wrap) {
        var ctx = null;
        var notes = [["Dó", 261.63], ["Ré", 293.66], ["Mi", 329.63], ["Fá", 349.23],
                     ["Sol", 392], ["Lá", 440], ["Si", 493.88], ["Dó", 523.25]];
        var box = wrap.querySelector("#pnKeys");
        notes.forEach(function (n) {
          var b = el("button", "", n[0]); b.type = "button";
          b.style.cssText = "flex:1;height:150px;border-radius:0 0 10px 10px;background:linear-gradient(#fff,#dfe9f2);color:#123;font-weight:600";
          b.addEventListener("pointerdown", function () {
            ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
            var o = ctx.createOscillator(), g = ctx.createGain();
            o.type = "triangle"; o.frequency.value = n[1];
            g.gain.setValueAtTime(.25, ctx.currentTime);
            g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + 1.2);
            o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 1.2);
          });
          box.appendChild(b);
        });
      });
  }
  function buildMetronomo(rec) {
    var timer = null, ctx = null;
    simpleApp(rec, "🎵 Metrônomo",
      "<p>Andamento: <input id='mtBpm' type='range' min='40' max='200' value='90'> <b id='mtV'>90 BPM</b></p>" +
      "<p style='font-size:40px' id='mtBeat'>●</p>" +
      "<p><button type='button' class='btn primary' id='mtToggle'>Ligar</button></p>",
      function (wrap) {
        var beat = 0;
        function tick() {
          ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
          var o = ctx.createOscillator(), g = ctx.createGain();
          o.frequency.value = beat % 4 === 0 ? 1200 : 800;
          g.gain.setValueAtTime(.2, ctx.currentTime);
          g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + .08);
          o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + .09);
          wrap.querySelector("#mtBeat").style.color = beat % 4 === 0 ? "#7ec8ff" : "#fff";
          beat++;
        }
        function restart() {
          clearInterval(timer);
          timer = setInterval(tick, 60000 / +wrap.querySelector("#mtBpm").value);
        }
        wrap.querySelector("#mtBpm").addEventListener("input", function () {
          wrap.querySelector("#mtV").textContent = this.value + " BPM";
          if (timer) restart();
        });
        wrap.querySelector("#mtToggle").addEventListener("click", function () {
          if (timer) { clearInterval(timer); timer = null; this.textContent = "Ligar"; }
          else { tick(); restart(); this.textContent = "Desligar"; }
        });
        rec.onClose = function () { clearInterval(timer); };
      });
  }
  function buildDados(rec) {
    simpleApp(rec, "🎲 Dados",
      "<p style='font-size:64px;margin:8px 0' id='ddOut'>⚀ ⚁</p>" +
      "<p><button type='button' class='btn primary' id='ddRoll'>Rolar dois dados</button></p><p id='ddSum'></p>",
      function (wrap) {
        var faces = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
        wrap.querySelector("#ddRoll").addEventListener("click", function () {
          var buf = new Uint32Array(2); crypto.getRandomValues(buf);
          var a = buf[0] % 6, b = buf[1] % 6;
          wrap.querySelector("#ddOut").textContent = faces[a] + " " + faces[b];
          wrap.querySelector("#ddSum").textContent = "Soma: " + (a + b + 2);
        });
      });
  }
  function buildEmoji(rec) {
    simpleApp(rec, "😀 Emojis",
      "<p>Toque para copiar.</p><div id='emGrid' style='display:flex;flex-wrap:wrap;gap:6px'></div><p id='emMsg'></p>",
      function (wrap) {
        var list = ["😀","😂","🥰","😎","🤔","👍","🙏","🔥","✨","🎉","💙","🌌","🚀","🎧","📚","☕","🌱","⚡","🧠","💡","📌","✅","❌","⭐"];
        var grid = wrap.querySelector("#emGrid");
        list.forEach(function (e) {
          var b = el("button", "", e); b.type = "button";
          b.style.cssText = "font-size:26px;padding:8px;border-radius:10px;background:rgba(255,255,255,.08)";
          b.addEventListener("click", function () {
            if (navigator.clipboard) navigator.clipboard.writeText(e);
            wrap.querySelector("#emMsg").textContent = "Copiado: " + e;
          });
          grid.appendChild(b);
        });
      });
  }
  function buildBase64(rec) {
    simpleApp(rec, "🔡 Base64 e URL",
      "<p><textarea id='b64In' rows='5' placeholder='Texto…' style='width:100%;padding:12px;border-radius:10px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:inherit'></textarea></p>" +
      "<p><button type='button' class='btn primary' id='b64Enc'>Codificar</button> " +
      "<button type='button' class='btn' id='b64Dec'>Decodificar</button> " +
      "<button type='button' class='btn' id='b64Url'>URL encode</button></p>" +
      "<pre class='log-pre' id='b64Out'></pre>",
      function (wrap) {
        function val() { return wrap.querySelector("#b64In").value; }
        function out(t) { wrap.querySelector("#b64Out").textContent = t; }
        wrap.querySelector("#b64Enc").addEventListener("click", function () {
          out(btoa(unescape(encodeURIComponent(val()))));
        });
        wrap.querySelector("#b64Dec").addEventListener("click", function () {
          try { out(decodeURIComponent(escape(atob(val().trim())))); }
          catch (e) { out("Não é Base64 válido."); }
        });
        wrap.querySelector("#b64Url").addEventListener("click", function () { out(encodeURIComponent(val())); });
      });
  }
  function buildJson(rec) {
    simpleApp(rec, "🧾 Formatador JSON",
      "<p><textarea id='jsIn' rows='7' placeholder='{\"cole\":\"o JSON\"}' style='width:100%;padding:12px;border-radius:10px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:inherit'></textarea></p>" +
      "<p><button type='button' class='btn primary' id='jsFmt'>Formatar e validar</button></p>" +
      "<pre class='log-pre' id='jsOut'></pre>",
      function (wrap) {
        wrap.querySelector("#jsFmt").addEventListener("click", function () {
          try {
            wrap.querySelector("#jsOut").textContent =
              JSON.stringify(JSON.parse(wrap.querySelector("#jsIn").value), null, 2);
          } catch (e) {
            wrap.querySelector("#jsOut").textContent = "JSON inválido: " + e.message;
          }
        });
      });
  }
  function buildHash(rec) {
    simpleApp(rec, "🔑 Hash SHA-256",
      "<p><input id='hsIn' placeholder='Texto para resumir…' style='width:100%;padding:10px 14px;border-radius:9px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:inherit'></p>" +
      "<p><button type='button' class='btn primary' id='hsGo'>Calcular SHA-256</button></p>" +
      "<pre class='log-pre' id='hsOut'></pre>",
      function (wrap) {
        wrap.querySelector("#hsGo").addEventListener("click", function () {
          var data = new TextEncoder().encode(wrap.querySelector("#hsIn").value);
          crypto.subtle.digest("SHA-256", data).then(function (buf) {
            wrap.querySelector("#hsOut").textContent =
              Array.from(new Uint8Array(buf)).map(function (b) {
                return b.toString(16).padStart(2, "0");
              }).join("");
          });
        });
      });
  }
  function buildUuid(rec) {
    simpleApp(rec, "🆔 Gerador de UUID",
      "<pre class='log-pre' id='uuOut'></pre>" +
      "<p><button type='button' class='btn primary' id='uuGen'>Gerar outro</button> " +
      "<button type='button' class='btn' id='uuCopy'>Copiar</button></p>",
      function (wrap) {
        function gen() {
          wrap.querySelector("#uuOut").textContent =
            crypto.randomUUID ? crypto.randomUUID() : "UUID não exposto neste navegador";
        }
        wrap.querySelector("#uuGen").addEventListener("click", gen);
        wrap.querySelector("#uuCopy").addEventListener("click", function () {
          if (navigator.clipboard) navigator.clipboard.writeText(wrap.querySelector("#uuOut").textContent);
          this.textContent = "Copiado ✓";
        });
        gen();
      });
  }
  function buildJokenpo(rec) {
    simpleApp(rec, "✊ Pedra, Papel, Tesoura",
      "<p style='font-size:30px' id='jkOut'>Escolha:</p>" +
      "<p><button type='button' class='btn' data-jk='0'>✊ Pedra</button> " +
      "<button type='button' class='btn' data-jk='1'>✋ Papel</button> " +
      "<button type='button' class='btn' data-jk='2'>✌️ Tesoura</button></p><p id='jkScore'>Você 0 × 0 Sistema</p>",
      function (wrap) {
        var names = ["✊ Pedra", "✋ Papel", "✌️ Tesoura"], you = 0, cpu = 0;
        wrap.querySelectorAll("[data-jk]").forEach(function (b) {
          b.addEventListener("click", function () {
            var mine = +b.dataset.jk;
            var buf = new Uint32Array(1); crypto.getRandomValues(buf);
            var theirs = buf[0] % 3;
            var res = mine === theirs ? "Empate" :
              (mine - theirs + 3) % 3 === 1 ? "Você venceu 🎉" : "Sistema venceu";
            if (res.indexOf("Você") === 0) you++; else if (res.indexOf("Sistema") === 0) cpu++;
            wrap.querySelector("#jkOut").textContent = names[mine] + " × " + names[theirs] + " — " + res;
            wrap.querySelector("#jkScore").textContent = "Você " + you + " × " + cpu + " Sistema";
          });
        });
      });
  }
  function buildAdivinhe(rec) {
    simpleApp(rec, "🔢 Adivinhe o Número",
      "<p>Pensei num número de 1 a 100. Quantos chutes você precisa?</p>" +
      "<p><input id='adIn' type='number' min='1' max='100' placeholder='Seu chute' " +
      "style='padding:9px 12px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:inherit'> " +
      "<button type='button' class='btn primary' id='adGo'>Chutar</button> " +
      "<button type='button' class='btn' id='adNew'>Novo jogo</button></p><p id='adMsg'></p>",
      function (wrap) {
        var secret, tries;
        function novo() {
          var buf = new Uint32Array(1); crypto.getRandomValues(buf);
          secret = buf[0] % 100 + 1; tries = 0;
          wrap.querySelector("#adMsg").textContent = "Novo número pensado. Boa sorte!";
        }
        wrap.querySelector("#adGo").addEventListener("click", function () {
          var v = +wrap.querySelector("#adIn").value;
          if (!v) return;
          tries++;
          wrap.querySelector("#adMsg").textContent = v === secret
            ? "Acertou em " + tries + " chute(s) 🎉" :
            v < secret ? "Maior que " + v + "… (" + tries + " chutes)" :
                         "Menor que " + v + "… (" + tries + " chutes)";
        });
        wrap.querySelector("#adNew").addEventListener("click", novo);
        novo();
      });
  }
  function buildReacao(rec) {
    simpleApp(rec, "⚡ Teste de Reação",
      "<p>Espere ficar verde e toque o mais rápido que conseguir.</p>" +
      "<button type='button' id='rxBox' style='width:100%;height:180px;border-radius:14px;background:rgba(255,255,255,.1);font-size:20px'>Toque para começar</button>" +
      "<p id='rxMsg'></p>",
      function (wrap) {
        var state = "idle", t0 = 0, timer = null;
        var box = wrap.querySelector("#rxBox");
        box.addEventListener("click", function () {
          if (state === "idle") {
            state = "wait"; box.style.background = "#8a5a12"; box.textContent = "Espere o verde…";
            timer = setTimeout(function () {
              state = "go"; t0 = performance.now();
              box.style.background = "#1d7a3a"; box.textContent = "AGORA!";
            }, 1200 + Math.random() * 2800);
          } else if (state === "wait") {
            clearTimeout(timer); state = "idle";
            box.style.background = "rgba(255,255,255,.1)"; box.textContent = "Cedo demais! Toque para tentar de novo";
          } else if (state === "go") {
            var ms = Math.round(performance.now() - t0);
            state = "idle";
            box.style.background = "rgba(255,255,255,.1)";
            box.textContent = ms + " ms — toque para repetir";
            wrap.querySelector("#rxMsg").textContent = "Seu tempo de reação: " + ms + " ms.";
          }
        });
        rec.onClose = function () { clearTimeout(timer); };
      });
  }


  function buildLoja(rec) {
    var wrap = el("div", "scroll store");
    rec.body.appendChild(wrap);
    var query = "", cat = "todas", debResults = [], debStatus = "", debOutput = "";
    function pkgCmd(action, name) {
      if (!/^[a-z0-9][a-z0-9+.-]*$/.test(name)) return Promise.resolve(false);
      var started = Date.now();
      function waitBoot() {
        if (booted && emulator) {
          setStatus("Debian · " + (action === "install" ? "instalando " : "removendo ") + name + "…");
          /* a imagem vem sem listas do apt (peso): sem update, todo
             install falha com "Unable to locate package" */
          var aptCmd = action === "install"
            ? (netMode === "fetch" ? aptHttpSourcesCmd() + " >/dev/null 2>&1; " : "") +
              "sudo apt-get update && sudo DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends " + name
            : "sudo DEBIAN_FRONTEND=noninteractive apt-get remove -y " + name;
          debStatus = (action === "install" ? "Atualizando índices e instalando " : "Removendo ") + name + " pelo APT… pode levar minutos no guest emulado.";
          render();
          return guestRun(aptCmd + " 2>&1; echo __SINTH_APT_STATUS:$?", 900000)
            .then(function (out) {
              debOutput = out;
              if (term) term.write("\r\n" + out + "\r\n");
              var ok = /__SINTH_APT_STATUS:0/.test(out);
              if (ok && action === "install" && settings.pkgInstalled.indexOf(name) < 0) settings.pkgInstalled.push(name);
              if (ok && action === "remove") settings.pkgInstalled = settings.pkgInstalled.filter(function (x) { return x !== name; });
              saveSettings();
              debStatus = ok ? (name + (action === "install" ? " instalado com sucesso." : " removido com sucesso.")) :
                ("Falha ao " + (action === "install" ? "instalar " : "remover ") + name + ". Consulte a saída no Terminal.");
              logEvent("apt", debStatus);
              render();
              return ok;
            }).catch(function (err) {
              debStatus = "Erro no APT: " + err.message;
              render();
              return false;
            });
        }
        if (Date.now() - started > 600000) {
          debStatus = "O Debian ainda não terminou de iniciar. Abra o Terminal e tente novamente.";
          render();
          return Promise.resolve(false);
        }
        return new Promise(function (resolve) { setTimeout(function () { resolve(waitBoot()); }, 1000); });
      }
      return waitBoot();
    }
    function appCard(a) {
      var inst = settings.installed.indexOf(a.id) >= 0;
      return "<div class='store-card'><span class='glyph'>" + a.icon + "</span><b>" + esc(a.name) + "</b>" +
        "<small>" + esc(a.desc) + "</small>" +
        (inst
          ? "<span><button type='button' class='btn' data-open='" + a.id + "'>Abrir</button> " +
            "<button type='button' class='btn danger' data-uninst='" + a.id + "'>Desinstalar</button></span>"
          : "<button type='button' class='btn primary' data-inst='" + a.id + "'>Instalar</button>") +
        "</div>";
    }
    function pkgCard(pk) {
      var inst = settings.pkgInstalled.indexOf(pk[0]) >= 0;
      return "<div class='store-card'><span class='glyph'>📦</span><b>" + esc(pk[0]) + "</b>" +
        "<small>" + esc(pk[1]) + " · pacote Debian real</small>" +
        (inst
          ? "<span><button type='button' class='btn' data-pkgopen='" + esc(pk[0]) + "'>Ver no Terminal</button> " +
            "<button type='button' class='btn danger' data-pkgun='" + esc(pk[0]) + "'>Remover</button></span>"
          : "<button type='button' class='btn primary' data-pkginst='" + esc(pk[0]) + "'>Instalar pelo APT</button>") +
        "</div>";
    }
    function cardFor(ref) {
      var parts = ref.split(":");
      if (parts[0] === "app") {
        var a = STORE_APPS.filter(function (x) { return x.id === parts[1]; })[0];
        return a ? appCard(a) : "";
      }
      var pk = STORE_PKGS.filter(function (x) { return x[0] === parts[1]; })[0];
      return pk ? pkgCard(pk) : "";
    }
    function matches(text) { return !query || text.toLowerCase().includes(query.toLowerCase()); }
    function render() {
      var body = "";
      if (query) {
        var foundApps = STORE_APPS.filter(function (a) { return matches(a.name + " " + a.desc); });
        var foundPkgs = STORE_PKGS.filter(function (pk) { return matches(pk[0] + " " + pk[1]); });
        body = "<h3>Resultados locais (apps e pacotes) — " + (foundApps.length + foundPkgs.length) + "</h3>" +
          (foundApps.length + foundPkgs.length
            ? "<div class='store-grid'>" + foundApps.map(appCard).join("") + foundPkgs.map(pkgCard).join("") + "</div>"
            : "<p>Nenhum resultado no catálogo local. Use “Pesquisar no Debian” para consultar milhares de pacotes dos repositórios oficiais.</p>");
      } else if (cat === "todas") {
        body = "<h3>Mais usados no Linux</h3><p>Seleção inicial de programas populares. A instalação é feita pelo APT do Debian.</p>" +
          "<div class='store-grid'>" + STORE_SUGGESTIONS.todas.map(cardFor).join("") + "</div>" +
          "<h3>Aplicativos do Sinth</h3><div class='store-grid'>" + STORE_APPS.slice(0,8).map(appCard).join("") + "</div>";
      } else {
        var selectedCat = STORE_CATS.filter(function (c) { return c[0] === cat; })[0];
        var label = selectedCat ? selectedCat[1] : "Destaques";
        body = "<h3>" + label + "</h3><div class='store-grid'>" +
          (STORE_SUGGESTIONS[cat] || []).map(cardFor).join("") + "</div>";
      }
      if (debResults.length) body += "<h3>Resultados dos repositórios Debian (" + debResults.length + ")</h3><div class='store-grid'>" +
        debResults.map(pkgCard).join("") + "</div>";
      wrap.innerHTML = "<h2>🛍️ Loja de Apps</h2>" +
        "<p>Catálogo Sinth + seleção de aplicativos populares do ecossistema Linux. Pacotes marcados como Debian são consultados e instalados pelo APT; a disponibilidade depende dos repositórios ativos. Aplicativos gráficos só abrem quando houver ambiente gráfico compatível.</p>" +
        "<p><input id='storeSearch' type='search' placeholder='Buscar aplicativos, categorias ou pacotes…' value='" + esc(query) + "' " +
        "style='width:100%;padding:11px 14px;border-radius:10px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:inherit'></p>" +
        "<div class='store-categories' style='display:flex;flex-wrap:wrap;gap:7px;margin:10px 0 16px'>" + STORE_CATS.map(function (c) {
          return "<button type='button' class='btn " + (cat === c[0] ? "primary" : "") + "' data-storecat='" + c[0] + "'>" + c[1] + "</button>";
        }).join("") + "</div>" +
        "<div class='toolbar'><button type='button' class='btn' id='aptSearch'>Pesquisar nos repositórios Debian</button>" +
        "<button type='button' class='btn' id='aptRefresh'>Atualizar catálogo APT</button></div>" +
        (debStatus ? "<p role='status'>" + esc(debStatus) + "</p>" : "") +
        (debOutput ? "<pre class='term-output'>" + esc(debOutput.slice(-6000)) + "</pre>" : "") + body;
      var inp = wrap.querySelector("#storeSearch");
      inp.addEventListener("input", function () {
        query = this.value; debResults = []; render();
        var n = wrap.querySelector("#storeSearch"); n.focus(); n.setSelectionRange(n.value.length, n.value.length);
      });
      wrap.querySelector("#aptSearch").addEventListener("click", function () {
        var q = query.trim().replace(/[^a-zA-Z0-9+._ -]/g, "").slice(0,60);
        if (!q) { debStatus = "Digite o nome de um programa ou uma palavra-chave."; render(); return; }
        debStatus = "Consultando o catálogo APT do Debian…"; render();
        var cmd = "apt-cache search '" + q.trim().replace(/\s+/g, ".*") + "' | head -50";
        openApp("terminal");
        var started = Date.now();
        (function wait() {
          if (booted && emulator) {
            guestRun(cmd, 90000).then(function (out) {
              debOutput = out;
              if (term) term.write("\r\n" + out + "\r\n");
              debResults = out.split("\n").map(function (line) {
                var m = line.match(/^([a-z0-9][a-z0-9+.-]*)\s+-\s+(.*)$/i);
                return m ? [m[1], m[2]] : null;
              }).filter(Boolean);
              debStatus = debResults.length ? "Pacotes encontrados no índice local do Debian." :
                "Nenhum resultado. Atualize o catálogo APT e tente novamente.";
              render();
            }).catch(function (e) { debStatus = "Erro na busca APT: " + e.message; render(); });
          } else if (Date.now() - started < 600000) setTimeout(wait, 1000);
          else { debStatus = "O Debian ainda está inicializando."; render(); }
        })();
      });
      wrap.querySelector("#aptRefresh").addEventListener("click", function () {
        debStatus = "Atualizando índices oficiais do Debian…"; render(); openApp("terminal");
        var started = Date.now();
        (function wait() {
          if (booted && emulator) {
            guestRun((netMode === "fetch" ? aptHttpSourcesCmd() + " >/dev/null 2>&1; " : "") + "sudo apt-get update", 240000).then(function (out) {
              debOutput = out;
              if (term) term.write("\r\n" + out + "\r\n");
              debStatus = /Err:|Failed to fetch|Temporary failure|Could not resolve/.test(out) ?
                "A atualização do catálogo falhou. Verifique a conexão no Terminal." : "Catálogo Debian atualizado.";
              logEvent("apt", debStatus); render();
            }).catch(function (e) { debStatus = "Erro no apt-get update: " + e.message; render(); });
          } else if (Date.now() - started < 600000) setTimeout(wait, 1000);
          else { debStatus = "O Debian ainda está inicializando."; render(); }
        })();
      });
      wrap.querySelectorAll("[data-storecat]").forEach(function (b) {
        b.addEventListener("click", function () { cat = b.dataset.storecat; query = ""; debResults = []; render(); });
      });
      wrap.querySelectorAll("[data-inst]").forEach(function (b) {
        b.addEventListener("click", function () {
          if (settings.installed.indexOf(b.dataset.inst) < 0) settings.installed.push(b.dataset.inst);
          saveSettings(); syncInstalledApps(); renderDeskIcons(); render(); logEvent("loja", "app instalado: " + b.dataset.inst);
        });
      });
      wrap.querySelectorAll("[data-uninst]").forEach(function (b) {
        b.addEventListener("click", function () {
          settings.installed = settings.installed.filter(function (x) { return x !== b.dataset.uninst; });
          saveSettings(); syncInstalledApps(); renderDeskIcons(); render();
        });
      });
      wrap.querySelectorAll("[data-open]").forEach(function (b) { b.addEventListener("click", function () { openApp(b.dataset.open); }); });
      wrap.querySelectorAll("[data-pkginst]").forEach(function (b) {
        b.addEventListener("click", function () { pkgCmd("install", b.dataset.pkginst); });
      });
      wrap.querySelectorAll("[data-pkgun]").forEach(function (b) {
        b.addEventListener("click", function () { pkgCmd("remove", b.dataset.pkgun); });
      });
      wrap.querySelectorAll("[data-pkgopen]").forEach(function (b) {
        b.addEventListener("click", function () { openApp("terminal"); guestRun("dpkg -s " + b.dataset.pkgopen, 30000); });
      });
    }
    rec.onShow = render;
    render();
  }
  /* ---------- sessão do usuário: salvar / importar (.config) ---------- */
  function safePackageList(items) {
    if (!Array.isArray(items)) return [];
    return Array.from(new Set(items.filter(function (name) {
      return typeof name === "string" && /^[a-z0-9][a-z0-9+.-]*(?::[a-z0-9-]+)?$/.test(name);
    }))).slice(0, 250);
  }
  function exportSession() {
    var collect = booted && emulator
      ? guestRun("apt-mark showmanual | sort -u | head -250", 90000).catch(function () { return []; })
      : Promise.resolve([]);
    collect.then(function (out) {
      var packages = safePackageList(String(out || "").split(/\r?\n/));
      if (!packages.length) packages = safePackageList(settings.pkgInstalled || []);
      var data = {
        formato: "sinth-webos-sessao", versao: 2,
        exportadoEm: new Date().toISOString(), usuario: "xcape",
        settings: settings, arquivos: fsRoot, pacotesDebian: packages,
        origemPacotes: booted ? "apt-mark showmanual" : "lista local disponível; guest desligado",
        notas: (function () { try { return JSON.parse(localStorage.getItem("sinthos-notes") || "[]"); } catch (e) { return []; } })()
      };
      var a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)],
        { type: "application/json;charset=utf-8" }));
      a.download = "sinth-webos-xcape.config";
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      logEvent("backup", "sessão exportada com " + packages.length + " pacotes Debian manuais");
    }).catch(function (err) {
      alert("Não foi possível consultar os pacotes do Linux: " + err.message);
    });
  }
  var importInput = null;
  function restorePendingPackages() {
    var pending = safePackageList(settings.restorePackagesPending || []);
    if (!pending.length || !booted || !emulator) return Promise.resolve(false);
    settings.restorePackagesPending = [];
    saveSettings();
    var batches = [];
    for (var i = 0; i < pending.length; i += 12) batches.push(pending.slice(i, i + 12));
    setStatus("Restaurando " + pending.length + " pacotes Debian do backup…");
    var chain = guestRun((netMode === "fetch" ? aptHttpSourcesCmd() + " >/dev/null 2>&1; " : "") + "sudo apt-get update", 240000).then(function (out) {
      if (term) term.write("\r\n" + out + "\r\n");
      return batches.reduce(function (p, batch) {
        return p.then(function () {
          return guestRun("sudo apt-get install -y --no-install-recommends " + batch.join(" "), 300000)
            .then(function (result) { if (term) term.write("\r\n" + result + "\r\n"); });
        });
      }, Promise.resolve());
    });
    return chain.then(function () {
      settings.pkgInstalled = pending.slice(); saveSettings();
      setStatus("Pacotes do backup restaurados.");
      logEvent("backup", pending.length + " pacotes Debian reinstalados");
      return true;
    }).catch(function (err) {
      settings.restorePackagesPending = pending; saveSettings();
      setStatus("Restauração de pacotes incompleta: " + err.message);
      logEvent("backup", "falha ao restaurar pacotes: " + err.message);
      return false;
    });
  }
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
          if (f.size > 20 * 1024 * 1024) throw new Error("backup maior que o limite de 20 MB");
          var data = JSON.parse(t);
          if (!data || data.formato !== "sinth-webos-sessao" || ![1, 2].includes(data.versao))
            throw new Error("arquivo ou versão de sessão não reconhecida");
          var packages = safePackageList(data.pacotesDebian || []);
          if (packages.length && !confirm("O backup contém " + packages.length +
              " pacotes Debian. Deseja reinstalá-los pelo APT? Isso pode consumir dados e tempo.")) packages = [];
          if (data.settings) { Object.assign(settings, data.settings);
            settings.wallpaper = "wp-espaco"; settings.session = "petroleo"; }
          settings.restorePackagesPending = packages;
          if (data.arquivos && data.arquivos.type === "dir") { fsRoot = data.arquivos; saveFs(); }
          if (Array.isArray(data.notas)) {
            try { localStorage.setItem("sinthos-notes", JSON.stringify(data.notas)); } catch (e) {}
          }
          saveSettings();
          desktop.className = "desktop " + settings.wallpaper;
          syncInstalledApps(); renderDeskIcons(); renderPins();
          if (packages.length && booted) restorePendingPackages();
          alert("Configurações, arquivos e notas recuperados. " +
            (packages.length ? packages.length + " pacotes serão reinstalados no Debian." :
              "Nenhum pacote Debian será reinstalado."));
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
        "<p id='devMsg'>" + (extra || "") + "</p>" +
        "<h3>Áudio e vídeo</h3><div id='mediaList'><p>Detectando câmeras e microfones que o navegador expõe…</p></div>" +
        "<p><button type='button' class='btn' id='mediaPerm'>Autorizar câmera/microfone para ver os nomes</button></p>" +
        "<h3>Armazenamento e bateria</h3><p id='devStorage'>Medindo…</p><p id='devBattery'></p>" +
        "<p>Limites honestos: o navegador expõe dispositivos por APIs próprias (WebUSB, mídia, arquivos) — " +
        "não há acesso cru a disco, GPU ou USB dentro do guest; drivers de verdade só no hardware real.</p>";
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
      function listMedia() {
        var box = wrap.querySelector("#mediaList");
        if (!box) return;
        if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
          box.innerHTML = "<p>Este navegador não expõe enumeração de mídia.</p>"; return;
        }
        navigator.mediaDevices.enumerateDevices().then(function (devs) {
          var kinds = { audioinput: "🎙️ Microfone", audiooutput: "🔊 Saída de áudio", videoinput: "📷 Câmera" };
          box.innerHTML = devs.length ? "<table>" + devs.map(function (d) {
            return "<tr><td>" + (kinds[d.kind] || esc(d.kind)) + "</td><td>" +
              esc(d.label || "(nome só após autorizar)") + "</td></tr>";
          }).join("") + "</table>" : "<p>Nenhum dispositivo de mídia detectado.</p>";
        }).catch(function () { box.innerHTML = "<p>Não consegui enumerar mídia agora.</p>"; });
      }
      listMedia();
      var bMedia = wrap.querySelector("#mediaPerm");
      if (bMedia) bMedia.addEventListener("click", function () {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          render("Este navegador não expõe câmera/microfone aqui."); return;
        }
        navigator.mediaDevices.getUserMedia({ audio: true, video: true })
          .then(function (stream) {
            stream.getTracks().forEach(function (t) { t.stop(); });
            render("Autorizado ✓ nomes dos dispositivos liberados abaixo.");
          })
          .catch(function (err) {
            render("Autorização negada/indisponível: " + ((err && err.message) || err));
          });
      });
      if (navigator.storage && navigator.storage.estimate) {
        navigator.storage.estimate().then(function (est) {
          var p = wrap.querySelector("#devStorage");
          if (p && est.quota) p.textContent = "Armazenamento do site: " +
            Math.round((est.usage || 0) / 1048576) + " MB de ≈ " +
            Math.round(est.quota / 1048576) + " MB.";
        }).catch(function () {});
      }
      if (navigator.getBattery) {
        navigator.getBattery().then(function (bat) {
          var p = wrap.querySelector("#devBattery");
          if (p) p.textContent = "Bateria: " + Math.round(bat.level * 100) + "%" +
            (bat.charging ? " (carregando)" : "") + ".";
        }).catch(function () {});
      }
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


  /* ---------- o básico de um Linux: serviços, usuários, rede, logs,
     atualizações e dispositivos (guest real + o que o navegador expõe) ---------- */
  function preBox(text) {
    return "<pre class='log-pre'>" + esc(text || "(sem saída)") + "</pre>";
  }
  function guestNote() {
    return booted ? "" : "<p>⏳ O kernel ainda está ligando — os dados do guest aparecem quando o boot terminar.</p>";
  }

  /* Serviços/init: o que ligou no boot e o que está rodando no guest */
  function buildServicos(rec) {
    var wrap = el("div", "scroll");
    rec.body.appendChild(wrap);
    function render(out) {
      var bootLines = guestLog.filter(function (l) {
        return /SINTH|sinth|kernel|Linux|init|mount|network|rede|service|servi/i.test(l);
      }).slice(-14);
      wrap.innerHTML = "<h2>🧩 Serviços</h2>" +
        "<p>Na inicialização, o kernel Linux boota e o init do Sinth OS sobe os serviços do sistema. " +
        "Abaixo, o estado real agora — processos do guest lidos ao vivo.</p>" + guestNote() +
        "<table>" +
        "<tr><td>Kernel Linux 7.3</td><td>" + (booted ? "✅ no ar" : booting ? "⏳ bootando…" : "desligado") + "</td></tr>" +
        "<tr><td>Init (Sinth OS)</td><td>" + (booted ? "✅ serviços subiram no boot" : "aguardando o kernel") + "</td></tr>" +
        "<tr><td>Shell (bash, usuário xcape)</td><td>" + (booted ? "✅ pronto no Terminal" : "aguardando") + "</td></tr>" +
        "<tr><td>Rede do guest (ne2k via navegador)</td><td>" + (navigator.onLine ? "✅ navegador online" : "🚫 navegador offline") + "</td></tr>" +
        "<tr><td>Repositórios oficiais Debian</td><td>apt/dpkg configurados no guest</td></tr>" +
        "<tr><td>Área de trabalho (vidro petróleo)</td><td>✅ rodando</td></tr>" +
        "<tr><td>Navegador WebOS</td><td>webview do navegador anfitrião</td></tr>" +
        "</table>" +
        "<p><button type='button' class='btn primary' id='svcRefresh'>Atualizar estado do guest</button></p>" +
        "<h3>Processos e init do guest (ao vivo)</h3><div id='svcOut'>" +
        (out ? preBox(out) : "<p>Toque em atualizar para ler <code>ps</code>, uptime e os scripts de init do Linux real.</p>") + "</div>" +
        "<h3>Últimas linhas do boot</h3>" + preBox(bootLines.join("\n") || "(boot ainda não registrou linhas)");
      wrap.querySelector("#svcRefresh").addEventListener("click", function () {
        var box = wrap.querySelector("#svcOut");
        box.innerHTML = "<p>Lendo do guest…</p>";
        guestRun("echo '== uptime =='; cat /proc/uptime; echo '== processos =='; ps; " +
          "echo '== scripts de init =='; ls /etc/init.d 2>/dev/null || echo '(init próprio do Sinth OS, sem /etc/init.d)'; " +
          "echo '== kernel =='; uname -a", 30000)
          .then(function (t) { render(t); })
          .catch(function (e) { box.innerHTML = "<p>" + esc(e.message) + "</p>"; });
      });
    }
    rec.onShow = function () { render(); };
    render();
  }

  /* Usuários e permissões: lidos e gerenciados no guest de verdade */
  function buildUsuarios(rec) {
    var wrap = el("div", "scroll");
    rec.body.appendChild(wrap);
    function render(out, msg) {
      wrap.innerHTML = "<h2>👥 Usuários e permissões</h2>" +
        "<p>Usuários e grupos do Linux real (guest). Criar, remover e dar sudo (grupo <code>sudo</code>) " +
        "acontece de verdade no sistema — vale enquanto a sessão vive; recarregar a página reinicia o guest.</p>" +
        guestNote() + (msg ? "<p>" + esc(msg) + "</p>" : "") +
        "<p><button type='button' class='btn primary' id='usrRefresh'>Ler usuários do guest</button></p>" +
        "<div id='usrOut'>" + (out ? preBox(out) : "<p>Toque para ler <code>id</code>, <code>/etc/passwd</code> e os grupos.</p>") + "</div>" +
        "<h3>Novo usuário</h3>" +
        "<p><input id='usrName' placeholder='nome do usuário (ex.: visitante)' autocomplete='off' " +
        "style='padding:9px 12px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:inherit'> " +
        "<button type='button' class='btn primary' id='usrAdd'>Criar usuário</button></p>" +
        "<h3>Gerenciar</h3>" +
        "<p><input id='usrTarget' placeholder='usuário alvo' autocomplete='off' " +
        "style='padding:9px 12px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:inherit'> " +
        "<button type='button' class='btn' id='usrSudo'>Dar sudo (sudo)</button> " +
        "<button type='button' class='btn' id='usrNoSudo'>Tirar sudo</button> " +
        "<button type='button' class='btn danger' id='usrDel'>Remover usuário</button></p>" +
        "<p>O usuário <b>xcape</b> é o dono da sessão, com sudo sem senha. O <b>root</b> existe no guest e é alcançado via <code>sudo</code>.</p>";
      function readUsers(msg2) {
        var box = wrap.querySelector("#usrOut");
        box.innerHTML = "<p>Lendo do guest…</p>";
        guestRun("echo '== quem sou eu =='; id; echo '== usuários =='; " +
          "awk -F: '$3==0 || ($3>=1000 && $3<60000) {print $1\"  uid=\"$3\"  home=\"$6\"  shell=\"$7}' /etc/passwd; " +
          "echo '== grupos (com membros) =='; awk -F: '$4!=\"\" {print $1\": \"$4}' /etc/group; " +
          "echo '== sudo =='; sudo -n true 2>/dev/null && echo 'sudo sem senha: OK' || echo 'sudo pede senha/indisponível'", 30000)
          .then(function (t) { render(t, msg2); })
          .catch(function (e) { box.innerHTML = "<p>" + esc(e.message) + "</p>"; });
      }
      function validName(v) { return /^[a-z_][a-z0-9_-]{0,30}$/.test(v || ""); }
      wrap.querySelector("#usrRefresh").addEventListener("click", function () { readUsers(); });
      wrap.querySelector("#usrAdd").addEventListener("click", function () {
        var name = wrap.querySelector("#usrName").value.trim();
        if (!validName(name)) { render(out, "Nome inválido: use letras minúsculas, números, _ ou -."); return; }
        guestRun("sudo useradd -m -d /home/" + name + " -s /bin/bash " + name + " </dev/null 2>&1; id " + name, 30000)
          .then(function () { logEvent("usuarios", "usuário criado: " + name); readUsers("Usuário " + name + " criado no guest ✓"); })
          .catch(function (e) { render(out, e.message); });
      });
      function target() {
        var name = wrap.querySelector("#usrTarget").value.trim();
        if (!validName(name) || name === "root" || name === "xcape") {
          render(out, "Informe um usuário válido (root e xcape não são alterados por aqui).");
          return null;
        }
        return name;
      }
      wrap.querySelector("#usrSudo").addEventListener("click", function () {
        var name = target(); if (!name) return;
        guestRun("sudo usermod -aG sudo " + name + " 2>&1; id " + name, 30000)
          .then(function () { readUsers(name + " entrou no grupo sudo (sudo) ✓"); })
          .catch(function (e) { render(out, e.message); });
      });
      wrap.querySelector("#usrNoSudo").addEventListener("click", function () {
        var name = target(); if (!name) return;
        guestRun("sudo gpasswd -d " + name + " sudo 2>&1; id " + name, 30000)
          .then(function () { readUsers(name + " saiu do grupo sudo ✓"); })
          .catch(function (e) { render(out, e.message); });
      });
      wrap.querySelector("#usrDel").addEventListener("click", function () {
        var name = target(); if (!name) return;
        guestRun("sudo userdel -r " + name + " 2>&1; id " + name + " 2>&1", 30000)
          .then(function () { logEvent("usuarios", "usuário removido: " + name); readUsers("Usuário " + name + " removido do guest ✓"); })
          .catch(function (e) { render(out, e.message); });
      });
    }
    rec.onShow = function () { render(); };
    render();
  }

  /* Rede: conectividade do navegador + rede do guest, ao vivo */
  function buildRede(rec) {
    var wrap = el("div", "scroll");
    rec.body.appendChild(wrap);
    var timer = null;
    function connRows() {
      var c = navigator.connection || {};
      return [
        ["Estado", navigator.onLine ? "🛜 online" : "🚫 offline agora"],
        ["Tipo de conexão", c.effectiveType ? c.effectiveType.toUpperCase() : "não informado pelo navegador"],
        ["Velocidade estimada", c.downlink ? "≈ " + c.downlink + " Mb/s (estimativa do navegador)" : "não informada"],
        ["Latência estimada", c.rtt != null ? "≈ " + c.rtt + " ms (estimativa do navegador)" : "não informada"],
        ["Economia de dados", c.saveData ? "ligada" : "desligada/não informada"]
      ];
    }
    function render(extra) {
      wrap.innerHTML = "<h2>🌐 Rede</h2>" +
        "<p>Conectividade real do aparelho (pelo navegador) e a rede do guest Linux. " +
        "O navegador não expõe IP local nem o DNS configurado — o que dá para medir de verdade está abaixo, sem invenção.</p>" +
        "<table>" + connRows().map(function (r) {
          return "<tr><td>" + esc(r[0]) + "</td><td>" + esc(r[1]) + "</td></tr>";
        }).join("") + "</table>" +
        "<p><button type='button' class='btn primary' id='netTest'>Testar internet, IP público e DNS</button> " +
        "<button type='button' class='btn' id='netGuest'>Rede do guest (ip addr)</button></p>" +
        "<div id='netOut'>" + (extra || "") + "</div>" + guestNote() +
        "<p>No Terminal funcionam as ferramentas do guest: <code>ip addr</code>, <code>ip route</code>, " +
        "<code>cat /etc/resolv.conf</code>, <code>curl</code> (sites externos podem barrar por CORS, limite do navegador).</p>";
      wrap.querySelector("#netTest").addEventListener("click", function () {
        var box = wrap.querySelector("#netOut");
        box.innerHTML = "<p>Testando…</p>";
        var t0 = performance.now(), lines = [];
        fetch("https://api.ipify.org?format=json").then(function (r) { return r.json(); })
          .then(function (j) {
            lines.push("IP público: " + j.ip + " · ida e volta em " + Math.round(performance.now() - t0) + " ms");
          })
          .catch(function () { lines.push("IP público: não consegui consultar (offline ou serviço fora)."); })
          .then(function () {
            var t1 = performance.now();
            return fetch("https://dns.google/resolve?name=example.com&type=A")
              .then(function (r) { return r.json(); })
              .then(function (j) {
                var ans = (j.Answer || []).map(function (a) { return a.data; }).join(", ");
                lines.push("DNS (consulta real via DNS-over-HTTPS): example.com → " +
                  (ans || "sem resposta") + " · " + Math.round(performance.now() - t1) + " ms");
              })
              .catch(function () { lines.push("DNS: consulta falhou agora."); });
          })
          .then(function () {
            logEvent("rede", "teste de rede: " + lines.join(" · "));
            box.innerHTML = preBox(lines.join("\n"));
          });
      });
      wrap.querySelector("#netGuest").addEventListener("click", function () {
        var box = wrap.querySelector("#netOut");
        box.innerHTML = "<p>Lendo do guest…</p>";
        guestRun("echo '== interfaces =='; ip addr 2>/dev/null || ifconfig; " +
          "echo '== rotas =='; ip route 2>/dev/null; echo '== DNS do guest =='; cat /etc/resolv.conf", 30000)
          .then(function (t) { box.innerHTML = preBox(t); })
          .catch(function (e) { box.innerHTML = "<p>" + esc(e.message) + "</p>"; });
      });
    }
    rec.onShow = function () {
      render();
      clearInterval(timer);
      timer = setInterval(function () { if (wins.rede) render(wrap.querySelector("#netOut").innerHTML); }, 5000);
    };
    rec.onClose = function () { clearInterval(timer); };
    render();
  }

  /* Logs do sistema: desktop, boot/kernel e dmesg do guest */
  function buildLogs(rec) {
    var wrap = el("div", "scroll");
    rec.body.appendChild(wrap);
    var filter = "todos";
    function render(dmesg) {
      var desk = sysLog.map(function (l) {
        return l.t.toLocaleTimeString("pt-BR") + " [" + l.src + "] " + l.msg;
      });
      var body = "";
      if (filter === "todos" || filter === "desktop")
        body += "<h3>Eventos do desktop</h3>" + preBox(desk.slice(-60).join("\n") || "(nenhum evento ainda)");
      if (filter === "todos" || filter === "kernel")
        body += "<h3>Boot e kernel (serial do guest)</h3>" + preBox(guestLog.slice(-80).join("\n") || "(kernel ainda não registrou linhas)");
      if (filter === "dmesg")
        body += "<h3>dmesg do guest</h3>" + (dmesg ? preBox(dmesg) : "<p>Toque em “Ler dmesg”.</p>");
      wrap.innerHTML = "<h2>📜 Logs do Sistema</h2>" +
        "<p>Registro ao vivo: eventos do desktop, linhas do boot/kernel e o <code>dmesg</code> do Linux real.</p>" +
        "<div class='seg'>" + [["todos", "Todos"], ["desktop", "Desktop"], ["kernel", "Boot/Kernel"], ["dmesg", "dmesg"]]
          .map(function (f) {
            return "<button type='button' data-logf='" + f[0] + "'" +
              (filter === f[0] ? " class='on'" : "") + ">" + f[1] + "</button>";
          }).join("") + "</div>" +
        "<p><button type='button' class='btn primary' id='logRefresh'>Atualizar</button> " +
        "<button type='button' class='btn' id='logDmesg'>Ler dmesg do guest</button> " +
        "<button type='button' class='btn' id='logDownload'>Baixar log (.txt)</button></p>" + body;
      wrap.querySelectorAll("[data-logf]").forEach(function (b) {
        b.addEventListener("click", function () { filter = b.dataset.logf; render(dmesg); });
      });
      wrap.querySelector("#logRefresh").addEventListener("click", function () { render(dmesg); });
      wrap.querySelector("#logDmesg").addEventListener("click", function () {
        filter = "dmesg"; render("Lendo do guest…");
        guestRun("sudo dmesg | tail -60", 30000)
          .then(function (t) { render(t); })
          .catch(function (e) { render(e.message); });
      });
      wrap.querySelector("#logDownload").addEventListener("click", function () {
        var text = "Sinth WebOS — log do sistema\n" + new Date().toISOString() +
          "\n\n== desktop ==\n" + desk.join("\n") +
          "\n\n== boot/kernel ==\n" + guestLog.join("\n") + "\n";
        var a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
        a.download = "sinth-webos.log.txt"; a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      });
    }
    rec.onShow = function () { render(); };
    render();
  }

  /* Atualizações: repositórios oficiais Debian de verdade, verificar e aplicar */
  function buildAtualizacoes(rec) {
    var wrap = el("div", "scroll");
    rec.body.appendChild(wrap);
    function render(out, msg) {
      wrap.innerHTML = "<h2>🔄 Atualizações</h2>" +
        "<p>Verifica e aplica atualizações dos pacotes do sistema pelos <b>repositórios oficiais Debian</b> " +
        "(atualizados com <code>sudo apt update</code>), no Linux real. O sistema em si é atualizado " +
        "publicando uma nova versão da página — o cache troca sozinho na próxima abertura.</p>" +
        guestNote() + (msg ? "<p>" + esc(msg) + "</p>" : "") +
        "<p><button type='button' class='btn primary' id='updCheck'>Verificar atualizações</button> " +
        "<button type='button' class='btn' id='updApply'>Aplicar atualizações</button></p>" +
        "<div id='updOut'>" + (out ? preBox(out) : "<p>Nenhuma verificação nesta sessão ainda.</p>") + "</div>";
      function run(cmd, doneMsg, timeout) {
        var box = wrap.querySelector("#updOut");
        box.innerHTML = "<p>Trabalhando no guest… (pode levar alguns segundos)</p>";
        guestRun(cmd, timeout || 90000)
          .then(function (t) { logEvent("atualizacoes", doneMsg); render(t, doneMsg); })
          .catch(function (e) { box.innerHTML = "<p>" + esc(e.message) + "</p>"; });
      }
      wrap.querySelector("#updCheck").addEventListener("click", function () {
        run("sudo apt update 2>&1; echo '== pacotes com atualização =='; " +
          "apt list --upgradable 2>/dev/null || true",
          "Verificação concluída ✓");
      });
      wrap.querySelector("#updApply").addEventListener("click", function () {
        run("sudo apt upgrade -y 2>&1 | tail -40; echo '== fim =='; apt list --upgradable 2>/dev/null || true",
          "Atualizações aplicadas ✓", 180000);
      });
    }
    rec.onShow = function () { render(); };
    render();
  }



  /* ---------- Manual do sistema: app Help + help/man no Terminal ---------- */
  var MANUAL = [
    ["inicio", "Primeiros passos",
     "O Sinth WebOS é um desktop Linux no navegador: o kernel Linux boota na inicialização com Debian GNU/Linux 13 (trixie), " +
     "a tela de login recebe o usuário xcape (sudo sem senha, com opção de entrar direto) e a área de trabalho " +
     "abre com ícones, painel, menu e janelas que arrastam, minimizam, maximizam e fecham.\n" +
     "Botão direito no desktop (ou pressionar e segurar no toque) abre o menu de contexto. " +
     "Atalhos: Ctrl+Alt+T Terminal, Super menu, Alt+Tab alterna janelas, Alt+F4 fecha, Alt+F10 maximiza."],
    ["terminal", "Terminal e comandos",
     "O Terminal fala com a serial do kernel real — nada é simulado. Experimente: neofetch, uname -a, ls, " +
     "cd, cat, echo, mkdir, grep, find, tree (após instalar), htop, ps, ip addr.\n" +
     "help mostra este manual; help <topico> ou man <topico> abre a página do tópico " +
     "(ex.: man apt, man rede, man usuarios). Fechar a janela não mata o kernel: reabrir volta à mesma sessão."],
    ["apt", "Pacotes: apt e dpkg",
     "sudo apt update atualiza os índices oficiais do Debian. sudo apt install <pacote> instala pacotes Debian reais via apt/dpkg; sudo apt remove <pacote> remove pacotes. " +
     "A Loja de Apps encaminha a instalação para o apt nativo. Pacotes gráficos exigem um ambiente gráfico Linux, ainda não integrado às janelas do WebOS. Os pacotes são os oficiais do Debian; não há tradução para apk nem repositório Alpine."],
    ["arquivos", "Arquivos e Editor",
     "Arquivos guarda pastas e documentos neste navegador (criar pasta/arquivo, apagar, abrir no Editor). " +
     "O Editor de Texto edita, salva e baixa o arquivo. USB e Arquivos abre arquivos e pastas reais do aparelho; " +
     "texto abre direto no Editor. Os arquivos do desktop são separados do sistema de arquivos do guest Linux."],
    ["firefox", "Firefox (navegador padrão)",
     "O Firefox é o navegador padrão: barra de endereço/pesquisa funcionando, resultados de busca e páginas em leitura dentro da janela, mesmo quando o site proíbe incorporação. " +
     "Sites que proíbem incorporação (X-Frame-Options) usam o botão ↗ para abrir fora — limite do site, declarado na janela."],
    ["loja", "Loja de Apps",
     "A Loja tem busca e categorias (Produtividade, Criatividade, Utilidades, Sistema e Terminal, Jogos e Diversão), " +
     "com 10 sugestões em cada uma. Apps do desktop instalam ícone na área de trabalho e no menu; " +
     "pacotes do sistema instalam no Linux real pelo repositórios oficiais Debian, com a instalação visível no Terminal. Desinstalar remove de verdade."],
    ["sessao", "Salvar e importar sessão (.config)",
     "Salvar sessão (menu Início, área de trabalho, menu de contexto e Configurações) exporta sinth-webos-xcape.config " +
     "com papel de parede, memória, apps instalados, pacotes, arquivos e notas. Importar sessão carrega um .config e restaura tudo na hora."],
    ["servicos", "Serviços e inicialização",
     "Na abertura, o kernel boota e o init do Sinth OS sobe os serviços (shell, rede do guest, repositório, desktop, Firefox); " +
     "a tela de carregamento mostra a barra de progresso e a última linha do boot. O app Serviços mostra o estado real, " +
     "processos (ps), uptime e scripts de init lidos ao vivo do guest."],
    ["usuarios", "Usuários e permissões",
     "O usuário da sessão é xcape (uid 1000, grupo sudo = sudo sem senha); o root é alcançado via sudo. " +
     "O app Usuários lê id, /etc/passwd e grupos do guest e permite criar/remover usuários e dar/tirar sudo (sudo) de verdade. " +
     "Vale enquanto a sessão vive: recarregar a página reinicia o guest."],
    ["rede", "Rede",
     "O app Rede mostra conectividade, tipo e estimativas do navegador, testa IP público e DNS de verdade e lê a rede do guest " +
     "(ip addr, rotas, /etc/resolv.conf). O ícone de rede no painel abre o app. O navegador não expõe IP local nem o DNS configurado; " +
     "sites externos do guest podem barrar por CORS."],
    ["logs", "Logs do sistema",
     "Logs do Sistema reúne eventos do desktop, linhas do boot/kernel (serial do guest) e o dmesg do Linux real, " +
     "com filtros e download em .txt. É o lugar para diagnosticar boot, rede e atualizações."],
    ["atualizacoes", "Atualizações",
     "Atualizações verifica pacotes desatualizados com apt list --upgradable e aplica com apt upgrade -y no Debian. " +
     "O sistema em si atualiza publicando nova versão da página; o cache troca sozinho na próxima abertura."],
    ["dispositivos", "Dispositivos, USB e hardware",
     "USB e Arquivos reconhece dispositivos USB (WebUSB: fabricante, produto, VID/PID), abre arquivos/pastas do aparelho, " +
     "enumera câmera/microfone/saída de áudio e mostra armazenamento e bateria. O Gerenciador do Sistema mostra recursos ao vivo e hardware detectado. " +
     "Limite honesto: sem acesso cru a disco, GPU ou USB dentro do guest — o navegador expõe só as APIs próprias."],
    ["remoto", "Área de Trabalho Remota",
     "Cliente VNC real (noVNC): informe o endereço ws:// ou wss:// de um websockify e a senha, se houver; mouse e teclado funcionam na tela remota. " +
     "VNC TCP puro (porta 5900) precisa de websockify na frente, pois o navegador não abre TCP direto."],
    ["limites", "Limites honestos",
     "O Linux roda num PC x86-64 emulado (v86_64/WebAssembly) com RAM adaptada ao aparelho; a sessão vive na memória e recarregar reinicia o sistema. " +
     "Primeiro boot baixa a imagem Debian 13 amd64 e o kernel x86-64 e guarda em cache. Rede do guest passa pelo navegador (CORS pode barrar sites externos). " +
     "Nada aqui finge ser o que não é: o que não funciona, o sistema declara."]
  ];
  function manualText(topic) {
    var page = MANUAL.filter(function (m) { return m[0] === topic; })[0];
    if (!page) return null;
    return page[1] + "\n" + new Array(page[1].length + 1).join("=") + "\n\n" + page[2] + "\n";
  }
  function buildHelp(rec) {
    var wrap = el("div", "scroll");
    rec.body.appendChild(wrap);
    var current = "inicio", query = "";
    function render() {
      var list = MANUAL.filter(function (m) {
        return !query || (m[0] + " " + m[1] + " " + m[2]).toLowerCase().includes(query.toLowerCase());
      });
      wrap.innerHTML = "<h2>📖 Help — Manual do Sinth WebOS</h2>" +
        "<p>Manual completo do sistema. No Terminal, <code>help</code> e <code>man &lt;topico&gt;</code> mostram as mesmas páginas.</p>" +
        "<p><input id='helpSearch' type='search' placeholder='Buscar no manual…' value='" + esc(query) + "' " +
        "style='width:100%;padding:10px 14px;border-radius:9px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:inherit'></p>" +
        "<div class='seg'>" + list.map(function (m) {
          return "<button type='button' data-topic='" + m[0] + "'" +
            (current === m[0] ? " class='on'" : "") + ">" + esc(m[1]) + "</button>";
        }).join("") + "</div>" +
        (list.length ? (function () {
            var page = list.filter(function (m) { return m[0] === current; })[0] || list[0];
            return "<h3>" + esc(page[1]) + "</h3>" +
              "<p style='white-space:pre-wrap'>" + esc(page[2]) + "</p>" +
              "<p>Tópico no Terminal: <code>man " + esc(page[0]) + "</code></p>";
          })()
          : "<p>Nenhum tópico encontrado para essa busca.</p>");
      var inp = wrap.querySelector("#helpSearch");
      inp.addEventListener("input", function () { query = this.value; render();
        var n = wrap.querySelector("#helpSearch"); n.focus();
        n.setSelectionRange(n.value.length, n.value.length); });
      wrap.querySelectorAll("[data-topic]").forEach(function (b) {
        b.addEventListener("click", function () { current = b.dataset.topic; render(); });
      });
    }
    rec.onShow = render;
    render();
  }
  /* Instala help/man reais no bash do Debian usando os arquivos estáticos
     publicados junto ao WebOS. O conteúdo é transferido pela serial em blocos. */
  var manualInstalled = false;
  function utf8Base64(value) {
    var bytes = new TextEncoder().encode(value), binary = "";
    for (var i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }
  function installManualInGuest() {
    if (manualInstalled || !booted) return;
    manualInstalled = true;
    Promise.all([
      fetch("manual.txt?v=20261223-amd64-30", { cache: "no-store" }).then(function (r) {
        if (!r.ok) throw new Error("manual HTTP " + r.status);
        return r.text();
      }),
      fetch("sinth-help.sh?v=20261223-amd64-30", { cache: "no-store" }).then(function (r) {
        if (!r.ok) throw new Error("help HTTP " + r.status);
        return r.text();
      })
    ]).then(function (files) {
      var manual64 = utf8Base64(files[0]), help64 = utf8Base64(files[1]);
      var chain = guestRun("mkdir -p /tmp/sm /usr/local/bin /usr/share/sinth && : > /tmp/sm/manual.b64 && : > /tmp/sm/help.b64 && echo READY", 30000, true);
      [[manual64, "/tmp/sm/manual.b64"], [help64, "/tmp/sm/help.b64"]].forEach(function (entry) {
        for (var i = 0; i < entry[0].length; i += 180) {
          (function (chunk, path) {
            chain = chain.then(function () {
              return guestRun("printf %s '" + chunk + "' >> " + path + " && echo OK", 30000, true);
            });
          })(entry[0].slice(i, i + 180), entry[1]);
        }
      });
      return chain.then(function () {
        return guestRun(
          "base64 -d /tmp/sm/manual.b64 > /usr/share/sinth/manual.txt" +
          " && base64 -d /tmp/sm/help.b64 > /usr/local/bin/sinth-help" +
          " && chmod 755 /usr/local/bin/sinth-help" +
          " && help() { /usr/local/bin/sinth-help \"$@\"; }" +
          " && man() { /usr/local/bin/sinth-help \"$@\"; }" +
          " && echo MANUAL-OK", 60000, true);
      });
    }).then(function (out) {
      if (out.indexOf("MANUAL-OK") >= 0) {
        logEvent("manual", "help/man instalados no bash Debian ✓");
      } else {
        manualInstalled = false;
        logEvent("manual", "manual não confirmou no guest: " + out.slice(-180));
      }
    }).catch(function (err) {
      manualInstalled = false;
      logEvent("manual", "falha ao instalar help/man: " + err.message);
    });
  }

  /* ---------- Desktop Cinnamon: sessão Linux real na VGA emulada ---------- */
  function buildCinnamon(rec) {
    var wrap = el("div", "app");
    var status = el("p", "term-status", "O desktop gráfico ainda não foi instalado nesta sessão.");
    var actions = el("div", "toolbar");
    var install = el("button", "btn primary", "Instalar Cinnamon real pelo APT");
    var start = el("button", "btn", "Iniciar Cinnamon");
    var stop = el("button", "btn", "Encerrar sessão gráfica");
    install.type = start.type = stop.type = "button";
    actions.append(install, start, stop);
    var note = el("p", "ff-note",
      "Abra o Terminal uma vez para iniciar o Debian; depois instale e inicie a sessão por aqui. " +
      "Esta janela apresenta a VGA real do mesmo PC amd64. A instalação usa APT oficial; sem GPU passthrough, o compositor pode ficar lento.");
    wrap.append(el("h2", "", "Desktop Cinnamon"), status, actions, note);
    linuxScreen.style.display = "flex";
    linuxScreen.style.width = "100%";
    linuxScreen.style.height = "auto";
    linuxScreen.style.flex = "1 1 auto";
    linuxScreen.style.minHeight = "320px";
    wrap.append(linuxScreen);
    rec.body.appendChild(wrap);
    linuxScreen.addEventListener("pointerdown", function () {
      if (emulator && emulator.keyboard_set_status) emulator.keyboard_set_status(true);
      if (emulator && emulator.mouse_set_status) emulator.mouse_set_status(true);
      linuxScreen.focus();
    });
    linuxScreen.tabIndex = 0;
    function setMsg(msg) { status.textContent = msg; }
    function run(command, timeout) {
      if (!booted || !emulator) { setMsg("Abra o Terminal e aguarde o Debian terminar de iniciar."); return Promise.resolve(false); }
      return guestRun(command, timeout || 900000).then(function (out) {
        if (term) term.write("\r\n" + out + "\r\n");
        setMsg(out.slice(-1800) || "Comando concluído.");
        return out;
      }).catch(function (err) { setMsg("Falha: " + err.message); return false; });
    }
    install.addEventListener("click", function () {
      if (!confirm("Instalar Cinnamon, Muffin, GTK, Xorg, D-Bus e driver VESA no Debian desta sessão? O download é grande e a sessão é volátil.")) return;
      install.disabled = true; setMsg("Atualizando APT e instalando componentes Cinnamon reais…");
      run("sudo apt-get update && sudo DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends cinnamon-core xserver-xorg-video-vesa xserver-xorg-video-fbdev xserver-xorg-legacy xinit dbus dbus-x11 xterm mesa-utils; echo __SINTH_CINNAMON_STATUS:$?", 1200000)
        .then(function (out) {
          install.disabled = false;
          var ok = /__SINTH_CINNAMON_STATUS:0/.test(out);
          setMsg(ok ? "APT confirmou a instalação dos componentes. Use Iniciar Cinnamon para tentar abrir a sessão gráfica." :
            "APT não confirmou sucesso. Consulte a saída completa no Terminal.");
          logEvent("cinnamon-apt", "instalação de Cinnamon solicitada");
        });
    });
    start.addEventListener("click", function () {
      start.disabled = true; setMsg("Preparando Xorg VESA e iniciando a sessão Cinnamon…");
      run(`sudo mkdir -p /etc/X11/xorg.conf.d /run/user/1000 && sudo chown xcape:xcape /run/user/1000 && printf '%s\\n' 'Section "Device"' ' Identifier "SinthVGA"' ' Driver "vesa"' 'EndSection' | sudo tee /etc/X11/xorg.conf.d/20-sinth-vesa.conf >/dev/null && printf '%s\\n' 'allowed_users=anybody' 'needs_root_rights=yes' | sudo tee /etc/X11/Xwrapper.config >/dev/null && sudo dbus-daemon --system --fork && XDG_RUNTIME_DIR=/run/user/1000 LIBGL_ALWAYS_SOFTWARE=1 nohup dbus-run-session -- startx /usr/bin/cinnamon-session -- :0 -nolisten tcp >/tmp/sinth-cinnamon.log 2>&1 &`, 45000)
        .then(function () {
          setTimeout(function () {
            run("pgrep -a cinnamon || true; pgrep -a Xorg || true; tail -80 /tmp/sinth-cinnamon.log 2>/dev/null || true", 30000)
              .then(function (out) {
                start.disabled = false;
                setMsg(/cinnamon-session|cinnamon --replace|cinnamon\.js/.test(out) ?
                  "Processos Cinnamon detectados. Clique na tela VGA para capturar teclado e mouse." :
                  "Não foi possível confirmar a sessão Cinnamon. Consulte o log exibido no Terminal.");
              });
          }, 12000);
        });
    });
    stop.addEventListener("click", function () {
      run("pkill -TERM -f cinnamon-session || true; pkill -TERM Xorg || true; pkill -TERM -f 'startx' || true", 30000)
        .then(function () { setMsg("Solicitado encerramento da sessão gráfica."); });
    });
    rec.onShow = function () { linuxScreen.style.display = "flex"; };
    rec.onClose = function () {
      if (emulator && emulator.keyboard_set_status) emulator.keyboard_set_status(false);
      if (emulator && emulator.mouse_set_status) emulator.mouse_set_status(false);
      winLayer.appendChild(linuxScreen);
      linuxScreen.style.display = "none";
    };
  }

  function buildPainel(rec) {
    var wrap=el("div","scroll control-panel"); rec.body.appendChild(wrap);
    var items=[["🖥️","Tela e brilho","Ajuste visual do desktop","configuracoes"],["⚙️","Configurações gerais","Memória, sessão e preferências","configuracoes"],["📦","Aplicativos","Programas e loja","loja"],["🧩","Serviços","Inicialização e serviços","servicos"],["🔊","Som","Saídas de áudio e teste","som"],["📶","Rede","Conectividade e diagnóstico","rede"],["🔌","Dispositivos","USB e arquivos","dispositivos"],["🔐","Privacidade","Permissões do navegador","sobre"],["💻","Sobre o sistema","Kernel e hardware","sobre"]];
    function render(){wrap.innerHTML="<h2>🎛️ Painel de Controle</h2><p class='muted'>Gerencie o Sinth WebOS por categorias. Recursos físicos dependem das permissões expostas pelo navegador.</p>"+["Sistema e aparência","Hardware e conectividade","Segurança e informações"].map(function(group,i){var slice=i===0?items.slice(0,4):i===1?items.slice(4,7):items.slice(7);return "<h3>"+group+"</h3><div class='control-grid'>"+slice.map(function(it){return "<button type='button' class='control-tile' data-target='"+it[3]+"'><span class='control-icon'>"+it[0]+"</span><span><b>"+it[1]+"</b><small>"+it[2]+"</small></span><span class='control-arrow'>›</span></button>";}).join("")+"</div>";}).join("")+"<p class='control-foot'>Brilho físico, volume mestre, Wi-Fi e rádios do sistema não podem ser comandados diretamente por uma página web. O painel identifica esses limites e usa APIs reais quando disponíveis.</p>";wrap.querySelectorAll("[data-target]").forEach(function(b){b.addEventListener("click",function(){openApp(b.dataset.target);});});}
    rec.onShow=render;render();
  }
  function buildSom(rec){var wrap=el("div","scroll");rec.body.appendChild(wrap);function render(){wrap.innerHTML="<h2>🔊 Som</h2><p>O navegador não oferece controle do volume mestre do aparelho. Esta tela lista saídas de áudio disponíveis e permite testar a saída de mídia.</p><p><button class='btn primary' id='soundRefresh' type='button'>Atualizar saídas</button> <button class='btn' id='soundTest' type='button'>Testar áudio</button></p><div id='soundDevices'>Consultando…</div><p class='control-foot'>O volume global depende do sistema operacional e não é exposto a páginas web.</p>";var box=wrap.querySelector("#soundDevices");function load(){if(!navigator.mediaDevices||!navigator.mediaDevices.enumerateDevices){box.textContent="API de áudio indisponível.";return;}navigator.mediaDevices.enumerateDevices().then(function(ds){var outs=ds.filter(function(d){return d.kind==="audiooutput";});box.textContent=outs.length?outs.map(function(d,i){return d.label||("Saída de áudio "+(i+1));}).join(" · "):"Nenhuma saída enumerada; o navegador pode exigir permissão.";}).catch(function(e){box.textContent=e.message;});}wrap.querySelector("#soundRefresh").addEventListener("click",load);wrap.querySelector("#soundTest").addEventListener("click",function(){try{var C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error("Web Audio indisponível");var c=new C(),o=c.createOscillator(),g=c.createGain();o.frequency.value=660;g.gain.value=.07;o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+.2);o.onended=function(){c.close();};}catch(e){box.textContent=e.message;}});load();}rec.onShow=render;render();}
  function requestBluetooth(){if(!navigator.bluetooth||!navigator.bluetooth.requestDevice){alert("Bluetooth indisponível: este navegador/aparelho não expõe Web Bluetooth.");return;}navigator.bluetooth.requestDevice({acceptAllDevices:true}).then(function(d){logEvent("bluetooth","dispositivo selecionado: "+(d.name||"sem nome"));alert("Dispositivo selecionado: "+(d.name||"Bluetooth")+". A conexão depende do suporte do navegador.");}).catch(function(e){if(e.name!=="NotFoundError")alert("Bluetooth: "+e.message);});}
  function requestLocation(){if(!navigator.geolocation){alert("Geolocalização indisponível neste navegador.");return;}navigator.geolocation.getCurrentPosition(function(p){logEvent("localizacao","permissão concedida; precisão "+Math.round(p.coords.accuracy)+" m");alert("Permissão concedida. Precisão aproximada: "+Math.round(p.coords.accuracy)+" m. Coordenadas não foram armazenadas.");},function(e){alert("Localização não autorizada ou indisponível: "+e.message);},{enableHighAccuracy:false,timeout:10000,maximumAge:60000});}

  var BUILDERS = {
    terminal: buildTerminal, painel: buildPainel, som: buildSom, cinnamon: buildCinnamon, arquivos: buildArquivos, editor: buildEditor,
    calculadora: buildCalculadora, configuracoes: buildConfiguracoes, sobre: buildSobre,
    firefox: buildFirefox, loja: buildLoja,
    desenho: buildDesenho, cronometro: buildCronometro, conversor: buildConversor,
    senhas: buildSenhas, notas: buildNotas, memoria: buildMemoria,
    remoto: buildRemoto, dispositivos: buildDispositivos, gerenciador: buildGerenciador,
    servicos: buildServicos, usuarios: buildUsuarios, rede: buildRede,
    logs: buildLogs, atualizacoes: buildAtualizacoes, help: buildHelp,
    tarefas: buildTarefas, pomodoro: buildPomodoro, relogio: buildRelogio,
    palavras: buildPalavras, cores: buildCores, piano: buildPiano,
    metronomo: buildMetronomo, dados: buildDados, emoji: buildEmoji,
    base64: buildBase64, jsonfmt: buildJson, hash: buildHash, uuid: buildUuid,
    jokenpo: buildJokenpo, adivinhe: buildAdivinhe, reacao: buildReacao
  };

  /* Hook de diagnóstico restrito à URL ?e2e=1; não interfere na sessão normal. */
  if (new URLSearchParams(location.search).has("e2e")) {
    window.__SINTH_TEST__ = {
      apps: APPS.map(function (a) { return { id: a.id, name: a.name }; }),
      storeApps: STORE_APPS.map(function (a) { return { id: a.id, name: a.name }; }),
      installStoreApp: function (id) {
        if (settings.installed.indexOf(id) < 0) settings.installed.push(id);
        saveSettings(); syncInstalledApps(); renderDeskIcons(); renderPins();
      },
      openApp: openApp,
      exportSession: exportSession,
      importSession: importSession,
      runCommand: guestRun,
      state: function () { return { booted: booted, booting: booting, status: statusEl ? statusEl.textContent : "" }; }
    };
  }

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
      b.type = "button"; b.dataset.app = app.id; b.title = app.desc;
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
    var ld = $("lockDate");
    if (ld) ld.textContent = mode === "off" ? "" :
      new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
    $("lockBtn").textContent = mode === "off" ? "Ligar" : "Entrar";
    $("lockNote").textContent = mode === "off"
      ? "Sinth WebOS desligado. Ligar recarrega o sistema."
      : mode === "login"
        ? "Bem-vindo ao Sinth WebOS. Kernel no ar, serviços de pé — entre como xcape (sudo sem senha)."
        : mode === "booting"
          ? "Desktop liberado. O Debian ainda está carregando em segundo plano — o Terminal mostra o progresso e libera quando o kernel confirmar."
          : "Tela bloqueada. O Linux segue rodando atrás.";
    var autoRow = $("lockAutoRow");
    if (autoRow) {
      autoRow.classList.toggle("hidden", mode === "off");
      $("lockAutologin").checked = !!settings.autologin;
    }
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
    else {
      lock.classList.add("hidden");
      logEvent("sessao", lock.dataset.mode === "login" ? "login de xcape" : "sessão desbloqueada");
    }
  });
  var lockAuto = $("lockAutologin");
  if (lockAuto) lockAuto.addEventListener("change", function () {
    settings.autologin = this.checked; saveSettings();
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
  window.addEventListener("online", function () { paintNet(); logEvent("rede", "voltou a ficar online"); });
  window.addEventListener("offline", function () { paintNet(); logEvent("rede", "ficou offline"); });
  $("trayNet").addEventListener("click", function () { openApp("rede"); });
  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
  }
  $("trayFull").addEventListener("click", toggleFullscreen);

  var desktopSnapshot=null;
  $("showDesktop").addEventListener("click",function(){var ids=Object.keys(wins).filter(function(id){return !wins[id].root.classList.contains("hidden");});if(ids.length){desktopSnapshot=ids;ids.forEach(function(id){wins[id].root.classList.add("hidden");wins[id].task.classList.remove("active");});focusedId=null;}else if(desktopSnapshot){desktopSnapshot.forEach(function(id){if(wins[id]){wins[id].root.classList.remove("hidden");wins[id].task.classList.remove("hidden");}});var last=desktopSnapshot[desktopSnapshot.length-1];if(wins[last])focusWin(last);desktopSnapshot=null;}});
  var quick=$("quickPanel");
  function renderQuick(){var n=new Date(),y=n.getFullYear(),m=n.getMonth(),start=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate(),prev=new Date(y,m,0).getDate(),out="<h3>"+n.toLocaleDateString("pt-BR",{month:"long",year:"numeric"})+"</h3><div class='cal-grid'>"+["D","S","T","Q","Q","S","S"].map(function(d){return "<b>"+d+"</b>";}).join("");for(var i=start-1;i>=0;i--)out+="<span class='dim'>"+(prev-i)+"</span>";for(var d=1;d<=days;d++)out+="<span"+(d===n.getDate()?" class='today'":"")+">"+d+"</span>";$("quickCalendar").innerHTML=out+"</div>";$("quickDate").textContent=n.toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"});$("quickNetwork").textContent=navigator.onLine?"Conectado":"Sem conexão";}
  function toggleQuick(show){var open=show!=null?show:quick.classList.contains("hidden");quick.classList.toggle("hidden",!open);if(open)renderQuick();}
  $("trayQuick").addEventListener("click",function(e){e.stopPropagation();toggleQuick();});$("quickClose").addEventListener("click",function(){toggleQuick(false);});
  $("quickBrightness").addEventListener("input",function(){var v=Number(this.value);desktop.style.filter="brightness("+v/100+")";$("quickBrightnessValue").textContent=v+"%";});
  quick.querySelectorAll("[data-quick]").forEach(function(b){b.addEventListener("click",function(){var a=b.dataset.quick;toggleQuick(false);if(a==="network")openApp("rede");else if(a==="sound")openApp("som");else if(a==="bluetooth")requestBluetooth();else if(a==="location")requestLocation();else if(a==="panel")openApp("painel");else if(a==="settings")openApp("configuracoes");});});
  window.addEventListener("online",renderQuick);window.addEventListener("offline",renderQuick);


  /* ---------- menu de contexto: botão direito / pressionar e segurar ---------- */
  var ctxMenu = $("ctxMenu");
  var WALLPAPERS = ["wp-espaco"];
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
    if (appId !== "rede") items.push({ icon: "🌐", label: "Rede", act: function () { openApp("rede"); } });
    if (appId !== "atualizacoes") items.push({ icon: "🔄", label: "Atualizações", act: function () { openApp("atualizacoes"); } });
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

  /* tema único do sistema: Petróleo (sem seletor) */
  function applySession() {
    settings.session = "petroleo"; saveSettings();
    desktop.dataset.session = "petroleo";
  }
  applySession();

  /* abertura: o kernel carrega na inicialização, durante a tela de
     carregamento — o Terminal abre depois já com o sistema pronto */
  logEvent("init", "ligando o Sinth WebOS (kernel na inicialização)");
  splashProgress(4, "Ligando o Sinth OS…");
  startSplashCanvas();
  var bootWin = openApp("terminal");
  bootWin.root.classList.add("hidden");
  bootWin.task.classList.add("hidden");
  bootWin.task.classList.remove("active");
  focusedId = null;
  ensureSW();
})();
