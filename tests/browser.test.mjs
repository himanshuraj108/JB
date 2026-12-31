import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import {
  initialize,
  readLedger,
  commit,
  restore,
  reset,
  preferences,
} from "../lib/db.ts";
import {
  backup,
  emptyLedger,
  indiaDay,
  parseFinal,
  previewRestore,
} from "../lib/ledger.ts";
import { spending, sum, shift } from "../lib/dates.ts";
import { recognize } from "../lib/speech.ts";
const day = indiaDay(new Date()),
  at = new Date().toISOString();
const sample = "I earned 500, spent 100 on vegetables and 50 on petrol.";
const lines = parseFinal(sample, "en-IN").lines;
const start = () => initialize();
function command(epoch) {
  return {
    epoch,
    at,
    id: crypto.randomUUID(),
    type: "add",
    source: "voice",
    day,
    lines,
  };
}
async function fresh() {
  const { profile } = await start();
  await reset(profile.epoch);
  return readLedger();
}
test("A clean install has no language and no fictional records", async () => {
  const x = await start();
  assert.equal(x.profile.locale, null);
  assert.equal(x.rows.length, 0);
});
test("Two simultaneous submissions commit once. A language change preserves data.", async () => {
  const {
    profile: { epoch },
  } = await fresh();
  const c = command(epoch);
  const out = await Promise.all([commit(c), commit(c)]);
  assert.deepEqual(out.sort(), ["applied", "replayed"]);
  const { rows } = await readLedger();
  assert.deepEqual(sum(rows), {
    count: 3,
    income: 50000,
    expense: 15000,
    net: 35000,
  });
  await preferences(epoch, { locale: "hi-IN", hidden: true });
  const result = await readLedger();
  assert.equal(result.profile.locale, "hi-IN");
  assert.deepEqual(result.rows, rows);
  assert.equal(result.profile.hidden, true);
});
test("A single invalid item rolls back all new rows", async () => {
  const {
      profile: { epoch },
    } = await fresh(),
    c = command(epoch);
  await assert.rejects(
    commit({ ...c, lines: [...lines, { ...lines[0], amountPaise: -5 }] }),
  );
  assert.equal((await readLedger()).rows.length, 0);
  assert.equal(await commit(c), "applied");
});
test("Saved corrections and deletions reject stale revisions and cannot replay", async () => {
  const {
    profile: { epoch },
  } = await fresh();
  const c = command(epoch);
  await commit(c);
  const edit = {
    id: crypto.randomUUID(),
    at,
    epoch,
    type: "edit",
    target: c.id + ":2",
    day,
    source: "tap",
    expectedRevision: 1,
    line: { ...lines[2], amountPaise: 6000 },
  };
  await commit(edit);
  assert.equal(sum((await readLedger()).rows).net, 34000);
  await assert.rejects(
    commit({ ...edit, id: crypto.randomUUID() }),
    /CONFLICT/,
  );
  const remove = {
    id: crypto.randomUUID(),
    at,
    epoch,
    type: "remove",
    target: c.id + ":2",
    expectedRevision: 2,
  };
  await commit(remove);
  assert.equal(await commit(remove), "replayed");
  assert.equal(sum((await readLedger()).rows).net, 40000);
  assert.equal(await commit(c), "replayed");
  assert.equal((await readLedger()).rows.length, 2);
});
test("A restore checks for new records at commit, switches profile generation and keeps language", async () => {
  const {
    profile: { epoch },
  } = await fresh();
  await commit(command(epoch));
  const { rows } = await readLedger();
  const model = emptyLedger(epoch);
  rows.forEach((r) => model.entries.set(r.id, r));
  const file = backup(model, at, day);
  const staged = previewRestore(file, crypto.randomUUID(), day);
  await assert.rejects(restore(staged, epoch), /OCCUPIED/);
  await reset(epoch);
  const next = (await readLedger()).profile.epoch;
  await preferences(next, { locale: "hi-IN" });
  await restore(staged, next);
  const restored = await readLedger();
  assert.notEqual(restored.profile.epoch, next);
  assert.equal(restored.profile.locale, "hi-IN");
  assert.deepEqual(restored.rows, rows);
  await assert.rejects(commit(command(next)), /STALE_PROFILE/);
  await assert.rejects(reset(epoch), /STALE_PROFILE/);
});
test("A restore collision aborts the complete transaction", async () => {
  const {
    profile: { epoch },
  } = await fresh();
  await commit(command(epoch));
  const [row] = (await readLedger()).rows;
  const { profile } = await fresh();
  const broken = emptyLedger(crypto.randomUUID());
  broken.entries.set("first", row);
  broken.entries.set("second", row);
  await assert.rejects(restore(broken, profile.epoch));
  const result = await readLedger();
  assert.equal(result.rows.length, 0);
  assert.equal(result.profile.epoch, profile.epoch);
});
test("Speech recognition accepts missing punctuation without losing an entry", () => {
  assert.deepEqual(
    parseFinal("I earned 500 spent 100 on vegetables and 50 on petrol", "en-IN")
      .lines,
    lines,
  );
  assert.deepEqual(
    parseFinal(
      "आज 500 रुपये कमाए 100 रुपये सब्ज़ी पर और 50 रुपये पेट्रोल पर खर्च किए",
      "hi-IN",
    ).lines,
    lines,
  );
  assert.equal(
    parseFinal("आज 50 रुपये चाय में खर्च किए।", "hi-IN").lines[0].amountPaise,
    5000,
  );
});
test("Reports keep leap days, month boundaries and correct category shares", () => {
  assert.equal(shift("2024-03-01", -1), "2024-02-29");
  assert.equal(shift("2026-12-31", 1, true), "2027-01-01");
  assert.deepEqual(
    spending(lines).map((x) => [x.category, Math.round(x.share)]),
    [
      ["food", 67],
      ["fuel", 33],
    ],
  );
});
test("Interim voice results cannot save or survive cancellation", () => {
  let mock;
  globalThis.window = {
    SpeechRecognition: class {
      constructor() {
        mock = this;
      }
      start() {}
      stop() {}
      abort() {}
    },
  };
  const received = [];
  let handle = recognize(
    "hi-IN",
    () => {},
    (s) => received.push(s),
    (e) => received.push(e),
  );
  assert.equal(mock.lang, "hi-IN");
  mock.onresult({ results: [{ isFinal: false, 0: { transcript: "50" } }] });
  const delayed = mock.onresult;
  handle.cancel();
  delayed({ results: [{ isFinal: true, 0: { transcript: "100" } }] });
  assert.deepEqual(received, []);
  handle = recognize(
    "en-IN",
    () => {},
    (s) => received.push(s),
    (e) => received.push(e),
  );
  mock.onresult({ results: [{ isFinal: true, 0: { transcript: sample } }] });
  assert.deepEqual(received, [sample]);
  handle.cancel();
  delete globalThis.window;
});
test("Rounding preserves 100% and exact half percentage values", () => {
  const amounts = (counts) =>
    spending(
      counts.map((n, i) => ({
        kind: "expense",
        amountPaise: n,
        category: ["food", "fuel", "travel"][i],
      })),
    ).map((r) => r.percent);
  assert.deepEqual(amounts([10000, 6000]), [62.5, 37.5]);
  assert.deepEqual(amounts([100, 100, 100]), [33.4, 33.3, 33.3]);
  assert.deepEqual(amounts([]), []);
});
