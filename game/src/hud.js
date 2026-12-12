// hud.js — brass-plaque HUD pills and the sidebar: glass map that fills with
// light, rose-window compass, legend and controls. Drawn over the cathedral
// wall so every screenshot shows a timed, counted, mapped run at a glance.

import { hsl, paneHue, drawGlow } from './glass.js';
import { cellXY } from './maze.js';

export const SIDEBAR_X = 916;
export const SIDEBAR_W = 336;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function plaque(ctx, x, y, w, h) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#2c2740');
  g.addColorStop(0.5, '#1d1a2e');
  g.addColorStop(1, '#151222');
  ctx.fillStyle = g;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(201,162,77,0.75)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, h, 14);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,230,170,0.16)';
  ctx.lineWidth = 1;
  roundRect(ctx, x + 3, y + 3, w - 6, h - 6, 11);
  ctx.stroke();
  // Corner rivets.
  for (const [rx, ry] of [[x + 10, y + 10], [x + w - 10, y + 10], [x + 10, y + h - 10], [x + w - 10, y + h - 10]]) {
    const rg = ctx.createRadialGradient(rx - 1.5, ry - 1.5, 0.5, rx, ry, 4);
    rg.addColorStop(0, '#ffe9b0');
    rg.addColorStop(1, '#8a6a24');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(rx, ry, 3.4, 0, Math.PI * 2); ctx.fill();
  }
}

function panelTitle(ctx, text, x, y, rightText) {
  ctx.fillStyle = '#f3d98b';
  ctx.font = '700 15px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
  const w = ctx.measureText(text).width;
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, 'rgba(201,162,77,0.9)');
  g.addColorStop(1, 'rgba(201,162,77,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y + 11, w, 2);
  if (rightText) {
    ctx.fillStyle = '#b8a888';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(rightText, SIDEBAR_X + SIDEBAR_W - 18, y);
    ctx.textAlign = 'left';
  }
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Top bar: game name plus eight brass pills (level/time/steps/par/flux/prism/jewel/score). */
export function drawHud(ctx, game) {
  ctx.save();
  ctx.textBaseline = 'middle';
  // Name plate.
  ctx.fillStyle = '#f7e3a1';
  ctx.font = '700 34px Georgia, serif';
  ctx.textAlign = 'left';
  try { ctx.letterSpacing = '3px'; } catch { /* older canvas */ }
  ctx.fillText('PRISMA', 28, 34);
  try { ctx.letterSpacing = '0px'; } catch { /* older canvas */ }
  ctx.fillStyle = '#c9b48a';
  ctx.font = 'italic 14px Georgia, serif';
  ctx.fillText('The Rose Window Route', 30, 62);

  const maze = game.maze;
  const pills = [
    ['LEVEL', `${game.levelIndex + 1} / 6`, 38],
    ['TIME', formatTime(game.time), 200],
    ['STEPS', String(game.steps), 152],
    ['PAR', String(maze ? maze.par : 0), 272],
    ['FLUX', '●'.repeat(Math.max(0, game.flux)) || '—', 40],
    ['PRISM', `${game.prismsGot} / ${maze ? maze.prisms.length : 0}`, 222],
    ['JEWEL', `${game.jewelsGot} / ${maze ? maze.jewels.length : 0}${game.combo > 1 ? ` x${game.combo}` : ''}`, 348],
    ['SCORE', game.score.toLocaleString('en-US'), 45],
  ];
  const startX = 238, pillW = 119, gap = 7, y = 14, h = 56;
  pills.forEach(([label, value, hue], i) => {
    const x = startX + i * (pillW + gap);
    plaque(ctx, x, y, pillW, h);
    // Jewel bead.
    const bx = x + 17, by = y + h / 2;
    drawGlow(ctx, bx, by, 15, hue, 0.8);
    const bg = ctx.createRadialGradient(bx - 2.5, by - 3, 1, bx, by, 8);
    bg.addColorStop(0, hsl(hue, 92, 80));
    bg.addColorStop(1, hsl(hue, 85, 38));
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(bx, by, 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(201,162,77,0.8)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#a99a78';
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.fillText(label, x + 32, y + 17);
    ctx.fillStyle = '#fff3d0';
    ctx.font = '700 19px system-ui, sans-serif';
    ctx.fillText(value, x + 32, y + 39);
  });
  ctx.restore();
}

function drawMinimap(ctx, game, x, y, w, h) {
  const maze = game.maze;
  const cell = Math.min(w / maze.cols, h / maze.rows);
  const bw = cell * maze.cols, bh = cell * maze.rows;
  const ox = x + (w - bw) / 2, oy = y + (h - bh) / 2;
  ctx.fillStyle = '#0d0b18';
  roundRect(ctx, ox - 5, oy - 5, bw + 10, bh + 10, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(201,162,77,0.5)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  for (let cy = 0; cy < maze.rows; cy++) {
    for (let cx = 0; cx < maze.cols; cx++) {
      const id = cy * maze.cols + cx;
      const lit = game.explored.has(id) || game.revealed.has(id);
      if (game.collapsed.has(id)) {
        ctx.fillStyle = '#06050c';
      } else if (lit) {
        const hue = paneHue(cx, cy, maze.cols, maze.rows, maze.seed);
        const g = ctx.createLinearGradient(ox + cx * cell, oy + cy * cell, ox + cx * cell, oy + (cy + 1) * cell);
        g.addColorStop(0, hsl(hue, 85, game.explored.has(id) ? 58 : 44));
        g.addColorStop(1, hsl(hue, 85, game.explored.has(id) ? 38 : 28));
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = '#262238';
      }
      ctx.fillRect(ox + cx * cell + 0.6, oy + cy * cell + 0.6, cell - 1.2, cell - 1.2);
    }
  }
  // Rose marker at the exit.
  const exit = cellXY(maze.cols, maze.exit);
  const ex = ox + (exit.x + 0.5) * cell, ey = oy + (exit.y + 0.5) * cell;
  drawGlow(ctx, ex, ey, cell * 1.15, 42, 0.9);
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.arc(ex, ey, Math.max(3, cell * 0.30), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#fff3d0';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#f3d98b';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ROSE', ex, ey - cell * 0.62);
  ctx.textAlign = 'left';
  // Player mote.
  const px = ox + (game.player.px + 0.5) * cell, py = oy + (game.player.py + 0.5) * cell;
  drawGlow(ctx, px, py, cell * 0.95, 48, 1);
  ctx.fillStyle = '#fffbe8';
  ctx.beginPath(); ctx.arc(px, py, Math.max(2.6, cell * 0.24), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e8a91e';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

const LEGEND = [
  ['lead', 'lead line — melt it with Space'],
  ['sooty', 'sooty pane — costs an extra step'],
  ['prism', 'prism shard — reveals panes around you'],
  ['jewel', 'jewel — chain drops for combo points'],
  ['cracked', 'cracked pane — crumbles behind you'],
  ['stream', 'light stream — carries you one pane'],
  ['soot', 'soot sprite — a sting adds 5 seconds'],
];

function legendIcon(ctx, kind, x, y) {
  ctx.save();
  ctx.translate(x, y);
  // Wax medallion behind the icon.
  const mg = ctx.createRadialGradient(-3, -4, 2, 0, 0, 13);
  mg.addColorStop(0, '#3d3658');
  mg.addColorStop(1, '#1b1730');
  ctx.fillStyle = mg;
  ctx.beginPath(); ctx.arc(0, 0, 12.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(201,162,77,0.65)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  if (kind === 'lead') {
    ctx.strokeStyle = '#8b93ad'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.stroke();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'sooty') {
    ctx.fillStyle = 'rgba(120,105,90,0.9)';
    for (const [ox, oy, r] of [[-3, 1, 5], [3, -2, 4.4], [1, 3.4, 3.6]]) {
      ctx.beginPath(); ctx.arc(ox, oy, r, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === 'prism') {
    ctx.fillStyle = 'rgba(200,232,255,0.95)';
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(6.5, 5.5); ctx.lineTo(-6.5, 5.5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke();
  } else if (kind === 'jewel') {
    ctx.fillStyle = hsl(348, 88, 55);
    ctx.beginPath();
    ctx.moveTo(0, -7.5); ctx.lineTo(6, -2.4); ctx.lineTo(3.8, 6.4); ctx.lineTo(-3.8, 6.4); ctx.lineTo(-6, -2.4);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-6, -2.4); ctx.lineTo(6, -2.4); ctx.stroke();
  } else if (kind === 'cracked') {
    ctx.strokeStyle = '#e8ddc0'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -7); ctx.lineTo(-1.5, -1); ctx.lineTo(2.5, 3); ctx.lineTo(0.5, 7.5);
    ctx.moveTo(-1.5, -1); ctx.lineTo(-6.5, 2.5);
    ctx.moveTo(2.5, 3); ctx.lineTo(7, 0.5);
    ctx.stroke();
  } else if (kind === 'stream') {
    ctx.strokeStyle = hsl(190, 90, 68); ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(4.5, 0); ctx.stroke();
    ctx.fillStyle = hsl(190, 90, 68);
    ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(2.5, -4); ctx.lineTo(2.5, 4); ctx.closePath(); ctx.fill();
  } else if (kind === 'soot') {
    ctx.fillStyle = '#17131f';
    for (const [ox, oy, r] of [[0, 0, 6.4], [-4.4, 2.6, 4.2], [4.4, 2.6, 4.2]]) {
      ctx.beginPath(); ctx.arc(ox, oy, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#ff4d4d';
    ctx.beginPath(); ctx.arc(-2.4, -1, 1.5, 0, Math.PI * 2); ctx.arc(2.4, -1, 1.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** Right sidebar: glass map, rose compass, legend, controls. */
export function drawSidebar(ctx, game, t) {
  const x = SIDEBAR_X, w = SIDEBAR_W;
  ctx.save();
  ctx.textBaseline = 'middle';

  // Glass map panel.
  plaque(ctx, x, 92, w, 252);
  panelTitle(ctx, 'GLASS MAP — fills with light', x + 18, 116, `${game.exploredPct()}% lit`);
  drawMinimap(ctx, game, x + 18, 134, w - 36, 196);

  // Rose compass panel.
  plaque(ctx, x, 356, w, 92);
  panelTitle(ctx, 'ROSE WINDOW', x + 18, 378);
  const cx = x + 52, cy = 416;
  drawGlow(ctx, cx, cy, 34, 42, 0.7);
  ctx.strokeStyle = 'rgba(201,162,77,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 26, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.strokeStyle = 'rgba(201,162,77,0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 21, cy + Math.sin(a) * 21);
    ctx.lineTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26);
    ctx.stroke();
  }
  const exit = cellXY(game.maze.cols, game.maze.exit);
  const ang = Math.atan2(exit.y - game.player.py, exit.x - game.player.px);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  const ng = ctx.createLinearGradient(-14, 0, 20, 0);
  ng.addColorStop(0, '#8a6a24');
  ng.addColorStop(1, '#ffd76a');
  ctx.fillStyle = ng;
  ctx.beginPath();
  ctx.moveTo(20, 0); ctx.lineTo(-6, -6.5); ctx.lineTo(-11, 0); ctx.lineTo(-6, 6.5);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fff3d0';
  ctx.beginPath(); ctx.arc(cx, cy, 3.6, 0, Math.PI * 2); ctx.fill();
  const dist = game.exitDistance();
  ctx.fillStyle = '#fff3d0';
  ctx.font = '700 21px system-ui, sans-serif';
  ctx.fillText(dist <= 0 ? 'You are home!' : dist === 1 ? '1 pane away' : `${dist} panes away`, x + 96, 408);
  ctx.fillStyle = '#b8a888';
  ctx.font = 'italic 13.5px Georgia, serif';
  ctx.fillText('follow the rose light', x + 96, 432);

  // Legend panel.
  plaque(ctx, x, 460, w, 196);
  panelTitle(ctx, 'ON THE GLASS', x + 18, 482);
  LEGEND.forEach(([kind, text], i) => {
    const ly = 510 + i * 20.5;
    legendIcon(ctx, kind, x + 34, ly);
    ctx.fillStyle = '#e6dcc2';
    ctx.font = '600 13.5px system-ui, sans-serif';
    ctx.fillText(text, x + 56, ly + 0.5);
  });

  // Controls panel.
  plaque(ctx, x, 668, w, 104);
  panelTitle(ctx, 'CONTROLS', x + 18, 690);
  ctx.fillStyle = '#e6dcc2';
  ctx.font = '600 13.5px system-ui, sans-serif';
  const lines = [
    'WASD / arrows walk the panes',
    'click a neighbour pane to step',
    'Space melts the lead you face',
    'R restart · P pause · M mute',
  ];
  lines.forEach((line, i) => ctx.fillText(line, x + 18, 714 + i * 15.5));

  ctx.restore();
}
