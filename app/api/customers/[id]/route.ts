import { act } from "@/lib/http";
import { call, changeLength, finish, markArrived, noShow, QueueError, reschedule } from "@/lib/session";

export async function POST(request: Request, { params }: RouteContext<"/api/customers/[id]">) {
  const { id } = await params;
  return act(request, (s, body, now) => {
    switch (body.action) {
      case "arrived":
        return markArrived(s, id, now);
      case "call":
        return call(s, id, now, { chair: body.chair, reason: body.reason });
      case "finish":
        return finish(s, id, now);
      case "no_show":
        return noShow(s, id, now);
      case "reschedule":
        return reschedule(s, id, body.scheduledAt, now);
      case "length":
        return changeLength(s, id, body.minutes);
      default:
        throw new QueueError("That action isn't available.");
    }
  });
}
