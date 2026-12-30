# M14: New look ("Color fill")

Approved 2026-12-29. Part of the
[M13 to M19 roadmap](2026-12-29-roadmap-design.md). Replaces the visual parts of the
[Garden redesign](2026-10-16-garden-redesign-design.md).

## Why

The owner wants the app cleaner and more playful on phone, tablet and computer. Today the card, the
heart of the game, is the plainest screen; the green banner takes about a sixth of a phone; the feed
and Me are crowded. "Playful but grown-up" still holds: no emoji, no chunky toy outlines or hard
shadows, no plant or seed themes, no dark screens.

**Success:** logging a habit visibly fills it with color; a card's state reads at a glance; every
screen has less on it than today.

## Goals

1. Each of the nine habit types has its own color, used the same way everywhere.
2. Rows and squares fill with that color as you log.
3. Today, Card, Groups and Me match the mockups at all three sizes.
4. Every other screen takes the same colors, header, buttons and squares, so nothing looks left over.

**Not in M14:** new features, game-rule changes, dark mode, new marketing copy, a new app icon, new
layouts for the card builder (M16), profile pictures (M17), changes to which habits Today shows (M15), and Svelte's `use:enhance` deprecation
warnings.

## Approaches

| Look            | Idea                                          | Trade-off                                     |
| --------------- | --------------------------------------------- | --------------------------------------------- |
| A. Fresh garden | Today's green look with more space and color  | Safest, but changes least                     |
| B. Color fill   | Every habit type a color that fills as you go | Needs careful contrast; most playful. Chosen. |
| C. Stamp card   | A paper card you stamp                        | Charming, but closest to the old sticker look |

**Building it (my call):** one branch, one commit per piece, one pull request. Shipping screen by
screen would leave the live app half old and half new.

## Mockups

In [assets/m14](assets/m14): `Today`, `Card`, `Groups` and `Me`, each `Phone` (390), `Tablet` (768)
and `Desktop` (1280), plus `LargePhone` (5×5) and `Key` (states and colors). Where a picture and this
text differ, this text wins. Names, numbers and avatar colors in them are examples.

## Colors

| Token     | Value     | Use                                                         |
| --------- | --------- | ----------------------------------------------------------- |
| `ink`     | `#1F2B23` | text, main buttons, selected items, Free square, focus ring |
| `muted`   | `#56635A` | secondary text on `page` and `surface` only                 |
| `line`    | `#E3E8E1` | dividers and card edges                                     |
| `control` | `#7C877E` | edges of inputs and outlined buttons (3:1)                  |
| `page`    | `#F6F8F5` | background                                                  |
| `surface` | `#FFFFFF` | panels                                                      |

| Type              | Fill      | Tint      | Edge      |
| ----------------- | --------- | --------- | --------- |
| Fitness           | `#F5977A` | `#FDE9E2` | `#B4452A` |
| Health            | `#7FBFEA` | `#E3F2FC` | `#21699B` |
| Mind              | `#B9A2EE` | `#EFEAFC` | `#6A4BB8` |
| Home              | `#77C99A` | `#E0F5E8` | `#23744A` |
| Social            | `#F09DBE` | `#FCE7F0` | `#AF3A6D` |
| Learning          | `#F5C04E` | `#FDF1D2` | `#8A6100` |
| Creative          | `#5FC7C4` | `#DCF4F3` | `#14706E` |
| Finance (`money`) | `#B5CC5A` | `#F0F5D8` | `#5E7013` |
| Other             | `#B9BFB9` | `#EDEFEC` | `#5A635B` |

- Text on a fill or tint is always `ink`, never `muted` or white.
- Success messages use the Home tint, warnings and errors the Fitness tint, always with an icon.
- The forest, leaf, terracotta, earned, protected and risk colors are removed, not kept as aliases.
- Font stays Inter and icons stay Phosphor. Page titles 28px (34px from 768px), section titles 15px.
  No text under 12px.
- Panels are white with a `line` edge and no shadow. Dialogs keep a soft shadow.

## Squares

| State                       | Look                                                         |
| --------------------------- | ------------------------------------------------------------ |
| Not started                 | tint                                                         |
| In progress                 | tint, filled from the bottom, short edge marks at the level  |
| Complete                    | full fill, ink check badge                                   |
| Protected                   | 3px solid edge outline, shield badge                         |
| At risk                     | 3px dashed edge outline, clock badge                         |
| Lost                        | gray, name crossed out, x badge                              |
| Free                        | ink, star, "Free"                                            |
| Center, build next month    | white, dashed ink outline, rocket, "Next month"              |
| Center, next month is ready | ink, rocket, check badge                                     |
| Someone else's private one  | the Other gray, lock icon, "Private"; its type is never sent |

- Fills animate for about 400ms, or not at all with reduced motion. Existing screen-reader wording
  stays.
- Squares stay square at every size. A 5×5 card on a phone uses smaller icons, badges and gaps, and
  still shows names.
- A line that completes still ripples, in ink. Confetti uses the habit fills.

**A rule the fills need.** Today a daily or weekly habit reports progress only until its first
finished day or week. After that it is Protected or At risk with progress 0, so it would look empty
forever. Instead:

- A daily habit fills with today's count, a weekly habit with this week's, in every state but Lost.
  Protected and At risk show the outline and badge on top of the fill.
- On Today, a row fills for the day being viewed, or that day's week. This includes Lost habits, which
  can still be logged there, so tapping + always shows a result.
- "No more than" habits never fill while the month runs: their count is slips, not progress.
- Once a month is over, every square that counted is full.

This changes only what is drawn. States, lines, rewards, percentages and rankings do not change.

## Shared pieces

- **Header:** a plain title and one line under it replace the green banner on every screen. Things
  that belong to the page, such as member avatars, sit to its right.
- **Navigation:** the same places, including Admin for admins. Phone: a white bar with an ink pill
  behind the selected icon. From 768px: a 76px icon rail. From 1024px: the 220px sidebar.
- **Buttons:** main ink with white text; second white with a `control` edge. All targets at least 44px.
- **Status bar:** the browser color becomes `page`, and the installed app uses dark status-bar text,
  because white text would vanish on the light page.

## Screens

### Today

- Order: title and count, day pills, Heads up, then the existing sections. Done stays folded.
- A row is the habit's tint, filling left to right, with icon, name and progress. The icon carries the
  same shield, clock or x badge as the square when the habit is Protected, At risk or Lost, and the
  same screen-reader wording as today.
- Buttons work as they do now: ink + and white −. The ink check, which undoes, appears only on a
  finished monthly goal. The mockups show it on a finished weekly habit too, but there it would take
  away logging extra, and could have nothing to undo on the day being viewed.
- Heads up is one outlined line with the most urgent item. If there are more, "2 more" opens them
  underneath. The recap notice uses the same outlined line and keeps Dismiss.
- From 1024px the card sits beside the list, with Heads up above it.

### Card

- Title "October Bingo", with days left and the existing line message under it.
- The board, then Rewards: name, reward, and how far away it is:
  - reached: a check and "Reached";
  - Bingo: "1 square away", counted like today's line message;
  - the middle reward and Blackout: "2 to go", counting on-track squares the same way;
  - on track with nothing to go: "On track";
  - out of reach because of lost squares: "Not this month".
- The separate "Next reward" line goes. "% complete" stays beside the Rewards title.
- From 768px a 3×3 board is at most 528px wide (168px squares, 12px gaps), with the icon and 16px name
  the same size as in the mockup, so squares do not look empty. The same limit applies wherever a full
  3×3 card is shown, such as a friend's card and a month's recap. A 5×5 board may stay 640px wide.
- On a tablet the title, board and rewards share one centered column as wide as the board. From 1024px
  the title and rewards sit beside the board.
- The habit sheet takes the habit's color, and its icon tile fills like its square.

### Groups

- The group page has its avatars by the title, and Feed, Leaderboard and Members as one segmented
  control. From 1024px the feed sits beside the leaderboard, with members and group actions below it.
- Posts are white panels, one row each, habit first: a 52px tile in the full color of the habit's type,
  with the author's 26px avatar on its lower right corner. Beside it, the habit's name in bold, then
  "@theo completed · 3h" in small text. A count or an earlier day goes in that small line, as in
  "@ana logged ×2 for Mon, Dec 28 · 5h". Long names wrap. Posts do not record progress, so the tile
  is always full.
- Posts about the card use the same row with an ink icon on yellow: "Bingo!", "15 squares" (or "Middle
  reward" on older posts), "Blackout!" and "Started their October card". Private posts have a gray tile
  with a lock and say "Private habit".
- One reaction button sits at the right: a smiley when there are none, otherwise the one or two most
  used reactions and the total. It has an ink outline when you have reacted. It opens all six with
  their counts, below the row, and works without JavaScript.
- A leaderboard row fills by % complete in its person's color. Your row has an ink outline and "(you)".
- A person's color comes from their avatar: a fixed list pairs each of the 24 avatars with one of the
  eight colors other than gray.

**Data:** a post does not store the habit's type. The feed looks it up from the card square named in
the post's key, and only when the post is not private. Older posts get their color too, nothing new is
stored, and hiding a habit keeps working unchanged.

### Me

- Avatar, name, username and "Change avatar", then a list: Habit library (with a count), History,
  Profile, Settings, Password and Google, Sessions. Then Sign out and Delete my account. The Google
  part is left out where Google sign-in is off, as today.
- Phone and tablet: a section replaces the list and has a link back to Me. From 1024px it opens beside
  the list, starting with Profile.
- Each section is a link (`/me?section=settings`), like the group tabs, so Back, reload and no
  JavaScript all work. An unknown section shows the list.
- After saving, or after an error, you stay in that section with the message shown. Coming back from
  linking Google opens Password and Google.
- "Change avatar" and "Delete my account" are sections too. Delete still asks for the username.
- Display name and avatar save separately; changing one never resets the other.

### Everything else

Card builder, habit library and form, history, recap, admin, sign-in, join, reset, onboarding,
privacy, terms and errors keep their layout and wording. They get the shared pieces, and habits show in
their type's color. On the landing page the green band goes: the headline sits on the page beside the
sample card, now in color.

## Testing

- Written first: fill rules for each habit kind and state, how far each reward is, the feed's type
  look-up (including private, hidden and deleted habits), avatar colors, and Me's sections and errors.
- A member's private square and private post must never contain the habit type, checked on the data
  sent and not only on the screen.
- The color test covers every fill, tint and edge: text 4.5:1, edges 3:1 against the tint and the page.
- Tests about the old look (forest banner, folder tabs, fixed header height) are replaced by the new
  rules, never just deleted. The 100% coverage gate on game rules stays.
- Lint, types, unit and component tests, and all of Playwright at every size, then a look at every
  screen at 360, 390, 768, 1024 and 1280px beside the mockups.

**Done when** all of that passes, no old color name is left in the code, and the owner has seen
screenshots of the real app.

## Left to the builder

File names, how the type colors reach a component, animation details, and spacing the mockups do not
settle.
