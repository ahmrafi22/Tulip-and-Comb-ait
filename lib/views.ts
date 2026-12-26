/** What each screen receives. The public view has no names or ids in it. */
import { arrivedTooLate, forecast, freeChairs, isOverdue, pickNext, servingNow, visitMinutes, waitRange, walkInWaitNow } from "./queue.ts";
import type { CustomerType, Reason, Settings, Wait } from "./queue.ts";
import type { Session, SessionCustomer } from "./session.ts";
import { formatTime } from "./time.ts";

export type Presence = "here" | "not_here" | "late_here" | "overdue";

export interface StaffRow {
  id: string;
  token: string;
  name: string;
  type: CustomerType;
  scheduledAt: number | null;
  arrivedAt: number | null;
  presence: Presence;
  /** Their own visit length, or the usual one. */
  minutes: number;
  /** Null when they are too late to include in the estimate. */
  position: number | null;
  wait: Wait | null;
}

export interface Chair {
  number: number;
  customer: null | {
    id: string;
    token: string;
    name: string;
    calledAt: number;
    arrivedAt: number;
    outOfTurnReason: string | null;
    minutes: number;
  };
}

export interface StaffView {
  now: number;
  version: number;
  settings: Settings;
  chairs: Chair[];
  next: null | { id: string; token: string; name: string; type: CustomerType; scheduledAt: number | null; reason: string };
  /** Why the Call button is off, or null when it is on. */
  callBlocked: string | null;
  queue: StaffRow[];
  walkInWait: Wait;
}

export interface PublicRow {
  token: string;
  type: CustomerType;
  here: boolean;
  position: number;
  wait: Wait;
}

export interface PublicView {
  now: number;
  serving: { token: string; chair: number; calledAt: number }[];
  queue: PublicRow[];
  /** Tokens whose time has passed and who are not here. */
  overdue: string[];
  bookingLimit: number;
  chairs: number;
}

function explain(reason: Reason): string {
  switch (reason.kind) {
    case "booking_due":
      return `Booked for ${formatTime(reason.scheduledAt)} and already here.`;
    case "walk_in_turn":
      return reason.bookingsAhead === 1
        ? "A booking just went first, so it is a walk-in's turn."
        : `${reason.bookingsAhead} bookings in a row went first, so it is a walk-in's turn.`;
    case "longest_wait":
      return reason.late
        ? `Came too late for their booking, and has waited longest since ${formatTime(reason.since)}.`
        : `Waiting longest, since ${formatTime(reason.since)}. No one booked is due.`;
    case "early_booking":
      return `Booked for ${formatTime(reason.scheduledAt)}, but no one else is waiting.`;
  }
}

function presence(c: SessionCustomer, now: number): Presence {
  if (c.status === "booked") return isOverdue(c, now) ? "overdue" : "not_here";
  return arrivedTooLate(c) ? "late_here" : "here";
}

export function staffView(s: Session, now: number): StaffView {
  const entries = forecast(s, now);
  const serving = servingNow(s) as SessionCustomer[];
  const free = freeChairs(s);

  // Free chair: whoever the rule picks now. Busy: whoever is likely next.
  const picked = free > 0 ? pickNext(s, now) : entries.find((e) => e.customer.status === "waiting");

  const row = (c: SessionCustomer, position: number | null, wait: Wait | null): StaffRow => ({
    id: c.id, token: c.token, name: c.name, type: c.type, scheduledAt: c.scheduledAt,
    arrivedAt: c.arrivedAt, presence: presence(c, now), minutes: visitMinutes(c, s.settings), position, wait,
  });

  const byChair = new Map(serving.map((c) => [c.chair!, c]));
  const numbers = new Set([...Array.from({ length: s.settings.staffCount }, (_, i) => i + 1), ...byChair.keys()]);
  let emptyLeft = free;
  const chairs: Chair[] = [...numbers].sort((a, b) => a - b).flatMap((number): Chair[] => {
    const c = byChair.get(number);
    if (!c) return emptyLeft-- > 0 ? [{ number, customer: null }] : [];
    const { id, token, name, outOfTurnReason } = c;
    return [{ number, customer: { id, token, name, calledAt: c.calledAt!, arrivedAt: c.arrivedAt ?? c.calledAt!, outOfTurnReason, minutes: visitMinutes(c, s.settings) } }];
  });

  return {
    now,
    version: s.version,
    settings: s.settings,
    chairs,
    next: picked
      ? {
          id: picked.customer.id, token: picked.customer.token, name: picked.customer.name,
          type: picked.customer.type, scheduledAt: picked.customer.scheduledAt, reason: explain(picked.reason),
        }
      : null,
    callBlocked: free > 0 ? null : serving.length === 1 ? `Finish ${serving[0].token} first` : "Finish someone first",
    queue: [
      ...entries.map((e) => row(e.customer as SessionCustomer, e.position, waitRange(e.waitMinutes))),
      ...s.customers.filter((c) => isOverdue(c, now)).map((c) => row(c, null, null)),
    ],
    walkInWait: waitRange(walkInWaitNow(s, now)),
  };
}

export function publicView(s: Session, now: number): PublicView {
  return {
    now,
    serving: (servingNow(s) as SessionCustomer[])
      .sort((a, b) => b.calledAt! - a.calledAt!)
      .map((c) => ({ token: c.token, chair: c.chair!, calledAt: c.calledAt! })),
    queue: forecast(s, now).map((e) => ({
      token: e.customer.token,
      type: e.customer.type,
      here: e.customer.status === "waiting",
      position: e.position,
      wait: waitRange(e.waitMinutes),
    })),
    overdue: s.customers.filter((c) => isOverdue(c, now)).map((c) => c.token),
    bookingLimit: s.settings.bookingLimit,
    chairs: s.settings.staffCount,
  };
}

