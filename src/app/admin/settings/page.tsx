
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AdminSidebar from "@/components/admin/AdminSidebar";
import { supabase } from "@/lib/supabase";

type SiteSettings = {
  site_name: string;
  tagline: string;
  logo_path: string | null;
  contact_email: string;
  whatsapp_url: string;
  telegram_url: string;
  instagram_url: string;
  facebook_url: string;
  announcement: string;
};

const initialSettings: SiteSettings = {
  site_name: "MIKEKA YA CRIV",
  tagline: "Free football tips. One platform.",
  logo_path: null,
  contact_email: "",
  whatsapp_url: "",
  telegram_url: "",
  instagram_url: "",
  facebook_url: "",
  announcement: "",
};

export default function WebsiteSettingsPage() {
  const router = useRouter();

  const [settings, setSettings] = useState<SiteSettings>(initialSettings);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadSettings() {
      const { data: authData } = await supabase.auth.getUser();

      if (!authData.user) {
        router.replace("/admin/login");
        return;
      }

      const { data: admin, error: adminError } = await supabase
        .from("admin_users")
        .select("user_id")
        .eq("user_id", authData.user.id)
        .maybeSingle();

      if (adminError || !admin) {
        router.replace("/admin/login");
        return;
      }

      const { data, error: settingsError } = await supabase
        .from("site_settings")
        .select("*")
        .eq("id", true)
        .maybeSingle();

      if (settingsError) {
        setError(settingsError.message);
      } else if (data) {
        setSettings({
          site_name: data.site_name ?? "",
          tagline: data.tagline ?? "",
          logo_path: data.logo_path ?? null,
          contact_email: data.contact_email ?? "",
          whatsapp_url: data.whatsapp_url ?? "",
          telegram_url: data.telegram_url ?? "",
          instagram_url: data.instagram_url ?? "",
          facebook_url: data.facebook_url ?? "",
          announcement: data.announcement ?? "",
        });
      }

      setLoading(false);
    }

    loadSettings();
  }, [router]);

  function updateField(
    field: keyof SiteSettings,
    value: string
  ) {
    setSettings((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  function handleLogoChange(file: File | null) {
    setLogoFile(file);

    if (file) {
      setLogoPreview(URL.createObjectURL(file));
    } else {
      setLogoPreview("");
    }
  }

  async function saveSettings() {
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const { data: authData } = await supabase.auth.getUser();

      if (!authData.user) {
        router.replace("/admin/login");
        return;
      }

      const { data: admin, error: adminError } = await supabase
        .from("admin_users")
        .select("user_id")
        .eq("user_id", authData.user.id)
        .maybeSingle();

      if (adminError || !admin) {
        throw new Error("You are not authorized to change settings.");
      }

      let logoPath = settings.logo_path;

      if (logoFile) {
        if (!logoFile.type.startsWith("image/")) {
          throw new Error("Please select a valid image.");
        }

        if (logoFile.size > 3 * 1024 * 1024) {
          throw new Error("Logo must be smaller than 3 MB.");
        }

        const extension =
          logoFile.name.split(".").pop()?.toLowerCase() || "png";

        const filePath = `logo-${Date.now()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("site-assets")
          .upload(filePath, logoFile, {
            cacheControl: "3600",
            upsert: false,
          });

        if (uploadError) {
          throw uploadError;
        }

        logoPath = filePath;
      }

      const { error: saveError } = await supabase
        .from("site_settings")
        .upsert(
          {
            id: true,
            ...settings,
            logo_path: logoPath,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "id" }
        );

      if (saveError) {
        throw saveError;
      }

      setSettings((previous) => ({
        ...previous,
        logo_path: logoPath,
      }));

      setLogoFile(null);
      setLogoPreview("");
      setMessage("Website settings saved successfully!");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while saving."
      );
    } finally {
      setSaving(false);
    }
  }

  const logoUrl = settings.logo_path
    ? supabase.storage.from("site-assets").getPublicUrl(
        settings.logo_path
      ).data.publicUrl
    : "";

  if (loading) {
    return (
      <div className="min-h-screen bg-[#080808] text-white flex items-center justify-center">
        Loading website settings...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#080808] text-white">
      <AdminSidebar />

      <main className="min-h-screen px-4 py-8 pt-20 lg:ml-72 lg:px-10 lg:pt-10">
        <div className="mx-auto max-w-5xl">
          <div className="mb-8">
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-yellow-500">
              Website Configuration
            </p>
            <h1 className="mt-2 text-3xl font-black">
              Website Settings
            </h1>
            <p className="mt-2 text-sm text-gray-400">
              Manage your website identity and contact information.
            </p>
          </div>

          {message && (
            <div className="mb-5 rounded-lg border border-green-800 bg-green-950/40 p-4 text-sm text-green-400">
              {message}
            </div>
          )}

          {error && (
            <div className="mb-5 rounded-lg border border-red-800 bg-red-950/40 p-4 text-sm text-red-400">
              {error}
            </div>
          )}

          <div className="space-y-6">
            <section className="rounded-xl border border-gray-800 bg-[#111] p-6">
              <h2 className="mb-5 text-lg font-bold">
                Website Identity
              </h2>

              <label className="mb-2 block text-sm text-gray-300">
                Website Name
              </label>
              <input
                value={settings.site_name}
                onChange={(e) =>
                  updateField("site_name", e.target.value)
                }
                className="mb-5 w-full rounded-lg border border-gray-700 bg-black p-3 text-white outline-none focus:border-yellow-500"
                placeholder="MIKEKA YA CRIV"
              />

              <label className="mb-2 block text-sm text-gray-300">
                Website Tagline
              </label>
              <input
                value={settings.tagline}
                onChange={(e) =>
                  updateField("tagline", e.target.value)
                }
                className="mb-5 w-full rounded-lg border border-gray-700 bg-black p-3 text-white outline-none focus:border-yellow-500"
                placeholder="Your website tagline"
              />

              <label className="mb-3 block text-sm text-gray-300">
                Website Logo
              </label>

              {(logoPreview || logoUrl) && (
                <div className="mb-4">
                  <img
                    src={logoPreview || logoUrl}
                    alt="Website logo preview"
                    className="h-24 w-24 rounded-lg border border-gray-700 bg-black object-contain p-2"
                  />
                </div>
              )}

              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={(e) =>
                  handleLogoChange(e.target.files?.[0] ?? null)
                }
                className="w-full text-sm text-gray-400 file:mr-4 file:rounded-lg file:border-0 file:bg-yellow-500 file:px-4 file:py-2 file:font-bold file:text-black"
              />
              <p className="mt-2 text-xs text-gray-500">
                Maximum logo size: 3 MB.
              </p>
            </section>

            <section className="rounded-xl border border-gray-800 bg-[#111] p-6">
              <h2 className="mb-5 text-lg font-bold">
                Contact Information
              </h2>

              <label className="mb-2 block text-sm text-gray-300">
                Contact Email
              </label>
              <input
                type="email"
                value={settings.contact_email}
                onChange={(e) =>
                  updateField("contact_email", e.target.value)
                }
                className="mb-5 w-full rounded-lg border border-gray-700 bg-black p-3 text-white outline-none focus:border-yellow-500"
                placeholder="contact@example.com"
              />

              {([
                ["whatsapp_url", "WhatsApp URL"],
                ["telegram_url", "Telegram URL"],
                ["instagram_url", "Instagram URL"],
                ["facebook_url", "Facebook URL"],
              ] as const).map(([field, label]) => (
                <div key={field}>
                  <label className="mb-2 block text-sm text-gray-300">
                    {label}
                  </label>
                  <input
                    type="url"
                    value={settings[field] ?? ""}
                    onChange={(e) =>
                      updateField(field, e.target.value)
                    }
                    className="mb-5 w-full rounded-lg border border-gray-700 bg-black p-3 text-white outline-none focus:border-yellow-500"
                    placeholder="https://..."
                  />
                </div>
              ))}
            </section>

            <section className="rounded-xl border border-gray-800 bg-[#111] p-6">
              <h2 className="mb-5 text-lg font-bold">
                Website Announcement
              </h2>

              <textarea
                rows={4}
                value={settings.announcement}
                onChange={(e) =>
                  updateField("announcement", e.target.value)
                }
                className="w-full rounded-lg border border-gray-700 bg-black p-3 text-white outline-none focus:border-yellow-500"
                placeholder="Write an announcement for your visitors..."
              />
            </section>

            <button
              onClick={saveSettings}
              disabled={saving}
              className="w-full rounded-lg bg-yellow-500 px-6 py-4 font-black text-black transition hover:bg-yellow-400 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {saving ? "SAVING..." : "SAVE WEBSITE SETTINGS"}
            </button>
          </div>

          <p className="mt-8 text-xs text-gray-600">
            MIKEKA YA CRIV Admin Panel · Website Configuration
          </p>
        </div>
      </main>
    </div>
  );
}
