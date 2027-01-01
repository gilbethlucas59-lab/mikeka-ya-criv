"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const STORAGE_KEY = "criv_visitor_id";

function getVisitorId(): string {
  let id = window.localStorage.getItem(STORAGE_KEY);
  if (!id) {
    id = window.crypto.randomUUID();
    window.localStorage.setItem(STORAGE_KEY, id);
  }
  return id;
}

export default function VisitorTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin") || pathname.startsWith("/criv-control")) return;

    const sendVisit = () => {
      void fetch("/api/analytics/visit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visitorId: getVisitorId(),
          path: pathname,
          referrer: document.referrer || "",
        }),
        keepalive: true,
      }).catch(() => {
        // Analytics must never interrupt normal website use.
      });
    };

    sendVisit();
    const heartbeat = window.setInterval(sendVisit, 60_000);
    return () => window.clearInterval(heartbeat);
  }, [pathname]);

  return null;
}
