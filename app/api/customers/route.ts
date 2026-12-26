import { randomUUID } from "node:crypto";
import { act } from "@/lib/http";
import { addCustomer } from "@/lib/session";

export const POST = (request: Request) => act(request, (s, body, now) => addCustomer(s, body, now, randomUUID()));
