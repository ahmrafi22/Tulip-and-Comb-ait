// Runs only with TEST_DATABASE_URL, a throwaway database. Never the real one.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import pg from "pg";
import { addCustomer, call, changeLength, finish, QueueError } from "./session.ts";
import { changeSession, readSession } from "./store.ts";

const url = process.env.TEST_DATABASE_URL;
const options = { skip: url ? false : "TEST_DATABASE_URL is not set" };
let db: pg.Client;

before(async () => {
  if (!url) return;
  process.env.DATABASE_URL = url;
  db = new pg.Client({ connectionString: url });
  await db.connect();
  await db.query("drop table if exists customers, sessions");
  const schema = await readFile(new URL("../db/schema.sql", import.meta.url), "utf8");
  await db.query(schema);
  await db.query(schema); // safe to run twice
});
after(async () => {
  await db?.end();
  await (globalThis as unknown as { queuePool?: pg.Pool }).queuePool?.end();
});

test("ten visitors at once start one session", options, async () => {
  const all = await Promise.all(Array.from({ length: 10 }, () => readSession()));
  assert.equal(new Set(all.map((s) => s.id)).size, 1);
  assert.equal((await db.query("select 1 from sessions")).rowCount, 1);
});

test("what is saved is what comes back", options, async () => {
  const saved = await changeSession((s, now) => addCustomer(s, { type: "appointment", name: "O'Neil \"দোয়েল\"", scheduledAt: now + 3_600_000 }, now, randomUUID()));
  const read = await readSession();
  const order = (s: typeof read) => ({ ...s, customers: [...s.customers].sort((a, b) => a.token.localeCompare(b.token)) });
  assert.deepEqual(order(read), order(saved));
});

test("a visit length is saved, changed and cleared", options, async () => {
  const id = randomUUID();
  const minutes = async () => (await readSession()).customers.find((c) => c.id === id)!.minutes;
  await changeSession((s, now) => addCustomer(s, { type: "appointment", name: "Long visit", scheduledAt: now + 3_600_000, minutes: 60 }, now, id));
  assert.equal(await minutes(), 60);
  await changeSession((s) => changeLength(s, id, 90));
  assert.equal(await minutes(), 90);
  await changeSession((s) => changeLength(s, id, null));
  assert.equal(await minutes(), null);
});

test("five people pressing Call together: one succeeds", options, async () => {
  const s = await readSession();
  await changeSession((x, now) => finish(x, x.customers.find((c) => c.status === "serving")!.id, now));
  const target = s.customers.find((c) => c.token === "A-01")!.id;
  const results = await Promise.allSettled(Array.from({ length: 5 }, () => changeSession((x, now) => call(x, target, now))));
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  for (const r of results) if (r.status === "rejected") assert.ok(r.reason instanceof QueueError, String(r.reason));
  assert.equal((await readSession()).customers.filter((c) => c.status === "serving").length, 1);
});

test("four people added together get four different tokens", options, async () => {
  await Promise.all(Array.from({ length: 4 }, (_, i) =>
    changeSession((s, now) => addCustomer(s, { type: "walk_in", name: `Person ${i}` }, now, randomUUID()))));
  const tokens = (await readSession()).customers.filter((c) => c.name.startsWith("Person")).map((c) => c.token).sort();
  assert.deepEqual(tokens, ["W-07", "W-08", "W-09", "W-10"]);
});

test("a stale session is replaced once", options, async () => {
  const old = await readSession();
  await db.query("update sessions set last_activity_at = now() - interval '4 hours'");
  const fresh = await Promise.all(Array.from({ length: 5 }, () => readSession()));
  assert.equal(new Set(fresh.map((s) => s.id)).size, 1);
  assert.notEqual(fresh[0].id, old.id);
  assert.equal(fresh[0].customers.length, 7);
});
