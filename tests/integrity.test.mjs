import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import {
  initialize,
  readLedger,
  commit,
  preferences,
  restore,
  reset,
  openLedger,
} from "../lib/db.ts";
import {
  apply,
  previewRestore,
  backup,
  indiaDay,
  emptyLedger,
  parseFinal,
  toPaise,
  validLedgerDay,
} from "../lib/ledger.ts";
import { shift, groupDays, sum, spending } from "../lib/dates.ts";
import { recognize } from "../lib/speech.ts";
const today = indiaDay(new Date()),
  before = shift(today, -1),
  at = new Date().toISOString();
const line = { category: "food", amountPaise: 1234, kind: "expense" };
const order = (epoch, lines = [line]) => ({
  at,
  epoch,
  id: crypto.randomUUID(),
  source: "tap",
  type: "add",
  day: today,
  lines,
});
async function fresh() {
  const { profile } = await initialize();
  await reset(profile.epoch);
  return readLedger();
}
test("Preferences accept only known keys and types. Invalid change sets cannot alter the epoch", async () => {
  const s = await fresh(),
    epoch = s.profile.epoch;
  for (const values of [
    { hidden: true, epoch: false },
    { change: true },
    { unknown: true },
    { locale: "en-US" },
    { locale: null },
    { consent: 1 },
    { readAloud: "yes" },
    { background: null },
    JSON.parse('{"__proto__":true}'),
  ]) {
    await assert.rejects(preferences(epoch, values), /BAD_PREF/);
    assert.deepEqual(await readLedger(), s);
  }
  await assert.rejects(reset(null), /STALE_PROFILE/);
  await assert.rejects(preferences(null, { hidden: true }), /STALE_PROFILE/);
  await assert.rejects(commit(order(null)), /STALE_PROFILE/);
  assert.deepEqual(await readLedger(), s);
});
test("First open of an existing v1 ledger preserves its rows, locale and generation", async () => {
  const s = await fresh(),
    db = await openLedger();
  const snapshot = apply(
    emptyLedger(s.profile.epoch),
    order(s.profile.epoch),
    today,
  );
  const [row] = snapshot.entries.values();
  await db.put("entries", row);
  await db.put("meta", "hi-IN", "locale");
  const old = await initialize();
  assert.equal(old.profile.epoch, s.profile.epoch);
  assert.equal(old.profile.locale, "hi-IN");
  assert.deepEqual(old.rows, [row]);
  await commit(order(old.profile.epoch));
  assert.deepEqual(await readLedger(old), await readLedger());
});
test("Unchanged reads, preferences and single mutations avoid a full refresh", async () => {
  const s = await fresh(),
    epoch = s.profile.epoch;
  const c = order(epoch, [line, line, line]);
  await commit(c);
  const current = await readLedger(s);
  assert.deepEqual(current, await readLedger());
  await preferences(epoch, { locale: "hi-IN" });
  const changed = await readLedger(current);
  assert.strictEqual(changed.rows, current.rows);
  assert.equal(changed.profile.locale, "hi-IN");
  const old = changed.rows[0];
  await commit({
    epoch,
    id: crypto.randomUUID(),
    at,
    type: "edit",
    expectedRevision: old.revision,
    target: old.id,
    day: before,
    line: { ...line, amountPaise: 3 },
    source: "tap",
  });
  const moved = await readLedger(changed);
  assert.equal(moved.rows.at(-1).id, old.id);
  assert.strictEqual(moved.rows[0], changed.rows[1]);
  assert.equal(changed.rows[0].amountPaise, 1234);
  assert.deepEqual(moved, await readLedger());
  await commit({
    epoch,
    id: crypto.randomUUID(),
    at,
    type: "remove",
    expectedRevision: 2,
    target: old.id,
  });
  assert.deepEqual(await readLedger(moved), await readLedger());
  assert.equal(await commit(c), "replayed");
  assert.equal((await readLedger()).rows.length, 2);
});
test("Missing several tab events, including an edit with unchanged count, recovers full state", async () => {
  const s = await fresh(),
    epoch = s.profile.epoch;
  await commit(order(epoch));
  const first = await readLedger(s);
  await commit(order(epoch));
  await commit({
    type: "remove",
    id: crypto.randomUUID(),
    epoch,
    at,
    target: first.rows[0].id,
    expectedRevision: 1,
  });
  const latest = await readLedger(first);
  assert.notEqual(latest.rows[0].id, first.rows[0].id);
  assert.deepEqual(latest, await readLedger());
  await assert.rejects(reset(epoch, first.version), /CONFLICT/);
  await reset(epoch, latest.version);
  assert.equal((await readLedger(latest)).rows.length, 0);
});
test("Concurrent edit and delete on the same revision allow just one successful write", async () => {
  const s = await fresh(),
    epoch = s.profile.epoch;
  await commit(order(epoch));
  const {
    rows: [item],
  } = await readLedger();
  const change = { epoch, at, target: item.id, expectedRevision: 1 };
  const results = await Promise.allSettled([
    commit({
      ...change,
      id: crypto.randomUUID(),
      type: "edit",
      day: today,
      source: "tap",
      line,
    }),
    commit({ ...change, id: crypto.randomUUID(), type: "remove" }),
  ]);
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  assert.match(
    results.find((x) => x.status === "rejected").reason.message,
    /CONFLICT|MISSING/,
  );
});
test("Model and stored ledger match after 120 mixed writes, retries, day changes and repeated timestamps", async () => {
  let state = await fresh();
  const epoch = state.profile.epoch;
  let model = emptyLedger(epoch);
  for (let i = 0; i < 120; i++) {
    const item = state.rows[Math.floor(state.rows.length / 2)],
      source = "tap",
      day = shift(today, -(i % 9));
    let c = { ...order(epoch, [{ ...line, amountPaise: 10 + i }]), day };
    if (item && i % 3 === 1)
      c = {
        at,
        epoch,
        id: crypto.randomUUID(),
        target: item.id,
        expectedRevision: item.revision,
        type: "edit",
        line: { kind: "income", category: "work", amountPaise: 20 + i },
        day,
        source,
      };
    if (item && i % 6 === 2)
      c = {
        at,
        epoch,
        id: crypto.randomUUID(),
        target: item.id,
        expectedRevision: item.revision,
        type: "remove",
      };
    model = apply(model, c, today);
    assert.equal(await commit(c), "applied");
    if (i % 5 === 0) assert.equal(await commit(c), "replayed");
    state = await readLedger(state);
    assert.deepEqual(new Map(state.rows.map((r) => [r.id, r])), model.entries);
    assert.deepEqual(state, await readLedger());
  }
});
test("Reject ambiguous backups, non-calendar days, extra fields and data over 16 MiB", async () => {
  const epoch = "restored-01",
    sample = apply(emptyLedger(epoch), order(epoch), today);
  const file = JSON.parse(backup(sample, at, today));
  for (const patch of [
    { day: "0000-01-01" },
    { day: "2025-02-29" },
    { amountPaise: 0 },
    { amountPaise: 1.5 },
    { amountPaise: "100" },
    { id: "bad" },
    { category: "work" },
    { revision: Number.MAX_SAFE_INTEGER },
    { text: "unrequested" },
    { createdAt: "not a timestamp" },
    { source: "unrecognized" },
  ]) {
    assert.throws(() =>
      previewRestore(
        JSON.stringify({
          ...file,
          entries: [{ ...file.entries[0], ...patch }],
        }),
        epoch,
        today,
      ),
    );
  }
  assert.throws(
    () => previewRestore(" ".repeat(16777217), epoch, today),
    /BACKUP_LIMIT/,
  );
  assert.throws(
    () => previewRestore("अ".repeat(5600000), epoch, today),
    /BACKUP_LIMIT/,
  );
  assert.equal(validLedgerDay("0001-01-01", today), true);
  assert.equal(validLedgerDay(shift(today, 1), today), false);
});
test("Bulk import is atomic across multiple write batches, including a late duplicate", async () => {
  const s = await fresh(),
    epoch = s.profile.epoch,
    source = emptyLedger(crypto.randomUUID());
  const [template] = apply(
    emptyLedger(epoch),
    order(epoch),
    today,
  ).entries.values();
  for (let i = 0; i < 600; i++) {
    const id = "entry-000" + i + ":0";
    source.entries.set(id, { ...template, id });
  }
  source.entries.set("repeated", template);
  source.entries.set("again", template);
  await assert.rejects(restore(source, epoch));
  assert.deepEqual(await readLedger(), s);
  source.entries.delete("again");
  await restore(source, epoch);
  const after = await readLedger(s);
  assert.equal(after.rows.length, 601);
  assert.equal(sum(after.rows).expense, 601 * 1234);
  assert.notEqual(after.profile.epoch, epoch);
});
test("History keeps the full subtotal when a displayed date spans two pages", () => {
  const r = [
    ...Array.from({ length: 32 }, () => ({ ...line, day: today })),
    { ...line, day: before },
  ];
  const groups = groupDays(r, 25);
  assert.equal(groups.length, 1);
  assert.equal(sum(groups[0][1]).expense, 32 * 1234);
  assert.equal(groupDays(r, 50).length, 2);
});
test("Money across a large ledger preserves every paisa and category shares", () => {
  const rows = Array.from({ length: 50000 }, (_, i) => ({
    ...line,
    category: ["food", "other", "travel", "fuel"][i % 4],
    amountPaise: 99999999,
  }));
  assert.equal(sum(rows).net, -4999999950000);
  assert.deepEqual(
    spending(rows).map((b) => b.percent),
    [25, 25, 25, 25],
  );
  assert.equal(toPaise("₹९,९९,९९९.९९"), 99999999);
});
test("Everyday Hindi and English amounts and category-first Hindi", () => {
  const cases = [
    ["आज चाय पर ५० रुपये खर्च किए।", "hi-IN", 5000, "food"],
    ["आज मैंने बीस रुपये दूध पर खर्च किए।", "hi-IN", 2000, "food"],
    ["आज पच्चीस रुपये खर्च किए।", "hi-IN", 2500, "other"],
    ["आज पचहत्तर रुपये ऑटो में खर्च किए।", "hi-IN", 7500, "travel"],
    ["I spent twenty rupees on tea.", "en-IN", 2000, "food"],
    ["Spent thirty-five on coffee", "en-IN", 3500, "food"],
    ["I earned three hundred rupees", "en-IN", 30000, "work"],
  ];
  for (const [input, locale, amountPaise, category] of cases) {
    const result = parseFinal(input, locale);
    assert.deepEqual(
      result.lines,
      [
        {
          amountPaise,
          kind: category === "work" ? "income" : "expense",
          category,
        },
      ],
      input,
    );
  }
  const full = parseFinal(
    "आज पाँच सौ रुपये कमाए, सौ रुपये सब्ज़ी पर, और पचास रुपये पेट्रोल पर खर्च किए।",
    "hi-IN",
  );
  assert.equal(sum(full.lines).net, 35000);
  assert.deepEqual(parseFinal("आज कितने रुपये बचे?", "hi-IN"), {
    type: "query",
    field: "net",
  });
});
test("Ambiguous amounts never produce partial transactions", () => {
  for (const input of [
    "I spent 50 100 on tea",
    "I spent 50 on tea and 30 on nothing",
    "I spent 0.001 on food",
    "I spent 1,00 on tea",
    "I spent 100.10.20 on fuel",
    "I earned 500 and spent",
    "I spent twenty twenty on milk",
    "I spent do on tea",
  ]) {
    assert.equal(parseFinal(input, "en-IN").type, "clarify", input);
  }
});
test("Malformed, denied and late voice events do not save or invoke callbacks twice", () => {
  let mic;
  globalThis.window = {
    SpeechRecognition: class {
      constructor() {
        mic = this;
      }
      start() {}
      abort() {}
      stop() {}
    },
  };
  try {
    for (const [reason, want] of [
      ["not-allowed", "denied"],
      ["no-speech", "unclear"],
      ["network", "noMic"],
      ["missing", "unclear"],
    ]) {
      const results = [];
      recognize(
        "hi-IN",
        () => {},
        (s) => results.push(s),
        (e) => results.push(e),
      );
      const finish = mic.onend;
      if (reason === "missing") mic.onresult({ results: [{ isFinal: true }] });
      else mic.onerror({ error: reason });
      finish();
      assert.deepEqual(results, [want]);
    }
  } finally {
    delete globalThis.window;
  }
});
test("Gregorian leap years, month ends and strict UTC timestamps are validated on import", () => {
  for (const d of [
    "2000-02-29",
    "2024-02-29",
    "0001-01-01",
    "1900-02-28",
    "2025-04-30",
  ])
    assert.ok(validLedgerDay(d, today), d);
  for (const d of [
    "0000-01-01",
    "1900-02-29",
    "2024-02-30",
    "2025-04-31",
    "2025-13-01",
    "2025-01-00",
    "2025-00-31",
    "2025-1-01",
  ])
    assert.equal(validLedgerDay(d, today), false, d);
  const epoch = crypto.randomUUID();
  const data = JSON.parse(
    backup(apply(emptyLedger(epoch), order(epoch), today), at, today),
  );
  for (const value of [
    "2024-03-02T24:00:00.000Z",
    "2024-03-02T23:60:00.000Z",
    "2024-03-02T23:59:60.000Z",
    "1900-02-29T23:59:59.999Z",
    "0000-01-01T00:00:00.000Z",
    "2025-04-30T12:00:00Z",
  ]) {
    data.entries[0].updatedAt = value;
    assert.throws(
      () => previewRestore(JSON.stringify(data), epoch, today),
      /BAD_TIME/,
      value,
    );
  }
});
