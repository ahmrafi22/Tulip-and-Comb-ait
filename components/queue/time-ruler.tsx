"use client";

import { RiAddLine, RiErrorWarningLine, RiSubtractLine } from "@remixicon/react";
import { animate, motion, useMotionValue, useReducedMotion } from "motion/react";
import type { PanInfo } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Button } from "@/components/base/buttons/button";
import { bookingClash } from "@/lib/queue";
import type { Booking, Clash } from "@/lib/queue";
import { LIMITS } from "@/lib/session";
import { formatTime, isSameDay } from "@/lib/time";
import { cx } from "@/utils/cx";
import type { StaffView } from "@/lib/views";
import { ClockTime, TimeAway } from "./numbers";

const MINUTE = 60_000;
export const STEP = 5 * MINUTE;
const STEPS = LIMITS.bookAheadMinutes / 5;
const GAP = 12; // px between 5-minute marks

/** The last 5-minute mark. Appointment times start here. */
export const floorToStep = (ms: number) => Math.floor(ms / STEP) * STEP;

/** Bookings that still hold their time. Anyone too late has lost theirs. */
export const bookingsIn = (view: StaffView, except?: string): Booking[] =>
  view.queue
    .filter((r) => r.scheduledAt && r.id !== except && (r.presence === "here" || r.presence === "not_here"))
    .map((r) => ({ token: r.token, at: r.scheduledAt!, minutes: r.minutes }));

/** Half an hour from now, or the first time after that with room. */
export function suggestTime(view: StaffView, minutes: number): number {
  const first = floorToStep(view.now) + 6 * STEP;
  const booked = bookingsIn(view);
  for (let at = first; at <= first + (STEPS - 6) * STEP; at += STEP) {
    if (!bookingClash({ at, minutes }, booked, view.settings.staffCount)) return at;
  }
  return first;
}

const list = new Intl.ListFormat("en", { type: "conjunction" });

function describe({ bookings, sameTime, full }: Clash): string {
  const who = list.format(bookings.map((b) => (sameTime ? b.token : `${b.token} at ${formatTime(b.at)}`)));
  const what = sameTime ? `${who} ${bookings.length > 1 ? "are" : "is"} also booked at this time.` : `Overlaps with ${who}.`;
  return `${what} ${full ? "Someone may have to wait." : "There are enough chairs."}`;
}

/** Always two lines tall, so what is below stays still while sliding. */
export function ClashNote({ clash, hint }: { clash: Clash | null; hint: string }) {
  return (
    <p
      role="status"
      className={cx(
        "flex min-h-14 items-center gap-2 rounded-xl px-3 py-2 text-body-regular transition-colors duration-150",
        clash?.full ? "bg-status-yellow-background text-status-yellow-text" : "bg-background-secondary-default text-text-secondary",
      )}
    >
      {clash?.full ? <RiErrorWarningLine aria-hidden className="size-5 shrink-0" /> : null}
      <span>{clash ? describe(clash) : hint}</span>
    </p>
  );
}

function fromNow(minutes: number): string {
  if (minutes <= 0) return "Now";
  if (minutes < 60) return `In ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `In ${hours} hr ${minutes % 60} min` : `In ${hours} hr`;
}

export interface TimeRulerProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  now: number;
  /** Other appointments, drawn as long as they take so staff can avoid a clash. */
  booked: Booking[];
  /** How long this visit takes. */
  minutes: number;
  staffCount: number;
  error?: string;
}

/**
 * Choose a time by sliding a ruler under a fixed marker, like the dial in a
 * camera app. Drag or flick it, tap a mark, use the buttons, or use the keys.
 */
export function TimeRuler({ label, value, onChange, now, booked, minutes, staffCount, error }: TimeRulerProps) {
  const id = useId();
  const reduced = useReducedMotion();
  const track = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  // The ruler starts at the current time. Hold it still while it is moving.
  const live = floorToStep(now);
  const [start, setStart] = useState(live);
  if (start !== live && !dragging) setStart(live);
  const end = start + STEPS * STEP;

  const index = Math.min(STEPS, Math.max(0, Math.round((value - start) / STEP)));
  const x = useMotionValue(-index * GAP);
  const origin = useRef(0);
  const moving = useRef<ReturnType<typeof animate> | null>(null);
  const shown = useRef(index);

  useEffect(() => {
    if (value < start) onChange(start);
  }, [value, start, onChange]);

  const settle = (to: number, velocity = 0) => {
    moving.current?.stop();
    if (reduced) x.set(-to * GAP);
    else moving.current = animate(x, -to * GAP, { type: "spring", stiffness: 320, damping: 36, velocity });
  };

  // Move the ruler when the time changes from outside a drag.
  useEffect(() => {
    if (dragging || shown.current === index) return;
    shown.current = index;
    settle(index);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, dragging]);

  const choose = (next: number, velocity = 0, instant = false) => {
    const to = Math.min(STEPS, Math.max(0, next));
    shown.current = to;
    if (instant) {
      moving.current?.stop();
      x.set(-to * GAP);
    } else settle(to, velocity);
    onChange(start + to * STEP);
  };

  const onPan = (_: unknown, info: PanInfo) => {
    const raw = origin.current + info.offset.x;
    const min = -STEPS * GAP;
    // Rubber-band past either end.
    x.set(raw > 0 ? raw * 0.3 : raw < min ? min + (raw - min) * 0.3 : raw);
    const at = Math.min(STEPS, Math.max(0, Math.round(-raw / GAP)));
    if (at !== shown.current) {
      shown.current = at;
      onChange(start + at * STEP);
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const move: Record<string, number> = {
      ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 6, PageDown: -6, Home: -STEPS, End: STEPS,
    };
    if (!(event.key in move)) return;
    event.preventDefault();
    choose(index + move[event.key], 0, true); // keys repeat fast, so no animation
  };

  const away = Math.max(0, Math.round((value - now) / MINUTE));
  const day = isSameDay(value, now) ? "" : "Tomorrow · ";
  const when = `${day}${fromNow(away)}`;
  const clash = bookingClash({ at: value, minutes }, booked, staffCount);

  return (
    <div className="flex flex-col gap-2">
      <span id={`${id}-label`} className="text-body-medium">{label}</span>
      <div
        className={cx(
          "overflow-hidden rounded-2xl bg-background-tertiary-default ring-2 ring-inset ring-transparent",
          error && "ring-border-error-default",
        )}
      >
        <div className="flex items-center justify-between gap-2 px-2 pt-2">
          <Button variant="secondary" iconOnly leadingIcon={RiSubtractLine} aria-label="5 minutes earlier" disabled={index === 0} onClick={() => choose(index - 1)} />
          <div className="min-w-0 text-center">
            <p><ClockTime at={value} className="text-title-1-semibold" /></p>
            <p><TimeAway minutes={away} prefix={day} text={when} className="text-body-regular text-text-secondary" /></p>
          </div>
          <Button variant="secondary" iconOnly leadingIcon={RiAddLine} aria-label="5 minutes later" disabled={index === STEPS} onClick={() => choose(index + 1)} />
        </div>

        <motion.div
          ref={track}
          role="slider"
          tabIndex={0}
          aria-labelledby={`${id}-label`}
          aria-describedby={error ? `${id}-error` : undefined}
          aria-valuemin={0}
          aria-valuemax={STEPS * 5}
          aria-valuenow={index * 5}
          aria-valuetext={`${formatTime(value)}, ${when}`}
          onKeyDown={onKeyDown}
          onPanStart={() => {
            moving.current?.stop();
            origin.current = x.get();
            setDragging(true);
          }}
          onPan={onPan}
          onPanEnd={(_, info) => {
            const projected = x.get() + info.velocity.x * 0.18;
            choose(Math.round(-projected / GAP), info.velocity.x);
            setDragging(false);
          }}
          onTap={(event, info) => {
            const box = track.current!.getBoundingClientRect();
            const clientX = "clientX" in event ? event.clientX : info.point.x;
            choose(Math.round((-x.get() + clientX - (box.left + box.width / 2)) / GAP));
          }}
          className={cx(
            "relative mt-1 h-22 touch-pan-y overflow-hidden outline-none select-none",
            "rounded-b-2xl focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring",
            dragging ? "cursor-grabbing" : "cursor-grab",
          )}
        >
          {/* This visit, from its start to its end. */}
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-1/2 bg-accent-soft transition-[width] duration-200 ease-out" style={{ width: (minutes / 5) * GAP }} />
          <motion.div
            aria-hidden
            style={{ x }}
            className="absolute inset-y-0 left-1/2 will-change-transform"
          >
            {Array.from({ length: STEPS + 1 }, (_, i) => {
              const at = start + i * STEP;
              const past = (at / MINUTE) % 60;
              const hour = past === 0;
              const half = past === 30;
              return (
                <span key={at} className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: i * GAP }}>
                  <span className="flex h-7 items-start">
                  <span
                    className={cx(
                      "w-0.5 rounded-full",
                      hour ? "h-7 bg-text-primary" : half ? "h-5 bg-text-secondary" : "h-3 bg-border-button-active",
                    )}
                  />
                  </span>
                  {hour || half ? (
                    <span className="mt-1.5 text-caption-1-medium whitespace-nowrap text-text-secondary tabular-nums">
                      {formatTime(at).replace(/ [AP]M$/, "")}
                    </span>
                  ) : null}
                </span>
              );
            })}
            {booked.filter((b) => b.at + b.minutes * MINUTE > start && b.at <= end).map((b) => (
              <span
                key={b.token}
                className="absolute bottom-2 flex h-5.5 items-center justify-center overflow-hidden rounded-md bg-accent-500 text-caption-1-medium tracking-normal whitespace-nowrap text-text-white tabular-nums ring-1 ring-background-tertiary-default"
                style={{ left: ((b.at - start) / STEP) * GAP + 1, width: (b.minutes / 5) * GAP - 2 }}
              >
                {/* A shorter visit has no room for its token. */}
                {b.minutes >= 15 ? b.token : null}
              </span>
            ))}
          </motion.div>
          <span aria-hidden className="pointer-events-none absolute top-0 left-1/2 h-9 w-1 -translate-x-1/2 rounded-full bg-accent-text" />
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-12 bg-linear-to-r from-background-tertiary-default to-transparent" />
          <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-linear-to-l from-background-tertiary-default to-transparent" />
        </motion.div>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-body-regular text-text-error-primary">{error}</p>
      ) : (
        <ClashNote clash={clash} hint="Slide to choose. Bars are other bookings." />
      )}
    </div>
  );
}
