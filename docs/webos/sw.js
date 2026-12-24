/* Sinth OS service worker:
   - shell do desktop (html/js/css/vendor/wallpaper) em cache para a
     reabertura ser quase instantanea, com rede primeiro nos arquivos
     versionados para atualizacao nao ficar presa
   - payload (kernel/initramfs) NAO e cacheado aqui: quem guarda e a
     propria pagina via Cache API, chaveado pelo SHA do manifesto.
     Cachear nos dois lugares dobrava ~260 MB e estourava a cota.
   - caches sinthos-payload-* sao preservados na ativacao
   - guest Debian acessa repositorios oficiais pelo relay fetch/CORS */
var CACHE = "sinthos-shell-v41";

self.addEventListener("install", function (e) { self.skipWaiting(); });
self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k !== CACHE && k.indexOf("sinthos-payload-") !== 0;
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== "GET") return;

  /* pedidos do guest via cors_proxy do v86_64: repo-proxy?url=<encodado> */
  if (url.pathname.endsWith("/repo-proxy")) {
    var target = url.searchParams.get("url") || "";
    e.respondWith(
      fetch(target).catch(function () {
        var proxies = [
          "https://api.codetabs.com/v1/proxy/?quest=",
          "https://api.allorigins.win/raw?url="
        ];
        var chain = Promise.reject(new Error("offline"));
        proxies.forEach(function (p) {
          chain = chain.catch(function () {
            return fetch(p + encodeURIComponent(target)).then(function (r) {
              if (!r.ok) throw new Error("proxy " + r.status);
              return r;
            });
          });
        });
        return chain.catch(function () {
          return new Response("sem rede online agora", { status: 502 });
        });
      })
    );
    return;
  }

  /* manifesto sempre fresco: e ele que diz qual imagem baixar */
  if (url.pathname.endsWith("/payload/manifest.json")) {
    e.respondWith(fetch(e.request, { cache: "no-store" }));
    return;
  }

  /* payload e repo-data: direto (a pagina cacheia o payload) */
  if (url.pathname.indexOf("/payload/") >= 0 ||
      url.pathname.indexOf("/repo-data/") >= 0) {
    return;
  }

  /* vendor (emulador/bios) e wallpaper: cache-first, sao imutaveis */
  if (url.pathname.indexOf("/vendor/") >= 0 ||
      url.pathname.endsWith("/wallpaper.svg")) {
    e.respondWith(
      caches.open(CACHE).then(function (cache) {
        return cache.match(e.request).then(function (hit) {
          if (hit) return hit;
          return fetch(e.request).then(function (r) {
            if (r.ok) cache.put(e.request, r.clone());
            return r;
          });
        });
      })
    );
    return;
  }

  /* shell (html/js/css/manual): rede primeiro, cache de reserva */
  if (url.origin === self.location.origin) {
    e.respondWith(
      fetch(e.request).then(function (r) {
        if (r.ok) {
          var clone = r.clone();
          caches.open(CACHE).then(function (cache) { cache.put(e.request, clone); });
        }
        return r;
      }).catch(function () {
        return caches.match(e.request);
      })
    );
  }
});
