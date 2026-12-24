
"use client";

import { useState } from "react";

export type LatestTip = {
  id: number;
  title: string;
  category: string;
  bookmaker: string;
  booking_code: string;
  total_odds: number | null;
  match_count: number | null;
  screenshot_url: string | null;
  ticket_date: string;
  status: "pending" | "won" | "lost";
};

const categoryNames: Record<string, string> = {
  free_odds: "Free Odds",
  rollover: "Rollover",
  daily_tips: "Daily Tips",
  mikeka: "Mikeka",
};

export default function LatestTips({ tips }: { tips: LatestTip[] }) {
  const [copiedId, setCopiedId] = useState<number | null>(null);

  async function copyBookingCode(tip: LatestTip) {
    try {
      await navigator.clipboard.writeText(tip.booking_code);
      setCopiedId(tip.id);

      window.setTimeout(() => {
        setCopiedId((current) =>
          current === tip.id ? null : current
        );
      }, 2000);
    } catch {
      window.prompt("Copy this booking code:", tip.booking_code);
    }
  }

  return (
    <section className="latest-section">
      <div className="section-heading">
        <div>
          <span className="eyebrow">STAY UPDATED</span>
          <h2>Latest Tips</h2>
        </div>

        <a href="/history" className="view-all">
          View History →
        </a>
      </div>

      {tips.length === 0 ? (
        <div className="empty-state">
          <span>📋</span>
          <h3>No tips published yet</h3>
          <p>
            New free odds, rollover entries, daily tips and
            mikeka will appear here when the administrator
            publishes them.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {tips.map((tip) => (
            <article
              key={tip.id}
              className="overflow-hidden rounded-xl border border-gray-800 bg-[#111] text-white"
            >
              {tip.screenshot_url && (
                <a
                  href={tip.screenshot_url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`View screenshot for ${tip.title}`}
                >
                  <img
                    src={tip.screenshot_url}
                    alt={`${tip.title} ticket screenshot`}
                    className="max-h-64 w-full bg-black object-contain"
                  />
                </a>
              )}

              <div className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-yellow-400">
                    {categoryNames[tip.category] ?? tip.category}
                    {" · "}
                    {tip.bookmaker}
                  </span>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      tip.status === "won"
                        ? "bg-green-900/40 text-green-400"
                        : tip.status === "lost"
                          ? "bg-red-900/40 text-red-400"
                          : "bg-gray-800 text-gray-300"
                    }`}
                  >
                    {tip.status.toUpperCase()}
                  </span>
                </div>

                <h3 className="mt-3 break-words text-lg font-bold">
                  {tip.title}
                </h3>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-black p-3">
                    <p className="text-xs text-gray-500">Total Odds</p>
                    <p className="mt-1 font-bold text-yellow-400">
                      {tip.total_odds !== null
                        ? Number(tip.total_odds).toFixed(2)
                        : "Not set"}
                    </p>
                  </div>

                  <div className="rounded-lg bg-black p-3">
                    <p className="text-xs text-gray-500">Matches</p>
                    <p className="mt-1 font-bold">
                      {tip.match_count ?? 0}
                    </p>
                  </div>
                </div>

                <p className="mt-3 text-sm text-gray-400">
                  Date: {tip.ticket_date}
                </p>

                <div className="mt-4 rounded-lg border border-gray-800 bg-black p-3">
                  <p className="text-xs text-gray-500">
                    BOOKING CODE
                  </p>

                  <p className="mt-2 break-all font-mono text-sm font-bold text-white">
                    {tip.booking_code}
                  </p>

                  <button
                    type="button"
                    onClick={() => copyBookingCode(tip)}
                    className="mt-3 w-full rounded-lg bg-yellow-400 px-4 py-2 text-sm font-bold text-black hover:bg-yellow-300"
                  >
                    {copiedId === tip.id
                      ? "✓ COPIED"
                      : "COPY BOOKING CODE"}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="mt-7 text-center">
        <a
          href="/history"
          className="inline-block rounded-lg border border-yellow-500 px-6 py-3 font-bold text-yellow-400 hover:bg-yellow-400 hover:text-black"
        >
          VIEW ALL TIPS HISTORY →
        </a>
      </div>
    </section>
  );
}
