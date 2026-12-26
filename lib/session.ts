/** Everything staff can do to the queue, as plain functions. No database code. */
import { freeChairs, MINUTE, pickNext, servingNow } from "./queue.ts";
import type { Customer, CustomerStatus, CustomerType, QueueState, Settings } from "./queue.ts";

export interface SessionCustomer extends Customer {
  chair: number | null;
  outOfTurnReason: string | null;
}

export interface Session extends QueueState {
  id: string;
  version: number;
  startedAt: number;
  lastActivityAt: number;
  /** False until staff change something. */
  touched: boolean;
  nextWalkIn: number;
  nextAppointment: number;
  /** People booked, waiting or being served. Finished ones stay in the database. */
  customers: SessionCustomer[];
}

export class QueueError extends Error {
  status: number;
  field?: string;
  constructor(message: string, status = 400, field?: string) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

export const LIMITS = {
  name: 40,
  reason: 80,
  queue: 60,
  staffCount: [1, 6],
  minutesPerCustomer: [5, 90],
  /** One person's visit. A full colour can take far longer than usual. */
  visitMinutes: [5, 180],
  bookingLimit: [1, 4],
  bookAheadMinutes: 12 * 60,
} as const;

const QUEUE_CHANGED = "The queue changed. Check who is next.";

const update = (s: Session, id: string, patch: Partial<SessionCustomer>): Session => ({
  ...s,
  customers: s.customers.map((c) => (c.id === id ? { ...c, ...patch } : c)),
});

function find(s: Session, id: string, allowed: CustomerStatus[]): SessionCustomer {
  const c = s.customers.find((x) => x.id === id);
  if (!c || !allowed.includes(c.status)) throw new QueueError(QUEUE_CHANGED, 409);
  return c;
}

function checkText(value: unknown, max: number, field: string, missing: string): string {
  const text = typeof value === "string" ? value.replace(/[\s\p{Cc}]+/gu, " ").trim() : "";
  if (!text) throw new QueueError(missing, 400, field);
  if (text.length > max) throw new QueueError(`Use ${max} characters or fewer.`, 400, field);
  return text;
}

function checkTime(value: unknown, now: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new QueueError("Choose an appointment time.", 400, "scheduledAt");
  }
  // The slider starts at the last 5-minute mark, so allow a little slack.
  if (value < now - 10 * MINUTE) {
    throw new QueueError("That time has passed. Choose a later time.", 400, "scheduledAt");
  }
  if (value > now + (LIMITS.bookAheadMinutes + 10) * MINUTE) {
    throw new QueueError("Choose a time in the next 12 hours.", 400, "scheduledAt");
  }
  return Math.floor(value / MINUTE) * MINUTE;
}

/** Null means the usual time, so it follows Settings if that changes. */
function checkMinutes(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  const [min, max] = LIMITS.visitMinutes;
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw new QueueError(`Visit length must be between ${min} and ${max} minutes.`, 400, "minutes");
  }
  return value;
}

/* ------------------------------------------------------------------ actions */

export function addCustomer(
  s: Session,
  input: { type?: unknown; name?: unknown; scheduledAt?: unknown; minutes?: unknown },
  now: number,
  id: string,
): Session {
  if (input.type !== "walk_in" && input.type !== "appointment") {
    throw new QueueError("Choose Walk-in or Appointment.", 400, "type");
  }
  const type: CustomerType = input.type;
  const name = checkText(input.name, LIMITS.name, "name", "Enter the customer's name.");
  const scheduledAt = type === "appointment" ? checkTime(input.scheduledAt, now) : null;
  const minutes = checkMinutes(input.minutes);
  if (s.customers.length >= LIMITS.queue) {
    throw new QueueError("The queue is full. Finish or remove someone first.", 409);
  }
  const number = type === "walk_in" ? s.nextWalkIn : s.nextAppointment;
  const customer: SessionCustomer = {
    id,
    token: `${type === "walk_in" ? "W" : "A"}-${String(number).padStart(2, "0")}`,
    name,
    type,
    scheduledAt,
    arrivedAt: type === "walk_in" ? now : null,
    status: type === "walk_in" ? "waiting" : "booked",
    chair: null,
    calledAt: null,
    finishedAt: null,
    outOfTurnReason: null,
    minutes,
  };
  return {
    ...s,
    nextWalkIn: s.nextWalkIn + (type === "walk_in" ? 1 : 0),
    nextAppointment: s.nextAppointment + (type === "appointment" ? 1 : 0),
    customers: [...s.customers, customer],
  };
}

export function markArrived(s: Session, id: string, now: number): Session {
  find(s, id, ["booked"]);
  return update(s, id, { status: "waiting", arrivedAt: now });
}

/**
 * Calls someone to a chair. Without a reason, only the person the queue rule
 * picks can be called. With one, staff can call anybody who is here.
 */
export function call(s: Session, id: string, now: number, options: { chair?: unknown; reason?: unknown } = {}): Session {
  const customer = find(s, id, ["waiting"]);
  const next = pickNext(s, now)!;
  const inTurn = next.customer.id === id;
  const reason = inTurn
    ? null
    : options.reason === undefined
      ? null
      : checkText(options.reason, LIMITS.reason, "reason", "Say why they are going first.");
  if (!inTurn && reason === null) throw new QueueError(QUEUE_CHANGED, 409);

  const serving = servingNow(s) as SessionCustomer[];
  if (freeChairs(s) === 0) {
    const first = serving[0];
    throw new QueueError(first ? `Finish ${first.token} first.` : QUEUE_CHANGED, 409);
  }
  const taken = new Set(serving.map((c) => c.chair));
  const open = Array.from({ length: s.settings.staffCount }, (_, i) => i + 1).filter((n) => !taken.has(n));
  if (options.chair !== undefined && !open.includes(options.chair as number)) {
    throw new QueueError("That chair is taken. Choose another one.", 409);
  }

  let bookingStreak = next.streakAfter;
  if (!inTurn) {
    // A booking called out of turn still went ahead of any waiting walk-in.
    const walkInWaiting = s.customers.some((c) => c.status === "waiting" && c.type === "walk_in" && c.id !== id);
    bookingStreak = customer.type === "appointment" && walkInWaiting ? s.bookingStreak + 1 : 0;
  }
  return {
    ...update(s, id, {
      status: "serving",
      calledAt: now,
      chair: (options.chair as number | undefined) ?? open[0],
      outOfTurnReason: reason,
    }),
    bookingStreak,
  };
}

export function finish(s: Session, id: string, now: number): Session {
  find(s, id, ["serving"]);
  return update(s, id, { status: "done", finishedAt: now });
}

/** Also covers someone who was called but never came to the chair. */
export function noShow(s: Session, id: string, now: number): Session {
  find(s, id, ["booked", "waiting", "serving"]);
  return update(s, id, { status: "no_show", finishedAt: now });
}

export function reschedule(s: Session, id: string, scheduledAt: unknown, now: number): Session {
  const customer = find(s, id, ["booked", "waiting"]);
  if (customer.type !== "appointment") throw new QueueError("Only appointments have a time to change.");
  return update(s, id, { scheduledAt: checkTime(scheduledAt, now) });
}

/** Also for someone in the chair, when a trim turns into a colour. */
export function changeLength(s: Session, id: string, minutes: unknown): Session {
  find(s, id, ["booked", "waiting", "serving"]);
  return update(s, id, { minutes: checkMinutes(minutes) });
}

export function changeSettings(s: Session, input: Record<string, unknown>): Session {
  const read = (key: keyof Settings, label: string) => {
    const [min, max] = LIMITS[key];
    const value = input[key];
    if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
      throw new QueueError(`${label} must be between ${min} and ${max}.`, 400, key);
    }
    return value;
  };
  return {
    ...s,
    settings: {
      staffCount: read("staffCount", "People serving"),
      minutesPerCustomer: read("minutesPerCustomer", "Minutes per customer"),
      bookingLimit: read("bookingLimit", "Bookings in a row"),
    },
  };
}

/* -------------------------------------------------------------- sample data */

/** With no staff activity for this long, the next visit starts a new demo. */
export const IDLE_LIMIT = 3 * 60 * MINUTE;
/** A sample nobody has touched goes stale sooner, as its times drift. */
export const UNTOUCHED_LIMIT = 15 * MINUTE;

export const isStale = (s: Session, now: number) =>
  now - s.lastActivityAt > (s.touched ? IDLE_LIMIT : UNTOUCHED_LIMIT);

/** Fictional people, timed around now so the queue rule shows straight away. */
export function sampleSession(now: number, newId: () => string): Session {
  const mark = Math.floor(now / (5 * MINUTE)) * 5 * MINUTE;
  const person = (
    token: string, name: string, arrived: number | null, booked: number | null, calledAt: number | null = null,
  ): SessionCustomer => ({
    id: newId(),
    token,
    name,
    type: booked === null ? "walk_in" : "appointment",
    scheduledAt: booked === null ? null : mark + booked * MINUTE,
    arrivedAt: arrived === null ? null : now + arrived * MINUTE,
    status: calledAt !== null ? "serving" : arrived === null ? "booked" : "waiting",
    chair: calledAt === null ? null : 1,
    calledAt: calledAt === null ? null : now + calledAt * MINUTE,
    finishedAt: null,
    outOfTurnReason: null,
    minutes: null,
  });
  return {
    id: newId(),
    version: 1,
    startedAt: now,
    lastActivityAt: now,
    touched: false,
    settings: { staffCount: 1, minutesPerCustomer: 15, bookingLimit: 2 },
    bookingStreak: 0,
    nextWalkIn: 7,
    nextAppointment: 4,
    customers: [
      person("W-03", "Nabila S.", -26, null, -5),
      person("W-04", "Tanvir A.", -20, null),
      person("W-05", "Mitu R.", -12, null),
      person("A-01", "Karim H.", -7, -5),
      person("W-06", "Farhan K.", -3, null),
      person("A-02", "Lamia C.", -2, 10),
      person("A-03", "Sadia R.", null, 45),
    ],
  };
}

