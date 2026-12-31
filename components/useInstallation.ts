import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/languages";
import {
  detectInstall,
  readChoice,
  saveChoice,
  takeEarlyPrompt,
  type AppNavigator,
  type EntryChoice,
  type InstallPrompt,
} from "@/lib/installation";

export type Installation = ReturnType<typeof useInstallation>;

export function useInstallation() {
  const [entry, setEntry] = useState<EntryChoice | "checking" | "choose">(
    "checking",
  );
  const [welcomeLocale, setWelcomeLocale] = useState<Locale>("en-IN");
  const [offlineReady, setOfflineReady] = useState(false);
  const [canPrompt, setCanPrompt] = useState(false);
  const [pending, setPending] = useState(false);
  const prompt = useRef<InstallPrompt | null>(null);
  const busy = useRef(false);

  function enter(choice: EntryChoice) {
    saveChoice(choice);
    setEntry(choice);
    if (choice === "installed") {
      prompt.current = null;
      setCanPrompt(false);
    }
  }

  useEffect(() => {
    const nav = navigator as AppNavigator;
    if (/^hi\b/i.test(nav.language)) setWelcomeLocale("hi-IN");
    const mode = window.matchMedia?.("(display-mode: standalone)");
    const standalone = () => mode?.matches || nav.standalone;
    let checking = true;
    const installed = () => {
      checking = false;
      enter("installed");
    };
    const onDisplayChange = () => {
      if (standalone()) installed();
    };
    const offer = (event: Event) => {
      event.preventDefault();
      if (standalone()) return;
      checking = false;
      prompt.current = event as InstallPrompt;
      setCanPrompt(true);
      // A fresh offer after a previous install means the app can be installed again.
      if (readChoice() === "installed") enter("browser");
    };
    const onStorage = () => {
      const choice = readChoice();
      if (choice && !standalone()) {
        checking = false;
        setEntry(choice);
      }
    };

    window.addEventListener("beforeinstallprompt", offer);
    window.addEventListener("appinstalled", installed);
    window.addEventListener("storage", onStorage);
    mode?.addEventListener?.("change", onDisplayChange);
    const early = takeEarlyPrompt();
    if (standalone()) installed();
    else {
      const previous = readChoice();
      setEntry(previous ?? "choose");
      setCanPrompt(!!prompt.current || typeof nav.install === "function");
      if (early) offer(early);
      else if (!prompt.current && nav.getInstalledRelatedApps) {
        // Never block startup on a slow API or overwrite a more recent choice.
        void detectInstall(nav).then((detected) => {
          if (!checking || busy.current || readChoice() !== previous) return;
          if (detected) installed();
          else if (detected === false && previous === "installed")
            enter("browser");
        });
      }
    }

    // Start caching the application even while the visitor is deciding.
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then(() => navigator.serviceWorker.ready)
        .then(() => setOfflineReady(true))
        .catch(() => {});
    }
    return () => {
      checking = false;
      window.removeEventListener("beforeinstallprompt", offer);
      window.removeEventListener("appinstalled", installed);
      window.removeEventListener("storage", onStorage);
      mode?.removeEventListener?.("change", onDisplayChange);
    };
  }, []);

  async function install() {
    if (busy.current) return;
    const nav = navigator as AppNavigator;
    const event = prompt.current;
    busy.current = true;
    setPending(true);
    try {
      // Call the native API within the click. Each deferred event is single-use.
      if (event) {
        prompt.current = null;
        setCanPrompt(typeof nav.install === "function");
        const choice = (await event.prompt()) ?? (await event.userChoice);
        if (choice?.outcome !== "accepted") return "dismissed";
      } else if (typeof nav.install === "function") {
        await nav.install();
      } else return "manual";
      enter("installed");
    } catch (error) {
      return error instanceof Error && error.name === "AbortError"
        ? "dismissed"
        : "manual";
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return {
    entry,
    offlineReady,
    canPrompt,
    pending,
    install,
    welcomeLocale,
    setWelcomeLocale,
    continueInBrowser: () => enter("browser"),
  };
}
