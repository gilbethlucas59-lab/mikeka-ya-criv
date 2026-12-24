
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
