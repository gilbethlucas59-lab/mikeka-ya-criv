
import Link from "next/link";
import { connection } from "next/server";
import { supabase } from "@/lib/supabase";

export const instant = false;

type Tutorial = {
  id: number;
  title: string;
  slug: string;
  platform: string;
  category: string;
  description: string | null;
  cover_image_path: string | null;
};

const platforms = [
  { name: "All Platforms", icon: "🎓" },
  { name: "Afropari", icon: "🟡" },
  { name: "1WIN", icon: "🔵" },
  { name: "DBbet", icon: "🟢" },
  { name: "Other", icon: "📚" },
];

export default async function LearningPage() {
  await connection();

  const { data, error } = await supabase
    .from("learning_tutorials")
    .select(
      "id, title, slug, platform, category, description, cover_image_path"
    )
    .eq("is_published", true)
    .order("created_at", { ascending: false });

  const tutorials = (data || []) as Tutorial[];

  return (
    <main className="min-h-screen bg-transparent text-white">

      {/* NAVIGATION */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-black/95 px-4 py-4 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">

          <Link href="/" className="flex items-center gap-2">
            <span className="text-2xl">⚽</span>
            <span className="text-lg font-black text-yellow-400">
              MIKEKA YA CRIV
            </span>
            <span className="rounded bg-yellow-400 px-2 py-0.5 text-[10px] font-black text-black">
              18+
            </span>
          </Link>

          <Link
            href="/"
            className="rounded-lg border border-white/10 px-4 py-2 text-sm text-gray-300 transition hover:border-yellow-400 hover:text-yellow-400"
          >
            ← Home
          </Link>

        </div>
      </header>

      {/* HERO */}
      <section className="relative overflow-hidden border-b border-yellow-500/20 bg-gradient-to-br from-[#17130a] via-[#090909] to-[#080808] px-4 py-20 text-center">

        <div className="pointer-events-none absolute left-1/2 top-0 h-64 w-64 -translate-x-1/2 rounded-full bg-yellow-500/10 blur-[100px]" />

        <div className="relative mx-auto max-w-4xl">

          <span className="inline-flex items-center gap-2 rounded-full border border-yellow-500/30 bg-yellow-500/10 px-4 py-2 text-xs font-bold tracking-[0.2em] text-yellow-400">
            🎓 KNOWLEDGE & EDUCATION HUB
          </span>

          <h1 className="mt-7 text-4xl font-black leading-tight sm:text-6xl">
            BETTING
            <span className="block text-yellow-400">
              LEARNING CENTER
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-gray-400 sm:text-base">
            Learn how to use betting platforms through practical,
            easy-to-follow tutorials. Understand account setup,
            platform features, booking codes and more.
          </p>

          <div className="mt-9 flex flex-wrap justify-center gap-3">

            {platforms.slice(1).map((platform) => (
              <div
                key={platform.name}
                className="rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-bold text-gray-200"
              >
                <span className="mr-2">{platform.icon}</span>
                {platform.name}
              </div>
            ))}

          </div>

        </div>
      </section>

      {/* MAIN CONTENT */}
      <section className="mx-auto max-w-7xl px-4 py-14">

        {/* SECTION HEADING */}
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">

          <div>
            <span className="text-xs font-bold tracking-[0.25em] text-yellow-400">
              EXPLORE & LEARN
            </span>

            <h2 className="mt-2 text-2xl font-black sm:text-3xl">
              Available Tutorials
            </h2>

            <p className="mt-2 text-sm text-gray-400">
              Step-by-step guides from our learning team.
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#111] px-5 py-3">
            <span className="text-2xl font-black text-yellow-400">
              {tutorials.length}
            </span>

            <span className="ml-2 text-xs font-bold text-gray-400">
              PUBLISHED GUIDES
            </span>
          </div>

        </div>

        {/* PLATFORM OVERVIEW */}
        <div className="mb-10 grid grid-cols-2 gap-3 sm:grid-cols-4">

          {platforms.slice(1).map((platform) => {
            const count = tutorials.filter(
              (tutorial) => tutorial.platform === platform.name
            ).length;

            return (
              <div
                key={platform.name}
                className={`rounded-xl border p-4 ${
                  platform.name === "1WIN"
                    ? "border-blue-500/20 bg-blue-500/5"
                    : "border-white/10 bg-[#111]"
                }`}
              >
                <span className="text-2xl">{platform.icon}</span>

                <h3 className="mt-2 font-black">
                  {platform.name}
                </h3>

                <p className="mt-1 text-xs text-gray-500">
                  {count} {count === 1 ? "tutorial" : "tutorials"}
                </p>
              </div>
            );
          })}

        </div>

        {/* ERROR */}
        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-red-300">
            Unable to load tutorials. Please try again later.
          </div>
        )}

        {/* EMPTY STATE */}
        {!error && tutorials.length === 0 && (
          <div className="rounded-2xl border border-white/10 bg-[#111] px-6 py-16 text-center">

            <div className="text-6xl">🎓</div>

            <h3 className="mt-5 text-xl font-black">
              Learning Guides Coming Soon
            </h3>

            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-gray-400">
              Our team is preparing practical tutorials to help
              visitors understand different betting platforms.
            </p>

          </div>
        )}

        {/* TUTORIAL CARDS */}
        {!error && tutorials.length > 0 && (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">

            {tutorials.map((tutorial) => {

              const coverUrl = tutorial.cover_image_path
                ? supabase.storage
                    .from("learning-tutorial-images")
                    .getPublicUrl(tutorial.cover_image_path).data.publicUrl
                : null;

              const isOneWin = tutorial.platform === "1WIN";

              return (
                <Link
                  key={tutorial.id}
                  href={`/learning/${tutorial.slug}`}
                  className={`group overflow-hidden rounded-2xl border bg-[#111] transition duration-300 hover:-translate-y-1 ${
                    isOneWin
                      ? "border-blue-500/20 hover:border-blue-400/70"
                      : "border-white/10 hover:border-yellow-400/70"
                  }`}
                >

                  {/* COVER IMAGE */}
                  <div className="relative h-52 overflow-hidden bg-gradient-to-br from-gray-900 to-black">

                    {coverUrl ? (
                      <img
                        src={coverUrl}
                        alt={tutorial.title}
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-7xl">
                        {tutorial.platform === "Afropari"
                          ? "🟡"
                          : isOneWin
                            ? "🔵"
                            : tutorial.platform === "DBbet"
                              ? "🟢"
                              : "🎓"}
                      </div>
                    )}

                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-4">
                      <span className="rounded-md bg-black/70 px-3 py-1 text-xs font-bold text-yellow-400">
                        {tutorial.category}
                      </span>
                    </div>

                  </div>

                  {/* CARD CONTENT */}
                  <div className="p-5">

                    <div className="mb-4 flex items-center justify-between gap-3">

                      <span
                        className={`rounded-lg px-3 py-1.5 text-xs font-black ${
                          isOneWin
                            ? "bg-blue-500/15 text-blue-400"
                            : "bg-yellow-500/15 text-yellow-400"
                        }`}
                      >
                        {tutorial.platform}
                      </span>

                      <span className="text-xs text-gray-500">
                        📖 Tutorial
                      </span>

                    </div>

                    <h3 className="text-lg font-black leading-snug text-white transition group-hover:text-yellow-400">
                      {tutorial.title}
                    </h3>

                    {tutorial.description && (
                      <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-gray-400">
                        {tutorial.description}
                      </p>
                    )}

                    <div
                      className={`mt-6 flex items-center justify-between border-t border-white/10 pt-4 text-sm font-black ${
                        isOneWin ? "text-blue-400" : "text-yellow-400"
                      }`}
                    >
                      <span>READ TUTORIAL</span>
                      <span className="transition group-hover:translate-x-1">
                        →
                      </span>
                    </div>

                  </div>

                </Link>
              );
            })}

          </div>
        )}

      </section>

      {/* RESPONSIBLE BETTING */}
      <section className="mx-auto max-w-7xl px-4 pb-12">

        <div className="rounded-2xl border border-yellow-500/20 bg-gradient-to-r from-yellow-500/5 to-transparent p-6 text-center">

          <span className="text-2xl">⚠️</span>

          <h3 className="mt-3 font-black text-yellow-400">
            RESPONSIBLE BETTING
          </h3>

          <p className="mx-auto mt-2 max-w-2xl text-xs leading-relaxed text-gray-400 sm:text-sm">
            18+ only. Betting involves financial risk and losses are possible.
            Never share your passwords, PINs or verification codes.
            Never bet money you cannot afford to lose.
            Tutorials are educational and do not guarantee winnings.
          </p>

        </div>

      </section>

      {/* FOOTER */}
      <footer className="border-t border-white/10 bg-black px-4 py-8 text-center">

        <Link
          href="/"
          className="text-lg font-black text-yellow-400"
        >
          ⚽ MIKEKA YA CRIV
        </Link>

        <p className="mt-3 text-xs text-gray-500">
          Free football tips. One platform. Everyone welcome.
        </p>

        <div className="mt-5">
          <Link
            href="/"
            className="text-sm text-gray-400 transition hover:text-yellow-400"
          >
            ← Back to Homepage
          </Link>
        </div>

        <p className="mt-6 text-xs text-gray-600">
          © {new Date().getFullYear()} MIKEKA YA CRIV. All rights reserved.
        </p>

      </footer>

    </main>
  );
}
