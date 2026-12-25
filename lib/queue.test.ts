import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bookingClash,
  arrivedTooLate, forecast, formatWait, isOverdue, MINUTE, pickNext, visitMinutes, waitRange, walkInWaitNow,
} from "./queue.ts";
import type { Customer, QueueState, Settings } from "./queue.ts";

const DAY = Date.UTC(2026, 11, 26, 6);
/** "3:05" → 3 hours 5 minutes into the test day. */
const at = (clock: string) => {
  const [h, m] = clock.split(":").map(Number);
  return DAY + (h * 60 + m) * MINUTE;
};
let n = 0;
const base = (token: string): Customer => ({
  id: `${token}-${n++}`, token, name: token, type: "walk_in", scheduledAt: null,
  arrivedAt: null, status: "waiting", calledAt: null, finishedAt: null, minutes: null,
});
const walkIn = (token: string, arrived: string): Customer => ({ ...base(token), arrivedAt: at(arrived) });
const booking = (token: string, time: string, arrived?: string): Customer => ({
  ...base(token), type: "appointment", scheduledAt: at(time),
  arrivedAt: arrived ? at(arrived) : null, status: arrived ? "waiting" : "booked",
});
const serving = (token: string, called: string): Customer => ({
  ...base(token), arrivedAt: at(called), calledAt: at(called), status: "serving",
});
const queue = (customers: Customer[], settings: Partial<Settings> = {}, bookingStreak = 0): QueueState => ({
  customers, bookingStreak,
  settings: { staffCount: 1, minutesPerCustomer: 15, bookingLimit: 2, ...settings },
});
const summary = (s: QueueState, now: string) =>
  forecast(s, at(now)).map((e) => [e.customer.token, e.waitMinutes]);

test("1. a due booking goes ahead of a longer-waiting walk-in", () => {
  const s = queue([walkIn("Rahim", "2:30"), booking("Karim", "3:00", "2:58")]);
  assert.deepEqual(summary(s, "3:00"), [["Karim", 0], ["Rahim", 15]]);
});

test("2. a free chair is not held for a booking who is not here", () => {
  const s = queue([walkIn("Rahim", "2:30"), booking("Karim", "3:00")]);
  assert.deepEqual(summary(s, "2:55"), [["Rahim", 0], ["Karim", 15]]);
  assert.equal(pickNext(s, at("2:55"))?.customer.token, "Rahim");
});

test("3. 10 minutes late keeps priority", () => {
  const s = queue([walkIn("W", "3:05"), booking("Karim", "3:00", "3:10")]);
  assert.equal(pickNext(s, at("3:10"))?.customer.token, "Karim");
});

test("4. 11 minutes late joins the walk-in line from arrival", () => {
  const s = queue([walkIn("before", "3:05"), booking("Karim", "3:00", "3:11"), walkIn("after", "3:12")]);
  assert.equal(arrivedTooLate(s.customers[1]), true);
  assert.deepEqual(summary(s, "3:12").map((r) => r[0]), ["before", "Karim", "after"]);
});

test("5. a walk-in goes after two bookings in a row", () => {
  const s = queue([
    walkIn("W", "2:30"), booking("B1", "2:50", "2:45"), booking("B2", "2:55", "2:45"), booking("B3", "3:00", "2:45"),
  ]);
  assert.deepEqual(summary(s, "3:00").map((r) => r[0]), ["B1", "B2", "W", "B3"]);
});

test("6. an early booking can go when nobody else is waiting", () => {
  const s = queue([booking("B", "3:30", "3:00")]);
  assert.equal(pickNext(s, at("3:00"))?.reason.kind, "early_booking");
  const withWalkIn = queue([booking("B", "3:30", "2:50"), walkIn("W", "3:00")]);
  assert.equal(pickNext(withWalkIn, at("3:00"))?.customer.token, "W");
});

test("7 and 8. a rush of 8 bookings and 16 walk-ins", () => {
  const rush = [
    ...Array.from({ length: 8 }, (_, i) => booking(`B${i}`, "3:00", "3:00")),
    ...Array.from({ length: 16 }, (_, i) => walkIn(`W${i}`, "3:00")),
  ];
  const last = (s: QueueState, kind: string) =>
    Math.max(...forecast(s, at("3:00")).filter((e) => e.customer.token[0] === kind).map((e) => e.waitMinutes));
  assert.equal(last(queue(rush), "B"), 150);
  assert.equal(last(queue(rush), "W"), 345);
  assert.equal(last(queue(rush, { staffCount: 2 }), "W"), 165);
});

test("9. random queues: nobody lost or repeated, and the lines keep their order", () => {
  let seed = 7;
  const rand = (max: number) => ((seed = (seed * 48271) % 2147483647) % max);
  const now = at("3:00");
  for (let round = 0; round < 3000; round++) {
    const people = Array.from({ length: rand(14) }, (_, i) => {
      const arrived = now - rand(60) * MINUTE;
      const minutes = rand(2) ? null : 5 * (1 + rand(36));
      if (rand(2)) return { ...base(`W${i}`), arrivedAt: arrived, minutes };
      const here = rand(3) > 0;
      return {
        ...base(`A${i}`), minutes, type: "appointment" as const, scheduledAt: now + (rand(120) - 40) * MINUTE,
        arrivedAt: here ? arrived : null, status: here ? ("waiting" as const) : ("booked" as const),
      };
    });
    const busy = Array.from({ length: rand(4) }, (_, i) => ({
      ...base(`S${i}`), status: "serving" as const, arrivedAt: now, calledAt: now - rand(30) * MINUTE,
    }));
    const settings = { staffCount: 1 + rand(3), minutesPerCustomer: 5 + rand(30), bookingLimit: 1 + rand(3) };
    const s = queue([...people, ...busy], settings, rand(3));
    const result = forecast(s, now);

    const expected = people.filter((p) => !isOverdue(p, now)).map((p) => p.id).sort();
    assert.deepEqual(result.map((e) => e.customer.id).sort(), expected);

    const line = result.filter((e) => e.customer.type === "walk_in" || arrivedTooLate(e.customer));
    line.forEach((e, i) => i && assert.ok(line[i - 1].customer.arrivedAt! <= e.customer.arrivedAt!));
    result.forEach((e, i) => i && assert.ok(result[i - 1].startsAt <= e.startsAt));

    // The forecast and the Call button agree whenever a chair is free.
    const next = pickNext(s, now);
    if (next && busy.length < settings.staffCount) {
      assert.equal(result[0].customer.id, next.customer.id);
      assert.equal(result[0].startsAt, now);
    }
    // Never more people being served than there are people serving.
    for (const e of result) {
      const overlap = result.filter((o) =>
        o.startsAt <= e.startsAt && o.startsAt + visitMinutes(o.customer, settings) * MINUTE > e.startsAt);
      assert.ok(overlap.length <= settings.staffCount);
    }
  }
});

test("due but not here: cannot be next, and is forecast after the free chair", () => {
  const s = queue([booking("Karim", "3:00"), walkIn("W", "2:50")]);
  assert.equal(pickNext(s, at("3:02"))?.customer.token, "W");
  assert.deepEqual(summary(s, "3:02"), [["W", 0], ["Karim", 15]]);
});

test("more than 10 minutes late and not here is left out of the estimate", () => {
  const s = queue([booking("Karim", "3:00"), walkIn("W", "2:50")]);
  assert.equal(isOverdue(s.customers[0], at("3:10")), false);
  assert.equal(isOverdue(s.customers[0], at("3:11")), true);
  assert.deepEqual(summary(s, "3:11"), [["W", 0]]);
});

test("two bookings at the same time: first to arrive goes first", () => {
  const s = queue([booking("second", "3:00", "2:58"), booking("first", "3:00", "2:50")]);
  assert.equal(pickNext(s, at("3:00"))?.customer.token, "first");
});

test("bookings only count towards the limit while a walk-in is waiting", () => {
  assert.equal(pickNext(queue([booking("B", "3:00", "2:55")], {}, 1), at("3:00"))?.streakAfter, 0);
  const s = queue([booking("B", "3:00", "2:55"), walkIn("W", "2:50")], {}, 1);
  assert.equal(pickNext(s, at("3:00"))?.streakAfter, 2);
});

test("someone running over is assumed to need 5 more minutes", () => {
  assert.deepEqual(summary(queue([serving("S", "2:30"), walkIn("W", "2:50")]), "3:00"), [["W", 5]]);
});

test("reducing the number serving does not free a chair early", () => {
  const s = queue([serving("S1", "2:50"), serving("S2", "2:58"), walkIn("W", "2:55")]);
  assert.deepEqual(summary(s, "3:00"), [["W", 13]]);
});

test("the worked example in the plan", () => {
  const s = queue([
    serving("W-03", "2:55"), booking("A-01", "2:55", "2:53"), booking("A-02", "3:10", "2:58"),
    walkIn("W-04", "2:40"), booking("A-03", "3:40"), walkIn("W-05", "2:48"), walkIn("W-06", "2:57"),
  ]);
  assert.deepEqual(
    forecast(s, at("3:00")).map((e) => `${e.customer.token} ${formatWait(waitRange(e.waitMinutes))}`),
    ["A-01 5–15 min", "A-02 20–30 min", "W-04 35–50 min", "A-03 45–70 min", "W-05 60–85 min", "W-06 75–105 min"],
  );
  assert.equal(formatWait(waitRange(walkInWaitNow(s, at("3:00")))), "90–120 min");
});

test("wait wording", () => {
  assert.deepEqual([0, 3, 5, 6, 23].map((m) => formatWait(waitRange(m))),
    ["Any moment", "Under 5 min", "Under 10 min", "5–10 min", "20–30 min"]);
});

test("a longer visit makes everyone behind it wait longer, and nobody else", () => {
  const people = [walkIn("W1", "2:40"), walkIn("W2", "2:45"), walkIn("W3", "2:50")];
  assert.deepEqual(summary(queue(people), "3:00"), [["W1", 0], ["W2", 15], ["W3", 30]]);
  const longer = [people[0], { ...people[1], minutes: 60 }, people[2]];
  // Same order: a short visit never jumps ahead of a long one.
  assert.deepEqual(summary(queue(longer), "3:00"), [["W1", 0], ["W2", 15], ["W3", 75]]);
  assert.equal(walkInWaitNow(queue(longer), at("3:00")), 90);
  // Changing the usual time leaves someone's own length alone.
  assert.deepEqual(summary(queue(longer, { minutesPerCustomer: 20 }), "3:00"), [["W1", 0], ["W2", 20], ["W3", 80]]);
});

test("the chair is free when that person's own visit should end", () => {
  const long = { ...serving("S", "2:50"), minutes: 45 };
  assert.deepEqual(summary(queue([long, walkIn("W", "2:55")]), "3:00"), [["W", 35]]);
  assert.deepEqual(summary(queue([{ ...long, minutes: 10 }, walkIn("W", "2:55")]), "3:05"), [["W", 5]]);
});

test("booking warnings: same time, overlaps, and enough chairs", () => {
  const min = (n: number) => n * 60_000;
  const others = [{ token: "A-01", at: min(60), minutes: 15 }];
  const check = (start: number, chairs = 1, list = others, minutes = 15) => bookingClash({ at: min(start), minutes }, list, chairs);

  assert.deepEqual(check(60), { bookings: others, sameTime: true, full: true });
  for (const t of [50, 55, 65, 70]) assert.deepEqual(check(t), { bookings: others, sameTime: false, full: true }, `${t}`);
  // Back to back is fine on both sides.
  for (const t of [45, 75]) assert.equal(check(t), null, `${t}`);

  // Two chairs: one other booking fits beside it, two do not.
  assert.deepEqual(check(60, 2), { bookings: others, sameTime: true, full: false });
  assert.equal(check(55, 2), null);
  const pair = [...others, { token: "A-02", at: min(60), minutes: 15 }];
  assert.equal(check(60, 2, pair)?.full, true);
  assert.equal(check(50, 2, pair)?.full, true);
  // Both overlap it, but not each other, so one chair can take both.
  assert.equal(check(60, 2, [{ token: "A-01", at: min(50), minutes: 15 }, { token: "A-02", at: min(70), minutes: 15 }]), null);

  // Their length counts: an hour from 60 blocks everything up to 120.
  const long = [{ token: "A-01", at: min(60), minutes: 60 }];
  assert.equal(check(115, 1, long)?.full, true);
  assert.equal(check(120, 1, long), null);
  // So does this visit's own length: an hour from 5 runs into 60.
  assert.equal(check(5, 1, others, 55), null);
  assert.equal(check(5, 1, others, 60)?.full, true);
});
