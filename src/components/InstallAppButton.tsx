
"use client";

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
}

export default function InstallAppButton() {
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  const [installed, setInstalled] = useState(false);
  const [showIOSInstructions, setShowIOSInstructions] =
    useState(false);

  useEffect(() => {
    const checkInstalled = () => {
      const isStandalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (window.navigator as Navigator & { standalone?: boolean })
          .standalone === true;

      setInstalled(isStandalone);
    };

    checkInstalled();

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();

      setInstallPrompt(
        event as BeforeInstallPromptEvent
      );
    };

    const handleInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
      setShowIOSInstructions(false);
    };

    window.addEventListener(
      "beforeinstallprompt",
      handleBeforeInstall
    );

    window.addEventListener(
      "appinstalled",
      handleInstalled
    );

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstall
      );

      window.removeEventListener(
        "appinstalled",
        handleInstalled
      );
    };
  }, []);

  const handleInstall = async () => {
    if (installPrompt) {
      await installPrompt.prompt();

      const choice = await installPrompt.userChoice;

      if (choice.outcome === "accepted") {
        setInstalled(true);
      }

      setInstallPrompt(null);
      return;
    }

    const isIOS =
      /iphone|ipad|ipod/i.test(navigator.userAgent);

    if (isIOS) {
      setShowIOSInstructions(true);
      return;
    }

    alert(
      "To install MIKEKA YA CRIV, open your browser menu and select Install app or Add to Home Screen."
    );
  };

  if (installed) return null;

  return (
    <>
      <button
        onClick={handleInstall}
        aria-label="Install MIKEKA YA CRIV application"
        className="fixed bottom-5 right-4 z-[9998] flex items-center gap-2 rounded-full border border-yellow-300 bg-black px-5 py-3 text-sm font-bold text-yellow-400 shadow-2xl transition-all duration-300 hover:scale-105 hover:bg-yellow-400 hover:text-black active:scale-95"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="21"
          height="21"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <path d="m7 10 5 5 5-5" />
          <path d="M12 15V3" />
        </svg>

        <span>INSTALL APP</span>
      </button>

      {showIOSInstructions && (
        <div className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-yellow-400 bg-neutral-950 p-6 text-white shadow-2xl">
            <h2 className="mb-3 text-xl font-bold text-yellow-400">
              Install MIKEKA YA CRIV
            </h2>

            <p className="mb-4 text-sm leading-6 text-neutral-300">
              Follow these steps on your iPhone:
            </p>

            <ol className="list-inside list-decimal space-y-3 text-sm">
              <li>
                Tap the <strong>Share</strong> button in Safari.
              </li>
              <li>
                Select <strong>Add to Home Screen</strong>.
              </li>
              <li>
                Tap <strong>Add</strong> to install the app.
              </li>
            </ol>

            <button
              onClick={() => setShowIOSInstructions(false)}
              className="mt-6 w-full rounded-full bg-yellow-400 px-4 py-3 font-bold text-black hover:bg-yellow-300"
            >
              GOT IT
            </button>
          </div>
        </div>
      )}
    </>
  );
}
