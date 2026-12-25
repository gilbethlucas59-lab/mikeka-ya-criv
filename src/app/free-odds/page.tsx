
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getTodayTips, type Tip } from "@/lib/tips";
import { supabase } from "@/lib/supabase";

type SiteSettings = {
  site_name: string;
  logo_path: string | null;
  tagline: string | null;
};

export default function FreeOddsPage() {
  const [tips, setTips] = useState<Tip[]>([]);
  const [settings, setSettings] = useState<SiteSettings>({
    site_name: "MIKEKA YA CRIV",
    logo_path: null,
    tagline: "Free football tips. One platform.",
  });

  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState<number | null>(null);

  useEffect(() => {
    async function loadPage() {
      try {
        const [tipsResult, settingsResult] = await Promise.all([
          getTodayTips("free_odds"),
          supabase
            .from("site_settings")
            .select("site_name, logo_path, tagline")
            .eq("id", true)
            .maybeSingle(),
        ]);

        setTips(tipsResult);

        if (settingsResult.data) {
          setSettings({
            site_name:
              settingsResult.data.site_name || "MIKEKA YA CRIV",
            logo_path: settingsResult.data.logo_path,
            tagline: settingsResult.data.tagline,
          });
        }
      } catch (error) {
        console.error("Failed to load Free Odds:", error);
      } finally {
        setLoading(false);
      }
    }

    loadPage();
  }, []);

  async function copyCode(code: string, id: number) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(id);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      alert("Copy failed. Please copy the code manually.");
    }
  }

  function getScreenshotUrl(path: string) {
    if (path.startsWith("http")) return path;

    return supabase.storage
      .from("tip-screenshots")
      .getPublicUrl(path).data.publicUrl;
  }

  const logoUrl = settings.logo_path
    ? settings.logo_path.startsWith("http")
      ? settings.logo_path
      : supabase.storage
          .from("site-assets")
          .getPublicUrl(settings.logo_path).data.publicUrl
    : null;

  return (
    <main className="min-h-screen bg-[#080808] px-5 py-10 text-white">
      <div className="mx-auto max-w-5xl">
        <Link href="/" className="text-sm text-yellow-400 hover:underline">
          ← Back to Home
        </Link>

        <div className="mb-6 mt-6 flex items-center gap-3">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={`${settings.site_name} logo`}
              className="h-12 w-12 rounded-lg object-contain"
            />
          ) : (
            <span className="text-3xl">⚽</span>
          )}

          <span className="text-lg font-black tracking-wide">
            {settings.site_name}
          </span>

          <span className="rounded border border-yellow-700 px-2 py-1 text-xs text-yellow-400">
            18+
          </span>
        </div>

        <header className="mb-10 rounded-2xl border border-yellow-800 bg-gradient-to-r from-[#30220b] to-[#101010] p-8">
          <p className="font-bold tracking-[0.3em] text-yellow-400">
            AFROPARI
          </p>

          <h1 className="mt-3 text-4xl font-black md:text-5xl">
            FREE ODDS
          </h1>

          <p className="mt-3 text-gray-300">
            {settings.tagline ||
              "Free betting tips, screenshots and booking codes."}
          </p>

          <span className="mt-5 inline-block rounded-md border border-yellow-700 bg-yellow-950 px-4 py-2 text-sm font-bold text-yellow-300">
            100% FREE TIPS
          </span>
        </header>

        <section>
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-2xl font-bold">Today's Free Tips</h2>

            <span className="text-sm text-gray-400">
              {tips.length} ticket(s)
            </span>
          </div>

          {loading ? (
            <p className="py-10 text-center text-gray-400">
              Loading today's free tips...
            </p>
          ) : tips.length === 0 ? (
            <div className="rounded-xl border border-gray-800 bg-[#111] p-10 text-center">
              <h3 className="text-xl font-bold">
                No Free Odds Available Today
              </h3>

              <p className="mt-3 text-gray-400">
                New free tickets will appear here when published.
              </p>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              {tips.map((tip) => (
                <article
                  key={tip.id}
                  className="rounded-xl border border-gray-800 bg-[#111] p-6"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold">{tip.title}</h3>

                    <span className="rounded-full bg-yellow-950 px-3 py-1 text-xs text-yellow-400">
                      {tip.status.toUpperCase()}
                    </span>
                  </div>

                  {tip.screenshot_path ? (
                    <img
                      src={getScreenshotUrl(tip.screenshot_path)}
                      alt="Betting ticket screenshot"
                      className="mt-5 max-h-96 w-full rounded-lg object-contain"
                    />
                  ) : (
                    <div className="mt-5 flex min-h-40 items-center justify-center rounded-lg border border-dashed border-gray-700 bg-black text-center text-sm text-gray-500">
                      Ticket screenshot will appear here
                    </div>
                  )}

                  <p className="mt-5 text-sm text-gray-400">
                    {tip.ticket_date}
                  </p>

                  <div className="mt-5 rounded-lg border border-gray-800 bg-black p-4">
                    <p className="text-xs text-gray-500">BOOKING CODE</p>

                    <p className="mt-2 break-all font-mono text-lg font-bold tracking-wider">
                      {tip.booking_code}
                    </p>
                  </div>

                  <button
                    onClick={() => copyCode(tip.booking_code, tip.id)}
                    className="mt-4 w-full rounded-lg bg-yellow-600 px-5 py-3 font-bold text-black transition hover:bg-yellow-500"
                  >
                    {copied === tip.id ? "COPIED!" : "COPY BOOKING CODE"}
                  </button>
                </article>
              ))}
            </div>
          )}

          <p className="mt-10 text-center text-xs text-gray-500">
            Betting involves risk. Tips are not guarantees of winning. 18+ only.
          </p>
        </section>
      </div>
    </main>
  );
}
