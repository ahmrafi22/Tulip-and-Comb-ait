/**
 * The queue rule and the wait estimate. No database or screen code.
 *
 * Every screen, server route and test uses this file, so the order staff see,
 * the order customers see and the waits shown can never disagree.
 */

export const MINUTE = 60_000;
/** A booking keeps its priority until it is more than this many minutes late. */
export const GRACE_MINUTES = 10;
/** Someone running over their expected time is assumed to need this much more. */
export const OVERRUN_MINUTES = 5;

export type CustomerType = "walk_in" | "appointment";
/** booked = has a time but is not here yet. waiting = here. */
export type CustomerStatus = "booked" | "waiting" | "serving" | "done" | "no_show";

export interface Customer {
  id: string;
  token: string;
  name: string;
  type: CustomerType;
  /** Appointment time. Null for walk-ins. */
  scheduledAt: number | null;
  arrivedAt: number | null;
  status: CustomerStatus;
  calledAt: number | null;
  finishedAt: number | null;
  /** How long this visit should take. Null means the usual time in Settings. */
  minutes: number | null;
}

export interface Settings {
  /** How many people are serving. */
  staffCount: number;
  /** The usual visit length, for anyone without their own. */
  minutesPerCustomer: number;
  /** Bookings that may go ahead of a waiting walk-in, in a row. */
  bookingLimit: number;
}

export interface QueueState {
  customers: Customer[];
  settings: Settings;
  /** Bookings in a row that have just gone ahead of a waiting walk-in. */
  bookingStreak: number;
}

export type Reason =
  | { kind: "booking_due"; scheduledAt: number }
  | { kind: "walk_in_turn"; bookingsAhead: number }
  | { kind: "longest_wait"; since: number; late: boolean }
  | { kind: "early_booking"; scheduledAt: number };

export interface Pick {
  customer: Customer;
  reason: Reason;
  /** The value `bookingStreak` takes once this person is called. */
  streakAfter: number;
}

export interface ForecastEntry {
  customer: Customer;
  position: number;
  startsAt: number;
  waitMinutes: number;
  reason: Reason;
}

/* ------------------------------------------------------------ small helpers */

const wholeMinutes = (ms: number) => Math.floor(ms / MINUTE);

/** How long someone's visit should take. */
export const visitMinutes = (c: Customer, settings: Settings) => c.minutes ?? settings.minutesPerCustomer;

/** Here, but too late to keep booking priority: waits in the walk-in line. */
export function arrivedTooLate(c: Customer): boolean {
  return (
    c.scheduledAt !== null &&
    c.arrivedAt !== null &&
    wholeMinutes(c.arrivedAt - c.scheduledAt) > GRACE_MINUTES
  );
}

/** Not here, and past the grace period. Left out of the estimate. */
export function isOverdue(c: Customer, now: number): boolean {
  return (
    c.status === "booked" &&
    c.scheduledAt !== null &&
    wholeMinutes(now - c.scheduledAt) > GRACE_MINUTES
  );
}

export const servingNow = (state: QueueState) =>
  state.customers
    .filter((c) => c.status === "serving")
    .sort((a, b) => a.calledAt! - b.calledAt!);

export const freeChairs = (state: QueueState) =>
  Math.max(0, state.settings.staffCount - servingNow(state).length);

/* ----------------------------------------------------------- the queue rule */

/**
 * Who goes next, from people who are here.
 *
 * 1. A booking whose time has come goes first...
 * 2. ...unless `bookingLimit` bookings in a row have already gone ahead of a
 *    waiting walk-in. Then it is a walk-in's turn.
 * 3. With no booking due, the walk-in who has waited longest goes.
 * 4. With nobody else waiting, someone booked for later can go early.
 */
function choose(here: Customer[], at: number, streak: number, bookingLimit: number): Pick | null {
  const inWalkInLine = (c: Customer) => c.type === "walk_in" || arrivedTooLate(c);
  // Array.sort is stable, so exact ties keep the order people were added.
  const walkIns = here.filter(inWalkInLine).sort((a, b) => a.arrivedAt! - b.arrivedAt!);
  const bookings = here
    .filter((c) => !inWalkInLine(c))
    .sort((a, b) => a.scheduledAt! - b.scheduledAt! || a.arrivedAt! - b.arrivedAt!);

  const booking = bookings[0];
  const walkIn = walkIns[0];
  const bookingIsDue = booking !== undefined && booking.scheduledAt! <= at;

  if (bookingIsDue && !(walkIn && streak >= bookingLimit)) {
    return {
      customer: booking,
      reason: { kind: "booking_due", scheduledAt: booking.scheduledAt! },
      // Going ahead of nobody costs nobody, so it does not count.
      streakAfter: walkIn ? streak + 1 : 0,
    };
  }
  if (walkIn) {
    return {
      customer: walkIn,
      reason: bookingIsDue
        ? { kind: "walk_in_turn", bookingsAhead: streak }
        : { kind: "longest_wait", since: walkIn.arrivedAt!, late: arrivedTooLate(walkIn) },
      streakAfter: 0,
    };
  }
  if (booking) {
    return {
      customer: booking,
      reason: { kind: "early_booking", scheduledAt: booking.scheduledAt! },
      streakAfter: 0,
    };
  }
  return null;
}

/** The person to call right now. Only ever someone who is here. */
export function pickNext(state: QueueState, now: number): Pick | null {
  const here = state.customers.filter((c) => c.status === "waiting");
  return choose(here, now, state.bookingStreak, state.settings.bookingLimit);
}

/* -------------------------------------------------------- the wait estimate */

/** When each person serving will next be free. */
function chairTimes(state: QueueState, now: number): number[] {
  const { staffCount } = state.settings;
  const busy = servingNow(state)
    .map((c) => {
      const expected = c.calledAt! + visitMinutes(c, state.settings) * MINUTE;
      return expected > now ? expected : now + OVERRUN_MINUTES * MINUTE;
    })
    .sort((a, b) => a - b);
  // If the number serving was just reduced, the first to finish free no chair.
  const usable = busy.slice(Math.max(0, busy.length - staffCount));
  const free = Array<number>(Math.max(0, staffCount - busy.length)).fill(now);
  return [...free, ...usable];
}

/**
 * Plays the queue forward with the same rule that picks the next person.
 *
 * Bookings who are not here yet are assumed to come on time, so walk-ins are
 * not promised too short a wait. If their time has passed, they are assumed to
 * be a minute away: never first in line for a chair that is free now, because
 * staff could not call them.
 */
export function forecast(state: QueueState, now: number): ForecastEntry[] {
  const { bookingLimit } = state.settings;
  const chairs = chairTimes(state, now);
  let streak = state.bookingStreak;

  let left = state.customers
    .filter((c) => c.status === "waiting" || (c.status === "booked" && !isOverdue(c, now)))
    .map((customer) => ({
      customer,
      availableAt:
        customer.status === "waiting"
          ? Math.min(customer.arrivedAt!, now)
          : Math.max(customer.scheduledAt!, now + MINUTE),
    }));

  const result: ForecastEntry[] = [];
  while (left.length > 0) {
    chairs.sort((a, b) => a - b);
    // The chair frees up, or stands empty until the next person arrives.
    const startsAt = Math.max(chairs[0], Math.min(...left.map((p) => p.availableAt)));
    const here = left
      .filter((p) => p.availableAt <= startsAt)
      .map((p) =>
        p.customer.status === "booked"
          ? // Assumed on time, so they keep booking priority.
            { ...p.customer, arrivedAt: p.customer.scheduledAt }
          : p.customer,
      );
    const pick = choose(here, startsAt, streak, bookingLimit)!;
    const original = left.find((p) => p.customer.id === pick.customer.id)!.customer;

    result.push({
      customer: original,
      position: result.length + 1,
      startsAt,
      waitMinutes: Math.max(0, Math.round((startsAt - now) / MINUTE)),
      reason: pick.reason,
    });
    streak = pick.streakAfter;
    chairs[0] = startsAt + visitMinutes(original, state.settings) * MINUTE;
    left = left.filter((p) => p.customer.id !== pick.customer.id);
  }
  return result;
}

/** The wait a walk-in would have if they joined now. */
export function walkInWaitNow(state: QueueState, now: number): number {
  const visitor: Customer = {
    id: "new-walk-in",
    token: "",
    name: "",
    type: "walk_in",
    scheduledAt: null,
    arrivedAt: now,
    status: "waiting",
    calledAt: null,
    finishedAt: null,
    minutes: null,
  };
  const entries = forecast({ ...state, customers: [...state.customers, visitor] }, now);
  return entries.find((e) => e.customer.id === visitor.id)!.waitMinutes;
}

/** Minutes. Both are 0 when it could be any moment. */
export interface Wait {
  low: number;
  high: number;
}

/**
 * Durations are guesses, so waits are shown as a range: 90% rounded down to
 * 120% rounded up, both to 5 minutes. Whole numbers avoid rounding surprises.
 */
export function waitRange(minutes: number): Wait {
  if (minutes < 1) return { low: 0, high: 0 };
  if (minutes < 5) return { low: 0, high: 5 };
  return { low: Math.floor((minutes * 9) / 50) * 5, high: Math.ceil((minutes * 6) / 25) * 5 };
}

export function formatWait({ low, high }: Wait): string {
  if (high === 0) return "Any moment";
  return low === 0 ? `Under ${high} min` : `${low}–${high} min`;
}

/* --------------------------------------------------------- booking warnings */

export interface Booking {
  token: string;
  at: number;
  minutes: number;
}

export interface Clash {
  /** Bookings at this time, or if there are none, the ones that overlap it. */
  bookings: Booking[];
  sameTime: boolean;
  /** More visits overlap than there are chairs, so someone would wait. */
  full: boolean;
}

const endOf = (b: { at: number; minutes: number }) => b.at + b.minutes * MINUTE;

/** Checks a new visit against the other bookings. Null means nothing to say. */
export function bookingClash(visit: { at: number; minutes: number }, others: Booking[], staffCount: number): Clash | null {
  const near = others.filter((b) => b.at < endOf(visit) && visit.at < endOf(b)).sort((a, b) => a.at - b.at);
  const same = near.filter((b) => b.at === visit.at);
  // Visits only pile up at a moment when one starts.
  const starts = [visit.at, ...near.filter((b) => b.at > visit.at).map((b) => b.at)];
  const full = starts.some((t) => 1 + near.filter((b) => b.at <= t && t < endOf(b)).length > staffCount);
  if (!full && same.length === 0) return null;
  return { bookings: same.length ? same : near, sameTime: same.length > 0, full };
}
