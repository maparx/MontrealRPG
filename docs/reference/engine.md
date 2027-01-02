# Engine

Our own WebGL 2 engine in TypeScript. The reasons are in [decision 0005](../decisions/0005-custom-engine.md), and what
is still missing is in [the plan](../plans/custom-engine.md).

## Folders

Create a folder when its first file is needed. `scripts/check_project.py` enforces the last column.

| Folder | Holds | May use |
| --- | --- | --- |
| `game/src/core/` | Maths, repeatable randomness, the format of maps, height and collision | Nothing else |
| `game/src/engine/` | Drawing, animation and sound. Knows nothing about the game | `core` |
| `game/src/rules/` | Combat, loot, enemies and saves. Runs without a screen | `core` |
| `game/src/models/` | Code that generates models before release | `core` |
| `game/src/app/` | Starts the game, loads content, shows menus, turns game events into sound and effects | `core`, `engine`, `rules`, `content` |
| `game/src/tools/` | Editor, model gallery and import | Everything |
| `game/content/` | Data only: districts, balance values, light, weather, French and English text | |
| `game/assets/` | Art and sound files | |

Only `engine` may talk to WebGL. The app and the tools load content, then pass it down.

## Conventions

- Distances are in metres. As on a map, x points right and y points up the page. z points to the sky.
- Ground squares are 1.25 m wide, and one bay of a building covers one square.
- Generated models use small units inside: 36.2 units are one metre. `game/src/core/units.ts` holds these numbers.
- Figures face x when their turn is 0. glTF files have y pointing up, so the importer turns them.
- Colours in data are linear light from 0 to 1. The engine converts them for the screen.

## How a place is made

| Data in `game/content/` | Holds |
| --- | --- |
| `places/` | A map drawn with letters, the models that stand on it, and rules for scattering straw and stones |
| `ground/surfaces.json` | Each kind of ground: one of the engine's patterns, with its colour, snow, wetness, paving and fallen leaves |
| `looks/` | Sun, sky, fog, snow, wind and colour mood, and how each kind of lamp or fire shines |
| `sounds/sounds.json` | Each sound, as layers of tones and noise |
| `models/houses.json` | Houses to generate: bays, storeys and a seed that decides the rest |
| `models/figures.json` | Figures to import: their file, size and which of their animations the game uses |

`npm run dev` and `npm run build` first run `npm run models`. It turns the code in `game/src/models/` into
`game/public/models/street.bin`, and each imported figure into a file of its own. These files are not committed. It
takes a few seconds and only runs after a change.

A new pattern of ground or kind of material needs shader code. A new place, house or mood does not.

## Figures

`game/src/tools/import-figure.ts` reads one binary glTF file per figure. Export it with:

- one skeleton of at most 64 bones that move something, all under one root bone, without scaled bones
- one colour picture, and if wanted one picture each for bumps (tangent space, green up), surface (openness to the
  sky, roughness and metal, as in glTF) and glow. All parts of the figure share them
- animations with linear or stepped movement, which are stored at 30 poses per second
- weapons and helmets either bent by the skeleton or hanging from a bone

A cape or other loose piece can move like cloth. Name it under `cloth` in `figures.json`, with the height of its seam
and the capsules between bones that keep it out of the body. It must be a separate thing in the file that hangs from
one bone. `game/src/core/cloth.ts` moves it with the bone, the wind and gravity. A low `drag` makes it hang like heavy wool.

A figure that explores needs the clips `idle`, `walk`, `run`, `sprint` and `dash`, and no attack. A game only loads the figures that its
place names.

A small constant light in `figures.frag.glsl` keeps figures readable in the shade. The figures are
sculpted with code: see [Sculpted figures](sculpted-figures.md).

All copies of a figure are drawn in one draw call, each in its own pose. Each piece of cloth adds one. Every pose can blend several animations.

## Playing

`src/app/controls.ts` reads the mouse, a finger, the keyboard and a gamepad. `src/app/game.ts` turns that into a wish,
moves the rules on in steps of 1/60 second, and draws the hero between the last two steps. Movement therefore does not
depend on the frame rate. `models/obstacles.json` gives the radius in metres of things that stop a body, and houses block their
ground squares.

`src/rules/fight.ts` holds the whole fight and reports each swing, hit and fall. `src/app/animate.ts` turns a fighter into
animations, so that the weapon arrives when the rules count the hit. Add `?peaceful` to the address to walk without enemies.

Still frames and the speed test show a figure that follows from the time instead, so they always repeat.

## Sound

`game/src/core/synth.ts` computes every sound from its layers in `sounds.json` while the game loads. There are no sound
files yet. A look and a kind of lamp can name a `sound` that never stops. An animation in `figures.json` can name one
for each step or strike. Sounds get softer with distance from the middle of the view and come from their side of it.

Browsers allow sound only after a click or key press. The player's choice to turn it off is remembered. Still frames
have no sound and no sound button.

## How a frame is drawn

1. Paint new ground tiles, once each. The ones used last are kept. Then press the footprints near the camera into a map.
2. Draw the scene from the sun, for shadows.
3. Find the depth of everything that stands in the place, then store colour, normals and roughness without light.
   Knowing the depth first avoids working out surfaces that something else hides. They take the most time on a slow card.
4. Light the whole picture at once: sun, sky and lamps, then haze and mist.
5. Add halos, smoke, sparks, flames and snow, then glow, colour mood and smooth edges.

Pictures larger than 1920 x 1080 pixels in total are drawn at that size and enlarged. Phones use 1600 x 900.
Flames, sparks, smoke and snowflakes follow from the time alone, so the engine keeps no list of them. The app passes in
the figures and footprints anew for every frame. Cloth is the exception: it moves on from the frame before. The engine
finds it by the `id` of its figure. When cloth first appears, it is given a moment to settle, so still frames repeat.

Add `?time=5` to the address for one still frame, so that two pictures can be compared.

The picture is divided into 24 x 14 cells. `src/engine/lamp-lists.ts` lists the lamps that can reach each cell, so a pixel
only looks at a few of them. One picture shows up to 256 lamps, with at most 32 in a cell. In `lamps.json`, `castsShadow`
decides which kinds of lamp cast shadows.

When a building stands between the camera and the hero (`src/core/sight.ts`), the engine cuts a round opening into it.
Shaders that can skip pixels are slower on many graphics cards, so the engine uses that version only while a house is open.

A `Moment` can name a `turned` circle that shows another kept world. Both worlds are then drawn into the same picture, and
`turned.glsl` decides for each pixel which of them it belongs to. Light and colour mood run once for each world, and
`seam.frag.glsl` draws the edge. Only what stands near the circle uses the slower shaders. Obstacles follow the same circle
(`turned` in `src/rules/obstacles.ts`). Add `?place=first-look-envers&time=5&at=x,y&turned=2` for a still picture of it, and
`&drained` to drain a lamp beside the hero.

Everything that stands on a map is divided into squares of 15 m. `src/engine/squares.ts` plans which squares the camera
needs now, and which it may need soon. `src/engine/scenery.ts` loads at most one of the later ones per frame, and removes
squares far away. When the camera looks along the ground, it also loads squares in the distance, up to `sight` in
`look.ts` or the haze. Shadows of the sun then reach farther ahead.
Farther than 55 m from the camera, pieces use the rough version that also casts their shadow, and `src/engine/distant.ts`
leaves out small parts and joins leaves into fewer, larger ones. Add `?low` to the address to look at a place this way. The list of things and the ground itself stay in memory for the whole map, because they are small: the
test area of 500 by 500 metres takes 0.04 MB to download.

`src/tools/make-test-area.ts` lays out that test area. Add `?place=test-area` to the address to walk in it.
`src/tools/make-plateau-block.ts` lays out a real block for `?place=plateau-block`, from
[the city's open data](montreal.md#the-block-of-rue-fabre).

`src/tools/make-first-look.ts` lays out the path of the first look of L'Envers in simple shapes, for `?place=first-look` and
`?place=first-look-envers`. Both worlds share the land, the stones and the trees. Its `overlooks` say where the camera lowers
(`src/app/overlook.ts`). `&time=5&at=30,40` shows a still picture of the hero at a spot, in metres. The distant dome is small and
stands about 90 metres past the overlook, because things farther than 140 metres are not drawn at the lower detail.

The renderer can keep a second place beside the one it draws (`addWorld`). Both use the same models. `getReady` loads one tile or
square of it per frame, `enter` switches to it, and `crossing.frag.glsl` leads over from the last picture. A place file names the
spot and the other place under `crossing`. `src/app/crossing-over.ts` runs it: see [the design](../design/systems/crossing.md).
Add `&crossed=0.5` to a still picture to see it halfway.

A place file can name `ways` to other maps. `src/app/journey.ts` runs them: it fades to dark, lets the street `move` to the next place,
and waits until its surroundings are ready. `removeWorld` gives the memory of the old maps back. `src/tools/carve.ts` lays out plain
floors that steep land closes on every side, low towards the camera. `src/tools/make-underground.ts` and `make-mountain.ts` use it for `?place=underground` and
`?place=mountain`, each with a second world that ends in `-envers`, with the plain shapes of `src/models/route-blocks.ts`. `tests/route.test.ts` walks every map of the route.

A place file can name a `story`: `finds` to read, `gates` to open and `voices` to hear. `src/rules/story.ts` has the rules and
`src/app/story.ts` shows them, with the texts of `content/text/chapter.*.json`. Gates come last in the list of things on a map, so that
`renderer.swap` can put the open one in place. `src/app/save.ts` keeps how far the hero is in the browser. Without `?place=`, the
address opens `src/app/start-screen.ts` and then the chapter. See [the design](../design/systems/reading-and-saving.md).

A place with `movement` is explored instead of fought in: `src/rules/explorer.ts` moves the hero there, with sprint, dodge or dash.
Its `gaps` name the two landings of each strip that only a dash can cross. The land itself is lower there, which stops walkers.
See [the design](../design/systems/movement.md). `&at=30,40` also starts a game on another spot.

A map can have a height for each corner of its ground squares (`heights` in the place file). `src/core/terrain.ts` and
`src/engine/shaders/land.glsl` calculate the height between the corners in the same way, so change both together.
Buildings need level ground. Stairs are a model on an even slope: the ground under them uses the surface `steps`, which
lies too low to show, and its `lift` says how high a body stands.

Water and glass are drawn over the lit picture, water first. A place file lists sheets of `water` with a level, and the
land below that level is the bed. Panes are blades made of the material `glass`. Water and glass do not show in each
other, cast no shadow and mirror only the sky, the sun and the lamps. `lighting.glsl` holds the light that they share
with solid surfaces.

In a place file, `at` is the corner of a building's ground with the lowest x and y, and `turn` a whole number of quarters.

Houses come from recipes in `content/models/houses.json` and `content/models/triplexes.json`. A triplex recipe picks the
storeys, wall, colours, crown and stairs, and `src/models/triplex.ts` puts it together from the pieces in `plex-pieces.ts`. Its
`solids` stop bodies outside the walls, at the stairs and back galleries. A place file can name a `look`, which is its light and weather.

Places are drawn up in winter. `content/looks/seasons.json` says what another season changes: the light, some surfaces of
the ground, how many plants grow, and which file of models to load. `src/tools/bake-models.ts` builds the models once
for each season, and `src/models/season.ts` takes off snow and ice. A model with leaves has a `crown`, and opens like a
house when it hides the hero.

Ground tiles come in seven sizes, from 10 to 640 metres, with the same number of pixels. `src/engine/ground-tiles.ts` picks
small ones nearby and large ones far away, up to the haze or 1,000 metres. When memory is short, they get coarser
everywhere, but no ground is missing. A tile is painted once, which takes long. After the first picture, the engine
paints one tile per frame, also for ground that may soon come into view. Until then a larger tile stands in. `src/engine/ground-heights.ts` paints
smaller pictures for the heights, and the graphics card sends them back a few frames later, so the game does not wait.

Every question to the graphics card, such as `getParameter` or `checkFramebufferStatus`, waits until the card has caught up.
On a busy card that takes several frames, so the engine asks all of them before the first picture. Browser tests watch this.
The same goes for shaders: the engine finishes all of them before the first picture, because that can take a quarter of a second.

## Pages for making the game

- `gallery.html` shows every model and figure in the light of the game. `gallery.html#tree` opens one of them, and new
  models appear by themselves.
- `speed-test.html` draws the street corner at 1280 x 720, 1600 x 900 and 1920 x 1080, quiet and during a fight with 20
  enemies, and then a trip across the test area. It reports the frame rate, the slowest frames and the time that one frame needs. When the
  slowest frames are long but their processor time is short, the graphics card or the browser is the cause. The time per frame shows how much room is left when the screen limits the
  frame rate.

- `editor.html` changes a place while showing it in the light of the game. `editor.html?place=plateau-block` opens one of them.
  `src/tools/edit-place.ts` holds its rules. Changes are kept in the browser, one set for each place, and
  `?place=plateau-block&draft` plays them. A saved file belongs in `content/places/`: see the `build-district` skill.
  `Renderer.change` shows the new map and repaints only the ground near the change.

All are published with the game.

## Measured speed

Results of `speed-test.html` for the quiet street. Up to 29 December, the engine did not yet look for the depth first.

| Date | Graphics | Quality | Frames per second | Slowest 1% | One frame |
| --- | --- | --- | --- | --- | --- |
| 2026-12-25 | Phone, Mali-G715 | Phone, 1600 x 900 | 47 (target 30) | 50.4 ms | 23.3 ms |
| 2026-12-25 | Phone, Mali-G715 | Computer, 1920 x 1080 | 33 (no target on a phone) | 100.9 ms | 34.5 ms |
| 2026-12-29 | Laptop, Intel | Phone, 1600 x 900 | 17 (target 30) | 122.3 ms | 64.0 ms |
| 2026-12-29 | Laptop, Intel | Computer, 1920 x 1080 | 11 (target 60) | 183.8 ms | 100.0 ms |
| 2026-12-30 | Laptop, Intel UHD 617, Chrome | Phone, 1280 x 720 | 33 (target 30) | 34.2 ms | 38.7 ms |
| 2026-12-30 | Laptop, Intel UHD 617, Chrome | Phone, 1600 x 900 | 21 (target 30) | 50.9 ms | 53.5 ms |
| 2026-12-30 | Laptop, Intel UHD 617, Chrome | Computer, 1920 x 1080 | 12 (target 60) | 100.7 ms | 89.7 ms |
| 2026-12-31 | Phone, Mali-G715 | Phone, 1280 x 720 | 59 (target 30) | 17.0 ms | 23.4 ms |
| 2026-12-31 | Phone, Mali-G715 | Phone, 1600 x 900 | 59 (target 30) | 17.0 ms | 25.7 ms |
| 2026-12-31 | Phone, Mali-G715 | Computer, 1920 x 1080 | 37 (no target on a phone) | 84.0 ms | 34.4 ms |

On 30 December, the other scenes at 1280 x 720 on that laptop, with version 220818b:

| Scene | Frames per second | Slowest 1% | Slowest 1%, processor only | One frame |
| --- | --- | --- | --- | --- |
| Cemetery path | 39 | 149.4 ms | 73.5 ms | 34.2 ms |
| Fight | 31 | 34.3 ms | 9.9 ms | 40.8 ms |
| Large map | 60 | 17.5 ms | 7.6 ms | 26.8 ms |


On the phone at phone quality, 10 ms of the 33 ms for each frame remain for a fight. The slowest frames miss the target.

## Tools

Versions are fixed in `game/package.json`.

| Tool | Used for | Licence |
| --- | --- | --- |
| TypeScript | Language and type checks | Apache 2.0 |
| Vite | Local server and builds | MIT |
| Vitest | Tests without a browser | MIT |
| Playwright | Tests and pictures in a browser | Apache 2.0 |

Playwright stays on the version whose browser is installed in our cloud workspaces.

## Libraries shipped with the game

None yet. List each one here with its purpose, licence and download size.

## Browser limits

- The game needs WebGL 2 and says so when it is missing.
- WebGPU is not required. On Linux it works [only with some browsers and graphics
  cards](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status).
- WebGL 2 only guarantees images up to 2,048 pixels wide, so large maps cannot live in one image.
