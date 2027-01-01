"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import AdminSidebar from "@/components/admin/AdminSidebar";

type ActivityLog = {
  id: number;
  actor_user_id: string | null;
  actor_email: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  entity_label: string | null;
  metadata: Record<string, string | number | boolean | null>;
  created_at: string;
};

const actionNames: Record<string, string> = {
  ADMIN_LOGIN_SUCCESS: "Admin Login",
  ADMIN_LOGOUT: "Admin Logout",
  ADMIN_LOGIN_FAILED: "Failed Login",
  TIP_CREATED: "Tip Created",
  TIP_UPDATED: "Tip Updated",
  TIP_PUBLISHED: "Tip Published",
  TIP_UNPUBLISHED: "Tip Unpublished",
  TIP_STATUS_CHANGED: "Tip Status Changed",
  TIP_DELETED: "Tip Deleted",
  SETTINGS_UPDATED: "Website Settings Updated",
  ADVERTISEMENT_CREATED: "Advertisement Created",
  ADVERTISEMENT_UPDATED: "Advertisement Updated",
  ADVERTISEMENT_ACTIVATED: "Advertisement Activated",
  ADVERTISEMENT_DEACTIVATED: "Advertisement Deactivated",
  ADVERTISEMENT_DELETED: "Advertisement Deleted",
};

const actionGroups = [
  { value: "all", label: "All Activities" },
  { value: "ADMIN", label: "Authentication" },
  { value: "TIP", label: "Tips" },
  { value: "ADVERTISEMENT", label: "Advertisements" },
  { value: "SETTINGS", label: "Website Settings" },
];

const PAGE_SIZE = 25;

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function getActionColor(action: string) {
  if (action.includes("DELETED") || action.includes("FAILED")) {
    return "border-red-800 bg-red-950/40 text-red-400";
  }

  if (
    action.includes("CREATED") ||
    action.includes("LOGIN_SUCCESS") ||
    action.includes("PUBLISHED") ||
    action.includes("ACTIVATED")
  ) {
    return "border-green-800 bg-green-950/40 text-green-400";
  }

  return "border-yellow-800 bg-yellow-950/30 text-yellow-400";
}

export default function AdminActivityLogsPage() {
  const router = useRouter();

  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [actionFilter, setActionFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const loadLogs = useCallback(async () => {
    const { data: userData, error: userError } =
      await supabase.auth.getUser();
    setMessage("");

    if (userError || !userData.user) {
      router.replace("/admin/login");
      return;
    }

    const { data: admin, error: adminError } = await supabase
      .from("admin_users")
      .select("user_id")
      .eq("user_id", userData.user.id)
      .maybeSingle();

    if (adminError || !admin) {
      await supabase.auth.signOut();
      router.replace("/admin/login");
      return;
    }

    const { data, error } = await supabase
      .from("admin_activity_logs")
      .select(
        "id, actor_user_id, actor_email, action, entity_type, entity_id, entity_label, metadata, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(1000);

    if (error) {
      setMessage("Failed to load activity logs: " + error.message);
      setLogs([]);
    } else {
      setLogs((data ?? []) as ActivityLog[]);
    }

    setLoading(false);
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadLogs();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadLogs]);

  const visibleLogs = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();

    return logs.filter((log) => {
      const matchesSearch =
        !search ||
        [
          log.actor_email,
          log.action,
          actionNames[log.action],
          log.entity_type,
          log.entity_id,
          log.entity_label,
        ].some((value) => value?.toLowerCase().includes(search));

      const matchesAction =
        actionFilter === "all" ||
        log.action.startsWith(actionFilter);

      const logDate = log.created_at.slice(0, 10);
      const matchesFrom = !dateFrom || logDate >= dateFrom;
      const matchesTo = !dateTo || logDate <= dateTo;

      return (
        matchesSearch &&
        matchesAction &&
        matchesFrom &&
        matchesTo
      );
    });
  }, [logs, searchTerm, actionFilter, dateFrom, dateTo]);

  const totalPages = Math.max(
    1,
    Math.ceil(visibleLogs.length / PAGE_SIZE)
  );

  const paginatedLogs = visibleLogs.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-[#080808] text-white">
        <AdminSidebar />
        <main className="flex min-h-screen items-center justify-center pt-20 lg:ml-72 lg:pt-0">
          Loading activity logs...
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#080808] text-white">
      <AdminSidebar />

      <main className="min-h-screen px-4 py-10 pt-20 lg:ml-72 lg:px-10 lg:pt-10">
        <div className="mx-auto w-full max-w-[1600px]">

          <button
            onClick={() => router.push("/admin")}
            className="mb-6 text-sm text-yellow-400 hover:underline"
          >
            ← Admin Dashboard
          </button>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-black text-yellow-400">
                ADMIN ACTIVITY LOGS
              </h1>
              <p className="mt-2 text-sm text-gray-400">
                Monitor and review actions performed by administrators.
              </p>
            </div>

            <button
              onClick={() => {
                setLoading(true);
                void loadLogs();
              }}
              disabled={loading}
              className="rounded-lg border border-yellow-700 px-5 py-3 font-bold text-yellow-400 hover:bg-yellow-400/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              ↻ REFRESH LOGS
            </button>
          </div>

          <section className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <div className="rounded-xl border border-gray-800 bg-[#111] p-5">
              <p className="text-sm text-gray-400">Total Activities Loaded</p>
              <p className="mt-2 text-3xl font-black text-yellow-400">
                {logs.length}
              </p>
            </div>

            <div className="rounded-xl border border-gray-800 bg-[#111] p-5">
              <p className="text-sm text-gray-400">Matching Activities</p>
              <p className="mt-2 text-3xl font-black text-white">
                {visibleLogs.length}
              </p>
            </div>

            <div className="rounded-xl border border-gray-800 bg-[#111] p-5">
              <p className="text-sm text-gray-400">Current Page</p>
              <p className="mt-2 text-3xl font-black text-white">
                {currentPage} / {totalPages}
              </p>
            </div>
          </section>

          <section className="mt-7 rounded-xl border border-gray-800 bg-[#111] p-5">
            <h2 className="mb-4 text-lg font-bold text-yellow-400">
              SEARCH & FILTER ACTIVITY
            </h2>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div className="md:col-span-2">
                <label className="mb-2 block text-sm text-gray-400">
                  Search Admin, Action or Entity
                </label>
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(event) => {
                    setSearchTerm(event.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search activity..."
                  className="w-full rounded-lg border border-gray-700 bg-black p-3 text-white outline-none focus:border-yellow-400"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-400">
                  Activity Category
                </label>
                <select
                  value={actionFilter}
                  onChange={(event) => {
                    setActionFilter(event.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full rounded-lg border border-gray-700 bg-black p-3 text-white"
                >
                  {actionGroups.map((group) => (
                    <option key={group.value} value={group.value}>
                      {group.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-400">
                  From Date
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(event) => {
                    setDateFrom(event.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full rounded-lg border border-gray-700 bg-black p-3 text-white"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-400">
                  To Date
                </label>
                <input
                  type="date"
                  value={dateTo}
                  min={dateFrom || undefined}
                  onChange={(event) => {
                    setDateTo(event.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full rounded-lg border border-gray-700 bg-black p-3 text-white"
                />
              </div>

              <div className="flex items-end">
                <button
                  onClick={() => {
                    setSearchTerm("");
                    setActionFilter("all");
                    setDateFrom("");
                    setDateTo("");
                    setCurrentPage(1);
                  }}
                  className="w-full rounded-lg border border-yellow-700 px-4 py-3 font-semibold text-yellow-400 hover:bg-yellow-400/10"
                >
                  RESET FILTERS
                </button>
              </div>
            </div>
          </section>

          {message && (
            <p className="mt-5 rounded-lg border border-red-900 bg-red-950/30 p-3 text-sm text-red-300">
              {message}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-gray-400">
              Showing {paginatedLogs.length} of {visibleLogs.length} matching activities
            </p>
            <p className="text-xs text-gray-500">
              Latest 1,000 records are loaded.
            </p>
          </div>

          <div className="mt-4 space-y-3">
            {paginatedLogs.length === 0 ? (
              <div className="rounded-xl border border-gray-800 bg-[#111] p-10 text-center">
                <p className="text-lg font-bold text-gray-300">
                  No activity records found.
                </p>
                <p className="mt-2 text-sm text-gray-500">
                  Activities will appear here when administrators perform actions.
                </p>
              </div>
            ) : (
              paginatedLogs.map((log) => (
                <article
                  key={log.id}
                  className="rounded-xl border border-gray-800 bg-[#111] p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="break-all text-sm font-semibold text-gray-300">
                        {log.actor_email || "Unknown administrator"}
                      </p>

                      <h2 className="mt-2 text-lg font-bold text-white">
                        {actionNames[log.action] || log.action}
                      </h2>

                      <p className="mt-2 text-sm text-gray-400">
                        Entity: {log.entity_type || "N/A"}
                        {log.entity_id ? ` · ID: ${log.entity_id}` : ""}
                      </p>

                      {log.entity_label && (
                        <p className="mt-1 break-words text-sm text-gray-400">
                          Name: {log.entity_label}
                        </p>
                      )}

                      <p className="mt-2 text-xs text-gray-500">
                        Record #{log.id}
                      </p>
                    </div>

                    <span
                      className={`rounded-full border px-3 py-2 text-xs font-bold ${getActionColor(log.action)}`}
                    >
                      {log.action}
                    </span>
                  </div>

                  <div className="mt-4 border-t border-gray-800 pt-3">
                    <p className="text-xs text-gray-400">
                      {formatDate(log.created_at)}
                    </p>

                    {Object.keys(log.metadata || {}).length > 0 && (
                      <details className="mt-3">
                        <summary className="cursor-pointer text-xs font-semibold text-yellow-400">
                          View activity details
                        </summary>
                        <pre className="mt-2 overflow-x-auto rounded-lg bg-black p-3 text-xs text-gray-300">
                          {JSON.stringify(log.metadata, null, 2)}
                        </pre>
                      </details>
                    )}
                  </div>
                </article>
              ))
            )}
          </div>

          {visibleLogs.length > PAGE_SIZE && (
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((page) => page - 1)}
                className="rounded-lg border border-gray-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-40"
              >
                ← PREVIOUS
              </button>

              <span className="text-sm text-gray-400">
                Page {currentPage} of {totalPages}
              </span>

              <button
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((page) => page + 1)}
                className="rounded-lg border border-gray-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-40"
              >
                NEXT →
              </button>
            </div>
          )}

        </div>
      </main>
    </div>
  );
}
