
-- MIKEKA YA CRIV
-- Administrator access and screenshot security

-- 1. Create administrator table
CREATE TABLE IF NOT EXISTS public.admin_users (
    user_id UUID PRIMARY KEY
        REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- 2. Administrator can view their own admin record
DROP POLICY IF EXISTS "Admins can view admin accounts"
ON public.admin_users;

CREATE POLICY "Admins can view admin accounts"
ON public.admin_users
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

-- 3. Allow administrators to manage tickets
-- Preserve the existing public read policy.
DROP POLICY IF EXISTS "Admins can manage tickets"
ON public.tips;

CREATE POLICY "Admins can manage tickets"
ON public.tips
FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE user_id = (SELECT auth.uid())
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE user_id = (SELECT auth.uid())
    )
);

-- 4. Screenshot upload security
DROP POLICY IF EXISTS "Admins can upload ticket screenshots"
ON storage.objects;

CREATE POLICY "Admins can upload ticket screenshots"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'tip-screenshots'
    AND EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE user_id = (SELECT auth.uid())
    )
);

-- 5. Screenshot update security
DROP POLICY IF EXISTS "Admins can update ticket screenshots"
ON storage.objects;

CREATE POLICY "Admins can update ticket screenshots"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
    bucket_id = 'tip-screenshots'
    AND EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE user_id = (SELECT auth.uid())
    )
)
WITH CHECK (
    bucket_id = 'tip-screenshots'
    AND EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE user_id = (SELECT auth.uid())
    )
);

-- 6. Screenshot deletion security
DROP POLICY IF EXISTS "Admins can delete ticket screenshots"
ON storage.objects;

CREATE POLICY "Admins can delete ticket screenshots"
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'tip-screenshots'
    AND EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE user_id = (SELECT auth.uid())
    )
);

-- 7. Ticket lookup index
CREATE INDEX IF NOT EXISTS tips_category_date_idx
ON public.tips (category, ticket_date DESC);

