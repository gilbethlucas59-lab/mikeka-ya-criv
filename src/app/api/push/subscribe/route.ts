import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";


export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const endpoint = body?.endpoint;
    const p256dh = body?.keys?.p256dh;
    const auth = body?.keys?.auth;

    if (
      typeof endpoint !== "string" ||
      typeof p256dh !== "string" ||
      typeof auth !== "string"
    ) {
      return NextResponse.json(
        { error: "Invalid subscription data." },
        { status: 400 }
      );
    }

    let parsedEndpoint: URL;

    try {
      parsedEndpoint = new URL(endpoint);
    } catch {
      return NextResponse.json(
        { error: "Invalid endpoint URL." },
        { status: 400 }
      );
    }

    if (parsedEndpoint.protocol !== "https:") {
      return NextResponse.json(
        { error: "HTTPS endpoint required." },
        { status: 400 }
      );
    }

    const { error } = await supabaseAdmin
      .from("push_subscriptions")
      .upsert(
        {
          endpoint,
          p256dh,
          auth,
          user_agent: request.headers.get("user-agent"),
          is_active: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "endpoint" }
      );

    if (error) {
      console.error("Subscription save failed:", error.message);

      return NextResponse.json(
        { error: "Could not save subscription." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { success: true, message: "Subscription saved." },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Invalid request." },
      { status: 400 }
    );
  }
}
