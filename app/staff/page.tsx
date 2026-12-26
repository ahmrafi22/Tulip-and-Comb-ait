import type { Metadata } from "next";
import { StaffBoard } from "@/components/queue/staff-board";
import { readView } from "@/lib/http";
import { staffView } from "@/lib/views";

export const metadata: Metadata = { title: "Staff" };
export const dynamic = "force-dynamic";

export default async function StaffPage() {
  const view = await readView(staffView);
  return <StaffBoard initial={view} />;
}
