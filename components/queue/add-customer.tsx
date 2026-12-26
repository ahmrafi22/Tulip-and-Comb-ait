"use client";

import { RiUserAddLine } from "@remixicon/react";
import { motion } from "motion/react";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { toast } from "@/components/base/toast/toast";
import { LIMITS } from "@/lib/session";
import type { StaffView } from "@/lib/views";
import { WaitTime } from "./numbers";
import { Card } from "./parts";
import { TimeRuler, bookingsIn, suggestTime } from "./time-ruler";
import type { Result } from "./use-queue";
import { MinutesSlider } from "./visit-length";

export function AddCustomer({ view, onAdd }: { view: StaffView; onAdd: (body: object) => Promise<Result> }) {
  const [type, setType] = useState<"walk_in" | "appointment">("walk_in");
  // Only animate a switch, never the first view.
  const [shown, setShown] = useState(false);
  const [name, setName] = useState("");
  const usual = view.settings.minutesPerCustomer;
  // Null until staff choose one, so it follows the usual time.
  const [chosen, setChosen] = useState<number | null>(null);
  const minutes = chosen ?? usual;
  const [time, setTime] = useState(() => suggestTime(view, usual));
  const [error, setError] = useState<{ field?: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!name.trim()) {
      setError({ field: "name", text: "Enter the customer's name." });
      nameInput.current?.focus();
      return;
    }
    setBusy(true);
    const result = await onAdd({ type, name, scheduledAt: type === "appointment" ? time : undefined, minutes: chosen });
    setBusy(false);
    if (!result.ok) {
      setError({ field: result.field, text: result.error });
      return;
    }
    setError(null);
    toast.success(`${name.trim()} added`);
    setName("");
    setChosen(null);
    nameInput.current?.focus();
  };

  const fieldError = (field: string) => (error?.field === field ? error.text : undefined);

  return (
    <Card aria-labelledby="add-title">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <h2 id="add-title" className="font-display text-title-2-semibold">Add Customer</h2>
        <SegmentedControl
          aria-label="Booking type"
          className="flex w-full"
          selectedKeys={[type]}
          onSelectionChange={(keys) => {
            const next = [...keys][0] as typeof type;
            setType(next);
            setShown(true);
            setError(null);
            if (next === "appointment") setTime(suggestTime(view, minutes));
          }}
        >
          <SegmentedControlItem id="walk_in">Walk-in</SegmentedControlItem>
          <SegmentedControlItem id="appointment">Appointment</SegmentedControlItem>
        </SegmentedControl>
        <Input
          ref={nameInput}
          label="Name"
          value={name}
          maxLength={LIMITS.name}
          autoComplete="off"
          onChange={(value) => {
            setName(value);
            if (error?.field === "name") setError(null);
          }}
          isInvalid={!!fieldError("name")}
          errorMessage={fieldError("name")}
        />
        <MinutesSlider
          label="Visit length"
          value={minutes}
          limits={LIMITS.visitMinutes}
          usual={usual}
          onChange={(value) => setChosen(value === usual ? null : value)}
        />
        <motion.div key={type} initial={shown ? { opacity: 0, y: 6 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
        {type === "appointment" ? (
          <TimeRuler
            label="Appointment time"
            value={time}
            onChange={(at) => {
              setTime(at);
              if (error?.field === "scheduledAt") setError(null);
            }}
            now={view.now}
            booked={bookingsIn(view)}
            minutes={minutes}
            staffCount={view.settings.staffCount}
            error={fieldError("scheduledAt")}
          />
        ) : (
          <p className="flex items-baseline justify-between gap-3 rounded-xl bg-background-secondary-default px-3 py-3">
            <span className="text-body-regular text-text-secondary">Wait if they join now</span>
            <WaitTime wait={view.walkInWait} className="shrink-0 text-headline-semibold whitespace-nowrap" />
          </p>
        )}
        </motion.div>
        {error && !["name", "scheduledAt"].includes(error.field ?? "") ? (
          <p role="alert" className="text-body-regular text-text-error-primary">{error.text}</p>
        ) : null}
        <Button type="submit" aria-busy={busy} leadingIcon={RiUserAddLine} className="w-full">
          Add to Queue
        </Button>
      </form>
    </Card>
  );
}
