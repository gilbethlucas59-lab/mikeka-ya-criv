
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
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
  created_at: string;
};

type Step = {
  id: number;
  step_number: number;
  title: string;
  description: string;
  image_path: string | null;
};

type OverviewImage = {
  id: number;
  image_path: string;
  sort_order: number;
};

type PageProps = {
  params: Promise<{ slug: string }>;
};

function getImageUrl(path: string | null) {
  if (!path) return null;

  return supabase.storage
    .from("learning-tutorial-images")
    .getPublicUrl(path).data.publicUrl;
}

function platformStyle(platform: string) {
  const value = platform.toLowerCase();

  if (value.includes("1win")) {
    return "border-blue-500/30 bg-blue-500/10 text-blue-400";
  }

  if (value.includes("afropari")) {
    return "border-yellow-500/30 bg-yellow-500/10 text-yellow-400";
  }

  if (value.includes("dbbet")) {
    return "border-purple-500/30 bg-purple-500/10 text-purple-400";
  }

  return "border-white/15 bg-white/5 text-gray-300";
}

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params;

  await connection();

  const { data } = await supabase
    .from("learning_tutorials")
    .select("title, description")
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();

  if (!data) {
    return {
      title: "Tutorial Not Found | MIKEKA YA CRIV",
    };
  }

  return {
    title: `${data.title} | MIKEKA YA CRIV`,
    description:
      data.description ||
      "Learn how to use betting platforms with this step-by-step guide.",
  };
}

export default async function TutorialDetailsPage({
  params,
}: PageProps) {
  const { slug } = await params;

  await connection();

  const { data: tutorial, error } = await supabase
    .from("learning_tutorials")
    .select(
      "id, title, slug, platform, category, description, cover_image_path, created_at"
    )
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();

  if (error) {
    console.error("TUTORIAL ERROR:", error.message);
    throw new Error("Unable to load tutorial.");
  }

  if (!tutorial) {
    notFound();
  }

  const [
    { data: steps, error: stepsError },
    { data: overviewData, error: overviewError },
  ] = await Promise.all([
    supabase
      .from("learning_steps")
      .select("id, step_number, title, description, image_path")
      .eq("tutorial_id", tutorial.id)
      .order("step_number", { ascending: true }),

    supabase
      .from("learning_tutorial_images")
      .select("id, image_path, sort_order")
      .eq("tutorial_id", tutorial.id)
      .order("sort_order", { ascending: true }),
  ]);

  if (stepsError) {
    console.error("TUTORIAL STEPS ERROR:", stepsError.message);
    throw new Error("Unable to load tutorial steps.");
  }

  if (overviewError) {
    console.error("OVERVIEW IMAGES ERROR:", overviewError.message);
    throw new Error("Unable to load tutorial overview images.");
  }

  const stepList: Step[] = steps || [];

  const overviewImages: OverviewImage[] = overviewData?.length
    ? overviewData
    : tutorial.cover_image_path
      ? [{
          id: 0,
          image_path: tutorial.cover_image_path,
          sort_order: 1,
        }]
      : [];

  return (
    <main className="min-h-screen overflow-hidden bg-transparent text-white">

      {/* HEADER */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-black/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">

          <Link
            href="/"
            className="text-base font-black tracking-tight text-yellow-400 sm:text-xl"
          >
            ⚽ MIKEKA YA CRIV
          </Link>

          <Link
            href="/learning"
            className="rounded-lg border border-white/10 px-4 py-2 text-sm font-semibold text-gray-300 transition hover:border-yellow-400 hover:text-yellow-400"
          >
            ← All Tutorials
          </Link>

        </div>
      </header>

      {/* HERO */}
      <section className="relative border-b border-white/10 bg-gradient-to-br from-yellow-500/10 via-black to-blue-500/10">

        <div className="mx-auto max-w-5xl px-4 py-14 sm:py-20">

          <div className="mb-6 flex flex-wrap gap-3">

            <span
              className={`rounded-full border px-4 py-2 text-xs font-black uppercase tracking-wider ${platformStyle(
                tutorial.platform
              )}`}
            >
              {tutorial.platform}
            </span>

            <span className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs font-bold uppercase tracking-wider text-gray-300">
              {tutorial.category}
            </span>

          </div>

          <p className="mb-3 text-sm font-bold uppercase tracking-[0.25em] text-yellow-400">
            Betting Learning Center
          </p>

          <h1 className="max-w-4xl text-3xl font-black leading-tight sm:text-5xl lg:text-6xl">
            {tutorial.title}
          </h1>

          {tutorial.description && (
            <p className="mt-6 max-w-3xl whitespace-pre-wrap text-base leading-8 text-gray-400 sm:text-lg">
              {tutorial.description}
            </p>
          )}

          <div className="mt-8 flex flex-wrap items-center gap-5 text-sm text-gray-500">
            <span>
              📚 {stepList.length} Learning{" "}
              {stepList.length === 1 ? "Step" : "Steps"}
            </span>

            <span>•</span>

            <span>Self-paced tutorial</span>
          </div>

        </div>
      </section>

      {/* MAIN CONTENT */}
      <article className="mx-auto max-w-5xl px-4 py-12 sm:py-16">

        {/* MULTIPLE OVERVIEW IMAGES */}
        {overviewImages.length > 0 && (
          <section className="mb-16">

            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">

              <div>
                <div className="mb-3 flex items-center gap-3">
                  <span className="h-6 w-1 rounded-full bg-yellow-400" />

                  <p className="text-xs font-black uppercase tracking-[0.2em] text-yellow-400">
                    Tutorial Overview
                  </p>
                </div>

                <h2 className="text-2xl font-black sm:text-3xl">
                  Visual Introduction
                </h2>

                <p className="mt-2 text-sm text-gray-500">
                  Explore the images before following the steps.
                </p>
              </div>

              <span className="rounded-lg border border-yellow-400/20 bg-yellow-400/10 px-4 py-2 text-sm font-bold text-yellow-400">
                {overviewImages.length}{" "}
                {overviewImages.length === 1 ? "Image" : "Images"}
              </span>

            </div>

            <div
              className={`grid gap-4 ${
                overviewImages.length === 1
                  ? "grid-cols-1"
                  : overviewImages.length === 2
                    ? "grid-cols-1 sm:grid-cols-2"
                    : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
              }`}
            >

              {overviewImages.map((image, index) => {
                const src = getImageUrl(image.image_path);

                if (!src) return null;

                return (
                  <figure
                    key={image.id}
                    className="group overflow-hidden rounded-2xl border border-white/10 bg-[#111] transition hover:border-yellow-400/40"
                  >

                    <a
                      href={src}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open overview image ${index + 1}`}
                      className="relative block"
                    >

                      <div className="absolute left-3 top-3 z-10 rounded-lg bg-yellow-400 px-3 py-1.5 text-xs font-black text-black">
                        IMAGE {index + 1}
                      </div>

                      <img
                        src={src}
                        alt={`${tutorial.title} overview image ${index + 1}`}
                        loading={index < 2 ? "eager" : "lazy"}
                        className="h-64 w-full object-contain transition duration-500 group-hover:scale-[1.02] sm:h-72"
                      />

                      <div className="absolute bottom-3 right-3 rounded-lg bg-black/80 px-3 py-2 text-xs font-bold text-white opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
                        Click to enlarge ↗
                      </div>

                    </a>

                    <figcaption className="border-t border-white/5 px-4 py-3 text-center text-xs text-gray-500">
                      Overview Image {index + 1}
                    </figcaption>

                  </figure>
                );
              })}

            </div>

          </section>
        )}

        {/* STEPS */}
        <section>

          <div className="mb-9 flex flex-wrap items-end justify-between gap-4">

            <div>
              <p className="mb-2 text-xs font-black uppercase tracking-[0.25em] text-yellow-400">
                Learn step by step
              </p>

              <h2 className="text-2xl font-black sm:text-3xl">
                STEP-BY-STEP GUIDE
              </h2>

              <p className="mt-2 text-sm text-gray-500">
                Follow each step carefully.
              </p>
            </div>

            <span className="rounded-lg border border-yellow-400/20 bg-yellow-400/10 px-4 py-2 text-sm font-bold text-yellow-400">
              {stepList.length} Steps
            </span>

          </div>

          {stepList.length > 0 ? (

            <div className="space-y-7">

              {stepList.map((step, index) => {
                const imageUrl = getImageUrl(step.image_path);

                return (
                  <section
                    key={step.id}
                    className="overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#141414] to-[#0d0d0d] p-5 shadow-xl transition hover:border-yellow-400/30 sm:p-8"
                  >

                    <div className="mb-6 flex items-center gap-4">

                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-yellow-400 text-xl font-black text-black">
                        {step.step_number}
                      </div>

                      <div>
                        <p className="text-xs font-bold uppercase tracking-widest text-yellow-400">
                          STEP {step.step_number}
                        </p>

                        <h3 className="mt-1 text-lg font-black sm:text-2xl">
                          {step.title}
                        </h3>
                      </div>

                    </div>

                    <div className="border-l-2 border-yellow-400/40 pl-4">
                      <p className="whitespace-pre-wrap text-sm leading-8 text-gray-300 sm:text-base">
                        {step.description}
                      </p>
                    </div>

                    {imageUrl && (
                      <figure className="mt-7">

                        <a
                          href={imageUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open image for step ${step.step_number}`}
                          className="group block overflow-hidden rounded-xl border border-white/10 bg-black"
                        >
                          <img
                            src={imageUrl}
                            alt={`Step ${step.step_number}: ${step.title}`}
                            loading="lazy"
                            className="max-h-[650px] w-full object-contain transition duration-500 group-hover:scale-[1.01]"
                          />
                        </a>

                        <figcaption className="mt-3 text-center text-xs text-gray-500">
                          Illustration for Step {step.step_number}:{" "}
                          {step.title}. Click image to view full size.
                        </figcaption>

                      </figure>
                    )}

                    <div className="mt-7 flex items-center justify-between border-t border-white/5 pt-4">
                      <span className="text-xs font-semibold text-gray-500">
                        Learning progress
                      </span>

                      <span className="text-xs font-bold text-yellow-400">
                        {index + 1} / {stepList.length}
                      </span>
                    </div>

                  </section>
                );
              })}

            </div>

          ) : (

            <div className="rounded-2xl border border-dashed border-white/15 bg-[#111] px-6 py-14 text-center">

              <div className="mb-4 text-4xl">📖</div>

              <h3 className="text-xl font-black">
                Tutorial Steps Coming Soon
              </h3>

              <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-gray-400">
                The administrator is preparing the learning instructions.
                Please check again later.
              </p>

            </div>

          )}

        </section>

        {/* RESPONSIBLE BETTING */}
        <section className="mt-16 rounded-2xl border border-yellow-500/20 bg-gradient-to-br from-yellow-500/10 to-transparent p-6 sm:p-8">

          <div className="flex items-start gap-4">

            <span className="text-3xl">⚠️</span>

            <div>

              <h3 className="text-lg font-black text-yellow-400">
                Responsible Betting Notice
              </h3>

              <p className="mt-3 text-sm leading-7 text-gray-400">
                This learning guide is for educational purposes only.
                Betting involves financial risk and outcomes are never
                guaranteed. You must be 18+ or the applicable legal age
                in your location. Never gamble money you cannot afford
                to lose. Never share your password, PIN or verification
                codes with anyone.
              </p>

            </div>

          </div>

        </section>

        {/* BOTTOM NAVIGATION */}
        <section className="mt-12 flex flex-col items-center justify-between gap-5 rounded-2xl border border-white/10 bg-[#111] p-6 text-center sm:flex-row sm:text-left">

          <div>
            <h3 className="text-lg font-black">
              Continue Learning
            </h3>

            <p className="mt-1 text-sm text-gray-500">
              Explore more betting platform tutorials.
            </p>
          </div>

          <Link
            href="/learning"
            className="inline-flex w-full items-center justify-center rounded-xl bg-yellow-400 px-7 py-4 text-sm font-black text-black transition hover:bg-yellow-300 sm:w-auto"
          >
            EXPLORE MORE TUTORIALS →
          </Link>

        </section>

      </article>

      {/* FOOTER */}
      <footer className="border-t border-white/10 bg-black px-4 py-8">

        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 text-center sm:flex-row">

          <p className="text-sm font-black text-yellow-400">
            ⚽ MIKEKA YA CRIV
          </p>

          <p className="text-xs text-gray-600">
            © {new Date().getFullYear()} MIKEKA YA CRIV. All rights reserved.
          </p>

          <Link
            href="/"
            className="text-xs font-semibold text-gray-400 transition hover:text-yellow-400"
          >
            Back to Homepage ↑
          </Link>

        </div>

      </footer>

    </main>
  );
}
