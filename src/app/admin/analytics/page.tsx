"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ResponsiveContainer, AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip } from "recharts";
import AdminSidebar from "@/components/admin/AdminSidebar";
import { supabase } from "@/lib/supabase";

type Analytics = {
  periodDays: number;
  totalVisitors: number;
  todayVisitors: number;
  pageViews: number;
  onlineNow: number;
  topPages: { path: string; views: number }[];
  sources: { source: string; visits: number }[];
  devices: { device: string; visits: number }[];
  daily: { date: string; visitors: number }[];
};

const empty: Analytics = {
  periodDays: 30, totalVisitors: 0, todayVisitors: 0, pageViews: 0, onlineNow: 0,
  topPages: [], sources: [], devices: [], daily: [],
};

export default function VisitorAnalyticsPage() {
  const router = useRouter();
  const [data, setData] = useState<Analytics>(empty);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (showRefreshing = false) => {
    if (showRefreshing) setRefreshing(true);

    try {
      setError("");

      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;

      if (!token) {
        router.replace("/admin/login");
        return;
      }

      const response = await fetch("/api/admin/analytics", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          router.replace("/admin/login");
        }

        setError(
          result && typeof result.error === "string"
            ? result.error
            : "Could not load analytics."
        );
        return;
      }

      setData(result as Analytics);
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      if (showRefreshing) setRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    let active = true;

    const initialTimer = window.setTimeout(() => {
      void load().finally(() => {
        if (active) setLoading(false);
      });
    }, 0);

    const interval = window.setInterval(() => {
      if (active) void load();
    }, 60_000);

    return () => {
      active = false;
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [load]);

  const cards = [
    ["Unique visitors · 30 days", data.totalVisitors],
    ["Visitors today", data.todayVisitors],
    ["Page views · 30 days", data.pageViews],
    ["Online · last 5 minutes", data.onlineNow],
  ];

  return (
    <div className="min-h-screen bg-[#080808] text-white">
      <AdminSidebar />
      <main className="min-h-screen px-5 py-10 pt-20 lg:ml-72 lg:px-10 lg:pt-10">
        <div className="mx-auto w-full max-w-[1600px]">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.25em] text-yellow-500">Website performance</p>
              <h1 className="mt-2 text-3xl font-black">Visitor Analytics</h1>
              <p className="mt-2 text-sm text-gray-400">Privacy-conscious visitor estimates, updated every minute.</p>
            </div>
            <button
              onClick={() => void load(true)}
              disabled={refreshing}
              className="rounded-lg border border-yellow-500/40 px-4 py-2 text-sm font-bold text-yellow-300 hover:bg-yellow-500/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          {error && <p role="alert" className="mb-5 rounded-lg border border-red-800 bg-red-950/40 p-4 text-sm text-red-200">{error}</p>}
          {loading ? <p className="text-gray-400">Loading visitor analytics...</p> : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {cards.map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-gray-800 bg-[#111] p-5">
                    <p className="text-xs font-semibold text-gray-400">{label}</p>
                    <p className="mt-3 text-3xl font-black text-yellow-300">{Number(value).toLocaleString()}</p>
                  </div>
                ))}
              </div>

              <section className="mt-6 rounded-xl border border-gray-800 bg-[#111] p-5">
                <h2 className="mb-5 text-lg font-bold">Daily unique visitors · 30 days</h2>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.daily}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                      <XAxis dataKey="date" tick={{ fill: "#999", fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fill: "#999", fontSize: 11 }} />
                      <Tooltip contentStyle={{ background: "#111", border: "1px solid #444", color: "#fff" }} />
                      <Area type="monotone" dataKey="visitors" stroke="#facc15" fill="#facc15" fillOpacity={0.16} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <div className="mt-6 grid gap-6 lg:grid-cols-3">
                <section className="rounded-xl border border-gray-800 bg-[#111] p-5">
                  <h2 className="mb-4 font-bold">Top pages</h2>
                  {data.topPages.length ? data.topPages.map((item) => <div key={item.path} className="flex justify-between gap-3 border-b border-gray-800 py-3 text-sm"><span className="truncate text-gray-300">{item.path}</span><b>{item.views}</b></div>) : <p className="text-sm text-gray-500">No data yet.</p>}
                </section>
                <section className="rounded-xl border border-gray-800 bg-[#111] p-5">
                  <h2 className="mb-4 font-bold">Traffic sources</h2>
                  {data.sources.length ? data.sources.map((item) => <div key={item.source} className="flex justify-between gap-3 border-b border-gray-800 py-3 text-sm"><span className="truncate text-gray-300">{item.source}</span><b>{item.visits}</b></div>) : <p className="text-sm text-gray-500">No data yet.</p>}
                </section>
                <section className="rounded-xl border border-gray-800 bg-[#111] p-5">
                  <h2 className="mb-4 font-bold">Devices</h2>
                  {data.devices.length ? data.devices.map((item) => <div key={item.device} className="flex justify-between gap-3 border-b border-gray-800 py-3 text-sm"><span className="text-gray-300">{item.device}</span><b>{item.visits}</b></div>) : <p className="text-sm text-gray-500">No data yet.</p>}
                </section>
              </div>
              <p className="mt-6 text-xs text-gray-500">Visitor counts are pseudonymous estimates based on a browser identifier. Clearing browser storage or using another device may count as a new visitor. Online means activity recorded within the last five minutes.</p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
