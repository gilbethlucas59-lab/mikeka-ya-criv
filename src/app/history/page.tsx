
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  getTips,
  getTanzaniaToday,
  type Tip,
} from "@/lib/tips";
import { supabase } from "@/lib/supabase";
import Link from "next/link";

const categoryNames: Record<string, string> = {
  free_odds: "Free Odds",
  rollover: "Rollover",
  daily_tips: "Daily Tips",
  mikeka: "Mikeka",
};

type SiteSettings = {
  site_name: string;
  tagline: string | null;
  logo_path: string | null;
};

export default function HistoryPage() {
  const [historyData, setHistoryData] = useState<Tip[]>([]);
  const [loading, setLoading] = useState(true);
  const [today, setToday] = useState("");

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [status, setStatus] = useState("All");
  const [date, setDate] = useState("");
  const [copied, setCopied] = useState<number | null>(null);

  const [settings, setSettings] = useState<SiteSettings>({
    site_name: "MIKEKA YA CRIV",
    tagline: "Free football tips. One platform.",
    logo_path: null,
  });

  // Read Tanzania date after the component mounts.
  // This prevents Next.js prerender errors caused by new Date().
  useEffect(() => {
    setToday(getTanzaniaToday());

    async function loadHistory() {
      try {
        const categories: Tip["category"][] = [
          "free_odds",
          "rollover",
          "daily_tips",
          "mikeka",
        ];

        const [results, settingsResult] = await Promise.all([
          Promise.all(categories.map((item) => getTips(item))),
          supabase
            .from("site_settings")
            .select("site_name, tagline, logo_path")
            .eq("id", true)
            .maybeSingle(),
        ]);

        setHistoryData(
          results.flat().sort((a, b) => {
            const dateComparison =
              b.ticket_date.localeCompare(a.ticket_date);

            if (dateComparison !== 0) {
              return dateComparison;
            }

            return (
              new Date(b.created_at).getTime() -
              new Date(a.created_at).getTime()
            );
          })
        );

        if (settingsResult.data) {
          setSettings(settingsResult.data);
        }
      } catch (error) {
        console.error("HISTORY LOADING ERROR:", error);
      } finally {
        setLoading(false);
      }
    }

    loadHistory();
  }, []);

  // Only previous Tanzania dates appear in History.
  const filteredHistory = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();

    return historyData.filter((ticket) => {
      const isPreviousDay =
        today !== "" && ticket.ticket_date < today;

      const matchesSearch =
        ticket.booking_code.toLowerCase().includes(searchTerm) ||
        ticket.title.toLowerCase().includes(searchTerm);

      const matchesCategory =
        category === "All" ||
        categoryNames[ticket.category] === category;

      const matchesStatus =
        status === "All" ||
        ticket.status === status.toLowerCase();

      const matchesDate =
        date === "" || ticket.ticket_date === date;

      return (
        isPreviousDay &&
        matchesSearch &&
        matchesCategory &&
        matchesStatus &&
        matchesDate
      );
    });
  }, [historyData, search, category, status, date, today]);

  // Group tickets by their actual ticket date.
  const groupedHistory = useMemo(() => {
    const groups = new Map<string, Tip[]>();

    for (const ticket of filteredHistory) {
      const existing = groups.get(ticket.ticket_date) ?? [];
      existing.push(ticket);
      groups.set(ticket.ticket_date, existing);
    }

    const sortedDates = Array.from(groups.keys()).sort();

    return Array.from(groups.entries())
      .sort(([dateA], [dateB]) => dateB.localeCompare(dateA))
      .map(([ticketDate, tickets]) => ({
        ticketDate,
        dayNumber: sortedDates.indexOf(ticketDate) + 1,
        tickets,
      }));
  }, [filteredHistory]);

  function getScreenshotUrl(path: string) {
    if (path.startsWith("http")) {
      return path;
    }

    return supabase.storage
      .from("tip-screenshots")
      .getPublicUrl(path).data.publicUrl;
  }

  function getLogoUrl(path: string) {
    if (!path) {
      return "";
    }

    if (path.startsWith("http")) {
      return path;
    }

    return supabase.storage
      .from("site-assets")
      .getPublicUrl(path).data.publicUrl;
  }

  function formatDate(dateValue: string) {
    const [year, month, day] = dateValue.split("-").map(Number);

    return new Date(year, month - 1, day).toLocaleDateString(
      "en-GB",
      {
        day: "numeric",
        month: "long",
        year: "numeric",
      }
    );
  }

  async function copyCode(code: string, id: number) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(id);

      setTimeout(() => setCopied(null), 2000);
    } catch {
      alert("Copy failed. Please copy the booking code manually.");
    }
  }

  function clearFilters() {
    setSearch("");
    setCategory("All");
    setStatus("All");
    setDate("");
  }

  const logoUrl = getLogoUrl(settings.logo_path || "");

  return (
    <main className="min-h-screen bg-[#080808] px-5 py-10 text-white">
      <div className="mx-auto max-w-6xl">

        <Link
          href="/"
          className="text-sm text-yellow-400 hover:underline"
        >
          ← Back to Home
        </Link>

        {/* WEBSITE BRANDING */}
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

        {/* HISTORY HEADER */}
        <header className="mb-8 mt-8 rounded-2xl border border-yellow-800 bg-gradient-to-r from-[#30220b] to-[#101010] p-8">
          <p className="font-bold tracking-[0.3em] text-yellow-400">
            {settings.site_name}
          </p>

          <h1 className="mt-3 text-4xl font-black md:text-5xl">
            TIPS HISTORY
          </h1>

          <p className="mt-3 text-gray-300">
            Browse previous tickets, screenshots, booking codes and results.
          </p>

          <div className="mt-5 inline-flex rounded-lg border border-yellow-700 bg-yellow-950 px-4 py-2 text-sm font-bold text-yellow-300">
            {filteredHistory.length} ARCHIVED TICKETS
          </div>
        </header>

        {/* SEARCH AND FILTERS */}
        <section className="rounded-2xl border border-gray-800 bg-[#111] p-5 md:p-7">
          <h2 className="mb-5 text-2xl font-bold">
            Find Previous Tickets
          </h2>

          <div className="grid gap-4 md:grid-cols-2">
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search booking code or title..."
              className="rounded-lg border border-gray-700 bg-black px-4 py-3 text-white outline-none focus:border-yellow-500"
            />

            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="rounded-lg border border-gray-700 bg-black px-4 py-3 text-white outline-none focus:border-yellow-500"
            >
              <option value="All">All Categories</option>
              <option value="Free Odds">Free Odds</option>
              <option value="Rollover">Rollover</option>
              <option value="Daily Tips">Daily Tips</option>
              <option value="Mikeka">Mikeka</option>
            </select>

            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="rounded-lg border border-gray-700 bg-black px-4 py-3 text-white outline-none focus:border-yellow-500"
            >
              <option value="All">All Results</option>
              <option value="Won">Won</option>
              <option value="Lost">Lost</option>
              <option value="Pending">Pending</option>
            </select>

            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="rounded-lg border border-gray-700 bg-black px-4 py-3 text-white outline-none focus:border-yellow-500"
            />
          </div>

          <div className="mt-4 flex justify-end">
            <button
              onClick={clearFilters}
              className="rounded-lg border border-gray-700 px-4 py-2 text-sm text-gray-300 transition hover:border-yellow-500 hover:text-yellow-400"
            >
              CLEAR FILTERS
            </button>
          </div>

          <div className="mt-6 flex items-center justify-between">
            <h3 className="font-bold">Previous Tickets</h3>

            <span className="text-sm text-gray-400">
              {filteredHistory.length} result(s)
            </span>
          </div>

          {/* ARCHIVED TICKETS */}
          <div className="mt-5 space-y-8">
            {loading || !today ? (
              <p className="py-10 text-center text-gray-400">
                Loading history...
              </p>
            ) : groupedHistory.length > 0 ? (
              groupedHistory.map((group) => (
                <section
                  key={group.ticketDate}
                  className="space-y-4"
                >
                  {/* DAY HEADING */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-yellow-900 pb-3">
                    <div>
                      <h3 className="text-xl font-black text-yellow-400">
                        DAY {group.dayNumber}
                      </h3>

                      <p className="mt-1 text-sm text-gray-400">
                        {formatDate(group.ticketDate)}
                      </p>
                    </div>

                    <span className="rounded-full border border-gray-700 bg-black px-3 py-1 text-xs text-gray-300">
                      {group.tickets.length} ticket(s)
                    </span>
                  </div>

                  {/* TICKETS FOR THIS DAY */}
                  <div className="grid gap-5 lg:grid-cols-2">
                    {group.tickets.map((ticket) => (
                      <article
                        key={ticket.id}
                        className="rounded-xl border border-gray-800 bg-black p-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <h4 className="font-bold text-white">
                            {ticket.title}
                          </h4>

                          <span
                            className={`rounded-full px-3 py-1 text-xs font-bold ${
                              ticket.status === "won"
                                ? "bg-green-950 text-green-400"
                                : ticket.status === "lost"
                                  ? "bg-red-950 text-red-400"
                                  : "bg-yellow-950 text-yellow-400"
                            }`}
                          >
                            {ticket.status.toUpperCase()}
                          </span>
                        </div>

                        {/* ORIGINAL SCREENSHOT */}
                        {ticket.screenshot_path && (
                          <img
                            src={getScreenshotUrl(ticket.screenshot_path)}
                            alt={`${ticket.title} ticket screenshot`}
                            loading="lazy"
                            className="mt-5 max-h-[450px] w-full rounded-lg border border-gray-800 object-contain"
                          />
                        )}

                        {/* TICKET DETAILS */}
                        <div className="mt-5 grid grid-cols-2 gap-4">
                          <div>
                            <p className="text-xs text-gray-500">
                              CATEGORY
                            </p>

                            <p className="mt-1 text-sm font-semibold">
                              {categoryNames[ticket.category]}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-gray-500">
                              BOOKMAKER
                            </p>

                            <p className="mt-1 text-sm font-semibold">
                              {ticket.bookmaker}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-gray-500">
                              TOTAL ODDS
                            </p>

                            <p className="mt-1 font-bold text-yellow-400">
                              {ticket.total_odds !== null
                                ? Number(ticket.total_odds).toFixed(2)
                                : "N/A"}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-gray-500">
                              MATCHES
                            </p>

                            <p className="mt-1 text-sm font-semibold">
                              {ticket.match_count ?? 0}
                            </p>
                          </div>
                        </div>

                        {/* BOOKING CODE */}
                        <div className="mt-5 rounded-lg border border-gray-800 bg-[#080808] p-4">
                          <p className="text-xs text-gray-500">
                            BOOKING CODE
                          </p>

                          <p className="mt-2 break-all font-mono text-lg font-bold tracking-wider text-white">
                            {ticket.booking_code}
                          </p>
                        </div>

                        <button
                          onClick={() =>
                            copyCode(ticket.booking_code, ticket.id)
                          }
                          className="mt-4 w-full rounded-lg bg-yellow-600 px-5 py-3 font-bold text-black transition hover:bg-yellow-500"
                        >
                          {copied === ticket.id
                            ? "COPIED!"
                            : "COPY BOOKING CODE"}
                        </button>
                      </article>
                    ))}
                  </div>
                </section>
              ))
            ) : (
              <div className="rounded-xl border border-dashed border-gray-700 p-10 text-center">
                <p className="font-bold text-gray-300">
                  No archived tickets found
                </p>

                <p className="mt-2 text-sm text-gray-500">
                  Previous days' published tickets will automatically appear here.
                </p>
              </div>
            )}
          </div>
        </section>

        <p className="mt-8 text-center text-xs text-gray-500">
          Historical results are displayed for reference. Past results do not
          guarantee future outcomes. 18+ only.
        </p>
      </div>
    </main>
  );
}
