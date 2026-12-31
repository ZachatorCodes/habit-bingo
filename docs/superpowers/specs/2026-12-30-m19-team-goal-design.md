# M19 part 1: Team goal

Approved 2026-12-30. Part of the [M13 to M19 roadmap](2026-12-29-roadmap-design.md). M19 ships
as **the team goal** (this design), then **the month wrap-up**, which gets its own. The shared challenge
waits until we see whether anyone misses it.

## Why

The only thing a group measures together today is a ranking. A shared goal gives friends something to win
with each other, and a reason to check in all month.

**Success:** opening a group shows how the group is doing this month and what you added, and a friend who
goes quiet never costs the others the goal.

**Not in this release:** the wrap-up, the shared challenge, a list of who added how much, choosing the goal
yourself, the goal on Today, notifications, or any change to scoring and the leaderboard.

## Approaches

| Where the number comes from | Trade-off                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------ |
| **A. Last month (chosen)**  | Fits how active the group is, and nobody has to do anything. New groups need a start |
| B. The owner picks it       | Can fit a busy month, but someone must remember, and it is one person's call         |
| C. Milestones, no goal      | Cannot be missed, but there is less to pull together for                             |

Adding up everyone's card targets was ruled out: a friend who starts a card and stops would make the goal
harder for the rest.

## The panel

```
December together               9 days left
[##############------]
168 of 240 check-ins           You added 31
```

- **Where:** on the group page, under its name and above the tabs. On a computer it spans both columns.
- **Reached:** the panel turns gold with a trophy: "You did it together", "251 check-ins, goal 240", "You
  added 44. Every check-in still counts until December 31." That is the celebration; there is no confetti.
- **Month over:** a new month's panel replaces it. A missed goal is never called missed or failed.
- **A group of one** has no panel. It appears when a second person joins.
- The bar always has the numbers beside it in text, so nothing depends on color.

## What counts

- One for each habit you do, each day it is logged, however many times. Slips on limit habits
  ("at most 2 coffees") add nothing.
- Private habits count, and are never named. In a group of two, the total minus your part is the other
  person's count.
- Days from the day you joined the group. Being in two groups counts in both.
- Each person's own date decides the day and month, as on their card. The page shows the viewer's month.
- Logging the last days of a month on the 1st to 3rd still adds to that month.
- Undoing a check-in, or taking a habit off a card, lowers the total.

## How the goal is set

- **Normal month:** what the current members logged last month, all of it, plus 10%, rounded up to the
  nearest 10. Never below 10 for each member. 215 last month makes the goal 240.
- **When:** the first time that month a member opens the group or checks in. It is then fixed: joining,
  leaving, going quiet or late logging never changes it.
- **The month a group is created:** each member brings 10, shrunk to the days left when they join and
  rounded up. So the goal grows as people join, until it is reached, and stays when someone leaves.
  Otherwise it would be set for the one person who made the group. Someone who joins after another
  person left takes their place in the goal first. The creator's date decides which month this is.

## Leaving

- What someone added stays in the total when they leave or are removed. If they come back that month, only
  days after they left are added, so nothing counts twice.
- **Deleting an account** takes their check-ins out of the total, because the privacy page promises that
  everything about them is removed.
- A goal that was reached stays reached, whatever happens to the total.

## The feed post

- Reaching the goal adds one post to that group's feed: "Reached December's goal together", with the group's
  name and icon in place of a person's. It takes the same six reactions.
- It appears only in that group, not in members' other groups or in a friend's day on Today.
- It is added once per month, and undoing does not remove it.

## How it is built

- **The rules** (what the goal is, the shares, days left) are pure functions in `src/lib/game`, tested first.
- **Counting** reads check-ins already stored, in one query for the group.
- **Database, one migration that only adds or loosens:**
  - `group_goal`: group, month, goal, when it was reached.
  - `group_goal_leaver`: group, month, person, what they added, the day they left. Deleted with the person.
  - `feed_event` gains an optional group. Its person and card become optional, with a rule that a post
    has either a group, or a person and a card.
- **Reaching it** is checked after a check-in is saved, for each of the person's groups, and again when the
  group page opens. Two people reaching it at once still make one post. If this check fails, the check-in is
  still saved, and the next visit catches up, for as long as that month can be logged.
- **Page load:** if the goal cannot be loaded, the group page opens without the panel.
- **Scoring cleanup (from #107):** the group page looks up each member's card and check-ins one member at a
  time. Load them together instead, and keep loading apart from ranking. Results stay the same. The
  sign-in part of #107 is not touched.
- No new dependency.
- **Privacy page:** add that group members see a shared total that includes private habits without naming them.

## Checks

- **Rules:** rounding, the floor, days left, months of different lengths, a first month with people joining.
- **Counting:** repeats in a day, slips, private habits, join dates, time zones at a month's edge, late
  logging, undo, two groups, leaving, coming back the same day, removal, account deletion.
- **Reaching:** one post when two people reach it together, stays after undo, a failure never blocks a
  check-in, people outside the group can neither see nor react to the post.
- **Leaderboard:** its existing tests pass unchanged.
- **Browser, at phone, tablet and desktop:** panel, reached panel, post and reaction, no JavaScript, group of
  one, long names, no sideways scrolling.
- The migration is tried on sample data. All existing tests, one independent review, and screenshots run
  before anything is pushed.

## Left to the builder

File names, exact spacing, and the exact shape of the queries.
