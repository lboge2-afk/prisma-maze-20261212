// levels.js — the six windows of Prisma, growing larger and meaner.
// Each level adds a reason to plan: cracked panes that crumble behind you,
// refraction streams that carry you, soot sprites on patrol, sooty panes
// that eat an extra step, and fewer flux charges to melt lead shortcuts.

export const LEVELS = [
  {
    name: 'First Light', cols: 12, rows: 9, seed: 1201,
    flux: 3, cracked: 0, currents: 0, soot: 0, sooty: 2, jewels: 4, prisms: 3,
    note: 'learn the glass',
  },
  {
    name: 'Sapphire Aisle', cols: 14, rows: 10, seed: 2207,
    flux: 3, cracked: 4, currents: 0, soot: 0, sooty: 3, jewels: 5, prisms: 3,
    note: 'cracked panes crumble',
  },
  {
    name: 'Ruby Crossing', cols: 16, rows: 11, seed: 3313,
    flux: 2, cracked: 6, currents: 3, soot: 1, sooty: 4, jewels: 5, prisms: 4,
    note: 'streams and soot',
  },
  {
    name: 'Amethyst Rows', cols: 18, rows: 12, seed: 4421,
    flux: 2, cracked: 8, currents: 4, soot: 1, sooty: 5, jewels: 6, prisms: 4,
    note: 'plan the route',
  },
  {
    name: 'Emerald Deep', cols: 20, rows: 13, seed: 5531,
    flux: 1, cracked: 10, currents: 5, soot: 2, sooty: 6, jewels: 7, prisms: 5,
    note: 'two soot sprites',
  },
  {
    name: 'The Rose Window', cols: 22, rows: 14, seed: 6643,
    flux: 1, cracked: 12, currents: 6, soot: 2, sooty: 8, jewels: 8, prisms: 5,
    note: 'the great window',
  },
];
