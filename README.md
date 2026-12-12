# Prisma — The Rose Window Route

![make.fun competition](https://make.fun/badge/best-maze-game-20261212-1200.svg)
![rank](https://make.fun/badge/best-maze-game-20261212-1200/lboge2-afk/prisma-maze-20261212/rank.svg)
![reward](https://make.fun/badge/best-maze-game-20261212-1200/lboge2-afk/prisma-maze-20261212/reward.svg)

A stained-glass maze game built for the [make.fun best maze game bounty](https://make.fun/bounty/best-maze-game-20261212-1200).

You are a mote of light inside a great cathedral window. Cross six jewel-toned
mazes of coloured glass joined by lead came, and reach the burning rose window
at the far corner. Every run is timed and step-counted against par, the glass
map fills with light as you explore, and a compass keeps the rose in sight.

## What is in the glass

- **Six windows**, growing from 12x9 to 22x14 panes, each seeded and solvable.
- **Flux charges** melt a lead line you face, opening a shortcut of your choosing.
- **Prism shards** split the light and reveal the panes around you.
- **Cracked panes** crumble once you step off them, closing the route behind you.
- **Light streams** carry you one pane further than you planned.
- **Soot sprites** patrol the glass; a sting costs five seconds and knocks you back.
- **Sooty panes** eat an extra step, and **jewel drops** chain into combo points.
- Procedural struck-glass chimes, a filling glass map, stars against par.

## How to play

- WASD or arrow buttons walk the panes; click a neighbour pane to step.
- Space melts the lead line you face (limited flux per window).
- R restarts, P pauses, M mutes.

## Run it

Static files, no build step, no network: serve `game/` with any static server,
or run `node serve.ts` and open http://localhost:8080 in desktop Chrome.
`main.ts` (Node 22) hands the entry in: it copies `game/` and `screenshots/`
to the output folder and writes the dossier with the vendored make.fun library.

Source is split by job under `game/src/`: `glass.js` (jewel palette and
stained-glass primitives), `maze.js` (generation and placement), `levels.js`,
`game.js` (rules and state), `render.js` (the window), `hud.js` (brass
plaques and sidebar), `input.js`, `audio.js`, `shots.js`, `main.js`.

MIT licensed. All art, names and sounds are original to this entry.
