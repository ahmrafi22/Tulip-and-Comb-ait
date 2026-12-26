"use client";

import NumberFlow, { NumberFlowGroup } from "@number-flow/react";
import type { NumberFlowProps } from "@number-flow/react";
import { useEffect, useRef, useState } from "react";
import { formatWait } from "@/lib/queue";
import type { Wait } from "@/lib/queue";
import { formatTime } from "@/lib/time";
import { cx } from "@/utils/cx";

const EASE = "cubic-bezier(0.23, 1, 0.32, 1)";
const timing = {
  transformTiming: { duration: 450, easing: EASE },
  spinTiming: { duration: 450, easing: EASE },
  opacityTiming: { duration: 200, easing: "ease-out" },
} satisfies Partial<NumberFlowProps>;

/** Digits roll when the number changes. Still when motion is reduced. */
function Digits(props: NumberFlowProps) {
  return <NumberFlow {...timing} willChange {...props} />;
}

/** Screen readers get plain text; the rolling digits are only for the eyes. */
export function Spoken({ text, className, children }: { text: string; className?: string; children: React.ReactNode }) {
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>{children}</span>
    </span>
  );
}

export function Flow({ value, suffix = "", className }: { value: number; suffix?: string; className?: string }) {
  return (
    <Spoken text={`${value}${suffix}`} className={cx("tabular-nums", className)}>
      <Digits value={value} suffix={suffix} />
    </Spoken>
  );
}

export function WaitTime({ wait, className }: { wait: Wait; className?: string }) {
  const { low, high } = wait;
  return (
    <Spoken text={formatWait(wait)} className={cx("tabular-nums", className)}>
      {high === 0 ? (
        "Any moment"
      ) : (
        <NumberFlowGroup>
          {low === 0 ? "Under " : <><Digits value={low} />–</>}
          <Digits value={high} suffix=" min" />
        </NumberFlowGroup>
      )}
    </Spoken>
  );
}

// Quicker, to keep up with a finger.
const quick = {
  transformTiming: { duration: 280, easing: EASE },
  spinTiming: { duration: 280, easing: EASE },
} satisfies Partial<NumberFlowProps>;

/** A time such as 3:25 PM. Later rolls up and earlier rolls down, even past the hour. */
export function ClockTime({ at, className }: { at: number; className?: string }) {
  const [last, setLast] = useState(at);
  const [trend, setTrend] = useState<1 | -1>(1);
  if (last !== at) {
    setLast(at);
    setTrend(at > last ? 1 : -1);
  }
  const text = formatTime(at);
  const [, hour, minute, half] = /^(\d+):(\d+) (.+)$/.exec(text)!;
  return (
    <Spoken text={text} className={cx("tabular-nums", className)}>
      <NumberFlowGroup>
        <Digits {...quick} trend={trend} value={Number(hour)} />
        :
        <Digits {...quick} trend={trend} value={Number(minute)} digits={{ 1: { max: 5 } }} format={{ minimumIntegerDigits: 2 }} />
      </NumberFlowGroup>
      {` ${half}`}
    </Spoken>
  );
}

/** How far away a time is: "In 1 hr 20 min". `text` is the same thing for screen readers. */
export function TimeAway({ minutes, prefix, text, className }: { minutes: number; prefix: string; text: string; className?: string }) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return (
    <Spoken text={text} className={cx("tabular-nums", className)}>
      {prefix}
      {minutes === 0 ? "Now" : (
        <NumberFlowGroup>
          {"In "}
          {hours ? <Digits {...quick} value={hours} suffix=" hr" /> : null}
          {hours && rest ? " " : null}
          {rest ? <Digits {...quick} value={rest} suffix=" min" /> : null}
        </NumberFlowGroup>
      )}
    </Spoken>
  );
}

/**
 * Whole seconds since a moment, by the server's clock. Devices can be minutes
 * out, so times are never compared with the device's own clock.
 */
export function useSecondsSince(since: number, serverNow: number): number {
  const [now, setNow] = useState(serverNow);
  // The answer that travelled fastest is the most accurate.
  const offset = useRef(-Infinity);
  useEffect(() => {
    offset.current = Math.max(offset.current, serverNow - Date.now());
  }, [serverNow]);
  useEffect(() => {
    // Rounded to whole seconds since then, so it only redraws once a second.
    const tick = () => setNow(since + Math.floor((Date.now() + offset.current - since) / 1000) * 1000);
    const timer = setInterval(tick, 100);
    return () => clearInterval(timer);
  }, [since]);
  return Math.max(0, Math.floor((now - since) / 1000));
}

const spokenMinutes = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  return minutes < 1 ? "less than a minute" : `${minutes} min`;
};

/** Time spent so far, as 12:34 or 1:02:34. */
export function Timer({ seconds, className }: { seconds: number; className?: string }) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return (
    <Spoken text={spokenMinutes(seconds)} className={cx("tabular-nums", className)}>
      <NumberFlowGroup>
        {hours > 0 ? <><Digits trend={1} value={hours} />:</> : null}
        <Digits trend={1} value={minutes} digits={{ 1: { max: 5 } }} format={{ minimumIntegerDigits: hours > 0 ? 2 : 1 }} />
        :
        <Digits trend={1} value={seconds % 60} digits={{ 1: { max: 5 } }} format={{ minimumIntegerDigits: 2 }} />
      </NumberFlowGroup>
    </Spoken>
  );
}
