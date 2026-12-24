INSERT INTO public.admin_users (user_id)
SELECT id
FROM auth.users
WHERE email = 'gilbethlucas59@gmail.com'
ON CONFLICT (user_id) DO NOTHING;
