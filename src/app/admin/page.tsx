
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";

import AdminSidebar from "@/components/admin/AdminSidebar";
import { supabase } from "@/lib/supabase";

type TipStats = {
  total: number;
  published: number;
  drafts: number;
  pending: number;
  won: number;
  lost: number;
  freeOdds: number;
  rollover: number;
  dailyTips: number;
  mikeka: number;
};

type DashboardTip = {
  id: number;
  title: string;
  category: string;
  booking_code: string;
  total_odds: number | null;
  match_count: number | null;
  status: string;
  is_published: boolean;
  ticket_date: string;
  created_at: string;
};

const emptyStats: TipStats = {
  total: 0,
  published: 0,
  drafts: 0,
  pending: 0,
  won: 0,
  lost: 0,
  freeOdds: 0,
  rollover: 0,
  dailyTips: 0,
  mikeka: 0,
};

const categoryNames: Record<string, string> = {
  free_odds: "Free Odds",
  rollover: "Rollover",
  daily_tips: "Daily Tips",
  mikeka: "Mikeka",
};

export default function AdminDashboard() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState<TipStats>(emptyStats);
  const [recentTips, setRecentTips] = useState<DashboardTip[]>([]);
  const [allTips, setAllTips] = useState<DashboardTip[]>([]);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setRefreshing(true);
    setError("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        router.replace("/admin/login");
        return;
      }

      const { data: admin, error: adminError } = await supabase
        .from("admin_users")
        .select("user_id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (adminError || !admin) {
        await supabase.auth.signOut();
        router.replace("/admin/login");
        return;
      }

      setEmail(user.email ?? "");

      const { data, error: tipsError } = await supabase
        .from("tips")
        .select(
          "id, title, category, booking_code, total_odds, match_count, status, is_published, ticket_date, created_at"
        )
        .order("created_at", { ascending: false });

      if (tipsError) {
        setError("Could not load dashboard data: " + tipsError.message);
        return;
      }

      const tips = (data ?? []) as DashboardTip[];

      setAllTips(tips);
      setRecentTips(tips.slice(0, 5));

      setStats({
        total: tips.length,
        published: tips.filter((tip) => tip.is_published).length,
        drafts: tips.filter((tip) => !tip.is_published).length,
        pending: tips.filter((tip) => tip.status === "pending").length,
        won: tips.filter((tip) => tip.status === "won").length,
        lost: tips.filter((tip) => tip.status === "lost").length,
        freeOdds: tips.filter((tip) => tip.category === "free_odds").length,
        rollover: tips.filter((tip) => tip.category === "rollover").length,
        dailyTips: tips.filter((tip) => tip.category === "daily_tips").length,
        mikeka: tips.filter((tip) => tip.category === "mikeka").length,
      });
    } catch {
      setError("An unexpected error occurred while loading dashboard.");
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080808] text-white">
        <p className="text-gray-400">Verifying administrator...</p>
      </main>
    );
  }

  const resolvedTips = stats.won + stats.lost;

  const winRate =
    resolvedTips > 0 ? (stats.won / resolvedTips) * 100 : 0;

  const statCards = [
    { label: "Total Tips", value: stats.total, color: "text-white" },
    { label: "Published", value: stats.published, color: "text-green-400" },
    { label: "Drafts", value: stats.drafts, color: "text-yellow-400" },
    { label: "Pending", value: stats.pending, color: "text-blue-400" },
    { label: "Won", value: stats.won, color: "text-green-400" },
    { label: "Lost", value: stats.lost, color: "text-red-400" },
  ];

  const categoryCards = [
    {
      name: "Free Odds",
      bookmaker: "AFROPARI",
      count: stats.freeOdds,
      color: "border-yellow-800",
      text: "text-yellow-400",
      href: "/free-odds",
      description: "Free odds tickets and booking codes.",
    },
    {
      name: "Rollover",
      bookmaker: "AFROPARI",
      count: stats.rollover,
      color: "border-yellow-800",
      text: "text-yellow-400",
      href: "/rollover",
      description: "Daily rollover tickets.",
    },
    {
      name: "Daily Tips",
      bookmaker: "1WIN",
      count: stats.dailyTips,
      color: "border-blue-900",
      text: "text-blue-400",
      href: "/daily-tips",
      description: "Tickets below 10.00 odds.",
    },
    {
      name: "Mikeka",
      bookmaker: "1WIN",
      count: stats.mikeka,
      color: "border-blue-900",
      text: "text-blue-400",
      href: "/mikeka",
      description: "High-odds accumulator tickets.",
    },
  ];

  const categoryPerformance = [
    "free_odds",
    "rollover",
    "daily_tips",
    "mikeka",
  ].map((category) => ({
    category: categoryNames[category],
    Won: allTips.filter(
      (tip) => tip.category === category && tip.status === "won"
    ).length,
    Lost: allTips.filter(
      (tip) => tip.category === category && tip.status === "lost"
    ).length,
    Pending: allTips.filter(
      (tip) => tip.category === category && tip.status === "pending"
    ).length,
  }));

  const resultData = [
    { name: "Won", value: stats.won, color: "#22c55e" },
    { name: "Lost", value: stats.lost, color: "#ef4444" },
    { name: "Pending", value: stats.pending, color: "#3b82f6" },
  ].filter((item) => item.value > 0);

  const monthlyPerformance = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - (5 - index));

    const year = date.getFullYear();
    const month = date.getMonth();

    const monthTips = allTips.filter((tip) => {
      const ticketDate = new Date(`${tip.ticket_date}T00:00:00`);

      return (
        ticketDate.getFullYear() === year &&
        ticketDate.getMonth() === month
      );
    });

    return {
      month: date.toLocaleDateString("en", { month: "short" }),
      Won: monthTips.filter((tip) => tip.status === "won").length,
      Lost: monthTips.filter((tip) => tip.status === "lost").length,
      Total: monthTips.length,
    };
  });

  return (
    <div className="min-h-screen bg-[#080808] text-white">
      <AdminSidebar />

      <main className="min-h-screen px-5 py-10 pt-20 lg:ml-72 lg:px-10 lg:pt-10">
        <div className="mx-auto max-w-6xl">

          {/* HEADER */}
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-800 pb-6">
            <div>
              <p className="font-bold tracking-[0.3em] text-yellow-400">
                MIKEKA YA CRIV
              </p>

              <h1 className="mt-2 text-3xl font-black md:text-4xl">
                ADMIN DASHBOARD
              </h1>

              <p className="mt-2 text-sm text-gray-400">
                Logged in as: {email}
              </p>
            </div>

            <button
              onClick={loadDashboard}
              disabled={refreshing}
              className="rounded-lg border border-gray-700 px-4 py-3 text-sm text-gray-300 hover:bg-gray-900 disabled:opacity-50"
            >
              {refreshing ? "Refreshing..." : "↻ Refresh"}
            </button>
          </header>

          {/* ERROR */}
          {error && (
            <div className="mt-6 rounded-lg border border-red-900 bg-red-950 p-4 text-sm text-red-300">
              {error}
            </div>
          )}

          {/* WEBSITE OVERVIEW */}
          <section className="mt-10">
            <h2 className="text-2xl font-bold">Website Overview</h2>

            <p className="mt-2 text-sm text-gray-400">
              Live statistics from your Supabase database.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3">
              {statCards.map((stat) => (
                <article
                  key={stat.label}
                  className="rounded-xl border border-gray-800 bg-[#111] p-5"
                >
                  <p className="text-sm text-gray-400">{stat.label}</p>

                  <p className={`mt-3 text-3xl font-black ${stat.color}`}>
                    {stat.value}
                  </p>
                </article>
              ))}
            </div>
          </section>

          {/* QUICK ACTIONS */}
          <section className="mt-10">
            <h2 className="text-2xl font-bold">Quick Actions</h2>

            <div className="mt-5 flex flex-wrap gap-4">
              <button
                onClick={() => router.push("/admin/tips/new")}
                className="rounded-lg bg-yellow-400 px-6 py-3 font-bold text-black hover:bg-yellow-300"
              >
                + ADD NEW TIP
              </button>

              <button
                onClick={() => router.push("/admin/tips")}
                className="rounded-lg border border-yellow-500 px-6 py-3 font-bold text-yellow-400 hover:bg-yellow-950"
              >
                MANAGE TIPS
              </button>
            </div>
          </section>

          {/* CATEGORY MANAGEMENT */}
          <section className="mt-10">
            <h2 className="text-2xl font-bold">Category Management</h2>

            <div className="mt-6 grid gap-5 md:grid-cols-2">
              {categoryCards.map((category) => (
                <article
                  key={category.name}
                  className={`rounded-xl border ${category.color} bg-[#111] p-6`}
                >
                  <p className={`font-bold ${category.text}`}>
                    {category.bookmaker}
                  </p>

                  <div className="mt-3 flex items-center justify-between gap-3">
                    <h3 className="text-xl font-black">
                      {category.name}
                    </h3>

                    <span className="text-2xl font-black">
                      {category.count}
                    </span>
                  </div>

                  <p className="mt-2 text-sm text-gray-400">
                    {category.description}
                  </p>

                  <a
                    href={category.href}
                    className={`mt-5 inline-block text-sm font-bold ${category.text} hover:underline`}
                  >
                    View {category.name} →
                  </a>
                </article>
              ))}
            </div>
          </section>

          {/* RECENT TIPS */}
          <section className="mt-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-bold">Recent Tips</h2>

                <p className="mt-2 text-sm text-gray-400">
                  Your five latest tickets, including drafts.
                </p>
              </div>

              <button
                onClick={() => router.push("/admin/tips")}
                className="text-sm font-bold text-yellow-400 hover:underline"
              >
                Manage All Tips →
              </button>
            </div>

            <div className="mt-5 space-y-4">
              {recentTips.length === 0 ? (
                <div className="rounded-xl border border-gray-800 bg-[#111] p-6 text-center text-gray-400">
                  No tips have been added yet.
                </div>
              ) : (
                recentTips.map((tip) => (
                  <article
                    key={tip.id}
                    className="rounded-xl border border-gray-800 bg-[#111] p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0">
                        <h3 className="break-words font-bold text-white">
                          {tip.title}
                        </h3>

                        <p className="mt-2 text-sm text-gray-400">
                          {categoryNames[tip.category] ?? tip.category}
                          {" • "}
                          {tip.ticket_date}
                        </p>

                        <p className="mt-2 break-all text-sm text-yellow-400">
                          Booking Code: {tip.booking_code}
                        </p>

                        <p className="mt-2 text-sm text-gray-400">
                          Odds: {tip.total_odds ?? "N/A"}
                          {" • "}
                          Matches: {tip.match_count ?? 0}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <span className="rounded-full bg-gray-800 px-3 py-1 text-xs">
                          {tip.status.toUpperCase()}
                        </span>

                        <span
                          className={`rounded-full px-3 py-1 text-xs ${
                            tip.is_published
                              ? "bg-green-950 text-green-400"
                              : "bg-yellow-950 text-yellow-400"
                          }`}
                        >
                          {tip.is_published ? "PUBLISHED" : "DRAFT"}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => router.push("/admin/tips")}
                      className="mt-4 text-sm font-bold text-yellow-400 hover:underline"
                    >
                      Manage Tips →
                    </button>
                  </article>
                ))
              )}
            </div>
          </section>

          {/* TIPS HISTORY */}
          <section className="mt-10 rounded-xl border border-gray-800 bg-[#111] p-6">
            <h3 className="text-xl font-bold">Tips History</h3>

            <p className="mt-2 text-sm text-gray-400">
              Review all published tickets and their results.
            </p>

            <a
              href="/history"
              className="mt-4 inline-block font-bold text-yellow-400 hover:underline"
            >
              View History →
            </a>
          </section>

          {/* OVERALL WIN RATE */}
          <section className="mt-10">
            <div className="rounded-xl border border-yellow-800 bg-[#111] p-6">
              <p className="text-sm font-bold text-gray-400">
                OVERALL WIN RATE
              </p>

              <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
                <p className="text-5xl font-black text-yellow-400">
                  {winRate.toFixed(1)}%
                </p>

                <p className="text-sm text-gray-400">
                  {stats.won} Won / {resolvedTips} Resolved Tips
                </p>
              </div>

              <div className="mt-5 h-3 overflow-hidden rounded-full bg-gray-800">
                <div
                  className="h-full rounded-full bg-yellow-400 transition-all"
                  style={{ width: `${winRate}%` }}
                />
              </div>

              <p className="mt-3 text-xs text-gray-500">
                Calculated from Won and Lost tickets only. Pending tickets are
                excluded. Historical performance does not guarantee future
                outcomes.
              </p>
            </div>
          </section>

          {/* PERFORMANCE ANALYTICS */}
          <section className="mt-10">
            <h2 className="text-2xl font-bold">Performance Analytics</h2>

            <p className="mt-2 text-sm text-gray-400">
              Visual reports based on your recorded ticket results.
            </p>

            <div className="mt-6 grid gap-5 lg:grid-cols-2">

              {/* OVERALL RESULTS */}
              <article className="rounded-xl border border-gray-800 bg-[#111] p-5">
                <h3 className="font-bold">Overall Results</h3>

                {resultData.length === 0 ? (
                  <p className="py-16 text-center text-sm text-gray-500">
                    No results available yet.
                  </p>
                ) : (
                  <div className="mt-4 h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={resultData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={85}
                          label
                        >
                          {resultData.map((entry) => (
                            <Cell
                              key={entry.name}
                              fill={entry.color}
                            />
                          ))}
                        </Pie>

                        <Tooltip />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </article>

              {/* CATEGORY PERFORMANCE */}
              <article className="rounded-xl border border-gray-800 bg-[#111] p-5">
                <h3 className="font-bold">Results by Category</h3>

                <div className="mt-4 h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={categoryPerformance}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#333" />

                      <XAxis
                        dataKey="category"
                        tick={{ fill: "#aaa", fontSize: 10 }}
                      />

                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: "#aaa" }}
                      />

                      <Tooltip />
                      <Legend />

                      <Bar dataKey="Won" fill="#22c55e" />
                      <Bar dataKey="Lost" fill="#ef4444" />
                      <Bar dataKey="Pending" fill="#3b82f6" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </article>
            </div>

            {/* MONTHLY PERFORMANCE */}
            <article className="mt-5 rounded-xl border border-gray-800 bg-[#111] p-5">
              <h3 className="font-bold">Monthly Performance</h3>

              <p className="mt-2 text-sm text-gray-400">
                Ticket activity over the last six months.
              </p>

              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyPerformance}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#333" />

                    <XAxis
                      dataKey="month"
                      tick={{ fill: "#aaa" }}
                    />

                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: "#aaa" }}
                    />

                    <Tooltip />
                    <Legend />

                    <Bar dataKey="Won" fill="#22c55e" />
                    <Bar dataKey="Lost" fill="#ef4444" />
                    <Bar dataKey="Total" fill="#eab308" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </article>
          </section>

          {/* FOOTER */}
          <p className="mt-10 text-center text-xs text-gray-500">
            MIKEKA YA CRIV — Administrator Area
          </p>

        </div>
      </main>
    </div>
  );
}
