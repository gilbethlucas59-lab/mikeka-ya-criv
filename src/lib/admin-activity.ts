import { supabase } from "@/lib/supabase";

export type AdminActivityAction =
  | "ADMIN_LOGIN_SUCCESS"
  | "ADMIN_LOGOUT"
  | "TIP_CREATED"
  | "TIP_UPDATED"
  | "TIP_PUBLISHED"
  | "TIP_UNPUBLISHED"
  | "TIP_STATUS_CHANGED"
  | "TIP_DELETED"
  | "SETTINGS_UPDATED"
  | "ADVERTISEMENT_CREATED"
  | "ADVERTISEMENT_UPDATED"
  | "ADVERTISEMENT_ACTIVATED"
  | "ADVERTISEMENT_DEACTIVATED"
  | "ADVERTISEMENT_DELETED";

type AdminActivityOptions = {
  action: AdminActivityAction;
  entityType?: "tip" | "advertisement" | "settings" | "auth";
  entityId?: string | number;
  entityLabel?: string;
  metadata?: Record<
    string,
    string | number | boolean | null
  >;
};

export async function logAdminActivity(
  activity: AdminActivityOptions
): Promise<boolean> {
  try {
    const { data, error } = await supabase.auth.getSession();

    if (error || !data.session?.access_token) {
      console.error("Activity log skipped: admin session unavailable.");
      return false;
    }

    const response = await fetch("/api/admin/activity-logs", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${data.session.access_token}`,
      },
      body: JSON.stringify({
        action: activity.action,
        entityType: activity.entityType ?? null,
        entityId:
          activity.entityId === undefined
            ? null
            : String(activity.entityId),
        entityLabel: activity.entityLabel ?? null,
        metadata: activity.metadata ?? {},
      }),
    });

    if (!response.ok) {
      const result = await response.json().catch(() => null);

      console.error(
        "Activity log request failed:",
        result?.error || response.statusText
      );

      return false;
    }

    return true;
  } catch (error) {
    console.error("ACTIVITY LOGGER ERROR:", error);
    return false;
  }
}
