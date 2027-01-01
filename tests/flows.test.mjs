// Component integration tests use an isolated DOM and IndexedDB, never a real ledger.
import test, { beforeEach, afterEach, after } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import "fake-indexeddb/auto";
import { setTimeout as tick } from "node:timers/promises";
import {
  initialize,
  reset,
  readLedger,
  preferences,
  commit,
} from "../lib/db.ts";
import { indiaDay } from "../lib/ledger.ts";
const dom = new JSDOM(
  "<!doctype html><html><body><div id='root'></div></body></html>",
  { url: "https://ledger.test/", pretendToBeVisual: true },
);
for (const key of [
  "window",
  "document",
  "history",
  "navigator",
  "MessageEvent",
  "Event",
  "HTMLInputElement",
  "HTMLElement",
  "Node",
])
  Object.defineProperty(globalThis, key, {
    value: dom.window[key],
    configurable: true,
  });
window.scrollTo = () => {};
window.HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
window.HTMLDialogElement.prototype.close = function () {
  this.open = false;
};
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { createElement, act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { default: Ledger } = await import("../components/DailyLedger.tsx");
after(() => dom.window.close());
let app;
const el = (selector) => document.querySelector(selector);
const page = () => document.body.textContent;
function button(name, scope = "") {
  const options = [
    ...document.querySelectorAll((scope ? scope + " " : "") + "button"),
  ];
  const node = options.find(
    (b) =>
      b.textContent.trim() === name || b.getAttribute("aria-label") === name,
  );
  assert.ok(
    node,
    `Missing ${name}, found ${options.map((b) => b.getAttribute("aria-label") || b.textContent.trim()).join(" / ")}`,
  );
  return node;
}
async function settle() {
  for (let i = 0; i < 3; i++)
    await act(async () => {
      await tick(6);
    });
}
async function press(name, scope) {
  const node = typeof name === "string" ? button(name, scope) : name;
  assert.ok(node && !node.disabled, "Expected an enabled control: " + name);
  await act(async () => {
    node.click();
  });
  await settle();
}
async function fill(selector, value) {
  const node = el(selector);
  assert.ok(node, selector);
  const set = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(node),
    "value",
  ).set;
  await act(async () => {
    set.call(node, value);
    node.dispatchEvent(new Event("input", { bubbles: true }));
    node.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
async function mount() {
  app = createRoot(el("#root"));
  await act(async () => {
    app.render(createElement(Ledger));
  });
  await settle();
}
async function unmount() {
  await act(async () => {
    app.unmount();
  });
}
const chromeDesktop = "Mozilla/5.0 Chrome/142.0.0.0 Safari/537.36";
const chromeAndroid =
  "Mozilla/5.0 (Linux; Android 15) Chrome/142.0.0.0 Mobile Safari/537.36";
function userAgent(value) {
  Object.defineProperty(navigator, "userAgent", { configurable: true, value });
}

let display;
async function setStandalone(matches = true) {
  await act(async () => {
    display.matches = matches;
    display.dispatchEvent(new Event("change"));
  });
  await settle();
}
async function reopenAs(ua) {
  await unmount();
  userAgent(ua);
  await mount();
}
function locked() {
  assert.ok(el(".install-start"));
  assert.ok(!el(".shell, .welcome, .balance-amount, .dock"));
  assert.doesNotMatch(page(), /Continue in browser|ब्राउज़र में जारी रखें/);
}

beforeEach(async () => {
  const { profile } = await initialize();
  await reset(profile.epoch);
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    value: true,
  });
  window.localStorage.clear();
  history.replaceState(null, "", "/");
  delete document.referrer;
  display = new window.EventTarget();
  display.matches = false;
  window.matchMedia = (query) =>
    query === "(display-mode: standalone)" ? display : { matches: false };
  delete navigator.userAgentData;
  delete navigator.clipboard;
  delete navigator.standalone;
  delete navigator.install;
  delete navigator.getInstalledRelatedApps;
  delete navigator.language;
  userAgent(chromeDesktop);
  delete window.SpeechRecognition;
  await mount();
});
afterEach(async () => {
  await unmount();
});

async function offerInstall(prompt, userChoice) {
  const event = new Event("beforeinstallprompt", { cancelable: true });
  Object.assign(event, { prompt, userChoice });
  await act(async () => {
    window.dispatchEvent(event);
  });
  assert.ok(event.defaultPrevented);
}

test("Only the mark appears on installation, language selection and Home", async () => {
  const light = "/icons/ledger-light.svg",
    regular = "/icons/ledger.svg";
  assert.equal(el(".install-cover header img").getAttribute("src"), light);
  assert.equal(el(".phone-app img").getAttribute("src"), regular);
  assert.equal(el(".phone-app").textContent.trim(), "");
  await press("हिंदी");
  assert.equal(el(".install-cover header img").alt, "जेब बोली");
  locked();
  await setStandalone();
  assert.equal(el(".cover-content h1 img").getAttribute("src"), light);
  await press("English");
  assert.equal(el(".mobile-brand img").getAttribute("src"), light);
  assert.equal(el(".desktop-header img").getAttribute("src"), regular);
  assert.equal(el(".desktop-header img").alt, "JebBoli");
  await press("Settings", ".mobile-nav");
  assert.doesNotMatch(page(), /Install app/);
});

test("Chrome only offers installation. Back, reload, old choices and URL flags keep the tab locked", async () => {
  locked();
  await press("How to install");
  assert.match(page(), /Chrome’s address bar/);
  await press("Back");
  for (const choice of ["browser", "installed"]) {
    await unmount();
    history.replaceState(null, "", "/?source=pwa&installed=1#standalone");
    window.localStorage.setItem("jebboli.entry.v1", choice);
    await mount();
    window.dispatchEvent(
      new window.StorageEvent("storage", {
        key: "jebboli.entry.v1",
        newValue: choice,
      }),
    );
    locked();
    assert.ok(button("How to install"));
  }
});

test("An accepted offer, appinstalled and another tab's storage event never open the browser ledger", async () => {
  await offerInstall(async () => ({ outcome: "accepted" }));
  await press("Install app");
  locked();
  assert.match(page(), /Open JebBoli from your apps list/);
  await act(async () => {
    window.dispatchEvent(new Event("appinstalled"));
    window.dispatchEvent(
      new window.StorageEvent("storage", {
        key: "jebboli.entry.v1",
        newValue: "installed",
      }),
    );
  });
  locked();
  await press("Installation help");
  assert.ok(el(".install-steps"));
  await press("Back");
  locked();
  await setStandalone();
  assert.ok(el(".welcome"));
  await setStandalone(false);
  locked();
});

test("A dismissed prompt is consumed once. A fresh offer can finish through userChoice", async () => {
  let calls = 0;
  await offerInstall(async () => {
    calls++;
    return { outcome: "dismissed" };
  });
  assert.equal(calls, 0);
  const install = button("Install app");
  await act(async () => {
    install.click();
    install.click();
    assert.equal(calls, 1);
  });
  await settle();
  assert.match(page(), /Installation cancelled/);
  locked();
  assert.equal(window.localStorage.length, 0);
  await press("How to install");
  assert.equal(calls, 1);
  assert.ok(el(".install-steps"));
  await offerInstall(
    async () => undefined,
    Promise.resolve({ outcome: "accepted" }),
  );
  await press("Install app");
  assert.match(page(), /Open JebBoli from your apps list/);
  locked();
  await offerInstall(async () => ({ outcome: "dismissed" }));
  assert.ok(button("Install app"));
});

test("A prompt before hydration is captured and runs only after the install tap", async () => {
  await unmount();
  await import("../instrumentation-client.ts");
  let calls = 0;
  await offerInstall(async () => {
    calls++;
    return { outcome: "accepted" };
  });
  await mount();
  assert.equal(calls, 0);
  await press("Install app");
  assert.equal(calls, 1);
  assert.match(page(), /Open JebBoli/);
  locked();
});

test("Menu installation replaces manual instructions with a launch hint until app launch", async () => {
  await press("How to install");
  await act(async () => window.dispatchEvent(new Event("appinstalled")));
  locked();
  assert.match(page(), /Open JebBoli/);
  assert.ok(!el(".install-steps"));
  await setStandalone();
  assert.ok(el(".welcome"));
});

test("A standalone launch works without saved flags. iOS app mode works without a Chrome user agent", async () => {
  await unmount();
  display.matches = true;
  await mount();
  assert.ok(el(".welcome"));
  await press("English");
  await unmount();
  delete window.matchMedia;
  navigator.standalone = true;
  userAgent("Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148");
  await mount();
  assert.ok(el(".shell"));
  await press("Settings", ".mobile-nav");
  assert.doesNotMatch(page(), /Install app/);
  navigator.standalone = false;
  await act(async () => window.dispatchEvent(new Event("pageshow")));
  locked();
});

test("Detection of our manifest only suggests launching the icon. Uninstall restores the offer", async () => {
  await unmount();
  navigator.getInstalledRelatedApps = async () => [
    { platform: "webapp", url: "https://ledger.test/manifest.webmanifest" },
  ];
  await mount();
  locked();
  assert.match(page(), /Open JebBoli/);
  await unmount();
  navigator.getInstalledRelatedApps = async () => [];
  await mount();
  assert.ok(button("How to install"));
  locked();
});

test("Unrelated applications and blocked detection cannot grant access", async () => {
  await unmount();
  navigator.getInstalledRelatedApps = async () => [
    { platform: "webapp", url: "https://other.test/manifest.webmanifest" },
    { platform: "play", id: "/" },
  ];
  await mount();
  assert.ok(el(".install-start"));
  await unmount();
  navigator.getInstalledRelatedApps = async () => {
    throw Error("Unsupported");
  };
  await mount();
  assert.ok(el(".install-start"));
});

test("A late install detection result cannot override newer browser events", async () => {
  await unmount();
  let resolve;
  navigator.getInstalledRelatedApps = () =>
    new Promise((done) => {
      resolve = done;
    });
  await mount();
  await offerInstall(async () => ({ outcome: "dismissed" }));
  await act(async () => {
    resolve([{ platform: "webapp", id: "/" }]);
  });
  assert.ok(el(".install-start"));
  await press("Install app");
  assert.match(page(), /Installation cancelled/);
});

test("Android Instagram, YouTube, other in-app browsers and Edge only show a same-site Chrome handoff", async () => {
  const expected =
    "intent://ledger.test/#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fledger.test%2F%3Fchrome%3Dhelp;end";
  history.replaceState(
    null,
    "",
    "/?fbclid=private&next=https://other.test/#Intent;package=com.other;end",
  );
  for (const ua of [
    chromeAndroid + " Instagram 395.0",
    chromeAndroid + " YouTube/20.17",
    "Android; wv) Version/4.0 Chrome/131.0.0.0",
    chromeAndroid + " [FBAN/FB4A;FBAV/2]",
    chromeAndroid + " EdgA/134",
    chromeAndroid + " SamsungBrowser/26",
    "Android Firefox/134.0",
  ]) {
    await reopenAs(ua);
    locked();
    assert.equal(el("a").textContent.trim(), "Open in Chrome");
    assert.equal(el("a").getAttribute("href"), expected);
    assert.doesNotMatch(page(), /Install app|private|other\.test/);
    assert.match(window.location.search, /fbclid/);
  }
  await offerInstall(async () => assert.fail("embedded prompts must not run"));
  assert.doesNotMatch(page(), /Install app/);
  await press("हिंदी");
  assert.match(page(), /Chrome में खोलें/);
  assert.ok(button("लिंक कॉपी करें"));
  locked();
});

test("A YouTube custom tab with a normal Chrome user agent gets a direct Chrome link until a native prompt is available", async () => {
  for (const source of [
    "android-app://com.google.android.youtube/",
    "https://www.youtube.com/watch?v=test",
    "https://l.instagram.com/",
  ]) {
    Object.defineProperty(document, "referrer", {
      configurable: true,
      value: source,
    });
    await reopenAs(chromeAndroid);
    assert.ok(button("How to install"));
    assert.equal(el("a").textContent.trim(), "Open in Chrome");
    assert.ok(!el("a").getAttribute("href").includes(source));
    locked();
  }
  await offerInstall(async () => ({ outcome: "dismissed" }));
  assert.equal(el("a"), null);
  await press("Install app");
  await press("How to install");
  assert.match(page(), /only see Create shortcut, cancel/);
  assert.ok(el("a"));
  locked();
});

test("A Chrome custom tab can reach a manual Chrome handoff while regular Android Chrome can install", async () => {
  navigator.userAgentData = { brands: [{ brand: "Google Chrome" }] };
  await reopenAs(chromeAndroid);
  assert.equal(el("a"), null);
  await press("How to install");
  assert.match(page(), /Choose Install/);
  assert.doesNotMatch(page(), /Add to Home screen/);
  assert.match(el("a").getAttribute("href"), /^intent:\/\/ledger\.test\//);
  locked();
  await offerInstall(async () => ({ outcome: "accepted" }));
  await press("Install app");
  assert.equal(el("a"), null);
  assert.match(page(), /Android Settings → Apps/);
  assert.doesNotMatch(page(), /Tap the JebBoli icon/);
  locked();
});

test("Android never presents a shortcut as an install, and replaces help with a late native offer", async () => {
  await reopenAs(chromeAndroid);
  assert.ok(button("How to install"));
  assert.equal(
    el(".install-buttons .primary").textContent.trim(),
    "How to install",
  );
  await press("How to install");
  assert.match(page(), /Create shortcut, cancel/);
  assert.doesNotMatch(page(), /Add to Home screen/);
  let requested = 0;
  await offerInstall(async () => {
    requested++;
    return { outcome: "accepted" };
  });
  assert.equal(requested, 0);
  assert.equal(el(".install-steps"), null);
  assert.equal(
    el(".install-buttons .primary").textContent.trim(),
    "Install app",
  );
  await press("Install app");
  assert.equal(requested, 1);
  assert.match(page(), /Check your apps/);
  assert.doesNotMatch(page(), /JebBoli is installed/);
  locked();
  assert.doesNotMatch(page(), /Can’t find the icon|I only see a shortcut/);
  await press("Installation help");
  assert.ok(button("Reload and check again"));
  assert.match(page(), /Android Settings → Apps/);
  assert.ok(el(".install-steps"));
  await offerInstall(async () => ({ outcome: "dismissed" }));
  await press("Install app");
  assert.match(page(), /Installation cancelled/);
  assert.ok(button("How to install"));
  locked();
});

test("Android appinstalled can precede packaging. Only a matching app changes the launch instructions", async () => {
  navigator.getInstalledRelatedApps = async () => [];
  await reopenAs(chromeAndroid);
  await act(async () => window.dispatchEvent(new Event("appinstalled")));
  assert.match(page(), /Check your apps/);
  locked();
  navigator.getInstalledRelatedApps = async () => [
    { platform: "webapp", url: "https://other.test/manifest.webmanifest" },
  ];
  await act(async () => window.dispatchEvent(new Event("focus")));
  assert.match(page(), /Check your apps/);
  navigator.getInstalledRelatedApps = async () => [
    { platform: "webapp", url: "https://ledger.test/manifest.webmanifest" },
  ];
  await act(async () => window.dispatchEvent(new Event("focus")));
  assert.match(page(), /Open JebBoli from your apps list/);
  assert.match(page(), /JebBoli is installed/);
  assert.doesNotMatch(page(), /Check your apps/);
  locked();
  await setStandalone();
  assert.ok(el(".welcome"));
});

test("An Android detection result from a prior install cannot hide a new offer", async () => {
  navigator.getInstalledRelatedApps = async () => [];
  await reopenAs(chromeAndroid);
  await act(async () => window.dispatchEvent(new Event("appinstalled")));
  let resolve;
  navigator.getInstalledRelatedApps = () =>
    new Promise((done) => {
      resolve = done;
    });
  await act(async () => window.dispatchEvent(new Event("focus")));
  await offerInstall(async () => ({ outcome: "accepted" }));
  await act(async () => resolve([{ platform: "webapp", id: "/" }]));
  assert.ok(button("Install app"));
  locked();
});

test("Android Hindi guidance distinguishes a shortcut and triggers only a native install", async () => {
  await reopenAs(chromeAndroid);
  await press("हिंदी");
  await press("इंस्टॉल कैसे करें");
  assert.match(page(), /शॉर्टकट बनाएँ दिखे तो रद्द/);
  assert.doesNotMatch(page(), /होम स्क्रीन पर जोड़ें/);
  await offerInstall(async () => ({ outcome: "accepted" }));
  await press("ऐप इंस्टॉल करें");
  assert.match(page(), /सेटिंग्स → ऐप्स/);
  assert.doesNotMatch(page(), /इंस्टॉल हो गया/);
  locked();
});

test("The fallback page stays put and exposes a clean address even with a blocked clipboard", async () => {
  history.replaceState(null, "", "/?chrome=help&install=1");
  await reopenAs(chromeAndroid + " Instagram");
  assert.match(page(), /Check that Chrome is installed/);
  delete navigator.clipboard;
  await press("Copy link");
  assert.match(page(), /Select this link/);
  assert.equal(el(".install-address").textContent, "https://ledger.test/");
  let copied;
  navigator.clipboard = {
    writeText: async (s) => {
      copied = s;
    },
  };
  await press("Copy link");
  assert.equal(copied, "https://ledger.test/");
  assert.ok(button("Link copied"));
  assert.equal(window.location.search, "?chrome=help&install=1");
  locked();
  await reopenAs(chromeAndroid);
  assert.equal(el("a"), null);
  assert.ok(button("How to install"));
});

test("An iPhone in-app browser hands off to Chrome and iPhone Chrome gives Hindi Share instructions", async () => {
  await reopenAs("Mozilla/5.0 (iPhone) Mobile Instagram");
  assert.equal(el("a").getAttribute("href"), "googlechromes://ledger.test/");
  locked();
  await reopenAs("Mozilla/5.0 (iPhone) CriOS/142.0.0.0 Mobile Safari/604.1");
  await press("हिंदी");
  assert.equal(el("main").lang, "hi-IN");
  await press("इंस्टॉल कैसे करें");
  assert.match(page(), /शेयर/);
  assert.match(page(), /होम स्क्रीन पर जोड़ें/);
  assert.doesNotMatch(page(), /Safari/);
  assert.equal(el("a"), null);
  locked();
});

test("Non-Chrome desktop browsers get copy instructions, with browser brand hints taking precedence", async () => {
  for (const ua of [
    "Firefox/131",
    chromeDesktop + " Edg/142.0",
    "Version/18.1 Safari/605",
  ]) {
    await reopenAs(ua);
    assert.equal(el("a"), null);
    assert.ok(button("Copy link"));
    assert.doesNotMatch(page(), /Install app/);
    locked();
  }
  navigator.userAgentData = {
    brands: [{ brand: "Chromium" }, { brand: "Microsoft Edge" }],
  };
  await reopenAs(chromeDesktop);
  assert.ok(button("Copy link"));
  locked();
});

test("A Hindi phone can switch the installation screen to English", async () => {
  Object.defineProperty(navigator, "language", {
    configurable: true,
    value: "hi-IN",
  });
  await reopenAs(chromeAndroid);
  assert.ok(button("इंस्टॉल कैसे करें"));
  await press("English");
  await press("How to install");
  assert.match(page(), /Chrome/);
  locked();
});

test("Native install cancellation, failure and success all keep the tab locked", async () => {
  await unmount();
  navigator.install = async () => {
    throw new DOMException("Dismissed", "AbortError");
  };
  await mount();
  await press("Install app");
  assert.match(page(), /Installation cancelled/);
  locked();
  navigator.install = async () => {
    throw Error("Unavailable");
  };
  await press("Install app");
  assert.ok(el(".install-steps"));
  locked();
  navigator.install = async () => ({});
  await press("Install app");
  assert.match(page(), /Open JebBoli/);
  locked();
});

test("The launch check works with blocked local storage and ignores fullscreen tabs and embedded frames", async () => {
  await unmount();
  const descriptor = Object.getOwnPropertyDescriptor(window, "localStorage");
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    get() {
      throw new DOMException("Blocked", "SecurityError");
    },
  });
  try {
    window.matchMedia = (query) => ({
      matches: query === "(display-mode: fullscreen)",
    });
    await mount();
    locked();
    await unmount();
    dom.reconfigure({ windowTop: {} });
    navigator.standalone = true;
    await mount();
    locked();
    dom.reconfigure({ windowTop: window });
    await act(async () => window.dispatchEvent(new Event("focus")));
    await settle();
    assert.ok(el(".welcome"));
  } finally {
    dom.reconfigure({ windowTop: window });
    Object.defineProperty(window, "localStorage", descriptor);
  }
});

test("An installed launch never inserts a second logo before the first screen or a saved dashboard", async () => {
  await unmount();
  display.matches = true;
  const added = [];
  const observer = new window.MutationObserver((records) => {
    for (const record of records)
      for (const node of record.addedNodes) {
        if (node instanceof HTMLElement) added.push(node);
      }
  });
  observer.observe(el("#root"), { childList: true });
  try {
    for (const destination of [".welcome", ".shell"]) {
      added.length = 0;
      await mount();
      const firstScreen = added.findIndex((node) => node.matches(destination));
      assert.ok(firstScreen > 0, destination);
      for (const node of added.slice(0, firstScreen)) {
        assert.ok(node.matches('main[aria-busy="true"]'));
        assert.ok(node.querySelector('[role="status"]'));
        assert.equal(node.querySelector("img,svg,picture"), null);
      }
      assert.ok(el(destination));
      assert.equal(el(".opening, .install-start"), null);
      if (destination === ".welcome") {
        await press("हिंदी");
        await unmount();
      }
    }
    assert.ok(el(".dashboard"));
    assert.equal(document.documentElement.lang, "hi-IN");
  } finally {
    observer.disconnect();
  }
});

test("A blocked launch keeps the retry action and does not replay the splash", async (t) => {
  const failOnce = t.mock.method(
    IDBDatabase.prototype,
    "transaction",
    () => {
      throw new Error("BLOCKED");
    },
    { times: 1 },
  );
  await setStandalone();
  assert.match(el('[role="alert"]').textContent, /Close the other tabs/);
  assert.match(page(), /बाकी टैब बंद करें/);
  assert.equal(el("main img"), null);
  failOnce.mock.restore();
  await press("Retry · फिर कोशिश करें");
  assert.ok(el(".welcome"));
});

test("The ledger stays private in a browser tab and persists in the same installed profile", async () => {
  await setStandalone();
  await press("English");
  await press("Income", ".dock");
  await fill("#money", "817");
  await press("Review entry");
  await press("Save entry");
  await setStandalone(false);
  locked();
  assert.doesNotMatch(page(), /817/);
  await unmount();
  window.localStorage.setItem("jebboli.entry.v1", "browser");
  await mount();
  locked();
  assert.doesNotMatch(page(), /817/);
  await setStandalone();
  assert.equal(el(".balance-amount").textContent, "₹817");
  assert.equal((await readLedger()).rows.length, 1);
});

test("English keypad, decimal paise, double save, edit, refresh, cancellation and delete", async () => {
  await setStandalone();
  await press("English");
  await press("Expense", ".dock");
  for (const key of ["5", "0", "Decimal point", "2", "5"])
    await press(key, ".keys");
  await press(el("button.field"));
  await press("Fuel", "dialog");
  await press("Review entry");
  assert.match(page(), /₹50\.25/);
  assert.equal((await readLedger()).rows.length, 0);
  const save = button("Save entry");
  await act(async () => {
    save.click();
    save.click();
  });
  await settle();
  assert.equal((await readLedger()).rows.length, 1);
  assert.match(el(".report-net").textContent, /−₹50\.25/);
  await press("Back to home");
  await press(el("button.ledger-row"));
  await press("Edit entry");
  await fill("#money", "60.05");
  await press("Review changes");
  await press("Save changes");
  assert.match(el(".report-net").textContent, /−₹60\.05/);
  await unmount();
  await mount();
  assert.equal(el(".balance-amount").textContent, "−₹60.05");
  await press(el("button.ledger-row"));
  await press("Delete entry");
  await press("Keep entry", "dialog");
  assert.equal((await readLedger()).rows.length, 1);
  await press("Delete entry");
  await press("Delete entry", "dialog");
  assert.equal((await readLedger()).rows.length, 0);
  assert.equal(el("main h1").textContent, "History");
});
test("Hindi numeric input, invalid amount, edit back navigation, switching languages preserves data", async () => {
  await setStandalone();
  await press("हिंदी");
  await press("कमाई", ".dock");
  await fill("#money", "०");
  await press("हिसाब जाँचें");
  assert.ok(el('[role="alert"]'));
  await fill("#money", "५००");
  await press("हिसाब जाँचें");
  await press("सेव करें");
  await press("होम पर जाएँ");
  assert.equal(el(".balance-amount").textContent, "₹500");
  await press(el(".ledger-row"));
  await press("हिसाब बदलें");
  await fill("#money", "६००");
  await press("बदलाव जाँचें");
  await press("वापस जाएँ", ".page-title");
  await press("वापस जाएँ", ".page-title");
  assert.ok(el(".detail-page"));
  await press("वापस जाएँ", ".page-title");
  await press("भाषा बदलें", ".mobile-brand");
  await press("English", "dialog");
  assert.equal(document.documentElement.lang, "en-IN");
  assert.equal(el(".balance-amount").textContent, "₹500");
});
test("Missing mic: typed fallback retains invalid input, then submits a review, edits a batch and saves", async () => {
  await setStandalone();
  await press("English");
  await press("Tap to speak", ".dock");
  await press("Use microphone", "dialog");
  assert.ok(el("dialog textarea"));
  await act(async () => {
    el("details").open = true;
  });
  await fill("textarea", "I spent -50 on tea");
  await press("Check entries", "form");
  assert.equal(el("textarea").value, "I spent -50 on tea");
  await fill(
    "textarea",
    "I earned 500, spent 100 on vegetables and 50 on petrol.",
  );
  await press("Check entries", "form");
  assert.equal(document.querySelectorAll(".review-line").length, 3);
  await press(document.querySelectorAll(".review-line .ledger-row")[2]);
  await fill("#money", "60");
  await press("Review changes");
  await press("Save all 3 entries");
  assert.equal(el(".report-net b").textContent, "₹340");
  await press("Back to home");
  await press("Reports", ".mobile-nav");
  await press("Monthly", ".tabs");
  assert.equal(el(".report-net b").textContent, "₹340");
  await press(el(".bar-row"));
  assert.equal(document.querySelectorAll(".ledger-row").length, 1);
  await press("Clear");
  assert.equal(document.querySelectorAll(".ledger-row").length, 3);
});
test("Offline manual Hindi flow, hidden amounts and language survive reopening", async () => {
  Object.defineProperty(navigator, "onLine", {
    value: false,
    configurable: true,
  });
  await act(async () => {
    window.dispatchEvent(new Event("offline"));
  });
  await setStandalone();
  await press("हिंदी");
  assert.ok(el(".offline"));
  await press("खर्च", ".dock");
  await fill("#money", "१२३.४५");
  await press("हिसाब जाँचें");
  await press("सेव करें");
  await press("होम पर जाएँ");
  await press("रकम छिपाएँ");
  await unmount();
  await mount();
  assert.ok(!page().includes("123.45"));
  assert.equal(document.documentElement.lang, "hi-IN");
  await press("रिपोर्ट", ".mobile-nav");
  assert.ok(!page().includes("123.45"));
  assert.equal(el(".bar-track"), null);
  await press("होम", ".mobile-nav");
  await press("रकम दिखाएँ");
  assert.equal(el(".balance-amount").textContent, "−₹123.45");
});
test("Recognition consent, stale speech cancellation and read-only answers", async () => {
  let mic,
    aborted = 0;
  window.SpeechRecognition = class {
    constructor() {
      mic = this;
    }
    start() {}
    stop() {}
    abort() {
      aborted++;
    }
  };
  await setStandalone();
  await press("English");
  await press("Tap to speak", ".dock");
  assert.equal(mic, undefined);
  await press("Use microphone", "dialog");
  assert.equal(mic.lang, "en-IN");
  const emit = mic.onresult;
  await act(async () => {
    emit({ results: [{ isFinal: false, 0: { transcript: "₹500" } }] });
  });
  assert.match(page(), /₹500/);
  const { profile } = await readLedger();
  await preferences(profile.epoch, { consent: false });
  await act(async () => {
    window.dispatchEvent(new Event("focus"));
  });
  await settle();
  assert.ok(aborted);
  assert.ok(el(".dashboard"));
  await act(async () =>
    emit({ results: [{ isFinal: true, 0: { transcript: "I earned 500" } }] }),
  );
  assert.equal(el(".review-page"), null);
  await press("Tap to speak", ".dock");
  await press("Use microphone", "dialog");
  await act(async () =>
    mic.onresult({
      results: [
        { isFinal: true, 0: { transcript: "How much did I spend today?" } },
      ],
    }),
  );
  assert.match(page(), /No new entries were added/);
  assert.equal((await readLedger()).rows.length, 0);
});
async function speechSession(hindi = false) {
  let mic;
  window.SpeechRecognition = class {
    constructor() {
      mic = this;
    }
    start() {}
    stop() {}
    abort() {}
  };
  await setStandalone();
  await press(hindi ? "हिंदी" : "English");
  await press(hindi ? "बोलने के लिए दबाएँ" : "Tap to speak", ".dock");
  await press(hindi ? "माइक इस्तेमाल करें" : "Use microphone", "dialog");
  assert.equal(mic.lang, hindi ? "hi-IN" : "en-IN");
  return {
    result: (transcript, isFinal = true) =>
      act(async () =>
        mic.onresult({ results: [{ isFinal, 0: { transcript } }] }),
      ),
    end: () => act(async () => mic.onend()),
    noSpeech: () => act(async () => mic.onerror({ error: "no-speech" })),
  };
}
test("Hinglish voice keeps ₹500 and waits for the Hindi choice, review and save", async () => {
  const mic = await speechSession(true);
  await mic.result("aaj maine 500 rupye");
  assert.match(el("dialog").textContent, /कमाई या खर्च\?/);
  assert.match(el("dialog").textContent, /₹500/);
  assert.equal((await readLedger()).rows.length, 0);
  await press("खर्च", "dialog");
  assert.match(el(".review-page").textContent, /₹500/);
  assert.equal((await readLedger()).rows.length, 0);
  await press("सेव करें");
  const { rows } = await readLedger();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, "expense");
  assert.equal(rows[0].amountPaise, 50000);
  assert.equal(rows[0].source, "voice");
  assert.equal(rows[0].category, "other");
  assert.doesNotMatch(JSON.stringify(rows), /rupye/);
});
test("Hindi heard in English mode can be cancelled or assigned to income", async () => {
  const mic = await speechSession();
  await mic.result("आज मैंने पाँच सौ रुपये");
  assert.match(el("dialog").textContent, /Income or expense\?/);
  await press("Cancel", "dialog");
  assert.equal(el("dialog"), null);
  assert.equal((await readLedger()).rows.length, 0);
  await press("Tap to speak", ".dock");
  await mic.result("aaj maine 500 rupye");
  await press("Income", "dialog");
  await press("Save entry");
  const { rows } = await readLedger();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, "income");
  assert.equal(rows[0].amountPaise, 50000);
});
const dailyPurchases =
  "आज मैं ₹45 का डोसा खाया 400 का मेट्रो में रिचार्ज करवाया और उसके ₹35 का बिरयानी खाया";
const reviewTitles = () =>
  Array.from(
    document.querySelectorAll(".review-line .row-copy b"),
    (node) => node.textContent,
  );
test("A spoken list shows three named expenses and saves only once after review", async () => {
  const mic = await speechSession(true);
  await mic.result("आज मैं ₹45 का डोसा खाया", false);
  await mic.result(dailyPurchases);
  assert.equal(el("dialog"), null);
  assert.deepEqual(reviewTitles(), ["डोसा", "मेट्रो रिचार्ज", "बिरयानी"]);
  assert.deepEqual(
    Array.from(
      document.querySelectorAll(".review-line small"),
      (n) => n.textContent,
    ),
    ["खाना", "यात्रा", "खाना"],
  );
  assert.equal(el(".report-net span").textContent, "कुल खर्च");
  assert.equal(el(".report-net b").textContent, "₹480");
  assert.equal((await readLedger()).rows.length, 0);
  const save = button("सभी 3 हिसाब सेव करें");
  await act(async () => {
    save.click();
    save.click();
  });
  await settle();
  const { rows } = await readLedger();
  assert.deepEqual(
    rows
      .map((row) => [row.amountPaise, row.category])
      .sort((a, b) => a[0] - b[0]),
    [
      [3500, "food"],
      [4500, "food"],
      [40000, "travel"],
    ],
  );
  assert.ok(
    rows.every((row) => row.kind === "expense" && row.source === "voice"),
  );
  assert.doesNotMatch(
    JSON.stringify(rows),
    /डोसा|बिरयानी|metroRecharge|biryani|names|transcript/,
  );
  await unmount();
  await mount();
  assert.equal(el(".balance-amount").textContent, "−₹480");
});

test("Item names follow their own entries through edits, deletion and discard", async () => {
  const mic = await speechSession();
  await mic.result(dailyPurchases);
  assert.deepEqual(reviewTitles(), ["Dosa", "Metro recharge", "Biryani"]);
  await press(document.querySelectorAll(".review-line .ledger-row")[1]);
  await fill("#money", "300");
  await press("Review changes");
  assert.equal(el(".report-net b").textContent, "₹380");
  assert.deepEqual(reviewTitles(), ["Dosa", "Metro recharge", "Biryani"]);
  await press("Delete Dosa");
  await press("Delete", "dialog");
  assert.deepEqual(reviewTitles(), ["Metro recharge", "Biryani"]);
  assert.equal(el(".report-net b").textContent, "₹335");
  await press(document.querySelectorAll(".review-line .ledger-row")[0]);
  await press("Income");
  await press("Review changes");
  assert.deepEqual(reviewTitles(), ["Work", "Biryani"]);
  assert.equal(el(".report-net b").textContent, "+₹265");
  await press("Discard");
  assert.equal((await readLedger()).rows.length, 0);
});

test("A stopped list can be checked in one tap and an unclear list is retained for correction", async () => {
  const mic = await speechSession(true);
  await mic.result(dailyPurchases, false);
  await mic.end();
  assert.equal(el("textarea").value, dailyPurchases);
  assert.equal(el(".review-page"), null);
  await press("हिसाब जाँचें", "form");
  assert.equal(el(".report-net b").textContent, "₹480");
  await press("रद्द करें");
  await press("बोलने के लिए दबाएँ", ".dock");
  const unknown = dailyPurchases.replace("मेट्रो", "अज्ञात");
  await mic.result(unknown);
  assert.match(el("dialog").textContent, /हर रकम के साथ/);
  await press("हिसाब जाँचें", "form");
  assert.match(el("dialog [role=alert]").textContent, /हर रकम के साथ/);
  assert.equal(el("textarea").value, unknown);
  assert.equal(el(".review-page"), null);
  assert.equal((await readLedger()).rows.length, 0);
  await fill("textarea", dailyPurchases);
  await press("हिसाब जाँचें", "form");
  assert.equal(el(".report-net b").textContent, "₹480");
  assert.equal(el("dialog, .toast"), null);
  assert.equal((await readLedger()).rows.length, 0);
});

const mealWithTwoPrices = "रात में ₹40 का डोसा खाया 90 रुपए का";
test("Two dosa prices offer both buttons in Hindi and only the selected expense can be saved", async () => {
  const mic = await speechSession(true);
  await mic.result(mealWithTwoPrices);
  assert.equal(el("dialog h2").textContent, "सही रकम कौन सी है?");
  assert.ok(button("₹40", "dialog"));
  assert.ok(button("₹90", "dialog"));
  assert.equal(el(".review-page, dialog textarea, dialog [role=alert]"), null);
  assert.equal((await readLedger()).rows.length, 0);
  await press("₹90", "dialog");
  assert.equal(el("dialog"), null);
  assert.equal(el(".review-page .single h2").textContent, "खाना");
  assert.equal(el(".review-page .expense").textContent, "−₹90");
  assert.doesNotMatch(page(), /₹40/);
  assert.equal((await readLedger()).rows.length, 0);
  await press("सेव करें");
  const { rows } = await readLedger();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, "expense");
  assert.equal(rows[0].amountPaise, 9000);
  assert.equal(rows[0].source, "voice");
  assert.equal(rows[0].category, "food");
  assert.doesNotMatch(JSON.stringify(rows), /डोसा|₹40/);
});

test("The English price prompt supports cancel, correct, manual amount and retry", async () => {
  const mic = await speechSession();
  await mic.result(mealWithTwoPrices);
  assert.equal(el("dialog h2").textContent, "Which amount is right?");
  await press("Cancel", "dialog");
  assert.equal(el("dialog"), null);
  await press("Tap to speak", ".dock");
  await mic.result(mealWithTwoPrices);
  await press("Edit my words", "dialog");
  assert.equal(el("textarea").value, mealWithTwoPrices);
  await fill("textarea", "I had a dosa for 70 rupees");
  await press("Check entries", "form");
  assert.equal(el(".review-page .expense").textContent, "−₹70");
  await press("Discard");
  await press("Tap to speak", ".dock");
  await mic.result(mealWithTwoPrices);
  await press("Enter a different amount", "dialog");
  assert.equal(el("#money").value, "");
  await fill("#money", "80");
  await press("Review entry");
  assert.equal(el(".review-page .expense").textContent, "−₹80");
  assert.equal(el(".review-page .single h2").textContent, "Food");
  await press("Discard");
  await press("Tap to speak", ".dock");
  await mic.result("I spent ₹40 on dosa or ₹90");
  await press("Say it again", "dialog");
  await mic.result("₹40 का डोसा खाया");
  assert.equal(el(".review-page .expense").textContent, "−₹40");
  assert.equal((await readLedger()).rows.length, 0);
});

test("An interim two-price transcript stays editable until checked, including selection of the first price", async () => {
  const mic = await speechSession(true);
  await mic.result(mealWithTwoPrices, false);
  await mic.end();
  assert.equal(el("textarea").value, mealWithTwoPrices);
  assert.equal(el(".price-choices, .review-page"), null);
  await press("हिसाब जाँचें", "form");
  await press("₹40", "dialog");
  assert.equal(el(".review-page .expense").textContent, "−₹40");
  assert.equal((await readLedger()).rows.length, 0);
  await press("सेव करें");
  const { rows } = await readLedger();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].amountPaise, 4000);
  assert.equal(rows[0].source, "tap");
});

test("The price prompt hides values and clears its transcript on a privacy change", async () => {
  const mic = await speechSession();
  await mic.result(mealWithTwoPrices);
  const { profile } = await readLedger();
  await preferences(profile.epoch, { hidden: true });
  await act(async () => window.dispatchEvent(new Event("focus")));
  await settle();
  assert.equal(el("dialog"), null);
  await press("Tap to speak", ".dock");
  await mic.result(mealWithTwoPrices);
  assert.doesNotMatch(
    el("dialog").outerHTML,
    /40|90|डोसा|Edit my words|Listen/,
  );
  assert.equal(el(".price-choices, textarea"), null);
  await press("Show amounts", "dialog");
  assert.ok(button("₹90", "dialog"));
  assert.equal((await readLedger()).rows.length, 0);
});

test("Interim speech stays editable after Stop and no-speech, never a final command", async () => {
  const mic = await speechSession();
  await mic.result("I earned 500", false);
  await press("Stop and review");
  await mic.end();
  assert.equal(el("dialog textarea").value, "I earned 500");
  assert.equal(el(".review-page"), null);
  await press("Try again", "dialog");
  await mic.result("I spent", false);
  await mic.result("I spent 500", false);
  await mic.noSpeech();
  assert.equal(el("dialog textarea").value, "I spent 500");
  assert.equal((await readLedger()).rows.length, 0);
  await fill("textarea", "500");
  await press("Check entries", "form");
  await press("Expense", "dialog");
  await press("Save entry");
  const { rows } = await readLedger();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].source, "tap");
  assert.equal(rows[0].amountPaise, 50000);
});
test("Unsupported final speech can be corrected, and hiding amounts clears the correction", async () => {
  const mic = await speechSession();
  await mic.result("aaj maine 500 rupye aur 20");
  assert.equal(el("dialog textarea").value, "aaj maine 500 rupye aur 20");
  await press("Check entries", "form");
  assert.equal(el("dialog textarea").value, "aaj maine 500 rupye aur 20");
  const { profile } = await readLedger();
  await preferences(profile.epoch, { hidden: true });
  await act(async () => window.dispatchEvent(new Event("focus")));
  await settle();
  assert.equal(el("dialog"), null);
  await press("Tap to speak", ".dock");
  await mic.result("aaj maine 500 rupye", false);
  assert.doesNotMatch(el(".transcript").textContent, /500/);
  await mic.result("aaj maine 500 rupye");
  assert.doesNotMatch(el("dialog").textContent, /500/);
  assert.equal((await readLedger()).rows.length, 0);
});
test("A second tab adding an entry while erase confirmation is open prevents deletion", async () => {
  await setStandalone();
  await press("English");
  await press("Settings", ".mobile-nav");
  await press("Erase all records");
  const { profile } = await readLedger();
  await commit({
    epoch: profile.epoch,
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    type: "add",
    source: "tap",
    day: indiaDay(new Date()),
    lines: [{ kind: "income", category: "work", amountPaise: 100 }],
  });
  await press("Erase all records", "dialog");
  assert.equal((await readLedger()).rows.length, 1);
  assert.match(page(), /Entries changed/);
});
async function selectBackup(text, size = Buffer.byteLength(text)) {
  const input = el('input[type="file"]');
  assert.ok(input);
  Object.defineProperty(input, "files", {
    configurable: true,
    value: [{ size, text: async () => text }],
  });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
}
function validBackup() {
  const at = new Date().toISOString();
  return JSON.stringify({
    format: "voice-ledger",
    version: 1,
    currency: "INR",
    exportedAt: at,
    entries: [
      {
        id: "receipt01:0",
        kind: "income",
        category: "work",
        amountPaise: 50000,
        source: "tap",
        day: indiaDay(new Date()),
        revision: 1,
        createdAt: at,
        updatedAt: at,
      },
    ],
  });
}
test("Backup preview, cancellation, restore, overwrite prevention and private download", async (t) => {
  await setStandalone();
  await press("English");
  await press("Settings", ".mobile-nav");
  await press("Backup & restore");
  assert.equal(button("Download backup").disabled, true);
  const contents = validBackup();
  await selectBackup(contents);
  assert.equal(el("main h1").textContent, "Check backup");
  assert.match(page(), /₹500/);
  assert.equal((await readLedger()).rows.length, 0);
  await press("Cancel");
  assert.equal((await readLedger()).rows.length, 0);
  await selectBackup(contents);
  await press("Restore entries");
  assert.match(page(), /Entries restored/);
  assert.deepEqual((await readLedger()).rows, JSON.parse(contents).entries);
  await press("Cancel", "dialog");
  await press("Choose a backup file");
  assert.match(el("dialog").textContent, /This ledger has entries/);
  await press("Done", "dialog");
  await press("Download backup");
  assert.match(el("dialog").textContent, /no password/);
  let saved, filename;
  t.mock.method(URL, "createObjectURL", (blob) => {
    saved = blob;
    return "blob:https://ledger.test/test";
  });
  t.mock.method(window.HTMLAnchorElement.prototype, "click", function () {
    filename = this.download;
  });
  await press("Download file", "dialog");
  assert.equal(filename, "ledger-" + indiaDay(new Date()) + ".json");
  assert.equal(saved.type, "application/json");
  const parsed = JSON.parse(await saved.text());
  assert.deepEqual(parsed.entries, JSON.parse(contents).entries);
  assert.deepEqual(Object.keys(parsed).sort(), [
    "currency",
    "entries",
    "exportedAt",
    "format",
    "version",
  ]);
  assert.match(el("dialog").textContent, /File ready/);
});
test("Bad or oversized backup files can be retried, and an intervening entry blocks a restore", async () => {
  await setStandalone();
  await press("English");
  await press("Settings", ".mobile-nav");
  await press("Backup & restore");
  await selectBackup('{"format":42}');
  assert.match(el("dialog").textContent, /Invalid backup/);
  const contents = validBackup();
  await selectBackup(contents, 16777217);
  assert.match(el("dialog").textContent, /Invalid backup/);
  await selectBackup(contents);
  assert.equal(el("main h1").textContent, "Check backup");
  const { profile } = await readLedger();
  await commit({
    id: crypto.randomUUID(),
    epoch: profile.epoch,
    source: "tap",
    type: "add",
    day: indiaDay(new Date()),
    at: new Date().toISOString(),
    lines: [{ kind: "expense", category: "food", amountPaise: 12025 }],
  });
  await press("Restore entries");
  assert.match(el("dialog").textContent, /This ledger has entries/);
  const current = await readLedger();
  assert.equal(current.rows.length, 1);
  assert.equal(current.rows[0].amountPaise, 12025);
});
test("Cleared, future and corrected dates cannot silently reuse the old date", async () => {
  await setStandalone();
  await press("English");
  await press("Expense", ".dock");
  await fill("#money", ".05");
  const today = indiaDay(new Date());
  const input = 'input[type="date"]';
  for (const invalid of ["", "9999-12-31"]) {
    await fill(input, invalid);
    await press("Review entry");
    assert.ok(el('[role="alert"]'));
    assert.equal(el(".review-page"), null);
    assert.equal((await readLedger()).rows.length, 0);
    await fill(input, today);
  }
  await press("Review entry");
  await press("Save entry");
  const { rows } = await readLedger();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].day, today);
  assert.equal(rows[0].amountPaise, 5);
});
test("When a second tab masks a pending edit, Back cannot reveal its previous amount", async () => {
  await setStandalone();
  await press("English");
  await press("Income", ".dock");
  await fill("#money", "345.26");
  await press("Review entry");
  await press("Save entry");
  await press("Back to home");
  await press(el(".ledger-row"));
  await press("Edit entry");
  await fill("#money", "112.22");
  await press("Review changes");
  const { profile } = await readLedger();
  await preferences(profile.epoch, { hidden: true });
  await act(async () => window.dispatchEvent(new Event("focus")));
  await settle();
  assert.doesNotMatch(page(), /345\.26|112\.22/);
  assert.ok(button("Save changes").disabled);
  assert.ok(button("Edit entry").disabled);
  await press("Back", ".page-title");
  assert.ok(el(".detail-page"));
  assert.equal(el("#money"), null);
  assert.doesNotMatch(page(), /345\.26|112\.22/);
  assert.equal((await readLedger()).rows[0].amountPaise, 34526);
});
test("Moving to the background cancels the mic, clears the transcript and ignores late input", async () => {
  let mic,
    aborted = 0;
  window.SpeechRecognition = class {
    constructor() {
      mic = this;
    }
    start() {}
    stop() {}
    abort() {
      aborted++;
    }
  };
  await setStandalone();
  await press("English");
  await press("Tap to speak", ".dock");
  await press("Use microphone", "dialog");
  const send = mic.onresult;
  await act(async () =>
    send({ results: [{ isFinal: false, 0: { transcript: "fifty rupees" } }] }),
  );
  assert.match(page(), /fifty rupees/);
  try {
    Object.defineProperty(document, "hidden", {
      value: true,
      configurable: true,
    });
    await act(async () =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    assert.equal(aborted, 1);
    assert.doesNotMatch(page(), /fifty rupees/);
    assert.ok(document.body.classList.contains("away"));
    await act(async () =>
      send({ results: [{ isFinal: true, 0: { transcript: "I earned 500" } }] }),
    );
    assert.ok(el(".dashboard"));
    assert.equal((await readLedger()).rows.length, 0);
  } finally {
    delete document.hidden;
    await act(async () =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await settle();
  }
  assert.ok(!document.body.classList.contains("away"));
});
