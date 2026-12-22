# Gamelan Grove Grand Prix

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/sensuals/lantern-loop-grand-prix/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/sensuals/lantern-loop-grand-prix/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

A complete original kart racer that plays offline in a desktop browser.
Eight karts race three laps around a gamelan-festival night-market circuit:
drift through the bends to charge a boost, grab item lanterns for a sambal
boost, a coconut shield, a raincloud or a coin magnet, and cross the
finish arch first.

## Play

Open `game/index.html` in desktop Chrome, or serve the folder:

```sh
node serve.ts
```

- Steer: A/D or Left/Right arrows (or hold the mouse on a side of the road)
- Accelerate: W or Up, brake/reverse: S or Down
- Drift: hold Shift while steering, release for a drift boost
- Use item: Space or E, pause: P, mute: M, restart: R

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the vendored make.fun library.
