import { respond } from "@/lib/http";
import { publicView } from "@/lib/views";

export const dynamic = "force-dynamic";
export const GET = () => respond(publicView);
