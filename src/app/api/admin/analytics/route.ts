import { NextRequest, NextResponse, connection } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function GET(request: NextRequest) {
  await connection();

  try {
    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const token = authorization.slice(7).trim();

    if (!token) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (!url || !key) {
      return NextResponse.json(
        { error: "Auth configuration unavailable." },
        { status: 500 }
      );
    }

    const auth = createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const { data: userData, error: userError } =
      await auth.auth.getUser(token);

    if (userError || !userData.user) {
      return NextResponse.json(
        { error: "Invalid authentication." },
        { status: 401 }
      );
    }

    const { data: admin, error: adminError } = await supabaseAdmin
      .from("admin_users")
      .select("user_id")
      .eq("user_id", userData.user.id)
      .maybeSingle();

    if (adminError) {
      return NextResponse.json(
        { error: "Could not verify administrator." },
        { status: 500 }
      );
    }

    if (!admin) {
      return NextResponse.json(
        { error: "Admin permission required." },
        { status: 403 }
      );
    }

    const { data, error } = await supabaseAdmin.rpc(
      "get_visitor_analytics"
    );

    if (error) {
      console.error("Visitor analytics RPC failed:", error.code);

      return NextResponse.json(
        { error: "Could not load visitor analytics." },
        { status: 500 }
      );
    }

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return NextResponse.json(
        { error: "Invalid analytics response." },
        { status: 500 }
      );
    }

    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "no-store",
        Pragma: "no-cache",
      },
    });
  } catch (error) {
    console.error("Unexpected analytics API error:", error);

    return NextResponse.json(
      { error: "Unexpected analytics error." },
      { status: 500 }
    );
  }
}
