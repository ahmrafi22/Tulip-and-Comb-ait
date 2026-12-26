<p align="center">
  <img src="app/icon.svg" width="72" alt="Tulip &amp; Comb logo">
</p>

<h1 align="center">Tulip &amp; Comb</h1>

<p align="center">
  <b>One fair queue for walk-ins and appointments.</b><br>
  Staff always know who is next. Customers always know how long is left.
</p>

<p align="center">
  <a href="https://tc-ait.vercel.app/staff"><b>Staff page</b></a> ·
  <a href="https://tc-ait.vercel.app/queue"><b>Customer page</b></a> ·
  <a href="docs/TECHNICAL.md"><b>Technical notes</b></a>
</p>

![The waiting screen on a salon TV, with a customer following their own place on a phone](docs/images/hero.png)

## What it does

| The brief asks for | In the app |
|---|---|
| Add walk-ins and appointments | One form on the staff page |
| See names, tokens and booking types | The queue list |
| Identify and call the next customer | One Call button, with the reason |
| See waiting times | On both pages, for everyone waiting |
| Let customers see their place, without a login | The customer page, on a TV or phone |

## Queue logic

The brief asks for two things that can conflict: serve people **in order**, and serve appointments **at their times**. One rule settles it:

1. **Booked customers go first** once their time has come and they are here.
2. Otherwise, **the walk-in who has waited longest** goes.
3. **After two bookings in a row**, a waiting walk-in goes next.
4. If no one else is waiting, someone who **came early for a booking** can go.

**Late customers.** Up to 10 minutes late, they keep their booking. After that, they join the walk-in line from when they arrive.

**The trade-off.** A chair is never held empty for a booking, so a 3:00 booking can start late if a walk-in was called at 2:55. In return, no chair is wasted and walk-ins keep moving.

## The staff page

See who is next, who is in the chair and who is waiting, and add new customers.

![The staff page: the next person, the chair, the queue and the form to add a customer](docs/images/staff.png)

- **A reason for every call.** The app says why it is someone's turn, in words staff can repeat.
- **Walk-in or appointment.** Type a name, and the app gives the next token: **W** for walk-ins, **A** for appointments.
- **Visit length.** Choose 5 minutes to 3 hours for each person. Every wait updates.
- **Double-booking warning.** The app warns when bookings overlap, but never blocks staff.
- **Calling out of turn.** Staff can do it, but they must choose a reason.
- **Drag and drop.** Drag a person to a chair, to Arrived or to No-show. Buttons do the same.
- **Settings.** Set 1 to 6 people serving, the usual visit length, and how many bookings go before a walk-in.

![Adding a walk-in and adding an appointment](docs/images/add-types.png)

Finish one customer, then call the next:

<img src="docs/images/call-next.png" width="850" alt="Animation: finishing one customer, then calling the next">

## The customer page

Put it on a TV or open it on a phone. It shows **tokens only, never names**. Tap a token to follow it.

![Four phones: the queue, a pinned token, "It's your turn", and the staff page](docs/images/phones.png)

## Waiting-time calculation

The app plays the queue forward with the same rule, so the order and the times always agree.

1. Start with the time left for the person in the chair. If they are running over, count 5 more minutes.
2. Add the visit length of each person who goes first. It is 15 minutes unless staff choose another.
3. Show a range from 90% to 120% of the total, rounded outward to 5 minutes.

**Example:** W-03 has 10 minutes left and A-01 is next, so A-02 waits 10 + 15 = 25 minutes. The app shows **20–30 min**.

## Design decisions

| Decision | Why | Cost |
|---|---|---|
| Rows can't be dragged up or down | It would break the fair order | Staff must give a reason to skip |
| Tokens on the customer page, not names | Privacy on a public screen | People must know their token |
| Staff press Finish | The app can't see a visit end | Forgetting it makes waits wrong |
| Bookings can share a time | Salons with two chairs need this | One may wait, so staff are warned |

## Assumptions

- The business is a salon. A clinic would also need rules for urgent patients.
- One person serves, a visit takes 15 minutes, and a walk-in goes after two bookings. Settings can change all three.
- Staff add every customer and mark who has arrived.

## Tech stack

[![TypeScript, React, Next.js, Tailwind CSS, PostgreSQL and Vercel](https://skillicons.dev/icons?i=ts,react,nextjs,tailwind,postgres,vercel)](https://skillicons.dev)

| Part | Tools |
|---|---|
| App and API | Next.js, React, TypeScript |
| Design | Tailwind CSS, BoardUI, Motion, NumberFlow |
| Database | PostgreSQL on Neon |
| Tests | Node test runner, Playwright, axe |
| Hosting | Vercel |

**Saving is safe.** If two staff press Call at the same moment, one succeeds and the other is told that the queue changed. Both pages update every 5 seconds.

**Tested.** All 72 automated tests pass: 36 for the rule, waits and saving, and 36 in a Chromium browser, from small phone to TV size.

## More pictures

<details>
<summary><b>Show more of the app</b></summary>

**Why each person is next**

![The four reasons the app gives: a booking is due, two bookings went first, waiting longest, or early with no one else waiting](docs/images/reasons.png)

**Every status in the queue**

![The queue list with every status showing](docs/images/statuses.png)

**Choosing a visit length**

![Choosing 60 minutes when adding someone, and changing Tanvir's visit to 60 minutes later](docs/images/visit-length.png)

**Double-booking warnings**

![Four states of the form: there is room, overlapping a booking, the same time with one chair, and the same time with two chairs](docs/images/booking-warning.png)

**Dragging someone to a free chair**

![Dragging Karim's row onto the free chair](docs/images/drag.png)

**Calling out of turn**

<img src="docs/images/call-early.png" width="536" alt="Calling W-05 out of turn, with five reasons to choose from">

**Following a token**

![The five things a customer's own card can say: waiting, next, called, booking missed, and finished or unknown](docs/images/your-place.png)

**Three chairs on a busy day**

![The staff page with three chairs in use](docs/images/busy-staff.png)

**The chair timer and the moving strip**

<img src="docs/images/timer.png" width="420" alt="Animation: the chair timer counting up">

<img src="docs/images/moving-strip.png" width="604" alt="Animation: the moving strip above the waiting list">

**When the internet drops**

![The waiting screen with a yellow message: No connection. Last updated 4:41 PM](docs/images/offline.png)

</details>

## Good to know

This is a demo, and every name in it is made up. There is no login, so anyone with the link can open the staff page. A real salon would need one. It should also confirm how long each service takes, and whether two bookings before a walk-in is fair.

To run or test the app, see the [technical notes](docs/TECHNICAL.md).
