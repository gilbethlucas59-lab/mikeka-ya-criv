self.addEventListener("push", (event) => {
  let data = {};

  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {
      title: "MIKEKA YA CRIV",
      body: event.data ? event.data.text() : "You have a new update.",
    };
  }

  const title = data.title || "MIKEKA YA CRIV";

  const options = {
    body: data.body || "A new football tip has been published.",
    tag: data.tag || "mikeka-ya-criv-update",
    data: {
      url: data.url || "/",
    },
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const targetUrl = new URL(
    event.notification.data?.url || "/",
    self.location.origin
  );

  if (targetUrl.origin !== self.location.origin) {
    return;
  }

  event.waitUntil(
    clients.matchAll({
      type: "window",
      includeUncontrolled: true,
    }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin)) {
          return client.navigate(targetUrl.href).then(() => client.focus());
        }
      }

      return clients.openWindow(targetUrl.href);
    })
  );
});
