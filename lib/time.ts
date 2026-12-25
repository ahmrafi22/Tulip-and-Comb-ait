/** Vercel's servers use UTC, so the salon's time zone is always set by name. */
export const TIME_ZONE = "Asia/Dhaka";

const clock = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, hour: "numeric", minute: "2-digit" });
const day = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE });

/** "3:05 PM". Some engines put a narrow space before PM; keep it uniform. */
export const formatTime = (ms: number) => clock.format(ms).replace(/\s/g, " ");
export const isSameDay = (a: number, b: number) => day.format(a) === day.format(b);
