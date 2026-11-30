[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Akhmad045/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Akhmad045/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

# Glowcap Hollow — Survive Five Nights

A survival game for the [make.fun "Make the best survival game" bounty](https://make.fun/bounty/best-survival-game-20261130-2200).

A hooded forager is stranded in a glowing twilight marsh. Gather wood, stone, berries, glowcaps and fiber by day; build a campfire, raise spike fences and a lean-to shelter; cook your food; and hold the firelight against the wolves and wisps that hunt after dark. Survive five nights — dawn of day six is yours.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server, e.g. `node serve.ts`). No network, no build step, no libraries — vanilla JavaScript canvas, a hand-written day/night survival simulation, and procedural WebAudio sounds.

| Action | Key | What it does |
| --- | --- | --- |
| Move | WASD / arrows | Walk the marsh (slower at night) |
| Gather | hold E | Chop, mine and pick what is near you |
| Attack | click | Swing your axe — or your spear, once crafted |
| Craft | 1–8 or click the panel | Campfire, torch, spear, fence, shelter, meals, bandages |
| Eat berries | Q | +18 hunger |
| Eat a meal | F | +45 hunger |
| Use a bandage | B | +30 health |
| Sleep | Z | Sleep in a shelter to skip the night (heals, costs hunger) |
| Pause / mute | P or Esc / M | Pause the game / silence the marsh |

## Surviving the marsh

- **Day (150 s):** dawn 15 s, day 75 s, dusk 15 s, night 45 s. Gather while the sun is up — hunger drains all the time, and the night chill drains your warmth unless you stand in firelight.
- **Campfire light** holds wolves back until the later nights. A torch carries a pocket of light with you. Spike fences make wolves chew through wood before they reach you.
- **Wolves** hunt from dusk (2 + night number, up to 6). A slain wolf drops raw meat — roast it at a campfire for the best meal in the game. **Wisps** drift in from night two and steal your hunger on touch.
- **Rain** (some days from day two) makes fires burn lower and hunger drain faster.
- **Win** by living to dawn of day six. **Lose** when your health reaches zero — starvation, chill, or teeth.

## The code

One job per file, named for what it does, under `game/src/`: `config` (tuning + palette), `random` (seeded RNG), `time` (the day/night clock), `world` (the marsh, its rules and its win/lose conditions), `player` (stats + inventory), `crafting` (recipes), `enemies` (wolf + wisp AI), `audio` (procedural WebAudio), `input` (keyboard + mouse), `render` (canvas drawing, lighting, HUD), `shots` (staged screenshot scenes + autopilot), `main` (boot + loop). The four screenshots are real renders of the game's own code (`?shot=start|day|night|dawn&seed=1`), taken with Playwright's bundled Chromium.

Referral: `4g7knchf`
