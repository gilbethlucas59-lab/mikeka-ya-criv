import { NextRequest, NextResponse } from "next/server";
import {
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase-admin";


const MAX_BODY_SIZE = 4096;
const MAX_EMAIL_LENGTH = 254;
const MAX_PASSWORD_LENGTH = 128;
const MAX_IP_SIGNATURE_AGE_MS = 60_000;

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        "Pragma": "no-cache",
      },
    }
  );
}

function hashIdentifier(value: string): string {
  const secret = process.env.SECURITY_HASH_SECRET;

  if (!secret) {
    throw new Error("Security hashing configuration is missing.");
  }

  return createHmac("sha256", secret)
    .update(value)
    .digest("hex");
}

function verifyTrustedIp(request: NextRequest): string | null {
  const clientIp = request.headers.get("x-criv-client-ip");
  const timestamp = request.headers.get("x-criv-ip-timestamp");
  const signature = request.headers.get("x-criv-ip-signature");
  const secret = process.env.NETLIFY_EDGE_IP_SECRET;

  if (
    !clientIp ||
    !timestamp ||
    !signature ||
    !secret ||
    !/^\d{13}$/.test(timestamp) ||
    !/^[0-9a-f]{64}$/i.test(signature)
  ) {
    return null;
  }

  const requestTime = Number(timestamp);

  if (
    !Number.isSafeInteger(requestTime) ||
    Math.abs(Date.now() - requestTime) > MAX_IP_SIGNATURE_AGE_MS
  ) {
    return null;
  }

  const expected = createHmac("sha256", secret)
    .update(`${clientIp}:${timestamp}`)
    .digest();

  const received = Buffer.from(signature, "hex");

  if (
    received.length !== expected.length ||
    !timingSafeEqual(received, expected)
  ) {
    return null;
  }

  return clientIp;
}

async function readLimitedBody(
  request: NextRequest
): Promise<unknown | null> {
  const contentLength = Number(
    request.headers.get("content-length") || "0"
  );

  if (contentLength > MAX_BODY_SIZE) {
    throw new Error("BODY_TOO_LARGE");
  }

  if (!request.body) {
    return null;
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalSize = 0;

  while (true) {
    const { done, value } = await reader.read();

    if (done) break;

    totalSize += value.length;

    if (totalSize > MAX_BODY_SIZE) {
      await reader.cancel();
      throw new Error("BODY_TOO_LARGE");
    }

    chunks.push(value);
  }

  const bodyBytes = new Uint8Array(totalSize);
  let offset = 0;

  for (const chunk of chunks) {
    bodyBytes.set(chunk, offset);
    offset += chunk.length;
  }

  const bodyText = new TextDecoder().decode(bodyBytes);

  try {
    return JSON.parse(bodyText);
  } catch {
    return null;
  }
}

async function recordSecurityEvent(
  eventType: "ADMIN_LOGIN_FAILED" | "ADMIN_LOGIN_BLOCKED",
  identifierHash: string,
  sourceHash: string,
  failureReason:
    | "INVALID_CREDENTIALS"
    | "ACCOUNT_NOT_ADMIN"
    | "RATE_LIMITED"
    | "AUTH_SERVICE_ERROR"
) {
  const { error } = await supabaseAdmin
    .from("admin_security_events")
    .insert({
      event_type: eventType,
      identifier_hash: identifierHash,
      source_hash: sourceHash,
      failure_reason: failureReason,
    });

  if (error) {
    console.error("ADMIN SECURITY EVENT INSERT FAILED:", error.code);
  }
}

async function updateAttempt(
  functionName:
    | "fail_admin_login_attempt"
    | "succeed_admin_login_attempt"
    | "abort_admin_login_attempt",
  attemptId: string
): Promise<boolean> {
  const { data, error } = await supabaseAdmin.rpc(functionName, {
    p_attempt_id: attemptId,
  });

  if (error) {
    console.error("ADMIN LOGIN ATTEMPT UPDATE FAILED:", error.code);
    return false;
  }

  return data === true;
}

export async function POST(request: NextRequest) {
  try {
    // 1. Require a valid signature from the Netlify Edge Function.
    const clientIp = verifyTrustedIp(request);

    if (!clientIp) {
      return jsonError(
        "Login security service unavailable.",
        503
      );
    }

    // 2. Read and validate the request body.
    let body: unknown;

    try {
      body = await readLimitedBody(request);
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === "BODY_TOO_LARGE"
      ) {
        return jsonError("Invalid login request.", 413);
      }

      throw error;
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return jsonError("Invalid login request.", 400);
    }

    const credentials = body as Record<string, unknown>;

    const email =
      typeof credentials.email === "string"
        ? credentials.email.trim().toLowerCase()
        : "";

    const password =
      typeof credentials.password === "string"
        ? credentials.password
        : "";

    if (
      !email ||
      email.length > MAX_EMAIL_LENGTH ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !password ||
      password.length > MAX_PASSWORD_LENGTH
    ) {
      return jsonError("Invalid email or password.", 400);
    }

    // 3. Hash the account identifier and trusted source IP.
    const identifierHash = hashIdentifier(`ACCOUNT:${email}`);
    const sourceHash = hashIdentifier(`SOURCE:${clientIp}`);

    // 4. Prepare the Supabase Auth client.
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const publishableKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (!supabaseUrl || !publishableKey) {
      throw new Error("Supabase Auth configuration is missing.");
    }

    const authClient = createClient(
      supabaseUrl,
      publishableKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false,
        },
      }
    );

    // 5. Reserve an attempt before contacting Supabase Auth.
    const { data: reservationData, error: reservationError } =
      await supabaseAdmin.rpc(
        "reserve_admin_login_attempt",
        {
          p_identifier_hash: identifierHash,
          p_source_hash: sourceHash,
        }
      );

    if (reservationError) {
      console.error(
        "ADMIN LOGIN RESERVATION FAILED:",
        reservationError.code
      );

      return jsonError("Login service unavailable.", 503);
    }

    const reservation = Array.isArray(reservationData)
      ? reservationData[0]
      : null;

    if (!reservation?.allowed || !reservation.attempt_id) {
      await recordSecurityEvent(
        "ADMIN_LOGIN_BLOCKED",
        identifierHash,
        sourceHash,
        "RATE_LIMITED"
      );

      return jsonError(
        "Too many login attempts. Please try again later.",
        429
      );
    }

    const attemptId = reservation.attempt_id as string;

    // 6. Authenticate with Supabase.
    const { data: authData, error: authError } =
      await authClient.auth.signInWithPassword({
        email,
        password,
      });

    if (authError) {
      const status = authError.status ?? 500;

      // Provider errors are not counted as wrong-password attempts.
      if (status === 429 || status >= 500 || status < 400) {
        await updateAttempt("abort_admin_login_attempt", attemptId);

        await recordSecurityEvent(
          "ADMIN_LOGIN_FAILED",
          identifierHash,
          sourceHash,
          "AUTH_SERVICE_ERROR"
        );

        return jsonError("Login service temporarily unavailable.", 503);
      }

      await updateAttempt("fail_admin_login_attempt", attemptId);

      await recordSecurityEvent(
        "ADMIN_LOGIN_FAILED",
        identifierHash,
        sourceHash,
        "INVALID_CREDENTIALS"
      );

      return jsonError("Invalid email or password.", 401);
    }

    if (!authData.user || !authData.session) {
      await updateAttempt("abort_admin_login_attempt", attemptId);

      await recordSecurityEvent(
        "ADMIN_LOGIN_FAILED",
        identifierHash,
        sourceHash,
        "AUTH_SERVICE_ERROR"
      );

      return jsonError("Login service temporarily unavailable.", 503);
    }

    // 7. Verify administrator membership on the server.
    const { data: admin, error: adminError } = await supabaseAdmin
      .from("admin_users")
      .select("user_id")
      .eq("user_id", authData.user.id)
      .maybeSingle();

    if (adminError) {
      await authClient.auth.signOut({ scope: "local" });

      await updateAttempt("abort_admin_login_attempt", attemptId);

      await recordSecurityEvent(
        "ADMIN_LOGIN_FAILED",
        identifierHash,
        sourceHash,
        "AUTH_SERVICE_ERROR"
      );

      return jsonError("Login service temporarily unavailable.", 503);
    }

    if (!admin) {
      await authClient.auth.signOut({ scope: "local" });

      await updateAttempt("fail_admin_login_attempt", attemptId);

      await recordSecurityEvent(
        "ADMIN_LOGIN_FAILED",
        identifierHash,
        sourceHash,
        "ACCOUNT_NOT_ADMIN"
      );

      return jsonError("Invalid email or password.", 401);
    }

    // 8. Mark the attempt successful before returning session tokens.
    const attemptSucceeded = await updateAttempt(
      "succeed_admin_login_attempt",
      attemptId
    );

    if (!attemptSucceeded) {
      await authClient.auth.signOut({ scope: "local" });

      return jsonError("Login service temporarily unavailable.", 503);
    }

    // 9. Return the session only to a verified administrator.
    return NextResponse.json(
      {
        access_token: authData.session.access_token,
        refresh_token: authData.session.refresh_token,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "Pragma": "no-cache",
        },
      }
    );
  } catch (error) {
    console.error(
      "ADMIN LOGIN API ERROR:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return jsonError(
      "An unexpected server error occurred.",
      500
    );
  }
}
