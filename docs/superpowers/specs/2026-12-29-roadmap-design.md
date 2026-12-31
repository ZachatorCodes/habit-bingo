# Roadmap: M13 to M19

Agreed 2026-12-29. M15 (Today) added the same day, moving the later milestones back by one. Continues the roadmap in the
[v2 design](2026-10-09-habit-bingo-v2-design.md) (§2), which stays the record for M0 to M10.

Each milestone gets its own short design and plan just before it is built. The details below are
the starting point for those designs, not final decisions.

## Why

The game is complete: cards, check-ins, recaps, groups and the feed all work. The next work makes it
cleaner and more playful, makes building a card quicker, and brings friends forward.

## Milestones

| #   | Milestone     | Delivers                                                                              |
| --- | ------------- | ------------------------------------------------------------------------------------- |
| M13 | Tidy up       | Private-habit fix in the feed, routine dependency updates, small security issues      |
| M14 | New look      | Visual direction, then navigation, Today, Card and Me on phone, tablet and computer   |
| M15 | Today         | Shows what needs you now, and warns before a weekly or monthly habit runs out of time |
| M16 | Card building | Swap squares, random habits, automatic targets, start from last month's card          |
| M17 | Profiles      | Custom profile pictures                                                               |
| M18 | Cheering      | Friends on Today                                                                      |
| M19 | Teaming up    | Monthly team goal, shared challenge, month wrap-up                                    |

The new look comes first among the features so later screens are not designed twice. The card builder
gets it in M16, and Groups in M18 and M19, because those screens change there anyway.

Today comes straight after the new look because people open it every day, and before Cheering adds
friends to the same page.

This project is the web app only. An iPhone app is a separate, later project (see below).

## Starting points

### M13 Tidy up

- Making a habit private also hides its name in feed posts made before the change.
- Merge the routine dependency updates (#137) once every suite passes.
- Security issues #94, #102 and #103.
- The privacy page mentions a Google Calendar connection that was never built. Remove it.

### M15 Today

**Problem:** weekly habits give no warning as their deadline nears. A habit is "at risk" only once every
remaining day is needed, and not at all until its first full week has been met.

- **Spare days:** the days left, counting today, minus the days still needed. This drives the page.
- **Do today:** unfinished daily habits, and anything with no spare day: "2 more by Sunday, do it today".
- **Due soon:** anything with one spare day, from a habit's first week: "1 more by Sunday, 1 day to spare".
  Monthly goals also move here for the last 7 days of the month.
- **More you can do:** everything else unfinished, folded.
- **Done:** finished monthly goals move here too. **Log a slip** folds into one button.
- Fewest spare days come first. A habit that would finish a line says "Completes a bingo".
- With nothing left in Do today: "You're done for today", then anything due soon.
- **Heads up** no longer repeats habits already in Do today or Due soon.
- Card states, scoring, rewards and rankings do not change.
- Considered and left out: pinning habits each morning, and morning or evening tags. Both add chores.

### M16 Card building

- **Layout:** tap two squares to swap them, or shuffle. The center stays fixed.
- **Random habits:** pick any must-haves, then fill the rest from the library, spread across
  categories. A library that is too small offers Quick start habits.
- **Targets:** monthly targets already shrink for a mid-month start. Drop the Targets step and show
  the results on the board, with an optional "Adjust".
- **Start from last month's card,** then swap habits out.
- Break up the card service (#106) as part of this work.

### M17 Profiles

- Pictures are shrunk to a small square and stored in the existing database. Icons stay the default.

### M18 Cheering

**Done 2026-12-30** with [friends on Today](2026-12-30-m18-friends-on-today-design.md): the friends active
most recently, who has logged today, and reactions. Someone who has not logged looks neutral, never behind.

**Nudges and reminders are saved for the iPhone app** (decided 2026-12-30). On the web, every iPhone user
would first have to add the app to the Home Screen, and reminders would need an hourly job and secret keys.
What was decided is under "Later: the iPhone app". Simplifying group scoring (#107) moves to M19.

### M19 Teaming up

Order agreed 2026-12-30: [team goal](2026-12-30-m19-team-goal-design.md), then the month wrap-up. The shared
challenge waits until we see whether anyone misses it.

- **Team goal:** a shared monthly total that everyone adds to, so a quiet friend never breaks it.
  Each habit counts once a day. Private habits count without being named.
- **Shared challenge:** the group picks one habit in the last week of the month, while next month's
  cards are being built. Adding it is each person's choice.
- **Month wrap-up:** what the group did together, one personal highlight each, and a card image to
  share. No ranked awards.

## Later: the iPhone app

Decided 2026-12-29: once the web app is done, the iPhone app is built natively in its own repository,
from a MacBook. Nothing in M13 to M19 waits for it or is shaped by it.

What that project should know:

- **Sharing data:** for iPhone and web players to share accounts, groups and cards, the iPhone app has
  to use this app's server and database. Pages here get their data from the server as they load, so
  there is no data service for another app to call yet. Adding one is a change to this repository,
  made when the iPhone project starts.
- **Game rules:** `src/lib/game` has no web or database code, and its tests describe every rule. They
  can serve as the specification for the iPhone version.
- **Reminders:** off until turned on. One time a day, in the person's own time zone. It speaks up only when
  something is still under Do today, and stays quiet otherwise. Private habits are counted, not named. The
  phone can schedule these itself.
- **Nudges:** anytime, to any friend, so getting one never means you are behind. One per friend per day,
  from a few encouraging preset messages, with no free text. A nudge says who it is from. Nudges and
  reminders can be turned off separately. Reactions do not send notifications.
- **App Store needs:** ways to report content and block people, a demo account for the reviewer, and
  privacy answers for the store listing. Account deletion already exists.

## Changes to the existing roadmap

- **M9 Feed:** closed; it is built.
- **M10 Calendar:** cut. Reminders, now planned for the iPhone app, meet the same need.
- **M11 Code quality:** #106 moves to M16, #107 to M19, and #94, #102 and #103 to M13. Close the rest
  (#104, #105, #108).
- **M12 Toolchain upgrade:** narrow to Vitest 5, and do it between feature milestones. TypeScript 7
  waits for typescript-eslint support. `@types/node` stays on the Node version the app runs.

The GitHub issues have not been moved, edited or closed yet.

## Not doing

- An iPhone app in this repository, or wrapping the web app as one.
- New competitive features. The leaderboard stays as it is.
- Comments or any free-text messages between friends.
- Habit trends across months, for now.

## Approaches considered

- **New look first, then features (chosen).** Each screen is redesigned once.
- **Features first, new look last.** Features arrive sooner, but most screens get built twice.
- **One social milestone instead of two.** Fewer milestones, but too large to ship in one go, and
  cheering is useful without team goals.
