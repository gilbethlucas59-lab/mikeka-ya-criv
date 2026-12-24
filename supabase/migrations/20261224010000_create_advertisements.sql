-- MIKEKA YA CRIV: Advertisements table

CREATE TABLE IF NOT EXISTS public.advertisements (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    image_path TEXT NOT NULL,
    target_url TEXT,
    placement TEXT NOT NULL DEFAULT 'homepage'
        CHECK (placement IN ('homepage', 'header', 'sidebar', 'footer')),
    starts_at TIMESTAMPTZ,
    ends_at TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT valid_advertisement_dates
        CHECK (
            starts_at IS NULL
            OR ends_at IS NULL
            OR ends_at > starts_at
        )
);

-- Enable Row Level Security
ALTER TABLE public.advertisements ENABLE ROW LEVEL SECURITY;

-- Public visitors can only view active advertisements within their dates.
DROP POLICY IF EXISTS "Public can view active advertisements"
ON public.advertisements;

CREATE POLICY "Public can view active advertisements"
ON public.advertisements
FOR SELECT
TO anon, authenticated
USING (
    is_active = TRUE
    AND (starts_at IS NULL OR starts_at <= NOW())
    AND (ends_at IS NULL OR ends_at > NOW())
);

-- Only registered admins can manage advertisements.
DROP POLICY IF EXISTS "Admins can manage advertisements"
ON public.advertisements;

CREATE POLICY "Admins can manage advertisements"
ON public.advertisements
FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE user_id = auth.uid()
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE user_id = auth.uid()
    )
);

-- Table permissions; RLS still controls which rows can be accessed.
GRANT SELECT ON TABLE public.advertisements TO anon, authenticated;

GRANT INSERT, UPDATE, DELETE
ON TABLE public.advertisements
TO authenticated;

GRANT USAGE, SELECT
ON SEQUENCE public.advertisements_id_seq
TO authenticated;

-- Create a separate public bucket for advertisement banners.
INSERT INTO storage.buckets (id, name, public)
VALUES ('ad-banners', 'ad-banners', TRUE)
ON CONFLICT (id)
DO UPDATE SET public = TRUE;

-- Public visitors can view advertisement banner files.
DROP POLICY IF EXISTS "Public can view advertisement banners"
ON storage.objects;

CREATE POLICY "Public can view advertisement banners"
ON storage.objects
FOR SELECT
TO anon, authenticated
USING (bucket_id = 'ad-banners');

-- Only admins can upload advertisement banners.
DROP POLICY IF EXISTS "Admins can upload advertisement banners"
ON storage.objects;

CREATE POLICY "Admins can upload advertisement banners"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'ad-banners'
    AND EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE user_id = auth.uid()
    )
);

-- Only admins can update advertisement banners.
DROP POLICY IF EXISTS "Admins can update advertisement banners"
ON storage.objects;

CREATE POLICY "Admins can update advertisement banners"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
    bucket_id = 'ad-banners'
    AND EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE user_id = auth.uid()
    )
)
WITH CHECK (
    bucket_id = 'ad-banners'
    AND EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE user_id = auth.uid()
    )
);

-- Only admins can delete advertisement banners.
DROP POLICY IF EXISTS "Admins can delete advertisement banners"
ON storage.objects;

CREATE POLICY "Admins can delete advertisement banners"
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'ad-banners'
    AND EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE user_id = auth.uid()
    )
);
