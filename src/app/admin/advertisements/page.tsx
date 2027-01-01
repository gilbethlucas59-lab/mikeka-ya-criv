
"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { logAdminActivity } from "@/lib/admin-activity";
import AdminSidebar from "@/components/admin/AdminSidebar";

type Placement = "homepage" | "header" | "sidebar" | "footer";

type Advertisement = {
  id: number;
  title: string;
  description: string | null;
  image_path: string;
  target_url: string | null;
  placement: Placement;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

const placements: { value: Placement; label: string }[] = [
  { value: "homepage", label: "Homepage" },
  { value: "header", label: "Header" },
  { value: "sidebar", label: "Sidebar" },
  { value: "footer", label: "Footer" },
];

function toLocalInput(value: string | null) {
  if (!value) return "";

  const date = new Date(value);

  const offset = date.getTimezoneOffset();
  const localDate = new Date(date.getTime() - offset * 60_000);

  return localDate.toISOString().slice(0, 16);
}

function getPublicImage(path: string) {
  return supabase.storage
    .from("ad-banners")
    .getPublicUrl(path).data.publicUrl;
}

export default function AdvertisementsPage() {
  const router = useRouter();

  const [ads, setAds] = useState<Advertisement[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [targetUrl, setTargetUrl] = useState("");
  const [placement, setPlacement] = useState<Placement>("homepage");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const [isActive, setIsActive] = useState(false);
  const [image, setImage] = useState<File | null>(null);
  const [currentImagePath, setCurrentImagePath] = useState("");

  const loadAds = useCallback(async () => {
    const { data: userData, error: userError } =
      await supabase.auth.getUser();

    if (userError || !userData.user) {
      router.replace("/admin/login");
      return;
    }

    const { data: admin, error: adminError } = await supabase
      .from("admin_users")
      .select("user_id")
      .eq("user_id", userData.user.id)
      .maybeSingle();

    if (adminError || !admin) {
      await supabase.auth.signOut();
      router.replace("/admin/login");
      return;
    }

    const { data, error } = await supabase
      .from("advertisements")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });

    if (error) {
      setMessage("Failed to load advertisements: " + error.message);
    } else {
      setAds((data ?? []) as Advertisement[]);
    }

    setLoading(false);
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAds();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadAds]);

  function resetForm() {
    setTitle("");
    setDescription("");
    setTargetUrl("");
    setPlacement("homepage");
    setStartsAt("");
    setEndsAt("");
    setSortOrder("0");
    setIsActive(false);
    setImage(null);
    setCurrentImagePath("");
    setEditingId(null);
    setShowForm(false);
  }

  function openNewForm() {
    resetForm();
    setMessage("");
    setShowForm(true);
  }

  function openEditForm(ad: Advertisement) {
    setEditingId(ad.id);
    setTitle(ad.title);
    setDescription(ad.description ?? "");
    setTargetUrl(ad.target_url ?? "");
    setPlacement(ad.placement);
    setStartsAt(toLocalInput(ad.starts_at));
    setEndsAt(toLocalInput(ad.ends_at));
    setSortOrder(String(ad.sort_order));
    setIsActive(ad.is_active);
    setCurrentImagePath(ad.image_path);
    setImage(null);
    setMessage("");
    setShowForm(true);
  }

  async function saveAdvertisement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (!title.trim()) {
      setMessage("Advertisement title is required.");
      return;
    }

    if (!editingId && !image) {
      setMessage("Please upload an advertisement banner.");
      return;
    }

    if (image) {
      const extension = image.name.split(".").pop()?.toLowerCase();

      if (
        !extension ||
        !["jpg", "jpeg", "png", "webp"].includes(extension)
      ) {
        setMessage("Use JPG, PNG or WEBP images only.");
        return;
      }

      if (image.size > 5 * 1024 * 1024) {
        setMessage("Banner image must not exceed 5 MB.");
        return;
      }
    }

    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
      setMessage("End date must be later than start date.");
      return;
    }

    if (targetUrl.trim()) {
      try {
        const url = new URL(targetUrl.trim());

        if (!["http:", "https:"].includes(url.protocol)) {
          setMessage("Use a valid HTTP or HTTPS advertisement link.");
          return;
        }
      } catch {
        setMessage("Enter a valid advertisement URL.");
        return;
      }
    }

    const order = Number(sortOrder);

    if (!Number.isInteger(order) || order < 0) {
      setMessage("Sort order must be a non-negative whole number.");
      return;
    }

    setSaving(true);

    let uploadedPath: string | null = null;

    try {
      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError || !userData.user) {
        router.replace("/admin/login");
        return;
      }

      const { data: admin, error: adminError } = await supabase
        .from("admin_users")
        .select("user_id")
        .eq("user_id", userData.user.id)
        .maybeSingle();

      if (adminError || !admin) {
        setMessage("Admin verification failed.");
        return;
      }

      if (image) {
        const extension = image.name.split(".").pop()?.toLowerCase();

        if (!extension) {
          setMessage("Invalid image file.");
          return;
        }

        uploadedPath =
          `banners/${Date.now()}-${crypto.randomUUID()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("ad-banners")
          .upload(uploadedPath, image, {
            upsert: false,
            contentType: image.type,
          });

        if (uploadError) {
          uploadedPath = null;
          setMessage("Banner upload failed: " + uploadError.message);
          return;
        }
      }

      const imagePath = uploadedPath ?? currentImagePath;

      const values = {
        title: title.trim(),
        description: description.trim() || null,
        image_path: imagePath,
        target_url: targetUrl.trim() || null,
        placement,
        starts_at: startsAt
          ? new Date(startsAt).toISOString()
          : null,
        ends_at: endsAt
          ? new Date(endsAt).toISOString()
          : null,
        sort_order: order,
        is_active: isActive,
        updated_at: new Date().toISOString(),
      };

      if (editingId !== null) {
        const { error } = await supabase
          .from("advertisements")
          .update(values)
          .eq("id", editingId);

        if (error) {
          if (uploadedPath) {
            await supabase.storage
              .from("ad-banners")
              .remove([uploadedPath]);
            uploadedPath = null;
          }

          setMessage("Update failed: " + error.message);
          return;
        }

        if (uploadedPath && currentImagePath) {
          const { error: removeError } = await supabase.storage
            .from("ad-banners")
            .remove([currentImagePath]);

          if (removeError) {
            setMessage(
              "Advertisement updated, but old banner could not be deleted: " +
                removeError.message
            );
          }
        }

        await logAdminActivity({
          action: "ADVERTISEMENT_UPDATED",
          entityType: "advertisement",
          entityId: editingId,
          entityLabel: title.trim(),
          metadata: {
            placement,
            is_active: isActive,
          },
        });

        setMessage("Advertisement updated successfully!");
      } else {
        const { data: createdAd, error } = await supabase
          .from("advertisements")
          .insert(values)
          .select("id")
          .single();

        if (error) {
          if (uploadedPath) {
            await supabase.storage
              .from("ad-banners")
              .remove([uploadedPath]);
            uploadedPath = null;
          }

          setMessage("Advertisement creation failed: " + error.message);
          return;
        }

        await logAdminActivity({
          action: "ADVERTISEMENT_CREATED",
          entityType: "advertisement",
          entityId: createdAd.id,
          entityLabel: title.trim(),
          metadata: {
            placement,
            is_active: isActive,
          },
        });

        setMessage("Advertisement created successfully!");
      }

      resetForm();
      setLoading(true);
      await loadAds();
    } catch (error) {
      console.error("ADVERTISEMENT ERROR:", error);

      setMessage(
        error instanceof Error
          ? error.message
          : "An unexpected error occurred."
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleAdvertisement(ad: Advertisement) {
    setBusyId(ad.id);
    setMessage("");

    const { error } = await supabase
      .from("advertisements")
      .update({
        is_active: !ad.is_active,
        updated_at: new Date().toISOString(),
      })
      .eq("id", ad.id);

    if (error) {
      setMessage("Status update failed: " + error.message);
    } else {
      await logAdminActivity({
        action: ad.is_active
          ? "ADVERTISEMENT_DEACTIVATED"
          : "ADVERTISEMENT_ACTIVATED",
        entityType: "advertisement",
        entityId: ad.id,
        entityLabel: ad.title,
        metadata: {
          is_active: !ad.is_active,
          placement: ad.placement,
        },
      });

      setAds((current) =>
        current.map((item) =>
          item.id === ad.id
            ? { ...item, is_active: !item.is_active }
            : item
        )
      );

      setMessage(
        ad.is_active
          ? "Advertisement deactivated."
          : "Advertisement activated."
      );
    }

    setBusyId(null);
  }

  async function deleteAdvertisement(ad: Advertisement) {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${ad.title}"?`
    );

    if (!confirmed) return;

    setBusyId(ad.id);
    setMessage("");

    const { error } = await supabase
      .from("advertisements")
      .delete()
      .eq("id", ad.id);

    if (error) {
      setMessage("Delete failed: " + error.message);
      setBusyId(null);
      return;
    }

    await logAdminActivity({
      action: "ADVERTISEMENT_DELETED",
      entityType: "advertisement",
      entityId: ad.id,
      entityLabel: ad.title,
      metadata: {
        placement: ad.placement,
        is_active: ad.is_active,
      },
    });

    const { error: storageError } = await supabase.storage
      .from("ad-banners")
      .remove([ad.image_path]);

    setAds((current) =>
      current.filter((item) => item.id !== ad.id)
    );

    setMessage(
      storageError
        ? "Advertisement deleted, but its banner could not be deleted: " +
            storageError.message
        : "Advertisement and banner deleted successfully."
    );

    setBusyId(null);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#080808] text-white">
        <AdminSidebar />
        <main className="flex min-h-screen items-center justify-center pt-20 lg:ml-72 lg:pt-0">
          Loading advertisements...
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#080808] text-white">
      <AdminSidebar />

      <main className="min-h-screen px-4 py-10 pt-20 lg:ml-72 lg:px-10 lg:pt-10">
        <div className="mx-auto w-full max-w-[1600px]">

          <button
            onClick={() => router.push("/admin")}
            className="mb-6 text-sm text-yellow-400 hover:underline"
          >
            ← Admin Dashboard
          </button>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-black text-yellow-400">
                ADVERTISEMENTS
              </h1>
              <p className="mt-2 text-sm text-gray-400">
                Create and manage website advertisements and banners.
              </p>
            </div>

            <button
              onClick={openNewForm}
              className="rounded-lg bg-yellow-400 px-5 py-3 font-bold text-black hover:bg-yellow-300"
            >
              + ADD ADVERTISEMENT
            </button>
          </div>

          {message && (
            <p className="mt-5 rounded-lg border border-gray-700 bg-[#111] p-3 text-sm text-yellow-300">
              {message}
            </p>
          )}

          <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-gray-800 bg-[#111] p-5">
              <p className="text-sm text-gray-400">Total Advertisements</p>
              <p className="mt-2 text-3xl font-black text-white">
                {ads.length}
              </p>
            </div>

            <div className="rounded-xl border border-gray-800 bg-[#111] p-5">
              <p className="text-sm text-gray-400">Active</p>
              <p className="mt-2 text-3xl font-black text-green-400">
                {ads.filter((ad) => ad.is_active).length}
              </p>
            </div>

            <div className="rounded-xl border border-gray-800 bg-[#111] p-5">
              <p className="text-sm text-gray-400">Inactive</p>
              <p className="mt-2 text-3xl font-black text-gray-400">
                {ads.filter((ad) => !ad.is_active).length}
              </p>
            </div>
          </div>

          {showForm && (
            <section className="mt-8 rounded-2xl border border-yellow-700 bg-[#111] p-5 sm:p-7">
              <div className="mb-6 flex items-center justify-between gap-3">
                <h2 className="text-xl font-black text-yellow-400">
                  {editingId !== null
                    ? "EDIT ADVERTISEMENT"
                    : "CREATE ADVERTISEMENT"}
                </h2>

                <button
                  type="button"
                  onClick={resetForm}
                  disabled={saving}
                  className="text-xl text-gray-400 hover:text-white"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={saveAdvertisement} className="space-y-5">

                <div>
                  <label className="mb-2 block text-sm">
                    Advertisement Title
                  </label>
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Enter advertisement title"
                    className="w-full rounded-lg border border-gray-700 bg-black p-3 text-white"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm">
                    Description
                  </label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={3}
                    placeholder="Advertisement description (optional)"
                    className="w-full rounded-lg border border-gray-700 bg-black p-3 text-white"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm">
                    Advertisement Banner
                  </label>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    required={editingId === null}
                    onChange={(e) =>
                      setImage(e.target.files?.[0] ?? null)
                    }
                    className="w-full rounded-lg border border-gray-700 bg-black p-3 text-sm"
                  />
                  <p className="mt-1 text-xs text-gray-500">
                    JPG, PNG or WEBP. Maximum 5 MB.
                    {editingId !== null &&
                      " Leave empty to keep the existing banner."}
                  </p>

                  {currentImagePath && (
                    <img
                      src={getPublicImage(currentImagePath)}
                      alt="Current advertisement banner"
                      className="mt-4 max-h-48 rounded-lg border border-gray-700 object-contain"
                    />
                  )}
                </div>

                <div>
                  <label className="mb-2 block text-sm">
                    Advertisement Link
                  </label>
                  <input
                    type="url"
                    value={targetUrl}
                    onChange={(e) => setTargetUrl(e.target.value)}
                    placeholder="https://example.com"
                    className="w-full rounded-lg border border-gray-700 bg-black p-3 text-white"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm">
                      Placement
                    </label>
                    <select
                      value={placement}
                      onChange={(e) =>
                        setPlacement(e.target.value as Placement)
                      }
                      className="w-full rounded-lg border border-gray-700 bg-black p-3 text-white"
                    >
                      {placements.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm">
                      Display Order
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={sortOrder}
                      onChange={(e) => setSortOrder(e.target.value)}
                      className="w-full rounded-lg border border-gray-700 bg-black p-3 text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm">
                      Start Date (optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={startsAt}
                      onChange={(e) => setStartsAt(e.target.value)}
                      className="w-full rounded-lg border border-gray-700 bg-black p-3 text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm">
                      End Date (optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={endsAt}
                      onChange={(e) => setEndsAt(e.target.value)}
                      className="w-full rounded-lg border border-gray-700 bg-black p-3 text-white"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 accent-yellow-400"
                  />
                  Activate advertisement
                </label>

                <div className="flex flex-wrap gap-3 border-t border-gray-800 pt-5">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 rounded-lg bg-yellow-400 px-5 py-3 font-bold text-black hover:bg-yellow-300 disabled:opacity-50"
                  >
                    {saving
                      ? "SAVING..."
                      : editingId !== null
                        ? "SAVE CHANGES"
                        : "CREATE ADVERTISEMENT"}
                  </button>

                  <button
                    type="button"
                    onClick={resetForm}
                    disabled={saving}
                    className="rounded-lg border border-gray-700 px-5 py-3 text-gray-300"
                  >
                    CANCEL
                  </button>
                </div>
              </form>
            </section>
          )}

          <section className="mt-9">
            <h2 className="mb-5 text-xl font-bold text-white">
              All Advertisements ({ads.length})
            </h2>

            <div className="space-y-5">
              {ads.map((ad) => (
                <article
                  key={ad.id}
                  className="overflow-hidden rounded-xl border border-gray-800 bg-[#111]"
                >
                  <div className="grid grid-cols-1 gap-5 p-5 md:grid-cols-[220px_1fr]">

                    <div>
                      <img
                        src={getPublicImage(ad.image_path)}
                        alt={ad.title}
                        className="h-40 w-full rounded-lg border border-gray-800 bg-black object-contain"
                      />
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="break-words text-xl font-bold">
                            {ad.title}
                          </h3>
                          <p className="mt-1 text-sm text-yellow-400">
                            {ad.placement.toUpperCase()}
                          </p>
                        </div>

                        <span
                          className={`rounded-full px-3 py-2 text-xs font-bold ${
                            ad.is_active
                              ? "bg-green-900/40 text-green-400"
                              : "bg-gray-800 text-gray-400"
                          }`}
                        >
                          {ad.is_active ? "ACTIVE" : "INACTIVE"}
                        </span>
                      </div>

                      {ad.description && (
                        <p className="mt-3 text-sm text-gray-400">
                          {ad.description}
                        </p>
                      )}

                      {ad.target_url && (
                        <p className="mt-3 break-all text-sm text-blue-400">
                          {ad.target_url}
                        </p>
                      )}

                      <p className="mt-3 text-xs text-gray-500">
                        Display order: {ad.sort_order}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        Starts:{" "}
                        {ad.starts_at
                          ? new Date(ad.starts_at).toLocaleString()
                          : "Immediately"}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        Ends:{" "}
                        {ad.ends_at
                          ? new Date(ad.ends_at).toLocaleString()
                          : "No end date"}
                      </p>

                      <div className="mt-5 flex flex-wrap gap-3 border-t border-gray-800 pt-4">
                        <button
                          disabled={busyId === ad.id}
                          onClick={() => openEditForm(ad)}
                          className="rounded-lg border border-blue-700 px-4 py-2 text-sm text-blue-400 disabled:opacity-50"
                        >
                          Edit
                        </button>

                        <button
                          disabled={busyId === ad.id}
                          onClick={() => toggleAdvertisement(ad)}
                          className="rounded-lg border border-yellow-700 px-4 py-2 text-sm text-yellow-400 disabled:opacity-50"
                        >
                          {ad.is_active ? "Deactivate" : "Activate"}
                        </button>

                        <button
                          disabled={busyId === ad.id}
                          onClick={() => deleteAdvertisement(ad)}
                          className="rounded-lg border border-red-800 px-4 py-2 text-sm text-red-400 disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}

              {ads.length === 0 && (
                <div className="rounded-xl border border-gray-800 bg-[#111] p-10 text-center text-gray-400">
                  No advertisements found. Click Add Advertisement to create your first banner.
                </div>
              )}
            </div>
          </section>

        </div>
      </main>
    </div>
  );
}
