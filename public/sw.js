// Service Worker do Eu! Personal! — PWA + Web Push Nativas

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // Pass-through direto para a rede: evita travar atualizações futuras.
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "Eu! Personal!",
    body: "Você tem uma nova atualização na sua agenda.",
    url: "/?tab=agenda",
    tag: "eu-personal-push",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        ...payload,
        ...parsed,
      };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  const options = {
    body: payload.body,
    icon: payload.icon || "/icon-192x192.png",
    badge: payload.badge || "/icon-192x192.png",
    tag: payload.tag || "eu-personal-push",
    renotify: true,
    vibrate: [180, 80, 180],
    data: {
      url: payload.url || "/?tab=agenda",
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || "/";

  // Mapeia /?tab=... para a rota correspondente do App Router
  let targetPath = rawUrl;
  if (rawUrl.includes("tab=financeiro")) targetPath = "/financeiro";
  else if (rawUrl.includes("tab=encaixe")) targetPath = "/encaixe";
  else if (rawUrl.includes("tab=alunos")) targetPath = "/alunos";
  else if (rawUrl.includes("tab=agenda")) targetPath = "/";

  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin) && "focus" in client) {
            if ("navigate" in client && client.url !== targetUrl) {
              return client.navigate(targetUrl).then((c) => (c ? c.focus() : undefined));
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
