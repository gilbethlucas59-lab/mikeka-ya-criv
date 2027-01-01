"use client";

import { useEffect, useState } from "react";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const rawData = window.atob(base64);
  const output = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; i++) {
    output[i] = rawData.charCodeAt(i);
  }

  return output;
}

export default function PushNotificationButton() {
  const [supported, setSupported] = useState(false);
  const [permission, setPermission] =
    useState<NotificationPermission>("default");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const available =
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window;

      setSupported(available);

      if (available) {
        setPermission(Notification.permission);
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  async function enableNotifications() {
    setLoading(true);
    setMessage("");

    try {
      if (!supported) {
        throw new Error("This browser does not support push notifications.");
      }

      const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

      if (!publicKey) {
        throw new Error("Notification configuration is missing.");
      }

      const result = await Notification.requestPermission();
      setPermission(result);

      if (result !== "granted") {
        throw new Error(
          result === "denied"
            ? "Notifications are blocked. Enable them in browser settings."
            : "Notification permission was not granted."
        );
      }

      const registration = await navigator.serviceWorker.ready;

      let subscription =
        await registration.pushManager.getSubscription();

      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(
            publicKey
          ) as unknown as BufferSource,
        });
      }

      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(subscription),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not save subscription.");
      }

      setMessage("Notifications enabled successfully!");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  if (!supported) {
    return null;
  }

  if (permission === "denied") {
    return null;
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex max-w-[calc(100%-2rem)] flex-col items-end gap-2">
      {message && (
        <p
          role="status"
          className="max-w-xs rounded-lg border border-yellow-500/30 bg-black px-3 py-2 text-xs text-white shadow-lg"
        >
          {message}
        </p>
      )}

      {permission !== "granted" || message !== "Notifications enabled successfully!" ? (
        <button
          type="button"
          onClick={enableNotifications}
          disabled={loading}
          className="rounded-full border border-yellow-400 bg-black px-5 py-3 text-sm font-semibold text-yellow-300 shadow-xl transition hover:bg-yellow-400 hover:text-black disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Enabling..." : "Enable Notifications"}
        </button>
      ) : (
        <span className="rounded-full border border-green-500/40 bg-black px-4 py-2 text-xs font-semibold text-green-400 shadow-xl">
          Notifications enabled
        </span>
      )}
    </div>
  );
}
