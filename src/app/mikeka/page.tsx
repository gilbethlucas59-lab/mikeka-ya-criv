
"use client";

import { useEffect, useState } from "react";
import { getTodayTips, type Tip } from "@/lib/tips";
import { supabase } from "@/lib/supabase";

type SiteSettings = {
  site_name: string;
  tagline: string | null;
  logo_path: string | null;
};

export default function MikekaPage() {
  const [mikeka, setMikeka] = useState<Tip[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState<number | null>(null);

  const [settings, setSettings] = useState<SiteSettings>({
    site_name: "MIKEKA YA CRIV",
    tagline: "Free football tips. One platform.",
    logo_path: null,
  });

  useEffect(() => {
    async function loadPage() {
      try {
        const [tipsData, settingsResult] = await Promise.all([
          getTodayTips("mikeka"),
          supabase
            .from("site_settings")
            .select("site_name, tagline, logo_path")
            .eq("id", true)
            .maybeSingle(),
        ]);

        setMikeka(tipsData);

        if (settingsResult.data) {
          setSettings(settingsResult.data);
        }
      } catch (error) {
        console.error("Failed to load mikeka:", error);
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

  function getLogoUrl(path: string) {
    if (!path) return "";

    if (path.startsWith("http")) return path;

    return supabase.storage
      .from("site-assets")
      .getPublicUrl(path).data.publicUrl;
  }

  const logoUrl = getLogoUrl(settings.logo_path || "");

  return (
    <main className="min-h-screen bg-[#080808] px-5 py-10 text-white">
      <div className="mx-auto max-w-5xl">

        <a href="/" className="text-sm text-blue-400 hover:underline">
          ← Back to Home
        </a>

        <div className="mt-8 flex items-center gap-3">
          {logoUrl && (
            <img
              src={logoUrl}
              alt={`${settings.site_name} logo`}
              className="h-12 w-12 rounded-lg border border-gray-800 object-contain"
            />
          )}

          <div>
            <h2 className="text-lg font-black tracking-wide">
              {settings.site_name}
            </h2>

            <p className="text-xs text-gray-400">
              {settings.tagline}
            </p>
          </div>
        </div>

        <header className="mb-10 mt-8 rounded-2xl border border-blue-900 bg-gradient-to-r from-[#071827] to-[#101010] p-8">
          <p className="font-bold tracking-[0.3em] text-blue-400">
            1WIN
          </p>

          <h1 className="mt-3 text-4xl font-black md:text-5xl">
            MIKEKA
          </h1>

          <p className="mt-3 text-gray-300">
            High-odds accumulator tickets with total odds of 10.00 and above.
          </p>

          <span className="mt-5 inline-block rounded-md border border-blue-700 bg-blue-950 px-4 py-2 text-sm font-bold text-blue-300">
            10.00+ ODDS
          </span>
        </header>

        <section>
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-2xl font-bold">Today's Mikeka</h2>

            <span className="text-sm text-gray-400">
              {mikeka.length} ticket(s)
            </span>
          </div>

          {loading ? (
            <p className="py-10 text-center text-gray-400">
              Loading today's mikeka...
            </p>
          ) : mikeka.length === 0 ? (
            <div className="rounded-xl border border-gray-800 bg-[#111] p-10 text-center">
              <h3 className="text-xl font-bold">
                No Mikeka Available Today
              </h3>

              <p className="mt-3 text-gray-400">
                New tickets will appear here when published.
              </p>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              {mikeka.map((ticket) => (
                <article
                  key={ticket.id}
                  className="rounded-xl border border-gray-800 bg-[#111] p-6"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold">{ticket.title}</h3>

                    <span className="rounded-full bg-yellow-950 px-3 py-1 text-xs text-yellow-400">
                      {ticket.status.toUpperCase()}
                    </span>
                  </div>

                  {ticket.screenshot_path && (
                    <img
                      src={getScreenshotUrl(ticket.screenshot_path)}
                      alt="Mikeka ticket screenshot"
                      className="mt-5 max-h-96 w-full rounded-lg object-contain"
                    />
                  )}

                  <div className="mt-6 grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-gray-500">
                        TOTAL ODDS
                      </p>

                      <p className="mt-1 text-2xl font-black text-blue-400">
                        {ticket.total_odds !== null
                          ? Number(ticket.total_odds).toFixed(2)
                          : "N/A"}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">MATCHES</p>

                      <p className="mt-1 text-2xl font-black">
                        {ticket.match_count ?? 0}
                      </p>
                    </div>
                  </div>

                  <p className="mt-5 text-sm text-gray-400">
                    {ticket.ticket_date}
                  </p>

                  <div className="mt-5 rounded-lg border border-gray-800 bg-black p-4">
                    <p className="text-xs text-gray-500">
                      BOOKING CODE
                    </p>

                    <p className="mt-2 break-all font-mono text-lg font-bold tracking-wider">
                      {ticket.booking_code}
                    </p>
                  </div>

                  <button
                    onClick={() =>
                      copyCode(ticket.booking_code, ticket.id)
                    }
                    className="mt-4 w-full rounded-lg bg-blue-600 px-5 py-3 font-bold text-white transition hover:bg-blue-500"
                  >
                    {copied === ticket.id
                      ? "COPIED!"
                      : "COPY BOOKING CODE"}
                  </button>
                </article>
              ))}
            </div>
          )}

          <p className="mt-10 text-center text-xs text-gray-500">
            Betting involves risk. Predictions are not guarantees of winning.
            18+ only.
          </p>
        </section>
      </div>
    </main>
  );
}
