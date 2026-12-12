// maze.js — seeded stained-glass maze generation and placement.
// Walls are lead came: vw[x][y] is the vertical lead line left of cell (x,y)
// (x in 0..cols), hw[x][y] the horizontal line above cell (x,y) (y in 0..rows).
// Placement guarantees the window stays solvable: removing every cracked pane
// still leaves the whole board connected, so a crumbling route can never
// soft-lock the run.

import { rngFrom, JEWEL_HUES } from './glass.js';

export const DIRS = [
  { name: 'north', dx: 0, dy: -1 },
  { name: 'east', dx: 1, dy: 0 },
  { name: 'south', dx: 0, dy: 1 },
  { name: 'west', dx: -1, dy: 0 },
];

export function cellId(cols, x, y) { return y * cols + x; }
export function cellXY(cols, id) { return { x: id % cols, y: Math.floor(id / cols) }; }

/** Is there a lead wall between cell (x,y) and its neighbour in direction d? */
export function hasWall(maze, x, y, d) {
  if (d === 0) return maze.hw[x][y];
  if (d === 2) return maze.hw[x][y + 1];
  if (d === 3) return maze.vw[x][y];
  return maze.vw[x + 1][y];
}

/** Melt one internal lead line (flux). Returns false on the outer frame. */
export function meltWall(maze, x, y, d) {
  if (d === 0 && y > 0) { maze.hw[x][y] = false; return true; }
  if (d === 2 && y < maze.rows - 1) { maze.hw[x][y + 1] = false; return true; }
  if (d === 3 && x > 0) { maze.vw[x][y] = false; return true; }
  if (d === 1 && x < maze.cols - 1) { maze.vw[x + 1][y] = false; return true; }
  return false;
}

/** Breadth-first distances from `from`, skipping blocked cell ids. */
export function bfsDistances(maze, from, blocked = new Set()) {
  const dist = new Map([[from, 0]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const id = queue[head];
    const { x, y } = cellXY(maze.cols, id);
    for (let d = 0; d < 4; d++) {
      if (hasWall(maze, x, y, d)) continue;
      const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
      if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
      const nid = cellId(maze.cols, nx, ny);
      if (blocked.has(nid) || dist.has(nid)) continue;
      dist.set(nid, dist.get(id) + 1);
      queue.push(nid);
    }
  }
  return dist;
}

/** Shortest path (list of cell ids, both ends included) or null. */
export function bfsPath(maze, from, to, blocked = new Set()) {
  if (from === to) return [from];
  const prev = new Map([[from, -1]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const id = queue[head];
    const { x, y } = cellXY(maze.cols, id);
    for (let d = 0; d < 4; d++) {
      if (hasWall(maze, x, y, d)) continue;
      const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
      if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
      const nid = cellId(maze.cols, nx, ny);
      if (blocked.has(nid) || prev.has(nid)) continue;
      prev.set(nid, id);
      if (nid === to) {
        const path = [to];
        let cur = to;
        while (prev.get(cur) !== -1) { cur = prev.get(cur); path.push(cur); }
        return path.reverse();
      }
      queue.push(nid);
    }
  }
  return null;
}

function shuffled(list, rand) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Build one window from a level config. Deterministic in level.seed.
 * Start is the bottom-left pane, the rose window exit the top-right pane.
 */
export function generateMaze(level) {
  const { cols, rows } = level;
  const rand = rngFrom(level.seed);
  const vw = Array.from({ length: cols + 1 }, () => Array(rows).fill(true));
  const hw = Array.from({ length: cols }, () => Array(rows + 1).fill(true));
  const maze = { cols, rows, vw, hw, seed: level.seed };

  // Recursive-backtracker carve.
  const seen = new Set([0]);
  const stack = [0];
  while (stack.length) {
    const id = stack[stack.length - 1];
    const { x, y } = cellXY(cols, id);
    const options = [];
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!seen.has(cellId(cols, nx, ny))) options.push(d);
    }
    if (!options.length) { stack.pop(); continue; }
    const d = options[Math.floor(rand() * options.length)];
    meltWall(maze, x, y, d);
    const nid = cellId(cols, x + DIRS[d].dx, y + DIRS[d].dy);
    seen.add(nid);
    stack.push(nid);
  }

  // Braid: knock out some extra lead lines so routes loop and shortcuts exist.
  const braid = Math.floor(cols * rows * 0.10);
  for (let i = 0; i < braid; i++) {
    const x = Math.floor(rand() * cols), y = Math.floor(rand() * rows);
    meltWall(maze, x, y, Math.floor(rand() * 4));
  }

  const start = cellId(cols, 0, rows - 1);
  const exit = cellId(cols, cols - 1, 0);
  maze.start = start;
  maze.exit = exit;
  const solution = bfsPath(maze, start, exit) || [start, exit];
  maze.solution = solution;
  const distFromStart = bfsDistances(maze, start);

  const taken = new Set([start, exit]);
  const allCells = [];
  for (let id = 0; id < cols * rows; id++) allCells.push(id);
  const farCells = allCells.filter((id) => !taken.has(id) && (distFromStart.get(id) || 0) >= 3);

  // Cracked panes: cumulative connectivity guarantee. Half are preferred from
  // the solution route so crumbling matters, the rest anywhere far.
  const cracked = new Set();
  const onRoute = shuffled(solution.filter((id) => !taken.has(id)), rand);
  const offRoute = shuffled(farCells.filter((id) => !solution.includes(id)), rand);
  const candidates = [];
  const half = Math.ceil(level.cracked / 2);
  candidates.push(...onRoute.slice(0, half), ...offRoute, ...onRoute.slice(half));
  for (const id of candidates) {
    if (cracked.size >= level.cracked) break;
    if (taken.has(id) || cracked.has(id)) continue;
    // No two cracked panes side by side: a crumble should sting, not wall off.
    const { x, y } = cellXY(cols, id);
    let neighbourCracked = false;
    for (const dir of DIRS) {
      const nx = x + dir.dx, ny = y + dir.dy;
      if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && cracked.has(cellId(cols, nx, ny))) neighbourCracked = true;
    }
    if (neighbourCracked) continue;
    const trial = new Set(cracked); trial.add(id);
    const reach = bfsDistances(maze, start, trial);
    if (reach.size >= cols * rows - trial.size && reach.has(exit)) {
      cracked.add(id);
      taken.add(id);
    }
  }
  maze.cracked = cracked;

  const freeCells = () => shuffled(farCells.filter((id) => !taken.has(id)), rand);

  // Refraction streams: arrow panes that carry you one cell through an open edge.
  // Placement keeps a clean route that avoids cracked panes and streams alike,
  // so a stream is always a choice, never a trap that loops you forever.
  const currents = new Map();
  for (const id of freeCells()) {
    if (currents.size >= level.currents) break;
    const { x, y } = cellXY(cols, id);
    const open = [0, 1, 2, 3].filter((d) => !hasWall(maze, x, y, d));
    if (!open.length) continue;
    const trial = new Set([...cracked, ...currents.keys(), id]);
    if (!bfsDistances(maze, start, trial).has(exit)) continue;
    currents.set(id, open[Math.floor(rand() * open.length)]);
    taken.add(id);
  }
  maze.currents = currents;

  const place = (count) => {
    const out = [];
    for (const id of freeCells()) {
      if (out.length >= count) break;
      out.push(id);
      taken.add(id);
    }
    return out;
  };

  maze.sooty = new Set(place(level.sooty));
  maze.jewels = place(level.jewels).map((id, i) => ({
    id, hue: JEWEL_HUES[(i * 2 + 1) % JEWEL_HUES.length], taken: false,
  }));
  maze.prisms = place(level.prisms).map((id) => ({ id, taken: false }));

  // Soot sprite patrols: a there-and-back walk between two distant panes.
  maze.sootPaths = [];
  for (let s = 0; s < level.soot; s++) {
    const pool = farCells.filter((id) => !cracked.has(id) && (distFromStart.get(id) || 0) > cols * 0.5);
    if (pool.length < 2) break;
    const a = pool[Math.floor(rand() * pool.length)];
    const distA = bfsDistances(maze, a, cracked);
    let b = a, best = -1;
    for (const id of pool) {
      const dd = distA.get(id) || 0;
      if (dd > best) { best = dd; b = id; }
    }
    const path = bfsPath(maze, a, b, cracked);
    if (path && path.length > 4) maze.sootPaths.push(path);
  }

  // Par: solution steps plus sooty surcharges on the route, with slack.
  const routeSooty = solution.filter((id) => maze.sooty.has(id)).length;
  maze.par = Math.round((solution.length - 1 + routeSooty) * 1.3);
  return maze;
}
