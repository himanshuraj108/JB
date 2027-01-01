# JB

JebBoli · जेब बोली

**Version 1.3.5** · English and Hindi · India

JebBoli keeps the original Daily Ledger database and version 1 JSON backup format. Use the same browser profile and site address after upgrading to keep access to existing records. Export a backup before changing devices or hosting domains.

A mobile-first personal income and expense ledger for India. The app uses Next.js App Router, TypeScript, React and Tailwind CSS. Entries and ledger preferences stay in IndexedDB on the current device and browser profile. It has no account database, API key, analytics or paid recognition SDK.

## First visit and installation

Share [jebboli.vercel.app](https://jebboli.vercel.app/) for the first 100 users. There is no user counter, automatic domain switch or sign-up limit.

1. Open the link in Chrome. Inside Instagram, YouTube and other embedded browsers, tap **Open in Chrome**. If the phone blocks it, copy the address into Chrome. A desktop visitor in another browser can use **Copy link**.
2. Tap **Install app** or **ऐप इंस्टॉल करें** when Chrome offers installation. Otherwise **How to install** or **इंस्टॉल कैसे करें** shows device-specific steps. A late Chrome offer replaces the guide automatically. On an iPhone or iPad use **Share → Add to Home Screen** and enable **Open as Web App** when available.
3. On Android, select **Install**. If the only choice is **Create shortcut**, cancel and return to the guide. Chrome may take a moment to finish installing. Check **Settings → Apps** for JebBoli. The site checks for its own installed web app when Chrome supports detection. A browser shortcut alone does not appear in that list.
4. Launch JebBoli from the home screen or apps list. The first launch asks for the ledger language. Switch the installation instructions between English and हिंदी using the language button.

JebBoli uses the system launch screen and opens the ledger without repeating the logo. Standard icons have transparent margins. The Android adaptive icon has a white background to match the launch screen. Existing installations may keep the old icon until [Chrome updates the installed app](https://web.dev/articles/manifest-updates). Keep your site data because it contains your ledger.

The Android browser controls whether it can install a WebAPK. [Chrome can fall back to a shortcut](https://web.dev/learn/pwa/installation/#shortcuts) if its packaging service is unavailable. The [appinstalled event can arrive before installation completes](https://web.dev/learn/pwa/detection/). This build distinguishes that event from a positive installed-app check. The app manifest includes English and Hindi sample previews for Chrome’s install dialog.

Only a top-level standalone launch opens the ledger. A regular tab always shows installation or launch instructions, even after installation. The app ignores older browser choices. Browser hints and social referrers help select instructions locally. A custom tab can look like Chrome, so the Android steps include a second Chrome link. The link always uses the current site root and drops incoming parameters.

The launch check controls the interface. It cannot authenticate a device or verify a browser's identity. An app or operating system can block a handoff to Chrome. Some devices use separate storage for a home-screen app. Existing entries appear only when the same site storage is available. Keep a private backup before switching profiles, devices or addresses.

## Deploy on Vercel

1. Open [New Project](https://vercel.com/new) and import `himanshuraj108/JB` from GitHub.
2. Use the repository root (`./`) and production branch `main`. Leave the command and output overrides off. No environment variables or API keys are needed.
3. Tap **Deploy**. Open the production HTTPS address on your phone. Install and open JebBoli from its icon. Check that you can add and edit a test entry. Once Settings shows offline readiness, disconnect and reopen the installed app.

The **Other** preset in [vercel.json](vercel.json) is intentional. Vercel runs the Next.js static build on Node.js 24, checks the export and serves the files in `.vercel/output/static`. The build generates the response headers and service worker together, including a new script policy for each release. See [Vercel's Build Output API](https://vercel.com/docs/build-output-api).

Keep one production address. If you have entries on another address, export a backup there and restore it into an empty ledger on the new address. Keep the backup private and out of Git.

## Start locally

Use Node.js 24 with npm. Open a terminal in the folder that contains package.json.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Install through Chrome, launch the app window and choose English or हिंदी. Use `npm test` to simulate standalone launches without installing. A new ledger is empty. To see a three-entry example, open Settings, then How to use, then tap the sentence about 500 rupees. Tap Discard when you have checked it. The app only adds entries when you press Save.

## Quick check

1. Add ₹500 as Work income, ₹100 as a Food expense and ₹50 as a Fuel expense. The balance should be ₹350.
2. Change the language from the top of Home. Confirm that the same three rows appear after a reload.
3. Open Fuel in History, edit the amount to ₹60, review and save. The balance should now be ₹340.
4. Look at the monthly report and select Food to see its entries. The history filter can be cleared.
5. Under Settings, choose Backup & restore and download the file. Restore into a separate empty browser profile to check it. The file is plain JSON and anyone holding a copy can read it.

## आवाज़ से हिसाब

होम पर माइक दबाएँ और अनुमति देने से पहले जानकारी पढ़ें। “आज 50 रुपये चाय में खर्च किए” या “आज कितना खर्च हुआ?” बोलकर देखें। रकम जाँचें और फिर सेव करें। माइक उपलब्ध न हो तो कमाई या खर्च चुनकर रकम खुद भरें।

“रात में 120 रुपये का डोसा खाया” बोलने पर खाना श्रेणी में खर्च दिखेगा। एक ही चीज़ की दो कीमतें सुनाई दें तो सही रकम चुनें या दूसरी रकम भरें। हिसाब जाँचने के बाद ही **सेव करें** दबाएँ।

“45 का डोसा खाया 400 का मेट्रो रिचार्ज करवाया और फिर 35 की बिरयानी खाई” बोलकर देखें। तीनों खर्च और कुल ₹480 जाँचें। पेंसिल से किसी भी हिसाब को बदल सकते हैं। एक बार में चार तक हिसाब जोड़ सकते हैं।

## Voice and privacy

- “I had a dosa for 120 rupees” opens a Food expense for review. If two prices are recognised for a single meal, choose the right one, enter a different amount or correct the words. Only Save writes an entry.
- Try “45 on dosa, 400 on metro recharge and 35 on biryani”. When a pause or comma is missing, the app looks for a single complete reading of up to four entries. An unclear part keeps the entire list open for correction. Review shows recognised item names and a total for expense lists. The ledger stores the category and amount for each purchase, without these temporary names or the transcript.
- Try “I spent 50 rupees on tea”, “I earned 500, spent 100 on vegetables and 50 on petrol”, “How much did I spend today?” or “How much is left today?” Recognition accepts a limited set of phrases. A query never creates an entry.
- Say “aaj maine 500 rupye”, “आज मैंने पाँच सौ रुपये” or just “500”. Choose Income or Expense, check the amount and tap Save. The category starts as Other and can be changed during review. If the browser sends unclear or unfinished words, you can correct them before review. The app clears the correction field when you leave it or put the app in the background.
- Recognition uses the browser’s speech service after consent. The browser may send audio to its provider. The app never saves the recording or raw transcript. Dynamic readout and sample playback need an installed local voice for the selected language.
- The input language, screen labels and example phrases switch together. Phone permission prompts, dates in native pickers, installation and voices depend on the browser and device. Use HTTPS or localhost for voice and offline support.
- One browser profile shares one ledger. Hiding balances is a display feature. People who can use your browser can access its records. Clearing site data, switching origins or losing the phone can remove access. Back up often.
- India calendar dates use Asia/Kolkata. All money is stored in integer paise. Each entry accepts ₹0.01 through ₹9,99,999.99. The pilot supports 50,000 entries with backups up to 16 MiB.
- There is no bank connection, payments integration, automatic cloud sync, advertising or revenue collection.

## Check and build

```sh
npm run check
npm audit
npm run bench
npm run bench -- 49995
```

The check command runs TypeScript, the test suite, a production build and the export checks. The two optional benchmarks use an isolated in-memory database. The larger run adds five entries to 49,995, checks the totals, then verifies that an additional entry is refused. See [QA.md](QA.md) for results and device checks.

The build creates a static site in `out/`. Serve that directory at the root of a dedicated HTTPS origin. Opening index.html directly from a file manager will not load the app. The service worker is active only in a production build. It caches the application shell and same-origin assets. The ledger and backups stay outside the asset cache. Check Settings for the offline-ready status before disconnecting. Keep the same origin for future versions.

The same policy is written to `out/_headers` for other hosts that support this format. Verify the response headers on the live site. Test the production link in both Chrome and an embedded browser.

## Project map

| Path | Contents |
| --- | --- |
| app | Page, app shell, responsive styles and Tailwind theme |
| components/DailyLedger.tsx | Navigation, microphone lifecycle, confirmed commands and cross-tab refresh |
| components/Entries.tsx | Keypad, review, correction and deletion |
| components/Overview.tsx | Home, history, reports and saved summary |
| components/Preferences.tsx | Settings, privacy, backups and help |
| components/Install.tsx | First-visit screen and device-specific instructions |
| components/useInstallation.ts | Standalone launch checks, installation events and service worker registration |
| lib/installation.ts | Chrome handoff links and installation hints |
| instrumentation-client.ts | Captures early installation offers before React starts |
| components/Voice.tsx | Consent, listening, retry and voice results |
| lib | English and Hindi text, date helpers, speech adapters, phrase rules and IndexedDB |
| public | App icons, manifest, local fonts and their licences |
| scripts | Local launch, offline build and storage benchmark |
| tests | Ledger, calendar, translation, speech, database and component flow tests |
| checks | Generated assets, policy declarations and simulated offline behavior |
| examples/ledger.json | Fictional data for 30 December 2026. Use an empty profile and select that date in reports. |

Before a public pilot, test real speech input in both languages, microphone denial, offline reopening and download/restore on your target devices. The browser check used desktop Chrome. Automated microphone tests use simulated recognition events.
