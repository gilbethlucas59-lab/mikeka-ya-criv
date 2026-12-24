
"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function AdminLoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setLoading(true);
    setError("");

    try {
      const { data, error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });

      if (loginError || !data.user) {
        setError(loginError?.message || "Login failed. Please try again.");
        return;
      }

      const { data: admin, error: adminError } = await supabase
        .from("admin_users")
        .select("user_id")
        .eq("user_id", data.user.id)
        .maybeSingle();

      if (adminError) {
        console.warn("ADMIN VERIFICATION ERROR:", {
          message: adminError.message,
          code: adminError.code,
          details: adminError.details,
          hint: adminError.hint,
        });

        await supabase.auth.signOut();

        setError(
          `Database verification failed: ${adminError.message} (Code: ${adminError.code})`
        );
        return;
      }

      if (!admin) {
        await supabase.auth.signOut();

        setError(
          "Access denied. This account is not registered as an administrator."
        );
        return;
      }

      router.replace("/admin");
      router.refresh();
    } catch (err) {
      console.error("LOGIN PROCESS ERROR:", err);

      setError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#080808] px-5 py-10 text-white">
      <div className="w-full max-w-md rounded-2xl border border-yellow-800 bg-[#111] p-8 shadow-2xl">

        <a
          href="/"
          className="text-sm text-yellow-400 hover:underline"
        >
          ← Back to Website
        </a>

        <div className="mb-8 mt-8 text-center">
          <p className="font-bold tracking-[0.3em] text-yellow-400">
            MIKEKA YA CRIV
          </p>

          <h1 className="mt-4 text-3xl font-black">
            ADMIN LOGIN
          </h1>

          <p className="mt-3 text-sm text-gray-400">
            Sign in to manage your website.
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-5">

          <div>
            <label
              htmlFor="admin-email"
              className="mb-2 block text-sm font-semibold"
            >
              Email Address
            </label>

            <input
              id="admin-email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Enter your email"
              className="w-full rounded-lg border border-gray-700 bg-black px-4 py-3 text-white outline-none focus:border-yellow-500"
            />
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="mb-2 block text-sm font-semibold"
            >
              Password
            </label>

            <input
              id="admin-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-lg border border-gray-700 bg-black px-4 py-3 text-white outline-none focus:border-yellow-500"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-900 bg-red-950 p-3 text-sm text-red-300"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-yellow-500 px-5 py-3 font-black text-black transition hover:bg-yellow-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "SIGNING IN..." : "SIGN IN"}
          </button>

        </form>

        <p className="mt-8 text-center text-xs text-gray-500">
          Authorized administrators only.
        </p>
      </div>
    </main>
  );
}
