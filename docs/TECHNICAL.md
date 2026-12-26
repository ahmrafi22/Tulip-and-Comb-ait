# Technical notes

How Tulip & Comb works inside, and how to run it. For a tour of the product, see the [README](../README.md).

One queue for salon walk-ins and appointments. Staff see who is next and why. Customers follow their token on a public screen.

- `/staff`: add, call, finish, reschedule and remove customers
- `/queue`: the public screen, tokens only (`/queue?token=W-04` pins one)

All sample customers are fictional.

## The queue rule

1. A booked customer goes first once their time has come and they are here.
2. Otherwise, the walk-in who has waited longest goes.
3. After two bookings in a row have gone ahead of a waiting walk-in, a walk-in goes next.
4. If nobody else is waiting, a booked customer who came early can go early.

| Situation | What happens |
|---|---|
| Up to 10 minutes late | Keeps booking priority |
| More than 10 minutes late | Joins the walk-in line from arrival |
| Due but not here | Cannot be called. Forecast after the next free chair |
| Booking called with no walk-in waiting | Resets the count of two |
| Staff need to break the order | Allowed, with a reason that is saved |

**The trade-off.** A chair is never held empty for a booking, so a 3:00 booking can start late if a walk-in was called at 2:55. Bookings can also wait one extra turn. In return, no chair sits idle and walk-ins cannot wait forever.

## The wait estimate

The app plays the queue forward with the same rule that picks the next person, so the order and the times agree. Someone running over is assumed to need 5 more minutes. Waits are shown as a range (90% to 120%, rounded to 5 minutes), because service times are guesses.

## Visit length

`customers.minutes` holds one person's visit length, from 5 to 180 minutes. Null means the usual time in Settings, so those people follow it when it changes. `visitMinutes` in `lib/queue.ts` picks between the two. The forecast, the chair timer and the double-booking warning all use it. It never affects who goes next.

Staff can change it until the visit is finished: `POST /api/customers/:id` with `{ "action": "length", "minutes": 60 }`, or `null` for the usual time. The public screen never receives it.

**Upgrading an older database:** run `npm run db:setup` before starting this version. It adds the column and keeps every row.

## The double-booking warning

`bookingClash` in `lib/queue.ts` compares a new visit, with its own length, with every booking it overlaps. If more visits would overlap than there are people serving, it warns. It never blocks, and the server accepts the booking either way. Walk-ins and bookings more than 10 minutes late are left out.

## Fonts

Instrument Sans (`font-display`) is for the salon's name, headings and tokens. Figtree (`font-sans`) is for everything else, including every running number. Both are open source and set up in `app/layout.tsx`. The build downloads them from Google Fonts, so building needs an internet connection. The app then serves them itself.

## Assumptions

- One person serves, a visit usually takes 15 minutes, and two bookings go in a row. All three can be changed in Settings, and any visit can have its own length.
- Staff add everyone and mark arrivals.
- After 3 hours with no staff activity, the next visit starts a new session with fresh sample data. An untouched sample refreshes after 15 minutes. This is for the demo only.

## Known limits

- No staff login: anyone with the link can use `/staff` and see its names. Use fictional names only.
- No undo. No-show asks first, and the Call button names the person.
- Visit lengths are chosen by staff. There is no list of services, and nothing is learned from past visits.

## Design

Rows can be dragged to a chair, to Arrived or to No-show. They cannot be dragged up or down the list, because that would quietly break the fairness rule. Everything dragging does is also in a button or menu.

Parts are from [BoardUI](https://www.boardui.com/) (MIT), adjusted for 44 px targets, larger text, stronger contrast and a plum accent. The [Apple Design Skill](https://github.com/dickwu/apple-design-skill), an independent project, guided the choices.

The app is light on every device: warm off-white paper and soft charcoal instead of pure white and black, which are tiring to look at all day.

A thin moving strip above the waiting list says who is next and explains the rule. Pressing it stops it, and with reduced motion it is still text.

The waiting page is always exactly one screen high, from a small phone to a TV. If more people are waiting than fit, the list has pages: a big screen turns them every 8 seconds, and anyone can use the arrows. It only scrolls if text is enlarged so much that it would otherwise be cut off.

Motion follows [Emil Kowalski's design skills](https://github.com/emilkowalski/skills): short, eased out, and only where it explains a change. Times and waits roll with [NumberFlow](https://number-flow.barvian.me/) (MIT). The logo makes a quarter turn when someone new is called. All of it goes still when the device asks for reduced motion.

## How it is built

Next.js and Postgres (Neon).

| File | What it holds |
|---|---|
| `lib/queue.ts` | The rule and the estimate |
| `lib/session.ts` | What staff can do |
| `lib/store.ts` | The database |
| `lib/views.ts` | What each screen receives |

Each save checks a version number in one database statement. If two people press Call together, one succeeds and the other is told the queue changed.

## Run it

```bash
npm install
cp .env.example .env.local   # then add your database address
npm run db:setup
npm run dev
```

## Test it

```bash
npm test
```

The database and browser tests delete data, so give them a throwaway database:

```bash
docker run -d --rm --name queue-test -e POSTGRES_PASSWORD=test -p 127.0.0.1:55432:5432 postgres:17-alpine
export TEST_DATABASE_URL=postgresql://postgres:test@127.0.0.1:55432/postgres
npm test
npm run build && npx playwright install chromium-headless-shell && npm run test:e2e
```

## Deploy to Vercel

Import the repository, add `DATABASE_URL` as an environment variable, and deploy. `vercel.json` runs the server in Singapore, next to the database.
