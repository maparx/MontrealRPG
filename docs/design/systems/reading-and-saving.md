# System: reading, opening, the voice and saving

- **Status:** Draft
- **Updated:** 2027-01-02
- **Pillar served:** exploring comes before fighting
- **Depends on:** [ways between maps](ways.md), the [movement](movement.md) and [turning the ground](turning.md)

All numbers and texts are drafts until Matth has tried them. The texts of the first chapter may be public:
see [decision 0014](../../decisions/0014-public-texts-of-the-first-chapter.md).

## Purpose

The player pieces the story together from what people left behind, and somebody on the loudspeakers keeps them company.
Whoever closes the browser finds everything as it was.

## Rules

**Reading.** A place names its finds: a name and a spot. Near one, a button at the bottom of the picture says what it is. A press opens
a page over the picture, and time stands still until it is closed. Everything can be read again.

**Opening.** A gate stops the hero until they open it with the same button. It may need a find first, such as keys. Without it, a
short message says so. An open gate stays open for the rest of the game.

**The voice.** A place names spots where the loudspeakers begin to speak. Each of them speaks once, line by line, at the bottom of the
picture. A line stays long enough for a slow reader. What is being said is finished before the next begins. Walking on to
another map ends it, and nothing that the player needs is said only there: the gate itself says that it is locked.

**Saving.** The game saves by itself every few seconds and when the page closes. It keeps the place and its world, the spot, the power to
turn the ground, and what was found, opened and heard. It does not save in the air, in the dark between two maps or
while ground is turned, because that spot may be solid later. Lamps and turned ground are not kept.

**The first screen.** The address of the game opens the chapter with "Start", or with "Continue" and "Start again" when there is a save.
A new game replaces the save within seconds. `?place=` opens one place to try it, without the first screen and without saving.

## Numbers

They live in `game/content/balance/story.json`.

| Value | Now | Reason |
| --- | --- | --- |
| `reach` | 1.9 m | The button shows before the hero touches the thing |
| `pace` | 14 letters per second | Slow for subtitles, because the player also walks |
| `shortest` | 2.8 s | A short line can still be noticed |
| `savesEvery` | 3 s | Losing 3 seconds does not hurt |

Example: a line of 70 letters stays for 5 seconds.

## Edge cases

- Two things within reach: the button is for the nearer one.
- The save comes from another version, is damaged, or names a place that no longer exists: the game offers only a new start.
- The browser refuses to store anything: the game says so once and goes on.
- Two windows of the game: the one that saved last counts.

## Controls, interface, sound and effects

| Action | Mouse | Keyboard | Gamepad | Finger |
| --- | --- | --- | --- | --- |
| Read, open, close a page | Press the button | F. Escape also closes | Upper button (Y) | Press the button |
| First screen | Press | Tab, Enter | Cross to choose, lower button (A) | Press |

Paper rustles, the gate creaks, a locked one refuses, and two notes announce the voice. Nobody speaks aloud.
Things to read are a little brighter than what is around them.

## Where things are

| Map | To read | Voice |
| --- | --- | --- |
| `underground` in Montreal | Work order, chalk on the rock | |
| `underground` in L'Envers | Map of the lines, keys, niches, scratches in the plaster. A gate closes the stairs | 5 times |
| `first-look` | A newspaper in Montreal, a cloth tag in L'Envers | |
| `mountain` in Montreal | Road closed | |
| `mountain` in L'Envers | Register of lost things, telescope, red thread | 3 times |

## Acceptance criteria

- [x] A test reaches every find, gate and voice on foot, and each has its texts in French and English
- [x] A test finds no way past the closed gate, and the keys on the near side of it
- [x] Each voice speaks once, and its lines follow each other
- [x] In the browser a page opens and closes with the key, the button and Escape
- [x] In the browser the gate refuses without the keys, and opens with them
- [x] After loading the page again, the right world, place and power are back, and so is what was found and opened
- [x] A damaged save, or one from another version, never stops the game
- [ ] A first-time player notices the things to read without being told (Matth)
- [ ] The voice is funny and kind, and the lines stay long enough (Matth)
- [ ] A native speaker has reviewed the Quebec French
- [ ] A real gamepad works on the first screen and with pages

## Open questions

- Whether pages need a list where the player can read them again later.
