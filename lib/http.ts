import { changeSession, readSession } from "./store.ts";
import { QueueError } from "./session.ts";
import type { Session } from "./session.ts";
import { staffView } from "./views.ts";

const noStore = { "Cache-Control": "no-store" };
const OFFLINE = "Can't reach the queue right now. Try again in a moment.";

/** For the first page load. Null tells the page to show that it is offline. */
export async function readView<T>(view: (s: Session, now: number) => T): Promise<T | null> {
  try {
    return view(await readSession(), Date.now());
  } catch (error) {
    console.error(error);
    return null;
  }
}

export async function respond(view: (s: Session, now: number) => unknown): Promise<Response> {
  try {
    const session = await readSession();
    return Response.json(view(session, Date.now()), { headers: noStore });
  } catch (error) {
    console.error(error);
    return Response.json({ error: OFFLINE }, { status: 503, headers: noStore });
  }
}

/** Runs a staff action and returns the fresh queue, also when it is refused. */
export async function act(
  request: Request,
  change: (s: Session, body: Record<string, unknown>, now: number) => Session,
): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return Response.json({ error: "Send the details as JSON." }, { status: 400, headers: noStore });
  }
  try {
    const session = await changeSession((s, now) => change(s, body as Record<string, unknown>, now));
    return Response.json({ view: staffView(session, Date.now()) }, { headers: noStore });
  } catch (error) {
    if (error instanceof QueueError) {
      const view = await readSession().then((s) => staffView(s, Date.now()), () => undefined);
      return Response.json({ error: error.message, field: error.field, view }, { status: error.status, headers: noStore });
    }
    console.error(error);
    return Response.json({ error: OFFLINE }, { status: 503, headers: noStore });
  }
}
