import { NextRequest, NextResponse } from "next/server";
import * as webpush from "web-push";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase-admin";

function isAllowedPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    const host = url.hostname.toLowerCase();

    return (
      url.protocol === "https:" &&
      (
        host === "fcm.googleapis.com" ||
        host.endsWith(".fcm.googleapis.com") ||
        host === "push.services.mozilla.com" ||
        host.endsWith(".push.services.mozilla.com") ||
        host === "web.push.apple.com" ||
        host.endsWith(".notify.windows.com")
      )
    );
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  try {
    // 1. Verify the logged-in user's access token.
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

    // 2. Verify admin permission.
    const { data: admin, error: adminError } = await supabaseAdmin
      .from("admin_users")
      .select("user_id")
      .eq("user_id", userData.user.id)
      .maybeSingle();

    if (adminError) {
      console.error("Admin verification failed:", adminError.message);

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

    // 3. Validate the requested tip.
    let body: { tipId?: unknown };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const tipId = Number(body?.tipId);

    if (
      !Number.isSafeInteger(tipId) ||
      tipId <= 0
    ) {
      return NextResponse.json(
        { error: "A valid tip ID is required." },
        { status: 400 }
      );
    }

    const { data: tip, error: tipError } = await supabaseAdmin
      .from("tips")
      .select("id, title, category, is_published")
      .eq("id", tipId)
      .maybeSingle();

    if (tipError) {
      console.error("Tip lookup failed:", tipError.message);

      return NextResponse.json(
        { error: "Could not verify the published tip." },
        { status: 500 }
      );
    }

    if (!tip || !tip.is_published) {
      return NextResponse.json(
        { error: "Published tip not found." },
        { status: 404 }
      );
    }

    // 4. Check VAPID configuration.
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    const subject = process.env.VAPID_SUBJECT;

    if (!publicKey || !privateKey || !subject) {
      console.error("Push notification VAPID configuration is missing.");

      return NextResponse.json(
        { error: "Push notification server configuration is incomplete." },
        { status: 500 }
      );
    }

    webpush.setVapidDetails(subject, publicKey, privateKey);

    // 5. Claim this tip's one-time notification event.
    const { error: eventError } = await supabaseAdmin
      .from("push_notification_events")
      .insert({
        tip_id: tip.id,
        status: "pending",
      });

    if (eventError?.code === "23505") {
      return NextResponse.json({
        success: true,
        alreadyProcessed: true,
        message: "This tip notification was already processed.",
      });
    }

    if (eventError) {
      console.error("Notification event error:", eventError.message);

      return NextResponse.json(
        { error: "Could not register notification event." },
        { status: 500 }
      );
    }

    // 6. Load active subscriptions.
    const { data: subscriptions, error: subscriptionError } =
      await supabaseAdmin
        .from("push_subscriptions")
        .select("id, endpoint, p256dh, auth")
        .eq("is_active", true);

    if (subscriptionError) {
      const { error: updateError } = await supabaseAdmin
        .from("push_notification_events")
        .update({
          status: "failed",
          error_message: "Could not load active subscriptions.",
        })
        .eq("tip_id", tip.id);

      if (updateError) {
        console.error(
          "Could not record subscription loading failure:",
          updateError.message
        );
      }

      console.error(
        "Subscription loading failed:",
        subscriptionError.message
      );

      return NextResponse.json(
        { error: "Could not load subscriptions." },
        { status: 500 }
      );
    }

    // 7. Prepare the notification.
    const categoryRoutes: Record<string, string> = {
      free_odds: "free-odds",
      rollover: "rollover",
      daily_tips: "daily-tips",
      mikeka: "mikeka",
    };

    const categoryRoute = categoryRoutes[tip.category];

    if (!categoryRoute) {
      const { error: updateError } = await supabaseAdmin
        .from("push_notification_events")
        .update({
          status: "failed",
          error_message: "Unsupported tip category.",
        })
        .eq("tip_id", tip.id);

      if (updateError) {
        console.error(
          "Could not record unsupported category:",
          updateError.message
        );
      }

      return NextResponse.json(
        { error: "Unsupported tip category." },
        { status: 400 }
      );
    }

    const payload = JSON.stringify({
      title: "MIKEKA YA CRIV",
      body: `New ${tip.category.replaceAll("_", " ")}: ${tip.title}`,
      url: `/${categoryRoute}`,
      tag: `tip-${tip.id}`,
    });

    let sentCount = 0;
    let expiredCount = 0;
    let failedCount = 0;

    const failureDetails: string[] = [];

    // 8. Send notifications.
    for (const subscription of subscriptions ?? []) {
      if (!isAllowedPushEndpoint(subscription.endpoint)) {
        failedCount++;

        failureDetails.push(
          `Subscription ${subscription.id}: unsupported push endpoint`
        );

        console.error(
          "Push endpoint rejected:",
          subscription.id
        );

        continue;
      }

      try {
        await webpush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: {
              p256dh: subscription.p256dh,
              auth: subscription.auth,
            },
          },
          payload
        );

        sentCount++;
      } catch (error) {
        const statusCode =
          typeof error === "object" &&
          error !== null &&
          "statusCode" in error
            ? Number(error.statusCode)
            : 0;

        const errorName =
          error instanceof Error
            ? error.name
            : "UnknownError";

        if (statusCode === 404 || statusCode === 410) {
          const { error: deactivateError } = await supabaseAdmin
            .from("push_subscriptions")
            .update({ is_active: false })
            .eq("id", subscription.id);

          if (deactivateError) {
            console.error(
              "Could not deactivate expired subscription:",
              subscription.id,
              deactivateError.message
            );
          }

          expiredCount++;
        } else {
          failedCount++;

          failureDetails.push(
            `Subscription ${subscription.id}: HTTP ${statusCode}; ${errorName}`
          );

          console.error(
            "Push delivery failed:",
            {
              subscriptionId: subscription.id,
              statusCode,
              errorName,
            }
          );
        }
      }
    }

    // 9. Record the delivery result.
    const finalStatus = sentCount > 0 ? "sent" : "failed";

    const eventErrorMessage =
      failureDetails.length > 0
        ? failureDetails.join("; ").slice(0, 1000)
        : expiredCount > 0
          ? `${expiredCount} subscriptions expired.`
          : null;

    const { error: eventUpdateError } = await supabaseAdmin
      .from("push_notification_events")
      .update({
        status: finalStatus,
        recipient_count: sentCount,
        error_message: eventErrorMessage,
        sent_at: sentCount > 0 ? new Date().toISOString() : null,
      })
      .eq("tip_id", tip.id);

    if (eventUpdateError) {
      console.error(
        "Could not update push notification event:",
        eventUpdateError.message
      );
    }

    // 10. Return delivery results.
    return NextResponse.json({
      success: sentCount > 0,
      sent: sentCount,
      expired: expiredCount,
      failed: failedCount,
      eventRecorded: !eventUpdateError,
    });

  } catch (error) {
    console.error("PUSH SEND ERROR:", error);

    return NextResponse.json(
      { error: "An unexpected notification error occurred." },
      { status: 500 }
    );
  }
}
