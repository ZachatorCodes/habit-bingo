# M18 part 1: Friends on Today

Approved 2026-12-30. Part of the [M13 to M19 roadmap](2026-12-29-roadmap-design.md). M18 is split in
two releases: this one, then **part 2, Notifications** (nudges and reminders), which gets its own design.

**Update 2026-12-30:** part 2, Notifications, is saved for the iPhone app. See the roadmap.

**Update 2026-12-30, after release:** the row shows only the 4 friends who used the app most recently,
latest first, and has no "Show all". This replaces the order and "Many friends" rules below. It needs one
new column, `user.last_active_at`, set whenever someone uses a signed-in page. The time itself is never
shown or sent to anyone.

## Why

Friends' check-ins live inside each group, so you only see them if you go looking. Today is the page
people open every day. Showing friends there helps everyone keep going, without anyone feeling watched
or behind.

**Success:** from Today, you can see who has logged and cheer for them in two or three taps.

**Not in this release:** nudges, reminders or any notification; being told when someone reacts to you;
comments; new reactions; anything that compares or ranks friends.

## Approaches

| Approach                     | Trade-off                                                                        |
| ---------------------------- | -------------------------------------------------------------------------------- |
| **A. Row of faces (chosen)** | About people, short, and uses the new photos. Reacting takes one more tap        |
| B. Latest check-ins          | React right there, but it repeats the group feed and one busy friend can fill it |
| C. One line                  | Smallest, but easy to overlook, and reacting means leaving the page              |

The owner chose A, and splitting M18.

## The row

```
Do today
  Drink water
Due soon
  Go biking
Friends today
  (ana ✓)  (ben ✓)  (cleo)  (dev)
> More you can do (4)
> Done (3)
```

- **Who:** everyone who shares a group with you, once each, without you. No friends, no section.
- **Where:** after Do today and Due soon, before the folded sections, at every width. With no card yet,
  it sits under "Build one". Like Heads up, it shows only while you view today.
- **Each face:** photo or icon, username under it, at least 44px to tap. Long names are cut with "…".
- **The check:** a dark badge with a check on friends who logged today. No mark, dimming or words for
  anyone else. For screen readers: "ana, logged today", or just "ana".
- **Order:** friends who logged first, newest first, then the rest by username.
- **Many friends:** faces wrap onto new lines. The first 10 show, then "Show all 23", which also works
  without JavaScript.

## What counts as logged today

- Today means the **friend's** date, in their time zone. Filling in yesterday does not count.
- Only habits they do. A slip on a limit habit ("at most 2 coffees") gives no check, and is left out of
  their day here: a check would read as praise for it. The group feed still shows it, as now.
- Undoing the only check-in removes the check on your next visit.

## A friend's day

Tapping a face opens the same pop-up as a habit on Today, and you stay on Today. Without JavaScript, or
in a new tab, it is its own page.

```
ana                                [x]
  Go running      2h          [ heart 2 ]
  Bingo!          2h          [ smiley ]
  Private habit   5h          [ smiley ]
  See their card >
```

- Today's posts as in the group feed, newest first, with the same six reactions. A reaction made here
  shows in the feed, and the other way round.
- Also today's bingo, reward, finished-square and new-card posts. These give no check by themselves.
- Private habits say "Private habit", as in the feed.
- **Nothing logged:** "Nothing to show today." and the card link.
- **See their card** opens their card in a group you share (the one you joined first).
- After a reaction the pop-up stays open and focus returns to the reaction button. If the post is gone,
  the pop-up updates and says "That post is no longer there."
- Anyone who shares no group with you, or stopped sharing one, gives "Not found".

## How it is built

- Reads the posts the feed already stores. **No database change, no new dependency.**
- One shared query gives the friends and today's posts. It asks only for posts since each friend's day
  began, which the existing index covers.
- The feed's post row and reactions are reused, not copied.
- Today does not work out anyone else's score, so simplifying group scoring (#107) is not needed first.
  It moves to M19, except Today's own page code, which is tidied here as this adds to it.
- If loading friends fails, Today still opens without the section: your own habits come first.
- The privacy page already says group members see your card and highlights; check-ins are added by name.

## Checks

- **Rules:** friend's date across time zones, yesterday's fills, slips, undo, order, several shared
  groups, private habits, leaving a group.
- **Browser, at phone, tablet and desktop:** row, pop-up, react, focus and keyboard, no JavaScript, no
  friends, no card, more than 10 friends, long names, no sideways scrolling.
- All existing tests, one independent review, and screenshots before anything is pushed.

## Left to the builder

File names, the page's address, exact spacing, and how the row loads.
