/* Sinth OS service worker:
   - cache do payload (kernel/initramfs) para boot rápido nas próximas visitas
   - repositórios oficiais Debian: o guest consulta
     http://dl-cdn.alpinelinux.org/sinth/main/x86/<arquivo>
     via relay de rede HTTP/CORS do navegador.
   - outros pedidos do guest (rede online) tentam direto e via proxies CORS. */
var CACHE = "sinthos-debian-amd64-v20";

self.addEventListener("install", function (e) { self.skipWaiting(); });
self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return clients.claim(); })
  );
});

function b64Response(text) {
  var bin = atob(text.trim());
  var bytes = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Response(bytes, {
    status: 200,
    headers: { "Content-Type": "application/octet-stream" }
  });
}

self.addEventListener("fetch", function (e) {
  var url = new URL(e.request.url);

  /* pedidos do guest via cors_proxy do v86_64: repo-proxy?url=<encodado> */
  if (url.pathname.endsWith("/repo-proxy")) {
    var target = url.searchParams.get("url") || "";
    /* Debian: encaminha os repositórios oficiais pelo relay CORS do navegador. */
    /* rede online do guest: direto (CORS pode barrar) e proxies públicos */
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

  /* O manifesto nunca pode ser cache-first: isso mantinha a assinatura Alpine antiga mesmo depois do Debian novo. */
  if (url.pathname.endsWith("/payload/manifest.json")) {
    e.respondWith(fetch(e.request, { cache: "no-store" }));
    return;
  }

  /* payload e dados do repo: cache-first */
  if (url.pathname.indexOf("/payload/") >= 0 ||
      url.pathname.indexOf("/repo-data/") >= 0) {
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
  }
});
