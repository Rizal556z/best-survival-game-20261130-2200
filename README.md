[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Rizal556z/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Rizal556z/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

# Emberfall — Survive the Ashen Vale

A complete, original survival game for the [make.fun best survival game bounty](https://make.fun/bounty/best-survival-game-20261130-2200). It plays offline in a desktop browser from static files — no network requests, no build step.

You are the last survivor of a burned-out vale. Chop pines for wood, work boulders for stone, pick berries to eat — and build a campfire before nightfall, because when the dark comes the wolves come with it, and only firelight keeps them back. Cook wolf meat into hot meals, mind your hunger, and survive three dawns to win the Vale.

## How to play

Serve `game/` with any static server (`node serve.ts`, then open http://localhost:8080) and play with keyboard and mouse:

| Key | Action |
| --- | --- |
| WASD / arrows | Move |
| E (hold) | Gather the nearest pine, boulder or berry bush |
| B | Build a campfire (5 wood + 3 stone) |
| C | Cook at a campfire (1 meat, or 2 berries, into a meal) |
| 1 / 2 / 3 | Eat a berry / raw meat / a hot meal |
| Click | Swing the axe toward the mouse |
| I | Open the pack (inventory and recipes) |
| P / Esc | Pause |
| Space | Start / restart |

## The survival loop

- **Day:** gather wood, stone and berries. Hunger drains all the time, faster in the rain.
- **Night:** wolves prowl and hunt you. They will not cross a campfire's light, and standing by a fire slowly mends your health.
- **Crafting:** a campfire costs 5 wood + 3 stone. A meal cooks from 1 meat (wolves drop it) or 2 berries beside a fire. Raw meat fills the belly but turns the stomach.
- **Win:** survive 3 dawns. Play continues endlessly after — how many nights can you last?

## Layout

- `game/` — the game itself: `index.html` plus ES modules under `game/src/` (one clear job each: `config`, `random`, `world`, `input`, `render`, `shots`, `sound`, `main`). No libraries, no network requests.
- `screenshots/` — four real renders of the running game: a day of gathering, a night by the campfire, the open pack, and a wolf closing in.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `shots.json` — the four screenshot scenes (`?shot=day|night|pack|threat&seed=7`).

## License

MIT — see [LICENSE](LICENSE).
