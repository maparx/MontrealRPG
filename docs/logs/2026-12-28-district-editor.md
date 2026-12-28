# District editor

- **Date:** 2026-12-28
- **Plan or task:** [Custom engine](../plans/custom-engine.md), phase 5, fourth part

## Changed

- `editor.html` shows a place in the light of the game. Things can be selected, moved, turned, added and removed, and
  the ground can be painted. Every step can be undone.
- It refuses buildings that overlap, leave the map or cover the hero's start.
- Changes stay in the browser, one set for each place. They can be played at once, saved as a file and opened again.
- The engine can show a changed map without loading again, and only repaints the ground near the change.
- Two new skills describe how to build a piece of the kit and a district.

## Checked

- By test without a screen: each kind of change, undo, refused mistakes, selecting what is in front, and that a saved place
  reads back the same.
- In a browser: adding, moving, undoing, loading the page again, saving, playing and starting over.
- By eye: a moved lamp takes its light along, and undoing everything brings back the first picture.
- On the Plateau block, one change takes about 10 ms of the processor here, without the drawing.

## Remaining

- The editor cannot change the size, the height of the land, the hero's start or the kinds of ground in a map.
- It does not warn about small things inside a house, or branches that touch a balcony.
- Names of models and ground are the English names from the code.
- It has not been tried on a real computer or phone. A phone can zoom only with a mouse wheel, so it is for the computer.
