# Status

**Phase:** custom engine, phase 2 of 7 ([plan](plans/custom-engine.md))

## Works today

- The game opens in the browser on a snowy street corner with the light, fog, stone and snow of the prototype.
- The ground, weather, lamps and houses are data. Houses and street furniture are generated before release.
- An imported knight walks to and fro and swings its sword in the same light, shadow and fog. Its cape moves
  like cloth. It is a stand-in.
- A fire burns in an iron basket with sparks and smoke, and lights what is near. The knight leaves prints in the snow.
- Wind, the fire, footsteps and the sword can be heard after the first click. A button or the M key turns sound off.
- A [gallery](https://maparx.github.io/MontrealRPG/gallery.html) of every model, and a
  [speed test](https://maparx.github.io/MontrealRPG/speed-test.html) that draws the same picture size on every device.
- Commands to play, test, picture and build it.
- Each merge publishes the game at <https://maparx.github.io/MontrealRPG/>
  ([how](reference/commands.md#the-public-website)).
- Checks on every pull request for the game, its draw calls and download size, code folders, documents and licences.

There is no player to control yet, and the camera does not move.

## Next

1. Compare pictures with approved ones automatically (phase 2).
2. Prove one fight (phase 3). This decides whether we keep this engine.

## Waiting on Matth

- The results of the speed test on their computer and phone.
- Whether the street corner looks close enough to the prototype.
- The new direction for the game, needed before phase 6. See [design/README.md](design/README.md).
- Where the art comes from, needed in phase 3.

## Not proven yet

- Frame rate. Matth finds the published game smooth on their phone (24 December), but nothing is measured yet and
  no computer has been tried.
- How the sounds are to listen to, now that the steps are quieter. Matth found them too loud on 24 December.
