
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AdminSidebar from "@/components/admin/AdminSidebar";
import { supabase } from "@/lib/supabase";
import { logAdminActivity } from "@/lib/admin-activity";

type SiteSettings = {
  site_name: string;
  tagline: string;
  contact_email: string;
  whatsapp_url: string;
  telegram_url: string;
  instagram_url: string;
  facebook_url: string;
  announcement: string;
  admin_display_name: string;
  admin_username: string;
  admin_bio: string;
  admin_avatar_path: string | null;
  admin_profile_visible: boolean;
};

const initialSettings: SiteSettings = {
  site_name: "MIKEKA YA CRIV",
  tagline: "Free football tips. One platform.",
  contact_email: "",
  whatsapp_url: "",
  telegram_url: "",
  instagram_url: "",
  facebook_url: "",
  announcement: "",
  admin_display_name: "",
  admin_username: "",
  admin_bio: "",
  admin_avatar_path: null,
  admin_profile_visible: false,
};

export default function WebsiteSettingsPage() {
  const router = useRouter();

  const [settings, setSettings] = useState<SiteSettings>(initialSettings);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState("");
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
          contact_email: data.contact_email ?? "",
          whatsapp_url: data.whatsapp_url ?? "",
          telegram_url: data.telegram_url ?? "",
          instagram_url: data.instagram_url ?? "",
          facebook_url: data.facebook_url ?? "",
          announcement: data.announcement ?? "",
          admin_display_name: data.admin_display_name ?? "",
          admin_username: data.admin_username ?? "",
          admin_bio: data.admin_bio ?? "",
          admin_avatar_path: data.admin_avatar_path ?? null,
          admin_profile_visible: data.admin_profile_visible ?? false,
        });
      }

      setLoading(false);
    }

    loadSettings();
  }, [router]);

  function updateField(
    field: Exclude<keyof SiteSettings, "admin_profile_visible">,
    value: string
  ) {
    setSettings((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  function handleAvatarChange(file: File | null) {
    setAvatarFile(file);

    if (file) {
      setAvatarPreview(URL.createObjectURL(file));
    } else {
      setAvatarPreview("");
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

      let avatarPath = settings.admin_avatar_path;

      if (avatarFile) {
        const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

        if (!allowedTypes.includes(avatarFile.type)) {
          throw new Error("Profile picture must be JPG, PNG or WebP.");
        }

        if (avatarFile.size > 2 * 1024 * 1024) {
          throw new Error("Profile picture must be smaller than 2 MB.");
        }

        const extension =
          avatarFile.type === "image/jpeg" ? "jpg" :
          avatarFile.type === "image/png" ? "png" : "webp";

        const filePath = `admin-avatar-${Date.now()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("site-assets")
          .upload(filePath, avatarFile, {
            cacheControl: "3600",
            upsert: false,
          });

        if (uploadError) {
          throw uploadError;
        }

        avatarPath = filePath;
      }

      const { error: saveError } = await supabase
        .from("site_settings")
        .upsert(
          {
            id: true,
            ...settings,
            admin_avatar_path: avatarPath,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "id" }
        );

      if (saveError) {
        throw saveError;
      }

      await logAdminActivity({
        action: "SETTINGS_UPDATED",
        entityType: "settings",
        entityLabel: "Website settings",
      });

      setSettings((previous) => ({
        ...previous,
        admin_avatar_path: avatarPath,
      }));

      setAvatarFile(null);
      setAvatarPreview("");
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

  const avatarUrl = settings.admin_avatar_path
    ? supabase.storage.from("site-assets").getPublicUrl(
        settings.admin_avatar_path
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
        <div className="mx-auto w-full max-w-[1600px]">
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

            </section>

            <section className="rounded-xl border border-gray-800 bg-[#111] p-6">
              <div className="mb-5">
                <h2 className="text-lg font-bold">Public Admin Profile</h2>
                <p className="mt-1 text-sm text-gray-400">
                  Manage the publisher profile visitors can see on your website.
                </p>
              </div>

              <div className="mb-5 flex items-center gap-4">
                {(avatarPreview || avatarUrl) ? (
                  <img
                    src={avatarPreview || avatarUrl}
                    alt="Admin profile preview"
                    className="h-20 w-20 rounded-full border border-yellow-500 object-cover"
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-full border border-gray-700 bg-black text-2xl font-black text-yellow-500">
                    {(settings.admin_display_name || "A").charAt(0).toUpperCase()}
                  </div>
                )}

                <div>
                  <label className="mb-2 block text-sm text-gray-300">
                    Profile Picture
                  </label>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) =>
                      handleAvatarChange(e.target.files?.[0] ?? null)
                    }
                    className="w-full text-sm text-gray-400 file:mr-3 file:rounded-lg file:border-0 file:bg-yellow-500 file:px-3 file:py-2 file:font-bold file:text-black"
                  />
                  <p className="mt-2 text-xs text-gray-500">
                    JPG, PNG or WebP. Maximum size: 2 MB.
                  </p>
                </div>
              </div>

              <label className="mb-2 block text-sm text-gray-300">
                Display Name
              </label>
              <input
                value={settings.admin_display_name}
                onChange={(e) =>
                  updateField("admin_display_name", e.target.value)
                }
                className="mb-5 w-full rounded-lg border border-gray-700 bg-black p-3 text-white outline-none focus:border-yellow-500"
                placeholder="Your public display name"
              />

              <label className="mb-2 block text-sm text-gray-300">
                Username
              </label>
              <input
                value={settings.admin_username}
                onChange={(e) =>
                  updateField("admin_username", e.target.value)
                }
                className="mb-5 w-full rounded-lg border border-gray-700 bg-black p-3 text-white outline-none focus:border-yellow-500"
                placeholder="@username"
              />

              <label className="mb-2 block text-sm text-gray-300">
                Short Bio
              </label>
              <textarea
                rows={3}
                value={settings.admin_bio}
                onChange={(e) =>
                  updateField("admin_bio", e.target.value)
                }
                className="mb-5 w-full rounded-lg border border-gray-700 bg-black p-3 text-white outline-none focus:border-yellow-500"
                placeholder="Write a short description about the publisher..."
              />

              <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-gray-800 bg-black p-4">
                <input
                  type="checkbox"
                  checked={settings.admin_profile_visible}
                  onChange={(e) =>
                    setSettings((previous) => ({
                      ...previous,
                      admin_profile_visible: e.target.checked,
                    }))
                  }
                  className="h-5 w-5 accent-yellow-500"
                />
                <span>
                  <span className="block text-sm font-bold text-white">
                    Show public profile on Homepage
                  </span>
                  <span className="mt-1 block text-xs text-gray-500">
                    Turn this on when your profile is ready for visitors.
                  </span>
                </span>
              </label>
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
