interface Choice {
  outcome: "accepted" | "dismissed";
}

export interface InstallPrompt extends Event {
  prompt(): Promise<Choice | void>;
  userChoice?: Promise<Choice>;
}

export type AppNavigator = Navigator & {
  standalone?: boolean;
  install?: () => Promise<unknown>;
  getInstalledRelatedApps?: () => Promise<
    { platform: string; url?: string; id?: string }[]
  >;
};

// Only the app described by our own manifest can bypass the first visit.
export async function detectInstall(nav: AppNavigator) {
  try {
    const apps = await nav.getInstalledRelatedApps?.();
    const root = window.location.origin + "/";
    return apps?.some(
      (app) =>
        app.platform === "webapp" &&
        (app.id === root ||
          app.id === "/" ||
          (app.url &&
            new URL(app.url, root).href === root + "manifest.webmanifest")),
    );
  } catch {
    // Unsupported contexts (including some embedded browsers) give no signal.
    return undefined;
  }
}

let earlyPrompt: InstallPrompt | undefined;

export function deferPrompt(event: Event) {
  event.preventDefault();
  earlyPrompt = event as InstallPrompt;
}

export function takeEarlyPrompt() {
  window.removeEventListener("beforeinstallprompt", deferPrompt);
  const prompt = earlyPrompt;
  earlyPrompt = undefined;
  return prompt;
}

// This choice is separate from the ledger. Never read or write financial data here.
const key = "jebboli.entry.v1";
export type EntryChoice = "browser" | "installed";

export function readChoice(): EntryChoice | null {
  try {
    const value = window.localStorage.getItem(key);
    if (value === "installed" || value === "browser") return value;
  } catch {
    // The choice can still be made for this session when storage is restricted.
  }
  return null;
}

export function saveChoice(choice: EntryChoice) {
  try {
    window.localStorage.setItem(key, choice);
  } catch {}
}
