-- MIKEKA YA CRIV: Admin Security Center

-- 1. Security events
CREATE TABLE IF NOT EXISTS public.admin_security_events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    event_type TEXT NOT NULL CHECK (
        event_type IN (
            'ADMIN_LOGIN_FAILED',
            'ADMIN_LOGIN_BLOCKED'
        )
    ),

    identifier_hash TEXT,
    source_hash TEXT,

    failure_reason TEXT CHECK (
        failure_reason IS NULL OR failure_reason IN (
            'INVALID_CREDENTIALS',
            'ACCOUNT_NOT_ADMIN',
            'RATE_LIMITED',
            'AUTH_SERVICE_ERROR'
        )
    ),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS admin_security_events_created_at_idx
ON public.admin_security_events (created_at DESC);

CREATE INDEX IF NOT EXISTS admin_security_events_type_idx
ON public.admin_security_events (event_type, created_at DESC);

CREATE INDEX IF NOT EXISTS admin_security_events_identifier_idx
ON public.admin_security_events (identifier_hash, created_at DESC);

-- 2. Database-backed login attempt limits
-- Separate account and source limits prevent email rotation bypass.
CREATE TABLE IF NOT EXISTS public.admin_login_attempt_limits (
    limit_type TEXT NOT NULL CHECK (
        limit_type IN ('ACCOUNT', 'SOURCE')
    ),

    limit_hash TEXT NOT NULL,

    attempt_count INTEGER NOT NULL DEFAULT 0
        CHECK (attempt_count >= 0),

    window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    blocked_until TIMESTAMPTZ,

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (limit_type, limit_hash)
);

CREATE INDEX IF NOT EXISTS admin_login_attempt_limits_blocked_idx
ON public.admin_login_attempt_limits (blocked_until);

-- 3. Enable Row Level Security
ALTER TABLE public.admin_security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_login_attempt_limits ENABLE ROW LEVEL SECURITY;

-- 4. Only registered admins can read security events
DROP POLICY IF EXISTS "Admins can view security events"
ON public.admin_security_events;

CREATE POLICY "Admins can view security events"
ON public.admin_security_events
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE user_id = (SELECT auth.uid())
    )
);

-- 5. No browser access to security event writes or rate-limit records
REVOKE ALL ON public.admin_security_events FROM anon, authenticated;
GRANT SELECT ON public.admin_security_events TO authenticated;
GRANT ALL ON public.admin_security_events TO service_role;

REVOKE ALL ON public.admin_login_attempt_limits FROM anon, authenticated;
GRANT ALL ON public.admin_login_attempt_limits TO service_role;

GRANT USAGE, SELECT
ON SEQUENCE public.admin_security_events_id_seq
TO service_role;


-- 6. Check account and source limits before authentication.
CREATE OR REPLACE FUNCTION public.is_admin_login_blocked(
    p_identifier_hash TEXT,
    p_source_hash TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_blocked BOOLEAN;
BEGIN
    IF p_identifier_hash IS NULL OR p_source_hash IS NULL
       OR length(p_identifier_hash) <> 64
       OR length(p_source_hash) <> 64 THEN
        RAISE EXCEPTION 'Invalid login rate-limit identifiers';
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM public.admin_login_attempt_limits
        WHERE (
            (limit_type = 'ACCOUNT' AND limit_hash = p_identifier_hash)
            OR
            (limit_type = 'SOURCE' AND limit_hash = p_source_hash)
        )
        AND blocked_until > pg_catalog.now()
    )
    INTO v_blocked;

    RETURN v_blocked;
END;
$$;

-- 7. Record failed authentication attempts atomically.
CREATE OR REPLACE FUNCTION public.record_admin_login_failure(
    p_identifier_hash TEXT,
    p_source_hash TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_type TEXT;
    v_hash TEXT;
    v_blocked BOOLEAN;
BEGIN
    IF p_identifier_hash IS NULL OR p_source_hash IS NULL
       OR length(p_identifier_hash) <> 64
       OR length(p_source_hash) <> 64 THEN
        RAISE EXCEPTION 'Invalid login rate-limit identifiers';
    END IF;

    FOREACH v_type IN ARRAY ARRAY['ACCOUNT', 'SOURCE']
    LOOP
        v_hash := CASE
            WHEN v_type = 'ACCOUNT' THEN p_identifier_hash
            ELSE p_source_hash
        END;

        INSERT INTO public.admin_login_attempt_limits (
            limit_type,
            limit_hash,
            attempt_count,
            window_started_at,
            blocked_until,
            updated_at
        )
        VALUES (
            v_type,
            v_hash,
            1,
            pg_catalog.now(),
            NULL,
            pg_catalog.now()
        )
        ON CONFLICT (limit_type, limit_hash)
        DO UPDATE SET
            attempt_count = CASE
                WHEN admin_login_attempt_limits.window_started_at
                     <= pg_catalog.now() - INTERVAL '15 minutes'
                THEN 1
                ELSE admin_login_attempt_limits.attempt_count + 1
            END,
            window_started_at = CASE
                WHEN admin_login_attempt_limits.window_started_at
                     <= pg_catalog.now() - INTERVAL '15 minutes'
                THEN pg_catalog.now()
                ELSE admin_login_attempt_limits.window_started_at
            END,
            blocked_until = CASE
                WHEN admin_login_attempt_limits.blocked_until > pg_catalog.now()
                THEN admin_login_attempt_limits.blocked_until
                WHEN admin_login_attempt_limits.window_started_at
                     <= pg_catalog.now() - INTERVAL '15 minutes'
                THEN NULL
                WHEN admin_login_attempt_limits.attempt_count >= 4
                THEN pg_catalog.now() + INTERVAL '15 minutes'
                ELSE NULL
            END,
            updated_at = pg_catalog.now();
    END LOOP;

    SELECT EXISTS (
        SELECT 1
        FROM public.admin_login_attempt_limits
        WHERE (
            (limit_type = 'ACCOUNT' AND limit_hash = p_identifier_hash)
            OR
            (limit_type = 'SOURCE' AND limit_hash = p_source_hash)
        )
        AND blocked_until > pg_catalog.now()
    )
    INTO v_blocked;

    RETURN v_blocked;
END;
$$;

-- 8. Reset only the account counter after successful login.
CREATE OR REPLACE FUNCTION public.reset_admin_login_attempts(
    p_identifier_hash TEXT,
    p_source_hash TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF p_identifier_hash IS NULL OR p_source_hash IS NULL
       OR length(p_identifier_hash) <> 64
       OR length(p_source_hash) <> 64 THEN
        RAISE EXCEPTION 'Invalid login rate-limit identifiers';
    END IF;

    DELETE FROM public.admin_login_attempt_limits
    WHERE limit_type = 'ACCOUNT'
      AND limit_hash = p_identifier_hash;
END;
$$;

-- 9. Remove the superseded function.
DROP FUNCTION IF EXISTS public.consume_admin_login_attempt(TEXT, TEXT);

-- Only the server-side service role may execute these functions.
REVOKE ALL ON FUNCTION public.is_admin_login_blocked(TEXT, TEXT)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.record_admin_login_failure(TEXT, TEXT)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.reset_admin_login_attempts(TEXT, TEXT)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.is_admin_login_blocked(TEXT, TEXT)
TO service_role;

GRANT EXECUTE ON FUNCTION public.record_admin_login_failure(TEXT, TEXT)
TO service_role;

GRANT EXECUTE ON FUNCTION public.reset_admin_login_attempts(TEXT, TEXT)
TO service_role;
