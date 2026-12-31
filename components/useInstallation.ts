import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/languages";
import {
  detectInstall,
  installTarget,
  takeEarlyPrompt,
  type AppNavigator,
  type InstallTarget,
  type InstallPrompt,
} from "@/lib/installation";

export type Installation = ReturnType<typeof useInstallation>;

export function useInstallation() {
  const [view, setView] = useState<"checking" | "standalone" | InstallTarget>(
    "checking",
  );
  const [welcomeLocale, setWelcomeLocale] = useState<Locale>("en-IN");
  const [offlineReady, setOfflineReady] = useState(false);
  const [installState, setInstallState] = useState<
    "idle" | "requested" | "detected"
  >("idle");
  const [canPrompt, setCanPrompt] = useState(false);
  const [pending, setPending] = useState(false);
  const prompt = useRef<InstallPrompt | null>(null);
  const busy = useRef(false);

  function showLaunchInstructions(detected = false) {
    prompt.current = null;
    setCanPrompt(false);
    // On Android even appinstalled can precede creation of the WebAPK.
    setInstallState((state) =>
      detected || state === "detected" ? "detected" : "requested",
    );
  }

  useEffect(() => {
    const nav = navigator as AppNavigator;
    if (/^hi\b/i.test(nav.language)) setWelcomeLocale("hi-IN");
    const mode = window.matchMedia?.("(display-mode: standalone)");
    const target = installTarget(nav, window.location, document.referrer);
    const standalone = () =>
      window.self === window.top &&
      (mode?.matches === true || nav.standalone === true);

    // Only a running, top-level app can mount the ledger and open its database.
    // A tab that triggered the install may stay open beside the installed app.
    const syncMode = () => setView(standalone() ? "standalone" : target);
    let checking = true;
    const onInstalled = () => {
      checking = false;
      showLaunchInstructions();
    };
    const offer = (event: Event) => {
      event.preventDefault();
      if (standalone() || !target.chrome) return;
      checking = false;
      prompt.current = event as InstallPrompt;
      setInstallState("idle");
      setCanPrompt(true);
    };

    mode?.addEventListener?.("change", syncMode);
    window.addEventListener("pageshow", syncMode);
    window.addEventListener("focus", syncMode);
    window.addEventListener("beforeinstallprompt", offer);
    window.addEventListener("appinstalled", onInstalled);
    syncMode();
    const early = takeEarlyPrompt();
    if (!standalone() && target.chrome) {
      setCanPrompt(!!prompt.current || typeof nav.install === "function");
      if (early) offer(early);
      else if (!prompt.current && nav.getInstalledRelatedApps) {
        void detectInstall(nav).then((detected) => {
          if (checking && detected && !busy.current && !standalone())
            showLaunchInstructions(true);
        });
      }
    }

    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then(() => navigator.serviceWorker.ready)
        .then(() => setOfflineReady(true))
        .catch(() => {});
    }
    return () => {
      checking = false;
      mode?.removeEventListener?.("change", syncMode);
      window.removeEventListener("pageshow", syncMode);
      window.removeEventListener("focus", syncMode);
      window.removeEventListener("beforeinstallprompt", offer);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    // Check for our own PWA after Chrome has had time to finish. A negative
    // or unavailable result is inconclusive and must never unlock the tab.
    const nav = navigator as AppNavigator;
    if (
      installState !== "requested" ||
      typeof view === "string" ||
      view.device !== "android" ||
      !nav.getInstalledRelatedApps
    )
      return;

    let active = true;
    const check = async () => {
      if (await detectInstall(nav)) {
        if (active)
          setInstallState((state) =>
            state === "requested" ? "detected" : state,
          );
      }
    };
    const timers = [1500, 5000, 15000].map((delay) =>
      window.setTimeout(check, delay),
    );
    window.addEventListener("focus", check);
    return () => {
      active = false;
      timers.forEach((timer) => window.clearTimeout(timer));
      window.removeEventListener("focus", check);
    };
  }, [installState, view]);

  async function install() {
    if (busy.current || typeof view === "string" || !view.chrome) return;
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
      showLaunchInstructions();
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
    view,
    installState,
    offlineReady,
    canPrompt,
    pending,
    install,
    welcomeLocale,
    setWelcomeLocale,
  };
}
