
"use client";

import { useEffect, useMemo, useState } from "react";
import { getTips, type Tip } from "@/lib/tips";
import { supabase } from "@/lib/supabase";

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
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [status, setStatus] = useState("All");
  const [date, setDate] = useState("");

  const [settings, setSettings] = useState<SiteSettings>({
    site_name: "MIKEKA YA CRIV",
    tagline: "Free football tips. One platform.",
    logo_path: null,
  });

  useEffect(() => {
    async function loadHistory() {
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
        results.flat().sort(
          (a, b) =>
            new Date(b.created_at).getTime() -
            new Date(a.created_at).getTime()
        )
      );

      if (settingsResult.data) {
        setSettings(settingsResult.data);
      }

      setLoading(false);
    }

    loadHistory();
  }, []);

  const filteredHistory = useMemo(() => {
    return historyData.filter((ticket) => {
      const searchTerm = search.toLowerCase();

      const matchesSearch =
        ticket.booking_code.toLowerCase().includes(searchTerm) ||
        ticket.title.toLowerCase().includes(searchTerm);

      const matchesCategory =
        category === "All" || categoryNames[ticket.category] === category;

      const matchesStatus =
        status === "All" || ticket.status === status.toLowerCase();

      const matchesDate =
        date === "" || ticket.ticket_date === date;

      return (
        matchesSearch &&
        matchesCategory &&
        matchesStatus &&
        matchesDate
      );
    });
  }, [historyData, search, category, status, date]);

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
      <div className="mx-auto max-w-6xl">

        <a href="/" className="text-sm text-yellow-400 hover:underline">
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

        <header className="mb-8 mt-8 rounded-2xl border border-yellow-800 bg-gradient-to-r from-[#30220b] to-[#101010] p-8">
          <p className="font-bold tracking-[0.3em] text-yellow-400">
            {settings.site_name}
          </p>

          <h1 className="mt-3 text-4xl font-black md:text-5xl">
            TIPS HISTORY
          </h1>

          <p className="mt-3 text-gray-300">
            Browse previous tickets, booking codes and results.
          </p>
        </header>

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
              onClick={() => {
                setSearch("");
                setCategory("All");
                setStatus("All");
                setDate("");
              }}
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

          <div className="mt-4 space-y-4">
            {loading ? (
              <p className="py-10 text-center text-gray-400">
                Loading history...
              </p>
            ) : filteredHistory.length > 0 ? (
              filteredHistory.map((ticket) => (
                <article
                  key={ticket.id}
                  className="rounded-xl border border-gray-800 bg-black p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h4 className="font-bold">{ticket.title}</h4>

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

                  <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
                    <div>
                      <p className="text-xs text-gray-500">CATEGORY</p>
                      <p className="mt-1 text-sm">
                        {categoryNames[ticket.category]}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">TOTAL ODDS</p>
                      <p className="mt-1 font-bold text-yellow-400">
                        {ticket.total_odds !== null
                          ? Number(ticket.total_odds).toFixed(2)
                          : "N/A"}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">BOOKING CODE</p>
                      <p className="mt-1 break-all font-mono text-sm">
                        {ticket.booking_code}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">DATE</p>
                      <p className="mt-1 text-sm">
                        {ticket.ticket_date}
                      </p>
                    </div>
                  </div>
                </article>
              ))
            ) : (
              <div className="rounded-xl border border-dashed border-gray-700 p-10 text-center">
                <p className="font-bold text-gray-300">
                  No tickets found
                </p>

                <p className="mt-2 text-sm text-gray-500">
                  Try another search or change your filters.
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
