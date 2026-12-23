/* Sinth WebOS — Terminal
   Shell estilo bash (base Linux Mint) rodando no navegador.
   Honesto por design: não há kernel Linux real aqui — é um terminal
   funcional do WebOS, com sistema de arquivos virtual salvo no aparelho. */
(function () {
  'use strict';
  var USER = 'xcape', HOST = 'sinth', HOME = '/home/' + USER;
  var G = '\x1b[32m', B = '\x1b[34m', C = '\x1b[36m', Y = '\x1b[33m', R = '\x1b[31m',
      BO = '\x1b[1m', DIM = '\x1b[90m', RS = '\x1b[0m';

  function dir(children) { return { t: 'd', c: children || {}, m: Date.now() }; }
  function file(data) { return { t: 'f', data: data || '', m: Date.now() }; }

  function defaultFS() {
    var home = dir({
      'Documentos': dir({ 'ideias.txt': file('Um núcleo. Infinitas direções.\nTV, Vantage, Cam, Radio, Record, IA, WebOS, Space, Fly.\n') }),
      'Downloads': dir({}),
      'Imagens': dir({}),
      'Música': dir({ 'grade.txt': file('Lado A / Lado B — as faixas do xcape vivem na Sinth Radio.\n') }),
      'Projetos': dir({
        'sinth.txt': file('Sinth — projeto multimídia em desenvolvimento por um ser humano inquieto.\nCodinome: xcape.\nOne Core. Infinite Directions.\n'),
        'planetas.txt': file('TV\nVantage\nCam\nRadio\nRecord\nIA\nWebOS\nSpace\nFly\n')
      }),
      'README.txt': file('Bem-vindo ao terminal do Sinth WebOS.\nDigite "help" para ver os comandos, "neofetch" para conhecer o sistema\ne "open radio" para abrir uma plataforma Sinth.\nSeus arquivos ficam salvos neste navegador.\n'),
      '.bashrc': file('# ~/.bashrc — Sinth WebOS\nexport PS1="\\u@\\h:\\w\\$ "\nalias ll="ls -la"\n')
    });
    return dir({
      'home': dir({ 'xcape': home }),
      'etc': dir({
        'hostname': file('sinth\n'),
        'os-release': file('NAME="Sinth WebOS"\nID=sinth\nID_LIKE=linuxmint\nPRETTY_NAME="Sinth WebOS (base Linux Mint, no navegador)"\nVERSION="Beta 1.0"\n')
      }),
      'usr': dir({ 'bin': dir({}), 'share': dir({ 'sinth': dir({ 'sobre.txt': file('A Sinth é um universo: um núcleo, planetas em órbita.\n') }) }) }),
      'var': dir({ 'log': dir({ 'sinth.log': file('boot: portal aberto\nboot: galáxia em zero gravidade\nboot: terminal pronto\n') }) }),
      'tmp': dir({})
    });
  }

  var MAN = {
    ls: 'ls [-la] [caminho] — lista arquivos e pastas',
    cd: 'cd [pasta] — muda de pasta (cd ~ volta para casa, cd - volta à anterior)',
    pwd: 'pwd — mostra a pasta atual',
    cat: 'cat arquivo — mostra o conteúdo de um arquivo',
    echo: 'echo texto [> arquivo] — imprime texto ou grava em arquivo',
    mkdir: 'mkdir [-p] pasta — cria pasta',
    touch: 'touch arquivo — cria arquivo vazio',
    rm: 'rm [-r] caminho — remove arquivo ou pasta',
    cp: 'cp origem destino — copia arquivo ou pasta',
    mv: 'mv origem destino — move ou renomeia',
    grep: 'grep [-i] termo [arquivo] — procura texto (aceita pipe: cat a.txt | grep sinth)',
    find: 'find [pasta] [-name padrão] — procura arquivos',
    history: 'history — comandos anteriores (setas ↑ ↓ navegam)',
    clear: 'clear — limpa a tela (Ctrl+L também)',
    whoami: 'whoami — quem é você aqui',
    uname: 'uname [-a] — informações do sistema',
    date: 'date — data e hora',
    uptime: 'uptime — tempo de sessão do terminal',
    free: 'free [-h] — memória (estimativa do navegador)',
    df: 'df [-h] — espaço do sistema de arquivos virtual',
    ps: 'ps [aux] — processos do WebOS',
    apt: 'apt update | install pacote | search termo — gerenciador simulado, honesto',
    sudo: 'sudo comando — privilégios de brincadeira, sem poder real no navegador',
    neofetch: 'neofetch — a identidade do sistema, com a marca Sinth',
    open: 'open tv|vantage|cam|radio|record|ia|webos|space|fly|sobre — abre uma plataforma',
    help: 'help — lista os comandos',
    man: 'man comando — manual rápido de um comando',
    exit: 'exit — fecha a janela do terminal'
  };

  function createShell(storage) {
    var state = null;
    try { state = storage && storage.get() ? JSON.parse(storage.get()) : null; } catch (e) { state = null; }
    if (!state || !state.fs) state = { fs: defaultFS(), history: [], packages: [] };
    var cwd = HOME, prevCwd = HOME, started = Date.now();
    var env = { USER: USER, HOME: HOME, HOSTNAME: HOST, SHELL: '/bin/sinth-bash', LANG: 'pt_BR.UTF-8', TERM: 'xterm-256color' };

    function save() { try { if (storage) storage.set(JSON.stringify(state)); } catch (e) {} }
    function norm(path) {
      if (!path || path === '~') path = HOME;
      if (path.indexOf('~/') === 0) path = HOME + path.slice(1);
      if (path.charAt(0) !== '/') path = cwd + '/' + path;
      var parts = path.split('/'), out = [];
      for (var i = 0; i < parts.length; i++) {
        if (!parts[i] || parts[i] === '.') continue;
        if (parts[i] === '..') out.pop(); else out.push(parts[i]);
      }
      return '/' + out.join('/');
    }
    function nodeAt(path) {
      var parts = norm(path).split('/').filter(Boolean), node = state.fs;
      for (var i = 0; i < parts.length; i++) {
        if (!node || node.t !== 'd' || !node.c[parts[i]]) return null;
        node = node.c[parts[i]];
      }
      return node;
    }
    function parentOf(path) {
      var p = norm(path), idx = p.lastIndexOf('/');
      return { parent: nodeAt(idx === 0 ? '/' : p.slice(0, idx)), name: p.slice(idx + 1), path: p };
    }
    function shortCwd() { return cwd === HOME ? '~' : (cwd.indexOf(HOME + '/') === 0 ? '~' + cwd.slice(HOME.length) : cwd); }
    function prompt() { return G + BO + USER + '@' + HOST + RS + ':' + B + BO + shortCwd() + RS + '$ '; }
    function sizeOf(node) {
      if (node.t === 'f') return (node.data || '').length;
      var s = 0; for (var k in node.c) s += sizeOf(node.c[k]); return s;
    }
    function clone(node) { return JSON.parse(JSON.stringify(node)); }
    function fmtSize(n) {
      if (n < 1024) return n + ' B';
      if (n < 1048576) return (n / 1024).toFixed(1) + ' KiB';
      return (n / 1048576).toFixed(1) + ' MiB';
    }

    function tokenize(line) {
      var tokens = [], cur = '', quote = null, i, ch;
      for (i = 0; i < line.length; i++) {
        ch = line[i];
        if (quote) {
          if (ch === quote) quote = null;
          else if (ch === '\\' && quote === '"' && i + 1 < line.length) cur += line[++i];
          else cur += ch;
        } else if (ch === '"' || ch === "'") quote = ch;
        else if (ch === '\\' && i + 1 < line.length) cur += line[++i];
        else if (/\s/.test(ch)) { if (cur) { tokens.push(cur); cur = ''; } }
        else cur += ch;
      }
      if (cur) tokens.push(cur);
      return tokens.map(function (t) {
        return t.replace(/\$(\w+)/g, function (m, k) { return k === 'PWD' ? cwd : (env[k] || ''); });
      });
    }
    function splitTop(line, sep) {
      var parts = [], cur = '', quote = null;
      for (var i = 0; i < line.length; i++) {
        var ch = line[i];
        if (quote) { cur += ch; if (ch === quote) quote = null; }
        else if (ch === '"' || ch === "'") { quote = ch; cur += ch; }
        else if (line.substr(i, sep.length) === sep) { parts.push(cur); cur = ''; i += sep.length - 1; }
        else cur += ch;
      }
      parts.push(cur);
      return parts;
    }
    function expandGlobs(args) {
      var out = [];
      args.forEach(function (a, idx) {
        if (idx > 0 && args[idx - 1] === '-name') { out.push(a); return; }
        if (/[*?]/.test(a) && a.indexOf('/') === -1) {
          var node = nodeAt(cwd), re = new RegExp('^' + a.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
          var hits = node && node.t === 'd' ? Object.keys(node.c).filter(function (n) { return re.test(n); }).sort() : [];
          if (hits.length) { out = out.concat(hits); return; }
        }
        out.push(a);
      });
      return out;
    }

    var PLATFORMS = { tv: '../tv/', vantage: '../vantage/', cam: '../cam/', radio: '../radio/', record: '../record/', ia: '../ia/', webos: './', space: '../', fly: '../', sobre: '../sobre/', home: '../' };

    function neofetch() {
      var up = Math.max(1, Math.round((Date.now() - started) / 1000));
      var art = [
        '  ██  ██████ ',
        '  ██  ██     ',
        '     █████   ',
        '  ██     ██  ',
        '  ██  ██████ '
      ];
      var info = [
        G + BO + USER + '@' + HOST + RS,
        '─────────────────────',
        C + 'OS:' + RS + ' Sinth WebOS Beta 1.0 (base Linux Mint)',
        C + 'Kernel:' + RS + ' navegador — sem kernel real, sem fingimento',
        C + 'Shell:' + RS + ' sinth-bash',
        C + 'Ambiente:' + RS + ' Sinth Desktop (zero gravidade)',
        C + 'Uptime:' + RS + ' ' + up + 's de sessão',
        C + 'Pacotes:' + RS + ' ' + (state.packages.length ? state.packages.join(', ') : 'nenhum (apt é simulado)'),
        C + 'Arquivos:' + RS + ' ' + fmtSize(sizeOf(state.fs)) + ' no sistema virtual',
        '● ● ● ● ● ● ●'
      ];
      var lines = [];
      for (var i = 0; i < Math.max(art.length, info.length); i++) {
        lines.push(BO + (art[i] || '             ') + RS + '  ' + (info[i] || ''));
      }
      return lines.join('\n');
    }

    var commands = {
      help: function () {
        return BO + 'Comandos do terminal Sinth' + RS + '\n' +
          Object.keys(MAN).sort().map(function (k) { return '  ' + C + k + RS + ' — ' + MAN[k].split(' — ')[1]; }).join('\n') +
          '\n\nExtras: ' + C + 'll, sinth, cowsay, cal, env, which, head, tail, wc, sort, tree, reset' + RS +
          '\nPipe e redirecionamento funcionam: ' + DIM + 'echo oi > a.txt && cat a.txt | grep oi' + RS +
          '\nTab completa, ↑↓ histórico, Ctrl+C cancela, Ctrl+L limpa.';
      },
      man: function (args) {
        if (!args[0]) return 'Que manual? Uso: man comando (ex.: man ls)';
        return MAN[args[0]] ? BO + args[0] + RS + '\n  ' + MAN[args[0]] : 'Sem manual para ' + args[0] + '. Tente "help".';
      },
      ls: function (args) {
        var flags = args.filter(function (a) { return a[0] === '-'; }).join('');
        var paths = args.filter(function (a) { return a[0] !== '-'; });
        if (paths.length > 1) return paths.map(function (p) { return commands.ls([p]); }).join('\n');
        var target = paths[0] || cwd, node = nodeAt(target);
        if (!node) return R + 'ls: não foi possível acessar \'' + target + '\': Arquivo ou diretório inexistente' + RS;
        if (node.t === 'f') return target.split('/').pop();
        var names = Object.keys(node.c).filter(function (n) { return flags.indexOf('a') > -1 || n[0] !== '.'; }).sort();
        if (!names.length) return DIM + '(vazio)' + RS;
        if (flags.indexOf('l') > -1) {
          return names.map(function (n) {
            var c = node.c[n], d = new Date(c.m || Date.now());
            var when = d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) + ' ' +
                       d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            return (c.t === 'd' ? 'drwxr-xr-x' : '-rw-r--r--') + '  ' + USER + ' ' + USER + '  ' +
              String(sizeOf(c)).padStart(6) + '  ' + when + '  ' +
              (c.t === 'd' ? B + BO + n + '/' + RS : n);
          }).join('\n');
        }
        return names.map(function (n) { return node.c[n].t === 'd' ? B + BO + n + '/' + RS : n; }).join('   ');
      },
      ll: function (args) { return commands.ls(['-la'].concat(args)); },
      cd: function (args) {
        var target = args[0] || HOME;
        if (target === '-') target = prevCwd;
        var node = nodeAt(target);
        if (!node) return R + 'bash: cd: ' + target + ': Arquivo ou diretório inexistente' + RS;
        if (node.t !== 'd') return R + 'bash: cd: ' + target + ': Não é um diretório' + RS;
        prevCwd = cwd; cwd = norm(target);
        return '';
      },
      pwd: function () { return cwd; },
      cat: function (args, stdin) {
        if (!args.length) return stdin || '';
        return args.map(function (a) {
          var node = nodeAt(a);
          if (!node) return R + 'cat: ' + a + ': Arquivo ou diretório inexistente' + RS;
          if (node.t === 'd') return R + 'cat: ' + a + ': É um diretório' + RS;
          return node.data.replace(/\n$/, '');
        }).join('\n');
      },
      echo: function (args) { return args.join(' '); },
      mkdir: function (args) {
        var paths = args.filter(function (a) { return a[0] !== '-'; });
        if (!paths.length) return 'mkdir: falta operando';
        var out = [];
        paths.forEach(function (p) {
          if (nodeAt(p)) { out.push(R + 'mkdir: não foi possível criar \'' + p + '\': O arquivo existe' + RS); return; }
          if (args.indexOf('-p') > -1) {
            var parts = norm(p).split('/').filter(Boolean), cur = state.fs;
            parts.forEach(function (part) { if (!cur.c[part]) cur.c[part] = dir(); cur = cur.c[part]; });
          } else {
            var info = parentOf(p);
            if (!info.parent || info.parent.t !== 'd') { out.push(R + 'mkdir: não foi possível criar \'' + p + '\': Diretório pai inexistente' + RS); return; }
            info.parent.c[info.name] = dir();
          }
        });
        save(); return out.join('\n');
      },
      touch: function (args) {
        if (!args.length) return 'touch: falta operando';
        var out = [];
        args.forEach(function (p) {
          var existing = nodeAt(p);
          if (existing) { existing.m = Date.now(); return; }
          var info = parentOf(p);
          if (!info.parent || info.parent.t !== 'd') { out.push(R + 'touch: não foi possível criar \'' + p + '\'' + RS); return; }
          info.parent.c[info.name] = file('');
        });
        save(); return out.join('\n');
      },
      rm: function (args) {
        var flags = args.filter(function (a) { return a[0] === '-'; }).join('');
        var paths = args.filter(function (a) { return a[0] !== '-'; });
        if (!paths.length) return 'rm: falta operando';
        var out = [];
        paths.forEach(function (p) {
          var np = norm(p);
          if (np === '/' || np === HOME) { out.push(R + 'rm: recusado. A Sinth inteira, não.' + RS); return; }
          var node = nodeAt(p);
          if (!node) { if (flags.indexOf('f') === -1) out.push(R + 'rm: não foi possível remover \'' + p + '\': inexistente' + RS); return; }
          if (node.t === 'd' && flags.indexOf('r') === -1) { out.push(R + 'rm: não foi possível remover \'' + p + '\': É um diretório (use rm -r)' + RS); return; }
          var info = parentOf(p);
          delete info.parent.c[info.name];
        });
        save(); return out.join('\n');
      },
      cp: function (args) { return copyMove(args, false); },
      mv: function (args) { return copyMove(args, true); },
      grep: function (args, stdin) {
        var insensitive = args.indexOf('-i') > -1;
        args = args.filter(function (a) { return a[0] !== '-'; });
        if (!args.length) return 'grep: falta o termo. Uso: grep termo [arquivo]';
        var term = args[0], text = stdin;
        if (args[1]) {
          var node = nodeAt(args[1]);
          if (!node || node.t !== 'f') return R + 'grep: ' + args[1] + ': arquivo inexistente' + RS;
          text = node.data;
        }
        if (text == null) return 'grep: nada para procurar (passe um arquivo ou use pipe)';
        var needle = insensitive ? term.toLowerCase() : term;
        var hits = text.split('\n').filter(function (l) {
          return (insensitive ? l.toLowerCase() : l).indexOf(needle) > -1;
        });
        return hits.length ? hits.join('\n') : DIM + '(nenhuma linha com "' + term + '")' + RS;
      },
      find: function (args) {
        var base = '.', pattern = null;
        for (var i = 0; i < args.length; i++) {
          if (args[i] === '-name') pattern = args[++i];
          else if (args[i][0] !== '-') base = args[i];
        }
        var node = nodeAt(base);
        if (!node) return R + 'find: \'' + base + '\': inexistente' + RS;
        var re = pattern ? new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$') : null;
        var out = [];
        (function walk(n, path) {
          if (!re || re.test(path.split('/').pop())) out.push(path);
          if (n.t === 'd') Object.keys(n.c).sort().forEach(function (k) { walk(n.c[k], (path === '/' ? '' : path) + '/' + k); });
        })(node, norm(base));
        return out.join('\n');
      },
      tree: function (args) {
        var base = args[0] || cwd, node = nodeAt(base);
        if (!node || node.t !== 'd') return R + 'tree: ' + base + ' não é uma pasta' + RS;
        var lines = [B + BO + shortCwd() + RS];
        (function walk(n, prefix) {
          var names = Object.keys(n.c).filter(function (x) { return x[0] !== '.'; }).sort();
          names.forEach(function (name, i) {
            var last = i === names.length - 1, child = n.c[name];
            lines.push(prefix + (last ? '└── ' : '├── ') + (child.t === 'd' ? B + BO + name + RS : name));
            if (child.t === 'd') walk(child, prefix + (last ? '    ' : '│   '));
          });
        })(node, '');
        return lines.join('\n');
      },
      head: function (args, stdin) { return sliceLines(args, stdin, true); },
      tail: function (args, stdin) { return sliceLines(args, stdin, false); },
      wc: function (args, stdin) {
        var text = stdin;
        if (args[0]) { var n = nodeAt(args[0]); if (!n || n.t !== 'f') return R + 'wc: ' + args[0] + ': inexistente' + RS; text = n.data; }
        if (text == null) return 'wc: nada para contar';
        var lines = text === '' ? 0 : text.replace(/\n$/, '').split('\n').length;
        var words = text.trim() ? text.trim().split(/\s+/).length : 0;
        return ' ' + lines + ' ' + words + ' ' + text.length + (args[0] ? ' ' + args[0] : '');
      },
      sort: function (args, stdin) {
        var text = stdin;
        if (args[0]) { var n = nodeAt(args[0]); if (!n || n.t !== 'f') return R + 'sort: ' + args[0] + ': inexistente' + RS; text = n.data; }
        return (text || '').replace(/\n$/, '').split('\n').sort().join('\n');
      },
      history: function () {
        return state.history.map(function (h, i) { return '  ' + (i + 1) + '  ' + h; }).join('\n') || DIM + '(histórico vazio)' + RS;
      },
      clear: function () { return { clear: true, out: '' }; },
      whoami: function () { return USER; },
      hostname: function () { return HOST; },
      uname: function (args) {
        if (args.indexOf('-a') > -1) return 'Linux sinth-webos 6.8.0-sinth (base Linux Mint) x86_64 GNU/Linux — emulado no navegador, sem kernel real';
        if (args.indexOf('-r') > -1) return '6.8.0-sinth';
        return 'Linux';
      },
      date: function () {
        return new Date().toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
      },
      cal: function () {
        var now = new Date(), y = now.getFullYear(), m = now.getMonth();
        var first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
        var title = now.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
        var lines = ['    ' + title, 'do se te qu qu se sá'], row = '   '.repeat(first);
        for (var d = 1; d <= days; d++) {
          row += (d === now.getDate() ? BO + String(d).padStart(2) + RS : String(d).padStart(2)) + ' ';
          if ((first + d) % 7 === 0) { lines.push(row); row = ''; }
        }
        if (row.trim()) lines.push(row);
        return lines.join('\n');
      },
      uptime: function () {
        var s = Math.round((Date.now() - started) / 1000);
        return ' ' + new Date().toLocaleTimeString('pt-BR') + ' up ' + Math.floor(s / 60) + ' min, ' + (s % 60) + ' s,  1 usuário,  carga média: 0,42 (zero gravidade)';
      },
      free: function () {
        var total = 8192, used = 2048 + Math.round(sizeOf(state.fs) / 1024);
        try {
          if (typeof performance !== 'undefined' && performance.memory) {
            used = Math.round(performance.memory.usedJSHeapSize / 1048576);
            total = Math.round(performance.memory.jsHeapSizeLimit / 1048576);
          }
        } catch (e) {}
        return '               total       usado       livre\nMem:      ' +
          String(total).padStart(8) + String(used).padStart(12) + String(Math.max(0, total - used)).padStart(12) +
          '\n' + DIM + '(MiB — estimativa do navegador, não da sua máquina)' + RS;
      },
      df: function () {
        var used = sizeOf(state.fs), total = 5 * 1048576;
        return 'Sist. Arq.        Tam.  Usado  Disp. Uso% Montado em\nsinth-vfs         ' +
          fmtSize(total).padStart(7) + fmtSize(used).padStart(8) + fmtSize(total - used).padStart(8) +
          '   ' + Math.max(1, Math.round(used / total * 100)) + '% /home/' + USER +
          '\n' + DIM + '(sistema de arquivos virtual, salvo neste navegador)' + RS;
      },
      ps: function () {
        return '  PID TTY          TEMPO COMANDO\n' +
          '    1 ?        00:00:01 sinth-init\n' +
          '   42 ?        00:00:03 galaxia (zero gravidade)\n' +
          '   77 ?        00:00:02 portal-teleporte\n' +
          '  101 pts/0    00:00:00 sinth-bash\n' +
          '  102 pts/0    00:00:00 ps';
      },
      env: function () {
        return Object.keys(env).map(function (k) { return k + '=' + env[k]; }).join('\n') + '\nPWD=' + cwd;
      },
      which: function (args) {
        if (!args[0]) return 'which: falta o comando';
        return commands[args[0]] ? '/usr/bin/' + args[0] : args[0] + ' não encontrado';
      },
      apt: function (args) {
        var sub = args[0];
        if (sub === 'update') return 'Atingido:1 https://packages.sinth.local mint Release\nLendo listas de pacotes... Pronto\n' +
          DIM + '(simulado no navegador — nenhum repositório real foi contatado)' + RS;
        if (sub === 'search') return 'sinth-tools — ferramentas do universo Sinth\ncowsay — uma vaca que fala\n' + DIM + '(catálogo simulado)' + RS;
        if (sub === 'install') {
          var pkgs = args.slice(1).filter(function (a) { return a[0] !== '-'; });
          if (!pkgs.length) return 'apt install: diga o pacote. Ex.: apt install cowsay';
          pkgs.forEach(function (p) { if (state.packages.indexOf(p) === -1) state.packages.push(p); });
          save();
          return pkgs.map(function (p) { return 'Configurando ' + p + ' (simulado)...'; }).join('\n') +
            '\n' + G + 'Pronto.' + RS + ' ' + DIM + 'Nada foi instalado no seu aparelho — o pacote vive só neste terminal.' + RS;
        }
        if (sub === 'list') return state.packages.length ? state.packages.join('\n') : DIM + '(nenhum pacote simulado instalado)' + RS;
        return 'Uso: apt update | apt install pacote | apt search termo | apt list\n' + DIM + 'Gerenciador simulado e honesto: o WebOS roda no navegador.' + RS;
      },
      sudo: function (args) {
        if (!args.length) return 'uso: sudo comando';
        var joke = DIM + '[sudo] xcape já está no sudoers do coração da Sinth. Sem privilégios reais no navegador — executando como você mesmo:' + RS + '\n';
        var inner = runSimple(args.join(' '), null);
        return joke + (typeof inner === 'string' ? inner : (inner.out || ''));
      },
      neofetch: neofetch,
      sinth: function () {
        return BO + 'sinth' + RS + ' — um núcleo, infinitas direções.\nPlanetas: TV · Vantage · Cam · Radio · Record · IA · WebOS · Space · Fly\nAbra um com ' + C + 'open radio' + RS + ' (troque pelo planeta que quiser).';
      },
      open: function (args) {
        var key = (args[0] || '').toLowerCase();
        if (!PLATFORMS[key]) return 'open: planeta desconhecido. Tente: ' + Object.keys(PLATFORMS).join(', ');
        return { out: 'Abrindo Sinth ' + key + '…', open: PLATFORMS[key] };
      },
      cowsay: function (args) {
        var msg = args.join(' ') || 'One Core. Infinite Directions.';
        var bar = '-'.repeat(Math.min(msg.length, 44) + 2);
        return ' ' + bar + '\n< ' + msg + ' >\n ' + bar + '\n        \\   ^__^\n         \\  (oo)\\_______\n            (__)\\       )\\/\\\n                ||----w |\n                ||     ||';
      },
      exit: function () { return { out: 'logout', exit: true }; },
      reset: function () {
        state = { fs: defaultFS(), history: [], packages: [] };
        cwd = HOME; save();
        return { clear: true, out: 'Sistema de arquivos virtual restaurado ao padrão.' };
      }
    };

    function copyMove(args, move) {
      var paths = args.filter(function (a) { return a[0] !== '-'; });
      if (paths.length < 2) return (move ? 'mv' : 'cp') + ': faltam origem e destino';
      var src = nodeAt(paths[0]);
      if (!src) return R + (move ? 'mv' : 'cp') + ': não foi possível acessar \'' + paths[0] + '\': inexistente' + RS;
      var destNode = nodeAt(paths[1]), destPath = paths[1];
      if (destNode && destNode.t === 'd') destPath = norm(paths[1]) + '/' + norm(paths[0]).split('/').pop();
      if (norm(destPath) === norm(paths[0])) return (move ? 'mv' : 'cp') + ': origem e destino são o mesmo arquivo';
      var info = parentOf(destPath);
      if (!info.parent || info.parent.t !== 'd') return R + 'destino inválido: ' + paths[1] + RS;
      info.parent.c[info.name] = clone(src);
      if (move) { var si = parentOf(paths[0]); delete si.parent.c[si.name]; }
      save(); return '';
    }
    function sliceLines(args, stdin, fromStart) {
      var n = 10, rest = [];
      for (var i = 0; i < args.length; i++) {
        if (args[i] === '-n') n = parseInt(args[++i], 10) || 10;
        else if (/^-\d+$/.test(args[i])) n = parseInt(args[i].slice(1), 10);
        else rest.push(args[i]);
      }
      var text = stdin;
      if (rest[0]) { var node = nodeAt(rest[0]); if (!node || node.t !== 'f') return R + 'arquivo inexistente: ' + rest[0] + RS; text = node.data; }
      var lines = (text || '').replace(/\n$/, '').split('\n');
      return (fromStart ? lines.slice(0, n) : lines.slice(-n)).join('\n');
    }

    function runSimple(line, stdin) {
      // redirecionamento > >>
      var redir = null, append = false;
      var m = line.match(/^(.*?)\s*(>>|>)\s*(\S+)\s*$/);
      if (m && line.indexOf('|') === -1) { line = m[1]; append = m[2] === '>>'; redir = m[3]; }
      var stages = splitTop(line, '|');
      var data = stdin, result = '';
      for (var s = 0; s < stages.length; s++) {
        var tokens = expandGlobs(tokenize(stages[s].trim()));
        if (!tokens.length) { result = ''; continue; }
        var cmd = tokens[0], args = tokens.slice(1);
        if (!commands[cmd]) {
          result = R + cmd + ': comando não encontrado' + RS + DIM + ' — digite "help"' + RS;
          data = null; break;
        }
        result = commands[cmd](args, s === 0 ? stdin : data);
        if (typeof result === 'object') { data = result.out || ''; if (s === stages.length - 1) break; result = data; }
        else data = result;
      }
      if (redir) {
        var text = typeof result === 'string' ? result : (result.out || '');
        var info = parentOf(redir);
        if (!info.parent || info.parent.t !== 'd') return R + 'bash: ' + redir + ': diretório inexistente' + RS;
        var existing = info.parent.c[info.name];
        if (append && existing && existing.t === 'f') existing.data += text + '\n';
        else info.parent.c[info.name] = file(text + '\n');
        save();
        return '';
      }
      return result;
    }

    function exec(line) {
      line = (line || '').trim();
      if (!line) return { out: '' };
      state.history.push(line);
      if (state.history.length > 200) state.history = state.history.slice(-200);
      save();
      var parts = splitTop(line, '&&'), last = { out: '' }, outs = [];
      for (var i = 0; i < parts.length; i++) {
        var semis = splitTop(parts[i], ';');
        for (var j = 0; j < semis.length; j++) {
          if (!semis[j].trim()) continue;
          var r = runSimple(semis[j].trim(), null);
          last = typeof r === 'string' ? { out: r } : r;
          if (last.out) outs.push(last.out);
          if (last.clear || last.exit || last.open) { last.out = outs.join('\n'); return last; }
        }
      }
      last.out = outs.join('\n');
      return last;
    }

    function complete(line) {
      var tokens = line.split(/\s+/), lastTok = tokens[tokens.length - 1];
      var pool;
      if (tokens.length <= 1) {
        pool = Object.keys(commands).filter(function (c) { return c.indexOf(lastTok) === 0; });
      } else {
        var slash = lastTok.lastIndexOf('/');
        var dirPart = slash > -1 ? lastTok.slice(0, slash + 1) : '';
        var base = slash > -1 ? lastTok.slice(slash + 1) : lastTok;
        var node = nodeAt(dirPart || cwd);
        pool = node && node.t === 'd'
          ? Object.keys(node.c).filter(function (n) { return n.indexOf(base) === 0; })
              .map(function (n) { return dirPart + n + (node.c[n].t === 'd' ? '/' : ''); })
          : [];
      }
      if (!pool.length) return { line: line, options: [] };
      if (pool.length === 1) {
        tokens[tokens.length - 1] = pool[0];
        return { line: tokens.join(' ') + (pool[0].slice(-1) === '/' ? '' : ' '), options: pool };
      }
      var prefix = pool[0];
      pool.forEach(function (p) { while (p.indexOf(prefix) !== 0) prefix = prefix.slice(0, -1); });
      if (prefix.length > lastTok.length) tokens[tokens.length - 1] = prefix;
      return { line: tokens.join(' '), options: pool };
    }

    return {
      exec: exec, complete: complete, prompt: prompt,
      history: function () { return state.history.slice(); },
      cwd: function () { return cwd; },
      welcome: function () {
        return BO + 'Sinth WebOS' + RS + ' — terminal (base Linux Mint, no navegador)\n' +
          DIM + 'Digite "help" para os comandos, "neofetch" para a identidade do sistema.' + RS;
      }
    };
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { createShell: createShell }; return; }

  /* ---------- interface ---------- */
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function ansi(html) {
    var colors = { '0': null, '1': 'font-weight:700', '31': 'color:#e06c60', '32': 'color:#92b372',
                   '33': 'color:#e5c07b', '34': 'color:#6ea8fe', '36': 'color:#56c8d8', '90': 'color:#8a938a' };
    var open = 0;
    return esc(html).replace(/\x1b\[(\d+)m/g, function (m, code) {
      if (code === '0') { var close = ''; while (open-- > 0) close += '</span>'; open = 0; return close; }
      if (colors[code]) { open++; return '<span style="' + colors[code] + '">'; }
      return '';
    }) + (function () { var c = ''; while (open-- > 0) c += '</span>'; return c; })();
  }

  function init() {
    var win = document.getElementById('termWin');
    if (!win) return;
    var body = document.getElementById('termBody'),
        out = document.getElementById('termOut'),
        input = document.getElementById('termInput'),
        promptEl = document.getElementById('termPrompt'),
        titleEl = document.getElementById('termTitle'),
        dockBtn = document.getElementById('dockTerminal'),
        deskBtn = document.getElementById('deskTerminal');
    var storage = {
      get: function () { try { return localStorage.getItem('sinth-webos-terminal-v1'); } catch (e) { return null; } },
      set: function (v) { try { localStorage.setItem('sinth-webos-terminal-v1', v); } catch (e) {} }
    };
    var shell = createShell(storage);
    var histIdx = null, savedLine = '';

    function print(text) {
      if (!text) return;
      var pre = document.createElement('pre');
      pre.innerHTML = ansi(text);
      out.appendChild(pre);
    }
    function refreshPrompt() {
      promptEl.innerHTML = ansi(shell.prompt());
      titleEl.textContent = USER + '@' + HOST + ': ' + shell.cwd().replace(HOME, '~');
    }
    function scroll() { body.scrollTop = body.scrollHeight; }
    function echoLine(line) {
      var pre = document.createElement('pre');
      pre.innerHTML = ansi(shell.prompt()) + esc(line);
      out.appendChild(pre);
    }
    function run(line) {
      echoLine(line);
      var r = shell.exec(line);
      if (r.clear) out.innerHTML = '';
      if (r.out) print(r.out);
      refreshPrompt(); scroll();
      if (r.open) window.open(r.open, '_blank', 'noopener');
      if (r.exit) setTimeout(closeWin, 350);
    }

    print(shell.welcome());
    refreshPrompt();

    input.addEventListener('keydown', function (e) {
      var hist = shell.history();
      if (e.key === 'Enter') {
        var line = input.value; input.value = ''; histIdx = null;
        run(line);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (!hist.length) return;
        if (histIdx === null) { savedLine = input.value; histIdx = hist.length - 1; }
        else if (histIdx > 0) histIdx--;
        input.value = hist[histIdx];
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (histIdx === null) return;
        histIdx++;
        if (histIdx >= hist.length) { histIdx = null; input.value = savedLine; }
        else input.value = hist[histIdx];
      } else if (e.key === 'Tab') {
        e.preventDefault();
        var c = shell.complete(input.value);
        if (c.options.length > 1 && c.line === input.value) {
          echoLine(input.value);
          print(c.options.join('   '));
          refreshPrompt(); scroll();
        }
        input.value = c.line;
      } else if (e.ctrlKey && (e.key === 'c' || e.key === 'C')) {
        e.preventDefault();
        echoLine(input.value + '^C');
        input.value = ''; histIdx = null; refreshPrompt(); scroll();
      } else if (e.ctrlKey && (e.key === 'l' || e.key === 'L')) {
        e.preventDefault(); out.innerHTML = ''; scroll();
      } else if (e.ctrlKey && (e.key === 'u' || e.key === 'U')) {
        e.preventDefault(); input.value = '';
      } else if (e.ctrlKey && (e.key === 'a' || e.key === 'A')) {
        e.preventDefault(); input.setSelectionRange(0, 0);
      } else if (e.ctrlKey && (e.key === 'e' || e.key === 'E')) {
        e.preventDefault(); input.setSelectionRange(input.value.length, input.value.length);
      }
    });
    body.addEventListener('click', function () {
      if (!window.getSelection || !String(window.getSelection())) input.focus();
    });

    function openWin() {
      win.classList.remove('hidden');
      if (dockBtn) dockBtn.classList.add('running');
      setTimeout(function () { input.focus(); scroll(); }, 60);
    }
    function closeWin() {
      win.classList.add('hidden');
      if (dockBtn) dockBtn.classList.remove('running');
    }
    if (dockBtn) dockBtn.addEventListener('click', function () {
      win.classList.contains('hidden') ? openWin() : input.focus();
    });
    if (deskBtn) deskBtn.addEventListener('click', openWin);
    document.getElementById('winClose').addEventListener('click', closeWin);
    document.getElementById('winMin').addEventListener('click', closeWin);
    document.getElementById('winMax').addEventListener('click', function () {
      win.classList.toggle('max'); setTimeout(scroll, 280); input.focus();
    });

    /* arrastar pela barra de título */
    var bar = document.getElementById('winBar'), drag = null;
    bar.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button') || win.classList.contains('max')) return;
      var desktop = win.parentElement.getBoundingClientRect(), rect = win.getBoundingClientRect();
      drag = { dx: e.clientX - rect.left, dy: e.clientY - rect.top, desktop: desktop };
      win.style.transform = 'none';
      win.style.left = (rect.left - desktop.left) + 'px';
      win.style.top = (rect.top - desktop.top) + 'px';
      bar.setPointerCapture(e.pointerId);
    });
    bar.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var x = e.clientX - drag.desktop.left - drag.dx;
      var y = e.clientY - drag.desktop.top - drag.dy;
      x = Math.max(-win.offsetWidth + 120, Math.min(x, drag.desktop.width - 80));
      y = Math.max(0, Math.min(y, drag.desktop.height - 90));
      win.style.left = x + 'px'; win.style.top = y + 'px';
    });
    bar.addEventListener('pointerup', function () { drag = null; });
    bar.addEventListener('dblclick', function (e) {
      if (!e.target.closest('button')) win.classList.toggle('max');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
