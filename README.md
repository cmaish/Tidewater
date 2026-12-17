# Tidewater

A quiet tilt-shift puzzle about draining a flooded seaside town, one sluice gate at a time.

Saltmere sits on a hillside above its harbour, and the sea has come in over everything. Each district is a
little diorama of terraced streets held behind walls, sills, weirs and gates. Open the right gates in the
right order and the water steps down the town and back out to sea; the streets dry, colour comes back, the
shutters open and people come home.

There are no timers, move limits, fail states or scores. Rewind is unlimited. Every puzzle is handcrafted and
checked by a solver.

This milestone is one fully polished district, **Harbour Steps** (the tutorial, sluice gates only), with:

- a title screen;
- the story moment: Ada Fenn's first letter, found on the harbour master's desk;
- a soft "to be continued" ending that shows Mill Row, further up the valley, still under water.

Built with Vite, TypeScript and Three.js; no engine. All geometry is made from code primitives, the material
textures are painted by a script, and all sound is synthesised with Web Audio. It installs as a PWA and plays
offline.

## Run it

```sh
npm install
npm run dev          # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload, listening on your LAN too (`--host`). |
| `npm test` | Unit tests: water simulation, solver, game rules and saves, district data, walkways. |
| `npm run solve` | Solver CLI: checks every beat of every district and writes `docs/solver-report.md`. |
| `npm run typecheck` | TypeScript, no emit. |
| `npm run build` | Typecheck, then a production build into `dist/` with the service worker. |
| `npm run preview` | Serve `dist/` locally (also on your LAN). |
| `npm run icons` | Regenerate the app icons in `public/icons/` (drawn in code). |
| `npm run textures` | Repaint the material textures in `src/assets/textures/` (Python 3 with numpy and Pillow). |
| `npm run build:artifact` | One self-contained HTML file (`dist-artifact/tidewater.html`): script, styles, fonts and textures inline, no service worker. |
| `npm run build:tilt-artifact` | The same for the tilt-the-table prototype (`dist-tilt/tilt.html`). |
| `npm run shots` | Phone-sized screenshots through Playwright (needs `npm run dev` running; see `scripts/shots.mjs`). |

**Controls:**

- Drag to pan; pinch to zoom.
- Twist two fingers to turn the table. It snaps to four angles.
- Tap a gate to open or close it.
- On a computer: mouse wheel zooms, right-drag turns, arrows or WASD pan, `+`/`-` zoom, `Q`/`E` turn.

**Debug overlay:** shows basin ids, water levels, sills, gate states, FPS and draw calls. Open it in any of
these ways:

- add `?debug` to the URL;
- press the backtick key;
- tap the top-left corner five times quickly;
- hold three fingers on the screen for a second.

**Other URL options:**

- `?play` skips the title card. So does `?shots`, which the screenshot script uses.
- For testing, `window.__tw` has hooks such as `finish()`, `evening()`, `look(x, z, zoom)` and `tapGate(id)`.
- `?tilt` opens the tilt-the-table prototype instead of the game (see below); `?tilt=4` opens its fourth table.

**Tilt prototype:** an experiment with a different kind of play. The whole table tilts and the water sloshes
across it. To tilt, drag anywhere (the further you drag, the steeper the tilt), use the arrows or WASD, or tap
"Use motion" to tilt the phone itself. Wake every wheel without wetting the goods. The ↺ button starts the table
again; the numbered buttons under the title switch tables, and they remember which tables you've finished, and
which you finished dry. There are ten, each built around one idea:

1. **Mill Steps:** slosh a mill pond down three terraces through three wheels, then rock the harbour to keep the
   last one turning. Keep the flour dry.
2. **Weavers' Flume:** steer the water round the corners of a zigzag flume and through a one-cell gap. Tilt
   straight into a corner and it goes over the wall onto the cloth.
3. **Hay Meadow:** pour a lake out through three races, easing each tilt off; let go at once and the rebound
   swamps the haystacks on their hummocks.
4. **Paper Mill:** each wheel lifts a sluice gate. The first opens the dam, so lean away from the rush.
5. **Snail Garden:** stir the table in circles to chase water round a loop of rill, in time with it.
6. **Rocking Weir:** no tilt is steep enough to top the weirs. Rock the table in time with the pond's own slosh.
7. **Tide Mill:** the tide comes and goes. Fill the ponds at high water, empty them at low, and keep off the
   salt pans while the sea is up.
8. **Brewery Yards:** two bodies of water and one table. Move them in the right order.
9. **Printer's Stairs:** carry the water up a stone stair, leaning harder as it climbs, but not so hard that it
   arrives at the top in a rush.
10. **Harbour Lights:** at dusk, everything at once: bring the tide in, open the gates, float the lanterns and send
    them out to sea.

The code is in `src/tilt/`. The main files:

- `TiltSim.ts`: a shallow-water solver on a 40×56 grid.
- `TiltGame.ts`: the rules (wheel power, wet goods, gates, the tide), shared by the game and the tests.
- `table.ts`: the table format; the tables themselves are in `tables/`.
- `TiltView.ts`: the table and its props. `TiltWater.ts`: the water surface.
- `goods.ts`: the stacks of goods. `bootTilt.ts`: the loop and HUD.

A table is a character map with a legend of heights. It also lists its wheels, the goods to keep dry, its starting
water, gates, tide, lamps, debris, a known `solution` and a hasty `blunder`, plus a `decorate` function for
houses and trees.

The tests check three things for every table:

- its water sits still when the table is level;
- its solution wakes every wheel with the goods dry;
- its blunder gets something wet.

The prototype shares the renderer, sky, textures and audio with the game.

## Test on a phone over your LAN

1. Put the phone on the same Wi-Fi as your computer.
2. Run `npm run dev`. Vite prints a `Network:` address such as `http://192.168.1.23:5173`.
3. Open that address on the phone. If it doesn't load, allow Node through your computer's firewall.

On a plain-HTTP LAN address the game plays normally, but phones only install a PWA and run its service worker
over HTTPS (or on `localhost`). To test installing and offline play on a device, deploy a build to any HTTPS
static host (below), or serve `npm run preview` through an HTTPS tunnel.

- **iOS:** Safari → Share → Add to Home Screen.
- **Android:** Chrome offers Install, or use ⋮ → Add to Home screen.

Once installed it opens full screen and plays with no network. Progress is saved on the device, in
`localStorage`.

## Deploy (static)

```sh
npm run build
```

Upload the contents of `dist/` to any static host, such as Netlify, Cloudflare Pages, GitHub Pages, S3 or
nginx. Asset paths are relative (`base: './'`), so it works from a sub-folder too. Serve it over HTTPS so it
can be installed.

The service worker precaches everything: the code, the fonts and the icons. One visit online is enough to
play offline. A new build replaces the cached one on the next visit.

## Adding a district

A district is pure data: no code changes are needed. Copy `src/data/districts/mill-row.ts`, the small
example, and list the new district in `src/data/town.ts`.

1. **Map** (`map` and `legend`): one character per 1×1 cell, rows from uphill (north) to the sea (south).
   - A legend entry is either `{ land: height, surface }` or `{ basin: id }`.
   - Covered storage, such as cisterns and undercrofts, takes `cover: slabHeight`.
   - Walls are built automatically wherever neighbouring cells differ in height or basin.
2. **Basins** (`basins`): `street` (must end up dry), `storage` (may hold water) or `sea`.
   - Set the `floor`, starting `level` and `rim` of each.
   - Area defaults to the number of map cells it covers.
3. **Connections** (`connections`): a `gate` (tap to toggle) or a `weir` (always open). Each one has:
   - the two basins it joins (`a`, `b`);
   - its `sill` height;
   - where it sits: the cell `at` and which `side` of that cell.

   Water flows from whichever side is higher, down to the sill.
4. **Beats** (`beats`): the sub-puzzles in play order. Each one lists:
   - the `streets` that must drain;
   - the `gates` the player may use;
   - a one-line `caption`;
   - a camera `focus`.

   Mark early teaching beats `tutorial: true`.
5. **Dressing:**
   - `houses` (footprint, height, roof, colours, `lit` windows);
   - `props` (lamps, trees, steps, boats, laundry and more; see `PropKind` in `src/data/types.ts`);
   - `villagers` with `waypoints` and routines;
   - `finale`: a timed list of events such as pour, dry wave, shutters, lanterns, villagers, boats, music,
     camera and letter;
   - optionally a `foundObject` letter. The text lives in `src/story/letters.ts`.
6. **Check it:**
   - `npm test` validates the data: ids, cells on the map, walkable routines, finale names.
   - `npm run solve` must report every beat solvable. It flags beats shorter than 3 moves (allowed for
     tutorials) and lists soft-locks for review. Soft-locks are allowed, because rewind is unlimited.
   - Then `npm run dev` and look at it. Add `?debug` to see basin ids and levels over the diorama.

Set `preview: true` to show a district on the table, still flooded, before it's playable (as Mill Row is now).

## Sound

Every sound is synthesised at runtime (`src/audio/AudioEngine.ts`):

- gate clunks and ratchets;
- pours and the harbour lapping;
- gulls and the chapel bell;
- a sparse piano motif that fills out as the town is restored.

To use recorded files instead, put them in `public/audio/` and map names to paths in `src/audio/sounds.ts`.
Any sound left unmapped stays synthesised.

## How it works

- **Water model** (`src/sim`): a graph of basins joined by sills, weirs and gates, with an infinite sea.
  - Flow is deterministic and always settles.
  - Puzzle logic and the solver only ever look at settled states.
  - The hint shimmers the next gate on a shortest solution from where you are.
- **Rendering** (`src/render`):
  - One merged, vertex-coloured mesh per district.
  - Painted materials (`scripts/textures.py`): tileable colour and relief maps for ashlar, plaster, flagstones,
    setts, planks, clay pantiles, slates, grass, soil and gravel, in two WebP atlases. The shared shader picks a
    layer and projection per face, tints it with the surface's own colour and bends the lighting by the relief.
    Repaint them, or drop in images of the same 4×3 layout, to restyle the town.
  - The same shader adds ivy, wet mud that dries behind the falling water, caustics on submerged surfaces and
    the faded colour of unrestored streets.
  - Each frame draws the opaque scene first (MSAA, with its depth kept as a texture), works out ambient
    occlusion from that depth at half resolution, then draws the transparent layer over it.
  - The water samples the scene behind it: refraction bent by the waves, absorption by the thickness of water
    along the view (clear shallows turn teal, depths blue-green), screen-space reflections of walls and gates
    with the sky behind, Fresnel, glitter, and foam where it meets walls and under pours. Glass-tank
    cross-sections show the water body at the cut-away.
  - Gates, shutters, villagers, boats and laundry are animated through uniform arrays, so each is one draw call.
  - Post-processing: tilt-shift blur, grade, bloom and vignette.
  - About 20 draw calls for the scene, plus a few full-screen passes. Pixel ratio is capped at 2. If frames run
    slow it drops resolution, then turns ambient occlusion off.
- **Saves**: `localStorage` key `tidewater:v1`. Each district stores its beat, the state it entered that beat
  in, and the moves made since, so a reload replays to exactly where you were.

## Ánimas (a separate tilt-shift diorama)

`animas/` is a second, standalone PWA: **Ánimas**, six tiny living models from one invented country on the Night
of the Dead, each on its own walnut plinth with a brass plate. Everything is modelled in code, and every scene,
name and character is original.

| # | Scene | What is on the table |
|---|-------|----------------------|
| 1 | **Mercado del Alba** | a flower market opening at dawn: an iron-and-glass hall with sunbeams through grimy panes, stalls of marigolds and cockscomb, a flatbed truck being unloaded, a cargo tricycle, wet cobbles being washed down, a pink corner house with awnings, laundry and a cat on the roof |
| 2 | **Palenque de la Loma** | a hillside agave distillery at sundown: blue agave rows and a harvester, a palapa still house with copper and clay stills, the smoking earth oven, a donkey at the stone mill, a loaded cart by the gate, a hammock, hens and a sleeping cat |
| 3 | **Canal de las Flores** | painted pleasure boats on a garden canal at dusk, with a band of four and diners aboard, a food seller's canoe with a glowing brazier, ducks and lily pads, flower and vegetable plots, a footbridge hung with papel picado, fireflies |
| 4 | **La Última Ola** | a foggy harbour (the default): an art-deco cantina in pink neon you can see into, a hotel with lit rooms, a quay of fish boxes, nets and lobster pots, two boats, an ofrenda, a sweeping lighthouse beam, calaca townsfolk |
| 5 | **Cine Lucero** | a rainy boulevard outside a deco picture palace at the late show: a chasing marquee, wet reflections, umbrellas, an old sedan, a newspaper kiosk and phone box, a steamy café with its customers, lit flats and fire escapes |
| 6 | **La Velación** | a candlelit vigil on a terraced hillside cemetery: a chapel and a gothic family tomb with stained glass, graves dressed with candles, bread and marigold arches, copal smoke, families keeping watch, a grandfather with his guitar |

```sh
npm run animas          # dev server, http://localhost:5173 (also on your LAN)
npm run animas:build    # typecheck + production build with service worker into dist-animas/
npm run animas:preview  # serve dist-animas/
npm run animas:artifact # one self-contained HTML file: dist-animas-artifact/animas.html
npm run animas:icons    # redraw animas/public/icons/ (Playwright Chromium)
```

**Controls.** The arrows by the title (or `←` / `→`) step through the scenes, and the grid button lists them;
each scene has its own address (`#mercado`, `#palenque`, `#canal`, `#puerto`, `#cine`, `#velacion`) and is
loaded only when opened. Drag to orbit, pinch or scroll to zoom. Tap anything to focus the lens on it;
double-tap to refocus on the whole model. It drifts slowly round by itself after a few seconds idle. The buttons cycle the
slow orbit, the lens (strong / gentle / no tilt-shift) and fullscreen; `h` hides the interface.
`?q=low` forces the light quality tier, `?fixed` turns off adaptive resolution.

**Rendering** (`animas/src/pipeline.ts`): a custom WebGL2 chain on Three.js. Physically lit HDR scene with
soft shadows from each scene's key light (moon, sunset, dawn) and its lamps, candles and fires;
image-based reflections from a prefiltered sky made per scene; screen-space ambient occlusion; a planar mirror pass for
water and wet streets (refraction, absorption, wave-distorted reflection streaks, glints); a layer of volumetric
effects (fog banks, light beams, flames, smoke, halos); scatter-as-gather bokeh depth of field for the
tilt-shift; a bloom chain with film halation; and an AgX filmic tone map, in-focus micro-contrast, grade, vignette
and grain. The ambient occlusion has a second, small radius for contact shadows where things meet.

**Scenes** live in `animas/src/scenes/`, one folder (or file) each, registered in `scenes/index.ts`. A scene
exports `build(ctx)` and returns its parts, the default view and its grade; shared kit (plinth, sky, water,
lights, fog, smoke, halos, papel picado, instruments, calaca figures) comes from `animas/src/common/`. The figures
(`common/figure/`) are skinned calacas with a sculpted skull and hinged jaw, jointed bone hands, and tailored
clothes and hats that follow the pose.

## Rumbline (a second diorama set on the same engine)

`rumbline/` is a third PWA: **Rumbline**, six tiny models of an invented pirate archipelago, in the same
tilt-shift style as Ánimas. Every island, ship, sign, flag and sailor is original.

| # | Scene | What is on the table |
|---|-------|----------------------|
| 1 | **The Gilded Gull** (`#wreck`) | salvage on the reef at sunrise: a small galleon broken on the coral with her gilded gull figurehead, a yard rigged as a derrick swinging a chest up into the salvagers' boat, their camp on a sandbar cay with what the reef gave back laid out on a tarpaulin, tide pools with crabs, surf on the outer reef, gulls, morning mist |
| 2 | **Careen Cove** (`#careen`) | a brig hauled down on her side in a horseshoe cove, her weedy bottom turned to the sun while the crew scrape and tar it; heaving tackles to the palms, her guns and stores on the beach under a sailcloth awning, the cook's fire, a lookout on the rocky point |
| 3 | **Tallow Point** (`#shipyard`) | a new sloop on the slipway at noon: the hull half-planked on its keel blocks inside scaffolding, the yard at work (pit saw, adze, carver, caulkers, auger, capstan, steam box, tar pot), the workshop and smithy under the palms, the timber yard, and the last sloop the yard built being painted at the jetty |
| 4 | **The Barnacle & Bell** (`#stilts`, the default) | a tavern on stilts over a turquoise lagoon in the golden afternoon: drinkers on the deck, a fiddler by the bell, the landlady sweeping, a man fishing, a child jumping off the net-maker's hut, the cook at the hearth, a market raft, a jolly boat rowing in, children in a canoe, a sloop at anchor |
| 5 | **Fort Saltpetre** (`#fort`) | the evening gun on the old headland at sunset: a coral-stone bastion with a palisaded breach and a fig growing out of it, the garrison lowering the flag as a gun crew fires the evening gun, surf on the rocks, a crescent of town roofs and a jetty, a brig and a sloop at anchor with their first lanterns lit, canoes paddling home |
| 6 | **Lantern Creek** (`#mangrove`) | smugglers in the mangroves by moonlight: a jolly boat unloaded hand to hand into a cave under a limestone bluff, lanterns over stacked kegs, a lookout signalling a dark-sailed sloop, fireflies and a heron |

```sh
npm run rumbline          # dev server (also on your LAN)
npm run rumbline:build    # typecheck + production build with service worker into dist-rumbline/
npm run rumbline:preview  # serve dist-rumbline/
npm run rumbline:artifact # one self-contained HTML file: dist-rumbline-artifact/rumbline.html
npm run rumbline:icons    # redraw rumbline/public/icons/ (Playwright Chromium)
```

The controls are the same as Ánimas. Rumbline reuses the whole engine (`animas/src/`: the render pipeline,
diorama, interface, plinth, sky and the figure system), which takes its scene list and name from an `AppConfig`;
`rumbline/src/main.ts` passes its own. Its pirate kit lives in `rumbline/src/kit/`: lighting presets by
time of day, a shallow tropical sea with caustics, surf and swell, islands and rocks, palms and other greenery,
ships from a canoe to a galleon (planked hulls, rigging, sails, flags, wrecks), props, gulls, crabs and chickens.
The figures are the same skinned rig as the calacas, dressed as people: hats, coats, sashes, beards, peg legs,
hooks, parrots and cutlasses. Two address-only workbenches show the kit (`#kit`) and the crew (`#crew`).

## Layout

```
src/
  sim/      water network, settle, solver (pure TS, unit tested)
  data/     district definitions, compiler and validation, walkways
  game/     rules: beats, moves, rewind, hints, saves
  render/   diorama, water, gates, houses, pours, villagers, sky, post-processing
  input/    camera rig and touch gestures
  audio/    Web Audio engine and the sound list
  assets/   painted material textures
  story/    letters
  ui/       HUD, title, menu, letter, end card, debug overlay
  app/      boot, play loop, finale
  tilt/     the tilt-the-table prototype
animas/     the Ánimas diorama and the shared diorama engine (its own PWA: index.html, public/, src/)
rumbline/   the Rumbline diorama (its own PWA, on the Ánimas engine)
scripts/    solver CLI, texture painter, icon generator, screenshot script, artifact inliner
docs/       solver report
```
