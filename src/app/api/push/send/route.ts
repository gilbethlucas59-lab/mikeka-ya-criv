import { NextRequest, NextResponse } from "next/server";
import * as webpush from "web-push";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase-admin";

function isAllowedPushEndpoint(endpoint: string) {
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

    const accessToken = authorization.slice(7);

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const publishableKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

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

    if (adminError || !admin) {
      return NextResponse.json(
        { error: "Admin permission required." },
        { status: 403 }
      );
    }

    // 3. Validate the requested tip.
    const body = await request.json();
    const tipId = Number(body.tipId);

    if (!Number.isSafeInteger(tipId) || tipId <= 0) {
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

    if (tipError || !tip || !tip.is_published) {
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
      await supabaseAdmin
        .from("push_notification_events")
        .update({
          status: "failed",
          error_message: subscriptionError.message,
        })
        .eq("tip_id", tip.id);

      return NextResponse.json(
        { error: "Could not load subscriptions." },
        { status: 500 }
      );
    }

    const payload = JSON.stringify({
      title: "MIKEKA YA CRIV",
      body: `New ${tip.category.replaceAll("_", " ")}: ${tip.title}`,
      url: `/${tip.category === "free_odds" ? "free-odds" : tip.category === "daily_tips" ? "daily-tips" : tip.category}`,
      tag: `tip-${tip.id}`,
    });

    let sentCount = 0;
    let expiredCount = 0;
    let failedCount = 0;

    // 7. Send notifications.
    for (const subscription of subscriptions ?? []) {
      if (!isAllowedPushEndpoint(subscription.endpoint)) {
        failedCount++;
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

        if (statusCode === 404 || statusCode === 410) {
          await supabaseAdmin
            .from("push_subscriptions")
            .update({ is_active: false })
            .eq("id", subscription.id);

          expiredCount++;
        } else {
          failedCount++;
          console.error("Push delivery failed:", statusCode);
        }
      }
    }

    // 8. Record delivery result.
    const finalStatus = sentCount > 0 ? "sent" : "failed";

    await supabaseAdmin
      .from("push_notification_events")
      .update({
        status: finalStatus,
        recipient_count: sentCount,
        error_message:
          failedCount > 0
            ? `${failedCount} delivery attempts failed; ${expiredCount} subscriptions expired.`
            : null,
        sent_at: sentCount > 0 ? new Date().toISOString() : null,
      })
      .eq("tip_id", tip.id);

    return NextResponse.json({
      success: sentCount > 0,
      sent: sentCount,
      expired: expiredCount,
      failed: failedCount,
    });
  } catch (error) {
    console.error("PUSH SEND ERROR:", error);

    return NextResponse.json(
      { error: "An unexpected notification error occurred." },
      { status: 500 }
    );
  }
}
