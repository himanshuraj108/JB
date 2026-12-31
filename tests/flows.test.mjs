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
beforeEach(async () => {
  const { profile } = await initialize();
  await reset(profile.epoch);
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    value: true,
  });
  window.localStorage.clear();
  delete window.matchMedia;
  delete navigator.standalone;
  delete navigator.install;
  delete navigator.getInstalledRelatedApps;
  delete navigator.language;
  delete navigator.userAgent;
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

test("The logo is just the mark in both languages and remains accessible", async () => {
  const light = "/icons/ledger-light.svg",
    regular = "/icons/ledger.svg";
  assert.equal(el(".install-cover header img").getAttribute("src"), light);
  assert.equal(el(".phone-app img").getAttribute("src"), regular);
  assert.equal(el(".phone-app").textContent.trim(), "");
  await press("हिंदी");
  assert.equal(el(".install-cover header img").alt, "जेब बोली");
  await press("ब्राउज़र में जारी रखें");
  assert.equal(el(".cover-content h1 img").getAttribute("src"), light);
  await press("English");
  assert.equal(el(".mobile-brand img").getAttribute("src"), light);
  assert.equal(el(".desktop-header img").getAttribute("src"), regular);
  assert.equal(el(".desktop-header img").alt, "JebBoli");
  await press("Settings", ".mobile-nav");
  await press("Install app");
  assert.equal(el("main img").getAttribute("src"), regular);
});

test("A new visitor must decide first. Browser choice survives a reload and Settings offers installation", async () => {
  assert.ok(el(".install-start"));
  assert.ok(!el(".welcome, .shell"));
  assert.equal(window.localStorage.length, 0);
  await press("Install app");
  assert.ok(el(".install-steps"));
  assert.ok(!el(".welcome, .shell"));
  await press("Back");
  assert.ok(!el(".install-steps"));
  await press("Continue in browser");
  await press("English");
  await unmount();
  await mount();
  assert.ok(el(".shell"));
  assert.ok(!el(".install-start"));
  await press("Settings", ".mobile-nav");
  await press("Install app");
  assert.ok(el(".install-steps"));
  await offerInstall(async () => ({ outcome: "accepted" }));
  await press("Install app");
  assert.match(page(), /JebBoli is installed/);
  await press("Back to settings");
  assert.doesNotMatch(page(), /Install app/);
});

test("Browser users can install from the language screen without having to choose a language", async () => {
  await press("हिंदी");
  await press("ब्राउज़र में जारी रखें");
  assert.ok(el(".welcome"));
  await press("ऐप इंस्टॉल करें", ".welcome");
  assert.match(el("dialog").textContent, /होम स्क्रीन पर जोड़ें/);
  await press("वापस जाएँ", "dialog");
  assert.ok(!el("dialog"));
  let calls = 0;
  await offerInstall(async () => {
    calls++;
    return { outcome: "accepted" };
  });
  await press("ऐप इंस्टॉल करें", ".welcome");
  assert.equal(calls, 1);
  assert.ok(el(".welcome"));
  assert.ok(!el(".browser-install"));
  await press("English");
  assert.ok(el(".dashboard"));
  assert.ok(!el(".browser-install"));
});

test("Mobile and desktop Home offer direct installation, support cancellation and hide after acceptance", async () => {
  await press("Continue in browser");
  await press("English");
  await unmount();
  await mount();
  assert.ok(button("Install app", ".mobile-brand"));
  assert.ok(button("Install app", ".desktop-header"));
  let calls = 0;
  await offerInstall(async () => {
    calls++;
    return { outcome: "dismissed" };
  });
  await press("Install app", ".mobile-brand");
  assert.equal(calls, 1);
  assert.ok(el(".dashboard"));
  assert.match(page(), /Installation cancelled/);
  assert.ok(button("Install app", ".mobile-brand"));
  await offerInstall(async () => {
    calls++;
    return { outcome: "accepted" };
  });
  await press("Install app", ".desktop-header");
  assert.equal(calls, 2);
  assert.ok(el(".dashboard"));
  assert.ok(!el(".browser-install"));
  await press("Settings", ".mobile-nav");
  assert.doesNotMatch(page(), /Install app/);
});

test("Home offers manual instructions in place and an external installation closes the guide", async () => {
  await press("Continue in browser");
  await press("हिंदी");
  await press("ऐप इंस्टॉल करें", ".mobile-brand");
  assert.ok(el("dialog .install-steps"));
  assert.ok(el(".dashboard"));
  await press("वापस जाएँ", "dialog");
  assert.ok(!el("dialog"));
  await press("ऐप इंस्टॉल करें", ".desktop-header");
  assert.ok(el("dialog .install-steps"));
  await act(async () => {
    window.dispatchEvent(new Event("appinstalled"));
  });
  assert.ok(!el("dialog, .browser-install"));
  assert.ok(el(".dashboard"));
  await press("सेटिंग्स", ".mobile-nav");
  assert.doesNotMatch(page(), /ऐप इंस्टॉल करें/);
  await press("होम", ".mobile-nav");
  await offerInstall(async () => ({ outcome: "dismissed" }));
  assert.ok(button("ऐप इंस्टॉल करें", ".mobile-brand"));
  assert.ok(!el("dialog"));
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
  assert.ok(!el(".welcome, .shell"));
  assert.equal(window.localStorage.length, 0);
  await press("Install app");
  assert.equal(calls, 1);
  assert.ok(el(".install-steps"));
  await offerInstall(
    async () => undefined,
    Promise.resolve({ outcome: "accepted" }),
  );
  await press("Install app");
  assert.ok(el(".welcome"));
  await press("English");
  await unmount();
  await mount();
  await press("Settings", ".mobile-nav");
  assert.doesNotMatch(page(), /Install app/);
  await offerInstall(async () => ({ outcome: "dismissed" }));
  assert.ok(button("Install app"));
});

test("A prompt received before hydration stays available after continuing in the browser", async () => {
  await unmount();
  await import("../instrumentation-client.ts");
  let calls = 0;
  await offerInstall(async () => {
    calls++;
    return { outcome: "accepted" };
  });
  await mount();
  await press("Continue in browser");
  await press("English");
  await press("Settings", ".mobile-nav");
  await press("Install app");
  assert.equal(calls, 0);
  await press("Install app");
  assert.equal(calls, 1);
  assert.match(page(), /JebBoli is installed/);
});

test("Installation from the browser menu opens the app and hides the Settings offer", async () => {
  await press("Install app");
  await act(async () => {
    window.dispatchEvent(new Event("appinstalled"));
  });
  await settle();
  assert.ok(el(".welcome"));
  await press("English");
  await press("Settings", ".mobile-nav");
  assert.doesNotMatch(page(), /Install app/);
});

test("Standalone display and iOS home screen launches skip the choice without a saved preference", async () => {
  for (const ios of [false, true]) {
    await unmount();
    window.localStorage.clear();
    navigator.standalone = ios;
    window.matchMedia = (query) => ({
      matches: !ios && query === "(display-mode: standalone)",
    });
    await mount();
    assert.ok(!el(".browser-install"));
    if (!ios) await press("English");
    assert.ok(el(".shell"));
    assert.ok(!el(".browser-install"));
    await press("Settings", ".mobile-nav");
    assert.doesNotMatch(page(), /Install app/);
  }
});

test("A matching installed web app bypasses the gate. A later uninstall restores the Settings option", async () => {
  await unmount();
  navigator.getInstalledRelatedApps = async () => [
    { platform: "webapp", url: "https://ledger.test/manifest.webmanifest" },
  ];
  await mount();
  assert.ok(el(".welcome"));
  await press("English");
  await press("Settings", ".mobile-nav");
  assert.doesNotMatch(page(), /Install app/);
  await unmount();
  navigator.getInstalledRelatedApps = async () => [];
  await mount();
  await press("Settings", ".mobile-nav");
  assert.ok(button("Install app"));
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

test("Hindi iPhone instructions and later installation from Hindi Settings", async () => {
  Object.defineProperty(navigator, "userAgent", {
    configurable: true,
    value: "iPhone",
  });
  await press("हिंदी");
  assert.equal(el("main").lang, "hi-IN");
  await press("ऐप इंस्टॉल करें");
  assert.match(page(), /Safari/);
  assert.match(page(), /होम स्क्रीन पर जोड़ें/);
  assert.ok(!el(".welcome, .shell"));
  await press("ब्राउज़र में जारी रखें");
  await press("हिंदी");
  await press("सेटिंग्स", ".mobile-nav");
  await press("ऐप इंस्टॉल करें");
  assert.match(page(), /Safari/);
  await press("सेटिंग्स पर लौटें");
  assert.ok(button("ऐप इंस्टॉल करें"));
});

test("A Hindi browser defaults to Hindi and the welcome screen can switch to English", async () => {
  await unmount();
  Object.defineProperty(navigator, "language", {
    configurable: true,
    value: "hi-IN",
  });
  Object.defineProperty(navigator, "userAgent", {
    configurable: true,
    value: "Android",
  });
  await mount();
  assert.ok(button("ब्राउज़र में जारी रखें"));
  await press("English");
  await press("Install app");
  assert.match(page(), /Chrome/);
  await press("Continue in browser");
  assert.ok(el(".welcome"));
});

test("Native install cancellation or failure cannot admit the user. Successful install can", async () => {
  await unmount();
  navigator.install = async () => {
    throw new DOMException("Dismissed", "AbortError");
  };
  await mount();
  await press("Install app");
  assert.match(page(), /Installation cancelled/);
  assert.ok(!el(".welcome, .shell"));
  navigator.install = async () => {
    throw Error("Unavailable");
  };
  await press("Install app");
  assert.ok(el(".install-steps"));
  assert.ok(!el(".welcome, .shell"));
  navigator.install = async () => ({});
  await press("Install app");
  assert.ok(el(".welcome"));
});

test("Denied localStorage still allows an explicit choice for this visit", async () => {
  await unmount();
  const descriptor = Object.getOwnPropertyDescriptor(window, "localStorage");
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    get() {
      throw new DOMException("Blocked", "SecurityError");
    },
  });
  try {
    await mount();
    await press("Continue in browser");
    await press("English");
    assert.ok(el(".shell"));
  } finally {
    Object.defineProperty(window, "localStorage", descriptor);
  }
});

test("An existing ledger is hidden until the visitor chooses and its data is preserved", async () => {
  await press("Continue in browser");
  await press("English");
  await press("Income", ".dock");
  await fill("#money", "817");
  await press("Review entry");
  await press("Save entry");
  await unmount();
  window.localStorage.clear();
  await mount();
  assert.ok(el(".install-start"));
  assert.doesNotMatch(page(), /817/);
  await press("Continue in browser");
  assert.equal(el(".balance-amount").textContent, "₹817");
  assert.equal((await readLedger()).rows.length, 1);
});

test("English keypad, decimal paise, double save, edit, refresh, cancellation and delete", async () => {
  await press("Continue in browser");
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
  await press("Continue in browser");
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
  await press("Continue in browser");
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
  await press("Continue in browser");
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
  await press("Continue in browser");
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
test("A second tab adding an entry while erase confirmation is open prevents deletion", async () => {
  await press("Continue in browser");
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
  await press("Continue in browser");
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
  await press("Continue in browser");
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
  await press("Continue in browser");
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
  await press("Continue in browser");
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
  await press("Continue in browser");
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
