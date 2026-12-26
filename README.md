<p align="center">
  <img src="app/icon.svg" width="72" alt="Tulip &amp; Comb logo">
</p>

<h1 align="center">Tulip &amp; Comb</h1>

<p align="center">
  <b>One fair queue for walk-ins and appointments.</b><br>
  Staff always know who is next. Customers always know how long is left.
</p>

![The waiting screen on a salon TV, with a customer following their own place on a phone](docs/images/hero.png)

**In this tour**

- [Why it exists](#why-it-exists)
- [The rule](#the-rule)
- [The staff page](#the-staff-page): [who is next](#who-is-next-and-why) · [the chair](#the-chair) · [the queue list](#the-queue-list) · [adding someone](#adding-someone) · [visit length](#visit-length) · [double-booking warnings](#double-booking-warnings) · [drag and drop](#drag-and-drop) · [changing a time](#changing-a-time) · [calling early](#calling-someone-early) · [no-shows](#no-shows) · [settings](#settings)
- [The waiting screen](#the-waiting-screen): [following your place](#following-your-own-place) · [the moving strip](#the-moving-strip) · [one screen](#always-one-screen)
- [How waiting times work](#how-waiting-times-work)
- [When things go wrong](#when-things-go-wrong)
- [Comfort and access](#comfort-and-access)
- [Good to know](#good-to-know) and [try it](#try-it)

## Why it exists

A salon has two kinds of customers: people who booked, and people who walk in. Put them in two lists and someone always feels skipped. "I was here first." "But I had a booking."

Tulip & Comb puts everyone in **one line with one clear rule**, and shows that line to everyone.

| | Before | With Tulip & Comb |
|---|---|---|
| **Staff** | Work out who is next, and defend it | See one name, with the reason beside it |
| **Walk-ins** | Watch bookings go ahead, with no end in sight | Go next after two bookings in a row |
| **Booked customers** | Hope someone noticed they arrived | Go first once their time comes |
| **Everyone** | "How much longer?" | A live waiting time on the TV and on their phone |

## The rule

1. **Booked customers go first** once their time has come and they are here.
2. Otherwise, **the walk-in who has waited longest** goes.
3. **After two bookings in a row**, a waiting walk-in goes next.
4. If no one else is waiting, someone who **came early for a booking** can go early.

| What happens | What the app does |
|---|---|
| A booked customer is up to 10 minutes late | They keep their booking |
| They are more than 10 minutes late | They join the walk-in line from when they arrive |
| Their time has come, but they are not here | They can't be called, and nobody is held up |
| A chair is free just before a booking | A walk-in can still be called, so the booking may start a little late |

## The staff page

Everything for running the day is on one page: who is next, who is in the chair, who is waiting, and a form to add someone.

![The staff page: the next person, the chair, the queue and the form to add a customer](docs/images/staff.png)

### Who is next, and why

The first card shows one person and one button. It also says **why** it is their turn, in words staff can repeat to a customer.

![The four reasons the app gives: a booking is due, two bookings went first, waiting longest, or early with no one else waiting](docs/images/reasons.png)

The card also shows when they can start and how long they have waited so far. While every chair is busy, the button says who to finish first. Finish that customer, and the next one is ready to call:

<img src="docs/images/call-next.png" width="850" alt="Animation: finishing one customer, then calling the next">

### The chair

Each chair has its own card, with a running timer whose digits roll smoothly.

![Three chair cards: free, running over, and called out of turn](docs/images/chairs.png)

- **In the chair** counts from the moment they were called.
- **Since arriving** is their whole time in the salon, including the wait.
- **The bar** fills towards the time planned for that person. After that, the card says the visit is running over.
- **Out of turn** appears with the reason when someone was called early.
- **Finish** frees the chair. Staff always press it themselves, because the app can't know when a haircut is done.

<img src="docs/images/timer.png" width="420" alt="Animation: the chair timer counting up">

**More than one person serving?** Work with up to six chairs. Each gets its own card and timer.

![The staff page with three chairs in use](docs/images/busy-staff.png)

### The queue list

Everyone is listed in the order they will be called, with their token, name, type, booking time, status and expected wait. Tokens start with **W** for walk-ins and **A** for appointments.

![The queue list with every status showing](docs/images/statuses.png)

| Status | Meaning |
|---|---|
| **Here** | In the salon and ready to be called |
| **Not here yet** | Booked, and still expected. Press **Arrived** when they come in |
| **Late, in walk-in line** | Came more than 10 minutes late, so they wait with the walk-ins |
| **Late, not here** | More than 10 minutes past their time. No estimate, and no effect on other people's waits |

The **⋯** menu on each row shows only what is possible for that person. Someone who has not arrived can't be called, so **Call Now** is missing. Walk-ins have no booking, so they have no **Change Time**. Everyone has **Change Length**.

![The menu for someone who is here, and for someone who has not arrived](docs/images/menus.png)

### Adding someone

Choose **Walk-in** or **Appointment**, type a name, and press **Add to Queue**. The app gives them the next token. If the visit will be shorter or longer than usual, slide the [visit length](#visit-length) too.

![Adding a walk-in and adding an appointment](docs/images/add-types.png)

- **Walk-in:** shows the wait if they join now, so staff can tell them before they decide to stay.
- **Appointment:** shows a time ruler. Slide it with a finger or a mouse, press − and + for 5 minutes at a time, or use the keyboard. The time rolls to its new value as you go. Bookings can be up to 12 hours ahead.

If the name is missing, the form says so right where it is needed:

<img src="docs/images/add-error.png" width="424" alt="The form with a red name box and the message: Enter the customer's name">

### Visit length

A trim and a full colour don't take the same time. **Visit length** starts at the usual time from Settings, so for most people staff can leave it alone. For the others, slide it to anything from 5 minutes to 3 hours. Small bars mark every 10 minutes, and taller ones mark the hours.

![Choosing 60 minutes when adding someone, and changing Tanvir's visit to 60 minutes later](docs/images/visit-length.png)

Plans change, and a trim can turn into a colour. Choose **Change Length** from the **⋯** menu at any time, even when the person is already in the chair.

Here Tanvir (W-04) needs 60 minutes instead of the usual 15. Their row says so, and everyone behind them gets a longer wait. Sadia (A-03) goes from 45–70 minutes to 90–120:

![The queue with "60 min visit" on Tanvir's row and longer waits below it](docs/images/length-queue.png)

The chair follows it as well. This visit is planned for 45 minutes, so 19 minutes in, it is not running over:

<img src="docs/images/length-chair.png" width="428" alt="A chair card, 19 minutes in, with the note: Planned 45 min">

| Where | What the visit length changes |
|---|---|
| **Waiting times** | Each person's own length is added up, on the staff page and the waiting screen |
| **The chair** | When the bar is full, and when the visit is running over |
| **Double-booking warnings** | How long each booking keeps a chair busy |
| **The order** | Nothing. A short visit never jumps ahead of a long one |

If the usual time changes in Settings, everyone without their own length follows it. A length that staff chose stays as it is.

### Double-booking warnings

The ruler starts at the first time with room, about half an hour from now. The bars are other bookings, each as long as the visit and marked with its token, so staff can see who is booked when. The pink band is the new one. As you slide, the app checks for overlaps and tells you straight away if someone may have to wait.

![Four states of the form: there is room, overlapping a booking, the same time with one chair, and the same time with two chairs](docs/images/booking-warning.png)

| The time you pick | What you see |
|---|---|
| **1. Has room** | The usual hint |
| **2. Overlaps another booking**, and no chair is free | A yellow warning: "Overlaps with A-03 at 5:25 PM. Someone may have to wait." |
| **3. Is the same as another booking**, and no chair is free | A yellow warning: "A-03 is also booked at this time. Someone may have to wait." |
| **4. Is the same as another booking**, with a chair for each | A plain note: "A-03 is also booked at this time. There are enough chairs." |

**An example.** One person is serving, and A-03 is booked for 5:25 for 15 minutes. For another 15-minute visit, any time from 5:15 to 5:35 shows a warning. 5:10 and 5:40 are fine, because the two visits no longer overlap. A 60-minute visit is different: it has to start by 4:25, or it runs into A-03.

- **It uses real visit lengths**, both for the new booking and for the ones already there.
- **It counts your chairs.** More people serving means more bookings can share a time.
- **It warns, but never blocks.** Staff may have a good reason, so they can always go ahead.
- **It works when changing a time or a length too**, and never warns someone about their own booking.
- **It ignores bookings that have lost their place**, when the customer is more than 10 minutes late.
- **It compares bookings only.** Walk-ins already waiting are not counted, so a booking can still start a little late on a busy day.

### Drag and drop

Pick up a row and the places you can drop it light up.

| Drop on | What happens |
|---|---|
| A free chair | Calls that person to that chair |
| **Arrived** | Marks a booked customer as here |
| **No-show** | Asks first, then removes them |

![Dragging Karim's row onto the free chair](docs/images/drag.png)

![Dragging Sadia, who has just come in, onto Arrived](docs/images/drag-arrived.png)

On a phone or tablet, press and hold a row to pick it up, so normal scrolling still works. Prefer tapping? Everything you can drag also has a button or a menu item.

Rows can't be dragged up or down the list. That would quietly break the fair order.

### Changing a time

Choose **Change Time** from the menu. It uses the same ruler and the same [double-booking warnings](#double-booking-warnings), and the queue and every wait update as soon as you save.

<img src="docs/images/change-time.png" width="536" alt="Changing the time of Sadia's appointment">

If two people end up with the same time, whoever arrived first goes first.

### Calling someone early

Sometimes the order has to change. Choose **Call Now**, or drag the person to a free chair. If it is not their turn, the app says who is next and asks for a reason. The reason is saved and shown on the chair.

<img src="docs/images/call-early.png" width="536" alt="Calling W-05 out of turn, with five reasons to choose from">

### No-shows

Marking a no-show removes the person for good, so the app asks first.

<img src="docs/images/no-show.png" width="456" alt="A question before marking Sadia as a no-show">

### Settings

<img src="docs/images/settings.png" width="536" alt="Settings: people serving, usual minutes per customer, and bookings in a row before a walk-in goes">

| Setting | Choices | Starts at | What it changes |
|---|---|---|---|
| **People serving** | 1 to 6 | 1 | The number of chairs, and how fast the queue moves |
| **Usual minutes per customer** | 5 to 90, in steps of 5 | 15 | The visit length for everyone who doesn't have [their own](#visit-length) |
| **Bookings in a row before a walk-in goes** | 1 to 4 | 2 | How often walk-ins get a turn on a day full of bookings |

## The waiting screen

Put it on a TV, or let customers open it on their phone. It shows who is being served, who is waiting, each person's place and their expected wait. It shows **tokens only, never names**.

### Following your own place

Tap your token to keep it at the top. Your token is saved in the link, so it is still there after a refresh. The card changes with you:

![The five things your own card can say: waiting, next, called, booking missed, and finished or unknown](docs/images/your-place.png)

![Four phones: the queue, a pinned token, "It's your turn", and the staff page](docs/images/phones.png)

### The moving strip

A thin strip above the list says who should get ready and explains the rule in plain words. If you change the rule in Settings, the strip changes too. Tap it to stop it.

<img src="docs/images/moving-strip.png" width="604" alt="Animation: the moving strip above the waiting list">

### Always one screen

The page fits its screen exactly, from a small phone to a large TV, so nobody has to scroll. On a busy day the list splits into pages. A big screen turns them by itself every 8 seconds, and arrows let you turn them yourself.

![A busy day on the TV: three chairs and thirteen people waiting](docs/images/busy.png)

## How waiting times work

The app plays the queue forward with the same rule that picks the next person. That is why the order and the times always agree.

- **A range, not a promise.** You see "20–30 min", because nobody knows exactly how long a haircut takes.
- **Longer waits get wider ranges**, because small delays add up.
- **Every visit counts at its own length.** Someone behind a 60-minute colour waits longer than someone behind a trim.
- **Running over is included.** If a visit goes past its planned time, the app expects 5 more minutes.
- **More chairs, shorter waits.** Every time adjusts to the number of people serving.
- **Close to your turn**, it says "Under 5 min", then "Any moment".

Both pages update every 5 seconds, so nobody needs to refresh.

## When things go wrong

**Two people at the desk press Call at once.** Only one goes through. The other sees this, and nobody is called twice:

<img src="docs/images/changed.png" width="450" alt="A message: The queue changed. Check who is next.">

**The internet drops.** The page says so and shows when it was last updated. Old times are never shown as if they were live.

![The waiting screen with a yellow message: No connection. Last updated 4:41 PM](docs/images/offline.png)

**The salon is empty.** Both pages say so plainly, and the staff page says what to do next.

![The staff page with no customers](docs/images/empty-staff.png)

![The waiting screen with no customers](docs/images/empty-queue.png)

## Comfort and access

- **Easy on the eyes.** Warm off-white and soft charcoal, instead of harsh white and black.
- **Two typefaces, two jobs.** Instrument Sans, crisp and solid, for the salon's name, headings and tokens. Figtree, open and easy to read, for everything you read or press.
- **Works without a mouse.** Everything can be done with a keyboard.
- **Large, round buttons**, with strong contrast and labels for screen readers.
- **Less motion** for people who have asked their device for it.
- **A quiet signature.** The logo makes a quarter turn each time someone new is called.

## Good to know

This is a demo, and every name in it is made up. Before using it in a real salon:

- **Add a login.** Anyone with the link can open the staff page.
- **Turn off the sample data.** After 3 hours with no staff activity, the next visit starts a fresh sample queue. A sample nobody has changed refreshes after 15 minutes.
- **Visit lengths are a guess.** Staff choose them. The app has no list of services, and doesn't learn from past visits.
- **No text messages.** Customers follow the TV or the page on their phone.

## Try it

| Page | What it is for |
|---|---|
| `/staff` | Running the queue |
| `/queue` | The waiting screen |
| `/queue?token=W-04` | Following one token |

**A two-minute tour:** open `/queue` in one window and `/staff` in another. On the staff page, press **Finish**, then **Call**, and watch the waiting screen follow. Then add a walk-in with a long visit, slide a time for an appointment, and drag someone to the chair.

To set it up, test it or see how it works inside, read the [technical notes](docs/TECHNICAL.md).
