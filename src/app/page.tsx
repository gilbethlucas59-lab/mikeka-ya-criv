
import Link from "next/link";
import { connection } from "next/server";
import { supabase } from "@/lib/supabase";
import { getTanzaniaToday } from "@/lib/tips";
import LatestTips from "@/components/LatestTips";
import type { LatestTip } from "@/components/LatestTips";
import HeroSlideshow from "@/components/HeroSlideshow";

export const instant = false;

const categories = [
  {
    title: "FREE ODDS",
    subtitle: "Daily free betting tips from Afropari.",
    company: "AFROPARI",
    oddsLabel: "ALL ODDS",
    oddsDescription: "No odds restriction",
    icon: "🔥",
    href: "/free-odds",
    color: "gold",
  },
  {
    title: "ROLLOVER",
    subtitle: "Monthly rollover challenge from Afropari.",
    company: "AFROPARI",
    oddsLabel: "ROLLOVER",
    oddsDescription: "Day 1 to end of month",
    icon: "📅",
    href: "/rollover",
    color: "gold",
  },
  {
    title: "DAILY TIPS",
    subtitle: "Daily betting tickets with total odds below 10.00.",
    company: "1WIN",
    oddsLabel: "10.00− ODDS",
    oddsDescription: "Total odds below 10.00",
    icon: "🎯",
    href: "/daily-tips",
    color: "blue",
  },
  {
    title: "MIKEKA",
    subtitle:
      "High-odds accumulator tickets with total odds of 10.00 and above.",
    company: "1WIN",
    oddsLabel: "10.00+ ODDS",
    oddsDescription: "Total odds 10.00 and above",
    icon: "🎟️",
    href: "/mikeka",
    color: "blue",
  },
];

type Advertisement = {
  id: number;
  title: string;
  description: string | null;
  image_path: string;
  target_url: string | null;
  placement: string;
};

type LearningTutorial = {
  id: number;
  title: string;
  slug: string;
  platform: string;
  category: string;
  description: string | null;
  cover_image_path: string | null;
};

type SiteSettings = {
  site_name: string;
  tagline: string | null;
  contact_email: string | null;
  whatsapp_url: string | null;
  telegram_url: string | null;
  instagram_url: string | null;
  facebook_url: string | null;
  announcement: string | null;
  admin_display_name: string | null;
  admin_username: string | null;
  admin_bio: string | null;
  admin_avatar_path: string | null;
  admin_profile_visible: boolean;
};

const defaultSettings: SiteSettings = {
  site_name: "MIKEKA YA CRIV",
  tagline: "Free football tips. One platform.",
  contact_email: null,
  whatsapp_url: null,
  telegram_url: null,
  instagram_url: null,
  facebook_url: null,
  announcement: null,
  admin_display_name: null,
  admin_username: null,
  admin_bio: null,
  admin_avatar_path: null,
  admin_profile_visible: false,
};

async function getSiteSettings(): Promise<SiteSettings> {
  const { data, error } = await supabase
    .from("site_settings")
    .select(
      "site_name, tagline, contact_email, whatsapp_url, telegram_url, instagram_url, facebook_url, announcement, admin_display_name, admin_username, admin_bio, admin_avatar_path, admin_profile_visible"
    )
    .eq("id", true)
    .maybeSingle();

  if (error) {
    console.error("SITE SETTINGS ERROR:", error.message);
    return defaultSettings;
  }

  return data
    ? ({ ...defaultSettings, ...data } as SiteSettings)
    : defaultSettings;
}

async function getHomepageAdvertisements(): Promise<Advertisement[]> {
  const { data, error } = await supabase
    .from("advertisements")
    .select(
      "id, title, description, image_path, target_url, placement"
    )
    .eq("is_active", true)
    .eq("placement", "homepage")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) {
    console.error("HOMEPAGE ADVERTISEMENT ERROR:", error.message);
    return [];
  }

  return (data ?? []) as Advertisement[];
}

async function getHomepageLearningTutorials(): Promise<LearningTutorial[]> {
  const { data, error } = await supabase
    .from("learning_tutorials")
    .select(
      "id, title, slug, platform, category, description, cover_image_path"
    )
    .eq("is_published", true)
    .order("created_at", { ascending: false })
    .limit(6);

  if (error) {
    console.error("LEARNING TUTORIALS ERROR:", error.message);
    return [];
  }

  return (data ?? []) as LearningTutorial[];
}

// Only today's published tips appear on the homepage.
async function getLatestTips(): Promise<LatestTip[]> {
  const today = getTanzaniaToday();

  const { data, error } = await supabase
    .from("tips")
    .select(
      "id, title, category, bookmaker, booking_code, total_odds, match_count, screenshot_path, ticket_date, status"
    )
    .eq("is_published", true)
    .eq("ticket_date", today)
    .order("created_at", { ascending: false })
    .limit(6);

  if (error) {
    console.error("LATEST TIPS ERROR:", error.message);
    return [];
  }

  return (data ?? []).map((tip) => ({
    id: tip.id,
    title: tip.title,
    category: tip.category,
    bookmaker: tip.bookmaker,
    booking_code: tip.booking_code,
    total_odds:
      tip.total_odds === null ? null : Number(tip.total_odds),
    match_count: tip.match_count,
    screenshot_url: tip.screenshot_path
      ? supabase.storage
          .from("tip-screenshots")
          .getPublicUrl(tip.screenshot_path).data.publicUrl
      : null,
    ticket_date: tip.ticket_date,
    status: tip.status,
  })) as LatestTip[];
}

export default async function Home() {
  await connection();

  const [settings, advertisements, latestTips, learningTutorials] =
    await Promise.all([
      getSiteSettings(),
      getHomepageAdvertisements(),
      getLatestTips(),
      getHomepageLearningTutorials(),
    ]);

  const currentYear = new Date().getFullYear();

  const logoUrl = "/logo.png";

  const adminAvatarUrl = settings.admin_avatar_path
    ? supabase.storage
        .from("site-assets")
        .getPublicUrl(settings.admin_avatar_path).data.publicUrl
    : null;

  const showAdminProfile =
    settings.admin_profile_visible &&
    Boolean(
      settings.admin_display_name ||
      settings.admin_username ||
      settings.admin_bio ||
      adminAvatarUrl
    );

  const socialLinks = [
    { label: "WhatsApp", url: settings.whatsapp_url },
    { label: "Telegram", url: settings.telegram_url },
    { label: "Instagram", url: settings.instagram_url },
    { label: "Facebook", url: settings.facebook_url },
  ].filter(
    (item): item is { label: string; url: string } =>
      Boolean(item.url)
  );

  return (
    <main className="site-shell">
      <header className="navbar">
        <Link href="/" className="brand">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={`${settings.site_name} logo`}
              className="brand-logo"
              loading="eager"
            />
          ) : (
            <span className="brand-ball">⚽</span>
          )}

          <span>{settings.site_name}</span>
          <span className="age">18+</span>
        </Link>

        <nav className="desktop-nav">
          <Link href="/">Home</Link>
          <Link href="/free-odds">Free Odds</Link>
          <Link href="/rollover">Rollover</Link>
          <Link href="/daily-tips">Daily Tips</Link>
          <Link href="/mikeka">Mikeka</Link>
          <Link href="/history">History</Link>
          <Link href="/learning">Learning Center</Link>
        </nav>

        <span className="free-label">100% FREE</span>
      </header>

      {/* HERO SECTION WITH MANUAL AND AUTOMATIC SLIDING */}
      <HeroSlideshow
        images={[
          "/hero-slides-enhanced/00-stadium-current.jpg",
          "/hero-slides-enhanced/1.jpg",
          "/hero-slides-enhanced/2.jpg",
          "/hero-slides-enhanced/3.jpg",
          "/hero-slides-enhanced/4.jpg",
          "/hero-slides-enhanced/5.jpg",
          "/hero-slides-enhanced/6.jpg",
          "/hero-slides-enhanced/7.jpg",
          "/hero-slides-enhanced/8.jpg",
          "/hero-slides-enhanced/9.jpg",
          "/hero-slides-enhanced/10.jpg",
          "/hero-slides-enhanced/11.jpg",
          "/hero-slides-enhanced/12.jpg",
        ]}
      >
        <div className="hero-overlay">
          <span className="hero-tag">
            WELCOME TO YOUR FOOTBALL TIPS CENTER
          </span>

          <h1>
            {settings.site_name}
            <sup>18+</sup>
          </h1>

          <h2>YOUR DAILY DOSE OF FOOTBALL TIPS</h2>

          <p>
            {settings.tagline ||
              "Free odds, rollover challenges, daily tips and quality mikeka. Everything in one place, completely free."}
          </p>

          <div className="hero-buttons">
            <Link href="/free-odds" className="btn-gold">
              Explore Free Odds →
            </Link>

            <Link href="/daily-tips" className="btn-outline">
              View Daily Tips
            </Link>
          </div>

          <div className="company-tags">
            <span className="afropari">AFROPARI</span>
            <span className="onewin">1WIN</span>
          </div>
        </div>
      </HeroSlideshow>

      {/* WEBSITE ANNOUNCEMENT */}
      {settings.announcement && (
        <section className="content-section">
          <div className="rounded-xl border border-yellow-700/50 bg-yellow-500/10 p-5">
            <span className="text-xs font-bold uppercase tracking-widest text-yellow-400">
              📢 Announcement
            </span>

            <p className="mt-2 text-sm leading-relaxed text-white">
              {settings.announcement}
            </p>
          </div>
        </section>
      )}

      {/* HOMEPAGE ADVERTISEMENTS */}
      {advertisements.length > 0 && (
        <section className="content-section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">OUR PARTNERS</span>
              <h2>Sponsored Advertisements</h2>
            </div>

            <span className="section-count">
              {advertisements.length} ADS
            </span>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {advertisements.map((ad) => {
              const imageUrl = supabase.storage
                .from("ad-banners")
                .getPublicUrl(ad.image_path).data.publicUrl;

              const banner = (
                <div className="overflow-hidden rounded-xl border border-gray-800 bg-[#111] transition hover:border-yellow-500">
                  <img
                    src={imageUrl}
                    alt={ad.title}
                    className="max-h-72 w-full object-contain"
                  />

                  <div className="p-4">
                    <span className="text-xs font-bold uppercase tracking-wider text-yellow-400">
                      SPONSORED
                    </span>

                    <h3 className="mt-2 text-lg font-bold text-white">
                      {ad.title}
                    </h3>

                    {ad.description && (
                      <p className="mt-2 text-sm text-gray-400">
                        {ad.description}
                      </p>
                    )}

                    {ad.target_url && (
                      <span className="mt-3 inline-block text-sm font-bold text-yellow-400">
                        Visit Advertiser →
                      </span>
                    )}
                  </div>
                </div>
              );

              return (
                <article key={ad.id}>
                  {ad.target_url ? (
                    <a
                      href={ad.target_url}
                      target="_blank"
                      rel="noopener noreferrer sponsored"
                      aria-label={`Visit advertisement: ${ad.title}`}
                    >
                      {banner}
                    </a>
                  ) : (
                    banner
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* CATEGORY SECTION */}
      <section className="content-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">EXPLORE OUR SERVICES</span>
            <h2>Choose Your Category</h2>
          </div>

          <span className="section-count">04 CATEGORIES</span>
        </div>

        <div className="category-grid">
          {categories.map((category) => (
            <Link
              href={category.href}
              key={category.title}
              className={`category-card ${category.color}`}
            >
              <span className="category-icon">
                {category.icon}
              </span>

              <span className="category-company">
                {category.company}
              </span>

              <h3>{category.title}</h3>

              <span className="odds-label">
                {category.oddsLabel}
              </span>

              <p>{category.oddsDescription}</p>

              <p className="category-description">
                {category.subtitle}
              </p>

              <span className="card-link">
                Explore category →
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* TODAY'S PUBLISHED TIPS */}
      <LatestTips tips={latestTips} />

      {/* HISTORY SECTION */}
      <section className="history-banner">
        <div>
          <span className="eyebrow">ALL YOUR PREVIOUS TIPS</span>
          <h2>Never lose track of your history.</h2>

          <p>
            Find previous booking codes, screenshots and match results.
          </p>
        </div>

        <Link href="/history" className="btn-gold">
          Explore History →
        </Link>
      </section>

      {/* BETTING LEARNING CENTER */}
      <section className="content-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">LEARN AND IMPROVE</span>
            <h2>BETTING LEARNING CENTER</h2>
            <p className="mt-2 text-sm text-gray-400">
              Learn How to Use Betting Platforms
            </p>
          </div>

          <span className="section-count">
            {learningTutorials.length} GUIDES
          </span>
        </div>

        {learningTutorials.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {learningTutorials.map((tutorial) => {
              const coverUrl = tutorial.cover_image_path
                ? supabase.storage
                    .from("learning-tutorial-images")
                    .getPublicUrl(tutorial.cover_image_path).data.publicUrl
                : null;

              return (
                <Link
                  key={tutorial.id}
                  href={`/learning/${tutorial.slug}`}
                  className="group overflow-hidden rounded-xl border border-gray-800 bg-[#111] transition hover:border-yellow-500"
                >
                  {coverUrl ? (
                    <img
                      src={coverUrl}
                      alt={tutorial.title}
                      className="h-48 w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-48 items-center justify-center bg-gradient-to-br from-gray-900 to-black text-5xl">
                      {tutorial.platform === "1WIN"
                        ? "🔵"
                        : tutorial.platform === "Afropari"
                          ? "🟡"
                          : "🎓"}
                    </div>
                  )}

                  <div className="p-5">
                    <div className="mb-3 flex flex-wrap gap-2">
                      <span
                        className={`rounded px-3 py-1 text-xs font-bold ${
                          tutorial.platform === "1WIN"
                            ? "bg-blue-500/15 text-blue-400"
                            : "bg-yellow-500/15 text-yellow-400"
                        }`}
                      >
                        {tutorial.platform}
                      </span>

                      <span className="rounded bg-gray-800 px-3 py-1 text-xs text-gray-300">
                        {tutorial.category}
                      </span>
                    </div>

                    <h3 className="text-lg font-bold text-white transition group-hover:text-yellow-400">
                      {tutorial.title}
                    </h3>

                    {tutorial.description && (
                      <p className="mt-2 line-clamp-3 text-sm text-gray-400">
                        {tutorial.description}
                      </p>
                    )}

                    <span className="mt-5 inline-block text-sm font-bold text-yellow-400">
                      Read Tutorial →
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <p className="rounded-xl border border-gray-800 bg-[#111] p-6 text-gray-400">
            New learning guides will appear here soon.
          </p>
        )}

        <div className="mt-8 text-center">
          <Link
            href="/learning"
            className="inline-block rounded-lg bg-[#facc15] px-7 py-3 font-black text-black transition hover:bg-yellow-300"
          >
            EXPLORE ALL TUTORIALS →
          </Link>
        </div>

        <p className="mt-6 text-center text-xs text-gray-500">
          18+ only. Learn responsibly. Betting involves financial risk.
          Never bet money you cannot afford to lose.
        </p>
      </section>

      {/* PUBLIC ADMIN PROFILE */}
      {showAdminProfile && (
        <section className="content-section">
          <div className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-yellow-500/30 bg-gradient-to-br from-[#151515] to-black p-6 text-center shadow-xl sm:p-8">
            <span className="text-xs font-bold uppercase tracking-[0.25em] text-yellow-500">
              MEET THE ADMIN
            </span>

            <div className="mt-5 flex justify-center">
              {adminAvatarUrl ? (
                <img
                  src={adminAvatarUrl}
                  alt={settings.admin_display_name || "Admin profile"}
                  className="h-28 w-28 rounded-full border-2 border-yellow-500 object-cover shadow-lg"
                />
              ) : (
                <div className="flex h-28 w-28 items-center justify-center rounded-full border-2 border-yellow-500 bg-[#222] text-4xl font-black text-yellow-400">
                  {(settings.admin_display_name || "A").charAt(0).toUpperCase()}
                </div>
              )}
            </div>

            {settings.admin_display_name && (
              <h2 className="mt-4 text-2xl font-black text-white">
                {settings.admin_display_name}
              </h2>
            )}

            {settings.admin_username && (
              <p className="mt-1 text-sm font-semibold text-yellow-400">
                @{settings.admin_username.replace(/^@/, "")}
              </p>
            )}

            {settings.admin_bio && (
              <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-gray-300">
                {settings.admin_bio}
              </p>
            )}

            <div className="mt-5 text-xs font-bold uppercase tracking-wider text-gray-500">
              MIKEKA YA CRIV · ADMIN
            </div>
          </div>
        </section>
      )}

      {/* FOOTER */}
      <footer className="footer">
        <Link href="/" className="footer-brand">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={`${settings.site_name} logo`}
              className="brand-logo-footer"
            />
          ) : (
            "⚽"
          )}{" "}
          {settings.site_name} <span>18+</span>
        </Link>

        <p>
          {settings.tagline ||
            "Free football tips. One platform. Everyone welcome."}
        </p>

        {settings.contact_email && (
          <p className="mt-3">
            Contact:{" "}
            <a
              href={`mailto:${settings.contact_email}`}
              className="text-yellow-400 hover:underline"
            >
              {settings.contact_email}
            </a>
          </p>
        )}

        {socialLinks.length > 0 && (
          <div className="footer-links">
            {socialLinks.map((item) => (
              <a
                key={item.label}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {item.label}
              </a>
            ))}
          </div>
        )}

        {/* OFFICIAL WHATSAPP CHANNEL */}
        <div className="mt-5 flex justify-center">
          <a
            href="https://whatsapp.com/channel/0029Vb6Qb2GKWEKvz0oUq03r"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Join the official MIKEKA YA CRIV WhatsApp Channel"
            className="inline-flex items-center justify-center gap-3 rounded-xl border border-green-500/40 bg-green-600 px-5 py-3 text-sm font-extrabold tracking-wide text-white shadow-lg shadow-green-950/30 transition duration-200 hover:-translate-y-0.5 hover:bg-green-500 hover:shadow-green-900/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-400 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
          >
            <span aria-hidden="true" className="text-xl">💬</span>
            <span>JOIN OUR WHATSAPP CHANNEL</span>
            <span aria-hidden="true" className="text-base">↗</span>
          </a>
        </div>

        <div className="footer-links">
          <Link href="/free-odds">Free Odds</Link>
          <Link href="/rollover">Rollover</Link>
          <Link href="/daily-tips">Daily Tips</Link>
          <Link href="/mikeka">Mikeka</Link>
          <Link href="/history">History</Link>
          <Link href="/learning">Learning Center</Link>
        </div>

        <p className="copyright">
          © {currentYear} {settings.site_name}. All rights reserved.
        </p>

        <p className="disclaimer">
          18+ only. Betting involves financial risk. Predictions
          are not guarantees of winning. Bet responsibly.
        </p>
      </footer>

      {/* MOBILE NAVIGATION */}
      <nav className="mobile-nav">
        <Link href="/">🏠<span>Home</span></Link>
        <Link href="/free-odds">🔥<span>Odds</span></Link>
        <Link href="/rollover">📅<span>Rollover</span></Link>
        <Link href="/daily-tips">🎯<span>Tips</span></Link>
        <Link href="/history">📋<span>History</span></Link>
      </nav>
    </main>
  );
}
