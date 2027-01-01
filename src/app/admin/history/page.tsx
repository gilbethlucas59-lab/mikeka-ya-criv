
"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import AdminSidebar from "@/components/admin/AdminSidebar";

type Category = "free_odds" | "rollover" | "daily_tips" | "mikeka";
type TipStatus = "pending" | "won" | "lost";

type Tip = {
  id: number;
  title: string;
  category: Category;
  bookmaker: string;
  booking_code: string;
  total_odds: number | null;
  match_count: number | null;
  screenshot_path: string | null;
  ticket_date: string;
  status: TipStatus;
  is_published: boolean;
  created_at: string;
};

const categoryNames: Record<Category, string> = {
  free_odds: "Free Odds",
  rollover: "Rollover",
  daily_tips: "Daily Tips",
  mikeka: "Mikeka",
};

function getBookmaker(category: Category) {
  return category === "free_odds" || category === "rollover"
    ? "Afropari"
    : "1win";
}

export default function AdminHistoryPage() {
  const router = useRouter();

  const [tips, setTips] = useState<Tip[]>([]);
  const [filter, setFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [publicationFilter, setPublicationFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  // Edit form state
  const [editingTip, setEditingTip] = useState<Tip | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCategory, setEditCategory] =
    useState<Category>("free_odds");
  const [editBookingCode, setEditBookingCode] = useState("");
  const [editOdds, setEditOdds] = useState("");
  const [editMatchCount, setEditMatchCount] = useState("0");
  const [editDate, setEditDate] = useState("");
  const [editStatus, setEditStatus] =
    useState<TipStatus>("pending");
  const [editPublished, setEditPublished] = useState(false);
  const [editScreenshot, setEditScreenshot] = useState<File | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadTips = useCallback(async () => {
    const { data: userData, error: userError } =
      await supabase.auth.getUser();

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
      .from("tips")
      .select("*")
      .order("ticket_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) {
      setMessage("Failed to load tips: " + error.message);
    } else {
      setTips((data ?? []) as Tip[]);
    }

    setLoading(false);
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadTips();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadTips]);

  function openEditForm(tip: Tip) {
    setEditingTip(tip);
    setEditTitle(tip.title);
    setEditCategory(tip.category);
    setEditBookingCode(tip.booking_code);
    setEditOdds(
      tip.total_odds === null ? "" : String(tip.total_odds)
    );
    setEditMatchCount(String(tip.match_count ?? 0));
    setEditDate(tip.ticket_date);
    setEditStatus(tip.status);
    setEditPublished(tip.is_published);
    setEditScreenshot(null);
    setMessage("");
  }

  function closeEditForm() {
    setEditingTip(null);
    setEditScreenshot(null);
  }

  async function sendTipNotification(tipId: number): Promise<string> {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;

      if (!accessToken) {
        return " Admin session haipatikani; notification haikutumwa.";
      }

      const response = await fetch("/api/push/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ tipId }),
      });

      const result = await response.json();

      if (response.ok && result.success) {
        return ` Notification imetumwa kwa ${result.sent} subscriber(s).`;
      }

      if (result.alreadyProcessed) {
        return " Notification ya tip hii tayari ilishachakatwa.";
      }

      return " Tip imehifadhiwa, lakini notification haikutumwa: " +
        (result.error || "delivery failed.");
    } catch (error) {
      console.error("NOTIFICATION REQUEST ERROR:", error);
      return " Tip imehifadhiwa, lakini notification haikuweza kutumwa.";
    }
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!editingTip) return;

    setMessage("");

    const totalOdds =
      editOdds.trim() === "" ? null : Number(editOdds);

    const matches = Number(editMatchCount);

    if (!editTitle.trim() || !editBookingCode.trim()) {
      setMessage("Title na Booking Code vinahitajika.");
      return;
    }

    if (
      totalOdds !== null &&
      (!Number.isFinite(totalOdds) || totalOdds <= 0)
    ) {
      setMessage("Weka odds sahihi zilizo kubwa kuliko 0.");
      return;
    }

    if (
      (editCategory === "daily_tips" || editCategory === "mikeka") &&
      totalOdds === null
    ) {
      setMessage("Weka Total Odds kwa Daily Tips au Mikeka.");
      return;
    }

    if (
      editCategory === "daily_tips" &&
      totalOdds !== null &&
      totalOdds >= 10
    ) {
      setMessage("Daily Tips zinahitaji odds chini ya 10.00.");
      return;
    }

    if (
      editCategory === "mikeka" &&
      totalOdds !== null &&
      totalOdds < 10
    ) {
      setMessage("Mikeka inahitaji odds 10.00 au zaidi.");
      return;
    }

    if (!Number.isInteger(matches) || matches < 0) {
      setMessage("Idadi ya mechi si sahihi.");
      return;
    }

    if (!editDate) {
      setMessage("Chagua Ticket Date.");
      return;
    }

    if (editScreenshot) {
      const extension = editScreenshot.name
        .split(".")
        .pop()
        ?.toLowerCase();

      if (
        !extension ||
        !["jpg", "jpeg", "png", "webp"].includes(extension)
      ) {
        setMessage("Tumia screenshot ya JPG, PNG au WEBP.");
        return;
      }

      if (editScreenshot.size > 5 * 1024 * 1024) {
        setMessage("Screenshot isizidi 5 MB.");
        return;
      }
    }

    setSavingEdit(true);

    let newScreenshotPath: string | null = null;

    try {
      const { data: userData, error: userError } =
        await supabase.auth.getUser();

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
        setMessage("Admin verification failed.");
        return;
      }

      // Upload replacement screenshot first, if selected.
      if (editScreenshot) {
        const extension = editScreenshot.name
          .split(".")
          .pop()
          ?.toLowerCase();

        if (!extension) {
          setMessage("Invalid screenshot file.");
          return;
        }

        newScreenshotPath =
          `${editCategory}/${Date.now()}-${crypto.randomUUID()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("tip-screenshots")
          .upload(newScreenshotPath, editScreenshot, {
            upsert: false,
            contentType: editScreenshot.type,
          });

        if (uploadError) {
          newScreenshotPath = null;
          setMessage("Screenshot upload failed: " + uploadError.message);
          return;
        }
      }

      const updatedScreenshotPath =
        newScreenshotPath ?? editingTip.screenshot_path;

      const { error: updateError } = await supabase
        .from("tips")
        .update({
          title: editTitle.trim(),
          category: editCategory,
          bookmaker: getBookmaker(editCategory),
          booking_code: editBookingCode.trim(),
          total_odds: totalOdds,
          match_count: matches,
          ticket_date: editDate,
          status: editStatus,
          is_published: editPublished,
          screenshot_path: updatedScreenshotPath,
        })
        .eq("id", editingTip.id);

      if (updateError) {
        if (newScreenshotPath) {
          await supabase.storage
            .from("tip-screenshots")
            .remove([newScreenshotPath]);

          newScreenshotPath = null;
        }

        setMessage("Update failed: " + updateError.message);
        return;
      }

      // Delete old screenshot only after database update succeeds.
      if (
        newScreenshotPath &&
        editingTip.screenshot_path
      ) {
        const { error: removeError } = await supabase.storage
          .from("tip-screenshots")
          .remove([editingTip.screenshot_path]);

        if (removeError) {
          setMessage(
            "Tip updated, but old screenshot could not be deleted: " +
              removeError.message
          );
        }
      }

      const updatedTip: Tip = {
        ...editingTip,
        title: editTitle.trim(),
        category: editCategory,
        bookmaker: getBookmaker(editCategory),
        booking_code: editBookingCode.trim(),
        total_odds: totalOdds,
        match_count: matches,
        ticket_date: editDate,
        status: editStatus,
        is_published: editPublished,
        screenshot_path: updatedScreenshotPath,
      };

      setTips((current) =>
        current.map((tip) =>
          tip.id === editingTip.id ? updatedTip : tip
        )
      );

      let notificationMessage = "";

      if (!editingTip.is_published && editPublished) {
        notificationMessage = await sendTipNotification(editingTip.id);
      }

      setMessage("Tip updated successfully!" + notificationMessage);
      setEditingTip(null);
      setEditScreenshot(null);
    } catch (error) {
      console.error("EDIT TIP ERROR:", error);

      setMessage(
        error instanceof Error
          ? error.message
          : "An unexpected error occurred."
      );
    } finally {
      setSavingEdit(false);
    }
  }

  async function updateTip(
    id: number,
    changes: Partial<Pick<Tip, "status" | "is_published">>
  ) {
    setBusyId(id);
    setMessage("");

    const currentTip = tips.find((tip) => tip.id === id);

    const { error } = await supabase
      .from("tips")
      .update(changes)
      .eq("id", id);

    if (error) {
      setMessage("Update failed: " + error.message);
    } else {
      setTips((current) =>
        current.map((tip) =>
          tip.id === id ? { ...tip, ...changes } : tip
        )
      );

      let notificationMessage = "";

      if (
        currentTip &&
        !currentTip.is_published &&
        changes.is_published === true
      ) {
        notificationMessage = await sendTipNotification(id);
      }

      setMessage("Tip updated successfully." + notificationMessage);
    }

    setBusyId(null);
  }

  async function deleteTip(tip: Tip) {
    const confirmed = window.confirm(
      `Una uhakika unataka kufuta "${tip.title}"?`
    );

    if (!confirmed) return;

    setBusyId(tip.id);
    setMessage("");

    const { error } = await supabase
      .from("tips")
      .delete()
      .eq("id", tip.id);

    if (error) {
      setMessage("Delete failed: " + error.message);
      setBusyId(null);
      return;
    }

    if (tip.screenshot_path) {
      const { error: storageError } = await supabase.storage
        .from("tip-screenshots")
        .remove([tip.screenshot_path]);

      if (storageError) {
        setMessage(
          "Tip deleted, but screenshot deletion failed: " +
            storageError.message
        );
      } else {
        setMessage("Tip and screenshot deleted.");
      }
    } else {
      setMessage("Tip deleted successfully.");
    }

    setTips((current) =>
      current.filter((item) => item.id !== tip.id)
    );

    setBusyId(null);
  }

  const visibleTips = tips.filter((tip) => {
    const query = searchTerm.trim().toLowerCase();

    const matchesSearch =
      !query ||
      tip.title.toLowerCase().includes(query) ||
      tip.booking_code.toLowerCase().includes(query);

    const matchesCategory =
      filter === "all" || tip.category === filter;

    const matchesStatus =
      statusFilter === "all" || tip.status === statusFilter;

    const matchesPublication =
      publicationFilter === "all" ||
      (publicationFilter === "published" && tip.is_published) ||
      (publicationFilter === "drafts" && !tip.is_published);

    const matchesDateFrom =
      !dateFrom || tip.ticket_date >= dateFrom;

    const matchesDateTo =
      !dateTo || tip.ticket_date <= dateTo;

    return (
      matchesSearch &&
      matchesCategory &&
      matchesStatus &&
      matchesPublication &&
      matchesDateFrom &&
      matchesDateTo
    );
  });

  if (loading) {
    return (
      <div className="min-h-screen bg-[#080808] text-white">
        <AdminSidebar />
        <main className="flex min-h-screen items-center justify-center pt-20 lg:ml-72 lg:pt-0">
          Loading tips...
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#080808] text-white">
      <AdminSidebar />

      <main className="min-h-screen px-4 py-10 pt-20 text-white lg:ml-72 lg:px-10 lg:pt-10">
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
                ADMIN TIPS HISTORY
              </h1>
              <p className="mt-2 text-sm text-gray-400">
                View, search, filter and manage all tickets, including drafts and today&apos;s tickets.
              </p>
            </div>

            <button
              onClick={() => router.push("/admin/tips/new")}
              className="rounded-lg bg-yellow-400 px-5 py-3 font-bold text-black"
            >
              + ADD NEW TIP
            </button>
          </div>

          <section className="mt-7 rounded-xl border border-gray-800 bg-[#111] p-5">
            <h2 className="mb-4 text-lg font-bold text-yellow-400">
              SEARCH & FILTER TICKETS
            </h2>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              <div className="md:col-span-2 xl:col-span-3">
                <label className="mb-2 block text-sm text-gray-400">
                  Search by Ticket Title or Booking Code
                </label>
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Enter title or booking code..."
                  className="w-full rounded-lg border border-gray-700 bg-black p-3 text-white outline-none focus:border-yellow-400"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-400">
                  Category
                </label>
                <select
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  className="w-full rounded-lg border border-gray-700 bg-black p-3 text-white"
                >
                  <option value="all">All Categories</option>
                  <option value="free_odds">Free Odds</option>
                  <option value="rollover">Rollover</option>
                  <option value="daily_tips">Daily Tips</option>
                  <option value="mikeka">Mikeka</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-400">
                  Result Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full rounded-lg border border-gray-700 bg-black p-3 text-white"
                >
                  <option value="all">All Results</option>
                  <option value="pending">Pending</option>
                  <option value="won">Won</option>
                  <option value="lost">Lost</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-400">
                  Publication Status
                </label>
                <select
                  value={publicationFilter}
                  onChange={(e) => setPublicationFilter(e.target.value)}
                  className="w-full rounded-lg border border-gray-700 bg-black p-3 text-white"
                >
                  <option value="all">Published & Drafts</option>
                  <option value="published">Published Only</option>
                  <option value="drafts">Drafts Only</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-400">
                  From Date
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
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
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full rounded-lg border border-gray-700 bg-black p-3 text-white"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm("");
                    setFilter("all");
                    setStatusFilter("all");
                    setPublicationFilter("all");
                    setDateFrom("");
                    setDateTo("");
                  }}
                  className="w-full rounded-lg border border-yellow-700 px-4 py-3 font-semibold text-yellow-400 hover:bg-yellow-400/10"
                >
                  RESET FILTERS
                </button>
              </div>
            </div>
          </section>

          {message && (
            <p className="mt-5 rounded-lg border border-gray-700 bg-[#111] p-3 text-sm text-yellow-300">
              {message}
            </p>
          )}

          <p className="mt-5 text-sm text-gray-400">
            Showing {visibleTips.length} of {tips.length} tips
          </p>

          <div className="mt-4 space-y-4">
            {visibleTips.map((tip) => (
              <article
                key={tip.id}
                className="rounded-xl border border-gray-800 bg-[#111] p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wider text-yellow-400">
                      {categoryNames[tip.category]} · {tip.bookmaker}
                    </p>

                    <h2 className="mt-2 break-words text-xl font-bold">
                      {tip.title}
                    </h2>

                    <p className="mt-2 break-all text-sm text-gray-400">
                      Booking Code: {tip.booking_code}
                    </p>

                    <p className="mt-1 text-sm text-gray-400">
                      Odds: {tip.total_odds ?? "Not set"} · Matches:{" "}
                      {tip.match_count ?? 0}
                    </p>

                    <p className="mt-1 text-sm text-gray-400">
                      Date: {tip.ticket_date}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="rounded-full bg-gray-800 px-3 py-2">
                      {tip.is_published ? "PUBLISHED" : "DRAFT"}
                    </span>
                    <span className="rounded-full bg-gray-800 px-3 py-2">
                      {tip.status.toUpperCase()}
                    </span>
                  </div>
                </div>

                {tip.screenshot_path && (
                  <a
                    href={
                      supabase.storage
                        .from("tip-screenshots")
                        .getPublicUrl(tip.screenshot_path).data.publicUrl
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="mt-4 inline-block text-sm text-blue-400 hover:underline"
                  >
                    View Screenshot ↗
                  </a>
                )}

                <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-gray-800 pt-4">

                  <label className="text-sm text-gray-400">
                    Result:
                    <select
                      value={tip.status}
                      disabled={busyId === tip.id}
                      onChange={(e) =>
                        updateTip(tip.id, {
                          status: e.target.value as TipStatus,
                        })
                      }
                      className="ml-2 rounded-lg border border-gray-700 bg-black p-2 text-white"
                    >
                      <option value="pending">Pending</option>
                      <option value="won">Won</option>
                      <option value="lost">Lost</option>
                    </select>
                  </label>

                  <button
                    disabled={busyId === tip.id}
                    onClick={() => openEditForm(tip)}
                    className="rounded-lg border border-blue-700 px-4 py-2 text-sm text-blue-400 disabled:opacity-50"
                  >
                    Edit
                  </button>

                  <button
                    disabled={busyId === tip.id}
                    onClick={() =>
                      updateTip(tip.id, {
                        is_published: !tip.is_published,
                      })
                    }
                    className="rounded-lg border border-yellow-700 px-4 py-2 text-sm text-yellow-400 disabled:opacity-50"
                  >
                    {tip.is_published ? "Unpublish" : "Publish"}
                  </button>

                  <button
                    disabled={busyId === tip.id}
                    onClick={() => deleteTip(tip)}
                    className="rounded-lg border border-red-800 px-4 py-2 text-sm text-red-400 disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}

            {visibleTips.length === 0 && (
              <div className="rounded-xl border border-gray-800 bg-[#111] p-10 text-center text-gray-400">
                No tips found in this section.
              </div>
            )}
          </div>
        </div>
      </main>

      {/* EDIT TIP MODAL */}
      {editingTip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4">
          <div className="my-auto w-full max-w-2xl rounded-2xl border border-yellow-700 bg-[#111] p-6 shadow-2xl">

            <div className="mb-6 flex items-center justify-between gap-3">
              <h2 className="text-2xl font-black text-yellow-400">
                EDIT TIP
              </h2>

              <button
                type="button"
                onClick={closeEditForm}
                disabled={savingEdit}
                className="text-xl text-gray-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <form onSubmit={saveEdit} className="space-y-4">

              <div>
                <label className="mb-2 block text-sm">
                  Ticket Title
                </label>
                <input
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-lg border border-gray-700 bg-black p-3"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm">
                  Category
                </label>
                <select
                  value={editCategory}
                  onChange={(e) =>
                    setEditCategory(e.target.value as Category)
                  }
                  className="w-full rounded-lg border border-gray-700 bg-black p-3"
                >
                  {Object.entries(categoryNames).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-gray-400">
                  Bookmaker: {getBookmaker(editCategory)}
                </p>
              </div>

              <div>
                <label className="mb-2 block text-sm">
                  Booking Code
                </label>
                <input
                  required
                  value={editBookingCode}
                  onChange={(e) => setEditBookingCode(e.target.value)}
                  className="w-full rounded-lg border border-gray-700 bg-black p-3"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm">
                    Total Odds
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={editOdds}
                    onChange={(e) => setEditOdds(e.target.value)}
                    className="w-full rounded-lg border border-gray-700 bg-black p-3"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm">
                    Number of Matches
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={editMatchCount}
                    onChange={(e) => setEditMatchCount(e.target.value)}
                    className="w-full rounded-lg border border-gray-700 bg-black p-3"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm">
                  Ticket Date
                </label>
                <input
                  required
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full rounded-lg border border-gray-700 bg-black p-3"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm">
                  Replace Screenshot (optional)
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) =>
                    setEditScreenshot(e.target.files?.[0] ?? null)
                  }
                  className="w-full rounded-lg border border-gray-700 bg-black p-3 text-sm"
                />
                <p className="mt-1 text-xs text-gray-500">
                  JPG, PNG au WEBP. Maximum 5 MB.
                </p>
              </div>

              <div>
                <label className="mb-2 block text-sm">
                  Result Status
                </label>
                <select
                  value={editStatus}
                  onChange={(e) =>
                    setEditStatus(e.target.value as TipStatus)
                  }
                  className="w-full rounded-lg border border-gray-700 bg-black p-3"
                >
                  <option value="pending">Pending</option>
                  <option value="won">Won</option>
                  <option value="lost">Lost</option>
                </select>
              </div>

              <label className="flex items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={editPublished}
                  onChange={(e) => setEditPublished(e.target.checked)}
                  className="h-4 w-4 accent-yellow-400"
                />
                Published (visible to visitors)
              </label>

              <div className="flex flex-wrap gap-3 border-t border-gray-800 pt-5">
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex-1 rounded-lg bg-yellow-400 px-5 py-3 font-bold text-black hover:bg-yellow-300 disabled:opacity-50"
                >
                  {savingEdit ? "SAVING CHANGES..." : "SAVE CHANGES"}
                </button>

                <button
                  type="button"
                  onClick={closeEditForm}
                  disabled={savingEdit}
                  className="rounded-lg border border-gray-700 px-5 py-3 text-gray-300"
                >
                  CANCEL
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
