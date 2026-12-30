# M16 Edit on the Board Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build next month's card in about a minute: open on a copy of the last card and change it on the board.

**Architecture:** The draft stays the single saved state, and gains empty squares and where it was copied
from. Pure functions in `src/lib/game` copy, place, swap, seat and pick at random; the server runs them on
the draft under a lock. The board becomes its own route with one form per action. Targets and Rewards stop
being steps. No database change.

**Tech Stack:** SvelteKit 3, Svelte 5, Tailwind 4, Drizzle, Vitest (browser mode for components), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-30-m16-card-building-design.md`

## Global Constraints

- Work on `feat/m16-card-building`: one commit per task, one pull request at the end.
- `.env` points at a **remote** database. Never run `db:migrate` or `db:studio`, or sign in through
  `npm run dev`. Tests and the E2E server use PGlite.
- No new dependency, no lint ignores, no lower thresholds. `src/lib/game` keeps 100% coverage.
- Scoring, the free center, the 48-hour limit and privacy do not change. No database migration.
- Every action works without JavaScript. Targets at least 44px. State is never shown by color alone. Text
  on a fill or tint is `ink`. No text under 12px. No emoji. Nothing scrolls sideways at 360px, also at 5×5.
- Random picks take `random: () => number` as an argument, as `shuffleLayout` does.
- Stage files by path. Leave the untracked `.claude/`, `.github/agents|hooks|skills/`, `.impeccable/`,
  `DESIGN.md`, `PRODUCT.md` and `screenshots/` alone. Run Playwright on its own.

## Review Focus

1. A draft saved before M16, on the old Targets or Rewards step: it opens on the board with its habits,
   targets and layout, and is not thrown away (Task 3).
2. Two quick changes, or the board open in two tabs: neither change is lost, and a tab showing an old board
   can't put a habit in the wrong square (Task 3).
3. A habit archived or deleted while it sits in an unfinished draft: its square turns empty and Save says
   so, instead of failing or sending the person back (Tasks 3 and 5).
4. Editing a started card: replacing a habit and then choosing it again before saving keeps its check-ins,
   target and rule (Task 4).
5. A next-month draft left unfinished until the 1st or later: it opens as this month's card, with monthly
   targets shortened for the days left and the page saying so (Task 5).

## Files

| File                                                  | Responsibility                                                     |
| ----------------------------------------------------- | ------------------------------------------------------------------ |
| `src/lib/server/card-plan.ts` (new)                   | Checking a plan and its targets, split out of `cards.ts`           |
| `src/lib/game/card-draft.ts`                          | The draft, its three steps, reading old drafts                     |
| `src/lib/game/card-board.ts` (new)                    | Copy, place, swap, shuffle, seat; what is still missing            |
| `src/lib/game/random-habits.ts` (new)                 | Surprise me and Fill the rest                                      |
| `src/lib/server/card-drafts.ts`                       | Loading, saving and changing a draft under a lock                  |
| `src/lib/server/card-builder.ts` (new)                | What every builder route needs: person, month, card, draft, guards |
| `src/routes/(app)/card/build/board/` (new)            | The board page and its actions                                     |
| `src/routes/(app)/card/build/[step]/`                 | Size and Habits only                                               |
| `src/lib/components/builder/BoardEditor.svelte` (new) | The board of buttons                                               |
| `src/lib/components/builder/SquarePanel.svelte` (new) | The chosen square: change habit, adjust target                     |
| `src/lib/components/builder/RewardsBox.svelte` (new)  | Three rewards, shown or being edited                               |
| `src/lib/components/builder/TargetList.svelte`        | Deleted with its spec                                              |

---

### Task 1: Break up the card service (#106)

**Files:** Create `src/lib/server/card-plan.ts`; modify `src/lib/server/cards.ts`. No test changes: the
existing `cards.spec.ts` must pass as it is.

**Interfaces — Produces:** `card-plan.ts` exports `CardPlan`, `CardError`, `validateRewards(input)`,
`resolvePlan({ db, userId, size, plan, startDate, kept? })` and `snapshot(habit, target)`. `cards.ts`
re-exports nothing; callers import from the file that owns the name.

- [ ] **Step 1:** Run `npx vitest --run src/lib/server/cards.spec.ts`. Expected: PASS. Note the count.
- [ ] **Step 2:** Move the plan code. Split `resolvePlan` into `checkHabits`, `resolveTargets` and
      `checkLayout`, each returning `CardError | null` or its value. Split `updateCard` into
      `dropSquares(tx, existing, dropped)` (squares, highlights and check-in items) and
      `placeSquares(tx, existing, board, kept, dropped)`; it keeps the lock, the guards and the order of writes.
- [ ] **Step 3:** Run the same spec, `card-drafts.spec.ts`, `npm run check` and lint. Expected: the same
      count passes, 0 errors.
- [ ] **Step 4: Commit** `refactor(cards): split plan checks and board writes out of the card service (#106)`

---

### Task 2: Board rules

**Files:** Create `src/lib/game/card-board.ts`, `src/lib/game/random-habits.ts` and their specs; modify
`src/lib/game/card-draft.ts`, `card-draft.spec.ts`.

**Interfaces — Produces:**

```ts
// card-draft.ts
type CardDraft = {
	/* as now */
	/** Habit ids by position. Null at the center, and at a square that still needs a habit. */
	layout: (string | null)[] | null;
	/** The month the board was copied from; null when built from scratch. */
	copiedFrom: string | null;
};

// card-board.ts — each returns a new draft; `habitIds` always follows `layout`
copyCard(card: Card, month: string, activeIds: ReadonlySet<string>): CardDraft
startFresh(draft: CardDraft): CardDraft // keeps month and rewards only
placeHabit(draft, position: number, habitId: string): CardDraft | null // null: center, off the board, or already on it
swapSquares(draft, a: number, b: number): CardDraft | null // null: center, off the board, or a === b
shuffleBoard(draft, random): CardDraft
seatHabits(draft, habitIds: string[], random): CardDraft
withoutMissing(draft, usableIds: ReadonlySet<string>): CardDraft
gaps(draft): { squares: number[]; rewards: (keyof Rewards)[] }

// random-habits.ts
type Choice = { id: string; category: CategoryId };
surpriseHabit(choices: Choice[], onBoard: CategoryId[], random): string | null
fillRest(input: { need: number; picked: Choice[]; library: Choice[]; starters: Choice[]; random }):
	{ habitIds: string[]; starterIds: string[]; short: number }
```

`copyCard` takes only the fields it reads (`month`, `size`, `rewards`, `squares`), typed in `src/lib/game`, so
the game layer does not import the server.

- [ ] **Step 1: Write the failing tests.** `habit ids` are single letters on a 3×3; position 4 is the center.

```ts
// card-draft.spec.ts
it('reads a draft saved without copiedFrom', …); // copiedFrom null, everything else kept

// card-board.spec.ts
it('copies size, layout and rewards, without targets', …); // targets {} ; copiedFrom '2026-10'
it('leaves a square empty for a habit that is gone or archived', …); // gaps(...).squares toEqual([2])
it('places a habit without moving the others', …); // position 2: 'c' → 'x'; layout otherwise equal
it('drops the replaced habit\'s target', …);
it.each([[4], [-1], [9]])('refuses to place at %i', …);
it('refuses a habit already on the board', …);
it('swaps two squares, also with an empty one', …);
it.each([[4, 0], [0, 4], [3, 3], [0, 9]])('refuses to swap %i and %i', …);
it('shuffles empty squares along and keeps the center', …); // same multiset, layout[4] null
it('seats changed picks in the freed squares', …);
// 'a'..'h' seated, picks drop 'b' and 'g', add 'x' and 'y' → 'x' at b's square, 'y' at g's, rest unmoved
it('shuffles when there is no layout yet', …);
it('names missing rewards', …); // { bingo: 'Ice cream', sixty: ' ', blackout: '' } → ['sixty', 'blackout']

// random-habits.spec.ts
it('prefers the category with the fewest squares', …);
// board: mind ×2, home ×1; choices: mind, home, fitness → fitness, whatever `random` returns
it('returns null with nothing to pick', …);
it('fills to the need, keeping every must-have first', …); // need 8, picked 2 → 8 unique ids, short 0
it('uses starters only when the library runs out', …); // library gives 3 of 6 → starterIds has 3
it('says how many are still missing', …); // library 1, starters 2, need 8, picked 2 → short 3
```

- [ ] **Step 2: Run** `npx vitest --run src/lib/game`. Expected: the new tests FAIL (missing exports).
- [ ] **Step 3: Implement.** `shuffleBoard` passes the non-center entries, nulls included, to
      `shuffleLayout`. `fillRest` calls `surpriseHabit` repeatedly, counting what it has added, first on the
      library and then on starters. The five steps stay as they are until Task 3, so the app keeps working.
- [ ] **Step 4: Run** `npx vitest --run --coverage src/lib/game`. and `npm run check`. Expected: PASS at 100%, 0 errors.
- [ ] **Step 5: Commit** `feat(game): rules for editing a card on its board`

---

### Task 3: The board page

**Files:**

- Create: `src/lib/server/card-builder.ts`, `src/routes/(app)/card/build/board/+page.server.ts` and
  `+page.svelte`, `BoardEditor.svelte`, `SquarePanel.svelte`, `RewardsBox.svelte` and component specs
- Modify: `src/lib/server/card-drafts.ts` + spec, `[step]/+page.server.ts` and `+page.svelte`,
  `BuilderSteps.svelte` + spec, `/card` and `/card/next` server files (they redirect to the board)
- Delete: `TargetList.svelte` + spec
- Test: `e2e/fixtures.ts`, `card-builder`, `card`, `next-month`, `wide`

**Interfaces:**

- Consumes: Task 2's functions, `keptSquares`, `startingTarget`, `targetRange`, `validateRewards`.
- Produces:

```ts
// card-draft.ts
export const STEPS = ['size', 'habits', 'board'] as const;
stepsFor(draft): Step[]; // ['board'] when editing a started card or copied, otherwise all three

// card-drafts.ts
findDraft(db, userId, month, currentMonth?): Promise<CardDraft | null> // getDraft without the empty default
/** Reads, changes and saves the draft under a per-person lock; `change` returns null to refuse. */
changeDraft(db, userId, month, change: (draft: CardDraft) => CardDraft | null): Promise<CardDraft | null>

// card-builder.ts
builderContext(locals, cookies, url) // moved from [step]; unchanged result
boardHabits(context): Promise<{ draft; bySquare: (PickedHabit | null)[]; kept; library: Habit[] }>
// runs withoutMissing first and saves the draft when that changed it
```

Address: `?square=<position>` is the chosen square, `&panel=habit|target` what its panel shows,
`?edit=rewards` opens the reward fields; all keep `for=next`. Actions on `/card/build/board`: `swap`
(`from`, `to`), `target` (`square`, `was`, `target`; an empty `target` goes back to normal), `rewards`, `shuffle`,
`start`, `discard`. `was` is the habit id the page showed in that square: when the saved board differs, the action
returns 400 "Your board changed. Try again." and the page shows the saved board.

- [ ] **Step 1: Write the failing tests.**

```ts
// card-draft.spec.ts
it('opens a draft saved on the old Targets step', …);
// completed ['size','habits','targets'], no copiedFrom → parseDraft keeps habits, targets, layout;
// completed is ['size','habits'], copiedFrom null, firstOpenStep is 'board'.
it('still refuses a step name that never existed', …); // completed ['nonsense'] → null
it('has only the board when copied or editing', …);

// card-drafts.spec.ts
it('keeps both of two changes made at once', …);
// Promise.all of two changeDraft calls swapping 0↔1 and 2↔3 → both swaps are in the saved draft
it('saves nothing when the change is refused', …);

// SquarePanel.svelte.spec.ts
it('shows the normal target when it was shortened', …); // target 1, normal 3 → 'Normally 3'
// RewardsBox.svelte.spec.ts
it('opens the fields when a reward is missing', …);

// card-builder.e2e.ts (replaces the Targets and Rewards step tests)
test('swapping two squares moves only those two, and survives a reload', …);
// names at 0 and 8 trade places, the other six do not; live text '<A> and <B> swapped places';
// focus is on the second square; nothing is chosen
test('tapping the chosen square again lets go', …);
test('a target can be adjusted and set back to normal', …);
test('an out-of-range target is explained beside the field', …); // aria-invalid, focused, value kept
test('the board says what is missing before it starts', …);
// no rewards → 'Write your 3 rewards', first empty field focused, still on the board
test('a stale tab cannot change the wrong square', …); // two pages, swap in one, adjust in the other → message
test('two quick swaps both count', …);
test('the board works without JavaScript', …); // choose, swap, adjust, rewards, start → /card?started=1
test('the old Targets and Rewards addresses lead to the board', …);
test('a 5×5 board fits a small phone', …); // 360px: no sideways scroll, squares at least 44px
```

- [ ] **Step 2: Run** those specs and `npx playwright test card-builder`. Expected: FAIL.
- [ ] **Step 3: Implement the server side.** `parseDraft` drops the retired names `targets` and `rewards` from
      `completed` and refuses any other unknown one. Delete `withHabits`, `reopen`, `readTargets` and
      `targetRows` with their tests where nothing uses them any more. `/card/build` sends people to `firstOpenStep`. Every board
      action goes through `changeDraft`. `start` first checks `gaps`: squares, then rewards; it returns
      400 with `missing` so the page can move there. A `habits` error from `startCard` or `updateCard`
      returns to the board with "A habit is no longer available. Pick another."
- [ ] **Step 4: Implement the page.** `BoardEditor` is one form of buttons with `aria-pressed`: with nothing
      chosen it is a GET that sets `square`; with a square chosen the others post `?/swap`. With JavaScript,
      choosing replaces the history entry and keeps scroll and focus, and taps are ignored while a swap is
      being saved. Announce with a visually hidden `aria-live="polite"` element. Layout as in the spec.
      The page notes shortened targets only when at least one is: "Monthly targets are shortened for the
      12 days left". Buttons: "Start card", "Save {Month} card" for next month, "Save changes" when editing.
- [ ] **Step 5: Shorten the shared fixtures** (`buildAndStartCard`, `startCard`): after Habits, fill the rewards on the
      board and start. Update `next-month`, `card` and `wide` where they walk the old steps.
- [ ] **Step 6: Run** coverage on `src/lib/game`, the server and builder specs, `npm run check`, then
      `npx playwright test card-builder card next-month wide`. Expected: PASS, 0 errors.
- [ ] **Step 7: Commit** `feat(card): build and edit your card on the board`

---

### Task 4: Change a habit in place

**Files:** Modify the board route, `SquarePanel.svelte` + spec; create
`src/lib/components/builder/HabitChoices.svelte` + spec. Test: `e2e/card-builder.e2e.ts`, `e2e/card.e2e.ts`.

**Interfaces:**

- Consumes: `placeHabit`, `surpriseHabit`, `changeDraft`, `boardHabits`, `createHabit`, `addStarter`, `HabitForm`.
- Produces: actions `place` (`square`, `was`, `habitId`), `surprise` (`square`, `was`), `createHabit` (`square`, `was` and
  the habit fields); `unusedStarters(habits, archived): Starter[]` in `habits.ts`, which leaves out names
  the person has, archived or not.

- [ ] **Step 1: Write the failing tests.**

```ts
// habits.spec.ts
it('never offers a Quick start habit the person archived', …);

// HabitChoices.svelte.spec.ts
it('lists Surprise me, then habits by category, then New habit', …);
it('says when Surprise me adds a Quick start habit', …); // 'Surprise me (adds a Quick start habit)'

// card-builder.e2e.ts
test('changing a habit keeps every other square', …); // the new name is at that position; focus stays there
test('surprise me puts an unused habit in the square', …);
test('a new habit goes straight into the square and the library', …);
test('a refused new habit keeps what was typed', …);
test("another person's habit id is refused", …); // 400, board unchanged

// card.e2e.ts, editing a started card with 2 check-ins on Drink water
test('replacing a logged habit warns first, and Save repeats the total', …);
// panel: '2 check-ins will be deleted when you save'; after the change, by Save: 'Saving deletes 2 check-ins'
test('choosing the old habit again keeps its check-ins', …); // save → the pop-up still shows 2 logged
```

- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** Choices leave out habits on the board. When editing, also offer a kept habit that
      was taken off, even if archived since, so it can be put back; `placeHabit` then restores the card's target.
      The check-in total is the sum of counts from `getCheckIns` for kept squares no longer on the board; one is
      "1 check-in". Placing lets go of the panel but keeps the square chosen. The habit limit message from
      `createHabit` and `addStarter` is shown in the panel.
- [ ] **Step 4: Run** the specs, `npm run check`, then `npx playwright test card-builder card`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(card): change one habit without moving the rest`

---

### Task 5: Start from the last card

**Files:** Modify `src/lib/server/cards.ts` + spec, `src/routes/(app)/card/build/+page.server.ts`, the board and
`[step]` routes. Test: `e2e/next-month.e2e.ts`, `e2e/card-builder.e2e.ts`.

**Interfaces:**

- Consumes: `copyCard`, `startFresh`, `findDraft`, `gaps`.
- Produces: `lastCardBefore(db, userId, month): Promise<Card | null>` in `cards.ts`; board action `fresh`.

- [ ] **Step 1: Write the failing tests.**

```ts
// cards.spec.ts
it('finds the most recent earlier card, across a skipped month and a year', …);
// cards for 2026-10 and 2026-09, asked before 2027-01 → 2026-10; a stranger's card is never returned

// next-month.e2e.ts
test('next month opens as a copy of this one', …);
// from the center: heading, 'Copied from October', the same names in the same squares, rewards filled;
// Save → /card?planned=1
test('a copy uses the full target from the library', …);
// card started Oct 20 with Go biking shortened to 1 → November shows 3
test('an archived habit leaves an empty square to fill', …);
// 'Pick a habit' square; Save says 'Pick a habit for 1 square' and chooses it; fill it and save
test('an unfinished copy becomes this month\'s card', …);
// copy on Oct 27, open on Nov 10 → 'Start card', 'Monthly targets are shortened for the 21 days left'

// card-builder.e2e.ts
test('start fresh asks first, keeps rewards, and can go back to the copy', …);
// confirm → Size; 'Copy October instead' → board with the copy; fresh to the end → rewards already filled
test('a first card starts at Size', …);
```

- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** `/card/build`: with no draft saved and an earlier card, save `copyCard` and go to the
      board; otherwise as now. A direct visit to `/card/build/board` or `/size` without a draft goes through
      `/card/build`. `fresh` asks through a `<details>` confirm ("Clear this board?" with "Clear and start fresh"),
      so it works without JavaScript, and is not offered when editing a started card. On a fresh card,
      the existing `discard` form reads "Copy October instead" when there is a card to copy, since dropping the draft
      leads back to the copy; otherwise it still reads "Start over".
- [ ] **Step 4: Run** the specs, `npm run check`, then `npx playwright test next-month card-builder recap`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(card): start from your last card`

---

### Task 6: Fill the rest

**Files:** Modify `[step]/+page.server.ts`, `[step]/+page.svelte`, `HabitPicker.svelte` + spec. Test:
`e2e/card-builder.e2e.ts`. Docs: the v2 design §4.3, the roadmap's M16 line.

**Interfaces:** Consumes `fillRest`, `seatHabits`, `unusedStarters`, `addStarter`. Produces action `fill`.

- [ ] **Step 1: Write the failing tests.**

```ts
// card-builder.e2e.ts
test('fill the rest keeps must-haves and ticks up to the number needed', …);
// tick 2 of 9 habits, 'Fill the rest' → '8 of 8 picked', both still ticked, nothing saved to the card yet
test('fill the rest adds Quick start habits when the library is too small', …);
// 5 habits → the button reads 'Fill the rest (adds 3 Quick start habits)'; afterwards 8 ticked, 8 in the library
test('fill the rest says how many habits are still needed', …); // 5×5 → 'Add 14 more habits to fill this card.'
test('fill the rest works without JavaScript', …);
test('going back to change one tick keeps the board', …);
// from the board to Habits, swap one tick → the new habit has the old one's square, the other seven unmoved
```

- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** The button submits the picker's form, so unsaved ticks count. Its label counts
      starters from the current ticks. Adding starters and picking happen in one action; if the 100-habit limit
      stops it, show that message and keep the ticks. `habits` uses `seatHabits`.
- [ ] **Step 4:** Add "Update 2026-12-30 (M16)" notes to v2 design §4.3 pointing to the new design.
- [ ] **Step 5: Run** the specs, `npm run check`, then `npx playwright test card-builder`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(card): fill the rest of your habits at random`

---

## Final checks

- [ ] Lint on tracked files, `npm run check` and `npm run test:coverage`: all pass, no lower threshold.
- [ ] `npx playwright test`, on its own: all pass, nothing newly skipped compared with `main`.
- [ ] Screenshots of the board at 360, 390, 768, 1024 and 1280 pixels: a copy, a chosen square, the habit list,
      an empty square, a 5×5, a 40-character name without spaces, and editing with a deletion warning.
- [ ] Keyboard only: choose, swap, change a habit, adjust a target, edit rewards, save.
- [ ] Time a one-habit change from the center square to saved: count the taps, and report them to the owner.
- [ ] One independent review of the whole branch, then one pass of fixes, each with a failing test first.
- [ ] Show the owner the screenshots before pushing.
