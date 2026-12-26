import { RiCalendarLine, RiWalkLine, RiWifiOffLine } from "@remixicon/react";
import type { ReactNode } from "react";
import { Chip } from "@/components/base/badges/chip";
import { formatTime } from "@/lib/time";
import type { Presence, StaffRow } from "@/lib/views";
import { cx } from "@/utils/cx";

export function Card({ className, children, ...props }: { className?: string; children: ReactNode; "aria-label"?: string; "aria-labelledby"?: string }) {
  return (
    <section {...props} className={cx("rounded-card bg-card p-4 sm:p-5", className)}>
      {children}
    </section>
  );
}

/** Booking type, always written out so it never depends on the icon. */
export function TypeLabel({ type, scheduledAt, className }: { type: StaffRow["type"]; scheduledAt?: number | null; className?: string }) {
  const Icon = type === "walk_in" ? RiWalkLine : RiCalendarLine;
  return (
    <span className={cx("inline-flex min-w-0 items-center gap-1 text-body-regular text-text-secondary", className)}>
      <Icon aria-hidden className="size-4 shrink-0" />
      {type === "walk_in" ? "Walk-in" : "Appointment"}
      {scheduledAt ? ` · ${formatTime(scheduledAt)}` : null}
    </span>
  );
}

const PRESENCE: Record<Presence, { label: string; color: "lime" | "gray" | "yellow" | "rose" }> = {
  here: { label: "Here", color: "lime" },
  not_here: { label: "Not here yet", color: "gray" },
  late_here: { label: "Late, in walk-in line", color: "yellow" },
  overdue: { label: "Late, not here", color: "rose" },
};

export function PresenceChip({ presence }: { presence: Presence }) {
  const { label, color } = PRESENCE[presence];
  return <Chip variant="caption" color={color}>{label}</Chip>;
}

export function OfflineBanner({ at }: { at: number | null }) {
  return (
    <p role="status" className="flex items-center gap-2 rounded-2xl bg-status-yellow-background px-4 py-3 text-body-medium text-status-yellow-text">
      <RiWifiOffLine aria-hidden className="size-5 shrink-0" />
      {at ? `No connection. Last updated ${formatTime(at)}.` : "Can't reach the queue. Trying again…"}
    </p>
  );
}
