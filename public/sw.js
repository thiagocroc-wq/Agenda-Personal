// Service Worker mínimo para habilitar instalação PWA sem cache agressivo de HTML.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // Pass-through direto para a rede: evita travar atualizações futuras.
});
