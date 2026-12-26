import type { Metadata } from "next";
import { PublicBoard } from "@/components/queue/public-board";
import { readView } from "@/lib/http";
import { publicView } from "@/lib/views";

export const metadata: Metadata = { title: "Queue" };
export const dynamic = "force-dynamic";

export default async function QueuePage({ searchParams }: PageProps<"/queue">) {
  const { token } = await searchParams;
  const view = await readView(publicView);
  return <PublicBoard initial={view} initialToken={typeof token === "string" ? token.toUpperCase().slice(0, 8) : null} />;
}
