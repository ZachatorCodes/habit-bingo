# M17: Profile photos

Drafted 2026-12-30, waiting for approval. Part of the [M13 to M19 roadmap](2026-12-29-roadmap-design.md).

## Why

People are shown by one of 24 icons, so friends have to remember who picked which. A photo lets them
recognize each other at a glance, before M18 puts friends on Today.

**Success:** a face is recognizable at 26 pixels, the size used in the group feed.

**Not in M17:** group photos, your Google picture, a photo step at sign-up, filters or rotation, a full
size view, and reporting or blocking photos (groups are invite-only, and an owner can remove a member).

## Approaches

| Approach                                    | Trade-off                                                                                        |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **A. Crop on the person's device (chosen)** | The original and its location never leave the device, and uploads are tiny. Needs JavaScript     |
| B. Upload the photo and crop on the server  | Could read more photo types, but the original reaches the server, and Vercel refuses over 4.5 MB |
| C. A separate file storage service          | One more service to run, for pictures small enough for the database                              |

The owner chose drag and zoom over an automatic crop, then A, and agreed the mockup.

## Change avatar page

- **Now:** the current avatar, "Your photo", and "Only people in your groups can see it."
- **Choose a photo** opens the framing screen. **Remove photo** shows only when there is one.
- **Or use an icon:** the 24 icons as today. While a photo is in use, none is marked as chosen.
- Saving an icon deletes the photo. Removing the photo brings back the last icon.
- Without JavaScript, Choose a photo is not shown. Icons and Remove photo still work.

## Framing screen

- The photo sits under a circle and always fills it: it can't be moved or zoomed out past its edge.
- **Move:** drag, tap a spot to center it, or use the arrow keys. **Zoom:** a slider, from 1 to 4 times.
- It opens centered at 1 times. **Save photo** saves, and **Cancel** changes nothing.
- The result is announced to screen readers, and focus returns to a sensible place on the page.
- Problems, each said on the page with the current avatar left as it was:
  - Can't be opened: "This photo can't be opened here. Try a JPEG or PNG."
  - Connection lost: "Not saved. Check your connection and try again." The framing is kept.

## Where photos show

Everywhere a person's icon shows: the feed, the group page header, the leaderboard (a round photo in place of the bare icon, on the same colored bar), the members list, a member's card, and Me. Groups keep their icons. A photo that fails to load
shows the person's icon instead. Avatars stay decorative, because the name is always beside them.

## Who can load a photo

- The person themselves, and anyone signed in who shares a group with them now. Everyone else gets
  "not found", the same as for a person with no photo.
- The server checks this for each request it receives. Browsers may keep a photo for up to an hour, so
  it can still show for that long to someone who has left. Shared caches never keep it.
- A new photo gets a new address, so a change shows on the next page load.

## The stored picture

- A 256 × 256 JPEG, made on the device. Transparent areas become white.
- The server saves it only if it is a JPEG, exactly 256 × 256, and at most 100 KB. The device lowers the
  quality if needed to fit.
- One new table holds one photo per person, apart from the account record, so lists of people never
  load picture data. Deleting the account deletes the photo.
- The migration only adds a table. No new dependency, and no change to the content security policy.

## Privacy page

Under "What we store", add: "Your profile photo, if you add one. It is cropped on your device, so the
original is never uploaded." Under "Who can see your data", add that people in your groups can see it.
Update the date.

## Left to the builder

The names of files and addresses, how the JPEG's size is read, and the exact quality steps.

## Testing

- **Unit:** the framing math (edges, zoom, tap to center) and the picture check, including files that
  only claim to be a JPEG, wrong dimensions and too many bytes.
- **Server:** who can load a photo, including after leaving a group or being removed, replacing a photo,
  switching to an icon, and account deletion.
- **Browser:** choose, frame, save and see it in the feed; remove it; a file that isn't a photo; a lost
  connection; keyboard only; without JavaScript.
- **By hand before release:** an iPhone, with a photo from the camera (HEIC, taken sideways).
