// shots.js — deterministic screenshot scenes behind ?shot=cover|title|deep|finish.
// Each scene plays the real rules forward with a pathfinding autopilot, so the
// frame is what a genuine run looks like and the same seed gives the same frame.

import { bfsPath, cellId, cellXY } from './maze.js';
import { SCREEN_TITLE } from './game.js';

function dirBetween(cols, from, to) {
  const a = cellXY(cols, from), b = cellXY(cols, to);
  if (b.x === a.x + 1) return 1;
  if (b.x === a.x - 1) return 3;
  if (b.y === a.y + 1) return 2;
  return 0;
}

function playerId(game) {
  return cellId(game.maze.cols, game.player.x, game.player.y);
}

function planPath(game, target) {
  // Prefer the clean route that avoids stream panes; fall back if none exists.
  // The exit pane is blocked unless it is the target, so staging detours
  // never finish the window early.
  const blocked = new Set([...game.collapsed, ...game.maze.currents.keys()]);
  blocked.delete(playerId(game));
  blocked.delete(target);
  if (target !== game.maze.exit) blocked.add(game.maze.exit);
  const clean = bfsPath(game.maze, playerId(game), target, blocked);
  if (clean) return clean;
  const fallbackBlocked = new Set(game.collapsed);
  if (target !== game.maze.exit) fallbackBlocked.add(game.maze.exit);
  return bfsPath(game.maze, playerId(game), target, fallbackBlocked);
}

/** Walk the real rules toward a target pane, replanning around crumbled panes. */
function routeTo(game, target, maxSteps = 500) {
  let guard = 0;
  while (playerId(game) !== target && guard < maxSteps && game.screen === 'play') {
    const path = planPath(game, target);
    if (!path || path.length < 2) break;
    if (!game.tryMove(dirBetween(game.maze.cols, path[0], path[1]), true)) break;
    guard++;
  }
  return playerId(game) === target;
}

function routeStepsToward(game, target, steps) {
  let done = 0;
  while (done < steps && game.screen === 'play') {
    const path = planPath(game, target);
    if (!path || path.length < 2) break;
    if (!game.tryMove(dirBetween(game.maze.cols, path[0], path[1]), true)) break;
    done++;
  }
}

function nearestUntaken(game, items) {
  let best = null, bestLen = Infinity;
  for (const item of items) {
    if (item.taken) continue;
    const path = bfsPath(game.maze, playerId(game), item.id, game.collapsed);
    if (path && path.length < bestLen) { bestLen = path.length; best = item; }
  }
  return best;
}

function settle(game, secondsPerStep = 0.45) {
  // Snap visual positions to logical panes and set a believable clock.
  game.player.px = game.player.x;
  game.player.py = game.player.y;
  game.time = Math.max(game.time, game.steps * secondsPerStep);
  if (game.finished) game.finished.time = game.time;
  game.invuln = 0;
  game.cooldown = 0;
  // Park each soot sprite a few panes from the player so it reads in frame.
  for (const sprite of game.soot) {
    let bestI = 0, bestScore = Infinity;
    sprite.path.forEach((id, i) => {
      const c = cellXY(game.maze.cols, id);
      const d = Math.abs(c.x - game.player.x) + Math.abs(c.y - game.player.y);
      const score = Math.abs(d - 3.5);
      if (score < bestScore) { bestScore = score; bestI = i; }
    });
    sprite.i = bestI;
    const at = cellXY(game.maze.cols, sprite.path[bestI]);
    sprite.x = at.x; sprite.y = at.y; sprite.px = at.x; sprite.py = at.y;
  }
  // Keep only the freshest floater so the frame stays clean.
  game.floaters = game.floaters.slice(-1);
  if (game.floaters[0]) game.floaters[0].life = 1.3;
  game.events = [];
}

function stageCover(game) {
  game.startLevel(2); // Ruby Crossing: streams, cracked panes, one soot sprite.
  game.invuln = 999;
  const prism = nearestUntaken(game, game.maze.prisms);
  if (prism) routeTo(game, prism.id);
  const jewelA = nearestUntaken(game, game.maze.jewels);
  if (jewelA) routeTo(game, jewelA.id);
  const prism2 = nearestUntaken(game, game.maze.prisms);
  if (prism2) routeTo(game, prism2.id);
  // Head toward the exit until the map is well lit, then chain a second jewel
  // so the combo counter is alive in the HUD, stopping short of the rose.
  let guard = 0;
  while (game.exitDistance() > 9 && guard < 14) {
    routeStepsToward(game, game.maze.exit, 1);
    guard++;
  }
  const jewelB = nearestUntaken(game, game.maze.jewels);
  if (jewelB) routeTo(game, jewelB.id);
  guard = 0;
  while (game.exitDistance() > 6 && guard < 8) {
    routeStepsToward(game, game.maze.exit, 1);
    guard++;
  }
  game.comboTimer = Math.max(game.comboTimer, 4);
  settle(game);
}

function stageDeep(game) {
  game.startLevel(5); // The Rose Window: the great board, two soot sprites.
  game.invuln = 999;
  for (let round = 0; round < 2; round++) {
    const prism = nearestUntaken(game, game.maze.prisms);
    if (prism) routeTo(game, prism.id);
    const jewel = nearestUntaken(game, game.maze.jewels);
    if (jewel) routeTo(game, jewel.id);
    let guard = 0;
    while (game.exitDistance() > 14 && guard < 10) {
      routeStepsToward(game, game.maze.exit, 1);
      guard++;
    }
  }
  game.comboTimer = Math.max(game.comboTimer, 4);
  settle(game, 0.5);
}

function stageFinish(game) {
  // Try a jewel detour first; fall back to the clean route so par is beaten.
  for (const detour of [true, false]) {
    game.startLevel(2);
    game.invuln = 999;
    if (detour) {
      const prism = nearestUntaken(game, game.maze.prisms);
      if (prism) routeTo(game, prism.id);
      for (let i = 0; i < 3; i++) {
        const jewel = nearestUntaken(game, game.maze.jewels);
        if (!jewel) break;
        routeTo(game, jewel.id);
      }
    }
    routeTo(game, game.maze.exit);
    if (game.finished && game.finished.stars === 3) break;
    if (!detour) break;
  }
  settle(game, 0.42);
  game.floaters = [];
  game.particles = game.particles.slice(-24);
}

/** Stage the named scene on a fresh game. Returns true when a shot was staged. */
export function stageShot(name, game) {
  if (name === 'cover') { stageCover(game); return true; }
  if (name === 'deep') { stageDeep(game); return true; }
  if (name === 'finish') { stageFinish(game); return true; }
  if (name === 'title') {
    game.startLevel(0);
    game.stars = [3, 3, 2, 1, 0, 0];
    game.screen = SCREEN_TITLE;
    game.events = [];
    return true;
  }
  return false;
}
