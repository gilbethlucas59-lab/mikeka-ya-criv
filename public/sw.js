const CRIV_HISTORY_DB = "mikeka-criv-notifications";
const CRIV_HISTORY_STORE = "history";

function savePushHistory(item) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(CRIV_HISTORY_DB, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(CRIV_HISTORY_STORE)) {
        request.result.createObjectStore(CRIV_HISTORY_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction(CRIV_HISTORY_STORE, "readwrite");
      const store = transaction.objectStore(CRIV_HISTORY_STORE);
      store.put(item);
      const all = store.getAll();
      all.onsuccess = () => {
        const entries = all.result.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
        entries.slice(30).forEach((entry) => store.delete(entry.id));
      };
      transaction.oncomplete = () => {
        db.close();
        resolve();
      };
      transaction.onerror = () => {
        db.close();
        reject(transaction.error);
      };
      transaction.onabort = () => {
        db.close();
        reject(transaction.error || new Error("Notification history transaction aborted."));
      };
    };
    request.onerror = () => reject(request.error);
  });
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "MIKEKA YA CRIV", body: event.data ? event.data.text() : "You have a new update." };
  }

  const title = String(data.title || "MIKEKA YA CRIV").slice(0, 120);
  const body = String(data.body || "A new football tip has been published.").slice(0, 500);
  const receivedAt = new Date().toISOString();
  const tag = data.tag ? String(data.tag).slice(0, 100) : "mikeka-ya-criv-update";

  let url = "/";
  try {
    const requestedUrl = new URL(data.url || "/", self.location.origin);
    if (requestedUrl.origin === self.location.origin) {
      url = requestedUrl.pathname + requestedUrl.search + requestedUrl.hash;
    }
  } catch {
    url = "/";
  }

  const notificationId = typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const item = {
    id: notificationId,
    tag,
    title,
    body,
    url,
    receivedAt,
    readAt: null,
  };

  event.waitUntil((async () => {
    await self.registration.showNotification(title, {
      body,
      tag,
      data: { url },
    });

    try {
      await savePushHistory(item);
    } catch (error) {
      console.error("Could not save notification history:", error);
    }

    const windows = await self.clients.matchAll({
      type: "window",
      includeUncontrolled: true,
    });

    windows.forEach((client) => {
      client.postMessage({ type: "CRIV_PUSH_RECEIVED" });
    });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  let targetUrl;
  try {
    targetUrl = new URL(event.notification.data?.url || "/", self.location.origin);
    if (targetUrl.origin !== self.location.origin) return;
  } catch {
    targetUrl = new URL("/", self.location.origin);
  }

  event.waitUntil((async () => {
    const windowClients = await self.clients.matchAll({
      type: "window",
      includeUncontrolled: true,
    });

    for (const client of windowClients) {
      if (!client.url.startsWith(self.location.origin)) continue;

      try {
        const navigatedClient = await client.navigate(targetUrl.href);
        if (navigatedClient) {
          await navigatedClient.focus();
          return;
        }
      } catch (error) {
        console.warn("Could not navigate existing window:", error);
      }

      try {
        await client.focus();
        return;
      } catch (error) {
        console.warn("Could not focus existing window:", error);
      }
    }

    await self.clients.openWindow(targetUrl.href);
  })());
});
