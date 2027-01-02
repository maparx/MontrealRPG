# Status

**Phase:** L'Envers, phase 2 of 6: the whole journey in plain shapes ([plan](plans/lenvers.md)). Some checks of phase 1 wait for Matth.

The new direction is in the [game brief](design/brief.md). Its first path is laid out in simple shapes.

## Works today

- The game opens with a first screen and then the chapter. It saves by itself, so the player can go on later.
- The [test fight](https://maparx.github.io/MontrealRPG/?place=street-corner) on a snowy street corner has the light, fog, stone and snow of the prototype.
- The ground, weather, lamps and houses are data. Houses and street furniture are generated before release.
- The hero of L'Envers is a civilian in a wool coat, a yellow tuque and a scarf. Coat and scarf move like cloth.
- An armoured warrior with a greatsword is the hero of the test fight. Metal shines, and the cape and tabard move like cloth.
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
- The path of the first look, with a detailed mausoleum, angel and graves, in [Montreal](https://maparx.github.io/MontrealRPG/?place=first-look) and in
  [L'Envers](https://maparx.github.io/MontrealRPG/?place=first-look-envers). It leads to an overlook on the Oratoire. At the door of the
  mausoleum the hero crosses from one world into the other, and back. In L'Envers a gap splits the path, and the hero dashes over it.
- In L'Envers the hero can [turn the ground](design/systems/turning.md): a circle of it shows Montreal for 8 seconds, for the
  eye and for the feet. Draining a burning lamp makes the power ready again. A hedge of roots can only be passed this way.
- Along the route there are things to read, a locked gate, and a voice on loudspeakers as text, in French and English:
  [how it works](design/systems/reading-and-saving.md).
- The chapter starts [under the city](https://maparx.github.io/MontrealRPG/?place=underground), in plain shapes: a rail tunnel, stations and
  vaults, up to the cemetery. From there a side path leads to the [mountain](https://maparx.github.io/MontrealRPG/?place=mountain-envers),
  with a refuge, a road in bends, a view of a city, and the summit with its cross. The whole route can be walked.
  [Ways](design/systems/ways.md) lead from one map to the next with a short dark moment.
- A [district editor](https://maparx.github.io/MontrealRPG/editor.html) to move, add and remove things, paint the ground
  and play the result.

## Next

1. Matth plays the whole route from [its start](https://maparx.github.io/MontrealRPG/), and says where it drags or confuses, and
   whether the texts and the voice fit.
2. The end of the chapter in plain shapes: the boss on the summit (step 4 of phase 2). It needs a design document first.
3. Measure the path on a recent mid-range laptop, in Chrome and Firefox. The speed test has the path with turned ground.

Matth finds the movement and turning the ground nice and smooth on their phone.

## Not proven yet

- The speed on a recent mid-range laptop, [the reference](decisions/0012-speed-on-a-mid-range-laptop.md). Nobody has measured it. On Matth's old Mac,
  in Chrome at 1280 x 720, the detailed cemetery reached 35 frames per second with stops of up to 250 ms, and the quiet street
  32 without stops. That was before the rain, roots and ash.
  On an Android phone (Mali-G715) on 2026-12-31, with rain, roots and ash, the cemetery reached 59 at 1280 x 720 in phone
  quality, and its slowest frame took 34 ms. Computer quality at 1920 x 1080 reached 37 on the quiet street there. The crossing
  was not part of either test.
- The cost of turned ground on a real graphics card. Drawn in software, a picture with a circle took about 50% longer, and
  352 draw calls instead of 237.
- That the light of the Oratoire can guide the player while the dome itself is out of the picture.
- How the sounds are to listen to, now that the steps are quieter. Matth found them too loud on 24 December.
