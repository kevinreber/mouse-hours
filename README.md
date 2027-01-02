# Mouse Hours

A 3D browser adventure played through the eyes of Pip, a mouse in New York. Raid Apartment 4B, dodge taxis and a bodega cat, and make deals with rats, squirrels and pigeons to put a midwinter feast together.

Play it at https://mouse-hours.vercel.app

## Run it

There is no build step. Serve the folder and open it:

```
npx http-server -c-1
```

It needs a server because browsers block JavaScript modules opened straight from disk. three.js and the fonts load from public CDNs, so you need to be online.

## Controls

WASD run and climb, mouse look, Space jump, Shift sprint, C sneak, E talk or use a hole, Q sniff, V switch camera. Touch controls appear on phones.

## Where things are

| File | What it holds |
| --- | --- |
| `js/main.js` | Game loop, player movement, dangers, HUD, saving |
| `js/shade.js` | How well lit Pip is, and how much of its sight a hunter keeps in the dark |
| `js/giant.js` | The giant's stomp, broom, phone light and searching under furniture |
| `js/maps.js` | The seven places |
| `js/story.js` | Quests, trades and dialogue |
| `js/friday.js` | Pest control Friday: Frank, his traps and Nib's rescue |
| `js/critters.js` | Animals: their shape, bones and movement |
| `js/fur.js` | Skin, fur and feathers |
| `js/props.js` | Street, park, subway and burrow objects |
| `js/car.js` | Cars and taxis |
| `js/assets.js` | Loads the files in `assets/`, places furniture, and walks the people |
| `tools/hands/` | Closes the giant's hands around his broom and phone in `assets/people/giant.glb` |
| `tools/models/` | Packs the shapes in `assets/models` and `assets/people` without changing them |
| `tools/surfaces/` | Builds the 4K surfaces and compresses them |
| `bench/` | Speed test that runs any two versions through the same frames (see `bench/README.md`) |
| `assets/` | Furniture, people and surfaces, all public domain (see `assets/CREDITS.md`) |
| `js/items.js` | Food, shinies and quest objects |
| `js/core.js` | Map builder and physics |
| `js/surface.js` | The material every wall, floor and road uses: depth, self-shadowing, anti-tiling, fine grain |
| `js/motion.js` | Where each moving thing was a frame ago, so joined frames stay sharp on walkers, animals and cars |
| `js/vt.js` | Streams 4K surfaces: rebuilds only the tiles on screen from their neural files |
| `js/visible.js` | Finds what can be seen, skips what can't, coarser shapes far away, and kept shadows |
| `js/pack.js` | Compresses model textures on the graphics card, in the background |
| `js/look.js` | The picture: quality levels, anti-aliasing, worn models, light shafts, contact shadows, dust, grain and grading |
| `js/synth.js` | Makes every sound effect, animal voice and background loop from arithmetic (`js/synthworker.js` runs it off the game's thread) |
| `js/audio.js` | The mixer: distance, direction, walls, echo, and the music |
| `js/soundscape.js` | What each place sounds like, traffic and trains, and what Pip's paws are on |
| `js/dread.js` | The heartbeat when Pip is noticed or chased, and the giant's footsteps through walls and floors |

One unit is about 8 cm.

## The look

The light in each place is set at the bottom of its function in `js/maps.js`: `sun` is the one hard light, `hemi`, `env` and `lamps` fill the shade, and `look` holds exposure (`ex`), how far Pip's eyes adjust in the dark (`dark`), dust in the light (`dust`) and colour strength (`sat`). The quality levels are in `TIERS` in `js/look.js`. Low turns off everything there except the lighting; Auto starts at High (Medium on phones) and steps down if the game runs slowly.

To add a surface, add its scan to `tools/surfaces/scan.py` (or generate it in `surf.py`), run `tools/surfaces/build.sh`, and add its name to `LAYERS` in `js/vt.js` and its size and relief to `FAMILY` in `js/surface.js`.

Every surface is a 4096 x 4096 set of colour, normal, roughness, occlusion and height, stored as small feature grids and a tiny neural network (about 1 to 1.7 MB instead of 134 MB). A small visibility buffer records which object and which 128-pixel surface tile each part of the screen needs. The graphics card runs the network for just those tiles and keeps them in a fixed-size pool, so memory doesn't grow with the number of surfaces.

Opening the game downloads only the code and the burrow's surfaces, because that is where a new game starts. 4B comes in behind the title, and each place downloads what the places next door need once it is open. If you change what a place is built with, update its line in `SURF` in `js/assets.js`. If you add a module or a surface to the burrow, add it to the list at the top of `index.html` too, or it is asked for late.

A new furniture model goes in `assets/models/`, in the `NEED` list in `js/assets.js` for each place that uses it, and in `assets/CREDITS.md`. Run `tools/models/squeeze.mjs` on it first. Check that its licence allows use in a public repository.

## Hiding

Hunters see you by the light you stand in. `Shade` in `js/shade.js` adds up the place's `sun` and every lamp that can reach Pip, compared with open floor in the same place, so any lamp you add with `B.light` counts on its own. The bar under the eye shows the result. A hunter's `night` in `js/maps.js` is the share of its sight it keeps in full darkness. Noise never gives you away by itself: it brings a hunter over to look. The giant's phone light cancels the dark wherever it falls.

A stop on a hunter's `path` can carry a second point, `[x, z, lookX, lookZ]`: the giant stops there and looks under whatever stands at that point.

## Sound

There are no audio files. To add a sound, add a recipe to `R` in `js/synth.js`, then give it a name and loudness in `SFX` in `js/audio.js` and call `sfx('name', 1, { x, y, z })`. Leave the position out for something Pip does. A place's echo, hums and occasional noises are in `PLACE` in `js/soundscape.js`. Floors take their sound from the surface name they are built with, so a new `B.box('metal', ...)` already sounds like metal.

## Making changes

Every change goes on its own branch and in its own pull request into `main`.

## The live site

The site is on Vercel, which serves this repository as it is, with no build step. Every merge into `main` goes live by itself.
