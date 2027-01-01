// Each key must have an English and a Hindi value. Persist the locale code only.
export const locales = ["en-IN", "hi-IN"] as const;
export type Locale = (typeof locales)[number];
export const languageNames = { "en-IN": "English", "hi-IN": "हिंदी" } as const;
export function isLocale(value: unknown): value is Locale {
  return value === "en-IN" || value === "hi-IN";
}
export function chooseLocale(stored: unknown): Locale | null {
  return isLocale(stored) ? stored : null; // null shows the language chooser
}
export function speechVoice<T extends { lang: string; localService: boolean }>(
  voices: readonly T[],
  locale: Locale,
) {
  if (!isLocale(locale)) return undefined;
  return voices.find(
    (v) =>
      v.localService &&
      v.lang.toLowerCase().replace("_", "-") === locale.toLowerCase(),
  );
}

// Paired values for every action, heading, prompt, accessible name and status.
export const messages = {
  app: ["JebBoli", "जेब बोली"],
  choose: ["Choose your language", "अपनी भाषा चुनें"],
  sample: ["Listen to an example", "एक उदाहरण सुनें"],
  sampleText: ["I spent 50 rupees on tea.", "आज 50 रुपये चाय में खर्च किए।"],
  home: ["Home", "होम"],
  today: ["Today", "आज"],
  month: ["This month", "इस महीने"],
  date: ["Date", "तारीख"],
  amount: ["Amount", "रकम"],
  category: ["Category", "श्रेणी"],
  history: ["History", "पुराना हिसाब"],
  reports: ["Reports", "रिपोर्ट"],
  settings: ["Settings", "सेटिंग्स"],
  language: ["Language", "भाषा"],
  changeLanguage: ["Change language", "भाषा बदलें"],
  income: ["Income", "कमाई"],
  expense: ["Expense", "खर्च"],
  net: ["Net", "बचत या घाटा"],
  work: ["Work", "काम"],
  food: ["Food", "खाना"],
  dosa: ["Dosa", "डोसा"],
  biryani: ["Biryani", "बिरयानी"],
  tea: ["Tea", "चाय"],
  coffee: ["Coffee", "कॉफ़ी"],
  idli: ["Idli", "इडली"],
  samosa: ["Samosa", "समोसा"],
  metroRecharge: ["Metro recharge", "मेट्रो रिचार्ज"],
  mobileRecharge: ["Mobile recharge", "मोबाइल रिचार्ज"],
  fuel: ["Fuel", "ईंधन"],
  travel: ["Travel", "यात्रा"],
  other: ["Other", "अन्य"],
  add: ["Add entry", "हिसाब जोड़ें"],
  more: ["Show more", "और दिखाएँ"],
  keypad: ["Enter by hand", "खुद भरें"],
  clear: ["Clear amount", "रकम मिटाएँ"],
  backspace: ["Remove last digit", "आखिरी अंक मिटाएँ"],
  decimal: ["Decimal point", "दशमलव"],
  mic: ["Tap to speak", "बोलने के लिए दबाएँ"],
  micConsent: [
    "Your browser may send your voice to a speech service. Use the microphone?",
    "आपका ब्राउज़र आपकी आवाज़ किसी बाहरी सेवा को भेज सकता है। माइक इस्तेमाल करें?",
  ],
  allowMic: ["Use microphone", "माइक इस्तेमाल करें"],
  stop: ["Stop listening", "सुनना बंद करें"],
  listening: ["Listening…", "सुन रहे हैं…"],
  repeat: ["Say it again", "फिर से बोलें"],
  noMic: [
    "Microphone unavailable. Use the keypad.",
    "माइक उपलब्ध नहीं है। अंक दबाकर रकम भरें।",
  ],
  denied: [
    "Microphone access denied. Use the keypad.",
    "माइक की अनुमति नहीं मिली। अंक दबाकर रकम भरें।",
  ],
  noVoice: [
    "Voice playback is unavailable in this language.",
    "इस भाषा में आवाज़ सुनने की सुविधा उपलब्ध नहीं है।",
  ],
  voice: ["Read amounts aloud", "रकम बोलकर सुनाएँ"],
  quiet: ["Stop speaking", "आवाज़ बंद करें"],
  unclear: [
    "Please repeat or enter the amount by hand.",
    "फिर से बोलें या रकम खुद भरें।",
  ],
  checkItems: [
    "Check each price and item. Try “45 dosa, 400 metro, 35 biryani”.",
    "हर रकम के साथ चीज़ का नाम लिखें। जैसे “45 डोसा, 400 मेट्रो, 35 बिरयानी”।",
  ],
  limit: ["Enter up to four items at once.", "एक बार में चार तक हिसाब जोड़ें।"],
  review: ["Check entries", "हिसाब जाँचें"],
  listen: ["Listen", "सुनें"],
  edit: ["Edit", "बदलें"],
  save: ["Save", "सेव करें"],
  saveAll: ["Save all", "सभी सेव करें"],
  cancel: ["Cancel", "रद्द करें"],
  remove: ["Delete", "मिटाएँ"],
  removeConfirm: ["Delete this entry?", "यह हिसाब मिटाएँ?"],
  discarded: ["Draft discarded", "अधूरा हिसाब हटा दिया गया"],
  back: ["Back", "वापस जाएँ"],
  loading: ["Loading your records…", "हिसाब खुल रहा है…"],
  saving: ["Saving…", "सेव हो रहा है…"],
  saved: ["Saved", "सेव हो गया"],
  removed: ["Entry deleted", "हिसाब मिटा दिया गया"],
  replayed: [
    "Already saved. Check history.",
    "पहले ही सेव हो चुका है। पुराना हिसाब देखें।",
  ],
  failed: [
    "Could not save. Your draft is still here.",
    "सेव नहीं हुआ। भरी हुई जानकारी अभी यहीं है।",
  ],
  readFailed: ["Could not load your records.", "हिसाब नहीं खुल पाया।"],
  retry: ["Try again", "फिर कोशिश करें"],
  hide: ["Hide amounts", "रकम छिपाएँ"],
  show: ["Show amounts", "रकम दिखाएँ"],
  empty: ["No entries in this period.", "इस अवधि में कोई हिसाब नहीं है।"],
  emptyToday: ["No entries today.", "आज कोई हिसाब नहीं है।"],
  invalidAmount: [
    "Enter ₹0.01 to ₹9,99,999.99 with up to two decimal places.",
    "₹0.01 से ₹9,99,999.99 तक की रकम भरें। दशमलव के बाद दो से ज़्यादा अंक न लिखें।",
  ],
  invalidDay: [
    "Choose a valid date up to today.",
    "आज या उससे पहले की सही तारीख चुनें।",
  ],
  invalidCategory: [
    "Choose a category for this entry.",
    "इस हिसाब की श्रेणी चुनें।",
  ],
  dayChanged: [
    "The day changed. Check the date again.",
    "दिन बदल गया है। तारीख फिर जाँचें।",
  ],
  conflict: [
    "This entry changed. Review it again.",
    "यह हिसाब बदल गया है। फिर से जाँचें।",
  ],
  missing: ["This entry was deleted.", "यह हिसाब मिट चुका है।"],
  stale: [
    "The ledger was reset or restored. Reopen it.",
    "हिसाब मिटाया गया है या वापस लाया गया है। फिर से खोलें।",
  ],
  ledgerChanged: [
    "Entries changed in another tab. Check them before deleting.",
    "दूसरे टैब में हिसाब बदला है। मिटाने से पहले फिर जाँचें।",
  ],
  blocked: ["Close the other tabs to update.", "अपडेट के लिए बाकी टैब बंद करें।"],
  noStorage: [
    "Storage is unavailable. Changes cannot be saved.",
    "यहाँ जानकारी रखने की सुविधा उपलब्ध नहीं है। बदलाव सेव नहीं होंगे।",
  ],
  full: [
    "Storage is full. Back up your existing entries.",
    "जगह भर गई है। पहले अपने हिसाब का बैकअप लें।",
  ],
  local: [
    "Records stay in this browser. Clearing site data can erase them.",
    "हिसाब इसी ब्राउज़र में रहता है। साइट का डेटा मिटाने से हिसाब मिट सकता है।",
  ],
  shared: [
    "Anyone using this browser profile can see your ledger.",
    "इस ब्राउज़र प्रोफ़ाइल का इस्तेमाल करने वाला कोई भी व्यक्ति आपका हिसाब देख सकता है।",
  ],
  online: ["Online", "इंटरनेट चालू है"],
  offline: ["Offline. Use the keypad.", "इंटरनेट बंद है। अंक दबाकर रकम भरें।"],
  ready: ["Ready for offline use", "अब बिना इंटरनेट के भी इस्तेमाल कर सकते हैं"],
  update: ["Update available", "अपडेट उपलब्ध है"],
  reload: ["Reload", "फिर से खोलें"],
  version: ["Version", "संस्करण"],
  install: ["Install app", "ऐप इंस्टॉल करें"],
  backup: ["Back up entries", "हिसाब का बैकअप लें"],
  restore: ["Restore entries", "हिसाब वापस लाएँ"],
  backupWarning: [
    "Anyone with this file can read your entries. Keep it private.",
    "जिसके पास यह फ़ाइल होगी वह आपका हिसाब पढ़ सकेगा। इसे सुरक्षित रखें।",
  ],
  exportReady: [
    "File prepared. Check where it was saved.",
    "फ़ाइल तैयार है। जाँचें कि वह कहाँ सेव हुई है।",
  ],
  exportFailed: ["Could not create the backup.", "बैकअप नहीं बन पाया।"],
  pickFile: ["Choose a backup file", "बैकअप फ़ाइल चुनें"],
  preview: ["Check backup", "बैकअप जाँचें"],
  count: ["Entries", "कुल हिसाब"],
  period: ["Period", "अवधि"],
  backupLimit: [
    "Maximum 16 MiB and 50,000 entries.",
    "अधिकतम सीमा 16 MiB और 50,000 हिसाब है।",
  ],
  badFile: [
    "Invalid backup. Nothing changed.",
    "बैकअप फ़ाइल सही नहीं है। कोई बदलाव नहीं हुआ।",
  ],
  nonempty: [
    "Restore into an empty ledger only.",
    "सिर्फ़ खाली खाते में हिसाब वापस लाएँ।",
  ],
  confirmRestore: ["Restore all these entries?", "ये सभी हिसाब वापस लाएँ?"],
  restored: ["Entries restored", "हिसाब वापस आ गया"],
  reset: ["Erase all records", "सारा हिसाब मिटाएँ"],
  resetWarning: [
    "Erase all records and settings here? Exported files will remain.",
    "यहाँ से सारा हिसाब और सेटिंग्स मिटाएँ? अलग सेव की गई फ़ाइलें बनी रहेंगी।",
  ],
  erased: ["Records erased", "सारा हिसाब मिट गया"],
  changed: ["Language changed", "भाषा बदल गई"],
  unknown: [
    "Something went wrong. Check history.",
    "कुछ गड़बड़ हुई। पुराना हिसाब देखें।",
  ],
} as const satisfies Record<string, readonly [string, string]>;
export type MessageKey = keyof typeof messages;
export function label(locale: Locale, key: MessageKey): string {
  if (!isLocale(locale)) throw new Error("UNSUPPORTED_LOCALE");
  return messages[key][locale === "en-IN" ? 0 : 1];
}

function checkPaise(n: number) {
  if (!Number.isSafeInteger(n)) throw new Error("BAD_AMOUNT");
}
const rupeeFormatters = {
  "en-IN": new Intl.NumberFormat("en-IN", { numberingSystem: "latn" }),
  "hi-IN": new Intl.NumberFormat("hi-IN", { numberingSystem: "latn" }),
};
export function displayMoney(locale: Locale, paise: number): string {
  checkPaise(paise);
  if (!isLocale(locale)) throw new Error("UNSUPPORTED_LOCALE");
  const amount = Math.abs(paise);
  const main = rupeeFormatters[locale].format(Math.floor(amount / 100));
  return (
    (paise < 0 ? "−" : "") +
    "₹" +
    main +
    (amount % 100 ? "." + String(amount % 100).padStart(2, "0") : "")
  );
}
export function displayDay(locale: Locale, day: string): string {
  if (!isLocale(locale)) throw new Error("UNSUPPORTED_LOCALE");
  const t = new Date(day + "T00:00:00Z");
  if (
    !/^\d{4}-\d\d-\d\d$/.test(day) ||
    !Number.isFinite(t.getTime()) ||
    t.toISOString().slice(0, 10) !== day
  )
    throw new Error("BAD_DAY");
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
    numberingSystem: "latn",
  }).format(t);
}
export function spokenMoney(locale: Locale, paise: number): string {
  if (!isLocale(locale)) throw new Error("UNSUPPORTED_LOCALE");
  checkPaise(paise);
  if (paise < 0) throw new Error("BAD_AMOUNT");
  const hi = locale === "hi-IN",
    r = Math.floor(paise / 100),
    p = paise % 100;
  const a = [];
  if (r || !p)
    a.push(
      r +
        " " +
        (hi ? (r === 1 ? "रुपया" : "रुपये") : r === 1 ? "rupee" : "rupees"),
    );
  if (p)
    a.push(
      p + " " + (hi ? (p === 1 ? "पैसा" : "पैसे") : p === 1 ? "paisa" : "paise"),
    );
  return a.join(hi ? " और " : " and ");
}
export function dailyReply(
  locale: Locale,
  t: { income: number; expense: number; net: number; count: number },
  field: "net" | "expense" = "net",
): string {
  const { income, expense, net, count } = t;
  for (const n of [income, expense, net, count]) checkPaise(n);
  if (!isLocale(locale)) throw new Error("UNSUPPORTED_LOCALE");
  if (
    income < 0 ||
    expense < 0 ||
    net !== income - expense ||
    count < 0 ||
    (!count && (income || expense))
  )
    throw new Error("BAD_TOTALS");
  if (!count) return label(locale, "emptyToday");
  const hi = locale === "hi-IN",
    money = (amount: number) => spokenMoney(locale, amount);
  if (field === "expense")
    return hi
      ? "आज का खर्च " + money(expense) + " है।"
      : "Today you spent " + money(expense) + ".";
  const start = hi
    ? "आज की कमाई " + money(income) + " और खर्च " + money(expense) + " है। "
    : "Today you earned " +
      money(income) +
      " and spent " +
      money(expense) +
      ". ";
  if (net === 0)
    return (
      start + (hi ? "कमाई और खर्च बराबर हैं।" : "Income and expenses are equal.")
    );
  const diff = money(Math.abs(net));
  return (
    start +
    (hi
      ? net > 0
        ? "बचत " + diff + " है।"
        : "खर्च कमाई से " + diff + " ज़्यादा है।"
      : net > 0
        ? "Your net is " + diff + "."
        : "Spending exceeded income by " + diff + ".")
  );
}
