import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

const MAX_BODY_SIZE = 2048;
const ALLOWED_PATH = /^\/[a-zA-Z0-9/_-]{0,180}$/;
const VISITOR_ID_PATTERN = /^[a-zA-Z0-9-]{20,80}$/;

function response(error: string, status: number) {
  return NextResponse.json(
    { error },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    }
  );
}

async function readLimitedBody(request: NextRequest): Promise<unknown> {
  const length = Number(request.headers.get("content-length") || 0);

  if (length > MAX_BODY_SIZE) {
    throw new Error("BODY_TOO_LARGE");
  }

  if (!request.body) return null;

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    total += value.length;

    if (total > MAX_BODY_SIZE) {
      await reader.cancel();
      throw new Error("BODY_TOO_LARGE");
    }

    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;

  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }

  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await readLimitedBody(request);

    if (
      !body ||
      typeof body !== "object" ||
      !("visitorId" in body) ||
      !("path" in body)
    ) {
      return response("Invalid analytics event.", 400);
    }

    const event = body as Record<string, unknown>;

    if (
      typeof event.visitorId !== "string" ||
      !VISITOR_ID_PATTERN.test(event.visitorId) ||
      typeof event.path !== "string" ||
      !ALLOWED_PATH.test(event.path)
    ) {
      return response("Invalid analytics event.", 400);
    }

    const secret = process.env.SECURITY_HASH_SECRET;

    if (!secret) {
      console.error("Analytics hashing secret is missing.");
      return response("Analytics is unavailable.", 503);
    }

    const visitorHash = createHash("sha256")
      .update(`${secret}:${event.visitorId}`)
      .digest("hex");

    let source = "Direct";

    if (typeof event.referrer === "string" && event.referrer.length <= 500) {
      try {
        const host = new URL(event.referrer).hostname.toLowerCase();

        if (
          host &&
          host !== request.nextUrl.hostname &&
          !host.endsWith(`.${request.nextUrl.hostname}`)
        ) {
          source = host.slice(0, 120);
        }
      } catch {
        // Keep Direct for invalid referrers.
      }
    }

    const userAgent = request.headers.get("user-agent") || "";

    const device = /tablet|ipad/i.test(userAgent)
      ? "Tablet"
      : /mobile|android|iphone/i.test(userAgent)
        ? "Mobile"
        : "Desktop";

    const { error } = await supabaseAdmin
      .from("visitor_analytics_events")
      .insert({
        visitor_hash: visitorHash,
        page_path: event.path,
        traffic_source: source,
        device_type: device,
      });

    if (error) {
      console.error("Visitor analytics insert failed:", error.code);
      return response("Could not record visit.", 500);
    }

    return NextResponse.json(
      { success: true },
      {
        status: 202,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (error) {
    if (error instanceof Error && error.message === "BODY_TOO_LARGE") {
      return response("Request too large.", 413);
    }

    return response("Invalid request.", 400);
  }
}
