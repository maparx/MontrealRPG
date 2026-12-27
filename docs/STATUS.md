# Status

**Phase:** custom engine, phase 3 of 7 ([plan](plans/custom-engine.md))

## Works today

- The game opens in the browser on a snowy street corner with the light, fog, stone and snow of the prototype.
- The ground, weather, lamps and houses are data. Houses and street furniture are generated before release.
- An armoured warrior with a greatsword is the hero. Metal shines, and the cape and tabard move like cloth.
- The enemies are fiends: horned, clawed, with embers under burnt skin.
  [How they are made](reference/sculpted-figures.md).
- A fire burns in an iron basket with sparks and smoke, and lights what is near. The hero leaves prints in the snow.
- Wind, the fire and footsteps can be heard after the first click. A button or the M key turns sound off.
- A [gallery](https://maparx.github.io/MontrealRPG/gallery.html) of every model, and a
  [speed test](https://maparx.github.io/MontrealRPG/speed-test.html) that draws the same picture size on every device.
- Commands to play, test, picture and build it.
- Each merge publishes the game at <https://maparx.github.io/MontrealRPG/>
  ([how](reference/commands.md#the-public-website)).
- Checks on every pull request for the game, its look compared with approved pictures, its draw calls and download
  size, code folders, documents and licences.
- The player moves the hero with mouse, finger, keyboard or gamepad, and the camera follows.
- A test fight: 20 fiends attack in groups, at most 4 at once, and each falls after 3 strikes. It has health bars,
  sounds for hits, and starts again after a defeat or a victory.

## Next

1. Find the cause of the slowest frames, once a phone and a computer have run the new speed test (phase 3).
2. Add sparks to the hits and light more lamps (phase 3).
3. Decide whether we keep this engine, once Matth has played the fight.

## Waiting on Matth

- The results of the new speed test, which includes the fight, on their computer and phone.
- How the test fight feels: running, hits, difficulty and sounds.
- The new direction for the game, needed before phase 6. See [design/README.md](design/README.md).
- How the warrior and the fiend look, and whether further characters are made the same way.

## Not proven yet

- Frame rate on a computer. A phone passes: see the [measurements](reference/engine.md#measured-speed).
- How the sounds are to listen to, now that the steps are quieter. Matth found them too loud on 24 December.
