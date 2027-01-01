/**
 * One INR ledger. Pure domain reference. No UI, provider, audio or persistent storage.
 * Pass the correct local day into functions to make midnight and time-zone behaviour testable.
 */
import type { Locale } from "./languages.ts";
export const MAX_PAISE = 99_999_999;
export type Category = "work" | "food" | "fuel" | "travel" | "other";
export type Line = {
  kind: "income" | "expense";
  category: Category;
  amountPaise: number;
};
export type Source = "voice" | "tap";
export type Entry = Line & {
  id: string;
  day: string;
  revision: number;
  source: Source;
  createdAt: string;
  updatedAt: string;
};
type Base = { id: string; epoch: string; at: string };
export type Command = Base &
  (
    | { type: "add"; day: string; lines: Line[]; source: Source }
    | {
        type: "edit";
        target: string;
        expectedRevision: number;
        day: string;
        line: Line;
        source: Source;
      }
    | { type: "remove"; target: string; expectedRevision: number }
  );
export type Snapshot = {
  epoch: string;
  entries: Map<string, Entry>;
  receipts: Set<string>;
};
export type AmountChoice = {
  type: "chooseAmount";
  category: "food";
  amountsPaise: [number, number];
};
export type ParseResult =
  | { type: "draft"; lines: Line[] }
  | { type: "chooseKind"; amountPaise: number }
  | AmountChoice
  | { type: "query"; field: "expense" | "net" }
  | { type: "clarify"; reason: "empty" | "unsupported" | "amount" | "limit" };

function requireValue(ok: unknown, code: string): asserts ok {
  if (!ok) throw new Error(code);
}
function exact(
  obj: unknown,
  keys: string[],
): asserts obj is Record<string, unknown> {
  requireValue(
    obj &&
      typeof obj === "object" &&
      !Array.isArray(obj) &&
      Object.keys(obj).length === keys.length &&
      keys.every((k) => Object.hasOwn(obj, k)),
    "BAD_SHAPE",
  );
}
const isToken = (val: unknown): val is string =>
  typeof val === "string" && /^[0-9a-z_-]{8,64}$/i.test(val);
// Validate the calendar directly. Date.parse normalizes dates such as 31 April.
// This path runs once per timestamp on a full ledger read or import.
const monthLengths = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function validDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d$/.test(value))
    return false;
  const year = Number(value.slice(0, 4)),
    month = Number(value.slice(5, 7)),
    day = Number(value.slice(8));
  if (!year || month < 1 || month > 12 || day < 1) return false;
  const leap =
    month === 2 && year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return day <= (leap ? 29 : monthLengths[month]);
}
function validTime(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length === 24 &&
    validDay(value.slice(0, 10)) &&
    /^T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d\.\d{3}Z$/.test(value.slice(10))
  );
}
export function validLedgerDay(day: unknown, today: string): day is string {
  return validDay(day) && day <= today;
}
function checkDay(day: unknown, today: string): asserts day is string {
  requireValue(validDay(today) && validLedgerDay(day, today), "BAD_DAY");
}
function checkSource(source: unknown) {
  requireValue(source === "tap" || source === "voice", "BAD_SOURCE");
}
function checkLine(line: Line) {
  exact(line, ["kind", "category", "amountPaise"]);
  const allowed =
    line.kind === "income"
      ? ["work", "other"]
      : line.kind === "expense"
        ? ["food", "fuel", "travel", "other"]
        : [];
  requireValue(allowed.includes(line.category), "BAD_CATEGORY");
  requireValue(
    Number.isSafeInteger(line.amountPaise) &&
      line.amountPaise >= 1 &&
      line.amountPaise <= MAX_PAISE,
    "BAD_AMOUNT",
  );
}
export function validateEntry(row: Entry, today: string) {
  exact(row, [
    "id",
    "kind",
    "category",
    "amountPaise",
    "source",
    "day",
    "revision",
    "createdAt",
    "updatedAt",
  ]);
  requireValue(
    typeof row.id === "string" && /^[0-9a-z_-]{8,64}:[0-3]$/i.test(row.id),
    "BAD_ID",
  );
  checkDay(row.day, today);
  checkLine({
    kind: row.kind,
    category: row.category,
    amountPaise: row.amountPaise,
  });
  checkSource(row.source);
  requireValue(
    Number.isSafeInteger(row.revision) &&
      row.revision >= 1 &&
      row.revision < Number.MAX_SAFE_INTEGER,
    "BAD_REVISION",
  );
  requireValue(
    validTime(row.createdAt) &&
      (row.updatedAt === row.createdAt || validTime(row.updatedAt)),
    "BAD_TIME",
  );
}
const indiaCalendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function indiaDay(date: Date): string {
  const parts = indiaCalendar.formatToParts(date);
  const part = (name: string) => parts.find((p) => p.type === name)?.value;
  const result = [part("year"), part("month"), part("day")].join("-");
  requireValue(validDay(result), "BAD_DAY");
  return result;
}
export function toPaise(input: string): number {
  const raw = input
    .trim()
    .replace(/^₹\s*/, "")
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 2406));
  requireValue(
    /^(?:[0-9]{1,6}|[1-9]\d?(?:,\d{2})?,\d{3}|[1-9]\d{2},\d{3})(?:\.\d{1,2})?$/.test(
      raw,
    ),
    "BAD_AMOUNT",
  );
  const [r, p = ""] = raw.replaceAll(",", "").split(".");
  const n = Number(r) * 100 + Number(p.padEnd(2, "0"));
  requireValue(
    Number.isSafeInteger(n) && n > 0 && n <= MAX_PAISE,
    "BAD_AMOUNT",
  );
  return n;
}

// Deliberately small whitelist. Unknown text always needs clarification.
// It is safer to request a repeat than to silently discard part of a sentence.
const aliases = new Map<string, string>([
  ["आज", "aaj"],
  ["मैंने", "maine"],
  ["मैने", "maine"],
  ["मेने", "maine"],
  ["mene", "maine"],
  ["mainey", "maine"],
  ["aj", "aaj"],
  ["कमाए", "kamaye"],
  ["कमाये", "kamaye"],
  ["सब्जी", "sabzi"],
  ["दूध", "doodh"],
  ["सामान", "samaan"],
  ["किराना", "kirana"],
  ["खाने", "khana"],
  ["डोसा", "dosa"],
  ["डोसे", "dosa"],
  ["दोसा", "dosa"],
  ["दोसे", "dosa"],
  ["मसाला", "masala"],
  ["इडली", "idli"],
  ["समोसा", "samosa"],
  ["कॉफी", "coffee"],
  ["कॉफ़ी", "coffee"],
  ["नाश्ता", "nashta"],
  ["खाया", "khaya"],
  ["खाई", "khayi"],
  ["खायी", "khayi"],
  ["पिया", "piya"],
  ["पी", "pi"],
  ["लिया", "liya"],
  ["ली", "li"],
  ["रात", "raat"],
  ["शाम", "shaam"],
  ["सुबह", "subah"],
  ["दोपहर", "dopahar"],
  ["को", "ko"],
  ["का", "ka"],
  ["के", "ke"],
  ["की", "ki"],
  ["या", "ya"],
  ["me", "mein"],
  ["था", "tha"],
  ["थी", "thi"],
  ["किराया", "kiraya"],
  ["यात्रा", "travel"],
  ["ट्रेन", "train"],
  ["टैक्सी", "taxi"],
  ["रुपयों", "rupaye"],
  ["किये", "kiye"],
  ["कमाया", "kamaye"],
  ["kamaya", "kamaye"],
  ["kamae", "kamaye"],
  ["kamai", "kamaye"],
  ["kamayi", "kamaye"],
  ["kharcha", "kharch"],
  ["kharche", "kharch"],
  ["kharc", "kharch"],
  ["kie", "kiye"],
  ["par", "mein"],
  ["है", "hai"],
  ["हैं", "hai"],
  ["hain", "hai"],
  ["खर्चा", "kharch"],
  ["बचे", "bache"],
  ["कितने", "kitne"],
  ["कुल", "kul"],
  ["सब्ज़ी", "sabzi"],
  ["पेट्रोल", "petrol"],
  ["चाय", "chai"],
  ["और", "aur"],
  ["में", "mein"],
  ["खर्च", "kharch"],
  ["ख़र्च", "kharch"],
  ["खर्चे", "kharch"],
  ["पर", "mein"],
  ["खाना", "khana"],
  ["बस", "bus"],
  ["ऑटो", "auto"],
  ["डीजल", "diesel"],
  ["डीज़ल", "diesel"],
  ["सीएनजी", "cng"],
  ["कमाई", "kamaye"],
  ["रुपया", "rupaye"],
  ["रुपय", "rupaye"],
  ["किए", "kiye"],
  ["किया", "kiya"],
  ["कितना", "kitna"],
  ["हुआ", "hua"],
  ["बचा", "bacha"],
  ["रुपये", "rupaye"],
  ["रुपए", "rupaye"],
  ["रूपये", "rupaye"],
  ["रूपए", "rupaye"],
  ["रु", "rupaye"],
  ["रु.", "rupaye"],
  ["rupye", "rupaye"],
  ["rupya", "rupaye"],
  ["rupay", "rupaye"],
  ["rupae", "rupaye"],
  ["rupaiye", "rupaye"],
  ["rupiye", "rupaye"],
  ["rupeye", "rupaye"],
  ["rupe", "rupaye"],
  ["rupee", "rupaye"],
  ["rupees", "rupaye"],
  ["rs", "rupaye"],
  ["rs.", "rupaye"],
  ["panch", "paanch"],
  ["सौ", "sau"],
  ["पाँच", "paanch"],
  ["पांच", "paanch"],
  ["sabji", "sabzi"],
  ["kamayein", "kamaye"],
]);
const categories = new Map<string, Category>([
  ["kamaye", "work"],
  ["income", "work"],
  ["sabzi", "food"],
  ["chai", "food"],
  ["dosa", "food"],
  ["idli", "food"],
  ["samosa", "food"],
  ["coffee", "food"],
  ["nashta", "food"],
  ["khana", "food"],
  ["doodh", "food"],
  ["kirana", "food"],
  ["samaan", "other"],
  ["kiraya", "other"],
  ["travel", "travel"],
  ["train", "travel"],
  ["taxi", "travel"],
  ["petrol", "fuel"],
  ["diesel", "fuel"],
  ["cng", "fuel"],
  ["bus", "travel"],
  ["auto", "travel"],
  ["kharch", "other"],
  ["expense", "other"],
]);
// Only replace complete number words. Never guess when a clause has two amounts.
function digitNames(groups: [string, number, number][]) {
  const dictionary = new Map<string, string>();
  for (const [list, start, step] of groups)
    list
      .split(" ")
      .forEach((w, i) => dictionary.set(w, String(start + i * step)));
  return dictionary;
}
const englishDigits = digitNames([
  [
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen",
    0,
    1,
  ],
  ["twenty thirty forty fifty sixty seventy eighty ninety", 20, 10],
]);
const hindiDigits = digitNames([
  [
    "शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस",
    0,
    1,
  ],
  ["zero ek do teen chaar paanch chhe saat aath nau dus", 0, 1],
  ["बीस तीस चालीस पचास साठ सत्तर अस्सी नब्बे", 20, 10],
  ["bees tees chalis pachas", 20, 10],
  ["pachaas", 50, 1],
  ["पच्चीस पैंतीस पैंतालीस", 25, 10],
  ["पचहत्तर", 75, 1],
  ["छः", 6, 1],
  ["पन्द्रह", 15, 1],
]);
function numberWords(words: string[], hindi: boolean) {
  const spokenDigits = hindi ? hindiDigits : englishDigits;
  const digits: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i],
      unit =
        spokenDigits.get(word) ??
        (hindi && /^[1-9१-९]$/.test(word) ? word : undefined);
    if (
      !hindi &&
      unit &&
      /^[2-9]0$/.test(unit) &&
      /^[1-9]$/.test(spokenDigits.get(words[i + 1]) ?? "")
    ) {
      digits.push(String(Number(unit) + Number(spokenDigits.get(words[++i]))));
      continue;
    }
    const hundreds =
      unit &&
      /^[1-9१-९]$/.test(unit) &&
      words[i + 1] === (hindi ? "sau" : "hundred");
    if (hundreds || (hindi && word === "sau")) {
      const prefix = hundreds ? unit : "1";
      if (hundreds) i++;
      // Combine spoken hundreds with a spoken remainder (एक सौ बीस).
      // Never merge two adjacent numeric prices, even if one is 100.
      const tail = spokenDigits.get(words[i + 1]);
      let remainder = 0;
      if (tail && Number(tail) > 0) {
        remainder = Number(tail);
        i++;
        const ones = spokenDigits.get(words[i + 1]);
        if (!hindi && /^[2-9]0$/.test(tail) && ones && /^[1-9]$/.test(ones)) {
          remainder += Number(ones);
          i++;
        }
      }
      digits.push(prefix + String(remainder).padStart(2, "0"));
      continue;
    }
    digits.push(unit ?? word);
  }
  return digits.join(" ");
}
// Keep a lone amount separate from a draft. It has no direction yet.
// Match the whole utterance so an incomplete batch can never become one entry.
function amountOnly(phrase: string): ParseResult | undefined {
  const match = /^(₹?[\d०-९.,]+)(?: (?:rupaye|rupees?))?$/.exec(phrase);
  if (!match) return;
  try {
    return { type: "chooseKind", amountPaise: toPaise(match[1]) };
  } catch {
    return { type: "clarify", reason: "amount" };
  }
}

function normalizeCurrency(input: string) {
  return input
    .replace(/(^|\s)(?:rs\.?|रु\.?)\s*(?=[\d०-९])/giu, "$1₹")
    .replace(/([\d०-९])(?=रु|रू|rup|rs\b)/giu, "$1 ")
    .replace(/([\d०-९])\s*₹(?=\s|$)/gu, "$1 rupees");
}

// A repeated price for one food item is a question, never a second entry.
// Match the entire clause, including both prices, before offering a choice.
function foodPrice(first: string, second?: string): ParseResult {
  try {
    const amountPaise = toPaise(first);
    if (second !== undefined) {
      const other = toPaise(second);
      if (amountPaise === other)
        return { type: "clarify", reason: "unsupported" };
      return {
        type: "chooseAmount",
        amountsPaise: [amountPaise, other],
        category: "food",
      };
    }
    return {
      type: "draft",
      lines: [{ kind: "expense", category: "food", amountPaise }],
    };
  } catch {
    return { type: "clarify", reason: "amount" };
  }
}

function hindiMeal(clause: string): ParseResult | undefined {
  const meal = clause
    .replace(/^(?:raat|shaam|subah|dopahar)(?: mein| ko)? (?:maine )?/, "")
    .replace(/\bmasala dosa\b/, "dosa")
    .replace(/ (khaya|khayi|pi|piya|liya|li) (?:hai|tha|thi)$/, " $1");
  // In "ek dosa khaya 120 rupaye ka", one is a count, not a price.
  // A short count with no price needs clarification, even if we heard a verb.
  const count =
    /^[1-9१-९] ([a-z]+)(?: (?:khaya|khayi|pi|piya|liya|li))?(?: (₹?[\d०-९.,]+)(?: rupaye)? k[aei])?$/.exec(
      meal,
    );
  if (count && categories.get(count[1]) === "food")
    return count[2]
      ? foodPrice(count[2])
      : { type: "clarify", reason: "unsupported" };
  // "50 ka dosa khaya", possibly followed by a different price.
  const before =
    /^(₹?[\d०-९.,]+)(?: rupaye)? (?:k[aei] (?:[1१] )?)?([a-z]+)(?: (?:khaya|khayi|pi|piya|liya|li))?(?: (?:ya )?(₹?[\d०-९.,]+)(?: rupaye)?(?: k[aei])?)?$/.exec(
      meal,
    );
  if (before && categories.get(before[2]) === "food")
    return foodPrice(before[1], before[3]);
  // "dosa khaya 120 rupaye ka" or "dosa 120 ka khaya".
  const after =
    /^([a-z]+)(?: (?:khaya|khayi|pi|piya|liya|li))? (₹?[\d०-९.,]+)(?: rupaye)?(?: k[aei](?: (?:khaya|khayi|pi|piya|liya|li))?)?$/.exec(
      meal,
    );
  if (after && categories.get(after[1]) === "food") return foodPrice(after[2]);
}

function parseHindi(input: string): ParseResult {
  if (!input.trim()) return { type: "clarify", reason: "empty" };
  if (input.length > 300) return { type: "clarify", reason: "limit" };
  const words = normalizeCurrency(input)
    .trim()
    .normalize("NFC")
    .toLowerCase()
    .replace(/[?।.!]$/u, "")
    .replace(/,\s+/gu, " , ")
    .split(/\s+/)
    .map((s) => aliases.get(s) ?? s);
  const phrase = numberWords(words, true)
    .replace(/₹ +/g, "₹")
    .replace(/ , (?=₹?[\d०-९.,]+(?: rupaye)? k[aei]$)/, " ")
    .replace(/ , (?:aur )?/g, " aur ")
    .replace(/kamaye (?=₹?[०-९0-9])/gu, "kamaye aur ")
    .replace(/ mein aur /g, " aur ")
    .replace(/^(?:aaj maine|maine aaj) /, "aaj ")
    .replace(/ (kamaye|kharch|kiya|kiye) hai$/, " $1")
    .replace(/^aaj kul /, "aaj ");
  if (phrase === "aaj kitna kharch hua")
    return { type: "query", field: "expense" };
  if (phrase === "aaj kitna bacha" || phrase === "aaj kitne rupaye bache")
    return { type: "query", field: "net" };
  const body = phrase.replace(/^(?:aaj|maine) /, "");
  const amount = amountOnly(body);
  if (amount) return amount;
  const parts = body.split(" aur ");
  if (parts.length > 4) return { type: "clarify", reason: "limit" };
  const lines: Line[] = [];
  for (const clause of parts) {
    const meal = hindiMeal(clause);
    if (meal) {
      if (meal.type === "draft") {
        lines.push(...meal.lines);
        continue;
      }
      if (parts.length > 1) return { type: "clarify", reason: "unsupported" };
      return meal;
    }
    const part = clause
      .replace(
        /^([a-z]+) mein (₹?[\d०-९.,]+(?: rupaye)?)( kharch (?:kiye|kiya))?$/,
        "$2 $1$3",
      )
      .replace(
        /^(₹?[\d०-९.,]+(?: rupaye)?) kharch (?:kiya|kiye)$/,
        "$1 kharch",
      );
    const m =
      /^(₹?[\d०-९.,]+)(?: rupaye)? ([a-z]+)(?: (?:mein )?kharch (?:kiye|kiya))?$/.exec(
        part,
      );
    if (!m) return { type: "clarify", reason: "unsupported" };
    const category = categories.get(m[2]);
    if (!category || (category === "work" && part.includes("kharch")))
      return { type: "clarify", reason: "unsupported" };
    try {
      lines.push({
        kind: category === "work" ? "income" : "expense",
        category,
        amountPaise: toPaise(m[1]),
      });
    } catch {
      return { type: "clarify", reason: "amount" };
    }
  }
  return { type: "draft", lines };
}

// Explicit language selection keeps the UI, recognition and parsing in sync.
// Input here is the final transcript only. No audio or network service is used.
const englishExpenses = new Map<string, Category>([
  ["dosa", "food"],
  ["idli", "food"],
  ["samosa", "food"],
  ["vegetables", "food"],
  ["groceries", "food"],
  ["milk", "food"],
  ["coffee", "food"],
  ["breakfast", "food"],
  ["dinner", "food"],
  ["train", "travel"],
  ["taxi", "travel"],
  ["metro", "travel"],
  ["tea", "food"],
  ["food", "food"],
  ["lunch", "food"],
  ["petrol", "fuel"],
  ["diesel", "fuel"],
  ["fuel", "fuel"],
  ["cng", "fuel"],
  ["bus", "travel"],
  ["travel", "travel"],
  ["auto", "travel"],
  ["other", "other"],
]);
function parseEnglish(input: string): ParseResult {
  if (!input.trim()) return { type: "clarify", reason: "empty" };
  if (input.length > 300) return { type: "clarify", reason: "limit" };
  const phrase = numberWords(
    normalizeCurrency(input)
      .trim()
      .toLowerCase()
      .replace(/[?.]$/, "")
      .replace(/\s+/g, " ")
      .replace(/,\s+(?:and )?/g, " and ")
      .replace(/\ba hundred\b/g, "one hundred")
      .replace(
        /\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)-(?=[a-z])/g,
        "$1 ",
      )
      .split(" "),
    false,
  )
    .replace(/₹ +/g, "₹")
    .replace(
      /(earned ₹?[\d०-९.,]+(?: rupees?)?) (?:i )?spent /,
      "$1 and spent ",
    );
  if (/^how much did i spend today$/.test(phrase))
    return { type: "query", field: "expense" };
  if (
    /^(?:how much is left today|what is my net today|how much did i save today)$/.test(
      phrase,
    )
  )
    return { type: "query", field: "net" };
  const body = phrase.replace(/^today /, "").replace(/ today$/, "");
  const meal =
    /^(?:i )?(?:ate|had|bought) (?:a |an )?(?:masala )?([a-z]+) for (₹?[\d०-९.,]+)(?: rupees?)?(?: or (₹?[\d०-९.,]+)(?: rupees?)?)?$/.exec(
      body,
    );
  if (meal && englishExpenses.get(meal[1]) === "food")
    return foodPrice(meal[2], meal[3]);
  const choice =
    /^(?:i )?spent (₹?[\d०-९.,]+)(?: rupees?)? on (?:a |an )?(?:masala )?([a-z]+)(?: or (₹?[\d०-९.,]+)(?: rupees?)?)?$/.exec(
      body,
    );
  if (choice && englishExpenses.get(choice[2]) === "food")
    return foodPrice(choice[1], choice[3]);
  const amount = amountOnly(body);
  if (amount) return amount;
  const parts = body.split(" and ");
  if (parts.length > 4) return { type: "clarify", reason: "limit" };
  const lines: Line[] = [];
  for (const part of parts) {
    const earned = /^(?:i )?earned (₹?[\d०-९.,]+)(?: rupees?)?$/.exec(part);
    const spent =
      /^(?:(?:i )?spent )?(₹?[\d०-९.,]+)(?: rupees?)? (?:on )?([a-z]+)$/.exec(
        part,
      );
    const plainExpense = /^(?:i )?spent (₹?[\d०-९.,]+)(?: rupees?)?$/.exec(
      part,
    );
    const expenseCategory = spent && englishExpenses.get(spent[2]);
    if (!earned && !plainExpense && !expenseCategory)
      return { type: "clarify", reason: "unsupported" };
    try {
      if (earned)
        lines.push({
          kind: "income",
          category: "work",
          amountPaise: toPaise(earned[1]),
        });
      else if (plainExpense)
        lines.push({
          kind: "expense",
          category: "other",
          amountPaise: toPaise(plainExpense[1]),
        });
      else if (spent && expenseCategory)
        lines.push({
          kind: "expense",
          category: expenseCategory,
          amountPaise: toPaise(spent[1]),
        });
    } catch {
      return { type: "clarify", reason: "amount" };
    }
  }
  return { type: "draft", lines };
}

export function parseFinal(input: string, locale: Locale): ParseResult {
  if (locale !== "en-IN" && locale !== "hi-IN")
    throw new Error("UNSUPPORTED_LOCALE");
  const result = locale === "hi-IN" ? parseHindi(input) : parseEnglish(input);
  if (result.type !== "clarify" || result.reason !== "unsupported")
    return result;
  // Chrome can return Hindi words in either script with the English UI.
  // Keep the selected language for questions and multi-entry commands.
  if (
    locale === "en-IN" &&
    /\p{Script=Devanagari}|\b(?:aa?j|mainey?|mene|rup\w+|rs|paa?nch|sau|kama\w*|kharch\w*|khaya|khayi|ka|ki|ke)\b/iu.test(
      input,
    )
  ) {
    const hindi = parseHindi(input);
    if (
      hindi.type === "chooseKind" ||
      hindi.type === "chooseAmount" ||
      (hindi.type === "draft" && hindi.lines.length === 1)
    )
      return hindi;
  }
  if (locale === "hi-IN") {
    const english = parseEnglish(input);
    if (
      english.type === "chooseKind" ||
      english.type === "chooseAmount" ||
      (english.type === "draft" &&
        english.lines.length === 1 &&
        english.lines[0].category === "food")
    )
      return english;
  }
  return result;
}

export function emptyLedger(epoch: string): Snapshot {
  requireValue(isToken(epoch), "BAD_EPOCH");
  return { epoch, entries: new Map(), receipts: new Set() };
}
// Call only from the explicit confirmation handler. This reference model clones
// memory to simulate all-or-nothing changes. Production checks touched keys only
// inside one IndexedDB readwrite transaction in db.ts.
export function apply(s: Snapshot, c: Command, today: string): Snapshot {
  requireValue(c.epoch === s.epoch, "STALE_PROFILE");
  requireValue(isToken(c.id) && validTime(c.at), "BAD_COMMAND");
  if (s.receipts.has(c.id)) return s; // reread persisted state, never reapply
  const entries = new Map(s.entries);
  const receipts = new Set(s.receipts);
  if (c.type === "add") {
    exact(c, ["id", "epoch", "at", "type", "day", "lines", "source"]);
    checkDay(c.day, today);
    checkSource(c.source);
    requireValue(
      Array.isArray(c.lines) && c.lines.length >= 1 && c.lines.length <= 4,
      "BAD_BATCH",
    );
    for (const [i, line] of c.lines.entries()) {
      checkLine(line);
      const id = c.id + ":" + i;
      requireValue(!entries.has(id), "ID_COLLISION");
      entries.set(id, {
        ...line,
        id,
        day: c.day,
        revision: 1,
        source: c.source,
        createdAt: c.at,
        updatedAt: c.at,
      });
    }
  } else if (c.type === "edit" || c.type === "remove") {
    const fields = ["id", "epoch", "at", "type", "target", "expectedRevision"];
    exact(c, c.type === "edit" ? [...fields, "line", "day", "source"] : fields);
    const old = entries.get(c.target);
    requireValue(old, "MISSING");
    requireValue(old.revision === c.expectedRevision, "CONFLICT");
    if (c.type === "remove") entries.delete(c.target);
    else {
      checkDay(c.day, today);
      checkSource(c.source);
      checkLine(c.line);
      const revised = {
        ...old,
        ...c.line,
        day: c.day,
        revision: old.revision + 1,
        updatedAt: c.at,
        source: c.source,
      };
      validateEntry(revised, today);
      entries.set(old.id, revised);
    }
  } else throw new Error("BAD_COMMAND");
  receipts.add(c.id);
  return { epoch: s.epoch, entries, receipts };
}
export function totals(rows: Iterable<Entry>, from: string, until: string) {
  requireValue(validDay(from) && validDay(until) && from < until, "BAD_RANGE");
  let income = 0,
    expense = 0,
    count = 0;
  for (const e of rows) {
    if (e.day < from || e.day >= until) continue;
    if (e.kind === "income") income += e.amountPaise;
    else expense += e.amountPaise;
    count++;
    requireValue(
      Number.isSafeInteger(income) && Number.isSafeInteger(expense),
      "TOTAL_OVERFLOW",
    );
  }
  return { income, expense, net: income - expense, count };
}
export function backup(s: Snapshot, at: string, today: string): string {
  requireValue(validTime(at), "BAD_TIME");
  const entries = [...s.entries.values()];
  entries.forEach((e) => validateEntry(e, today));
  const text = JSON.stringify({
    format: "voice-ledger",
    version: 1,
    currency: "INR",
    exportedAt: at,
    entries,
  });
  requireValue(
    entries.length <= 50000 &&
      text.length <= 16777216 &&
      new TextEncoder().encode(text).length <= 16777216,
    "BACKUP_LIMIT",
  );
  return text;
}
// Stage into a fresh, detached snapshot. The UI still needs a count/totals
// preview, confirmation and a final atomic check that the target remains empty.
export function previewRestore(
  text: string,
  nextEpoch: string,
  today: string,
): Snapshot {
  requireValue(
    text.length <= 16777216 &&
      new TextEncoder().encode(text).length <= 16777216,
    "BACKUP_LIMIT",
  );
  const v = JSON.parse(text);
  exact(v, ["format", "version", "currency", "exportedAt", "entries"]);
  requireValue(
    v.format === "voice-ledger" &&
      v.version === 1 &&
      v.currency === "INR" &&
      validTime(v.exportedAt) &&
      Array.isArray(v.entries),
    "BAD_BACKUP",
  );
  requireValue(v.entries.length <= 50000, "BACKUP_LIMIT");
  const out = emptyLedger(nextEpoch);
  for (const item of v.entries) {
    validateEntry(item, today);
    requireValue(!out.entries.has(item.id), "DUPLICATE_ID");
    out.entries.set(item.id, item);
  }
  return out;
}
