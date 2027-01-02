# System: ways between maps

- **Status:** Draft
- **Updated:** 2027-01-02
- **Pillar served:** the same place, changed
- **Depends on:** the [crossing](crossing.md), the [movement](movement.md) and [turning the ground](turning.md)

The chapter is a chain of maps. This describes how the hero walks from one into the next. All numbers are assumptions until
Matth has tried them.

## Purpose

The journey feels like one walk. The player goes through a door or up a flight of stairs, it gets dark for a moment, and they
stand on the other end of it.

## Rules

- A place can name several ways. Each has a spot, a reach, the name of the next place, and where the hero arrives there.
- Coming within `reach` of the spot takes the hero. No key is needed, so it works with every kind of control.
- Time stops and the picture gets dark within `fade`. It gets light again once the ground and the things around the hero are
  there. The page does not load anew, so sound, full screen and the chosen camera distance stay.
- The next places load as soon as the hero enters a map.
- After an arrival no way works until the hero has gone `leave` metres away from all of them.
- A way belongs to one world. The next place may be in either world.
- What lies behind the hero is forgotten: drained lamps burn again, and the ground that was turned lies as before.

## The power to turn the ground

- A hero who walked into L'Envers can't turn the ground yet. They can from the moment they have crossed between two worlds of
  a map that allows it. So they have to stand on both sides once, at the mausoleum, before the hedge behind it opens.
- The power stays for the rest of the journey.
- Opening such a place by its address gives the power at once, for tests and for trying it.

## Numbers

They live in `game/content/balance/ways.json`.

| Value | Now | Reason |
| --- | --- | --- |
| `fade` | 0.5 s | Long enough to read as a door, too short to wait for |
| `leave` | 1.5 m beyond the reach | One step back does not lead back by accident |

Example: an exit has a reach of 1.2 m. A hero who arrives on it has to go 2.7 m away before it takes them again.

## Edge cases

- The next place has not loaded yet: the picture stays dark until it has. After a failure the game asks again every 2 seconds.
- The ground of the next place takes long to paint: after 3 seconds the picture gets light anyway, and the rest appears in view.
- A press during the dark moment is forgotten.
- A way and a crossing in the same spot: not allowed. Keep them at least 5 metres apart.

## Controls, interface, sound and effects

There is no prompt and no sound of its own yet. Reduced motion needs no change, because nothing moves.

## The maps

| Map | What the player does |
| --- | --- |
| `underground` | Walks a rail tunnel in Montreal to a wall that tears, then through stations and vaults of L'Envers to the surface |
| `first-look` | Crosses at the mausoleum, learns to turn the ground, and reaches the overlook. A side path leads on, in both worlds |
| `mountain` in Montreal | Sees the dark cross on the hill, and finds the road closed by roots. The only way is back |
| `mountain` in L'Envers | Passes a refuge, climbs the road, sees the city from a terrace, and follows a trail to the summit |

Turning the ground is needed four times: at the hedge in the cemetery, at a road that has fallen away, at roots across the road,
and at rocks across the trail. A lamp burns near each of them. A fifth spot, a split in the road, can be dashed over or turned.

The shortest way without a stop is about 850 metres, or 4 minutes at a run. Looking around, reading and the end of the chapter
have to fill the rest of the 20 minutes.

## Acceptance criteria

- [x] A test walks each map of the route from its entrance to its exit by the rules of the game
- [x] No map can be left except by its ways, and a test searches every spot that the hero can reach
- [x] In the browser a way leads to the next map without loading the page again
- [x] In the browser the power to turn the ground appears only after the hero has crossed
- [x] A test climbs the mountain by turning the ground three times, and finds no other way past any of the three
- [x] Every way leads to a place that exists, and the hero arrives on free ground
- [ ] The dark moment feels like a door, and not like waiting (Matth)
