import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase-admin";

const ALLOWED_ACTIONS = [
  "ADMIN_LOGIN_SUCCESS",
  "ADMIN_LOGIN_FAILED",
  "ADMIN_LOGOUT",
  "TIP_CREATED",
  "TIP_UPDATED",
  "TIP_PUBLISHED",
  "TIP_UNPUBLISHED",
  "TIP_STATUS_CHANGED",
  "TIP_DELETED",
  "SETTINGS_UPDATED",
  "ADVERTISEMENT_CREATED",
  "ADVERTISEMENT_UPDATED",
  "ADVERTISEMENT_ACTIVATED",
  "ADVERTISEMENT_DEACTIVATED",
  "ADVERTISEMENT_DELETED",
] as const;

const ALLOWED_ENTITY_TYPES = [
  "tip",
  "advertisement",
  "settings",
  "auth",
] as const;

const ALLOWED_METADATA_KEYS = [
  "category",
  "status",
  "is_published",
  "total_odds",
  "match_count",
  "placement",
  "is_active",
] as const;

export async function POST(request: NextRequest) {
  try {
    // 1. Require a valid Bearer token.
    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const accessToken = authorization.slice(7).trim();

    if (!accessToken) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    // 2. Create a Supabase client for token verification.
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const publishableKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (!supabaseUrl || !publishableKey) {
      console.error("Supabase authentication configuration is missing.");

      return NextResponse.json(
        { error: "Server authentication is unavailable." },
        { status: 500 }
      );
    }

    const authClient = createClient(supabaseUrl, publishableKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const { data: userData, error: userError } =
      await authClient.auth.getUser(accessToken);

    if (userError || !userData.user) {
      return NextResponse.json(
        { error: "Invalid authentication." },
        { status: 401 }
      );
    }

    // 3. Verify administrator permission.
    const { data: admin, error: adminError } = await supabaseAdmin
      .from("admin_users")
      .select("user_id")
      .eq("user_id", userData.user.id)
      .maybeSingle();

    if (adminError) {
      console.error("Activity log admin verification failed.");

      return NextResponse.json(
        { error: "Could not verify admin permission." },
        { status: 500 }
      );
    }

    if (!admin) {
      return NextResponse.json(
        { error: "Admin permission required." },
        { status: 403 }
      );
    }

    // 4. Validate the request body.
    let body: {
      action?: unknown;
      entityType?: unknown;
      entityId?: unknown;
      entityLabel?: unknown;
      metadata?: unknown;
    };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    if (
      typeof body.action !== "string" ||
      !ALLOWED_ACTIONS.includes(
        body.action as (typeof ALLOWED_ACTIONS)[number]
      )
    ) {
      return NextResponse.json(
        { error: "Invalid activity action." },
        { status: 400 }
      );
    }

    const entityType = body.entityType ?? null;
    const entityId = body.entityId ?? null;
    const entityLabel = body.entityLabel ?? null;

    if (
      entityType !== null &&
      (typeof entityType !== "string" ||
        !ALLOWED_ENTITY_TYPES.includes(
          entityType as (typeof ALLOWED_ENTITY_TYPES)[number]
        ))
    ) {
      return NextResponse.json(
        { error: "Invalid entity type." },
        { status: 400 }
      );
    }

    if (
      entityId !== null &&
      (typeof entityId !== "string" ||
        entityId.length > 100)
    ) {
      return NextResponse.json(
        { error: "Invalid entity ID." },
        { status: 400 }
      );
    }

    if (
      entityLabel !== null &&
      (typeof entityLabel !== "string" ||
        entityLabel.length > 150)
    ) {
      return NextResponse.json(
        { error: "Invalid entity label." },
        { status: 400 }
      );
    }

    // 5. Accept only explicitly allowed metadata fields.
    const metadata: Record<string, string | number | boolean | null> = {};

    if (body.metadata !== undefined && body.metadata !== null) {
      if (
        typeof body.metadata !== "object" ||
        Array.isArray(body.metadata)
      ) {
        return NextResponse.json(
          { error: "Invalid activity metadata." },
          { status: 400 }
        );
      }

      const suppliedMetadata = body.metadata as Record<string, unknown>;
      const metadataEntries = Object.entries(suppliedMetadata);

      if (metadataEntries.length > ALLOWED_METADATA_KEYS.length) {
        return NextResponse.json(
          { error: "Too many metadata fields." },
          { status: 400 }
        );
      }

      for (const [key, value] of metadataEntries) {
        if (
          !ALLOWED_METADATA_KEYS.includes(
            key as (typeof ALLOWED_METADATA_KEYS)[number]
          )
        ) {
          return NextResponse.json(
            { error: `Metadata field not allowed: ${key}` },
            { status: 400 }
          );
        }

        if (
          value !== null &&
          typeof value !== "string" &&
          typeof value !== "number" &&
          typeof value !== "boolean"
        ) {
          return NextResponse.json(
            { error: "Invalid metadata value." },
            { status: 400 }
          );
        }

        if (
          typeof value === "string" &&
          value.length > 150
        ) {
          return NextResponse.json(
            { error: "Metadata value is too long." },
            { status: 400 }
          );
        }

        if (
          typeof value === "number" &&
          !Number.isFinite(value)
        ) {
          return NextResponse.json(
            { error: "Invalid metadata number." },
            { status: 400 }
          );
        }

        metadata[key] = value as string | number | boolean | null;
      }
    }

    // 6. Insert the audit record using the server-only admin client.
    const { error: insertError } = await supabaseAdmin
      .from("admin_activity_logs")
      .insert({
        actor_user_id: userData.user.id,
        actor_email: userData.user.email ?? null,
        action: body.action,
        entity_type: entityType,
        entity_id: entityId,
        entity_label: entityLabel,
        metadata,
      });

    if (insertError) {
      console.error("Activity log insertion failed:", insertError.message);

      return NextResponse.json(
        { error: "Could not save activity log." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { success: true },
      {
        status: 201,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (error) {
    console.error("ACTIVITY LOG API ERROR:", error);

    return NextResponse.json(
      { error: "An unexpected server error occurred." },
      { status: 500 }
    );
  }
}
