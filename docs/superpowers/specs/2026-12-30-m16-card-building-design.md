# M16: Edit on the board

Draft for approval, 2026-12-30. Part of the [M13 to M19 roadmap](2026-12-29-roadmap-design.md).
Replaces the builder steps in §4.3 of the [v2 design](2026-10-09-habit-bingo-v2-design.md).

## Why

Every card is built from nothing: five steps, up to 24 habits to tick and three rewards to type, each
month. The owner keeps most habits from month to month, so most of that is repeated work.

**Success:** next month's card takes about a minute when only one or two habits change. A layout
arranged by hand stays put when a habit is swapped out.

**Not in M16:** scoring, the free center, the 48-hour edit limit, who can see what, changing the size
of a started card, saved card templates, dragging squares, and undo for Shuffle. No database change.

## Approaches

| Approach                          | Trade-off                                                                     |
| --------------------------------- | ----------------------------------------------------------------------------- |
| **A. Edit on the board (chosen)** | One page, few taps, the board always in view. Most work: the page is new      |
| B. Keep five steps, filled in     | Less work, but every change means moving between steps without seeing a board |
| C. Make the card automatically    | No effort, but building the card is what keeps the center square, and is fun  |

The owner chose A after trying a mockup, and expects to keep most habits each month.

## Where people land

| Situation                                    | Opens on                                                 |
| -------------------------------------------- | -------------------------------------------------------- |
| No card or draft yet, an earlier card exists | The board, as a copy of the most recent earlier card     |
| First card ever                              | Size, then Habits, then the board                        |
| A draft in progress                          | Where they left off                                      |
| Editing a started card                       | The board as it is, with no copying and no "Start fresh" |

- This applies to this month's card and, in the last 7 days, next month's. The entry points stay the same.
- Steps are now Size, Habits and Board. The old Targets and Rewards addresses lead to the board.
- The copy keeps the size, layout and rewards. Icons, names, rules and targets come from the library
  as it is now, so a target shortened or adjusted on the old card is not carried over.
- The page says where it came from: "Copied from October".
- **Start fresh** asks for size and habits again and keeps the rewards. It asks before throwing away the
  board. While a fresh card is unfinished, "Copy October instead" goes back to the copy.

## The board page

On a phone: board, then the panel for the chosen square, rewards and the save button. From 1024px the
board is on the left and the rest beside it.

- **Choose:** tapping a square chooses it, shown by an outline and by its name in the panel. Tapping it
  again lets go. The center can't be chosen.
- **Swap:** tapping a second square swaps the two and lets go.
- **Change habit:** opens a list in the panel: Surprise me, then library habits that aren't on the card,
  by category, then New habit. The chosen habit takes that exact square; nothing else moves. A new habit
  is added to the library and placed there.
- **Adjust target:** changes this card only, within the habit's normal range, with a way back to the
  normal target. The library is not changed.
- **Shuffle** moves everything except the center, empty squares included.
- **Empty squares** show a plus and "Pick a habit". They appear when a copied habit has been archived or
  deleted since.
- **Rewards** show as three lines with Edit. If any is missing, the fields are already open.
- **Save** reads "Start card", "Save November card" or "Save changes". With something missing, it says
  what ("Pick a habit for 2 squares") and moves to the first one.
- Every change is saved to the draft at once, as now. Closing the app loses nothing.

**Targets:** when the card starts mid-month, monthly targets are shortened as they are today. The page
says "Monthly targets are shortened for the 12 days left", and such a habit's panel shows its normal
target too. Next month's card always has full targets.

**Editing a started card:** replacing a habit that has check-ins deletes them on save, as today. The panel
says so before the change ("4 check-ins will be deleted when you save"), and Save repeats the total.
Choosing the old habit again before saving keeps its check-ins. Habits already on the card keep their
rules and targets as they are.

## Random habits

- **Surprise me** fills the chosen square from library habits that aren't on the card. It picks from the
  categories with the fewest squares on the board, then at random.
- **Fill the rest** is on the Habits step: tick any must-haves, and it ticks the rest by the same rule. The
  person can still change the ticks before continuing.
- When the library runs out, both use Quick start habits, which are then added to the library. The button
  says so first: "Fill the rest (adds 3 Quick start habits)". Habits the person archived are never
  brought back this way.
- If there still aren't enough, it fills what it can and says how many more habits to add.

## Habits step

Used for a first or fresh card. If someone goes back from the board and changes a few ticks, new habits take
the squares of the removed ones and the rest stay where they are. Today this reshuffles the board.

## Rules for every part

- Everything works without JavaScript: the chosen square is in the address, and each action is a form.
- Keyboard and screen readers: squares are buttons with a pressed state, and a swap or change is announced
  ("Yoga and Walk swapped places"). Focus stays on the square being worked on.
- Outline and text, never color alone; targets at least 44px; 5×5 fits a 360px phone without sideways
  scrolling.
- The server checks every change: habits must be the person's own, on the card once, and never in the
  center. A refused change leaves the board as it was and says why.

## Calls for the builder

- Copying, placing, swapping and random picks are pure rules in `src/lib/game`, tested at 100%. Random
  picks take the random source as an argument, as `shuffleLayout` does.
- Drafts gain empty squares. Drafts saved before M16, whichever step they were on, must still open.
- `src/lib/server/cards.ts` is broken up first, with no change in behavior
  ([#106](https://github.com/ZachatorCodes/habit-bingo/issues/106)).

## My calls, for the owner to check

1. The copy comes from the most recent earlier card, even if a month was skipped.
2. A target you adjusted on October's card goes back to the library's in November. To keep a new target,
   change the habit in the library.
3. Start fresh keeps the rewards, since typing them again is a chore.
4. Shuffle has no undo.
