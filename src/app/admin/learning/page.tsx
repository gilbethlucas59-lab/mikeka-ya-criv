
"use client";

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import type {
  ChangeEvent,
  FormEvent,
} from "react";

import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import AdminSidebar from "@/components/admin/AdminSidebar";

type Step = {
  title: string;
  description: string;
  imagePath: string | null;
  imageFile: File | null;
};

type OverviewImage = {
  id: string;
  path: string | null;
  file: File | null;
  previewUrl: string | null;
};

type Tutorial = {
  id: number;
  title: string;
  slug: string;
  platform: string;
  category: string;
  description: string | null;
  cover_image_path: string | null;
  is_published: boolean;
};

const BUCKET = "learning-tutorial-images";
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const platforms = [
  "Afropari",
  "1WIN",
  "DBbet",
  "Other",
];

const categories = [
  "Getting Started",
  "Account & Security",
  "Deposits",
  "Withdrawals",
  "Booking Code",
  "Other",
];

const emptyStep = (): Step => ({
  title: "",
  description: "",
  imagePath: null,
  imageFile: null,
});

function makeImageId() {
  return crypto.randomUUID();
}

export default function LearningAdminPage() {
  const router = useRouter();

  const [tutorials, setTutorials] = useState<Tutorial[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [message, setMessage] = useState("");

  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState("Afropari");
  const [category, setCategory] = useState("Getting Started");
  const [description, setDescription] = useState("");

  const [overviewImages, setOverviewImages] = useState<OverviewImage[]>([]);
  const [steps, setSteps] = useState<Step[]>([emptyStep()]);

  const imageUrl = (path: string) =>
    supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

  const revokePreview = (item: OverviewImage) => {
    if (item.previewUrl) {
      URL.revokeObjectURL(item.previewUrl);
    }
  };

  const clearOverviewImages = () => {
    overviewImages.forEach(revokePreview);
    setOverviewImages([]);
  };

  const loadTutorials = useCallback(async () => {
    const { data, error } = await supabase
      .from("learning_tutorials")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setMessage(error.message);
    } else {
      setTutorials(data || []);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    async function checkAdmin() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/criv-control");
        return;
      }

      const { data: admin, error } = await supabase
        .from("admin_users")
        .select("user_id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (error || !admin) {
        router.replace("/");
        return;
      }

      await loadTutorials();
    }

    checkAdmin();
  }, [router, loadTutorials]);

  useEffect(() => {
    return () => {
      overviewImages.forEach(revokePreview);
    };
  }, [overviewImages]);

  function resetForm() {
    clearOverviewImages();

    setEditingId(null);
    setTitle("");
    setPlatform("Afropari");
    setCategory("Getting Started");
    setDescription("");
    setSteps([emptyStep()]);
    setMessage("");
  }

  function updateStep(
    index: number,
    field: keyof Step,
    value: string | File | null
  ) {
    setSteps((current) =>
      current.map((step, i) =>
        i === index ? { ...step, [field]: value } : step
      )
    );
  }

  function addStep() {
    setSteps((current) => [...current, emptyStep()]);
  }

  function removeStep(index: number) {
    if (steps.length === 1) {
      setMessage("Tutorial lazima iwe na angalau hatua moja.");
      return;
    }

    setSteps((current) =>
      current.filter((_, i) => i !== index)
    );
  }

  function addOverviewImages(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);

    setMessage("");

    const validFiles: OverviewImage[] = [];

    for (const file of files) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        setMessage("Only JPG, PNG and WebP images are allowed.");
        continue;
      }

      if (file.size > MAX_IMAGE_SIZE) {
        setMessage(`${file.name} exceeds the 5 MB image limit.`);
        continue;
      }

      validFiles.push({
        id: makeImageId(),
        path: null,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    setOverviewImages((current) => [
      ...current,
      ...validFiles,
    ]);

    event.target.value = "";
  }

  function removeOverviewImage(id: string) {
    setOverviewImages((current) => {
      const item = current.find((image) => image.id === id);

      if (item) revokePreview(item);

      return current.filter((image) => image.id !== id);
    });
  }

  function moveOverviewImage(index: number, direction: -1 | 1) {
    setOverviewImages((current) => {
      const target = index + direction;

      if (target < 0 || target >= current.length) {
        return current;
      }

      const updated = [...current];

      [updated[index], updated[target]] = [
        updated[target],
        updated[index],
      ];

      return updated;
    });
  }

  async function uploadImage(file: File, folder: string) {
    const extension =
      file.name.split(".").pop()?.toLowerCase() || "jpg";

    const path =
      `${folder}/${Date.now()}-${crypto.randomUUID()}.${extension}`;

    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, {
        upsert: false,
        contentType: file.type,
      });

    if (error) throw error;

    return path;
  }

  async function saveTutorial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (!title.trim()) {
      setMessage("Please enter tutorial title.");
      return;
    }

    if (steps.some(
      (step) => !step.title.trim() || !step.description.trim()
    )) {
      setMessage("Please complete every step title and description.");
      return;
    }

    setSaving(true);

    const slug =
      title.trim().toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") ||
      `tutorial-${Date.now()}`;

    const uploadedPaths: string[] = [];

    try {
      let tutorialId = editingId;

      // Keep old images for cleanup only after successful database save.
      let oldOverviewPaths: string[] = [];
      let oldStepPaths: string[] = [];

      if (editingId) {
        const { data: oldOverview, error: oldOverviewError } =
          await supabase
            .from("learning_tutorial_images")
            .select("image_path")
            .eq("tutorial_id", editingId);

        if (oldOverviewError) throw oldOverviewError;

        const { data: oldSteps, error: oldStepsError } =
          await supabase
            .from("learning_steps")
            .select("image_path")
            .eq("tutorial_id", editingId);

        if (oldStepsError) throw oldStepsError;

        oldOverviewPaths = [
          ...oldOverview.map((item) => item.image_path),
        ];

        oldStepPaths = (oldSteps || [])
          .map((item) => item.image_path)
          .filter((path): path is string => Boolean(path));
      }

      // Upload new overview images.
      const preparedOverview: {
        image_path: string;
        sort_order: number;
      }[] = [];

      for (let i = 0; i < overviewImages.length; i++) {
        const image = overviewImages[i];

        let finalPath = image.path;

        if (image.file) {
          finalPath = await uploadImage(
            image.file,
            "overview"
          );

          uploadedPaths.push(finalPath);
        }

        if (finalPath) {
          preparedOverview.push({
            image_path: finalPath,
            sort_order: preparedOverview.length + 1,
          });
        }
      }

      const firstOverviewPath =
        preparedOverview[0]?.image_path || null;

      const tutorialData = {
        title: title.trim(),
        slug,
        platform,
        category,
        description: description.trim(),
        cover_image_path: firstOverviewPath,
      };

      if (editingId) {
        const { error } = await supabase
          .from("learning_tutorials")
          .update(tutorialData)
          .eq("id", editingId);

        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("learning_tutorials")
          .insert(tutorialData)
          .select("id")
          .single();

        if (error) throw error;

        tutorialId = data.id;
      }

      if (!tutorialId) {
        throw new Error("Tutorial ID haikupatikana.");
      }

      // Prepare step images.
      const preparedSteps = [];

      for (let i = 0; i < steps.length; i++) {
        const step = steps[i];

        let finalImagePath = step.imagePath;

        if (step.imageFile) {
          finalImagePath = await uploadImage(
            step.imageFile,
            `steps/${tutorialId}`
          );

          uploadedPaths.push(finalImagePath);
        }

        preparedSteps.push({
          tutorial_id: tutorialId,
          step_number: i + 1,
          title: step.title.trim(),
          description: step.description.trim(),
          image_path: finalImagePath,
        });
      }

      // Replace overview gallery records.
      const { error: overviewDeleteError } = await supabase
        .from("learning_tutorial_images")
        .delete()
        .eq("tutorial_id", tutorialId);

      if (overviewDeleteError) throw overviewDeleteError;

      if (preparedOverview.length > 0) {
        const { error: overviewInsertError } = await supabase
          .from("learning_tutorial_images")
          .insert(
            preparedOverview.map((item) => ({
              tutorial_id: tutorialId,
              ...item,
            }))
          );

        if (overviewInsertError) throw overviewInsertError;
      }

      // Replace tutorial steps.
      const { error: stepDeleteError } = await supabase
        .from("learning_steps")
        .delete()
        .eq("tutorial_id", tutorialId);

      if (stepDeleteError) throw stepDeleteError;

      const { error: stepInsertError } = await supabase
        .from("learning_steps")
        .insert(preparedSteps);

      if (stepInsertError) throw stepInsertError;

      // Remove old images that are no longer in use.
      const newOverviewPaths = preparedOverview.map(
        (item) => item.image_path
      );

      const newStepPaths = preparedSteps
        .map((item) => item.image_path)
        .filter((path): path is string => Boolean(path));

      const unusedPaths = [
        ...oldOverviewPaths.filter(
          (path) => !newOverviewPaths.includes(path)
        ),
        ...oldStepPaths.filter(
          (path) => !newStepPaths.includes(path)
        ),
      ];

      if (unusedPaths.length > 0) {
        const uniquePaths = [...new Set(unusedPaths)];

        const { error: cleanupError } = await supabase.storage
          .from(BUCKET)
          .remove(uniquePaths);

        if (cleanupError) {
          console.error("Image cleanup warning:", cleanupError.message);
        }
      }

      resetForm();
      await loadTutorials();

      setMessage("Tutorial saved successfully!");
    } catch (error) {
      // Remove images uploaded during this unsuccessful save.
      if (uploadedPaths.length > 0) {
        await supabase.storage
          .from(BUCKET)
          .remove(uploadedPaths);
      }

      setMessage(
        error instanceof Error
          ? error.message
          : "Failed to save tutorial."
      );
    } finally {
      setSaving(false);
    }
  }

  async function editTutorial(tutorial: Tutorial) {
    setMessage("");

    const [
      { data: stepData, error: stepError },
      { data: imageData, error: imageError },
    ] = await Promise.all([
      supabase
        .from("learning_steps")
        .select("*")
        .eq("tutorial_id", tutorial.id)
        .order("step_number", { ascending: true }),

      supabase
        .from("learning_tutorial_images")
        .select("*")
        .eq("tutorial_id", tutorial.id)
        .order("sort_order", { ascending: true }),
    ]);

    if (stepError || imageError) {
      setMessage(
        stepError?.message ||
        imageError?.message ||
        "Unable to load tutorial."
      );

      return;
    }

    clearOverviewImages();

    setEditingId(tutorial.id);
    setTitle(tutorial.title);
    setPlatform(tutorial.platform);
    setCategory(tutorial.category);
    setDescription(tutorial.description || "");

    // Support older tutorials that only have cover_image_path.
    const savedImages: OverviewImage[] = (
      imageData?.length
        ? imageData
        : tutorial.cover_image_path
          ? [{
              image_path: tutorial.cover_image_path,
              id: "legacy-cover",
            }]
          : []
    ).map((item) => ({
      id: makeImageId(),
      path: item.image_path,
      file: null,
      previewUrl: null,
    }));

    setOverviewImages(savedImages);

    setSteps(
      stepData?.length
        ? stepData.map((step) => ({
            title: step.title,
            description: step.description,
            imagePath: step.image_path,
            imageFile: null,
          }))
        : [emptyStep()]
    );

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  async function togglePublish(tutorial: Tutorial) {
    const { error } = await supabase
      .from("learning_tutorials")
      .update({
        is_published: !tutorial.is_published,
      })
      .eq("id", tutorial.id);

    if (error) {
      setMessage(error.message);
      return;
    }

    await loadTutorials();
    setMessage("Tutorial publication status updated.");
  }

  async function deleteTutorial(tutorial: Tutorial) {
    if (!window.confirm(`Delete "${tutorial.title}"?`)) {
      return;
    }

    const [
      { data: imageData },
      { data: stepData },
    ] = await Promise.all([
      supabase
        .from("learning_tutorial_images")
        .select("image_path")
        .eq("tutorial_id", tutorial.id),

      supabase
        .from("learning_steps")
        .select("image_path")
        .eq("tutorial_id", tutorial.id),
    ]);

    const paths = [
      tutorial.cover_image_path,
      ...(imageData || []).map((item) => item.image_path),
      ...(stepData || []).map((item) => item.image_path),
    ].filter((path): path is string => Boolean(path));

    const { error } = await supabase
      .from("learning_tutorials")
      .delete()
      .eq("id", tutorial.id);

    if (error) {
      setMessage(error.message);
      return;
    }

    if (paths.length > 0) {
      const { error: storageError } = await supabase.storage
        .from(BUCKET)
        .remove([...new Set(paths)]);

      if (storageError) {
        console.error("Storage cleanup warning:", storageError.message);
      }
    }

    if (editingId === tutorial.id) {
      resetForm();
    }

    await loadTutorials();
    setMessage("Tutorial deleted.");
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#080808] text-white">
        <AdminSidebar />
        <main className="p-10 lg:ml-72">
          Loading Learning Center...
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#080808] text-white">
      <AdminSidebar />

      <main className="min-h-screen px-4 py-10 pt-20 lg:ml-72 lg:px-10 lg:pt-10">
        <div className="mx-auto w-full max-w-[1600px]">

        <h1 className="mb-2 text-3xl font-black text-[#facc15]">
          BETTING LEARNING CENTER
        </h1>

        <p className="mb-8 text-gray-400">
          Create and manage betting platform tutorials.
        </p>

        {message && (
          <div className="mb-5 rounded-lg border border-[#facc15]/30 bg-[#facc15]/10 p-4 text-sm text-[#facc15]">
            {message}
          </div>
        )}

        <form
          onSubmit={saveTutorial}
          className="mb-12 space-y-7 rounded-xl border border-white/10 bg-[#111] p-5 sm:p-7"
        >

          {/* FORM HEADER */}
          <div className="flex flex-wrap items-center justify-between gap-3">

            <h2 className="text-xl font-bold">
              {editingId ? "Edit Tutorial" : "Create New Tutorial"}
            </h2>

            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border border-white/20 px-4 py-2 text-sm"
              >
                Cancel Editing
              </button>
            )}

          </div>

          {/* TITLE */}
          <div>
            <label className="mb-2 block text-sm text-gray-300">
              Tutorial Title
            </label>

            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Example: How to register on Afropari"
              className="w-full rounded-lg border border-white/10 bg-black p-3 outline-none focus:border-[#facc15]"
            />
          </div>

          {/* PLATFORM AND CATEGORY */}
          <div className="grid gap-4 md:grid-cols-2">

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Platform
              </label>

              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-black p-3"
              >
                {platforms.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Category
              </label>

              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-black p-3"
              >
                {categories.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </div>

          </div>

          {/* DESCRIPTION */}
          <div>
            <label className="mb-2 block text-sm text-gray-300">
              Tutorial Description
            </label>

            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              placeholder="Explain what visitors will learn..."
              className="w-full rounded-lg border border-white/10 bg-black p-3"
            />
          </div>

          {/* MULTIPLE OVERVIEW IMAGES */}
          <section className="rounded-xl border border-yellow-400/20 bg-yellow-400/5 p-4 sm:p-5">

            <div className="mb-4">
              <h3 className="text-lg font-black text-yellow-400">
                Tutorial Overview Images
              </h3>

              <p className="mt-1 text-sm text-gray-400">
                Upload multiple images. They will appear together
                above the step-by-step guide.
              </p>
            </div>

            <label className="mb-4 block text-sm font-semibold text-gray-300">
              Select Overview Images
            </label>

            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              onChange={addOverviewImages}
              className="block w-full text-sm text-gray-400 file:mr-4 file:rounded-lg file:border-0 file:bg-yellow-400 file:px-4 file:py-3 file:font-bold file:text-black"
            />

            <p className="mt-2 text-xs text-gray-500">
              JPG, PNG or WebP. Maximum 5 MB per image.
              You can select multiple images at once.
            </p>

            {overviewImages.length > 0 && (
              <div className="mt-6">

                <div className="mb-4 flex items-center justify-between">
                  <h4 className="font-bold">
                    Selected Images ({overviewImages.length})
                  </h4>

                  <span className="text-xs text-gray-500">
                    Use arrows to change order
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">

                  {overviewImages.map((image, index) => {
                    const src =
                      image.previewUrl ||
                      (image.path ? imageUrl(image.path) : "");

                    return (
                      <div
                        key={image.id}
                        className="overflow-hidden rounded-xl border border-white/10 bg-black"
                      >

                        <div className="relative">
                          {src && (
                            <img
                              src={src}
                              alt={`Overview image ${index + 1}`}
                              className="h-36 w-full object-contain"
                            />
                          )}

                          <span className="absolute left-2 top-2 rounded bg-yellow-400 px-2 py-1 text-xs font-black text-black">
                            {index + 1}
                          </span>

                        </div>

                        <div className="space-y-2 p-2">

                          <div className="grid grid-cols-2 gap-2">

                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() =>
                                moveOverviewImage(index, -1)
                              }
                              className="rounded bg-white/10 py-2 text-xs disabled:opacity-30"
                            >
                              ← Move
                            </button>

                            <button
                              type="button"
                              disabled={index === overviewImages.length - 1}
                              onClick={() =>
                                moveOverviewImage(index, 1)
                              }
                              className="rounded bg-white/10 py-2 text-xs disabled:opacity-30"
                            >
                              Move →
                            </button>

                          </div>

                          <button
                            type="button"
                            onClick={() => removeOverviewImage(image.id)}
                            className="w-full rounded bg-red-500/10 py-2 text-xs font-bold text-red-400"
                          >
                            Remove Image
                          </button>

                        </div>

                      </div>
                    );
                  })}

                </div>

              </div>
            )}

            {overviewImages.length === 0 && (
              <div className="mt-5 rounded-lg border border-dashed border-white/15 p-7 text-center text-sm text-gray-500">
                No overview images selected yet.
              </div>
            )}

          </section>

          {/* TUTORIAL STEPS */}
          <section className="border-t border-white/10 pt-6">

            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">

              <h3 className="text-lg font-bold text-[#facc15]">
                Tutorial Steps
              </h3>

              <button
                type="button"
                onClick={addStep}
                className="rounded-lg bg-[#facc15] px-4 py-2 font-bold text-black"
              >
                + Add Step
              </button>

            </div>

            {steps.map((step, index) => (
              <div
                key={index}
                className="mb-5 space-y-4 rounded-lg border border-white/10 bg-black/40 p-4"
              >

                <div className="flex items-center justify-between">

                  <h4 className="font-bold">
                    Step {index + 1}
                  </h4>

                  <button
                    type="button"
                    onClick={() => removeStep(index)}
                    className="text-sm text-red-400"
                  >
                    Remove Step
                  </button>

                </div>

                <input
                  required
                  value={step.title}
                  onChange={(e) =>
                    updateStep(index, "title", e.target.value)
                  }
                  placeholder="Step title"
                  className="w-full rounded-lg border border-white/10 bg-[#111] p-3"
                />

                <textarea
                  required
                  rows={4}
                  value={step.description}
                  onChange={(e) =>
                    updateStep(index, "description", e.target.value)
                  }
                  placeholder="Explain this step clearly..."
                  className="w-full rounded-lg border border-white/10 bg-[#111] p-3"
                />

                <div>

                  <label className="mb-2 block text-sm text-gray-400">
                    Step Image (optional)
                  </label>

                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) =>
                      updateStep(
                        index,
                        "imageFile",
                        e.target.files?.[0] || null
                      )
                    }
                    className="block w-full text-sm text-gray-400"
                  />

                  {step.imagePath && !step.imageFile && (
                    <img
                      src={imageUrl(step.imagePath)}
                      alt={`Step ${index + 1}`}
                      className="mt-3 max-h-48 rounded-lg object-contain"
                    />
                  )}

                  {step.imageFile && (
                    <p className="mt-2 text-sm text-green-400">
                      Selected: {step.imageFile.name}
                    </p>
                  )}

                </div>

              </div>
            ))}

          </section>

          {/* SAVE */}
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-[#facc15] px-6 py-4 font-black text-black transition hover:bg-yellow-300 disabled:opacity-50"
          >
            {saving
              ? "SAVING..."
              : editingId
                ? "UPDATE TUTORIAL"
                : "SAVE TUTORIAL"}
          </button>

        </form>

        {/* EXISTING TUTORIALS */}
        <section>

          <h2 className="mb-5 text-xl font-bold">
            Existing Tutorials ({tutorials.length})
          </h2>

          {tutorials.length === 0 && (
            <p className="rounded-lg border border-white/10 p-5 text-gray-400">
              No tutorials created yet.
            </p>
          )}

          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">

            {tutorials.map((tutorial) => (
              <article
                key={tutorial.id}
                className="overflow-hidden rounded-xl border border-white/10 bg-[#111]"
              >

                {tutorial.cover_image_path && (
                  <img
                    src={imageUrl(tutorial.cover_image_path)}
                    alt={tutorial.title}
                    className="h-44 w-full object-contain bg-black"
                  />
                )}

                <div className="space-y-3 p-4">

                  <div className="flex flex-wrap gap-2 text-xs">

                    <span className="rounded bg-[#facc15]/10 px-2 py-1 text-[#facc15]">
                      {tutorial.platform}
                    </span>

                    <span className="rounded bg-blue-500/10 px-2 py-1 text-blue-300">
                      {tutorial.category}
                    </span>

                  </div>

                  <h3 className="font-bold">
                    {tutorial.title}
                  </h3>

                  <p className="text-sm text-gray-400">
                    {tutorial.description}
                  </p>

                  <p className="text-xs text-gray-500">
                    Status:{" "}
                    {tutorial.is_published ? "Published" : "Draft"}
                  </p>

                  <div className="grid grid-cols-2 gap-2">

                    <button
                      type="button"
                      onClick={() => editTutorial(tutorial)}
                      className="rounded-lg border border-white/20 px-3 py-2 text-sm"
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => togglePublish(tutorial)}
                      className="rounded-lg bg-[#facc15] px-3 py-2 text-sm font-bold text-black"
                    >
                      {tutorial.is_published ? "Unpublish" : "Publish"}
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteTutorial(tutorial)}
                      className="col-span-2 rounded-lg border border-red-500/30 px-3 py-2 text-sm text-red-400"
                    >
                      Delete Tutorial
                    </button>

                  </div>

                </div>

              </article>
            ))}

          </div>

        </section>

        <p className="mt-10 text-center text-xs text-gray-500">
          18+ | Betting involves financial risk. Never bet money
          you cannot afford to lose.
        </p>

        </div>
      </main>
    </div>
  );
}
