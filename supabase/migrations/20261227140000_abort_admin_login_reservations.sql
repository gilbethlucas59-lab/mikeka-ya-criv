-- MIKEKA YA CRIV
-- Abort pending login reservations when authentication infrastructure fails.

-- 1. Allow ABORTED reservations.
ALTER TABLE public.admin_login_attempts
DROP CONSTRAINT IF EXISTS admin_login_attempts_status_check;

ALTER TABLE public.admin_login_attempts
ADD CONSTRAINT admin_login_attempts_status_check
CHECK (
    status IN (
        'PENDING',
        'FAILED',
        'SUCCEEDED',
        'EXPIRED',
        'ABORTED'
    )
);

-- 2. Abort a reservation without counting it as a failed login.
CREATE OR REPLACE FUNCTION public.abort_admin_login_attempt(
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

    -- Keep the same lock order as the other login functions.
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            'ACCOUNT:' || v_identifier_hash, 0
        )
    );

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            'SOURCE:' || v_source_hash, 0
        )
    );

    UPDATE public.admin_login_attempts
    SET status = 'ABORTED',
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

-- 3. Only the server-side service role may execute this function.
REVOKE ALL ON FUNCTION public.abort_admin_login_attempt(UUID)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.abort_admin_login_attempt(UUID)
TO service_role;
