/* Club dos Achados — service worker
   Cache-first para os arquivos do próprio app (página, manifesto, ícones).
   O feed do Blogger NUNCA é cacheado: as postagens são sempre buscadas da rede.
   Sem conexão, a página guardada é exibida e o app avisa que está offline. */

var CACHE_NAME = "club-v1";

/* Arquivos do app, na raiz do pacote. */
var CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      /* Adiciona um a um: se um arquivo falhar, os outros continuam guardados. */
      return Promise.all(
        CORE_ASSETS.map(function (url) {
          return cache.add(url).catch(function () { /* segue sem esse arquivo */ });
        })
      );
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (key) {
          if (key !== CACHE_NAME) return caches.delete(key);
          return Promise.resolve();
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

function isBloggerFeed(url) {
  return url.indexOf("blogspot.com/feeds") !== -1 || url.indexOf("/feeds/posts/") !== -1;
}

self.addEventListener("fetch", function (event) {
  var request = event.request;

  if (request.method !== "GET") return;

  /* Feed do blog: sempre da rede, nunca do cache — ofertas sempre atuais. */
  if (isBloggerFeed(request.url)) {
    event.respondWith(fetch(request));
    return;
  }

  /* Navegação (abrir o app): rede primeiro; sem rede, mostra a página guardada. */
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then(function (response) {
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) { cache.put("./index.html", copy); });
        return response;
      }).catch(function () {
        return caches.match("./index.html", { ignoreSearch: true }).then(function (cached) {
          if (cached) return cached;
          return new Response(
            "<!doctype html><html lang=\"pt-BR\"><meta charset=\"utf-8\">" +
            "<title>Club dos Achados</title>" +
            "<body style=\"font-family:sans-serif;background:#0a1e42;color:#fff;text-align:center;padding:48px 24px\">" +
            "<h1>Você está sem internet</h1>" +
            "<p>Conecte-se para ver as ofertas mais recentes do Club dos Achados.</p></body></html>",
            { headers: { "Content-Type": "text/html; charset=utf-8" } }
          );
        });
      })
    );
    return;
  }

  /* Demais arquivos (ícones, logo, fontes, imagens): cache primeiro,
     rede como reserva — e o que vier da rede fica guardado para a próxima vez. */
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(function (cached) {
      if (cached) return cached;
      return fetch(request).then(function (response) {
        if (response && (response.status === 200 || response.type === "opaque")) {
          var copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(request, copy); });
        }
        return response;
      });
    })
  );
});
