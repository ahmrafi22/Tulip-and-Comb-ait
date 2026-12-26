import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { MINUTE } from "./queue.ts";
import {
  addCustomer, call, changeLength, changeSettings, finish, isStale, markArrived, noShow, QueueError, reschedule, sampleSession,
} from "./session.ts";
import type { Session } from "./session.ts";
import { publicView, staffView } from "./views.ts";

const NOW = Date.UTC(2026, 11, 26, 9);
const start = () => sampleSession(NOW, randomUUID);
const id = (s: Session, token: string) => s.customers.find((c) => c.token === token)!.id;
const refuses = (fn: () => unknown, message: RegExp, field?: string) =>
  assert.throws(fn, (e) => e instanceof QueueError && message.test(e.message) && e.field === field);

test("the sample shows the rule at work", () => {
  assert.deepEqual(staffView(start(), NOW).queue.map((r) => r.token), ["A-01", "A-02", "W-04", "A-03", "W-05", "W-06"]);
});

test("adding gives the next token, and bad details are refused with a field", () => {
  let s = addCustomer(start(), { type: "walk_in", name: "  Rumi   P. " }, NOW, "x");
  assert.deepEqual([s.customers.at(-1)!.token, s.customers.at(-1)!.name], ["W-07", "Rumi P."]);
  s = addCustomer(s, { type: "appointment", name: "Asha", scheduledAt: NOW + 30 * MINUTE }, NOW, "y");
  assert.deepEqual([s.customers.at(-1)!.token, s.customers.at(-1)!.status], ["A-04", "booked"]);
  refuses(() => addCustomer(s, { type: "walk_in", name: "  " }, NOW, "z"), /name/, "name");
  refuses(() => addCustomer(s, { type: "walk_in", name: "a".repeat(41) }, NOW, "z"), /40/, "name");
  refuses(() => addCustomer(s, { type: "appointment", name: "A" }, NOW, "z"), /time/, "scheduledAt");
  refuses(() => addCustomer(s, { type: "appointment", name: "A", scheduledAt: NOW - 60 * MINUTE }, NOW, "z"), /passed/, "scheduledAt");
  refuses(() => addCustomer(s, { type: "other", name: "A" }, NOW, "z"), /Walk-in/, "type");
});

test("calling: only the next person, only with a free chair", () => {
  const s = start();
  refuses(() => call(s, id(s, "A-01"), NOW), /Finish W-03 first/);
  const free = finish(s, id(s, "W-03"), NOW);
  refuses(() => call(free, id(s, "W-04"), NOW), /queue changed/);
  refuses(() => call(free, id(s, "A-03"), NOW), /queue changed/);
  const called = call(free, id(s, "A-01"), NOW);
  assert.equal(called.bookingStreak, 1);
  assert.equal(staffView(called, NOW).chairs[0].customer?.token, "A-01");
  refuses(() => call(called, id(s, "A-01"), NOW), /queue changed/);
});

test("an out of turn call is recorded, and a booking still counts towards the limit", () => {
  const first = start();
  const s = finish(first, id(first, "W-03"), NOW);
  refuses(() => call(s, id(s, "A-02"), NOW, { reason: " " }), /why/, "reason");
  const early = call(s, id(s, "A-02"), NOW, { reason: "Leaving soon" });
  assert.equal(early.customers.find((c) => c.token === "A-02")!.outOfTurnReason, "Leaving soon");
  assert.equal(early.bookingStreak, 1);
  assert.equal(call(s, id(s, "W-05"), NOW, { reason: "Quick job" }).bookingStreak, 0);
});

test("chairs: a chosen chair is used, a taken one is refused", () => {
  const s = changeSettings(start(), { staffCount: 3, minutesPerCustomer: 15, bookingLimit: 2 });
  refuses(() => call(s, id(s, "A-01"), NOW, { chair: 1 }), /taken/);
  refuses(() => call(s, id(s, "A-01"), NOW, { chair: 9 }), /taken/);
  assert.equal(call(s, id(s, "A-01"), NOW, { chair: 3 }).customers.find((c) => c.token === "A-01")!.chair, 3);
  assert.equal(call(s, id(s, "A-01"), NOW).customers.find((c) => c.token === "A-01")!.chair, 2);
});

test("arrive, change time and no-show", () => {
  const s = start();
  const row = (x: Session, token: string) => staffView(x, NOW).queue.find((r) => r.token === token);
  const arrived = markArrived(s, id(s, "A-03"), NOW);
  assert.equal(row(arrived, "A-03")?.presence, "here");
  refuses(() => markArrived(arrived, id(s, "A-03"), NOW), /queue changed/);
  const moved = reschedule(s, id(s, "A-03"), NOW + 90 * MINUTE, NOW);
  assert.equal(row(moved, "A-03")?.scheduledAt, NOW + 90 * MINUTE);
  assert.equal(row(moved, "A-03")?.position, 6);
  refuses(() => reschedule(s, id(s, "W-04"), NOW, NOW), /Only appointments/);
  assert.equal(noShow(s, id(s, "A-03"), NOW).customers.find((c) => c.token === "A-03")!.status, "no_show");
  // Someone called who never came to the chair frees it again.
  assert.equal(staffView(noShow(s, id(s, "W-03"), NOW), NOW).callBlocked, null);
});

test("settings outside the limits are refused", () => {
  refuses(() => changeSettings(start(), { staffCount: 0, minutesPerCustomer: 15, bookingLimit: 2 }), /between 1 and 6/, "staffCount");
  refuses(() => changeSettings(start(), { staffCount: 1, minutesPerCustomer: "15", bookingLimit: 2 }), /between 5 and 90/, "minutesPerCustomer");
});

test("the public view has no names or ids", () => {
  const s = start();
  const text = JSON.stringify(publicView(s, NOW));
  for (const c of s.customers) {
    assert.ok(!text.includes(c.name), c.name);
    assert.ok(!text.includes(c.id));
  }
});

test("staff and public pages show the same order and waits", () => {
  const s = start();
  const pick = (r: { token: string; position: number | null; wait: object | null }) => [r.token, r.position, r.wait];
  assert.deepEqual(publicView(s, NOW).queue.map(pick), staffView(s, NOW).queue.filter((r) => r.position).map(pick));
});

test("a used demo lasts 3 hours, an untouched one 15 minutes", () => {
  const s = start();
  assert.deepEqual([isStale(s, NOW + 14 * MINUTE), isStale(s, NOW + 16 * MINUTE)], [false, true]);
  const used = { ...s, touched: true };
  assert.deepEqual([isStale(used, NOW + 179 * MINUTE), isStale(used, NOW + 181 * MINUTE)], [false, true]);
});

test("visit length: usual unless chosen, and can change at any point before finishing", () => {
  let s = addCustomer(start(), { type: "walk_in", name: "Rumi" }, NOW, "x");
  assert.equal(s.customers.at(-1)!.minutes, null);
  s = addCustomer(s, { type: "walk_in", name: "Asha", minutes: 60 }, NOW, "y");
  assert.equal(s.customers.at(-1)!.minutes, 60);
  for (const minutes of [0, 4, 181, 12.5, "30", NaN]) {
    refuses(() => addCustomer(s, { type: "walk_in", name: "A", minutes }, NOW, "z"), /between 5 and 180/, "minutes");
    refuses(() => changeLength(s, "y", minutes), /between 5 and 180/, "minutes");
  }

  // The usual time follows Settings. A chosen one does not.
  s = changeSettings(s, { staffCount: 1, minutesPerCustomer: 20, bookingLimit: 2 });
  const shown = (token: string) => staffView(s, NOW).queue.find((r) => r.token === token)!.minutes;
  assert.deepEqual([shown("W-07"), shown("W-08")], [20, 60]);
  s = changeLength(s, "y", null);
  assert.equal(shown("W-08"), 20);

  // In the chair too, when a trim turns into a colour.
  s = changeLength(s, id(s, "W-03"), 90);
  assert.equal(staffView(s, NOW).chairs[0].customer!.minutes, 90);
  const done = finish(s, id(s, "W-03"), NOW);
  refuses(() => changeLength(done, id(s, "W-03"), 30), /queue changed/);
  assert.ok(!JSON.stringify(publicView(s, NOW)).includes("minutes"));
});
