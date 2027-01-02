"use client";

import { useCallback, useEffect, useState } from "react";

type SavedNotification = {
  id: string;
  title: string;
  body: string;
  url: string;
  receivedAt: string;
  readAt?: string | null;
};

const HISTORY_DB = "mikeka-criv-notifications";
const HISTORY_STORE = "history";
const HISTORY_LIMIT = 30;

function safeInternalUrl(value: string): string {
  try {
    if (!value.startsWith("/") || value.startsWith("//")) return "/";

    const base = "https://internal.invalid";
    const url = new URL(value, base);

    if (url.origin !== base) return "/";

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const output = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) output[i] = rawData.charCodeAt(i);
  return output;
}

function openHistoryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(HISTORY_DB, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(HISTORY_STORE)) {
        request.result.createObjectStore(HISTORY_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readHistory(): Promise<SavedNotification[]> {
  const db = await openHistoryDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(HISTORY_STORE, "readonly");
    const request = transaction.objectStore(HISTORY_STORE).getAll();
    request.onsuccess = () => {
      db.close();
      resolve((request.result as SavedNotification[]).sort(
        (a, b) => b.receivedAt.localeCompare(a.receivedAt)
      ).slice(0, HISTORY_LIMIT));
    };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

function trimHistory(store: IDBObjectStore): void {
  const request = store.getAll();

  request.onsuccess = () => {
    const notifications = (request.result as SavedNotification[]).sort(
      (a, b) => b.receivedAt.localeCompare(a.receivedAt)
    );

    notifications.slice(HISTORY_LIMIT).forEach((item) => {
      store.delete(item.id);
    });
  };
}

async function saveNotification(item: SavedNotification): Promise<void> {
  const db = await openHistoryDb();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(HISTORY_STORE, "readwrite");
    const store = transaction.objectStore(HISTORY_STORE);

    store.put(item);
    trimHistory(store);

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
      reject(transaction.error);
    };
  });
}

async function saveNotifications(items: SavedNotification[]): Promise<void> {
  if (items.length === 0) return;

  const db = await openHistoryDb();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(HISTORY_STORE, "readwrite");
    const store = transaction.objectStore(HISTORY_STORE);

    items.forEach((item) => store.put(item));
    trimHistory(store);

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
      reject(transaction.error);
    };
  });
}

export default function PushNotificationButton() {
  const supported =
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  const [permission, setPermission] = useState<NotificationPermission>(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      return "default";
    }
    return Notification.permission;
  });
  const [subscribed, setSubscribed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<SavedNotification[]>([]);
  const unreadCount = history.filter((item) => !item.readAt).length;

  const syncSubscription = useCallback(async (subscription: PushSubscription) => {
    const response = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(subscription),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Could not save notification subscription.");
  }, []);

  const refreshHistory = useCallback(async () => {
    try { setHistory(await readHistory()); } catch { setHistory([]); }
  }, []);

  const markAsRead = useCallback(async (item: SavedNotification) => {
    if (item.readAt) return;

    const updated = { ...item, readAt: new Date().toISOString() };
    try {
      await saveNotification(updated);
      setHistory((current) =>
        current.map((entry) => entry.id === item.id ? updated : entry)
      );
    } catch (error) {
      console.error("Could not mark notification as read:", error);
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    const unread = history.filter((item) => !item.readAt);
    if (unread.length === 0) return;

    const readAt = new Date().toISOString();

    try {
      await saveNotifications(
        unread.map((item) => ({ ...item, readAt }))
      );
      setHistory((current) =>
        current.map((item) => item.readAt ? item : { ...item, readAt })
      );
    } catch (error) {
      console.error("Could not mark all notifications as read:", error);
      await refreshHistory();
    }
  }, [history, refreshHistory]);

  useEffect(() => {
    const available =
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;

    if (!available) return;

    void Promise.resolve().then(() => refreshHistory());

    let cancelled = false;
    async function reconcile() {
      try {
        const registration = await navigator.serviceWorker.ready;
        const existing = await registration.pushManager.getSubscription();
        if (cancelled) return;
        // Reconcile existing subscriptions against the current VAPID public key.
        if (Notification.permission === "granted") {
          const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

          if (!publicKey) {
            throw new Error("Notification configuration is missing.");
          }

          let activeSubscription = existing;
          const expectedKey = urlBase64ToUint8Array(publicKey);
          const existingKey = existing?.options.applicationServerKey;

          const keyMatches =
            !!existingKey &&
            new Uint8Array(existingKey).length === expectedKey.length &&
            new Uint8Array(existingKey).every(
              (value, index) => value === expectedKey[index]
            );

          if (existing && !keyMatches) {
            const unsubscribed = await existing.unsubscribe();

            if (!unsubscribed) {
              throw new Error("Could not replace the old notification subscription.");
            }

            if (cancelled) return;

            activeSubscription = await registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: expectedKey as unknown as BufferSource,
            });
          } else if (!existing) {
            activeSubscription = await registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: expectedKey as unknown as BufferSource,
            });
          }

          if (!activeSubscription) {
            throw new Error("Could not create a notification subscription.");
          }

          await syncSubscription(activeSubscription);
          if (cancelled) return;
          setSubscribed(true);
        } else {
          setSubscribed(false);
        }
      } catch (error) {
        console.error("Notification subscription reconciliation failed:", error);
      }
    }
    void reconcile();

    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === "CRIV_PUSH_RECEIVED") void refreshHistory();
    };
    navigator.serviceWorker.addEventListener("message", handleMessage);
    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener("message", handleMessage);
    };
  }, [refreshHistory, syncSubscription]);

  async function enableNotifications() {
    setLoading(true);
    setMessage("");
    try {
      if (!supported) throw new Error("This browser does not support push notifications.");
      const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!publicKey) throw new Error("Notification configuration is missing.");

      const result = Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") {
        throw new Error(result === "denied"
          ? "Notifications are blocked. Enable them in browser settings."
          : "Notification permission was not granted.");
      }

      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
        });
      }
      await syncSubscription(subscription);
      setSubscribed(true);
      setMessage("Notifications are enabled on this device.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not enable notifications.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed right-4 top-4 z-[9997] sm:right-5 sm:top-5">
      <button
        type="button"
        onClick={() => { setOpen((value) => !value); void refreshHistory(); }}
        aria-label="Open notifications"
        aria-expanded={open}
        className="relative flex h-11 w-11 items-center justify-center rounded-full border border-yellow-400/70 bg-black/95 text-yellow-300 shadow-xl transition hover:bg-yellow-400 hover:text-black"
      >
        <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <path d="M10 21h4" />
        </svg>
        {unreadCount > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-600 px-1 text-center text-[10px] font-black leading-5 text-white">{unreadCount > 9 ? "9+" : unreadCount}</span>}
        {subscribed && <span className="absolute bottom-0 left-0 h-2.5 w-2.5 rounded-full border border-black bg-green-400" />}
      </button>

      {open && (
        <section className="absolute right-0 mt-3 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-yellow-500/30 bg-[#101010] text-white shadow-2xl" aria-label="Notification center">
          <div className="flex items-center justify-between border-b border-gray-800 px-4 py-3">
            <div>
              <h2 className="text-sm font-black text-yellow-300">Notifications</h2>
              <p className="mt-0.5 text-[11px] text-gray-400">This device</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="rounded px-2 py-1 text-gray-400 hover:bg-gray-800" aria-label="Close notifications">✕</button>
          </div>
          <div className="border-b border-gray-800 px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-gray-300">Push notifications</span>
              <span className={`text-[11px] font-bold ${subscribed ? "text-green-400" : "text-yellow-300"}`}>{subscribed ? "ENABLED" : permission === "denied" ? "BLOCKED" : "NOT ENABLED"}</span>
            </div>
            {!subscribed && permission !== "denied" && (
              <button type="button" onClick={enableNotifications} disabled={loading} className="mt-3 w-full rounded-lg bg-yellow-400 px-3 py-2 text-xs font-black text-black hover:bg-yellow-300 disabled:opacity-60">
                {loading ? "Enabling..." : "Enable notifications"}
              </button>
            )}
            {permission === "denied" && <p className="mt-2 text-xs text-red-300">Notifications are blocked in browser settings. Allow them there to enable this device.</p>}
            {message && <p role="status" className="mt-2 text-xs text-gray-300">{message}</p>}
          </div>
          <div className="max-h-72 overflow-y-auto p-3">
            <div className="mb-2 flex items-center justify-between gap-2 px-1">
              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-500">Recent notifications</p>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllAsRead}
                  className="text-[10px] font-bold text-yellow-300 hover:text-yellow-200"
                >
                  Mark all as read
                </button>
              )}
            </div>
            {history.length === 0 ? <p className="rounded-lg bg-white/5 px-3 py-5 text-center text-xs text-gray-400">No notifications received on this device yet.</p> : history.map((item) => (
              <a
                key={item.id}
                href={safeInternalUrl(item.url)}
                onClick={() => {
                  void markAsRead(item);
                  setOpen(false);
                }}
                className={`mb-2 block rounded-lg border p-3 hover:border-yellow-500/40 ${
                  item.readAt
                    ? "border-gray-800 bg-white/[0.02]"
                    : "border-yellow-500/40 bg-yellow-500/[0.06]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-bold text-white">{item.title}</p>
                  <span className={`shrink-0 text-[9px] font-black ${
                    item.readAt ? "text-gray-500" : "text-yellow-300"
                  }`}>
                    {item.readAt ? "READ" : "UNREAD"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-gray-400">{item.body}</p>
                <p className="mt-2 text-[10px] text-gray-500">{new Date(item.receivedAt).toLocaleString()}</p>
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
