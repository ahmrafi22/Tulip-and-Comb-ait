import { act } from "@/lib/http";
import { changeSettings } from "@/lib/session";

export const POST = (request: Request) => act(request, (s, body) => changeSettings(s, body));
