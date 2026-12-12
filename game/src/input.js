// input.js — WASD/arrows to walk the panes, Space to melt lead, click a
// neighbour pane to step, and title/finish button hit-testing.

import { VIEW_W, VIEW_H } from './glass.js';
import { layoutFor, titleCardRects, finishButtonRects } from './render.js';
import { SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSE, SCREEN_COMPLETE, SCREEN_WIN } from './game.js';
import { setMuted, isMuted } from './audio.js';

const MOVE_CODES = {
  KeyW: 0, ArrowUp: 0,
  KeyD: 1, ArrowRight: 1,
  KeyS: 2, ArrowDown: 2,
  KeyA: 3, ArrowLeft: 3,
};

export function attachInput(canvas, game) {
  const held = new Set();

  function toView(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW_W,
      y: ((event.clientY - rect.top) / rect.height) * VIEW_H,
    };
  }

  function inside(rect, p) {
    return p.x >= rect.x && p.x <= rect.x + rect.w && p.y >= rect.y && p.y <= rect.y + rect.h;
  }

  globalThis.addEventListener('keydown', (event) => {
    const code = event.code;
    if (code in MOVE_CODES) {
      event.preventDefault();
      held.add(code);
      if (game.screen === SCREEN_PLAY) game.tryMove(MOVE_CODES[code]);
      return;
    }
    if (code === 'Space') {
      event.preventDefault();
      if (game.screen === SCREEN_PLAY) game.fluxMelt();
      else if (game.screen === SCREEN_TITLE) game.startLevel(game.levelIndex);
    } else if (code === 'Enter') {
      if (game.screen === SCREEN_TITLE) game.startLevel(game.levelIndex);
      else if (game.screen === SCREEN_COMPLETE) game.startLevel(Math.min(5, game.levelIndex + 1));
      else if (game.screen === SCREEN_WIN) { game.screen = SCREEN_TITLE; }
    } else if (code === 'KeyR') {
      if (game.screen === SCREEN_PLAY || game.screen === SCREEN_PAUSE
        || game.screen === SCREEN_COMPLETE || game.screen === SCREEN_WIN) {
        game.startLevel(game.levelIndex);
      }
    } else if (code === 'KeyP' || code === 'Escape') {
      if (game.screen === SCREEN_PLAY) game.screen = SCREEN_PAUSE;
      else if (game.screen === SCREEN_PAUSE) game.screen = SCREEN_PLAY;
      else if ((game.screen === SCREEN_COMPLETE || game.screen === SCREEN_WIN) && code === 'Escape') {
        game.screen = SCREEN_TITLE;
      }
    } else if (code === 'KeyM') {
      game.muted = !isMuted();
      setMuted(game.muted);
    }
  });

  globalThis.addEventListener('keyup', (event) => held.delete(event.code));

  canvas.addEventListener('pointerdown', (event) => {
    const p = toView(event);
    if (game.screen === SCREEN_TITLE) {
      const rects = titleCardRects();
      for (let i = 0; i < rects.length; i++) {
        if (inside(rects[i], p)) { game.startLevel(i); return; }
      }
      return;
    }
    if (game.screen === SCREEN_COMPLETE || game.screen === SCREEN_WIN) {
      const rects = finishButtonRects();
      for (let i = 0; i < rects.length; i++) {
        if (!inside(rects[i], p)) continue;
        if (i === 0 && game.screen === SCREEN_COMPLETE) game.startLevel(Math.min(5, game.levelIndex + 1));
        else if (i === 1) game.startLevel(game.levelIndex);
        else game.screen = SCREEN_TITLE;
        return;
      }
      return;
    }
    if (game.screen !== SCREEN_PLAY) return;
    // Click a neighbouring pane to step; click the faced lead line to melt it.
    const layout = layoutFor(game.maze);
    const cx = Math.floor((p.x - layout.ox) / layout.cell);
    const cy = Math.floor((p.y - layout.oy) / layout.cell);
    const dx = cx - game.player.x, dy = cy - game.player.y;
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      const dir = dx === 1 ? 1 : dx === -1 ? 3 : dy === 1 ? 2 : 0;
      if (!game.tryMove(dir)) {
        // Blocked by lead: a second intent melts it when flux remains.
        game.player.face = dir;
        game.fluxMelt();
      }
    }
  });

  // Held-direction repeat, polled by the main loop each frame.
  return {
    pollHeld() {
      if (game.screen !== SCREEN_PLAY) return;
      for (const code of held) {
        if (game.tryMove(MOVE_CODES[code])) break;
      }
    },
  };
}
