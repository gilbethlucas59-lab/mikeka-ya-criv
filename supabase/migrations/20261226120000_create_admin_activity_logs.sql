-- MIKEKA YA CRIV: Admin Activity Logs

CREATE TABLE IF NOT EXISTS public.admin_activity_logs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    actor_user_id UUID
        REFERENCES auth.users(id) ON DELETE SET NULL,

    actor_email TEXT,

    action TEXT NOT NULL CHECK (
        action IN (
            'ADMIN_LOGIN_SUCCESS',
            'ADMIN_LOGIN_FAILED',
            'ADMIN_LOGOUT',
            'TIP_CREATED',
            'TIP_UPDATED',
            'TIP_PUBLISHED',
            'TIP_UNPUBLISHED',
            'TIP_STATUS_CHANGED',
            'TIP_DELETED',
            'SETTINGS_UPDATED',
            'ADVERTISEMENT_CREATED',
            'ADVERTISEMENT_UPDATED',
            'ADVERTISEMENT_ACTIVATED',
            'ADVERTISEMENT_DEACTIVATED',
            'ADVERTISEMENT_DELETED'
        )
    ),

    entity_type TEXT,
    entity_id TEXT,
    entity_label TEXT,

    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for activity history, search and filtering.
CREATE INDEX IF NOT EXISTS admin_activity_logs_created_at_idx
ON public.admin_activity_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS admin_activity_logs_actor_idx
ON public.admin_activity_logs (actor_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS admin_activity_logs_action_idx
ON public.admin_activity_logs (action, created_at DESC);

CREATE INDEX IF NOT EXISTS admin_activity_logs_entity_idx
ON public.admin_activity_logs (entity_type, entity_id);

-- Enable Row Level Security.
ALTER TABLE public.admin_activity_logs
ENABLE ROW LEVEL SECURITY;

-- Only registered administrators can read activity logs.
DROP POLICY IF EXISTS "Admins can view activity logs"
ON public.admin_activity_logs;

CREATE POLICY "Admins can view activity logs"
ON public.admin_activity_logs
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE user_id = (SELECT auth.uid())
    )
);

-- Browser clients cannot insert, update or delete audit records.
REVOKE ALL ON public.admin_activity_logs FROM anon, authenticated;

-- Admins receive read-only access, controlled by RLS.
GRANT SELECT ON public.admin_activity_logs TO authenticated;

-- Server-side service role can write and manage audit records.
GRANT ALL ON public.admin_activity_logs TO service_role;

GRANT USAGE, SELECT
ON SEQUENCE public.admin_activity_logs_id_seq
TO service_role;
