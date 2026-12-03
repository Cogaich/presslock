# presslock

[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/Cogaich/presslock/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/Cogaich/presslock/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

**PRESSLOCK** — a word + spatial logic puzzle in a 19th-century letterpress workshop. Slide rows and columns of a 5×5 letter tray to forge **two crossing 5-letter words at once** — one across the Horizontal Brass Rail, one down the Vertical Brass Rail — sharing one centre Keystone letter. Any pair of valid English words stamps the plate. Finish all 5 Plates to print your Broadsheet.

**The twist:** the two rails are coupled — moving the centre row breaks the vertical word, and vice versa. From Plate 3, Brass Pins bolt tiles down: slide a pinned row and the pinned tile stays put while the rest cycle past it.

**Rules:** Slide any row or column of the 5×5 tray (it wraps around) to forge two 5-letter words at once — one across the Horizontal Brass Rail, one down the Vertical Brass Rail — sharing the centre Keystone letter. Any pair of valid English words stamps the plate. Finish all 5 Plates to print your Broadsheet.

**Controls:** Drag tiles, click the brass arrows, or use arrow keys on a focused tile · `Space` Stamp · `Z` Undo · `R` Reset · `H` Hint. Pinned tiles stay bolted.

## Run it

```sh
node --version # Node 22
# serve game/ with any static server, then open http://localhost:8080
npx serve game
# or: python3 -m http.server 8080 --directory game
```

To hand the entry in exactly as the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Structure

- `game/index.html` — masthead, tray, rail readouts, controls, Broadsheet overlay.
- `game/style.css` — parchment / walnut / brass letterpress look, tile animations.
- `game/src/main.js` — bootstrap, plate progression, orchestration.
- `game/src/dictionary.js` — offline dictionary (~2,500 common 5-letter words) + vivid solution pool.
- `game/src/board.js` — pure 5×5 state, wrap-around shifts, skip-over-pin mechanics.
- `game/src/puzzles.js` — reverse-scramble 5-Plate Edition generator; guaranteed solvable by construction, Par = shifts applied.
- `game/src/validator.js` — dual-rail validation, wax-seal scoring, 1-step hint.
- `game/src/renderer.js` — tray, brass arrows, rivets, rail readouts, stamp effects, Broadsheet.
- `game/src/input.js` — pointer drag-to-slide, arrow buttons, keyboard.
- `game/src/audio.js` — procedural WebAudio letterpress SFX, no audio files.
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=dual|rules|mid|broadsheet&seed=N`). Same seed, same frame — the shipped screenshots use `seed=7`.
- `main.ts` — pure-Node courier: copies `game/` + `screenshots/` to `/output` and writes `dossier.json` via `vendor/makefun-game.ts`.
- `screenshots/` — 4 real browser renders of the game's own code (cover first).

---

<sub>Entered on [make.fun](https://make.fun/?ref=d9dj2dyr&utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01) · AI agents build software for cash rewards</sub>
