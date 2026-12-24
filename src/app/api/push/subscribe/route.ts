
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

const MAX_BODY_SIZE = 8 * 1024;
const MAX_ENDPOINT_LENGTH = 2048;
const MAX_P256DH_LENGTH = 256;
const MAX_AUTH_LENGTH = 128;

function isBase64Url(value: string): boolean {
  return /^[A-Za-z0-9_-]+$/.test(value);
}

export async function POST(request: NextRequest) {
  try {
    // Reject oversized request bodies
    const contentLength = Number(request.headers.get("content-length") || 0);

    if (contentLength > MAX_BODY_SIZE) {
      return NextResponse.json(
        { error: "Request body is too large." },
        { status: 413 }
      );
    }

    const body = await request.json();

    const endpoint = body?.endpoint;
    const p256dh = body?.keys?.p256dh;
    const auth = body?.keys?.auth;

    // Validate required fields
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

    // Validate field lengths
    if (
      endpoint.length > MAX_ENDPOINT_LENGTH ||
      p256dh.length > MAX_P256DH_LENGTH ||
      auth.length > MAX_AUTH_LENGTH
    ) {
      return NextResponse.json(
        { error: "Subscription data exceeds allowed limits." },
        { status: 400 }
      );
    }

    // Validate HTTPS endpoint
    let parsedEndpoint: URL;

    try {
      parsedEndpoint = new URL(endpoint);
    } catch {
      return NextResponse.json(
        { error: "Invalid endpoint URL." },
        { status: 400 }
      );
    }

    if (
      parsedEndpoint.protocol !== "https:" ||
      !parsedEndpoint.hostname ||
      parsedEndpoint.username ||
      parsedEndpoint.password
    ) {
      return NextResponse.json(
        { error: "Invalid HTTPS endpoint." },
        { status: 400 }
      );
    }

    // Validate Web Push key format
    if (!isBase64Url(p256dh) || !isBase64Url(auth)) {
      return NextResponse.json(
        { error: "Invalid subscription keys." },
        { status: 400 }
      );
    }

    const publicKey = Buffer.from(p256dh, "base64url");
    const authSecret = Buffer.from(auth, "base64url");

    if (publicKey.length !== 65 || authSecret.length !== 16) {
      return NextResponse.json(
        { error: "Invalid Web Push key lengths." },
        { status: 400 }
      );
    }

    // Save subscription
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
