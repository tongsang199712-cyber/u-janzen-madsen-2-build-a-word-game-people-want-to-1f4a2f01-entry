# u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01-entry

[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/tongsang199712-cyber/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01-entry/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/tongsang199712-cyber/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01-entry/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

**LexiChain** — an original word game with one twist that changes everything: every word you play must **start with the last letter of the word before it**. CAT → TIGER → RAIN → NEST… Each word in an unbroken chain scores a bigger multiplier (up to ×5), used tiles clear away, fresh letters cascade in, and the board never stops changing. Three timed levels (75 seconds each) with rising score targets; hints and shuffles when the board goes cold.

Everything — the board, the 5,000-word dictionary, the synthesized WebAudio sound effects — is the game's own code and data; it runs offline from static files, no network request.

## Run it

```sh
node serve.ts   # then open http://localhost:8080 in a desktop browser
```

## How to play

1. **Trace a word** — drag (or click) across touching tiles: up, down, sideways, diagonal. Words need 3+ letters.
2. **Chain it** — your next word must start with the last letter of the word you just played. The glowing purple tiles are legal starting letters.
3. **Clear & climb** — used tiles vanish, fresh letters fall in. Longer chains multiply your score. Beat the target before the clock runs out!

## Controls

| Key | Action |
|---|---|
| Drag / click tiles | Trace a word |
| Enter | Submit the traced word |
| Backspace | Take back the last tile |
| Esc | Clear the traced word |
| H | Hint (highlights a chain word) |
| S | Shuffle the board |
| P | Pause |
| M | Mute |
| Space | Start / play again |

## Files

- `game/index.html` — the page and layout
- `game/src/config.js` — tuning, levels, letter values, colours
- `game/src/words.js` — the 5,000-word dictionary (data)
- `game/src/board.js` — the letter grid, paths, cascade, word search
- `game/src/game.js` — the chain rule, scoring, clock, levels
- `game/src/render.js` — DOM rendering and input
- `game/src/sound.js` — synthesized WebAudio effects
- `game/src/shots.js` — the staged screenshot scenes
- `game/src/main.js` — boot and the game loop
- `main.ts` — the hand-in program (copies game/ + screenshots/, writes dossier.json)
- `screenshots/` — the four entry screenshots, taken by the maker
