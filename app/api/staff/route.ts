import { respond } from "@/lib/http";
import { staffView } from "@/lib/views";

export const dynamic = "force-dynamic";
export const GET = () => respond(staffView);
