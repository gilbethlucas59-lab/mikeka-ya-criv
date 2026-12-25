
import { supabase } from "./supabase";

export type Tip = {
  id: number;
  title: string;
  category: "free_odds" | "rollover" | "daily_tips" | "mikeka";
  bookmaker: "Afropari" | "1win";
  booking_code: string;
  total_odds: number | null;
  match_count: number | null;
  screenshot_path: string | null;
  ticket_date: string;
  status: "pending" | "won" | "lost";
  is_published: boolean;
  created_at: string;
};

// Get today's date using Tanzania timezone.
export function getTanzaniaToday(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Dar_es_Salaam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  return `${year}-${month}-${day}`;
}

// Get all published tips. Used by History and Rollover.
export async function getTips(
  category?: Tip["category"]
): Promise<Tip[]> {
  let query = supabase
    .from("tips")
    .select("*")
    .eq("is_published", true)
    .order("ticket_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (category) {
    query = query.eq("category", category);
  }

  const { data, error } = await query;

  if (error) {
    console.error("Failed to fetch tips:", error.message);
    return [];
  }

  return (data ?? []) as Tip[];
}

// Get only today's published tips.
export async function getTodayTips(
  category?: Tip["category"]
): Promise<Tip[]> {
  let query = supabase
    .from("tips")
    .select("*")
    .eq("is_published", true)
    .eq("ticket_date", getTanzaniaToday())
    .order("created_at", { ascending: false });

  if (category) {
    query = query.eq("category", category);
  }

  const { data, error } = await query;

  if (error) {
    console.error("Failed to fetch today's tips:", error.message);
    return [];
  }

  return (data ?? []) as Tip[];
}
