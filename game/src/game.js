// game.js — Prisma run state and rules. No DOM here: rendering reads this
// state, input calls tryMove/fluxMelt, and tests drive it headlessly.

import { LEVELS } from './levels.js';
import { generateMaze, hasWall, meltWall, bfsDistances, cellId, cellXY, DIRS } from './maze.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_COMPLETE = 'complete';
export const SCREEN_WIN = 'win';

const COMBO_WINDOW = 6;      // seconds to chain the next jewel
const MOVE_COOLDOWN = 0.13;  // seconds between steps
const SOOT_STEP = 0.72;     // seconds per soot sprite step
const REVEAL_RADIUS = 2;     // panes a prism shard lights up

function loadStars() {
  try {
    const raw = globalThis.localStorage?.getItem('prisma-stars');
    const parsed = raw ? JSON.parse(raw) : [];
    return LEVELS.map((_, i) => parsed[i] || 0);
  } catch { return LEVELS.map(() => 0); }
}
function saveStars(stars) {
  try { globalThis.localStorage?.setItem('prisma-stars', JSON.stringify(stars)); } catch { /* private mode */ }
}

export function createGame() {
  const game = {
    screen: SCREEN_TITLE,
    levelIndex: 0,
    level: LEVELS[0],
    maze: null,
    player: { x: 0, y: 0, px: 0, py: 0, face: 1, bump: 0, bumpDir: 1 },
    prevCell: -1,
    steps: 0, time: 0, score: 0,
    flux: 0, prismsGot: 0, jewelsGot: 0,
    combo: 0, comboTimer: 0, bestCombo: 0,
    explored: new Set(), revealed: new Set(), collapsed: new Set(),
    trail: [], floaters: [], particles: [], events: [],
    soot: [], invuln: 0, cooldown: 0, finished: null,
    stars: loadStars(), muted: false, startedAt: 0,
  };

  function emit(name) { game.events.push(name); }

  function floater(text, x, y, hue = 45) {
    game.floaters.push({ text, x, y, hue, life: 1.6 });
  }

  function burst(x, y, hue, count = 16) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const sp = 0.6 + Math.random() * 1.8;
      game.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.4,
        hue: hue + (Math.random() - 0.5) * 40, life: 0.9 + Math.random() * 0.5,
      });
    }
  }

  function revealAround(cx, cy, radius) {
    const { cols, rows } = game.maze;
    for (let y = Math.max(0, cy - radius); y <= Math.min(rows - 1, cy + radius); y++) {
      for (let x = Math.max(0, cx - radius); x <= Math.min(cols - 1, cx + radius); x++) {
        if (Math.abs(x - cx) + Math.abs(y - cy) <= radius) game.revealed.add(cellId(cols, x, y));
      }
    }
  }

  game.startLevel = (index) => {
    game.levelIndex = index;
    game.level = LEVELS[index];
    game.maze = generateMaze(game.level);
    const s = cellXY(game.maze.cols, game.maze.start);
    game.player = { x: s.x, y: s.y, px: s.x, py: s.y, face: 1, bump: 0, bumpDir: 1 };
    game.prevCell = game.maze.start;
    game.steps = 0; game.time = 0; game.score = 0;
    game.flux = game.level.flux;
    game.prismsGot = 0; game.jewelsGot = 0;
    game.combo = 0; game.comboTimer = 0; game.bestCombo = 0;
    game.explored = new Set([game.maze.start]);
    game.revealed = new Set();
    game.collapsed = new Set();
    game.trail = [game.maze.start];
    game.floaters = []; game.particles = []; game.events = [];
    game.invuln = 0; game.cooldown = 0; game.finished = null;
    game.soot = game.maze.sootPaths.map((path, i) => {
      const at = cellXY(game.maze.cols, path[0]);
      return { path, i: 0, dir: 1, timer: SOOT_STEP * (0.5 + i * 0.37), x: at.x, y: at.y, px: at.x, py: at.y };
    });
    revealAround(s.x, s.y, 1);
    game.screen = SCREEN_PLAY;
  };

  function collectAt(id) {
    const { x, y } = cellXY(game.maze.cols, id);
    for (const jewel of game.maze.jewels) {
      if (!jewel.taken && jewel.id === id) {
        jewel.taken = true;
        game.jewelsGot++;
        game.combo = game.comboTimer > 0 ? Math.min(5, game.combo + 1) : 1;
        game.comboTimer = COMBO_WINDOW;
        game.bestCombo = Math.max(game.bestCombo, game.combo);
        const gain = 200 * game.combo;
        game.score += gain;
        floater(game.combo > 1 ? `jewel +${gain} · combo x${game.combo}` : `jewel +${gain}`, x, y, jewel.hue);
        burst(x, y, jewel.hue, 18);
        emit('jewel');
      }
    }
    for (const prism of game.maze.prisms) {
      if (!prism.taken && prism.id === id) {
        prism.taken = true;
        game.prismsGot++;
        game.score += 100;
        revealAround(x, y, REVEAL_RADIUS);
        floater('prism! panes revealed', x, y, 200);
        burst(x, y, 45, 22);
        emit('prism');
      }
    }
  }

  function enterCell(id, counted) {
    const maze = game.maze;
    const { x, y } = cellXY(maze.cols, id);
    game.prevCell = cellId(maze.cols, game.player.x, game.player.y);
    game.player.x = x; game.player.y = y;
    if (counted) {
      game.steps += maze.sooty.has(id) ? 2 : 1;
      if (maze.sooty.has(id)) floater('sooty pane · extra step', x, y, 30);
    }
    if (!game.explored.has(id)) { game.explored.add(id); game.score += 10; }
    game.revealed.add(id);
    if (game.trail[game.trail.length - 1] !== id) game.trail.push(id);
    collectAt(id);
    if (id === maze.exit) finishLevel();
  }

  function leaveCell(id) {
    // A cracked pane crumbles once you step off it: the route behind closes.
    if (game.maze.cracked.has(id) && !game.collapsed.has(id)) {
      game.collapsed.add(id);
      const { x, y } = cellXY(game.maze.cols, id);
      floater('pane crumbled', x, y, 20);
      burst(x, y, 35, 10);
      emit('crumble');
    }
  }

  function sootTouch() {
    if (game.invuln > 0 || game.screen !== SCREEN_PLAY) return;
    const pid = cellId(game.maze.cols, game.player.x, game.player.y);
    for (const sprite of game.soot) {
      if (cellId(game.maze.cols, sprite.x, sprite.y) === pid) {
        game.time += 5;
        game.invuln = 1.6;
        game.combo = 0; game.comboTimer = 0;
        floater('soot sting · +5s', game.player.x, game.player.y, 350);
        burst(game.player.x, game.player.y, 350, 14);
        emit('sting');
        // Knocked back to the pane you came from, if it still holds.
        if (game.prevCell >= 0 && !game.collapsed.has(game.prevCell)) {
          const back = cellXY(game.maze.cols, game.prevCell);
          game.player.x = back.x; game.player.y = back.y;
        }
        return;
      }
    }
  }

  /** Attempt one step in direction d (0 north, 1 east, 2 south, 3 west). */
  game.tryMove = (d, force = false) => {
    if (game.screen !== SCREEN_PLAY) return false;
    if (!force && game.cooldown > 0) return false;
    const maze = game.maze;
    const { x, y } = game.player;
    game.player.face = d;
    const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
    const blocked = hasWall(maze, x, y, d)
      || nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows
      || game.collapsed.has(cellId(maze.cols, nx, ny));
    if (blocked) {
      game.player.bump = 0.22;
      game.player.bumpDir = d;
      emit('bump');
      return false;
    }
    game.cooldown = MOVE_COOLDOWN;
    const from = cellId(maze.cols, x, y);
    enterCell(cellId(maze.cols, nx, ny), true);
    leaveCell(from);
    emit('step');
    // Refraction streams carry you one more pane, chaining up to four times.
    let chains = 0;
    while (game.screen === SCREEN_PLAY && chains < 4) {
      const here = cellId(maze.cols, game.player.x, game.player.y);
      if (!maze.currents.has(here)) break;
      const cd = maze.currents.get(here);
      const cx = game.player.x + DIRS[cd].dx, cy = game.player.y + DIRS[cd].dy;
      if (hasWall(maze, game.player.x, game.player.y, cd)
        || cx < 0 || cy < 0 || cx >= maze.cols || cy >= maze.rows
        || game.collapsed.has(cellId(maze.cols, cx, cy))) break;
      floater('stream carries you', game.player.x, game.player.y, 190);
      enterCell(cellId(maze.cols, cx, cy), false);
      leaveCell(here);
      emit('stream');
      chains++;
    }
    sootTouch();
    return true;
  };

  /** Melt the lead line you face, spending one flux charge. */
  game.fluxMelt = () => {
    if (game.screen !== SCREEN_PLAY || game.flux <= 0) return false;
    const { x, y, face } = game.player;
    if (!hasWall(game.maze, x, y, face)) return false;
    if (!meltWall(game.maze, x, y, face)) return false;
    game.flux--;
    floater('lead melted', x + DIRS[face].dx * 0.5, y + DIRS[face].dy * 0.5, 40);
    burst(x + DIRS[face].dx * 0.5, y + DIRS[face].dy * 0.5, 40, 16);
    emit('melt');
    return true;
  };

  function finishLevel() {
    const par = game.maze.par;
    const stars = game.steps <= par ? 3 : game.steps <= Math.round(par * 1.45) ? 2 : 1;
    const pace = Math.max(0, Math.round((par * 1.6 - game.steps) * 8));
    game.score += pace;
    game.finished = {
      stars, pace, time: game.time, steps: game.steps, par,
      jewels: game.jewelsGot, jewelsTotal: game.maze.jewels.length,
      bestCombo: game.bestCombo, score: game.score,
    };
    if (stars > game.stars[game.levelIndex]) {
      game.stars[game.levelIndex] = stars;
      saveStars(game.stars);
    }
    burst(game.player.x, game.player.y, 45, 42);
    emit('finish');
    game.screen = game.levelIndex === LEVELS.length - 1 ? SCREEN_WIN : SCREEN_COMPLETE;
  }

  /** Distance in panes from the player to the rose window, for the compass. */
  game.exitDistance = () => {
    if (!game.maze) return 0;
    const from = cellId(game.maze.cols, game.player.x, game.player.y);
    const dist = bfsDistances(game.maze, from, game.collapsed);
    return dist.get(game.maze.exit) ?? -1;
  };

  game.exploredPct = () => {
    if (!game.maze) return 0;
    const lit = new Set([...game.explored, ...game.revealed]);
    return Math.round((lit.size / (game.maze.cols * game.maze.rows)) * 100);
  };

  /** Advance timers, easing, soot patrols, floaters and particles. */
  game.update = (dt) => {
    if (game.screen === SCREEN_PLAY) {
      game.time += dt;
      game.cooldown = Math.max(0, game.cooldown - dt);
      game.invuln = Math.max(0, game.invuln - dt);
      if (game.comboTimer > 0) {
        game.comboTimer -= dt;
        if (game.comboTimer <= 0) game.combo = 0;
      }
      for (const sprite of game.soot) {
        sprite.timer -= dt;
        if (sprite.timer <= 0) {
          sprite.timer = SOOT_STEP;
          sprite.i += sprite.dir;
          if (sprite.i >= sprite.path.length - 1) { sprite.i = sprite.path.length - 1; sprite.dir = -1; }
          if (sprite.i <= 0) { sprite.i = 0; sprite.dir = 1; }
          const at = cellXY(game.maze.cols, sprite.path[sprite.i]);
          sprite.x = at.x; sprite.y = at.y;
          sootTouch();
        }
      }
    }
    // Visual easing toward logical cells (cells per second, critically damped-ish).
    const ease = Math.min(1, dt * 11);
    game.player.px += (game.player.x - game.player.px) * ease;
    game.player.py += (game.player.y - game.player.py) * ease;
    game.player.bump = Math.max(0, game.player.bump - dt);
    for (const sprite of game.soot) {
      sprite.px += (sprite.x - sprite.px) * Math.min(1, dt * 5);
      sprite.py += (sprite.y - sprite.py) * Math.min(1, dt * 5);
    }
    for (const f of game.floaters) { f.life -= dt; f.y -= dt * 0.55; }
    game.floaters = game.floaters.filter((f) => f.life > 0);
    for (const p of game.particles) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += dt * 1.4;
    }
    game.particles = game.particles.filter((p) => p.life > 0);
  };

  game.startLevel(0);
  game.screen = SCREEN_TITLE;
  return game;
}
