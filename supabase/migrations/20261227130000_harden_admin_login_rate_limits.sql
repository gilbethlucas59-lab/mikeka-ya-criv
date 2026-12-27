-- MIKEKA YA CRIV
-- Harden admin login rate limiting with atomic reservations.

-- 1. Store individual login attempts.
CREATE TABLE IF NOT EXISTS public.admin_login_attempts (
    id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),

    identifier_hash TEXT NOT NULL
        CHECK (identifier_hash ~ '^[0-9a-f]{64}$'),

    source_hash TEXT NOT NULL
        CHECK (source_hash ~ '^[0-9a-f]{64}$'),

    status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'FAILED', 'SUCCEEDED', 'EXPIRED')),

    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),

    expires_at TIMESTAMPTZ NOT NULL
        DEFAULT (pg_catalog.now() + INTERVAL '2 minutes'),

    completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS admin_login_attempts_account_idx
ON public.admin_login_attempts (identifier_hash, created_at DESC)
WHERE status IN ('PENDING', 'FAILED');

CREATE INDEX IF NOT EXISTS admin_login_attempts_source_idx
ON public.admin_login_attempts (source_hash, created_at DESC)
WHERE status IN ('PENDING', 'FAILED');

-- 2. Protect the table from browser access.
ALTER TABLE public.admin_login_attempts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.admin_login_attempts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.admin_login_attempts TO service_role;

-- 3. Atomically reserve an attempt before authentication.
CREATE OR REPLACE FUNCTION public.reserve_admin_login_attempt(
    p_identifier_hash TEXT,
    p_source_hash TEXT
)
RETURNS TABLE (
    allowed BOOLEAN,
    attempt_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_account_count BIGINT;
    v_source_count BIGINT;
    v_attempt_id UUID;
    v_now TIMESTAMPTZ := pg_catalog.now();
BEGIN
    IF p_identifier_hash IS NULL
       OR p_source_hash IS NULL
       OR p_identifier_hash !~ '^[0-9a-f]{64}$'
       OR p_source_hash !~ '^[0-9a-f]{64}$' THEN
        RAISE EXCEPTION 'Invalid login rate-limit identifiers';
    END IF;

    -- Serialize requests for the same account and source.
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('ACCOUNT:' || p_identifier_hash, 0)
    );

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('SOURCE:' || p_source_hash, 0)
    );

    -- Count recent failed and still-active pending attempts.
    SELECT COUNT(*)
    INTO v_account_count
    FROM public.admin_login_attempts
    WHERE identifier_hash = p_identifier_hash
      AND created_at > v_now - INTERVAL '15 minutes'
      AND (
          status = 'FAILED'
          OR (status = 'PENDING' AND expires_at > v_now)
      );

    SELECT COUNT(*)
    INTO v_source_count
    FROM public.admin_login_attempts
    WHERE source_hash = p_source_hash
      AND created_at > v_now - INTERVAL '15 minutes'
      AND (
          status = 'FAILED'
          OR (status = 'PENDING' AND expires_at > v_now)
      );

    IF v_account_count >= 5 OR v_source_count >= 5 THEN
        RETURN QUERY SELECT FALSE, NULL::UUID;
        RETURN;
    END IF;

    INSERT INTO public.admin_login_attempts (
        identifier_hash,
        source_hash,
        status,
        created_at,
        expires_at
    )
    VALUES (
        p_identifier_hash,
        p_source_hash,
        'PENDING',
        v_now,
        v_now + INTERVAL '2 minutes'
    )
    RETURNING id INTO v_attempt_id;

    RETURN QUERY SELECT TRUE, v_attempt_id;
END;
$$;

-- 4. Mark an unsuccessful authentication attempt.
CREATE OR REPLACE FUNCTION public.fail_admin_login_attempt(
    p_attempt_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_identifier_hash TEXT;
    v_source_hash TEXT;
    v_updated INTEGER;
BEGIN
    SELECT identifier_hash, source_hash
    INTO v_identifier_hash, v_source_hash
    FROM public.admin_login_attempts
    WHERE id = p_attempt_id;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('ACCOUNT:' || v_identifier_hash, 0)
    );

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('SOURCE:' || v_source_hash, 0)
    );

    UPDATE public.admin_login_attempts
    SET status = 'FAILED',
        completed_at = pg_catalog.now()
    WHERE id = p_attempt_id
      AND status = 'PENDING';

    GET DIAGNOSTICS v_updated = ROW_COUNT;

    RETURN v_updated = 1;
END;
$$;

-- 5. Mark a successful authentication attempt.
CREATE OR REPLACE FUNCTION public.succeed_admin_login_attempt(
    p_attempt_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_identifier_hash TEXT;
    v_source_hash TEXT;
    v_updated INTEGER;
BEGIN
    SELECT identifier_hash, source_hash
    INTO v_identifier_hash, v_source_hash
    FROM public.admin_login_attempts
    WHERE id = p_attempt_id;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('ACCOUNT:' || v_identifier_hash, 0)
    );

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('SOURCE:' || v_source_hash, 0)
    );

    UPDATE public.admin_login_attempts
    SET status = 'SUCCEEDED',
        completed_at = pg_catalog.now()
    WHERE id = p_attempt_id
      AND status = 'PENDING';

    GET DIAGNOSTICS v_updated = ROW_COUNT;

    RETURN v_updated = 1;
END;
$$;

-- 6. Only the server-side service role can execute these functions.
REVOKE ALL ON FUNCTION public.reserve_admin_login_attempt(TEXT, TEXT)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.fail_admin_login_attempt(UUID)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.succeed_admin_login_attempt(UUID)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.reserve_admin_login_attempt(TEXT, TEXT)
TO service_role;

GRANT EXECUTE ON FUNCTION public.fail_admin_login_attempt(UUID)
TO service_role;

GRANT EXECUTE ON FUNCTION public.succeed_admin_login_attempt(UUID)
TO service_role;

-- 7. Reject expired reservations when recording failed attempts.
CREATE OR REPLACE FUNCTION public.fail_admin_login_attempt(
    p_attempt_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_identifier_hash TEXT;
    v_source_hash TEXT;
    v_updated INTEGER;
BEGIN
    SELECT identifier_hash, source_hash
    INTO v_identifier_hash, v_source_hash
    FROM public.admin_login_attempts
    WHERE id = p_attempt_id;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('ACCOUNT:' || v_identifier_hash, 0)
    );

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('SOURCE:' || v_source_hash, 0)
    );

    UPDATE public.admin_login_attempts
    SET status = 'FAILED',
        completed_at = pg_catalog.now()
    WHERE id = p_attempt_id
      AND status = 'PENDING'
      AND expires_at > pg_catalog.now();

    GET DIAGNOSTICS v_updated = ROW_COUNT;

    IF v_updated = 0 THEN
        UPDATE public.admin_login_attempts
        SET status = 'EXPIRED',
            completed_at = pg_catalog.now()
        WHERE id = p_attempt_id
          AND status = 'PENDING'
          AND expires_at <= pg_catalog.now();
    END IF;

    RETURN v_updated = 1;
END;
$$;

-- 8. Reject expired reservations when recording successful attempts.
CREATE OR REPLACE FUNCTION public.succeed_admin_login_attempt(
    p_attempt_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_identifier_hash TEXT;
    v_source_hash TEXT;
    v_updated INTEGER;
BEGIN
    SELECT identifier_hash, source_hash
    INTO v_identifier_hash, v_source_hash
    FROM public.admin_login_attempts
    WHERE id = p_attempt_id;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('ACCOUNT:' || v_identifier_hash, 0)
    );

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('SOURCE:' || v_source_hash, 0)
    );

    UPDATE public.admin_login_attempts
    SET status = 'SUCCEEDED',
        completed_at = pg_catalog.now()
    WHERE id = p_attempt_id
      AND status = 'PENDING'
      AND expires_at > pg_catalog.now();

    GET DIAGNOSTICS v_updated = ROW_COUNT;

    IF v_updated = 0 THEN
        UPDATE public.admin_login_attempts
        SET status = 'EXPIRED',
            completed_at = pg_catalog.now()
        WHERE id = p_attempt_id
          AND status = 'PENDING'
          AND expires_at <= pg_catalog.now();
    END IF;

    RETURN v_updated = 1;
END;
$$;
