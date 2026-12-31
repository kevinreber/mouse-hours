# Small Hours

A 3D browser adventure played through the eyes of Pip, a mouse in New York. Raid Apartment 4B, dodge taxis and a bodega cat, and make deals with rats, squirrels and pigeons to put a midwinter feast together.

Play it at https://small-hours-game.netlify.app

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
| `js/maps.js` | The seven places |
| `js/story.js` | Quests, trades and dialogue |
| `js/critters.js` | Animals |
| `js/car.js` | Cars and taxis |
| `js/assets.js` | Loads the files in `assets/`, places furniture, and walks the people |
| `assets/` | Furniture, people and photo surfaces, all public domain (see `assets/CREDITS.md`) |
| `js/items.js` | Food, shinies and quest objects |
| `js/core.js` | Textures, map builder and physics |
| `js/look.js` | The picture: worn surfaces, light shafts, contact shadows, dust, grain and grading |
| `js/audio.js` | Synthesised sound and music |

One unit is about 8 cm.

## The look

The light in each place is set at the bottom of its function in `js/maps.js`: `sun` is the one hard light, `hemi`, `env` and `lamps` fill the shade, and `look` holds exposure (`ex`), how far Pip's eyes adjust in the dark (`dark`), dust in the light (`dust`) and colour strength (`sat`). Settings > Graphics > Low turns off everything in `js/look.js` except the lighting.

A new furniture model goes in `assets/models/`, in the `NEED` list in `js/assets.js` for each place that uses it, and in `assets/CREDITS.md`. Check that its licence allows use in a public repository.

## Making changes

Every change goes on its own branch and in its own pull request into `main`.

## The live site

The site is on Netlify, set up in `netlify.toml`. Once the repository is linked there, every merge into `main` goes live by itself.
