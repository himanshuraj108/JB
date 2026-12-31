import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  apply,
  backup,
  emptyLedger,
  indiaDay,
  parseFinal as parseSpeech,
  previewRestore,
  toPaise,
  totals,
} from "../lib/ledger.ts";

const parseFinal = (text) => parseSpeech(text, "hi-IN");
const today = "2026-12-30",
  tomorrow = "2026-12-31",
  at = "2026-12-30T12:00:00.000Z";
const epoch = "profile-1",
  cmd = { id: "sale-0001", at, epoch };
const line = { kind: "expense", amountPaise: 5000, category: "fuel" };
const input = "Aaj ₹500 kamaye, ₹100 sabzi aur ₹50 petrol mein kharch kiye.";
const draft = parseFinal(input);
const add = {
  ...cmd,
  type: "add",
  day: today,
  source: "voice",
  lines: draft.lines,
};
const blank = () => emptyLedger(epoch);
const saved = () => apply(blank(), add, today);
const edit = {
  id: "edit-0001",
  epoch,
  at,
  type: "edit",
  target: "sale-0001:2",
  expectedRevision: 1,
  day: today,
  source: "tap",
  line: { ...line, amountPaise: 6000 },
};
const remove = {
  epoch,
  at,
  type: "remove",
  target: "sale-0001:2",
  id: "drop-0001",
  expectedRevision: 1,
};
const sum = (s) => totals(s.entries.values(), today, tomorrow);
const result = { income: 50000, expense: 15000, net: 35000, count: 3 };

test("01 | Romanised Hindi yields three proposed entries", () => {
  assert.equal(draft.type, "draft");
  assert.deepEqual(
    draft.lines.map((l) => l.amountPaise),
    [50000, 10000, 5000],
  );
  assert.deepEqual(
    draft.lines.map((l) => l.category),
    ["work", "food", "fuel"],
  );
});
test("02 | supported Hindi words and digits", () => {
  assert.deepEqual(
    parseFinal("आज पाँच सौ कमाए, सौ सब्जी और ५० पेट्रोल में खर्च किए।"),
    draft,
  );
  assert.equal(parseFinal("पचास चाय").lines[0].amountPaise, 5000);
});
test("03 | inquiry is read-only", () => {
  assert.deepEqual(parseFinal("Aaj kitna bacha?"), {
    type: "query",
    field: "net",
  });
  assert.deepEqual(parseFinal("आज कितना खर्च हुआ?"), {
    type: "query",
    field: "expense",
  });
});
test("04 | unknown words and incomplete batches clarify the whole draft", () => {
  for (const x of [
    "",
    "kal 50 chai",
    "50 chai aur 200",
    "50 chai aur 100 udhaar",
    "50 nahi 500 chai",
    "nahi 50 chai",
    "50 kamaye kharch kiye",
    "100 petrol refund",
    "50 auto aur ",
  ]) {
    assert.equal(parseFinal(x).type, "clarify", x);
  }
});
test("05 | four-item limit and invalid amount", () => {
  assert.equal(
    parseFinal(Array(5).fill("1 chai").join(" aur ")).reason,
    "limit",
  );
  assert.equal(parseFinal("0 chai").reason, "amount");
});
test("06 | exact decimal input, Indian grouping and upper limit", () => {
  assert.equal(toPaise("₹0.01"), 1);
  assert.equal(toPaise("9,99,999.99"), 99999999);
  assert.equal(toPaise("१२.५"), 1250);
  for (const val of [
    "1,2",
    "1.234",
    "-9",
    "1e2",
    "0",
    "",
    "10,00,000",
    "1..20",
    "1,20,00",
  ]) {
    assert.throws(() => toPaise(val), /BAD_AMOUNT/);
  }
});
test("07 | the example adds to 350 rupees net", () =>
  assert.deepEqual(sum(saved()), result));
test("08 | double click is one command", () => {
  const before = saved();
  assert.equal(apply(before, add, today), before);
  assert.deepEqual(sum(before), result);
});
test("09 | equal amounts with independent command IDs remain valid", () => {
  const next = apply(saved(), { ...add, id: "sale-0002" }, today);
  assert.equal(sum(next).net, 70000);
});
test("10 | invalid second entry leaves first entry and receipt unwritten", () => {
  const s = blank();
  assert.throws(
    () =>
      apply(s, { ...add, lines: [line, { ...line, amountPaise: -1 }] }, today),
    /BAD_AMOUNT/,
  );
  assert.equal(s.entries.size + s.receipts.size, 0);
});
test("11 | revision guards an edit and a second stale writer", () => {
  const next = apply(saved(), edit, today);
  assert.equal(sum(next).net, 34000);
  assert.equal(next.entries.get(edit.target).revision, 2);
  assert.throws(
    () => apply(next, { ...edit, id: "edit-0002" }, today),
    /CONFLICT/,
  );
  assert.throws(() => apply(next, remove, today), /CONFLICT/);
});
test("12 | remove, retry and old add do not resurrect a deleted row", () => {
  const next = apply(saved(), remove, today);
  assert.equal(sum(next).net, 40000);
  assert.equal(apply(next, remove, today), next);
  assert.equal(apply(next, add, today), next);
  assert.throws(() => apply(next, edit, today), /MISSING/);
});
test("13 | a new profile epoch rejects old commands", () => {
  assert.throws(
    () => apply(emptyLedger("profile-2"), add, today),
    /STALE_PROFILE/,
  );
});
test("14 | daily windows use India midnight including year rollover", () => {
  assert.equal(indiaDay(new Date("2026-12-31T18:29:59Z")), "2026-12-31");
  assert.equal(indiaDay(new Date("2026-12-31T18:30:00Z")), "2027-01-01");
  const s = apply(
    saved(),
    { ...add, id: "sale-0002", day: tomorrow },
    tomorrow,
  );
  assert.deepEqual(sum(s), result);
  assert.equal(totals(s.entries.values(), "2026-12-01", "2027-01-01").count, 6);
});
test("15 | reject malformed or future dates", () => {
  for (const day of ["2026-02-29", "2026-1-1", tomorrow])
    assert.throws(() => apply(blank(), { ...add, day }, today), /BAD_DAY/);
});
test("16 | distinguish zero entries from spending above income", () => {
  assert.equal(sum(blank()).count, 0);
  const next = apply(blank(), { ...add, lines: [line] }, today);
  assert.equal(sum(next).net, -5000);
});
test("17 | portable backup round trip carries no raw speech", () => {
  const b = backup(saved(), at, today);
  assert.equal(b.includes(input), false);
  const restored = previewRestore(b, "profile-2", today);
  assert.deepEqual(sum(restored), result);
  assert.equal(restored.receipts.size, 0);
});
test("18 | corrupt, foreign, duplicate and extra fields rejected", () => {
  const v = JSON.parse(backup(saved(), at, today));
  const row = v.entries[0];
  for (const x of [
    { ...v, version: 2 },
    { ...v, currency: "USD" },
    { ...v, entries: [row, row] },
    { ...v, entries: [{ ...row, transcript: "forbidden" }] },
    { ...v, entries: [{ ...row, amountPaise: 1.5 }] },
    { ...v, entries: [{ ...row, category: "<script>" }] },
    { ...v, entries: [{ ...row, id: "oops" }] },
  ])
    assert.throws(() => previewRestore(JSON.stringify(x), "profile-2", today));
});
test("19 | sample file has the reference totals", () => {
  const fixture = readFileSync(
    new URL("../examples/ledger.json", import.meta.url),
    "utf8",
  );
  assert.deepEqual(sum(previewRestore(fixture, "profile-2", today)), result);
});
test("20 | periods and source validation", () => {
  assert.throws(() => totals([], tomorrow, today), /BAD_RANGE/);
  assert.throws(
    () => apply(blank(), { ...add, source: "unknown" }, today),
    /BAD_SOURCE/,
  );
});
