interface Choice {
  outcome: "accepted" | "dismissed";
}

export interface InstallPrompt extends Event {
  prompt(): Promise<Choice | void>;
  userChoice?: Promise<Choice>;
}

export type AppNavigator = Navigator & {
  standalone?: boolean;
  userAgentData?: { brands?: readonly { brand: string }[] };
  brave?: unknown;
  install?: () => Promise<unknown>;
  getInstalledRelatedApps?: () => Promise<
    { platform: string; url?: string; id?: string }[]
  >;
};

// Related-app detection can suggest opening an icon. It never grants access.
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

export type InstallTarget = ReturnType<typeof installTarget>;

// A custom tab can look exactly like Chrome. These hints only select instructions.
// Never use a browser name, referrer, saved choice or URL as proof of installation.
export function installTarget(
  nav: AppNavigator,
  location: Location,
  referrer = "",
) {
  const ua = nav.userAgent;
  const ios =
    /iPhone|iPad|iPod/i.test(ua) ||
    (nav.platform === "MacIntel" && nav.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const device = ios ? "ios" : android ? "android" : "desktop";
  const embedded =
    /\bwv\b|Version\/4\.0\s+Chrome|Instagram|FBAN|FBAV|FB_IAB|Messenger|YouTube|GSA\/|TikTok|Snapchat|Line\/|MicroMessenger|musical_ly/i.test(
      ua,
    );
  const otherBrowser =
    /Edg(?:e|A|iOS)?\/|SamsungBrowser|OPR\/|OPiOS|Opera|UCBrowser|YaBrowser|Vivaldi|Brave|Firefox|FxiOS|DuckDuckGo|MiuiBrowser|HuaweiBrowser|HeyTapBrowser/i.test(
      ua,
    );
  const brands = nav.userAgentData?.brands;
  const chrome =
    !embedded &&
    !otherBrowser &&
    !nav.brave &&
    (ios
      ? /CriOS\//i.test(ua)
      : brands?.length
        ? brands.some(({ brand }) => brand === "Google Chrome")
        : /\bChrome\//i.test(ua));

  // Copy or hand off only the site root, even if the incoming URL carries
  // referral data or a parameter that looks like a redirect destination.
  const root = location.origin + "/";
  const fallback = encodeURIComponent(root + "?chrome=help");
  const scheme = location.protocol === "https:" ? "https" : "http";
  const chromeUrl = android
    ? `intent://${location.host}/#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${fallback};end`
    : ios
      ? `googlechrome${scheme === "https" ? "s" : ""}://${location.host}/`
      : undefined;
  // Use the referrer only to offer a second way out of an Android custom tab.
  // Don't redirect on load. The destination is independent of the referrer.
  const fromApp =
    android &&
    /^(?:android-app:\/\/|https:\/\/(?:[\w-]+\.)*(?:youtube\.com|youtu\.be|instagram\.com|facebook\.com)\/)/i.test(
      referrer,
    );
  return {
    fromApp,
    device,
    chrome,
    chromeUrl,
    root,
    needsHelp: new URLSearchParams(location.search).get("chrome") === "help",
  };
}
