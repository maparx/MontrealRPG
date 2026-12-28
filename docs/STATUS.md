# Status

**Phase:** custom engine, phase 5 of 7 ([plan](plans/custom-engine.md))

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
- The player moves the hero with mouse, finger, keyboard or gamepad, and the camera follows. A house that hides
  the hero opens.
- A test fight: 20 fiends attack in groups, at most 4 at once, and each falls after 3 strikes. It has health bars,
  sounds and sparks for hits, and starts again after a defeat or a victory.
- A [test area](https://maparx.github.io/MontrealRPG/?place=test-area&peaceful) of 500 by 500 metres that loads as the
  hero walks. Its avenues slope, and stairs lead down its banks. It has ponds
  and glass pavilions.
- A [Montreal street](https://maparx.github.io/MontrealRPG/?place=montreal-street&peaceful) with eight triplexes in four
  styles, with outdoor staircases and balconies.
- A [real block of the Plateau](https://maparx.github.io/MontrealRPG/?place=plateau-block&peaceful) around 1910 on a winter
  evening, laid out from the city's open data, with yards and an alley.
- The same block [in summer](https://maparx.github.io/MontrealRPG/?place=plateau-block&season=summer&peaceful). Any place
  can be shown in summer.
- A [district editor](https://maparx.github.io/MontrealRPG/editor.html) to move, add and remove things, paint the ground
  and play the result.

## Next

1. Whatever the walk through the test area on a phone shows (phase 4).
2. Matth's view of the street in both seasons, which ends phase 5. Then the brief for phase 6.

## Waiting on Matth

- Whether walking through the test area is smooth on their phone. The speed test measures it too.
- How the Plateau block looks in winter and in summer.
- The new direction for the game, needed before phase 6. See [design/README.md](design/README.md).
- How the warrior and the fiend look, and whether further characters are made the same way.

## Not proven yet

- Frame rate on a computer, which Matth does not need. A phone passes: see the [measurements](reference/engine.md#measured-speed).
- How the sounds are to listen to, now that the steps are quieter. Matth found them too loud on 24 December.
