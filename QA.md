# JebBoli 1.3.5 verification

1 January 2027 · Node.js 24.24.0

`NEXT_DEPLOYMENT_ID=dpl_TestProduction npm run check` passed with 112 application tests and 11 export tests.

- Tested three purchases in Hindi, Hinglish and English with missing separators. Review distinguishes two meals and a metro recharge and shows total spending. An unclear purchase keeps the list open for correction. Two different prices for one dosa still prompt for a choice.
- Checked editing, removing a row, recalculating totals, hiding amounts and double tapping Save. Item names stay in review. The ledger stores each confirmed expense without the temporary labels or raw text.
- Checked the production export in Chromium 141 at 320 × 568, 360 × 740, 393 × 805 and 412 × 850 in simulated standalone mode. Tested final speech results, two successive segments and an interrupted transcript followed by Check entries. Each run showed the expected three entries and retained the correct balance on reload.
- Speech was simulated. To check a real Android microphone, try “45 का डोसा खाया 400 का मेट्रो रिचार्ज करवाया और फिर 35 की बिरयानी खाई”. Confirm the three amounts and ₹480 total, then discard the test entries.

## Previous verification for 1.3.4

1 January 2027 · Node.js 24.24.0

`NEXT_DEPLOYMENT_ID=dpl_TestProduction npm run check` passed with 105 application tests and 11 export tests.

- A spoken meal with a single price goes to Food expense review. With two different prices for one meal, the user chooses. Tests cover prices before and after the food, item counts, paise, separate purchases, negative statements and incomplete batches.
- Tested both price buttons, editing, keypad entry, retry, cancellation and hidden amounts with simulated speech. Only Save writes to the ledger. An unfinished transcript still needs a tap on Check entries before the price choices appear.
- In a local Chromium 141 preview, tested Hindi and English at 320 × 568, 360 × 740 and 393 × 805 with simulated standalone mode and speech. Both prices fit and reloading showed the selected expense once.
- Real Android microphone recognition still needs an on-device check. Try “रात में 90 रुपये का डोसा खाया” and then “रात में 40 का डोसा खाया 90 रुपये का”. Verify the two choices in the second case and discard the test entries.

## Previous verification for 1.3.3

1 January 2027 · Node.js 24.24.0

`NEXT_DEPLOYMENT_ID=dpl_TestProduction npm run check` passed with 98 application tests and 11 export tests.

- Simulated standalone launches reach the language chooser or the saved Hindi dashboard without inserting a second logo. A blocked database still shows both languages and allows retry.
- The exported launch document uses the light color scheme and has no logo or image preload. The standard icons keep their transparent margins. The Android adaptive icon matches the white launch background. The artwork fits inside the safe circle and matches the previous logo pixel for pixel when composited on white.
- A physical Android launch still needs verification. After Chrome refreshes the installed icon, close the app fully and open it from the launcher with the phone in dark mode. Check for a single system splash with no black patch around the logo, then repeat offline.

## Previous verification for 1.3.2

31 December 2026 · Node.js 24.24.0

`NEXT_DEPLOYMENT_ID=dpl_TestProduction npm run check` passed with 96 application tests and 10 export tests.

- The parser recognises “aaj maine 500 rupye” and “आज मैंने पाँच सौ रुपये” in both interfaces. An amount alone needs a choice of income or expense, then explicit review and save. Tests exercise cancellation, both choices and saving a single entry.
- Simulated unfinished and unclear speech opens an editable correction. Tests cover stopping, no-speech, invalid and incomplete amounts, and masking the amount while listening. These checks use simulated browser events.
- On an Android phone, try the two phrases with Hindi selected. Check the amount, cancel the first attempt, then choose a direction and review the second. Also check the physical microphone and Chrome permission prompt.

## Previous verification for 1.3.1

31 December 2026 · Node.js 24.24.0

`NEXT_DEPLOYMENT_ID=dpl_TestProduction npm run check` passed with 89 application tests and 10 export tests.

- The Android flow distinguishes Chrome's native offer from instructions. A delayed offer replaces the guide and waits for a tap. A dismissed prompt returns to the guide option.
- Simulated a delay between accepting the install and detection of the installed web app. An unrelated app or a late response from a previous attempt cannot confirm the current install. The browser tab stays locked throughout.
- Verified the retry and Hindi instructions in a local Chrome preview with simulated Android states at 320 × 568, 360 × 740 and 390 × 844. The temporary fixtures were removed before building.
- Checked the exported manifest link, app ID, launch URL, icon sizes and two narrow installation previews. The service worker rechecks the manifest online and falls back to its cached copy offline. The previews stay outside the mandatory offline cache.
- Android packaging still needs an on-device check. After accepting Install, look for JebBoli in Android Settings → Apps. Open it from the launcher, verify that it opens without the address bar and test reopening offline. If the menu only offers Create shortcut, cancel and retry in a normal Chrome tab. A home screen icon by itself is inconclusive.

## Previous verification for 1.3.0

31 December 2026 · Node.js 24.24.0

`NEXT_DEPLOYMENT_ID=dpl_TestProduction npm run check` passed with 85 application tests and 8 export tests. No tests failed or were skipped.

- Tests cover stored browser and install flags, URL parameters, native prompt cancellation, early prompts, acceptance, menu installation and installed-app detection. The browser tab stays locked after each event.
- Simulated standalone and iOS launches open the ledger. Returning to a browser display hides it. A saved entry survives reopening with the same storage.
- Simulated Android and iOS browsers exercise the Chrome links, custom tabs, fallback help and a denied clipboard. Only the site root is copied. Referrer and query values are excluded from the handoff.
- The local Chrome preview showed the English and Hindi steps and handoff at phone sizes of 320 × 568, 360 × 740 and 390 × 844. Device types in this preview were simulated. Preview fixtures were removed before building.
- Physical phone checks remain for Instagram and YouTube opening Chrome, Android installation, iOS Share and offline reopening from the icon. Confirm that a separate browser tab stays locked after installation and after cancelling.

## Previous verification for 1.2.2

31 December 2026 · Node.js 24.24.0

`NEXT_DEPLOYMENT_ID=dpl_TestProduction npm run check` passed with 82 application tests and 8 export tests. No tests failed or were skipped.

- The symbol appears on its own on startup, installation, language selection and both Home headers. The English and Hindi names remain available to screen readers.
- The four launcher PNGs have transparent margins. All visible pixels in the maskable icon fit within the central safe circle. Phone launchers can add their own background.
- Reviewed the local Chrome preview at widths of 320 and 390 pixels. The production export contains both SVG variants and all four PNGs for offline use.

## Previous verification for 1.2.1

31 December 2026 · Node.js 24.24.0 · npm 11.21.3

`NEXT_DEPLOYMENT_ID=dpl_TestProduction npm run check` passed with 81 application tests and 7 export tests. No tests failed or were skipped.

- After choosing **Continue in browser**, the language chooser and Home provide a direct installation button. Tests simulate acceptance, cancellation, retry, installation from the browser menu and reopening in standalone mode. The manual guide closes without navigating away from Home.
- The local Chrome preview showed the Hindi and English Home controls at 320, 360, 390 and 820 CSS pixels wide. The Hindi instructions opened and closed on Home. Native installation on physical phones remains a device check.

## Previous verification for 1.2.0

31 December 2026 · Node.js 24.24.0 · npm 11.21.3

`NEXT_DEPLOYMENT_ID=dpl_TestProduction npm run check` passed. All 78 application tests and 7 static export tests passed with no skips. The build includes an offline shell and the Vercel output with versioned asset URLs.

- Desktop Chrome and mobile-sized views at 320 × 568, 360 × 740 and 390 × 844 showed both first-visit choices. The Hindi switch, manual instructions, continuing in the browser, reload, cross-tab access and the Settings install option were checked in the local preview.
- Thirteen new component tests cover first entry, native prompt results including cancellation and retry, installation before and after entering the ledger, standalone display, installed-app detection, uninstall, unavailable storage and existing entries. The browser installation events and device APIs in these tests are simulated.
- On a physical Android phone and iPhone, confirm installation on the production HTTPS address, launch from the home screen and verify offline reopening. On a separate browser profile, cancel installation, continue in the browser and retry from Settings.

## Previous verification for 1.1.0

31 December 2026 · Node.js 24.24.0 · npm 11.21.3

### Results

| Check | Result |
| --- | --- |
| TypeScript and Next.js production build | Passed |
| Automated application tests | 65 passed, 0 failed, 0 skipped |
| Export, service worker and Vercel packaging tests | 7 passed, 0 failed, 0 skipped |
| Local Vercel CLI production build | Passed with a fresh install and local project settings |
| Offline test in a 390 × 840 Chromium viewport | Passed with the local server shut down |
| npm audit on the lockfile, including development packages | 0 known vulnerabilities reported at the time of the run |
| Desktop Chrome on a local development preview | Verified the Hindi and English workflow below |

The 1.1.0 suite included 72 automated tests. Run `npm audit` for a current advisory check.

### What was exercised

- In Chrome, enter ₹500 of income with the Hindi keypad, type ₹150 of expenses, change to English and edit the expense to ₹120.25. The review screen, the saved summary, the reloaded dashboard, History and Reports all showed the expected ₹379.75 balance. Cancel a deletion, delete each test entry and return to Hindi. Earlier records remained visible in History.
- Component tests exercise double taps, editing and backing out, paise, Devanagari digits, invalid dates, dashboard privacy, offline manual entry, filters, consent revocation, late microphone events, backup preview and download. The file download test inspects the generated JSON before handing it to the simulated browser.
- Database tests compare 120 mixed operations with a reference model, including retries, edits across days and repeated timestamps. A late duplicate rolls back the entire import. Tests cover stale edits, an outdated erase confirmation, and an entry added while a restore is being reviewed.
- Export tests verify the manifest and icons, match inline script hashes with the declared policy, simulate offline navigation and check that a failed cache installation discards its partial contents.
- The Vercel tests compare the packaged files with the static export and check the generated response headers. To exercise versioned asset URLs, run `NEXT_DEPLOYMENT_ID=dpl_TestProduction npm run check` in a POSIX shell.
- In Chromium, serve the production files with their generated headers, wait for the service worker, add ₹500 income in Hindi and switch to English. Stop the server, turn off networking, reopen the app and add a ₹120.25 expense. A fresh tab on the same origin showed ₹379.75 offline. Both the Vercel CLI output and a build with tagged asset URLs passed this check.

### Storage timings

The same Node environment and simulated IndexedDB were used for the original and updated versions. Values are in milliseconds. The stress run started with 49,995 records and ended at 50,000.

| Operation | Run count | Original, 5,000 | Updated, 5,000 | Updated, near limit |
| --- | ---: | ---: | ---: | ---: |
| Restore | 1 | 150.11 | 77.87 | 762.49 |
| First full read | 1 | 111.28 | 39.00 | 378.49 |
| Refresh without a change | 5 | 58.64 | 0.07 | 0.13 |
| Change a preference and refresh | 5 | 90.37 | 0.11 | 0.16 |
| Add one entry and refresh | 5 | 55.41 | 0.46 | 2.31 |
| Format 25 rows | 7 | 4.30 | 0.06 | 0.06 |

Repeated timings are medians. The benchmark checks the count and balance after five additions. At capacity it also checks that rejecting entry 50,001 leaves the count and ledger version unchanged. The figures exclude rendering, disk latency, network time, microphone delays and phone hardware. Full reads and imports still scale with the ledger size.

## Before inviting other users

1. On the intended Android and iOS devices, try English and Hindi recognition, microphone denial, readout, then the keypad fallback. The browser may send speech to its provider after consent. The app does not save audio or raw transcripts.
2. Install on each supported device, confirm offline readiness, disconnect and reopen. Test adding an entry, reloading and reconnecting. Check that the live host serves the intended security headers and allows the service worker. The tests inspect the exported configuration and simulate caching.
3. Download a backup and restore it into a separate empty browser profile. Verify the dates, count and totals before moving to a different device or web address. The file is unencrypted JSON. Keep it private.
4. Use a dedicated browser profile on shared devices. Hiding amounts only masks the display. Browser storage can be cleared or evicted, and there is no automatic cloud recovery.

These checks cover the application and generated export. They do not establish security against every threat or guarantee a response time on every device.
