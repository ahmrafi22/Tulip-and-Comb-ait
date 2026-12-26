"use client";

import { RiArrowLeftSLine, RiArrowRightSLine, RiCloseLine } from "@remixicon/react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Button } from "@/components/base/buttons/button";
import type { PublicView } from "@/lib/views";
import { cx } from "@/utils/cx";
import { Logo } from "./logo";
import { Marquee } from "./marquee";
import { Flow, Spoken, Timer, useSecondsSince, WaitTime } from "./numbers";
import { OfflineBanner, TypeLabel } from "./parts";
import { usePages } from "./use-pages";
import { useLive } from "./use-queue";

const ordinal = (n: number) => {
  const tens = n % 100;
  const suffix = tens > 10 && tens < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
};
const place = (n: number) => (n === 1 ? "Next" : ordinal(n));

export function PublicBoard({ initial, initialToken }: { initial: PublicView | null; initialToken: string | null }) {
  const { view, connected } = useLive<PublicView>("/api/public", initial);
  const [pinned, setPinned] = useState(initialToken);

  // Kept in the link, so it survives a reload and can be shared.
  const pin = (token: string | null) => {
    setPinned(token);
    window.history.replaceState(null, "", token ? `/queue?token=${token}` : "/queue");
  };

  if (!view) {
    return (
      <main className="mx-auto max-w-xl p-6">
        <h1 className="mb-4 font-display text-title-1-semibold">Tulip & Comb</h1>
        <OfflineBanner at={null} />
      </main>
    );
  }

  return (
    // Exactly one screen high, so nothing scrolls. The minimum is only reached with
    // very large text, where scrolling is better than cutting words off.
    <main className="mx-auto flex h-dvh min-h-[27rem] max-w-7xl flex-col gap-2 p-3 sm:gap-3 side:min-h-[18rem] lg:gap-5 lg:p-6 tv:max-w-none tv:gap-6 tv:p-10">
      <h1 className="flex shrink-0 items-center justify-center gap-2 font-display text-headline-semibold tv:gap-3 tv:text-[1.5rem] tv:leading-tight">
        <Logo turnOn={view.serving.map((s) => s.token).join()} className="size-6 tv:size-9" />
        Tulip & Comb
      </h1>
      {connected ? null : <OfflineBanner at={view.now} />}
      {pinned ? <PinnedCard token={pinned} view={view} onUnpin={() => pin(null)} /> : null}

      <div
        className={cx(
          "grid min-h-0 flex-1 gap-2 sm:gap-3 side:grid-cols-2 side:grid-rows-1 lg:gap-5 tv:gap-6",
          view.serving.length > 3
            ? "grid-rows-[minmax(9.5rem,3fr)_minmax(0,5fr)]" // two lines of chairs
            : pinned
              ? "grid-rows-[minmax(7rem,1fr)_minmax(0,4fr)]"
              : "grid-rows-[minmax(0,2fr)_minmax(0,5fr)]",
        )}
      >
        <NowServing view={view} />
        <Waiting queue={view.queue} bookingLimit={view.bookingLimit} pinned={pinned} onPin={pin} />
      </div>
    </main>
  );
}

/** Tokens are as large as their card allows, from one chair on a TV to six on a phone. */
function NowServing({ view }: { view: PublicView }) {
  const count = view.serving.length;
  const letters = Math.max(4, ...view.serving.map((s) => s.token.length));
  const sideColumns = count > 2 ? 2 : 1;
  const grid = {
    "--stack-columns": Math.min(count, 3) || 1,
    "--stack-rows": Math.ceil(count / 3) || 1,
    "--side-columns": sideColumns,
    "--side-rows": Math.ceil(count / sideColumns) || 1,
    "--letters": letters,
  } as CSSProperties;

  return (
    <section aria-labelledby="serving-title" aria-live="polite" className="flex min-h-0 flex-col rounded-card bg-card px-4 py-3 lg:p-6 tv:p-8">
      <h2 id="serving-title" className="shrink-0 font-display text-title-3-medium text-text-secondary tv:text-[1.375rem] tv:leading-tight">Now serving</h2>
      <div style={grid} className="@container-size min-h-0 flex-1 [--columns:var(--stack-columns)] [--rows:var(--stack-rows)] side:[--columns:var(--side-columns)] side:[--rows:var(--side-rows)]">
        {count ? (
          <div className="relative grid h-full grid-cols-[repeat(var(--columns),minmax(0,1fr))] items-center [--label:2rem] tv:[--label:4rem]">
            <AnimatePresence mode="popLayout" initial={false}>
              {view.serving.map((s) => (
                <motion.p
                  key={s.token}
                  initial={{ opacity: 0, scale: 0.95, filter: "blur(4px)" }}
                  animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                  exit={{ opacity: 0, scale: 0.97, filter: "blur(4px)", transition: { duration: 0.2 } }}
                  transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
                  className="text-center whitespace-nowrap"
                >
                  {/* A bold letter is about 0.72 as wide as it is tall, so this leaves air around it. */}
                  <span className="block font-display text-[length:max(1.5rem,min(calc(100cqw/var(--columns)/var(--letters)),calc((100cqh/var(--rows)-var(--label))*0.85),10rem))] leading-none font-bold tracking-tight tabular-nums">
                    {s.token}
                  </span>
                  <span className="mt-1 block text-body-regular text-text-secondary lg:text-title-3-medium tv:mt-3 tv:text-[1.375rem] tv:leading-tight">
                    {count > 1 || view.chairs > 1 || s.chair > 1 ? `Chair ${s.chair}` : "In the chair"}
                    <span className={cx(count > 2 && "hidden sm:inline")}>
                      {" for "}
                      <InChair calledAt={s.calledAt} serverNow={view.now} />
                    </span>
                  </span>
                </motion.p>
              ))}
            </AnimatePresence>
          </div>
        ) : (
          <p className="flex h-full items-center justify-center text-center text-headline-regular text-text-secondary lg:text-title-2-medium">No one is being served right now.</p>
        )}
      </div>
    </section>
  );
}

function Waiting({ queue, bookingLimit, pinned, onPin }: { queue: PublicView["queue"]; bookingLimit: number; pinned: string | null; onPin: (token: string | null) => void }) {
  const { box, rows, page, turned, first, paged, turn } = usePages(queue);
  const next = queue.find((row) => row.here);
  const messages = [
    next?.position === 1 ? `${next.token} is next, please be ready` : null,
    "Booked customers go first at their time",
    `After ${bookingLimit === 1 ? "one booking" : `${bookingLimit} bookings in a row`}, a waiting walk-in is called`,
    "Waiting times are estimates",
    queue.length ? "Tap your token to keep it at the top" : null,
  ].filter((message) => message !== null);

  return (
    <section aria-labelledby="waiting-title" className="flex min-h-0 flex-col overflow-hidden rounded-card bg-card pb-1 lg:pb-4 tv:pb-6">
      <Marquee messages={messages} />
      <div className="flex min-h-11 shrink-0 items-center gap-1 ps-4 pe-2 lg:mt-2 lg:px-6 tv:mt-3 tv:px-8">
        <h2 id="waiting-title" className="me-auto font-display text-title-3-medium text-text-secondary tv:text-[1.375rem] tv:leading-tight">Waiting</h2>
        {paged ? (
          <>
            <p className="pe-1 text-body-regular whitespace-nowrap text-text-secondary tabular-nums tv:text-[1.125rem] tv:leading-snug">
              {first + 1}{rows.length > 1 ? `–${first + rows.length}` : ""} of {queue.length}
            </p>
            <Button variant="ghost" iconOnly leadingIcon={RiArrowLeftSLine} aria-label="Earlier in the queue" onClick={() => turn(-1)} />
            <Button variant="ghost" iconOnly leadingIcon={RiArrowRightSLine} aria-label="Later in the queue" onClick={() => turn(1)} />
          </>
        ) : null}
      </div>
      <div ref={box} className="min-h-0 flex-1">
        {queue.length ? (
          <motion.ol key={page} initial={turned ? { opacity: 0 } : false} animate={{ opacity: 1 }} className="relative flex h-full flex-col">
            <AnimatePresence mode="popLayout" initial={false}>
              {rows.map((row) => (
                <motion.li key={row.token} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex max-h-24 flex-1 not-last:border-b not-last:border-separator-border tv:max-h-32">
                  <button
                    type="button"
                    aria-pressed={pinned === row.token}
                    onClick={() => onPin(pinned === row.token ? null : row.token)}
                    className={cx(
                      "flex min-h-11 w-full cursor-pointer items-center px-4 text-start outline-none transition-colors duration-150 lg:px-6 tv:px-8",
                      "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring [@media(hover:hover)]:hover:bg-background-primary-hover",
                      pinned === row.token && "bg-accent-soft hover:bg-accent-soft",
                    )}
                  >
                    <span data-row className="flex w-full flex-wrap items-center gap-x-3 py-0.5 lg:gap-x-4 lg:py-1 tv:py-2">
                      <span className="min-w-18 font-display text-title-1-bold whitespace-nowrap tabular-nums tv:min-w-28 tv:text-[2.125rem] tv:leading-tight">{row.token}</span>
                      <span className="min-w-0 flex-[1_1_5rem]">
                        {/* The wait shares a line with the short text, so it never meets "Appointment" on a phone. */}
                        <span className="flex flex-wrap items-baseline justify-between gap-x-2 text-headline-semibold tv:text-[1.375rem] tv:leading-tight">
                          <span>{place(row.position)}</span>
                          <WaitTime wait={row.wait} className="whitespace-nowrap" />
                        </span>
                        <span className="flex flex-wrap gap-x-2 text-body-regular text-text-secondary tv:text-[1.125rem] tv:leading-snug">
                          <TypeLabel type={row.type} className="tv:text-[1.125rem] tv:leading-snug" />
                          {row.here ? null : <span>Not here yet</span>}
                        </span>
                      </span>
                    </span>
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </motion.ol>
        ) : (
          <p className="px-4 py-3 text-headline-regular text-text-secondary lg:px-6 tv:px-8">No one is waiting.</p>
        )}
      </div>
    </section>
  );
}

/** Outside the live region text, so it is not read out every second. */
function InChair({ calledAt, serverNow }: { calledAt: number; serverNow: number }) {
  return <span aria-hidden><Timer seconds={useSecondsSince(calledAt, serverNow)} /></span>;
}

function PinnedCard({ token, view, onUnpin }: { token: string; view: PublicView; onUnpin: () => void }) {
  const row = view.queue.find((r) => r.token === token);
  const serving = view.serving.find((s) => s.token === token);

  let title: ReactNode;
  let detail: ReactNode;
  if (serving) {
    title = "It's your turn";
    detail = view.chairs > 1 || serving.chair > 1 ? `Please go to chair ${serving.chair}.` : "Please go to the chair.";
  } else if (row) {
    const ahead = row.position - 1;
    const people = ahead === 1 ? "person" : "people";
    title = <WaitTime wait={row.wait} className="whitespace-nowrap" />;
    detail = (
      <>
        {ahead === 0 ? "You are next." : <Spoken text={`${ahead} ${people} ahead of you.`}><Flow value={ahead} /> {people} ahead of you.</Spoken>}
        {row.here ? null : " Tell us on arrival."}
      </>
    );
  } else if (view.overdue.includes(token)) {
    title = "Your time has passed";
    detail = "Tell staff when you arrive and they will add you back in.";
  } else {
    title = "Not in the queue";
    detail = "This token may be finished. Ask staff if you are still waiting.";
  }

  return (
    <motion.section initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} aria-label="Your place" aria-live="polite" className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-card bg-accent-600 px-4 py-2 text-text-white lg:px-6 lg:py-3">
      <p className="font-display text-display-4-bold whitespace-nowrap tabular-nums">{token}</p>
      <div className="min-w-0 flex-[1_1_5.5rem]">
        <p className="text-title-2-semibold">{title}</p>
        <p className="text-body-regular">{detail}</p>
      </div>
      <Button variant="ghost" iconOnly leadingIcon={RiCloseLine} aria-label={`Unpin ${token}`} onClick={onUnpin} className="bg-transparent text-text-white hover:bg-accent-500 focus-visible:ring-white focus-visible:ring-offset-0" />
    </motion.section>
  );
}
