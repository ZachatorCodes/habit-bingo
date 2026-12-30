# M15: Today by urgency

Approved 2026-12-29. Part of the [M13 to M19 roadmap](2026-12-29-roadmap-design.md).
Replaces the Today sections in §4.5 of the [v2 design](2026-10-09-habit-bingo-v2-design.md), and part
of Heads up (§4.8).

## Why

Weekly habits give no warning as their deadline nears. A habit is "at risk" only once every
remaining day is needed, and never before its first full week is met. The page is also sorted by
kind of habit, so you have to scan it all to learn what matters today.

**Success:** an empty "Do today" means nothing slips if you stop now. Every weekly habit warns you
with a day to spare, starting in its first week.

**Not in M15:** card states, scoring, rewards and rankings; reminders outside the app (M18); pinning
habits or morning and evening tags (both add chores); new colors or a new row look. No database change.

## Approaches

| Approach                           | Trade-off                                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------------------------- |
| **A. Sort by urgency (chosen)**    | Read from the top and stop. A weekly habit moves between sections during the week           |
| B. Keep the sections, add warnings | Habits stay put, but "All done" can show while a habit further down needs you               |
| C. Only improve Heads up           | Smallest, but it holds three items, so warnings get cut off, and it repeats habits below it |

The owner chose A, one spare day as the warning, and moving lost habits to "More you can do".

## The page

```
Good evening, Sam
2 things to do today
[ Today ] [ Yesterday ] [ Wed ] [ Tue ]

Do today
  Drink water      5/8 today
  Meditate         2 more by Sunday, do it today
Due soon
  Go biking        1 more by Sunday, 1 day to spare
> More you can do (4)
> Done (3)
> Log a slip (2)
```

- Phone, tablet and computer keep the M14 layout: one list, with the card beside it from 1024px.
- **More you can do**, **Done** and **Log a slip** are folded and open on a tap, also without
  JavaScript. They stay open while you log inside them. An empty section is not shown.
- **Nothing left in Do today:** "You're done for today", then Due soon if it has anything. The line
  under the greeting says the same.
- **Nothing in Do today or Due soon:** More you can do starts open, so a new card never looks empty.

## Spare days

For a habit you do (not a limit), over its current week or month:

- **Still needed** = the target, minus what is logged. A short week keeps its smaller target, as now.
- **Days that can still help** = the days after today, plus today if nothing is logged today.
- **Spare days** = days that can still help, minus what is still needed.

Each check-in still needed takes one day, also for habits counted in times, as the card's "at risk"
does. The day's first check-in uses up one
day and one need, so it does not change the spare days.

## Sections on today's view

The first line that fits decides:

| The habit                                                              | Section         |
| ---------------------------------------------------------------------- | --------------- |
| Is a limit                                                             | Log a slip      |
| Is weekly, in a short week that needs nothing                          | More you can do |
| Has met its day, week or month                                         | Done            |
| Is lost for the month                                                  | More you can do |
| Is daily                                                               | Do today        |
| Counts days, and too few days are left                                 | More you can do |
| Has no spare day, and nothing is logged today                          | Do today        |
| Counts times, and needs more check-ins than there are days after today | Do today        |
| Has at most one spare day                                              | Due soon        |
| Is monthly, in the last 7 days of the month                            | Due soon        |
| Anything else                                                          | More you can do |

"Too few days are left" means the spare days are below zero: doing it today cannot save the week. The
square can still be saved by logging a missed day, which Heads up says.

**Examples,** week ending Sunday, 3 days a week:

| Day      | Logged this week | Today logged? | Spare | Section                           |
| -------- | ---------------- | ------------- | ----- | --------------------------------- |
| Thursday | 1                | no            | 2     | More you can do                   |
| Friday   | 1                | no            | 1     | Due soon                          |
| Saturday | 1                | no            | 0     | Do today                          |
| Saturday | 2                | yes           | 0     | Due soon, "1 more tomorrow"       |
| Sunday   | 1                | no            | -1    | More you can do (cannot be saved) |
| Sunday   | 3                | yes           |       | Done                              |

**Order:** a habit that completes a bingo first, then fewest spare days (daily habits count as
zero), then card order. More you can do, Done and Log a slip keep card order after the bingo rule.

## Words on a row

| Case                                 | Text                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------- |
| Daily                                | "5/8 today", as now                                                                   |
| Do today                             | "2 more by Sunday, do it today"; on the last day "1 more today"                       |
| Due soon                             | "1 more by Sunday, 1 day to spare"                                                    |
| Due soon, no spare day, today logged | "2 more by Sunday, next one tomorrow"; if tomorrow is the last day, "1 more tomorrow" |
| Short week that needs nothing        | "Nothing needed this week"                                                            |
| More you can do, Done, Log a slip    | As now: "2 more · 4 days left", "3 of 3 this week"                                    |

Weeks name the weekday they end on. Months name the date: "2 more by October 31, 4 days to spare".

**Completes a bingo:** shown on a row when one more check-in finishes a line right now. Only monthly
goals count before the month ends, so only they can show it. A daily or weekly habit never does, since
its square still has to last until the month is over.

## Heads up

Heads up leaves out a habit's "at risk" line when the habit is already in Do today or Due soon. It
keeps everything the list does not say:

- a missed day that can still be logged, and last week still being short;
- a week that can only be saved by logging a missed day;
- a limit that is reached;
- one square from a bingo, rewards that are close, and building next month's card.

When one check-in completes the line, "1 square from a bingo" names the habit and opens it, since the
row may be folded away: "Go biking completes a bingo".

## Earlier days

Spare days only make sense today. On an earlier day, and on last month's card on the 1st to 3rd:

- **Not finished** (open): every habit still short for that day, its week or the month, lost ones
  included, because logging a missed day can win them back. Daily, then weekly, then monthly.
- **Done** and **Log a slip**, folded. If nothing is short: "All done on Sunday".
- The line under the greeting still talks about today, not the day being viewed.

## Moving between sections

- A row moves once the server has saved the check-in, as now.
- **Keyboard:** when the row moves away, focus goes to the main button of the next row in that
  section, else the previous one, else the section's heading or "You're done for today".
- **Screen readers** hear where it went: "Meditate moved to Done".
- A check-in that is refused puts the row back with its message, as now.

## The habit pop-up

Asked for by the owner on 2026-12-29. Tapping a habit on Today opens the same pop-up as tapping its
square on the card, and you stay on Today. Until now that happened only from 1024px; phones and tablets
left for the habit's own page.

- It works the same at every size: a sheet from the bottom on phones, a centered window on small
  tablets, a side panel from 768px, as on the card.
- It opens from a row's name, the board beside the list, and a Heads up line about one habit.
- The address stays on Today, so a refresh or a shared link never lands on the habit's page. Back,
  Escape, the close button and a tap outside all close it.
- It opens on the day being viewed: from yesterday's list, it logs yesterday.
- Closing it updates Today, and focus returns to the habit, wherever its row is now. If that section is
  folded, focus goes to the top of the list.
- Without JavaScript, or when opened in a new tab, the habit's own page opens as now.

## How it is built

- The spare-day rule, sections, order and words live in `src/lib/game` beside today's rules, with
  tests first and full coverage. The page only draws what it is given. M18's reminders reuse the rule.
- The habit pop-up's contents, the card and check-in saving do not change.
- §4.5 and §4.8 of the v2 design get a note pointing here.

## Tests

- **Rules:** every line of both tables, at its edges: weeks starting Sunday and Monday, weeks cut by
  the start or end of the month, the last day, times and days, targets above the days left.
- **Browser:** the full week in the example above using the test clock; first-week warning; a lost
  habit in More; Heads up not repeating a row; an earlier day; logging without JavaScript; focus after
  a row moves; the pop-up on a phone, tablet and computer; three screen sizes with no sideways scrolling.

## Calls made while writing this

These were not discussed. Each is easy to change now:

1. A week that can no longer be met is treated like a lost habit: it moves to More you can do.
2. "Completes a bingo" shows only when it is certain, so it will be rare.
3. More you can do opens by itself when nothing needs you today or soon.
4. Earlier days show one plain "Not finished" list.
5. Heads up names the habit that completes a bingo.
