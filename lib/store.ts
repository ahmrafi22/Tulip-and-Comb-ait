/** Reads and writes the database. Only server code may import this. */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { isStale, QueueError, sampleSession } from "./session.ts";
import type { Session, SessionCustomer } from "./session.ts";

const globalForPool = globalThis as unknown as { queuePool?: pg.Pool };

function pool(): pg.Pool {
  if (globalForPool.queuePool) return globalForPool.queuePool;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. See .env.example.");
  const created = new pg.Pool({
    // Same check pg already does for "require", spelled the way it prefers.
    connectionString: url.replace("sslmode=require", "sslmode=verify-full"),
    max: 5,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
  });
  // An idle connection dropped by the server must not crash the app.
  created.on("error", (error) => console.error("Database connection lost:", error.message));
  return (globalForPool.queuePool = created);
}

type Queryable = Pick<pg.Pool, "query">;

const ms = (column: string) => `(extract(epoch from ${column}) * 1000)::float8`;

const LOAD = `
  select json_build_object(
    'id', s.id, 'version', s.version, 'touched', s.touched,
    'startedAt', ${ms("s.started_at")}, 'lastActivityAt', ${ms("s.last_activity_at")},
    'bookingStreak', s.booking_streak, 'nextWalkIn', s.next_walk_in, 'nextAppointment', s.next_appointment,
    'settings', json_build_object(
      'staffCount', s.staff_count, 'minutesPerCustomer', s.minutes_per_customer, 'bookingLimit', s.booking_limit),
    'customers', coalesce((
      select json_agg(json_build_object(
        'id', c.id, 'token', c.token, 'name', c.name, 'type', c.type, 'status', c.status, 'chair', c.chair,
        'scheduledAt', ${ms("c.scheduled_at")}, 'arrivedAt', ${ms("c.arrived_at")},
        'calledAt', ${ms("c.called_at")}, 'finishedAt', ${ms("c.finished_at")},
        'outOfTurnReason', c.out_of_turn_reason, 'minutes', c.minutes
      ) order by c.token)
      from customers c where c.session_id = s.id and c.status in ('booked', 'waiting', 'serving')), '[]'::json)
  ) as session
  from sessions s where s.is_current`;

async function load(db: Queryable): Promise<Session | null> {
  const { rows } = await db.query(LOAD);
  return rows[0]?.session ?? null;
}

const UPSERT_CUSTOMERS = `
  insert into customers (id, session_id, token, name, type, status, chair,
                         scheduled_at, arrived_at, called_at, finished_at, out_of_turn_reason, minutes)
  select r.id, s.id, r.token, r.name, r.type, r.status, r.chair,
         to_timestamp(r."scheduledAt" / 1000), to_timestamp(r."arrivedAt" / 1000),
         to_timestamp(r."calledAt" / 1000), to_timestamp(r."finishedAt" / 1000), r."outOfTurnReason", r.minutes
  from s, jsonb_to_recordset($1::jsonb) as r(
    id uuid, token text, name text, type text, status text, chair smallint,
    "scheduledAt" float8, "arrivedAt" float8, "calledAt" float8, "finishedAt" float8, "outOfTurnReason" text,
    minutes smallint)
  on conflict (id) do update set
    status = excluded.status, chair = excluded.chair, scheduled_at = excluded.scheduled_at,
    arrived_at = excluded.arrived_at, called_at = excluded.called_at, finished_at = excluded.finished_at,
    out_of_turn_reason = excluded.out_of_turn_reason, minutes = excluded.minutes`;

/** One statement, so either everything is saved or nothing is. */
async function save(before: Session, after: Session): Promise<boolean> {
  const old = new Map(before.customers.map((c) => [c.id, c]));
  const changed: SessionCustomer[] = after.customers.filter((c) => old.get(c.id) !== c);
  const { rows } = await pool().query(
    `with s as (
       update sessions set version = version + 1, touched = true, last_activity_at = to_timestamp($4::float8 / 1000),
         staff_count = $5, minutes_per_customer = $6, booking_limit = $7,
         booking_streak = $8, next_walk_in = $9, next_appointment = $10
       where id = $2 and version = $3 and is_current
       returning id
     ), saved as (${UPSERT_CUSTOMERS})
     select count(*)::int as saved from s`,
    [
      JSON.stringify(changed), before.id, before.version, after.lastActivityAt,
      after.settings.staffCount, after.settings.minutesPerCustomer, after.settings.bookingLimit,
      after.bookingStreak, after.nextWalkIn, after.nextAppointment,
    ],
  );
  return rows[0].saved === 1;
}

/** Starts a new demo session. The lock lets only one visitor do it. */
async function startSession(now: number): Promise<Session> {
  const db = await pool().connect();
  try {
    await db.query("begin");
    await db.query("select pg_advisory_xact_lock(7261)");
    const current = await load(db);
    if (current && !isStale(current, now)) {
      await db.query("commit");
      return current;
    }
    const s = sampleSession(now, randomUUID);
    await db.query("update sessions set is_current = false where is_current");
    await db.query(
      `with s as (
         insert into sessions (id, started_at, last_activity_at, staff_count, minutes_per_customer,
                               booking_limit, next_walk_in, next_appointment)
         values ($2, to_timestamp($3::float8 / 1000), to_timestamp($3::float8 / 1000), $4, $5, $6, $7, $8)
         returning id
       ) ${UPSERT_CUSTOMERS}`,
      [
        JSON.stringify(s.customers), s.id, now, s.settings.staffCount, s.settings.minutesPerCustomer,
        s.settings.bookingLimit, s.nextWalkIn, s.nextAppointment,
      ],
    );
    await db.query("commit");
    return s;
  } catch (error) {
    await db.query("rollback").catch(() => {});
    throw error;
  } finally {
    db.release();
  }
}

export async function readSession(now = Date.now()): Promise<Session> {
  const current = await load(pool());
  return current && !isStale(current, now) ? current : startSession(now);
}

/**
 * Applies a change to the latest queue. If someone else saved first, the
 * change is checked again against the new queue, so a call that is no longer
 * valid is refused instead of overwriting theirs.
 */
export async function changeSession(change: (s: Session, now: number) => Session): Promise<Session> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const now = Date.now();
    const before = await readSession(now);
    const after = { ...change(before, now), lastActivityAt: now };
    if (await save(before, after)) {
      const active = after.customers.filter((c) => c.status !== "done" && c.status !== "no_show");
      return { ...after, version: before.version + 1, touched: true, customers: active };
    }
    await new Promise((resolve) => setTimeout(resolve, 20 + Math.random() * 80 * (attempt + 1)));
  }
  throw new QueueError("The queue is busy. Try again.", 409);
}
