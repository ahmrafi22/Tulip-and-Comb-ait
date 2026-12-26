"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { NumberField } from "@/components/base/number-field/number-field";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { bookingClash } from "@/lib/queue";
import { LIMITS } from "@/lib/session";
import type { StaffRow, StaffView } from "@/lib/views";
import { ClashNote, TimeRuler, bookingsIn, floorToStep } from "./time-ruler";
import type { Result } from "./use-queue";
import { MinutesSlider } from "./visit-length";

function Sheet({
  title, description, action, onSubmit, onClose, children,
}: {
  title: string;
  description?: string;
  action: string;
  onSubmit: () => Promise<Result>;
  onClose: () => void;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal isOpen onOpenChange={(open) => !open && onClose()} size="md">
      <form
        noValidate
        className="contents"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          setBusy(true);
          const result = await onSubmit();
          setBusy(false);
          if (result.ok) onClose();
          else setError(result.error);
        }}
      >
        <ModalHeader title={title} description={description} />
        <ModalBody className="flex flex-col gap-6 pt-2 text-text-primary">
          {children}
          {error ? <p role="alert" className="text-body-regular text-text-error-primary">{error}</p> : null}
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" aria-busy={busy}>{action}</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

export function SettingsDialog({ view, onSave, onClose }: { view: StaffView; onSave: (body: object) => Promise<Result>; onClose: () => void }) {
  const [staffCount, setStaffCount] = useState(view.settings.staffCount);
  const [minutes, setMinutes] = useState(view.settings.minutesPerCustomer);
  const [limit, setLimit] = useState(view.settings.bookingLimit);
  return (
    <Sheet
      title="Settings"
      description="Changes update every waiting time straight away."
      action="Save Settings"
      onClose={onClose}
      onSubmit={() => onSave({ staffCount, minutesPerCustomer: minutes, bookingLimit: limit })}
    >
      <NumberField
        label="People serving"
        value={staffCount}
        minValue={LIMITS.staffCount[0]}
        maxValue={LIMITS.staffCount[1]}
        onChange={(value) => Number.isInteger(value) && setStaffCount(value)}
      />
      <MinutesSlider label="Usual minutes per customer" value={minutes} limits={LIMITS.minutesPerCustomer} onChange={setMinutes} />
      <div className="flex flex-col gap-2">
        <span className="text-body-medium">Bookings in a row before a walk-in goes</span>
        <SegmentedControl
          aria-label="Bookings in a row before a walk-in goes"
          className="flex w-full"
          selectedKeys={[String(limit)]}
          onSelectionChange={(keys) => setLimit(Number([...keys][0]))}
        >
          {[1, 2, 3, 4].map((n) => <SegmentedControlItem key={n} id={String(n)}>{n}</SegmentedControlItem>)}
        </SegmentedControl>
      </div>
    </Sheet>
  );
}

export function ChangeTimeDialog({ row, view, onSave, onClose }: { row: StaffRow; view: StaffView; onSave: (at: number) => Promise<Result>; onClose: () => void }) {
  const [time, setTime] = useState(() => Math.max(floorToStep(view.now), floorToStep(row.scheduledAt!)));
  return (
    <Sheet title={`Change time for ${row.token} · ${row.name}`} action="Save Time" onClose={onClose} onSubmit={() => onSave(time)}>
      <TimeRuler
        label="Appointment time"
        value={time}
        onChange={setTime}
        now={view.now}
        booked={bookingsIn(view, row.id)}
        minutes={row.minutes}
        staffCount={view.settings.staffCount}
      />
    </Sheet>
  );
}

export interface LengthTarget {
  id: string;
  token: string;
  name: string;
  minutes: number;
  /** Their booking time, if they still hold one. */
  bookedAt: number | null;
}

export function LengthDialog({
  person, view, onSave, onClose,
}: {
  person: LengthTarget;
  view: StaffView;
  onSave: (minutes: number | null) => Promise<Result>;
  onClose: () => void;
}) {
  const usual = view.settings.minutesPerCustomer;
  const [minutes, setMinutes] = useState(person.minutes);
  return (
    <Sheet
      title={`Visit length for ${person.token} · ${person.name}`}
      description="Everyone waiting behind them gets a new waiting time."
      action="Save Length"
      onClose={onClose}
      onSubmit={() => onSave(minutes === usual ? null : minutes)}
    >
      <MinutesSlider label="Visit length" value={minutes} limits={LIMITS.visitMinutes} usual={usual} onChange={setMinutes} />
      {person.bookedAt ? (
        <ClashNote
          clash={bookingClash({ at: person.bookedAt, minutes }, bookingsIn(view, person.id), view.settings.staffCount)}
          hint="No other booking overlaps."
        />
      ) : null}
    </Sheet>
  );
}

const REASONS = ["Quick job", "Needs to leave soon", "Needs extra help", "Fixing a mix-up"];

export function OutOfTurnDialog({ row, nextToken, onCall, onClose }: { row: StaffRow; nextToken: string; onCall: (reason: string) => Promise<Result>; onClose: () => void }) {
  const [choice, setChoice] = useState<string | null>(null);
  const [other, setOther] = useState("");
  return (
    <Sheet
      title={`Call ${row.token} · ${row.name} out of turn?`}
      description={`${nextToken} is next. Say why ${row.token} should go first. The reason is saved.`}
      action={`Call ${row.token}`}
      onClose={onClose}
      onSubmit={async () => {
        const reason = choice === "other" ? other.trim() : choice;
        return reason ? onCall(reason) : { ok: false, error: choice === "other" ? "Write a short reason." : "Choose a reason." };
      }}
    >
      <div role="radiogroup" aria-label="Reason" className="flex flex-col divide-y divide-separator-border overflow-hidden rounded-2xl bg-background-secondary-default">
        {[...REASONS, "other"].map((reason) => (
          <label key={reason} className="flex min-h-12 cursor-pointer items-center gap-3 px-4 has-focus-visible:ring-2 has-focus-visible:ring-inset has-focus-visible:ring-border-focus-ring">
            <input
              type="radio"
              name="reason"
              className="size-5 shrink-0 accent-accent-text outline-none"
              checked={choice === reason}
              onChange={() => setChoice(reason)}
            />
            {reason === "other" ? "Another reason" : reason}
          </label>
        ))}
      </div>
      {choice === "other" ? <Input label="Reason" value={other} onChange={setOther} maxLength={LIMITS.reason} autoFocus /> : null}
    </Sheet>
  );
}
