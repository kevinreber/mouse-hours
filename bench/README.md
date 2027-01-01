# Speed test

Plays the same frames, from the same places, on any version of the game, and reports frames a second, the slowest 1%, frame time, draws, triangles, memory and loading time.

**On your own computer:** serve the repository (`python3 -m http.server`), open `http://localhost:8000/bench/` and press **Run the speed test**. Keep the tab in front. It waits for the graphics card to finish every frame, so the numbers are not held at your screen's 60 or 120.

Settings go in the address: `?qual=ultra&w=2560&h=1440&maps=street,alley&frames=240`. `root=` points at another copy of the game on the same server.

**From a terminal:** `chrome.mjs` uses the Chrome already on your computer and its real graphics card. `run.mjs` uses Playwright without a window. How to call each is at the top of the file.

`hook.js` runs before the game. It takes over the clock and the random numbers, so both versions see exactly the same frames, and it counts what is sent to the graphics card. Memory is what the game asks for; the card's own overhead isn't included.
