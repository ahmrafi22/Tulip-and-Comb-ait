"use client";

import {
  DndContext, DragOverlay, MeasuringStrategy, MouseSensor, TouchSensor,
  pointerWithin, useDraggable, useDroppable, useSensor, useSensors,
} from "@dnd-kit/core";
import type { DragEndEvent, DropAnimation } from "@dnd-kit/core";
import {
  RiArmchairLine, RiCheckLine, RiMapPinUserLine, RiHourglassLine, RiMegaphoneLine, RiMoreLine, RiSettings3Line, RiTimeLine, RiTvLine, RiUserUnfollowLine,
} from "@remixicon/react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import type { ComponentType, ReactNode, SyntheticEvent } from "react";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Dropdown, DropdownItem, DropdownPopover, DropdownTrigger } from "@/components/base/dropdown/dropdown";
import { AlertDialog } from "@/components/base/modal/modal";
import { toast } from "@/components/base/toast/toast";
import { formatTime } from "@/lib/time";
import type { Chair, StaffRow, StaffView } from "@/lib/views";
import { cx } from "@/utils/cx";
import { AddCustomer } from "./add-customer";
import { ChangeTimeDialog, LengthDialog, OutOfTurnDialog, SettingsDialog } from "./dialogs";
import type { LengthTarget } from "./dialogs";
import { Logo } from "./logo";
import { Flow, Timer, useSecondsSince, WaitTime } from "./numbers";
import { Card, OfflineBanner, PresenceChip, TypeLabel } from "./parts";
import { send, useLive } from "./use-queue";
import type { Result } from "./use-queue";

type Person = { id: string; token: string; name: string };
type Dialog =
  | { kind: "settings" }
  | { kind: "time"; row: StaffRow }
  | { kind: "length"; person: LengthTarget }
  | { kind: "no_show"; person: Person }
  | { kind: "out_of_turn"; row: StaffRow; chair?: number };

const label = (p: Person) => `${p.token} · ${p.name}`;

/** Glides back to the row when a drop does nothing. */
const RETURN: DropAnimation = { duration: 320, easing: "cubic-bezier(0.32, 0.72, 0, 1)" };

export function StaffBoard({ initial }: { initial: StaffView | null }) {
  const { view, connected, replace } = useLive<StaffView>("/api/staff", initial);
  if (!view) {
    return (
      <main className="mx-auto max-w-xl p-6">
        <h1 className="mb-4 font-display text-title-1-semibold">Tulip & Comb</h1>
        <OfflineBanner at={null} />
      </main>
    );
  }
  return <Board view={view} connected={connected} replace={replace} />;
}

function Board({ view, connected, replace }: { view: StaffView; connected: boolean; replace: (v: StaffView) => void }) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [dragged, setDragged] = useState<StaffRow | null>(null);
  const [landed, setLanded] = useState(false);
  const [pending, setPending] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    // Press and hold to lift on touch, so a swipe still scrolls the page.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );

  /** For buttons: shows progress on one person and reports what happened. */
  const act = async (person: Person, body: object, done: string) => {
    if (pending) return;
    setPending(person.id);
    const result = await send(`/api/customers/${person.id}`, body, replace);
    setPending(null);
    if (result.ok) toast.success(done);
    else toast.error(result.error);
  };
  /** For dialogs, which show their own error. */
  const save = async (url: string, body: object, done: string): Promise<Result> => {
    const result = await send(url, body, replace);
    if (result.ok) toast.success(done);
    return result;
  };

  const callPerson = (row: Person, chair?: number) => {
    if (view.callBlocked) return void toast.error(`${view.callBlocked}.`);
    if (row.id === view.next?.id) return void act(row, { action: "call", chair }, `${row.token} called`);
    const full = view.queue.find((r) => r.id === row.id);
    if (full) setDialog({ kind: "out_of_turn", row: full, chair });
  };
  const arrive = (row: Person) => act(row, { action: "arrived" }, `${row.token} is here`);

  const onDragEnd = ({ over }: DragEndEvent) => {
    const row = dragged;
    const target = over?.data.current as DropData | undefined;
    setLanded(!!target);
    setDragged(null);
    if (!row || !target) return;
    if (target.kind === "chair") callPerson(row, target.chair);
    if (target.kind === "arrived") void arrive(row);
    if (target.kind === "no_show") setDialog({ kind: "no_show", person: row });
  };

  const waiting = view.queue.filter((r) => r.presence === "here" || r.presence === "late_here").length;
  const expected = view.queue.find((r) => r.presence === "not_here");
  const nextRow = view.queue.find((r) => r.id === view.next?.id);

  return (
    <DndContext
      id="queue"
      sensors={sensors}
      collisionDetection={pointerWithin}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      accessibility={{ screenReaderInstructions: { draggable: "Use the More menu to call, move or remove this person." } }}
      onDragStart={({ active }) => {
        setLanded(false);
        setDragged(view.queue.find((r) => r.id === active.id) ?? null);
      }}
      onDragCancel={() => setDragged(null)}
      onDragEnd={onDragEnd}
    >
      <header className="sticky top-0 z-20 border-b border-separator-border bg-page">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center gap-2 px-4 sm:px-6">
          <Logo turnOn={view.chairs.map((c) => c.customer?.token).filter(Boolean).join()} />
          <h1 className="min-w-0 flex-1 truncate ps-1 font-display text-title-2-semibold">Tulip & Comb</h1>
          <ButtonLink variant="secondary" href="/queue" leadingIcon={RiTvLine} className="max-sm:[&>span]:sr-only">
            Public Screen
          </ButtonLink>
          <Button variant="secondary" leadingIcon={RiSettings3Line} className="max-sm:[&>span]:sr-only" onClick={() => setDialog({ kind: "settings" })}>
            Settings
          </Button>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-4 p-4 pb-28 sm:p-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-5 xl:grid-cols-[minmax(0,1fr)_23rem]">
        {connected ? null : <div className="lg:col-span-2"><OfflineBanner at={view.now} /></div>}

        <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
          {/* Several chairs go side by side below, so the Call button stays on the first screen. */}
          <div className={cx("grid gap-4 lg:gap-5", view.chairs.length === 1 && "md:grid-cols-2")}>
            <Card aria-labelledby="next-title" className="flex flex-col">
              <h2 id="next-title" className="text-body-medium text-text-secondary">{view.callBlocked ? "Up next" : "Next"}</h2>
              {view.next ? (
                <>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.div key={view.next.id} initial={{ opacity: 0, y: 8, filter: "blur(2px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -8, filter: "blur(2px)", transition: { duration: 0.15 } }}>
                      <p className="mt-1 font-display text-display-1-bold tracking-tight tabular-nums">{view.next.token}</p>
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="text-title-3-semibold break-words">{view.next.name}</span>
                        <TypeLabel type={view.next.type} />
                      </p>
                      <p className="mt-2 text-body-regular text-text-secondary">{view.next.reason}</p>
                    </motion.div>
                  </AnimatePresence>
                  {nextRow?.wait && nextRow.arrivedAt !== null ? (
                    <dl className="mt-auto flex items-end justify-between gap-3 py-4">
                      <div>
                        <dt className="text-body-regular text-text-secondary">{view.callBlocked ? "Can start in" : "Can start"}</dt>
                        <dd><WaitTime wait={nextRow.wait} className="text-headline-semibold" /></dd>
                      </div>
                      <div className="text-end">
                        <dt className="text-body-regular text-text-secondary">Waiting so far</dt>
                        <dd><Flow value={Math.max(0, Math.floor((view.now - nextRow.arrivedAt) / 60_000))} suffix=" min" className="text-headline-semibold" /></dd>
                      </div>
                    </dl>
                  ) : null}
                  <Button
                    size="large"
                    className="w-full"
                    leadingIcon={view.callBlocked ? undefined : RiMegaphoneLine}
                    disabled={!!view.callBlocked}
                    aria-busy={pending === view.next.id}
                    onClick={() => callPerson(view.next!)}
                  >
                    {view.callBlocked ?? `Call ${label(view.next)}`}
                  </Button>
                </>
              ) : (
                <p className="my-auto py-8 text-headline-regular text-text-secondary">
                  {expected?.scheduledAt
                    ? `No one is here yet. ${expected.token} is booked for ${formatTime(expected.scheduledAt)}.`
                    : "No one is waiting. Add a customer to start."}
                </p>
              )}
            </Card>

            <Card aria-labelledby="chairs-title" className="flex flex-col">
              <h2 id="chairs-title" className="mb-3 text-body-medium text-text-secondary">Serving</h2>
              <ul className="grid flex-1 grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-2">
                {view.chairs.map((chair) => (
                  <ChairCard
                    key={chair.number}
                    chair={chair}
                    view={view}
                    dragged={dragged}
                    busy={!!chair.customer && pending === chair.customer.id}
                    onFinish={(p) => act(p, { action: "finish" }, `${p.token} finished`)}
                    onLength={(person) => setDialog({ kind: "length", person })}
                    onNoShow={(person) => setDialog({ kind: "no_show", person })}
                  />
                ))}
              </ul>
            </Card>
          </div>

          <div className="lg:hidden">
            <AddCustomer view={view} onAdd={(body) => send("/api/customers", body, replace)} />
          </div>

          <Card aria-labelledby="queue-title" className="px-0 pb-1 sm:px-0 sm:pb-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 pb-2 sm:px-5">
              <h2 id="queue-title" className="font-display text-title-2-semibold">Queue</h2>
              <p className="text-body-regular text-text-secondary">
                <Flow value={waiting} suffix=" here" />{view.queue.length > waiting ? `, ${view.queue.length - waiting} still to come` : ""}
              </p>
            </div>
            {view.queue.length ? (
              <ol>
                <AnimatePresence initial={false}>
                  {view.queue.map((row) => (
                    <QueueRow
                      key={row.id}
                      row={row}
                      usual={view.settings.minutesPerCustomer}
                      busy={pending === row.id}
                      onArrived={() => arrive(row)}
                      onCall={() => callPerson(row)}
                      onTime={() => setDialog({ kind: "time", row })}
                      onLength={() => {
                        const holdsTime = row.presence === "here" || row.presence === "not_here";
                        setDialog({ kind: "length", person: { ...row, bookedAt: holdsTime ? row.scheduledAt : null } });
                      }}
                      onNoShow={() => setDialog({ kind: "no_show", person: row })}
                    />
                  ))}
                </AnimatePresence>
              </ol>
            ) : (
              <p className="px-5 py-10 text-center text-headline-regular text-text-secondary">No one is waiting. Add a customer to start.</p>
            )}
          </Card>
        </div>

        <aside className="max-lg:hidden">
          <div className="sticky top-21">
            <AddCustomer view={view} onAdd={(body) => send("/api/customers", body, replace)} />
          </div>
        </aside>
      </main>

      <DragDock row={dragged} view={view} />

      <DragOverlay dropAnimation={landed ? null : RETURN} zIndex={90}>
        {dragged ? (
          <motion.div
            initial={{ scale: 1 }}
            animate={{ scale: 1.03 }}
            className="flex w-max max-w-80 cursor-grabbing items-center gap-3 rounded-2xl bg-card/90 px-4 py-3 shadow-xl ring-1 ring-separator-border"
          >
            <span className="font-display text-title-2-bold tabular-nums">{dragged.token}</span>
            <span className="min-w-0">
              <span className="block truncate text-headline-medium">{dragged.name}</span>
              <TypeLabel type={dragged.type} scheduledAt={dragged.scheduledAt} />
            </span>
          </motion.div>
        ) : null}
      </DragOverlay>

      {dialog?.kind === "settings" ? (
        <SettingsDialog view={view} onClose={() => setDialog(null)} onSave={(body) => save("/api/settings", body, "Settings saved")} />
      ) : null}
      {dialog?.kind === "time" ? (
        <ChangeTimeDialog
          row={dialog.row}
          view={view}
          onClose={() => setDialog(null)}
          onSave={(at) => save(`/api/customers/${dialog.row.id}`, { action: "reschedule", scheduledAt: at }, `${dialog.row.token} moved to ${formatTime(at)}`)}
        />
      ) : null}
      {dialog?.kind === "length" ? (
        <LengthDialog
          person={dialog.person}
          view={view}
          onClose={() => setDialog(null)}
          onSave={(minutes) => save(
            `/api/customers/${dialog.person.id}`,
            { action: "length", minutes },
            `${dialog.person.token} set to ${minutes ?? view.settings.minutesPerCustomer} min`,
          )}
        />
      ) : null}
      {dialog?.kind === "out_of_turn" ? (
        <OutOfTurnDialog
          row={dialog.row}
          nextToken={view.next?.token ?? "Someone else"}
          onClose={() => setDialog(null)}
          onCall={(reason) => save(`/api/customers/${dialog.row.id}`, { action: "call", chair: dialog.chair, reason }, `${dialog.row.token} called`)}
        />
      ) : null}
      <AlertDialog
        isOpen={dialog?.kind === "no_show"}
        onOpenChange={(open) => !open && setDialog(null)}
        title={dialog?.kind === "no_show" ? `Mark ${label(dialog.person)} as a no-show?` : ""}
        description="They will leave the queue. This can't be undone."
        confirmLabel="Mark No-show"
        onConfirm={() => (dialog?.kind === "no_show" ? act(dialog.person, { action: "no_show" }, `${dialog.person.token} marked as a no-show`) : undefined)}
      />
    </DndContext>
  );
}

/* ------------------------------------------------------------------- chairs */

type DropData = { kind: "chair"; chair: number } | { kind: "arrived" } | { kind: "no_show" };

/** What a chair says while someone is being dragged. Null means it can take them. */
function chairRefusal(chair: Chair, dragged: StaffRow | null): string | null {
  if (chair.customer) return `Finish ${chair.customer.token} first`;
  if (dragged && (dragged.presence === "not_here" || dragged.presence === "overdue")) return "Mark Arrived first";
  return null;
}

function ChairCard({
  chair, view, dragged, busy, onFinish, onLength, onNoShow,
}: {
  chair: Chair;
  view: StaffView;
  dragged: StaffRow | null;
  busy: boolean;
  onFinish: (p: Person) => void;
  onLength: (p: LengthTarget) => void;
  onNoShow: (p: Person) => void;
}) {
  const refusal = chairRefusal(chair, dragged);
  const { setNodeRef, isOver } = useDroppable({
    id: `chair-${chair.number}`,
    data: { kind: "chair", chair: chair.number } satisfies DropData,
    disabled: !!refusal,
  });
  const c = chair.customer;

  // Someone who sits down while the page is open settles in. Nobody does on load.
  const [seen, setSeen] = useState(c?.id);
  const [arriving, setArriving] = useState(false);
  if (seen !== c?.id) {
    setSeen(c?.id);
    setArriving(true);
  }

  if (!c) {
    return (
      <li
        ref={setNodeRef}
        className={cx(
          "flex min-h-24 flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border-button-default px-4 text-center text-body-medium text-text-secondary",
          "transition-[background-color,border-color,scale] duration-200 ease-out",
          dragged && "items-start pt-4",
          dragged && !refusal && "border-accent-text text-accent-text",
          isOver && "scale-[1.02] bg-accent-soft",
        )}
      >
        <RiArmchairLine aria-hidden className="size-5 shrink-0" />
        <span>
          Chair {chair.number} is free
          <span className="block text-body-regular">{dragged ? (refusal ?? `Drop to call ${dragged.token}`) : "Drag someone here to call them"}</span>
        </span>
      </li>
    );
  }

  return (
    <motion.li
      initial={arriving ? { opacity: 0, scale: 0.96 } : false}
      animate={{ opacity: dragged ? 0.6 : 1, scale: 1 }}
      className="flex flex-1 flex-col justify-center gap-3 rounded-2xl bg-background-secondary-default p-4"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-display text-title-1-bold tabular-nums">{c.token}</p>
          <p className="truncate text-headline-medium">{c.name}</p>
          <p className="text-body-regular text-text-secondary">
            Chair {chair.number}{c.outOfTurnReason ? ` · Out of turn: ${c.outOfTurnReason}` : ""}
          </p>
        </div>
        <RowMenu name={label(c)}>
          {(close) => (
            <>
              <MenuItem icon={RiHourglassLine} onSelect={() => (close(), onLength({ ...c, bookedAt: null }))}>Change Length</MenuItem>
              <MenuItem icon={RiUserUnfollowLine} onSelect={() => (close(), onNoShow(c))}>Mark No-show</MenuItem>
            </>
          )}
        </RowMenu>
      </div>
      <TimeSpent calledAt={c.calledAt} arrivedAt={c.arrivedAt} serverNow={view.now} expected={c.minutes} usual={c.minutes === view.settings.minutesPerCustomer} />
      <Button variant="secondary" leadingIcon={RiCheckLine} aria-busy={busy} aria-label={`Finish ${label(c)}`} onClick={() => onFinish(c)}>
        Finish
      </Button>
    </motion.li>
  );
}

/** Ticks on its own, so the rest of the page does not redraw every second. */
function TimeSpent({ calledAt, arrivedAt, serverNow, expected, usual }: { calledAt: number; arrivedAt: number; serverNow: number; expected: number; usual: boolean }) {
  const seconds = useSecondsSince(calledAt, serverNow);
  const visit = Math.max(0, Math.floor((calledAt - arrivedAt) / 60_000 + seconds / 60));
  const share = Math.min(1, seconds / (expected * 60));
  const over = share >= 1;
  return (
    <div>
      <dl className="flex items-end justify-between gap-3">
        <div>
          <dt className="text-body-regular text-text-secondary">In the chair</dt>
          <dd><Timer seconds={seconds} className="text-title-1-semibold" /></dd>
        </div>
        <div className="text-end">
          <dt className="text-body-regular text-text-secondary">Since arriving</dt>
          <dd><Flow value={visit} suffix=" min" className="text-headline-semibold tabular-nums" /></dd>
        </div>
      </dl>
      <div aria-hidden className="mt-1 h-1.5 overflow-hidden rounded-full bg-background-quaternary-default">
        {/* Time passes evenly, so the bar moves evenly. */}
        <div className="h-full origin-left rounded-full bg-text-secondary transition-transform duration-1000 ease-linear motion-reduce:transition-none" style={{ transform: `scaleX(${share})` }} />
      </div>
      <p className="mt-1.5 text-body-regular text-text-secondary">
        {over ? `Running over the ${usual ? "usual" : "planned"} ${expected} min` : `${usual ? "Usually" : "Planned"} ${expected} min`}
      </p>
    </div>
  );
}

/* -------------------------------------------------------------- queue rows */

const noDrag = {
  onMouseDown: (e: SyntheticEvent) => e.stopPropagation(),
  onTouchStart: (e: SyntheticEvent) => e.stopPropagation(),
};

function QueueRow({
  row, usual, busy, onArrived, onCall, onTime, onLength, onNoShow,
}: {
  row: StaffRow;
  /** The usual visit length. Only a different one is worth showing. */
  usual: number;
  busy: boolean;
  onArrived: () => void;
  onCall: () => void;
  onTime: () => void;
  onLength: () => void;
  onNoShow: () => void;
}) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: row.id });
  const away = row.presence === "not_here" || row.presence === "overdue";
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: isDragging ? 0.35 : 1 }}
      exit={{ opacity: 0 }}
      ref={setNodeRef}
      {...listeners}
      data-token={row.token}
      className={cx(
        "grid cursor-grab items-center gap-x-3 gap-y-1 px-4 py-3 select-none [-webkit-touch-callout:none] sm:px-5 lg:max-xl:gap-x-2 lg:max-xl:px-4 lg:max-xl:grid-cols-[1.25rem_4.25rem_minmax(0,1fr)_8.25rem_6rem_2.75rem]",
        "grid-cols-[1.75rem_auto_minmax(0,1fr)_auto] sm:grid-cols-[1.75rem_4.5rem_minmax(0,1fr)_8.5rem_6.25rem_2.75rem]",
        "not-last:border-b not-last:border-separator-border [@media(hover:hover)]:hover:bg-background-primary-hover",
      )}
    >
      <span className="text-headline-medium text-text-secondary tabular-nums">
        {row.position ?? <><span aria-hidden>–</span><span className="sr-only">No position</span></>}
      </span>
      <span className="font-display text-title-2-bold tabular-nums">{row.token}</span>
      <span className={cx("min-w-0 max-sm:col-start-2 max-sm:row-start-2", away ? "max-sm:col-span-2" : "max-sm:col-span-3")}>
        <span className="block truncate text-headline-medium">{row.name}</span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <TypeLabel type={row.type} scheduledAt={row.scheduledAt} />
          {row.minutes === usual ? null : <span className="text-body-regular text-text-secondary">{row.minutes} min visit</span>}
          <PresenceChip presence={row.presence} />
        </span>
      </span>
      <span className="text-headline-semibold tabular-nums max-sm:col-start-3 max-sm:row-start-1 sm:text-right sm:whitespace-nowrap">
        {row.wait ? <WaitTime wait={row.wait} /> : <span className="text-body-regular text-text-secondary">No estimate</span>}
      </span>
      {/* Pressing a control must never start a drag. */}
      {away ? (
        <span {...noDrag} className="justify-self-end max-sm:col-start-4 max-sm:row-start-2 sm:col-start-5">
          <Button variant="secondary" aria-busy={busy} aria-label={`Mark ${label(row)} as arrived`} onClick={onArrived}>Arrived</Button>
        </span>
      ) : null}
      <span {...noDrag} className="justify-self-end max-sm:col-start-4 max-sm:row-start-1 sm:col-start-6">
        <RowMenu name={label(row)}>
          {(close) => (
            <>
              {away ? null : <MenuItem icon={RiMegaphoneLine} onSelect={() => (close(), onCall())}>Call Now</MenuItem>}
              {row.type === "appointment" ? <MenuItem icon={RiTimeLine} onSelect={() => (close(), onTime())}>Change Time</MenuItem> : null}
              <MenuItem icon={RiHourglassLine} onSelect={() => (close(), onLength())}>Change Length</MenuItem>
              <MenuItem icon={RiUserUnfollowLine} onSelect={() => (close(), onNoShow())}>Mark No-show</MenuItem>
            </>
          )}
        </RowMenu>
      </span>
    </motion.li>
  );
}

function RowMenu({ name, children }: { name: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Dropdown isOpen={open} onOpenChange={setOpen}>
      <DropdownTrigger aria-label={`More for ${name}`} className="flex size-11 shrink-0 items-center justify-center rounded-full text-foreground-icon-secondary transition-[background-color,scale] duration-150 ease-out active:scale-[0.97] [@media(hover:hover)]:hover:bg-background-tertiary-default">
        <RiMoreLine aria-hidden className="size-5" />
      </DropdownTrigger>
      <DropdownPopover aria-label={`Actions for ${name}`} placement="bottom end" className="w-56 data-[placement=bottom]:origin-top-right">
        {children(() => setOpen(false))}
      </DropdownPopover>
    </Dropdown>
  );
}

function MenuItem({ icon: Icon, onSelect, children }: { icon: ComponentType<{ className?: string }>; onSelect: () => void; children: ReactNode }) {
  return (
    <DropdownItem onSelect={onSelect} className="min-h-11 px-3 text-body-medium focus-visible:ring-2 focus-visible:ring-border-focus-ring">
      <Icon className="size-5 text-foreground-icon-secondary" />
      {children}
    </DropdownItem>
  );
}

/* --------------------------------------------------------------- drag dock */

/** Targets that appear within reach while someone is being dragged. */
function DragDock({ row, view }: { row: StaffRow | null; view: StaffView }) {
  const away = row?.presence === "not_here" || row?.presence === "overdue";
  return (
    <AnimatePresence>
      {row ? (
        <motion.div
          aria-hidden
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-x-0 bottom-0 z-80 flex justify-center gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          {away ? (
            <DockTarget id="dock-arrived" data={{ kind: "arrived" }} icon={RiMapPinUserLine}>Arrived</DockTarget>
          ) : (
            view.chairs.filter((c) => !c.customer).map((c) => (
              <DockTarget key={c.number} id={`dock-chair-${c.number}`} data={{ kind: "chair", chair: c.number }} icon={RiArmchairLine} className="lg:hidden">
                Call to chair {c.number}
              </DockTarget>
            ))
          )}
          <DockTarget id="dock-no-show" data={{ kind: "no_show" }} icon={RiUserUnfollowLine}>No-show</DockTarget>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function DockTarget({ id, data, icon: Icon, className, children }: { id: string; data: DropData; icon: ComponentType<{ className?: string }>; className?: string; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id, data });
  return (
    <div
      ref={setNodeRef}
      data-drop={id}
      className={cx(
        "flex min-h-20 max-w-48 flex-1 flex-col items-center justify-center gap-1 rounded-card bg-card px-3 text-center text-body-medium shadow-lg ring-2 ring-separator-border transition-[background-color,box-shadow,scale] duration-200 ease-out",
        isOver && "scale-105 bg-accent-soft text-accent-text ring-accent-text",
        className,
      )}
    >
      <Icon className="size-6" />
      {children}
    </div>
  );
}
