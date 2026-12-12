// main.js — boot Prisma: canvas, fixed-timestep-ish loop, event sounds,
// and deterministic ?shot= scenes for screenshots.

import { VIEW_W, VIEW_H } from './glass.js';
import { createGame } from './game.js';
import { draw } from './render.js';
import { attachInput } from './input.js';
import { playEvent } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const game = createGame();
const input = attachInput(canvas, game);

const params = new URLSearchParams(globalThis.location.search);
const shot = params.get('shot');
const shotMode = shot ? stageShot(shot, game) : false;
const SHOT_TIME = 2600; // frozen clock so screenshot frames are deterministic

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shotMode) {
    input.pollHeld();
    game.update(dt);
    for (const name of game.events.splice(0)) playEvent(name);
  }
  draw(ctx, game, shotMode ? SHOT_TIME : now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
globalThis.__prismaReady = true;
