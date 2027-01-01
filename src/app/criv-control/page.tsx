
"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { logAdminActivity } from "@/lib/admin-activity";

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
    let loginStage = "starting";

    try {
      loginStage = "sending login request";
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      });

      loginStage = "reading API response";
      const responseText = await response.text();

      let result: Record<string, unknown>;

      try {
        result = JSON.parse(responseText);
      } catch {
        throw new Error("Login service returned an invalid response.");
      }

      if (!response.ok) {
        setError(
          typeof result.error === "string"
            ? result.error
            : "Login failed. Please try again."
        );
        return;
      }

      if (
        typeof result.access_token !== "string" ||
        typeof result.refresh_token !== "string"
      ) {
        setError("Invalid login response. Please try again.");
        return;
      }

      loginStage = "establishing Supabase session";
      const { error: sessionError } =
        await supabase.auth.setSession({
          access_token: result.access_token,
          refresh_token: result.refresh_token,
        });

      if (sessionError) {
        await supabase.auth.signOut({ scope: "local" });
        setError("Could not establish your session. Please try again.");
        return;
      }

      loginStage = "recording admin activity";
      await logAdminActivity({
        action: "ADMIN_LOGIN_SUCCESS",
        entityType: "auth",
        entityLabel: "Admin login",
      });

      loginStage = "redirecting to admin";
      router.replace("/admin");
      router.refresh();
    } catch (err) {
      console.error(
        "LOGIN PROCESS ERROR AT:", loginStage,
        err instanceof Error
          ? { name: err.name, message: err.message, stack: err.stack }
          : "Unknown error"
      );
      setError("Unable to connect to the login service. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#080808] px-5 py-10 text-white">
      <div className="w-full max-w-md rounded-2xl border border-yellow-800 bg-[#111] p-8 shadow-2xl">

        <Link
          href="/"
          className="text-sm text-yellow-400 hover:underline"
        >
          ← Back to Website
        </Link>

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
