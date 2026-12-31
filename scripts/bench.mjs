import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import {
  initialize,
  readLedger,
  commit,
  restore,
  preferences,
} from "../lib/db.ts";
import { emptyLedger, indiaDay } from "../lib/ledger.ts";
import { sum, timeLabel } from "../lib/dates.ts";
import { displayMoney } from "../lib/languages.ts";
const count = Number(process.argv[2] ?? 5000);
if (!Number.isSafeInteger(count) || count < 1 || count > 49995)
  throw Error("Choose 1 to 49,995 initial entries. The benchmark adds five.");
const at = new Date().toISOString(),
  day = indiaDay(new Date());
const target = emptyLedger(crypto.randomUUID());
for (let i = 0; i < count; i++) {
  const id = "record-" + String(i).padStart(6, "0") + ":0";
  target.entries.set(id, {
    id,
    kind: "expense",
    category: "food",
    amountPaise: 500,
    source: "tap",
    day,
    revision: 1,
    createdAt: at,
    updatedAt: at,
  });
}
async function time(name, task, runs = 1) {
  const times = [];
  for (let i = 0; i < runs; i++) {
    const begin = performance.now();
    await task();
    times.push(performance.now() - begin);
  }
  times.sort((a, b) => a - b);
  console.log(
    name,
    times[Math.floor(times.length / 2)].toFixed(2),
    "ms median of",
    runs,
  );
}
const first = await initialize();
await time("restore", () => restore(target, first.profile.epoch));
let current;
await time("initial read", async () => {
  current = await readLedger();
});
const epoch = current.profile.epoch;
await time(
  "focus",
  async () => {
    current = await readLedger(current);
  },
  5,
);
await time(
  "preference",
  async () => {
    await preferences(epoch, { hidden: !current.profile.hidden });
    current = await readLedger(current);
  },
  5,
);
await time(
  "add and refresh",
  async () => {
    await commit({
      id: crypto.randomUUID(),
      epoch,
      type: "add",
      source: "tap",
      at,
      day,
      lines: [{ kind: "income", amountPaise: 1500, category: "work" }],
    });
    current = await readLedger(current);
  },
  5,
);
await time(
  "format 25 rows",
  () => {
    for (const r of current.rows.slice(0, 25)) {
      timeLabel(r.createdAt, "hi-IN");
      displayMoney("hi-IN", r.amountPaise);
    }
  },
  7,
);
if (
  current.rows.length !== count + 5 ||
  sum(current.rows).net !== 7500 - 500 * count
)
  throw Error("Incorrect result");
if (count + 5 === 50000) {
  await assert.rejects(
    commit({
      id: crypto.randomUUID(),
      epoch,
      type: "add",
      source: "tap",
      at,
      day,
      lines: [{ kind: "income", amountPaise: 1, category: "work" }],
    }),
    /BACKUP_LIMIT/,
  );
  const stillFull = await readLedger(current);
  assert.equal(stillFull.rows.length, 50000);
  assert.equal(stillFull.version, current.version);
  console.log("Entry 50,001 rejected. The first 50,000 are intact.");
}
