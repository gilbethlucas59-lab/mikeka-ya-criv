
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
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      setError("");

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
    const timer = window.setTimeout(() => {
      void loadDashboard();
    }, 0);

    return () => window.clearTimeout(timer);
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
        <div className="mx-auto w-full max-w-[1600px]">

          {/* MODERN ADMIN HEADER */}
          <header className="mb-8 flex flex-col gap-6 border-b border-gray-800 pb-7 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-yellow-400 shadow-[0_0_12px_#facc15]" />
                <p className="text-xs font-black tracking-[0.3em] text-yellow-400">
                  MIKEKA YA CRIV
                </p>
              </div>

              <h1 className="mt-3 text-3xl font-black tracking-tight text-white md:text-4xl">
                ADMIN DASHBOARD
              </h1>

              <p className="mt-2 text-sm text-gray-400">
                Manage your website, tips and performance.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex min-w-0 items-center gap-3 rounded-xl border border-gray-800 bg-[#111] px-4 py-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-yellow-500/40 bg-yellow-400/10 text-lg font-black uppercase text-yellow-400">
                  {email.charAt(0) || "A"}
                </div>

                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                    Administrator
                  </p>
                  <p className="max-w-[190px] truncate text-sm font-semibold text-white">
                    {email}
                  </p>
                </div>
              </div>

              <button
                onClick={() => {
                  setRefreshing(true);
                  void loadDashboard();
                }}
                disabled={refreshing}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-yellow-500/40 bg-yellow-400/10 px-5 py-3 text-sm font-bold text-yellow-400 transition hover:bg-yellow-400 hover:text-black disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className={refreshing ? "animate-spin" : ""}>↻</span>
                {refreshing ? "Refreshing..." : "Refresh"}
              </button>
            </div>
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

            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
              {statCards.map((stat, index) => {
                const icons = ["▦", "✓", "✎", "◷", "🏆", "✕"];
                const accents = [
                  "border-gray-700",
                  "border-green-800/70",
                  "border-yellow-800/70",
                  "border-blue-800/70",
                  "border-green-700/70",
                  "border-red-800/70",
                ];

                return (
                  <article
                    key={stat.label}
                    className={`group relative overflow-hidden rounded-2xl border ${accents[index]} bg-gradient-to-br from-[#171717] to-[#0d0d0d] p-5 shadow-lg transition duration-300 hover:-translate-y-1 hover:border-yellow-500/60 hover:shadow-yellow-900/10`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
                        {stat.label}
                      </p>

                      <span className={`flex h-9 w-9 items-center justify-center rounded-xl bg-white/5 text-lg ${stat.color}`}>
                        {icons[index]}
                      </span>
                    </div>

                    <p className={`mt-5 text-3xl font-black tabular-nums ${stat.color}`}>
                      {stat.value}
                    </p>

                    <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-gray-800">
                      <div className="h-full w-1/2 rounded-full bg-yellow-400/70 transition-all duration-500 group-hover:w-full" />
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* QUICK ACTIONS */}
          <section className="mt-10">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-2xl font-black">Quick Actions</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Shortcuts to your most-used management tools.
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <button
                onClick={() => router.push("/admin/tips/new")}
                className="group flex min-h-36 items-center gap-4 rounded-2xl border border-yellow-700/60 bg-gradient-to-br from-yellow-400/10 to-[#111] p-5 text-left transition hover:-translate-y-1 hover:border-yellow-400 hover:bg-yellow-400/15"
              >
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-yellow-400 text-3xl font-black text-black">
                  +
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-black text-white">
                    Add New Tip
                  </span>
                  <span className="mt-1 block text-sm text-gray-400">
                    Publish a new ticket and booking code.
                  </span>
                  <span className="mt-3 block text-xs font-bold uppercase tracking-wider text-yellow-400">
                    Create tip →
                  </span>
                </span>
              </button>

              <button
                onClick={() => router.push("/admin/tips")}
                className="group flex min-h-36 items-center gap-4 rounded-2xl border border-gray-700 bg-gradient-to-br from-[#1b1b1b] to-[#111] p-5 text-left transition hover:-translate-y-1 hover:border-yellow-500/70"
              >
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-gray-700 bg-white/5 text-2xl text-yellow-400">
                  ☷
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-black text-white">
                    Manage Tips
                  </span>
                  <span className="mt-1 block text-sm text-gray-400">
                    Edit, update results and manage tickets.
                  </span>
                  <span className="mt-3 block text-xs font-bold uppercase tracking-wider text-yellow-400">
                    Open manager →
                  </span>
                </span>
              </button>

              <button
                onClick={() => router.push("/admin/learning")}
                className="group flex min-h-36 items-center gap-4 rounded-2xl border border-blue-900/70 bg-gradient-to-br from-blue-950/40 to-[#111] p-5 text-left transition hover:-translate-y-1 hover:border-blue-500/70"
              >
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-blue-800 bg-blue-500/10 text-2xl text-blue-400">
                  🎓
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-black text-white">
                    Learning Center
                  </span>
                  <span className="mt-1 block text-sm text-gray-400">
                    Create and manage betting tutorials.
                  </span>
                  <span className="mt-3 block text-xs font-bold uppercase tracking-wider text-blue-400">
                    Manage tutorials →
                  </span>
                </span>
              </button>
            </div>
          </section>

          {/* CATEGORY MANAGEMENT */}
          <section className="mt-12">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-2xl font-black">Category Management</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Monitor and access your betting categories.
                </p>
              </div>
              <span className="text-xs font-bold uppercase tracking-widest text-gray-500">
                4 Categories
              </span>
            </div>

            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              {categoryCards.map((category) => {
                const isAfropari = category.bookmaker === "AFROPARI";

                return (
                  <article
                    key={category.name}
                    className={`group relative overflow-hidden rounded-2xl border bg-gradient-to-br from-[#191919] to-[#0c0c0c] p-6 shadow-lg transition duration-300 hover:-translate-y-1 ${
                      isAfropari
                        ? "border-yellow-800/70 hover:border-yellow-400/70"
                        : "border-blue-900/70 hover:border-blue-500/70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span
                        className={`rounded-full border px-3 py-1 text-xs font-black tracking-widest ${
                          isAfropari
                            ? "border-yellow-700/60 bg-yellow-400/10 text-yellow-400"
                            : "border-blue-700/60 bg-blue-500/10 text-blue-400"
                        }`}
                      >
                        {category.bookmaker}
                      </span>

                      <span className="text-xs font-semibold text-gray-500">
                        TIPS CATEGORY
                      </span>
                    </div>

                    <div className="mt-6 flex items-center justify-between gap-4">
                      <div>
                        <h3 className="text-2xl font-black text-white">
                          {category.name}
                        </h3>
                        <p className="mt-2 max-w-sm text-sm leading-relaxed text-gray-400">
                          {category.description}
                        </p>
                      </div>

                      <div
                        className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-3xl font-black ${
                          isAfropari
                            ? "bg-yellow-400/10 text-yellow-400"
                            : "bg-blue-500/10 text-blue-400"
                        }`}
                      >
                        {category.name === "Free Odds"
                          ? "★"
                          : category.name === "Rollover"
                            ? "↻"
                            : category.name === "Daily Tips"
                              ? "◷"
                              : "⚡"}
                      </div>
                    </div>

                    <div className="mt-6 flex items-end justify-between border-t border-white/10 pt-5">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                          Total Tips
                        </p>
                        <p className="mt-1 text-3xl font-black tabular-nums text-white">
                          {category.count}
                        </p>
                      </div>

                      <a
                        href={category.href}
                        className={`rounded-lg px-4 py-2 text-sm font-bold transition ${
                          isAfropari
                            ? "bg-yellow-400/10 text-yellow-400 hover:bg-yellow-400 hover:text-black"
                            : "bg-blue-500/10 text-blue-400 hover:bg-blue-500 hover:text-white"
                        }`}
                      >
                        View Category →
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* RECENT TIPS */}
          <section className="mt-12">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black">Recent Tips</h2>
                <p className="mt-2 text-sm text-gray-400">
                  Your five latest tickets, including drafts.
                </p>
              </div>

              <button
                onClick={() => router.push("/admin/tips")}
                className="rounded-lg border border-yellow-700/60 bg-yellow-400/10 px-4 py-2.5 text-sm font-bold text-yellow-400 transition hover:bg-yellow-400 hover:text-black"
              >
                Manage All Tips →
              </button>
            </div>

            <div className="mt-6 space-y-4">
              {recentTips.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-700 bg-[#111] p-10 text-center">
                  <p className="text-3xl">📋</p>
                  <p className="mt-3 font-bold text-white">
                    No tips available
                  </p>
                  <p className="mt-1 text-sm text-gray-500">
                    Add your first ticket to see it here.
                  </p>
                </div>
              ) : (
                recentTips.map((tip) => (
                  <article
                    key={tip.id}
                    className="group overflow-hidden rounded-2xl border border-gray-800 bg-gradient-to-br from-[#171717] to-[#0d0d0d] transition hover:border-yellow-700/60"
                  >
                    <div className="p-5 md:p-6">
                      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md border border-yellow-700/50 bg-yellow-400/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-yellow-400">
                              {categoryNames[tip.category] ?? tip.category}
                            </span>
                            <span className="text-xs text-gray-500">
                              {tip.ticket_date}
                            </span>
                          </div>

                          <h3 className="mt-3 break-words text-lg font-black text-white">
                            {tip.title}
                          </h3>

                          <div className="mt-4 rounded-xl border border-gray-800 bg-black/30 p-3">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-gray-500">
                              Booking Code
                            </p>
                            <p className="mt-1 break-all font-mono text-sm font-bold text-yellow-400">
                              {tip.booking_code || "Not provided"}
                            </p>
                          </div>

                          <div className="mt-4 flex flex-wrap gap-6">
                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                                Total Odds
                              </p>
                              <p className="mt-1 text-lg font-black text-white">
                                {tip.total_odds ?? "N/A"}
                              </p>
                            </div>

                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                                Matches
                              </p>
                              <p className="mt-1 text-lg font-black text-white">
                                {tip.match_count ?? 0}
                              </p>
                            </div>

                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                                Ticket ID
                              </p>
                              <p className="mt-1 text-lg font-black text-gray-300">
                                #{tip.id}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-row flex-wrap gap-2 lg:flex-col lg:items-end">
                          <span
                            className={`rounded-full px-3 py-1.5 text-[10px] font-black tracking-wider ${
                              tip.status === "won"
                                ? "bg-green-950 text-green-400"
                                : tip.status === "lost"
                                  ? "bg-red-950 text-red-400"
                                  : "bg-blue-950 text-blue-400"
                            }`}
                          >
                            {tip.status.toUpperCase()}
                          </span>

                          <span
                            className={`rounded-full px-3 py-1.5 text-[10px] font-black tracking-wider ${
                              tip.is_published
                                ? "bg-green-950/70 text-green-400"
                                : "bg-yellow-950 text-yellow-400"
                            }`}
                          >
                            {tip.is_published ? "PUBLISHED" : "DRAFT"}
                          </span>
                        </div>
                      </div>

                      <div className="mt-5 flex justify-end border-t border-gray-800 pt-4">
                        <button
                          onClick={() => router.push("/admin/tips")}
                          className="text-sm font-bold text-yellow-400 transition hover:text-yellow-300"
                        >
                          Manage this ticket →
                        </button>
                      </div>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>

          {/* TIPS HISTORY */}
          <section className="mt-12">
            <div className="flex flex-col gap-5 rounded-2xl border border-gray-800 bg-gradient-to-r from-[#191919] to-[#0c0c0c] p-6 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-yellow-700/50 bg-yellow-400/10 text-2xl text-yellow-400">
                  ◷
                </div>
                <div>
                  <h3 className="text-xl font-black text-white">
                    Tips History
                  </h3>
                  <p className="mt-2 text-sm text-gray-400">
                    Review published tickets, previous dates and recorded results.
                  </p>
                </div>
              </div>

              <a
                href="/history"
                className="inline-flex items-center justify-center rounded-xl bg-yellow-400 px-5 py-3 text-sm font-black text-black transition hover:bg-yellow-300"
              >
                OPEN TIPS HISTORY →
              </a>
            </div>
          </section>

          {/* OVERALL WIN RATE */}
          <section className="mt-6">
            <div className="relative overflow-hidden rounded-2xl border border-yellow-700/50 bg-gradient-to-br from-[#211b0b] via-[#141414] to-[#0b0b0b] p-6 md:p-8">
              <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.25em] text-yellow-500">
                    Overall Win Rate
                  </p>

                  <p className="mt-3 text-5xl font-black tabular-nums text-yellow-400 md:text-6xl">
                    {winRate.toFixed(1)}%
                  </p>

                  <p className="mt-3 text-sm text-gray-400">
                    Historical results from resolved tickets.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:min-w-[280px]">
                  <div className="rounded-xl border border-green-900/60 bg-green-950/30 p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-green-400">
                      Won
                    </p>
                    <p className="mt-2 text-3xl font-black text-white">
                      {stats.won}
                    </p>
                  </div>

                  <div className="rounded-xl border border-red-900/60 bg-red-950/30 p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-red-400">
                      Lost
                    </p>
                    <p className="mt-2 text-3xl font-black text-white">
                      {stats.lost}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-7">
                <div className="mb-2 flex justify-between text-xs font-bold text-gray-400">
                  <span>Resolved tickets</span>
                  <span>{stats.won} / {resolvedTips}</span>
                </div>

                <div
                  className="h-3 overflow-hidden rounded-full bg-gray-800"
                  role="progressbar"
                  aria-valuenow={Number(winRate.toFixed(1))}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Overall win rate"
                >
                  <div
                    className="h-full rounded-full bg-yellow-400 transition-all duration-700"
                    style={{ width: `${winRate}%` }}
                  />
                </div>
              </div>

              <p className="mt-4 text-xs leading-relaxed text-gray-500">
                Calculated from Won and Lost tickets only. Pending tickets are
                excluded. Historical performance does not guarantee future
                outcomes.
              </p>
            </div>
          </section>

          {/* PERFORMANCE ANALYTICS */}
          <section className="mt-12">
            <div>
              <h2 className="text-2xl font-black">Performance Analytics</h2>
              <p className="mt-2 text-sm text-gray-400">
                Visual reports based on your recorded ticket results.
              </p>
            </div>

            <div className="mt-6 grid gap-5 xl:grid-cols-2">
              {/* OVERALL RESULTS */}
              <article className="overflow-hidden rounded-2xl border border-gray-800 bg-gradient-to-br from-[#191919] to-[#0d0d0d] p-5 shadow-lg">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-black text-white">
                      Overall Results
                    </h3>
                    <p className="mt-1 text-xs text-gray-500">
                      Distribution of recorded ticket results.
                    </p>
                  </div>
                  <span className="rounded-xl bg-yellow-400/10 px-3 py-2 text-xl text-yellow-400">
                    ◉
                  </span>
                </div>

                {resultData.length === 0 ? (
                  <p className="py-16 text-center text-sm text-gray-500">
                    No results available yet.
                  </p>
                ) : (
                  <div className="mt-4 h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={resultData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={95}
                          innerRadius={52}
                          paddingAngle={3}
                          label
                        >
                          {resultData.map((entry) => (
                            <Cell
                              key={entry.name}
                              fill={entry.color}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#171717",
                            border: "1px solid #444",
                            borderRadius: "10px",
                            color: "#fff",
                          }}
                        />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </article>

              {/* CATEGORY PERFORMANCE */}
              <article className="overflow-hidden rounded-2xl border border-gray-800 bg-gradient-to-br from-[#191919] to-[#0d0d0d] p-5 shadow-lg">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-black text-white">
                      Results by Category
                    </h3>
                    <p className="mt-1 text-xs text-gray-500">
                      Won, lost and pending tickets.
                    </p>
                  </div>
                  <span className="rounded-xl bg-blue-500/10 px-3 py-2 text-xl text-blue-400">
                    ▥
                  </span>
                </div>

                <div className="mt-4 h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={categoryPerformance}
                      margin={{ top: 10, right: 5, left: -15, bottom: 5 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#333"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="category"
                        tick={{ fill: "#aaa", fontSize: 10 }}
                        axisLine={{ stroke: "#444" }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: "#aaa", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#171717",
                          border: "1px solid #444",
                          borderRadius: "10px",
                          color: "#fff",
                        }}
                      />
                      <Legend />
                      <Bar dataKey="Won" fill="#22c55e" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Lost" fill="#ef4444" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Pending" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </article>
            </div>

            {/* MONTHLY PERFORMANCE */}
            <article className="mt-5 overflow-hidden rounded-2xl border border-gray-800 bg-gradient-to-br from-[#191919] to-[#0d0d0d] p-5 shadow-lg md:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-black text-white">
                    Monthly Performance
                  </h3>
                  <p className="mt-1 text-sm text-gray-500">
                    Ticket activity over the last six months.
                  </p>
                </div>
                <span className="rounded-xl bg-yellow-400/10 px-3 py-2 text-xl text-yellow-400">
                  ▤
                </span>
              </div>

              <div className="mt-5 h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={monthlyPerformance}
                    margin={{ top: 10, right: 10, left: -10, bottom: 5 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#333"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="month"
                      tick={{ fill: "#aaa", fontSize: 12 }}
                      axisLine={{ stroke: "#444" }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: "#aaa", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#171717",
                        border: "1px solid #444",
                        borderRadius: "10px",
                        color: "#fff",
                      }}
                    />
                    <Legend />
                    <Bar dataKey="Won" fill="#22c55e" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Lost" fill="#ef4444" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Total" fill="#eab308" radius={[4, 4, 0, 0]} />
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
