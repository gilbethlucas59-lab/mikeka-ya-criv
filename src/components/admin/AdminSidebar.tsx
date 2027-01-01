
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { logAdminActivity } from "@/lib/admin-activity";

const navigation = [
  {
    label: "MAIN MENU",
    items: [
      { name: "Dashboard", href: "/admin", icon: "▦" },
      { name: "Add New Tip", href: "/admin/tips/new", icon: "+" },
      { name: "Manage Tips", href: "/admin/tips", icon: "▤" },
      { name: "Tips History", href: "/admin/history", icon: "◷" },
    ],
  },
  {
    label: "MANAGEMENT",
    items: [
      {
        name: "Betting Learning Center",
        href: "/admin/learning",
        icon: "🎓",
      },
      {
        name: "Advertisements",
        href: "/admin/advertisements",
        icon: "◈",
      },
      {
        name: "Visitor Analytics",
        href: "/admin/analytics",
        icon: "▥",
      },
      {
        name: "Activity Logs",
        href: "/admin/activity-logs",
        icon: "◷",
      },
      {
        name: "Website Settings",
        href: "/admin/settings",
        icon: "⚙",
      },
    ],
  },
];

export default function AdminSidebar() {
  const pathname = usePathname();
  const router = useRouter();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [publicProfile, setPublicProfile] = useState<{
    displayName: string;
    username: string;
    avatarUrl: string;
  } | null>(null);

  useEffect(() => {
    async function loadPublicProfile() {
      const { data, error } = await supabase
        .from("site_settings")
        .select("admin_display_name, admin_username, admin_avatar_path, admin_profile_visible")
        .eq("id", true)
        .maybeSingle();

      if (error || !data || !data.admin_profile_visible) {
        setPublicProfile(null);
        return;
      }

      const avatarUrl = data.admin_avatar_path
        ? supabase.storage
            .from("site-assets")
            .getPublicUrl(data.admin_avatar_path).data.publicUrl
        : "";

      setPublicProfile({
        displayName: data.admin_display_name || "Admin",
        username: data.admin_username || "",
        avatarUrl,
      });
    }

    loadPublicProfile();
  }, []);

  async function handleLogout() {
    setLoggingOut(true);

    await logAdminActivity({
      action: "ADMIN_LOGOUT",
      entityType: "auth",
      entityLabel: "Admin logout",
    });

    await supabase.auth.signOut();

    router.replace("/admin/login");
    router.refresh();
  }

  return (
    <>
      {/* MOBILE MENU BUTTON */}
      <button
        onClick={() => setMobileOpen(!mobileOpen)}
        className="fixed left-4 top-4 z-[60] rounded-lg border border-gray-700 bg-[#111] px-4 py-3 text-xl text-yellow-400 lg:hidden"
        aria-label="Toggle navigation"
      >
        {mobileOpen ? "✕" : "☰"}
      </button>

      {/* MOBILE BACKGROUND OVERLAY */}
      {mobileOpen && (
        <button
          className="fixed inset-0 z-40 bg-black/70 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        />
      )}

      {/* SIDEBAR */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-gray-800 bg-[#0d0d0d] transition-transform duration-300 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0`}
      >
        {/* BRAND */}
        <div className="border-b border-gray-800 px-6 py-7">
          <p className="text-xl font-black tracking-wider text-yellow-400">
            MIKEKA YA CRIV
          </p>

          <p className="mt-2 text-xs tracking-widest text-gray-500">
            ADMINISTRATION PANEL
          </p>
        </div>

        {/* PUBLIC ADMIN PROFILE */}
        {publicProfile && (
          <div className="border-b border-gray-800 px-5 py-5">
            <div className="flex items-center gap-3">
              {publicProfile.avatarUrl ? (
                <img
                  src={publicProfile.avatarUrl}
                  alt={publicProfile.displayName}
                  className="h-12 w-12 rounded-full border-2 border-yellow-500/50 object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-yellow-500/50 bg-yellow-500/10 text-lg font-black text-yellow-400">
                  {publicProfile.displayName.charAt(0).toUpperCase()}
                </div>
              )}

              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">
                  {publicProfile.displayName}
                </p>
                {publicProfile.username && (
                  <p className="mt-1 truncate text-xs text-gray-400">
                    {publicProfile.username}
                  </p>
                )}
                <p className="mt-1 text-[10px] font-bold tracking-wider text-yellow-500">
                  PUBLIC ADMIN
                </p>
              </div>
            </div>
          </div>
        )}

        {/* NAVIGATION */}
        <nav className="flex-1 space-y-8 overflow-y-auto px-4 py-7">
          {navigation.map((group) => (
            <div key={group.label}>
              <p className="mb-3 px-3 text-xs font-bold tracking-widest text-gray-500">
                {group.label}
              </p>

              <div className="space-y-2">
                {group.items.map((item) => {
                  const active =
                    pathname === item.href ||
                    (item.href !== "/admin" &&
                      pathname.startsWith(item.href + "/"));

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-semibold transition ${
                        active
                          ? "border border-yellow-800 bg-yellow-400/10 text-yellow-400"
                          : "text-gray-400 hover:bg-gray-900 hover:text-white"
                      }`}
                    >
                      <span className="w-5 text-center text-lg">
                        {item.icon}
                      </span>

                      {item.name}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* BOTTOM MENU */}
        <div className="border-t border-gray-800 p-4">
          <Link
            href="/"
            target="_blank"
            className="mb-3 flex items-center gap-3 rounded-lg px-4 py-3 text-sm text-gray-400 hover:bg-gray-900 hover:text-white"
          >
            <span>↗</span>
            View Website
          </Link>

          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-bold text-red-400 hover:bg-red-950 disabled:opacity-50"
          >
            <span>⇥</span>

            {loggingOut ? "Logging out..." : "Logout"}
          </button>
        </div>
      </aside>
    </>
  );
}
