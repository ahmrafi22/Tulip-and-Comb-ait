"use client";

import { useState } from "react";
import type { CSSProperties } from "react";
import { cx } from "@/utils/cx";

/**
 * A thin strip of moving text. Pressing it stops and starts it, and pointing at
 * it holds it still. With reduced motion it is ordinary text that wraps.
 */
export function Marquee({ messages }: { messages: string[] }) {
  const [stopped, setStopped] = useState(false);
  // About one letter every 0.2 seconds: slow enough to read, whatever the length.
  const seconds = Math.round(messages.join("").length * 0.2);

  const copy = (repeat: boolean) => (
    <span className={cx("flex min-w-[100cqw] shrink-0 justify-around motion-reduce:min-w-0 motion-reduce:shrink motion-reduce:flex-wrap motion-reduce:justify-start", repeat && "motion-reduce:hidden")}>
      {messages.map((message) => (
        <span key={message} className="flex items-center whitespace-nowrap motion-reduce:whitespace-normal">
          <span className="mx-4 size-1 shrink-0 rounded-full bg-accent-text" />
          {message}
        </span>
      ))}
    </span>
  );

  return (
    <div data-marquee className="shrink-0 bg-accent-soft text-accent-text">
      <p className="sr-only">{messages.join(". ")}.</p>
      <button
        type="button"
        aria-label={stopped ? "Start the moving text" : "Stop the moving text"}
        onClick={() => setStopped(!stopped)}
        className="group @container block w-full cursor-pointer overflow-hidden text-start outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring motion-reduce:pointer-events-none"
      >
        <span
          aria-hidden
          style={{ "--marquee-time": `${seconds}s` } as CSSProperties}
          className={cx(
            "flex h-8 w-max min-w-full animate-marquee items-center text-body-medium will-change-transform tv:h-11 tv:text-[1.125rem]",
            "group-focus-visible:[animation-play-state:paused] [@media(hover:hover)]:group-hover:[animation-play-state:paused]",
            "motion-reduce:h-auto motion-reduce:w-full motion-reduce:animate-none motion-reduce:py-1.5",
            stopped && "[animation-play-state:paused]",
          )}
        >
          {copy(false)}
          {copy(true)}
        </span>
      </button>
    </div>
  );
}
