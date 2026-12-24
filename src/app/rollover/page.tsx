
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getTips, type Tip } from "@/lib/tips";
import { supabase } from "@/lib/supabase";

type SiteSettings = {
  site_name: string;
  logo_path: string | null;
  tagline: string | null;
};

export default function RolloverPage() {
  // Stable initial values prevent reading the current time during prerender.
  const [month, setMonth] = useState(new Date(2000, 0, 1));
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const [tips, setTips] = useState<Tip[]>([]);

  const [settings, setSettings] = useState<SiteSettings>({
    site_name: "MIKEKA YA CRIV",
    logo_path: null,
    tagline: "Free football tips. One platform.",
  });

  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState<number | null>(null);

  useEffect(() => {
    // Initialize the calendar using the visitor's current local date.
    const today = new Date();

    setMonth(
      new Date(today.getFullYear(), today.getMonth(), 1)
    );

    setSelectedDay(today.getDate());

    async function loadPage() {
      try {
        const [tipsResult, settingsResult] = await Promise.all([
          getTips("rollover"),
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
        console.error("ROLLOVER PAGE ERROR:", error);
      } finally {
        setLoading(false);
      }
    }

    loadPage();
  }, []);

  const year = month.getFullYear();
  const monthIndex = month.getMonth();

  const daysInMonth = new Date(
    year,
    monthIndex + 1,
    0
  ).getDate();

  const firstDay = new Date(
    year,
    monthIndex,
    1
  ).getDay();

  const monthName = month.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const days = Array.from(
    { length: daysInMonth },
    (_, i) => i + 1
  );

  const emptyDays = Array.from(
    { length: firstDay },
    (_, i) => i
  );

  function changeMonth(amount: number) {
    setMonth(
      new Date(year, monthIndex + amount, 1)
    );

    setSelectedDay(null);
  }

  const selectedDate = selectedDay
    ? `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(
        selectedDay
      ).padStart(2, "0")}`
    : null;

  const selectedTips = tips.filter(
    (tip) => tip.ticket_date === selectedDate
  );

  function getScreenshotUrl(path: string) {
    if (path.startsWith("http")) return path;

    return supabase.storage
      .from("tip-screenshots")
      .getPublicUrl(path).data.publicUrl;
  }

  async function copyCode(code: string, id: number) {
    try {
      await navigator.clipboard.writeText(code);

      setCopied(id);

      setTimeout(() => setCopied(null), 2000);
    } catch {
      alert("Copy failed. Please copy the code manually.");
    }
  }

  const logoUrl = settings.logo_path
    ? settings.logo_path.startsWith("http")
      ? settings.logo_path
      : supabase.storage
          .from("site-assets")
          .getPublicUrl(settings.logo_path).data.publicUrl
    : null;

  return (
    <main className="min-h-screen bg-[#080808] px-4 py-10 text-white md:px-6">
      <div className="mx-auto max-w-5xl">

        <Link
          href="/"
          className="text-sm text-yellow-400 hover:underline"
        >
          ← Back to Home
        </Link>

        {/* WEBSITE BRANDING */}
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

        {/* ROLLOVER HEADER */}
        <header className="mb-8 rounded-2xl border border-yellow-800 bg-gradient-to-r from-[#30220b] to-[#101010] p-8">
          <p className="font-bold tracking-[0.3em] text-yellow-400">
            AFROPARI
          </p>

          <h1 className="mt-3 text-4xl font-black md:text-5xl">
            ROLLOVER
          </h1>

          <p className="mt-3 text-gray-300">
            {settings.tagline ||
              "Follow the monthly rollover challenge, day by day."}
          </p>

          <span className="mt-5 inline-block rounded-md border border-yellow-700 bg-yellow-950 px-4 py-2 text-sm font-bold text-yellow-300">
            MONTHLY CALENDAR
          </span>
        </header>

        {/* MONTHLY CALENDAR */}
        <section className="rounded-2xl border border-gray-800 bg-[#111] p-5 md:p-8">

          <div className="mb-6 flex items-center justify-between gap-3">
            <button
              onClick={() => changeMonth(-1)}
              className="rounded-lg border border-gray-700 px-4 py-2 text-sm hover:bg-gray-800"
            >
              ← Previous
            </button>

            <h2 className="text-center text-xl font-black text-yellow-400 md:text-2xl">
              {monthName}
            </h2>

            <button
              onClick={() => changeMonth(1)}
              className="rounded-lg border border-gray-700 px-4 py-2 text-sm hover:bg-gray-800"
            >
              Next →
            </button>
          </div>

          <div className="grid grid-cols-7 gap-2 text-center">

            {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map(
              (day) => (
                <div
                  key={day}
                  className="py-2 text-xs font-bold text-gray-500"
                >
                  {day}
                </div>
              )
            )}

            {emptyDays.map((day) => (
              <div key={`empty-${day}`} />
            ))}

            {days.map((day) => {
              const date = `${year}-${String(monthIndex + 1).padStart(
                2,
                "0"
              )}-${String(day).padStart(2, "0")}`;

              const hasTicket = tips.some(
                (tip) => tip.ticket_date === date
              );

              return (
                <button
                  key={day}
                  onClick={() => setSelectedDay(day)}
                  className={`relative aspect-square rounded-lg border text-sm font-bold transition ${
                    selectedDay === day
                      ? "border-yellow-400 bg-yellow-500 text-black"
                      : "border-gray-800 bg-black text-white hover:border-yellow-600"
                  }`}
                >
                  {day}

                  {hasTicket && (
                    <span className="absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-green-400" />
                  )}
                </button>
              );
            })}

          </div>

          {/* SELECTED DAY TICKETS */}
          <div className="mt-8 border-t border-gray-800 pt-6">

            {selectedDay ? (
              <>
                <h3 className="text-xl font-bold">
                  Day {selectedDay} —{" "}
                  {new Date(
                    year,
                    monthIndex,
                    selectedDay
                  ).toLocaleDateString("en-US", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </h3>

                {loading ? (
                  <p className="mt-5 text-center text-gray-400">
                    Loading rollover tickets...
                  </p>
                ) : selectedTips.length === 0 ? (
                  <div className="mt-5 rounded-xl border border-dashed border-gray-700 bg-black p-6">
                    <p className="font-bold text-yellow-400">
                      ROLLOVER TICKET
                    </p>

                    <p className="mt-3 text-sm text-gray-400">
                      No rollover ticket has been published for this day yet.
                    </p>
                  </div>
                ) : (
                  <div className="mt-5 grid gap-6 md:grid-cols-2">

                    {selectedTips.map((tip) => (
                      <article
                        key={tip.id}
                        className="rounded-xl border border-gray-800 bg-black p-5"
                      >

                        <div className="flex items-center justify-between gap-3">
                          <h4 className="font-bold">
                            {tip.title}
                          </h4>

                          <span className="rounded-full bg-yellow-950 px-3 py-1 text-xs text-yellow-400">
                            {tip.status.toUpperCase()}
                          </span>
                        </div>

                        {tip.screenshot_path && (
                          <img
                            src={getScreenshotUrl(tip.screenshot_path)}
                            alt="Rollover ticket screenshot"
                            className="mt-5 w-full rounded-lg"
                          />
                        )}

                        <div className="mt-5 grid grid-cols-2 gap-4">

                          <div>
                            <p className="text-xs text-gray-500">
                              TOTAL ODDS
                            </p>

                            <p className="mt-1 text-2xl font-black text-yellow-400">
                              {tip.total_odds !== null
                                ? Number(tip.total_odds).toFixed(2)
                                : "N/A"}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-gray-500">
                              MATCHES
                            </p>

                            <p className="mt-1 text-2xl font-black">
                              {tip.match_count ?? 0}
                            </p>
                          </div>

                        </div>

                        <div className="mt-5 rounded-lg border border-gray-800 p-4">
                          <p className="text-xs text-gray-500">
                            BOOKING CODE
                          </p>

                          <p className="mt-2 break-all font-mono text-lg font-bold">
                            {tip.booking_code}
                          </p>
                        </div>

                        <button
                          onClick={() =>
                            copyCode(tip.booking_code, tip.id)
                          }
                          className="mt-4 w-full rounded-lg bg-yellow-600 px-5 py-3 font-bold text-black hover:bg-yellow-500"
                        >
                          {copied === tip.id
                            ? "COPIED!"
                            : "COPY BOOKING CODE"}
                        </button>

                      </article>
                    ))}

                  </div>
                )}

              </>
            ) : (
              <p className="text-center text-sm text-gray-400">
                Select a calendar day to view its rollover ticket.
              </p>
            )}

          </div>
        </section>

        <p className="mt-8 text-center text-xs text-gray-500">
          Rollover predictions are not guaranteed wins. Betting involves risk.
          18+ only.
        </p>

      </div>
    </main>
  );
}
