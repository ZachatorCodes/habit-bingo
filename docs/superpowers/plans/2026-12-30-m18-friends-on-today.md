# M18 Friends on Today Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Today shows your friends' faces with a check on those who logged today, and a tap opens their day to react.

**Architecture:** A new server module reads friends and today's posts from the tables the group feed already uses. A friend's day is a page under Today, which Today also opens as a pop-up, the same way habits work. The feed's post row and `react` are reused.

**Tech Stack:** SvelteKit 3, Svelte 5, Drizzle, Postgres (PGlite in tests), Vitest, Playwright, Tailwind 4.

**Spec:** [M18 part 1 design](../specs/2026-12-30-m18-friends-on-today-design.md)

## Global Constraints

- No database change, no new dependency, no notification of any kind.
- Someone who has not logged has no mark, dimming or words, on screen or for screen readers.
- "Today" is the friend's date in their time zone. Only check-ins dated that day on habits they do (`atLeast`) give a check. Slips (`atMost`) are left out of the row and of the friend's day.
- A private habit's name and icon never leave the server.
- Someone who shares no group with the viewer gets 404, the same as a person who doesn't exist.
- Everything works without JavaScript. WCAG 2.2 AA, targets at least 44px, no text under 12px, no emoji, light only. State is never shown by color alone.
- `src/lib/game` stays pure, with 100% coverage. Routes stay thin. No lower thresholds and no lint ignores.
- Never run `db:migrate` or sign in through `npm run dev`: `.env` points at a remote database. Browser tests use the test server.
- Conventional Commits, one per task, files staged by path.

## Review Focus

1. A friend whose date is a day ahead or behind yours: their check follows their date, not yours. (Task 1)
2. A friend shares two groups with you, or leaves one of them: one face, and it stays while any group is shared. (Task 1)
3. A friend undoes a check-in while their day is open, and you react to it: the pop-up says so and stays usable. (Task 3)
4. Two quick taps on reactions, or closing the pop-up before a reaction is saved: one reaction is kept, and Today stays where it was. (Task 3)
5. A 30-letter username, or 23 friends, at 360px: no sideways scrolling. (Task 3)

---

### Task 1: Friends and their day, on the server

**Files:**

- Create: `src/lib/game/friends.ts`, `src/lib/game/friends.spec.ts`, `src/lib/server/friends.ts`, `src/lib/server/friends.spec.ts`
- Modify: `src/lib/game/types.ts`, `src/lib/server/feed.ts`

**Interfaces, produced:**

```ts
// types.ts
export type FriendFace = {
	userId: string;
	name: string;
	avatarIcon: string;
	photo: string | null;
	logged: boolean;
};
export type FriendDay = {
	userId: string;
	name: string;
	/** The shared group the viewer joined first, for the card link. */
	groupId: string;
	items: FeedItem[];
	now: Date;
};
// game/friends.ts
export function orderFriends<F extends { userId: string; name: string; loggedAt: Date | null }>(
	friends: F[]
): F[];
// server/friends.ts
export function friendsToday(db: Db, viewerId: string, now: Date): Promise<FriendFace[]>;
export function friendDay(
	db: Db,
	viewerId: string,
	friendId: string,
	now: Date
): Promise<FriendDay | null>;
// server/feed.ts: the second half of groupFeed (reactions, habit types, mapping), moved out unchanged
export function feedItems(db: Db, viewerId: string, rows: FeedRow[]): Promise<FeedItem[]>;
```

- [ ] **Step 1: Write the failing `orderFriends` test**

```ts
const f = (name: string, loggedAt: string | null) => ({
	userId: name,
	name,
	loggedAt: loggedAt ? new Date(loggedAt) : null
});
expect(
	orderFriends([
		f('dev', null),
		f('Cleo', null),
		f('ana', '2026-10-20T08:00Z'),
		f('ben', '2026-10-20T09:00Z')
	]).map((x) => x.name)
).toEqual(['ben', 'ana', 'Cleo', 'dev']);
```

Equal names fall back to `userId`. The input array is not changed.

- [ ] **Step 2: Write the failing `friends.spec.ts` tests** (PGlite; log through `logCheckIn`, so the posts are real)
  - `friendsToday`: gives groupmates once across two shared groups, never the viewer, `[]` with no groups; a missing username is "Someone"
  - a friend in `Pacific/Auckland` at `2026-10-20T12:00Z` (their 21st): a check-in dated the 21st gives `logged: true`, one dated the 20th gives `false`
  - filling in yesterday, a slip on an `atMost` habit, and an undone check-in each give `false`; a private habit gives `true`
  - `friendDay`: today's check-ins newest first; a bingo and a finished square created today are in, one from yesterday is out; slips are out; a private post has no name or icon in its payload
  - `friendDay` carries the viewer's own reaction in `mine`, and `groupId` is the shared group the viewer joined first
  - `friendDay` is `null` for a stranger, an unknown id, yourself, and a friend who has left the only shared group
- [ ] **Step 3: Run** `npx vitest --run src/lib/game/friends.spec.ts src/lib/server/friends.spec.ts`. Expected: FAIL, modules not found.
- [ ] **Step 4: Implement.** `friendsToday` uses two queries: friends (with time zone and photo version), then `checkIn` posts by those people created since the earliest of their day starts (`startOfLocalDay`), skipping any whose square is `atMost`. Compare `payload.date` with each friend's own date in code. `friendDay` applies the same rules to one person and passes the rows to `feedItems`.
- [ ] **Step 5: Run** both specs plus `feed.spec.ts` and `groups.spec.ts`. Expected: PASS; `feed.spec.ts` unchanged.
- [ ] **Step 6: Commit** `feat(today): read friends and their day from the feed`

---

### Task 2: A friend's day as a page

**Files:**

- Create: `src/routes/(app)/today/friends/[userId]/+page.server.ts`, `+page.svelte`, `src/lib/components/today/FriendDay.svelte`, `FriendDay.svelte.spec.ts`, `e2e/friends.e2e.ts`
- Modify: `src/lib/components/groups/FeedItem.svelte` (+spec), `src/routes/(app)/groups/[id]/+page.server.ts`, `src/lib/server/feed.ts`, `src/routes/(app)/+layout.svelte`

**Interfaces:**

- Consumes: `friendDay`, `FriendDay`.
- Produces: `FriendDay.svelte` props `{ day: FriendDay; titled?: boolean; onreact?: (result: ActionResult) => Promise<void> }`; `FeedItem` props `action?: string` (default `?/react`) and `onreact?` (used in place of `update()`); page data `{ friend: FriendDay }`; `reactFrom(db, userId, form: FormData)` in `feed.ts`, giving `react`'s result, with `'badIcon'` for missing fields, used by both routes.

- [ ] **Step 1: Write the failing component tests**
  - a day with posts lists them; an empty one says "Nothing to show today."; both link "See their card" to `/groups/<groupId>/members/<userId>`
  - `FeedItem` posts to the given `action`, and calls `onreact` once instead of `update()`
- [ ] **Step 2: Write the failing browser tests** in `e2e/friends.e2e.ts`, with `createClimbers` and `joinFrom`
  - "react on a friend's day, and the group feed shows it", with and without JavaScript
  - "someone you share no group with is not found": 404 for the page and for its `react` post
  - "a private habit shows without its name"
- [ ] **Step 3: Run them.** Expected: FAIL, 404 for the new page.
- [ ] **Step 4: Implement.** The page has a "Back to Today" link, like the habit page's "Back to card". The Today tab stays marked as current. A `react` on a post that is gone returns `fail(404, { message: 'That post is no longer there.' })` here, shown above the list with `role="alert"`; the group page keeps its present 404.
- [ ] **Step 5: Run** the component specs, `npx playwright test friends.e2e feed.e2e groups.e2e` and `npm run check`. Expected: PASS, 0 errors.
- [ ] **Step 6: Commit** `feat(today): a friend's day, with reactions`

---

### Task 3: The row on Today, and its pop-up

**Files:**

- Create: `src/lib/components/today/FriendsRow.svelte`, `FriendsRow.svelte.spec.ts`
- Modify: `src/routes/(app)/today/+page.server.ts`, `+page.svelte`, `src/app.d.ts`, `src/routes/privacy/+page.svelte`, `docs/superpowers/specs/2026-10-09-habit-bingo-v2-design.md`, `e2e/friends.e2e.ts`

**Interfaces:**

- Consumes: `friendsToday`, `FriendFace`, `FriendDay.svelte`.
- Produces: `FriendsRow.svelte` props `{ friends: FriendFace[]; onopen: (event: MouseEvent, href: string) => void }`; page data `friends: FriendFace[]`; `App.PageState.friend?: FriendDay`.

- [ ] **Step 1: Write the failing component tests**
  - a link per friend, named "ana, logged today" or exactly "cleo"; the badge only on friends who logged
  - 10 friends: no "Show all". 23 friends: 10 faces, then "Show all 23" opens the rest
  - no friends: nothing is rendered
- [ ] **Step 2: Write the failing browser tests**
  - "Today shows who logged, after your own habits": the section comes after Do today and before More; undoing the check-in removes the check after a reload
  - "a face opens the friend's day over Today": the address stays `/today`; react, and the pop-up stays open with focus on the reaction button; Escape closes it and focus returns to the face; Back closes it too
  - "a post undone meanwhile says so": "That post is no longer there.", and the pop-up updates
  - "closing before the reaction is saved keeps Today as it is", and "two quick reactions keep one"
  - "keyboard only", and "without JavaScript a face opens the friend's page"
  - no section without friends, or while viewing an earlier day; the section shows with no card yet
  - 23 friends and a 30-letter username at 360px: no sideways scrolling, every face at least 44px. Insert the friends through the test server's sign-up only if it stays under a minute; otherwise cover the 23 in the component test at 360px.
- [ ] **Step 3: Run them.** Expected: FAIL, "Friends today" not found.
- [ ] **Step 4: Tidy Today's `load`, with no change in behavior.** Move the work for the viewed day into a `dayView` function in the same file, so the card and no-card paths meet in one return. Run `npx playwright test today.e2e`. Expected: PASS before adding anything.
- [ ] **Step 5: Implement.**
  - `load` gets friends beside the cards. If it throws, `log({ level: 'error', source: 'friends', message })` and use `[]`. Friends are sent only when viewing today, or with no card.
  - The badge is a 20px `ink` circle with a check icon and a white ring.
  - Today's `openSheet`, `closeSheet` and `refreshSheet` handle both kinds of pop-up; each opens only when neither is open. After a reaction, reload the friend's day into the open pop-up; if it was closed meanwhile, do nothing more.
  - Privacy page: "your profile photo, card, check-ins and highlights". Update its date to the day of the build.
  - v2 design: a dated update note beside the Today section.
- [ ] **Step 6: Run** the component specs, `npx playwright test friends.e2e today.e2e feed.e2e public-pages.e2e`, and `npm run check`. Expected: PASS, 0 errors.
- [ ] **Step 7: Commit** `feat(today): show friends on Today`

---

## Final checks

- [ ] `npm run lint`, `npm run check`, `npm run test:coverage`, then the full `npx playwright test` on its own. Expected: all pass.
- [ ] Screenshots at 360, 390, 768, 1024 and 1280 pixels: Today with friends, without a card, and a friend's day with posts and empty. Look at each one, not only for scrolling.
- [ ] One independent review of the whole branch, then one fix pass with failing tests first.
