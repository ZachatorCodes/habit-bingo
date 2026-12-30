# M13: Tidy up

Approved 2026-12-29. Part of the [M13 to M18 roadmap](2026-12-29-roadmap-design.md).

## Why

Private habits must stay private, and the new look (M14) should start from current, safe tools.

## Goals

1. A habit made private is never named to friends again, in the feed or on a card, even after it is
   deleted.
2. The routine dependency updates are in, and no security warning is left unexplained.
3. The privacy page describes only what exists.

## Private habits

**Today:** a card copies each habit, including whether it is private, when the card starts. Two places
also look at the habit itself to catch one made private later: a member's card and new check-in posts.

- Older feed posts keep the name.
- Deleting the habit clears that link, so the name returns on the card and in later posts.

**Change:** saving a habit as private also, in one transaction:

- marks that habit's squares private on all of the person's cards;
- replaces the name and icon in its feed posts with `private: true`, keeping the date, count, order
  and reactions.

The two look-ups of the habit itself are then removed: the card's own copy is the only rule.

A one-time migration does the same for habits that are already private.

**Rules**

- Making a habit public again changes only future cards. Existing squares and posts stay private.
- A check-in logged at the same moment must not post the name: the update takes the same card lock as
  a check-in.
- The owner still sees their own habit names everywhere.

**Limit:** a habit made private and then deleted before this ships cannot be found, because nothing
records that it was private.

## Updates and security

- Redo the updates from #137 on our own branch, apply the new formatter's style, then run every suite.
- Force a current esbuild under `@esbuild-kit/core-utils` (used by drizzle-kit), and check that
  `drizzle-kit generate` and `drizzle-kit check` still work (#103).
- CI: `persist-credentials: false` on checkout (#102), and actions pinned to commit SHAs (#94).

## Privacy page

Remove the Google Calendar sentence and update the date.

## Delivery

Two pull requests, in order: updates and security, then private habits and the privacy page.

**Done when:** each privacy problem has a test that failed first; lint, type checks, unit and component
tests with coverage, and the full Playwright suite pass; `npm audit` is clean or each remaining warning
is explained.

## Approaches considered (private habits)

- **A. Save it on the card (chosen).** The name is really gone, and one rule replaces two workarounds.
  Going public again does not restore old names.
- **B. Check each time the feed or a card is shown.** Reversible, but the name stays stored, every view
  does more work, and deletion needs its own fix.

## Not doing

- Major upgrades (Vitest 5, TypeScript 7): see M12 in the roadmap.
- A way to make old posts public again.
