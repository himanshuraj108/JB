import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyLedger,
  apply,
  totals,
  backup,
  previewRestore,
  parseFinal,
} from "../lib/ledger.ts";
import {
  locales,
  languageNames,
  label,
  chooseLocale,
  speechVoice,
  messages,
  displayMoney,
  displayDay,
  spokenMoney,
  dailyReply,
} from "../lib/languages.ts";

const en = "en-IN",
  hi = "hi-IN",
  day = "2026-12-30",
  until = "2026-12-31";
const enText = "I earned 500, spent 100 on vegetables and 50 on petrol.";
const hiText = "आज 500 रुपये कमाए, 100 रुपये सब्ज़ी और 50 रुपये पेट्रोल में खर्च किए।";
const english = parseFinal(enText, en),
  hindi = parseFinal(hiText, hi);
const total = { income: 50000, expense: 15000, net: 35000, count: 3 };
const at = "2026-12-30T12:05:00.000Z";
test("21 | Only two choices in fixed order, initial chooser for unknown preferences", () => {
  assert.deepEqual(locales, [en, hi]);
  assert.deepEqual(Object.values(languageNames), ["English", "हिंदी"]);
  for (const l of locales) assert.equal(chooseLocale(l), l);
  for (const l of [null, "", undefined, "hinglish", "en-US", "fr-FR"])
    assert.equal(chooseLocale(l), null);
  assert.throws(() => parseFinal("50 tea", "fr-FR"), /UNSUPPORTED_LOCALE/);
  assert.throws(() => label("hi", "home"), /UNSUPPORTED_LOCALE/);
});
test("22 | Every message has English and Devanagari Hindi copy", () => {
  assert.ok(Object.keys(messages).length >= 100);
  for (const [k, pair] of Object.entries(messages)) {
    assert.equal(pair.length, 2);
    assert.match(label(en, k), /[A-Za-z]/);
    assert.doesNotMatch(label(en, k), /[ऀ-ॿ]/);
    assert.match(label(hi, k), /[ऀ-ॿ]/);
    assert.equal(pair[1], label(hi, k));
  }
});
test("23 | English and Hindi produce the same three lines", () => {
  assert.equal(english.type, "draft");
  assert.deepEqual(english, hindi);
  assert.deepEqual(
    parseFinal(
      "I earned five hundred, spent a hundred on vegetables and fifty on petrol.",
      en,
    ),
    english,
  );
  assert.deepEqual(
    parseFinal(
      "आज पाँच सौ रुपये कमाए, सौ रुपये सब्ज़ी पर और पचास रुपये पेट्रोल पर खर्च किए।",
      hi,
    ),
    hindi,
  );
  assert.deepEqual(
    parseFinal(
      "Today I earned five hundred rupees, spent one hundred on groceries and fifty on petrol.",
      en,
    ),
    hindi,
  );
  assert.deepEqual(
    parseFinal("आज मैंने ५०० कमाए, १०० सब्जी और ५० पेट्रोल पर खर्च किए।", hi),
    english,
  );
});
test("24 | Both languages have the same report queries", () => {
  for (const [a, b, field] of [
    ["How much did I spend today?", "आज कितना खर्च हुआ?", "expense"],
    ["How much is left today?", "आज कितना बचा?", "net"],
  ]) {
    for (const [l, s] of [
      [en, a],
      [hi, b],
    ])
      assert.deepEqual(parseFinal(s, l), { type: "query", field });
  }
});
test("25 | Unsupported corrections, mixed clauses or languages require review", () => {
  for (const s of [
    "I spent 50 on tea and 10",
    "I earned -5",
    "50 not 500 on tea",
    "20 on rent",
    "I earned 0",
    "today I earned 3.456",
    " ",
    hiText,
  ])
    assert.equal(parseFinal(s, en).type, "clarify");
  assert.equal(parseFinal(enText, hi).type, "clarify");
  assert.equal(
    parseFinal("50 tea and 50 tea and 50 tea and 50 tea and 50 tea", en).reason,
    "limit",
  );
});
test("One spoken amount asks for a direction in either interface", () => {
  for (const lang of [en, hi]) {
    for (const text of [
      "aaj maine 500 rupye",
      "आज मैंने ५०० रुपये।",
      "आज मैंने पाँच सौ रुपए",
      "मैंने आज 5 सौ रुपये",
      "Aaj mene ₹ 500",
      "aaj maine panch sau rupaye",
      "आज मैने 500रुपये",
      "Rs.500",
      "500",
      "Five hundred rupees.",
    ]) {
      assert.deepEqual(
        parseFinal(text, lang),
        { type: "chooseKind", amountPaise: 50000 },
        text,
      );
    }
    assert.deepEqual(parseFinal("₹1,500.25", lang), {
      type: "chooseKind",
      amountPaise: 150025,
    });
  }
});
test("A complete statement still goes straight to review", () => {
  for (const lang of [hi, en]) {
    for (const [text, kind] of [
      ["aaj maine 500 rupye kamaye", "income"],
      ["aaj maine 500 rupye kharch kiye", "expense"],
      ["आज मैंने पाँच सौ रुपये कमाए हैं।", "income"],
      ["आज मैंने ₹500 ख़र्च किए", "expense"],
    ]) {
      const result = parseFinal(text, lang);
      assert.equal(result.type, "draft", text);
      assert.equal(result.lines.length, 1);
      assert.equal(result.lines[0].kind, kind);
      assert.equal(result.lines[0].amountPaise, 50000);
    }
  }
  assert.deepEqual(parseFinal("I spent 500 rupees.", en), {
    type: "draft",
    lines: [{ kind: "expense", category: "other", amountPaise: 50000 }],
  });
});
test("Two prices for one meal require an explicit choice in either interface", () => {
  for (const lang of [hi, en]) {
    for (const text of [
      "रात में ₹40 का डोसा खाया 120 रुपए का",
      "रात में ₹ ४० का डोसा खाया, १२० रुपये का।",
      "मैंने रात में चालीस रुपये का डोसा खाया एक सौ बीस रुपये का",
      "raat me 40 ka dosa khaya 120 rupaye ka",
      "I spent ₹40 on dosa or ₹120",
    ]) {
      assert.deepEqual(
        parseFinal(text, lang),
        { type: "chooseAmount", amountsPaise: [4000, 12000], category: "food" },
        text,
      );
    }
  }
});

test("A single spoken price before or after a meal goes to food expense review", () => {
  for (const [text, lang] of [
    ["रात में ₹120 का डोसा खाया", hi],
    ["आज रात मैंने १२० रुपये का मसाला डोसा खाया।", hi],
    ["डोसा खाया 120 रुपए का", hi],
    ["मैंने एक डोसा खाया 120 रुपए का", hi],
    ["दो डोसे 120 रुपये के", hi],
    ["आज ₹120 का एक डोसा खाया था", hi],
    ["raat me ek sau bees rupay ka dosa khaya", hi],
    ["डोसा 120 रुपए का खाया", hi],
    ["आज मैंने डोसे पर ₹120 खर्च किए", hi],
    ["मैंने एक सौ बीस रुपये का खाना खाया", hi],
    ["aaj maine raat mein 120 ka dosa khaya", en],
    ["₹120 डोसा", hi],
    ["आज 120 रुपये की चाय पी", hi],
    ["I had a dosa for 120 rupees.", en],
    ["I had a dosa for 120 rupees.", hi],
    ["I spent 120 on dosa", en],
    ["I spent 120 on a dosa", en],
    ["I ate a dosa for one hundred twenty rupees", en],
  ]) {
    assert.deepEqual(
      parseFinal(text, lang),
      {
        type: "draft",
        lines: [{ kind: "expense", category: "food", amountPaise: 12000 }],
      },
      text,
    );
  }
});

test("Food phrases retain paise, reject unsafe guesses and keep separate items separate", () => {
  assert.deepEqual(
    parseFinal("₹५०.५० का डोसा खाया 120.05 रुपये का", hi).amountsPaise,
    [5050, 12005],
  );
  for (const text of [
    "कल रात में ₹50 का डोसा खाया",
    "₹50 का डोसा नहीं खाया",
    "50 का डोसा खाया और 120 रुपये",
    "50 का डोसा खाया -120 रुपए का",
    "₹50 का डोसा खाया 0 रुपए का",
    "₹50 का डोसा खाया 10,00,000 रुपए का",
    "₹50 का डोसा खाया ₹120 का ₹190 का",
    "रात में ₹40 का डोसा खाया 120 रुपये का और 20 चाय",
    "₹40 का डोसा खाया 120 का उधार",
    "₹40 का डोसा खाया 120.001 रुपये का",
    "I had a dosa for ₹50 and 120",
    "I did not spend 50 on dosa",
    "₹40 का डोसा खाया 120 रुपए का" + " ".repeat(300),
  ]) {
    for (const lang of [hi, en])
      assert.equal(parseFinal(text, lang).type, "clarify", text);
  }
  assert.equal(parseFinal("मैंने एक डोसा खाया", hi).type, "clarify");
  assert.equal(parseFinal("एक डोसा", hi).type, "clarify");
  assert.equal(parseFinal("₹5 की चाय पी", hi).lines[0].amountPaise, 500);
  assert.equal(parseFinal("दो समोसा खाया", hi).type, "clarify");
  assert.equal(
    parseFinal("मैंने एक सौ पचास रुपये का डोसा खाया", hi).lines[0].amountPaise,
    15000,
  );
  assert.deepEqual(parseFinal("₹50 का डोसा खाया और ₹120 की चाय पी", hi).lines, [
    { kind: "expense", category: "food", amountPaise: 5000 },
    { kind: "expense", category: "food", amountPaise: 12000 },
  ]);
});

const purchases = [
  { kind: "expense", category: "food", amountPaise: 4500 },
  { kind: "expense", category: "travel", amountPaise: 40000 },
  { kind: "expense", category: "food", amountPaise: 3500 },
];
test("Spoken Hindi purchases stay separate even if the speaker skips the first connector", () => {
  for (const text of [
    "आज मैं ₹45 का डोसा खाया 400 का मेट्रो में रिचार्ज करवाया और उसके ₹35 का बिरयानी खाया",
    "आज मैंने ४५ रुपये का डोसा खाया, ४०० रुपये का मेट्रो कार्ड रिचार्ज किया और उसके बाद ३५ रुपये की बिरयानी खाई।",
    "मैंने पैंतालीस का डोसा खाया फिर मेट्रो में चार सौ का रिचार्ज कराया और पैंतीस की बिरयानी ली",
    "aaj maine 45 ka dosa khaya 400 ka metro me recharge karwaya aur uske baad 35 ki biryani khayi",
    "आज ₹45 का डोसा खाया ₹400 का मेट्रो रिचार्ज करवाया ₹35 की बिरयानी खाई",
    "₹45 डोसा\n₹400 मेट्रो रिचार्ज\n₹35 बिरयानी",
    "45 डोसा 400 मेट्रो 35 बिरयानी",
    "45 रु. का डोसा खाया. 400 Rs. का मेट्रो रिचार्ज करवाया और 35 रु. की बिरयानी खाई",
    "45 का डोसा खाया 400 का मेट्रो रिचार्ज कराया और फिर उसके बाद 35 की बिरयानी खाई",
  ]) {
    const result = parseFinal(text, hi);
    assert.deepEqual(result.lines, purchases, text);
  }
});
test("English and Hinglish support a metro top-up between meals", () => {
  for (const text of [
    "I had a dosa for 45 rupees, recharged my metro card for 400 and ate biryani for 35",
    "I spent 45 on dosa 400 on metro recharge and then 35 on biryani",
    "45 dosa, 400 metro card recharge, 35 biryani",
    "aaj main 45 ka dosa khaya 400 ka metro mein recharge karvaya aur uske 35 ka biryani khaya",
  ])
    assert.deepEqual(parseFinal(text, en).lines, purchases, text);
});
test("A recharge keeps its own amount even when the food prices are equal", () => {
  const lines = parseFinal(
    "₹30 की चाय पी 1,250.50 का मेट्रो रिचार्ज किया फिर ₹30 की चाय पी",
    hi,
  ).lines;
  assert.deepEqual(
    lines?.map((r) => [r.category, r.amountPaise]),
    [
      ["food", 3000],
      ["travel", 125050],
      ["food", 3000],
    ],
  );
  assert.deepEqual(
    parseFinal("मेट्रो कार्ड में 200 रुपये का रिचार्ज करवाया", hi).lines,
    [{ kind: "expense", category: "travel", amountPaise: 20000 }],
  );
  assert.equal(
    parseFinal("आज मैंने 300 का मोबाइल रिचार्ज कराया", hi).lines?.[0].category,
    "other",
  );
  assert.deepEqual(
    parseFinal(
      "₹40 का डोसा खाया 420 का पेट्रोल भरवाया और फिर उसके बाद ₹25 की चाय पी",
      hi,
    ).lines?.map((line) => line.category),
    ["food", "fuel", "food"],
  );
  assert.equal(
    parseFinal("40 का डोसा खाया 95 रुपए का", hi).type,
    "chooseAmount",
  );
});
test("No unknown, ambiguous or invalid purchase can be dropped from a spoken list", () => {
  for (const text of [
    "आज मैं 45 का डोसा खाया 400 का मेट्रो में रिचार्ज नहीं करवाया और 35 की बिरयानी खाई",
    "45 का डोसा खाया 400 का उधार दिया और 35 की बिरयानी खाई",
    "45 का डोसा खाया 400 और 35 की बिरयानी खाई",
    "45 का डोसा खाया 400 का मेट्रो रिचार्ज किया और उसके",
    "45 का डोसा खाया 400 का मेट्रो रिचार्ज किया और बिरयानी खाई",
    "45 का डोसा खाया 400 का मेट्रो रिचार्ज किया और उसके ₹0 की बिरयानी खाई",
    "45 का डोसा खाया 400 का मेट्रो रिचार्ज किया और उसके ₹35.888 की बिरयानी खाई",
    "45 का डोसा खाया 400 का मेट्रो रिचार्ज किया और उसके -35 की बिरयानी खाई",
    "45 का डोसा खाया 400 रुपये का और 35 की बिरयानी खाई",
    "₹45 का डोसा खाया और 400 का मेट्रो रिचार्ज किया 35 का",
    "कल मैंने 45 का डोसा खाया 400 का मेट्रो रिचार्ज करवाया",
    "I had a dosa for 45 and ate biryani for 35 or 50",
    "I spent 45 on dosa and recharged my metro card for 400 and 35",
  ])
    for (const lang of [hi, en])
      assert.equal(parseFinal(text, lang).type, "clarify", text);
  const four =
    "45 का डोसा खाया 400 का मेट्रो रिचार्ज किया 35 की बिरयानी खाई 10 की चाय पी";
  assert.equal(parseFinal(four, hi).lines?.length, 4);
  assert.equal(parseFinal(four + " 50 का डोसा खाया", hi).reason, "limit");
});

test("Amount-only recognition never selects a number from an invalid or incomplete batch", () => {
  for (const lang of [hi, en]) {
    for (const text of [
      "aaj maine 0 rupye",
      "aaj maine -500 rupye",
      "aaj maine 1000000 rupye",
      "500.001",
      "₹2,00",
      "५०० नहीं ५०",
      "500 rupye aur 50",
      "50 chai aur 500 rupye",
      "मैंने 500 रुपये उधार लिए",
      "500 rupye nahi 300",
      "500 and 50",
      "500 " + "x".repeat(300),
    ])
      assert.equal(parseFinal(text, lang).type, "clarify", text);
  }
});

test("26 | No voice from a different language or a remote service", () => {
  const localHi = { lang: "hi-IN", localService: true },
    remoteEn = { lang: "en-IN", localService: false };
  assert.equal(speechVoice([remoteEn, localHi], en), undefined);
  assert.equal(speechVoice([remoteEn, localHi], hi), localHi);
  assert.equal(speechVoice([], hi), undefined);
});
test("27 | Display has common rupee amounts and translated month names", () => {
  for (const l of locales) {
    assert.equal(displayMoney(l, 12345678), "₹1,23,456.78");
    assert.equal(displayMoney(l, -1), "−₹0.01");
    assert.equal(displayMoney(l, 35000), "₹350");
    assert.throws(() => displayDay(l, "2026-02-29"), /BAD_DAY/);
  }
  assert.match(displayDay(en, day), /December/);
  assert.match(displayDay(hi, day), /दिसंबर|दिसम्बर/);
});
test("28 | Paise, spoken totals and expense-only replies in both languages", () => {
  assert.equal(spokenMoney(en, 101), "1 rupee and 1 paisa");
  assert.equal(spokenMoney(hi, 101), "1 रुपया और 1 पैसा");
  assert.match(dailyReply(en, total), /350 rupees/);
  assert.match(dailyReply(hi, total), /350 रुपये/);
  for (const l of locales) {
    assert.match(dailyReply(l, total, "expense"), /150/);
    assert.doesNotMatch(dailyReply(l, total, "expense"), /500|350/);
    assert.throws(() => dailyReply(l, { ...total, net: 0 }), /BAD_TOTALS/);
  }
});
test("29 | Empty, zero and deficit have different replies", () => {
  for (const l of locales) {
    const empty = dailyReply(l, { income: 0, expense: 0, net: 0, count: 0 });
    const equal = dailyReply(l, {
      income: 500,
      expense: 500,
      net: 0,
      count: 2,
    });
    const loss = dailyReply(l, {
      income: 10000,
      expense: 15000,
      net: -5000,
      count: 2,
    });
    assert.equal(empty, label(l, "emptyToday"));
    assert.notEqual(equal, empty);
    assert.match(
      loss,
      l === en ? /exceeded income by 50 rupees/ : /50 रुपये ज़्यादा/,
    );
  }
});
test("30 | Switching languages and restoring the backup leave the same ledger", () => {
  const s = apply(
    emptyLedger("demo-user"),
    {
      id: "test-0001",
      epoch: "demo-user",
      at,
      day,
      type: "add",
      lines: english.lines,
      source: "voice",
    },
    day,
  );
  const file = backup(s, at, day);
  for (const l of [en, hi, en]) {
    for (const row of s.entries.values()) {
      label(l, row.category);
      label(l, row.kind);
      displayDay(l, row.day);
      displayMoney(l, row.amountPaise);
    }
    const t = totals(s.entries.values(), day, until);
    assert.deepEqual(t, total);
    assert.match(dailyReply(l, t), /350/);
    assert.equal(backup(s, at, day), file);
  }
  assert.doesNotMatch(file, /en-IN|hi-IN|कमाई|Income/);
  assert.deepEqual(
    totals(previewRestore(file, "renew-001", day).entries.values(), day, until),
    total,
  );
});
