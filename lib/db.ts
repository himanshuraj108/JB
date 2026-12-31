import {
  openDB,
  type DBSchema,
  type IDBPDatabase,
  type IDBPTransaction,
} from "idb";
import {
  apply,
  emptyLedger,
  indiaDay,
  validateEntry,
  type Entry,
  type Command,
  type Snapshot,
} from "./ledger.ts";
import { chooseLocale, type Locale } from "./languages.ts";

export type Preferences = {
  locale: Locale | null;
  hidden: boolean;
  background: boolean;
  readAloud: boolean;
  consent: boolean;
};
export type Profile = Preferences & { epoch: string };
// Only the identifiers of the most recent mutation are needed to refresh another tab.
type Change = { previous: string; version: string; ids: string[] };
export type State = { profile: Profile; rows: Entry[]; version: string };
interface Schema extends DBSchema {
  meta: { key: string; value: string | boolean | Change };
  entries: {
    key: string;
    value: Entry;
    indexes: { byDay: string; byDayCreated: [string, string, string] };
  };
  receipts: { key: string; value: { id: string } };
}
const stores = ["meta", "entries", "receipts"] as const;
type Write = IDBPTransaction<Schema, typeof stores, "readwrite">;
type DB = IDBPDatabase<Schema>;
let connection: Promise<DB> | undefined;
export function openLedger() {
  if (!connection)
    connection = new Promise<DB>((resolve, reject) => {
      let blocked = false;
      openDB<Schema>("voice-ledger", 1, {
        upgrade(db) {
          db.createObjectStore("meta");
          db.createObjectStore("receipts", { keyPath: "id" });
          const entries = db.createObjectStore("entries", { keyPath: "id" });
          entries.createIndex("byDay", "day");
          entries.createIndex("byDayCreated", ["day", "createdAt", "id"]);
        },
        blocked() {
          blocked = true;
          reject(new Error("BLOCKED"));
        },
        blocking() {
          const c = connection;
          connection = undefined;
          void c?.then((db) => db.close());
        },
        terminated() {
          connection = undefined;
        },
      }).then((db) => {
        if (blocked) db.close();
        else resolve(db);
      }, reject);
    }).catch((e) => {
      connection = undefined;
      throw e;
    });
  return connection;
}

const bootstrap = Symbol("initialize");
async function write<T>(
  epoch: string | typeof bootstrap,
  fn: (tx: Write) => Promise<T>,
) {
  const db = await openLedger();
  const tx = db.transaction(stores, "readwrite");
  const done = tx.done;
  void done.catch(() => {});
  try {
    if (
      epoch !== bootstrap &&
      (typeof epoch !== "string" ||
        !epoch ||
        (await tx.objectStore("meta").get("epoch")) !== epoch)
    )
      throw new Error("STALE_PROFILE");
    const result = await fn(tx);
    await done;
    return result;
  } catch (err) {
    try {
      tx.abort();
    } catch {}
    await done.catch(() => {});
    throw err;
  }
}
export async function initialize() {
  await write(bootstrap, async (tx) => {
    const meta = tx.objectStore("meta");
    if (!(await meta.get("epoch")))
      await meta.add(crypto.randomUUID(), "epoch");
  });
  return readLedger();
}
function changeInfo(raw: unknown, epoch: string): Change {
  // Before incremental refresh was introduced, a database had no change record.
  if (raw === undefined) return { previous: "", version: epoch, ids: [] };
  const c = raw as Change;
  if (
    !c ||
    typeof c.previous !== "string" ||
    typeof c.version !== "string" ||
    !Array.isArray(c.ids) ||
    c.ids.length > 4 ||
    c.ids.some((id) => typeof id !== "string")
  )
    throw Error("BAD_CHANGE");
  return c;
}
function precedes(a: Entry, b: Entry) {
  if (a.day !== b.day) return a.day > b.day;
  if (a.createdAt !== b.createdAt) return a.createdAt > b.createdAt;
  return a.id > b.id;
}
function patchRows(
  rows: Entry[],
  ids: string[],
  changed: (Entry | undefined)[],
  today: string,
) {
  const result = rows.filter((r) => !ids.includes(r.id));
  for (const entry of changed) {
    if (!entry) continue;
    validateEntry(entry, today);
    let lo = 0,
      hi = result.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (precedes(result[mid], entry)) lo = mid + 1;
      else hi = mid;
    }
    result.splice(lo, 0, entry);
  }
  return result;
}
// Keep large cold loads responsive on phones. Never yield inside a write transaction.
async function checkSnapshot(rows: Entry[], today: string) {
  let start = performance.now();
  for (let i = 0; i < rows.length; i++) {
    validateEntry(rows[i], today);
    if (
      typeof window !== "undefined" &&
      (i + 1) % 512 === 0 &&
      performance.now() - start > 8
    ) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      start = performance.now();
    }
  }
}
export async function readLedger(previous?: State): Promise<State> {
  const db = await openLedger(),
    tx = db.transaction(["meta", "entries"], "readonly");
  const m = tx.objectStore("meta"),
    items = tx.objectStore("entries");
  // A denied request can also reject tx.done. Keep both on the caller's error path.
  const done = tx.done;
  void done.catch(() => {});
  const [
    epoch,
    locale,
    hidden,
    background,
    readAloud,
    consent,
    rawChange,
    count,
  ] = await Promise.all([
    m.get("epoch"),
    m.get("locale"),
    m.get("hidden"),
    m.get("background"),
    m.get("readAloud"),
    m.get("consent"),
    m.get("change"),
    items.count(),
  ]);
  if (typeof epoch !== "string" || !epoch) throw new Error("STALE_PROFILE");
  const change = changeInfo(rawChange, epoch);
  const same = previous?.profile.epoch === epoch;
  let rows: Entry[] | undefined;
  if (
    same &&
    previous.version === change.version &&
    previous.rows.length === count
  ) {
    rows = previous.rows;
  } else if (same && previous.version === change.previous) {
    const changed = await Promise.all(change.ids.map((id) => items.get(id)));
    rows = patchRows(previous.rows, change.ids, changed, indiaDay(new Date()));
    if (rows.length !== count) rows = undefined;
  }
  // A first open, missed tab events, reset or restore needs the complete snapshot.
  if (!rows) {
    rows = await items.index("byDayCreated").getAll();
    if (rows.length !== count) throw Error("INCOMPLETE_LEDGER");
    rows.reverse();
    await done;
    await checkSnapshot(rows, indiaDay(new Date()));
  } else await done;
  return {
    version: change.version,
    profile: {
      epoch,
      locale: chooseLocale(locale),
      hidden: hidden === true,
      background: background !== false,
      readAloud: readAloud === true,
      consent: consent === true,
    },
    rows,
  };
}
export async function preferences(
  epoch: string,
  changes: Partial<Preferences>,
) {
  const prefs = Object.entries(changes);
  for (const [k, v] of prefs) {
    if (
      k === "locale"
        ? !chooseLocale(v)
        : !["hidden", "background", "readAloud", "consent"].includes(k) ||
          typeof v !== "boolean"
    )
      throw new Error("BAD_PREF");
  }
  await write(epoch, async (tx) => {
    const meta = tx.objectStore("meta");
    for (const [key, value] of prefs)
      if (value != null) await meta.put(value, key);
  });
}
// Run the pure reference model on only the touched record, inside the same
// transaction as the unique receipt. A retry never replays a deletion or add.
export async function commit(command: Command) {
  const c = structuredClone(command);
  return write(c.epoch, async (tx) => {
    const items = tx.objectStore("entries"),
      receipts = tx.objectStore("receipts");
    const meta = tx.objectStore("meta");
    const [seen, rawChange] = await Promise.all([
      receipts.get(c.id),
      meta.get("change"),
    ]);
    if (seen) return "replayed" as const;
    const previous = changeInfo(rawChange, c.epoch).version;
    const snap = emptyLedger(c.epoch);
    if (c.type !== "add") {
      const row = await items.get(c.target);
      if (row) snap.entries.set(row.id, row);
    }
    const next = apply(snap, c, indiaDay(new Date()));
    if (c.type === "add") {
      if ((await items.count()) + next.entries.size > 50000)
        throw new Error("BACKUP_LIMIT");
      for (const row of next.entries.values()) await items.add(row);
    } else if (c.type === "remove") await items.delete(c.target);
    else await items.put(next.entries.get(c.target)!);
    const ids = c.type === "add" ? [...next.entries.keys()] : [c.target];
    await meta.put({ previous, version: crypto.randomUUID(), ids }, "change");
    await receipts.add({ id: c.id });
    return "applied" as const;
  });
}
export async function restore(snapshot: Snapshot, epoch: string) {
  const rows = Array.from(snapshot.entries.values(), (r) => ({ ...r })),
    today = indiaDay(new Date());
  if (!rows.length || rows.length > 50000) throw new Error("BAD_BACKUP");
  await checkSnapshot(rows, today);
  await write(epoch, async (tx) => {
    const items = tx.objectStore("entries");
    if (await items.count()) throw new Error("OCCUPIED");
    await tx.objectStore("receipts").clear();
    await tx.objectStore("meta").delete("change");
    // Keep the restore atomic, while avoiding one browser round trip per entry.
    for (let i = 0; i < rows.length; i += 256) {
      await Promise.all(rows.slice(i, i + 256).map((row) => items.add(row)));
    }
    await tx.objectStore("meta").put(crypto.randomUUID(), "epoch");
  });
}
export async function reset(epoch: string, expectedVersion?: string) {
  await write(epoch, async (tx) => {
    if (
      expectedVersion !== undefined &&
      changeInfo(await tx.objectStore("meta").get("change"), epoch).version !==
        expectedVersion
    )
      throw Error("CONFLICT");
    for (const name of stores) await tx.objectStore(name).clear();
    await tx.objectStore("meta").put(crypto.randomUUID(), "epoch");
  });
}
