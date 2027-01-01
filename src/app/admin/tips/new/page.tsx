
"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import AdminSidebar from "@/components/admin/AdminSidebar";
import { supabase } from "@/lib/supabase";
import { logAdminActivity } from "@/lib/admin-activity";

type Category = "free_odds" | "rollover" | "daily_tips" | "mikeka";
type TipStatus = "pending" | "won" | "lost";

const categoryLabels: Record<Category, string> = {
  free_odds: "Free Odds",
  rollover: "Rollover",
  daily_tips: "Daily Tips",
  mikeka: "Mikeka",
};

function getLocalDate() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export default function NewTipPage() {
  const router = useRouter();

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<Category>("free_odds");
  const [bookingCode, setBookingCode] = useState("");
  const [odds, setOdds] = useState("");
  const [matchCount, setMatchCount] = useState("0");
  const [ticketDate, setTicketDate] = useState("");
  const [status, setStatus] = useState<TipStatus>("pending");
  const [published, setPublished] = useState(true);
  const [screenshot, setScreenshot] = useState<File | null>(null);

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">("error");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTicketDate(getLocalDate());
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  const bookmaker =
    category === "free_odds" || category === "rollover"
      ? "Afropari"
      : "1win";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (!ticketDate) {
      setMessageType("error");
      setMessage("Chagua tarehe ya ticket.");
      return;
    }

    const totalOdds = odds.trim() === "" ? null : Number(odds);
    const matches = Number(matchCount);

    if (
      totalOdds !== null &&
      (!Number.isFinite(totalOdds) || totalOdds <= 0)
    ) {
      setMessageType("error");
      setMessage("Weka odds sahihi zilizo kubwa kuliko 0.");
      return;
    }

    if (
      (category === "daily_tips" || category === "mikeka") &&
      totalOdds === null
    ) {
      setMessageType("error");
      setMessage("Weka total odds kwa Daily Tips au Mikeka.");
      return;
    }

    if (category === "daily_tips" && totalOdds !== null && totalOdds >= 10) {
      setMessageType("error");
      setMessage("Daily Tips zinahitaji odds chini ya 10.00.");
      return;
    }

    if (category === "mikeka" && totalOdds !== null && totalOdds < 10) {
      setMessageType("error");
      setMessage("Mikeka inahitaji odds 10.00 au zaidi.");
      return;
    }

    if (!Number.isInteger(matches) || matches < 0) {
      setMessageType("error");
      setMessage("Idadi ya mechi si sahihi.");
      return;
    }

    if (!title.trim() || !bookingCode.trim()) {
      setMessageType("error");
      setMessage("Jaza Title na Booking Code.");
      return;
    }

    if (screenshot) {
      const extension = screenshot.name.split(".").pop()?.toLowerCase();

      if (
        !extension ||
        !["jpg", "jpeg", "png", "webp"].includes(extension)
      ) {
        setMessageType("error");
        setMessage("Tumia screenshot ya JPG, PNG au WEBP.");
        return;
      }

      if (screenshot.size > 5 * 1024 * 1024) {
        setMessageType("error");
        setMessage("Screenshot isizidi 5 MB.");
        return;
      }
    }

    setLoading(true);

    let uploadedScreenshotPath: string | null = null;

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

      if (adminError) {
        setMessageType("error");
        setMessage("Admin verification failed: " + adminError.message);
        return;
      }

      if (!admin) {
        await supabase.auth.signOut();
        router.replace("/admin/login");
        return;
      }

      if (screenshot) {
        const extension = screenshot.name.split(".").pop()?.toLowerCase();

        if (!extension) {
          setMessageType("error");
          setMessage("Invalid screenshot file.");
          return;
        }

        const filePath =
          `${category}/${Date.now()}-${crypto.randomUUID()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("tip-screenshots")
          .upload(filePath, screenshot, {
            upsert: false,
            contentType: screenshot.type,
          });

        if (uploadError) {
          setMessageType("error");
          setMessage("Screenshot upload failed: " + uploadError.message);
          return;
        }

        uploadedScreenshotPath = filePath;
      }

      const { data: savedTip, error: insertError } = await supabase
        .from("tips")
        .insert({
          title: title.trim(),
          category,
          bookmaker,
          booking_code: bookingCode.trim(),
          total_odds: totalOdds,
          match_count: matches,
          screenshot_path: uploadedScreenshotPath,
          ticket_date: ticketDate,
          status,
          is_published: published,
        })
        .select("id")
        .single();

      if (insertError || !savedTip) {
        if (uploadedScreenshotPath) {
          await supabase.storage
            .from("tip-screenshots")
            .remove([uploadedScreenshotPath]);

          uploadedScreenshotPath = null;
        }

        setMessageType("error");
        setMessage("Saving tip failed: " + (insertError?.message || "Tip ID unavailable."));
        return;
      }

      // Record successful tip creation.
      await logAdminActivity({
        action: "TIP_CREATED",
        entityType: "tip",
        entityId: savedTip.id,
        entityLabel: title.trim(),
        metadata: {
          category,
          status,
          is_published: published,
          total_odds: totalOdds,
          match_count: matches,
        },
      });

      // Record publication separately when the new tip is published.
      if (published) {
        await logAdminActivity({
          action: "TIP_PUBLISHED",
          entityType: "tip",
          entityId: savedTip.id,
          entityLabel: title.trim(),
          metadata: { category },
        });
      }

      let notificationMessage = "";

      if (published) {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const accessToken = sessionData.session?.access_token;

          if (!accessToken) {
            notificationMessage = " Tip imehifadhiwa, lakini notification haikutumwa: admin session haipatikani.";
          } else {
            const notificationResponse = await fetch("/api/push/send", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${accessToken}`,
              },
              body: JSON.stringify({ tipId: savedTip.id }),
            });

            const notificationResult = await notificationResponse.json();

            if (notificationResponse.ok && notificationResult.success) {
              notificationMessage = ` Notification imetumwa kwa ${notificationResult.sent} subscriber(s).`;
            } else if (notificationResult.alreadyProcessed) {
              notificationMessage = " Notification ya tip hii tayari ilishachakatwa.";
            } else {
              notificationMessage = " Tip imehifadhiwa, lakini notification haikutumwa: " +
                (notificationResult.error || "delivery failed.");
            }
          }
        } catch (notificationError) {
          console.error("NOTIFICATION REQUEST ERROR:", notificationError);
          notificationMessage = " Tip imehifadhiwa, lakini notification haikuweza kutumwa.";
        }
      }

      setMessageType("success");
      setMessage("Tip imehifadhiwa kikamilifu!" + notificationMessage);

      setTitle("");
      setCategory("free_odds");
      setBookingCode("");
      setOdds("");
      setMatchCount("0");
      setTicketDate(getLocalDate());
      setStatus("pending");
      setPublished(true);
      setScreenshot(null);

      const fileInput = document.getElementById(
        "screenshot"
      ) as HTMLInputElement | null;

      if (fileInput) {
        fileInput.value = "";
      }
    } catch (error) {
      console.error("CREATE TIP ERROR:", error);

      setMessageType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Hitilafu imetokea. Jaribu tena."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#080808] text-white">
      <AdminSidebar />

      <main className="min-h-screen px-4 py-10 pt-20 lg:ml-72 lg:px-10 lg:pt-10">
        <div className="mx-auto w-full max-w-[1600px]">

          <div className="mb-8">
            <p className="font-bold tracking-[0.3em] text-yellow-400">
              MIKEKA YA CRIV
            </p>

            <h1 className="mt-3 text-3xl font-black text-yellow-400">
              ADD NEW TIP
            </h1>

            <p className="mt-2 text-sm text-gray-400">
              Ingiza taarifa za ticket na uchapishe kwa wageni.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="w-full space-y-5 rounded-2xl border border-yellow-500/20 bg-[#111] p-6"
          >
            <div>
              <label htmlFor="title" className="mb-2 block text-sm">
                Ticket Title
              </label>

              <input
                id="title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Mfano: Today's Winning Tips"
                className="w-full rounded-lg border border-gray-700 bg-black p-3"
              />
            </div>

            <div>
              <label htmlFor="category" className="mb-2 block text-sm">
                Category
              </label>

              <select
                id="category"
                value={category}
                onChange={(e) => setCategory(e.target.value as Category)}
                className="w-full rounded-lg border border-gray-700 bg-black p-3"
              >
                {Object.entries(categoryLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>

              <p className="mt-2 text-xs text-gray-400">
                Bookmaker: {bookmaker}
              </p>
            </div>

            <div>
              <label htmlFor="booking-code" className="mb-2 block text-sm">
                Booking Code
              </label>

              <input
                id="booking-code"
                required
                value={bookingCode}
                onChange={(e) => setBookingCode(e.target.value)}
                placeholder="Ingiza booking code"
                className="w-full rounded-lg border border-gray-700 bg-black p-3"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="odds" className="mb-2 block text-sm">
                  Total Odds
                </label>

                <input
                  id="odds"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={odds}
                  onChange={(e) => setOdds(e.target.value)}
                  placeholder="Mfano: 8.50"
                  className="w-full rounded-lg border border-gray-700 bg-black p-3"
                />

                <p className="mt-1 text-xs text-gray-500">
                  Daily Tips: under 10.00 | Mikeka: 10.00+
                </p>
              </div>

              <div>
                <label htmlFor="matches" className="mb-2 block text-sm">
                  Number of Matches
                </label>

                <input
                  id="matches"
                  type="number"
                  min="0"
                  step="1"
                  value={matchCount}
                  onChange={(e) => setMatchCount(e.target.value)}
                  className="w-full rounded-lg border border-gray-700 bg-black p-3"
                />
              </div>
            </div>

            <div>
              <label htmlFor="ticket-date" className="mb-2 block text-sm">
                Ticket Date
              </label>

              <input
                id="ticket-date"
                required
                type="date"
                value={ticketDate}
                onChange={(e) => setTicketDate(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-black p-3"
              />
            </div>

            <div>
              <label htmlFor="screenshot" className="mb-2 block text-sm">
                Ticket Screenshot
              </label>

              <input
                id="screenshot"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) =>
                  setScreenshot(e.target.files?.[0] ?? null)
                }
                className="w-full rounded-lg border border-gray-700 bg-black p-3 text-sm"
              />

              <p className="mt-1 text-xs text-gray-500">
                JPG, PNG au WEBP. Maximum 5 MB.
              </p>
            </div>

            <div>
              <label htmlFor="status" className="mb-2 block text-sm">
                Result Status
              </label>

              <select
                id="status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TipStatus)}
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
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
                className="h-4 w-4 accent-yellow-400"
              />
              Publish immediately (visible to visitors)
            </label>

            {message && (
              <div
                role="alert"
                className={`rounded-lg border p-3 text-sm ${
                  messageType === "success"
                    ? "border-green-800 bg-green-950 text-green-300"
                    : "border-red-800 bg-red-950 text-red-300"
                }`}
              >
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-yellow-400 p-3 font-bold text-black hover:bg-yellow-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "SAVING TIP..." : "SAVE TIP"}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
