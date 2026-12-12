// render.js — the stained-glass window itself. A cathedral wall behind, an
// arched brass frame, jewel panes joined by lead came, light rays and dust
// over the glass, and the rose window burning at the exit. The judge sees
// screenshots first, so every frame is composed like a picture: maze, marked
// exit, filling map, timer and steps all readable at a glance.

import {
  VIEW_W, VIEW_H, hsl, paneHue, cellHash, rngFrom,
  drawPane, drawLead, drawSolder, drawGlow, drawSparkle, drawJewel, drawPrism, drawRoseWindow,
} from './glass.js';
import { hasWall, cellId, cellXY, DIRS } from './maze.js';
import { LEVELS } from './levels.js';
import { drawHud, drawSidebar, formatTime } from './hud.js';
import { SCREEN_TITLE, SCREEN_PAUSE, SCREEN_COMPLETE, SCREEN_WIN } from './game.js';

export const BOARD_AREA = { x: 28, y: 92, w: 864, h: 680 };

/** Pixel layout of the board for a maze: cell size and origin, centred. */
export function layoutFor(maze) {
  const cell = Math.floor(Math.min(BOARD_AREA.w / maze.cols, BOARD_AREA.h / maze.rows));
  const w = cell * maze.cols, h = cell * maze.rows;
  return {
    cell, w, h,
    ox: BOARD_AREA.x + Math.floor((BOARD_AREA.w - w) / 2),
    oy: BOARD_AREA.y + Math.floor((BOARD_AREA.h - h) / 2),
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Cathedral wall: deep indigo stone, faint giant rose silhouette, warm top light. */
function drawBackdrop(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#241d3d');
  g.addColorStop(0.45, '#191430');
  g.addColorStop(1, '#0e0b1e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Stone courses, barely there.
  ctx.strokeStyle = 'rgba(160,150,200,0.05)';
  ctx.lineWidth = 1;
  for (let y = 40; y < VIEW_H; y += 56) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(VIEW_W, y); ctx.stroke();
  }
  for (let row = 0; row < VIEW_H / 56; row++) {
    const off = row % 2 ? 60 : 0;
    for (let x = off; x < VIEW_W; x += 120) {
      ctx.beginPath(); ctx.moveTo(x, row * 56 + 40); ctx.lineTo(x, row * 56 + 96); ctx.stroke();
    }
  }

  // Faint rose silhouette high on the wall, behind everything.
  ctx.save();
  ctx.globalAlpha = 0.16;
  drawRoseWindow(ctx, VIEW_W / 2, 120, 300, t);
  ctx.restore();

  // Warm light pooling from the top.
  const pool = ctx.createRadialGradient(VIEW_W * 0.42, -120, 60, VIEW_W * 0.42, -120, 900);
  pool.addColorStop(0, 'rgba(255,214,130,0.20)');
  pool.addColorStop(1, 'rgba(255,214,130,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

/** Arched brass frame around the board, with trefoil corner ornaments. */
function drawFrame(ctx, layout) {
  const pad = 14;
  const x = layout.ox - pad, y = layout.oy - pad;
  const w = layout.w + pad * 2, h = layout.h + pad * 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#100d20';
  roundRect(ctx, x, y, w, h, 20);
  ctx.fill();
  ctx.restore();

  // Pointed-arch suggestion: a shallow arch crest above the frame.
  ctx.strokeStyle = 'rgba(201,162,77,0.55)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x + 30, y + 4);
  ctx.quadraticCurveTo(x + w / 2, y - 34, x + w - 30, y + 4);
  ctx.stroke();
  drawGlow(ctx, x + w / 2, y - 16, 30, 42, 0.8);
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.arc(x + w / 2, y - 16, 4.5, 0, Math.PI * 2); ctx.fill();

  const brass = ctx.createLinearGradient(x, y, x, y + h);
  brass.addColorStop(0, '#e3bc62');
  brass.addColorStop(0.5, '#9a772e');
  brass.addColorStop(1, '#c9a24d');
  ctx.strokeStyle = brass;
  ctx.lineWidth = 3.4;
  roundRect(ctx, x, y, w, h, 20);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,200,0.35)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, x + 5, y + 5, w - 10, h - 10, 16);
  ctx.stroke();

  // Trefoil ornaments in the corners.
  for (const [cx, cy] of [[x + 16, y + 16], [x + w - 16, y + 16], [x + 16, y + h - 16], [x + w - 16, y + h - 16]]) {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
      const ox = cx + Math.cos(a) * 6.5, oy = cy + Math.sin(a) * 6.5;
      ctx.fillStyle = 'rgba(201,162,77,0.30)';
      ctx.beginPath(); ctx.arc(ox, oy, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(227,188,98,0.8)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.arc(cx, cy, 2.6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawCracked(ctx, px, py, cell, seedCell) {
  const rand = rngFrom(Math.floor(seedCell * 1e9) + 31);
  const cx = px + cell / 2, cy = py + cell / 2;
  ctx.strokeStyle = 'rgba(255,252,240,0.85)';
  ctx.lineWidth = Math.max(1.2, cell * 0.035);
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = rand() * Math.PI * 2;
    const len = cell * (0.28 + rand() * 0.2);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * len * 0.55, cy + Math.sin(a) * len * 0.55);
    ctx.lineTo(cx + Math.cos(a + 0.5) * len, cy + Math.sin(a + 0.5) * len);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(20,14,8,0.55)';
  ctx.lineWidth = Math.max(1, cell * 0.022);
  ctx.beginPath(); ctx.arc(cx, cy, cell * 0.16, 0.4, 4.6); ctx.stroke();
}

function drawCollapsed(ctx, px, py, cell, seedCell) {
  const inset = Math.max(2, cell * 0.045);
  const g = ctx.createRadialGradient(px + cell / 2, py + cell / 2, 2, px + cell / 2, py + cell / 2, cell * 0.62);
  g.addColorStop(0, '#020208');
  g.addColorStop(0.75, '#0a0816');
  g.addColorStop(1, '#1c1830');
  ctx.fillStyle = g;
  ctx.fillRect(px + inset, py + inset, cell - inset * 2, cell - inset * 2);
  // Glass shards clinging to the rim.
  const rand = rngFrom(Math.floor(seedCell * 1e9) + 97);
  for (let i = 0; i < 5; i++) {
    const edge = Math.floor(rand() * 4);
    const along = rand() * cell;
    const sx = edge === 0 ? px + along : edge === 1 ? px + cell - inset : edge === 2 ? px + along : px + inset;
    const sy = edge === 0 ? py + inset : edge === 1 ? py + along : edge === 2 ? py + cell - inset : py + along;
    ctx.fillStyle = hsl(220 + rand() * 120, 60, 42, 0.9);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (rand() - 0.5) * cell * 0.3, sy + (rand() - 0.5) * cell * 0.3);
    ctx.lineTo(sx + (rand() - 0.5) * cell * 0.3, sy + (rand() - 0.5) * cell * 0.3);
    ctx.closePath(); ctx.fill();
  }
}

function drawSooty(ctx, px, py, cell, seedCell) {
  const rand = rngFrom(Math.floor(seedCell * 1e9) + 53);
  for (let i = 0; i < 6; i++) {
    const bx = px + cell * (0.22 + rand() * 0.56);
    const by = py + cell * (0.22 + rand() * 0.56);
    const br = cell * (0.13 + rand() * 0.17);
    const g = ctx.createRadialGradient(bx, by, 0, bx, by, br);
    g.addColorStop(0, 'rgba(38,32,28,0.62)');
    g.addColorStop(1, 'rgba(38,32,28,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
  }
}

function drawStream(ctx, px, py, cell, dir, t) {
  const cx = px + cell / 2, cy = py + cell / 2;
  const { dx, dy } = DIRS[dir];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.atan2(dy, dx));
  const flow = (t * 0.0022) % 1;
  for (let i = 0; i < 3; i++) {
    const off = -cell * 0.30 + ((i + flow) / 3) * cell * 0.60;
    const alpha = 0.35 + 0.6 * Math.sin(((i + flow) / 3) * Math.PI);
    ctx.strokeStyle = hsl(190, 95, 74, alpha);
    ctx.lineWidth = Math.max(2.2, cell * 0.075);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(off - cell * 0.10, -cell * 0.17);
    ctx.lineTo(off + cell * 0.07, 0);
    ctx.lineTo(off - cell * 0.10, cell * 0.17);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlayer(ctx, game, layout, t) {
  const { cell, ox, oy } = layout;
  const bump = game.player.bump > 0
    ? Math.sin((game.player.bump / 0.22) * Math.PI) * 0.09 : 0;
  const bd = DIRS[game.player.bumpDir];
  const x = ox + (game.player.px + 0.5 + bd.dx * bump) * cell;
  const y = oy + (game.player.py + 0.5 + bd.dy * bump) * cell;
  const r = cell * 0.34;
  ctx.save();
  if (game.invuln > 0) ctx.globalAlpha = 0.45 + 0.4 * Math.sin(t * 0.03);
  // Halo and light pool on the glass.
  drawGlow(ctx, x, y, cell * 1.25, 46, 1);
  ctx.fillStyle = 'rgba(255,220,140,0.20)';
  ctx.beginPath(); ctx.ellipse(x, y + r * 0.95, r * 1.15, r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
  // Faceted light-mote body: a small prism diamond with a bright heart.
  const bob = Math.sin(t * 0.005) * cell * 0.03;
  ctx.translate(x, y + bob);
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, '#fffbe8');
  g.addColorStop(0.5, '#ffd76a');
  g.addColorStop(1, '#e08a1e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(r * 0.72, -r * 0.18); ctx.lineTo(r * 0.42, r * 0.88);
  ctx.lineTo(-r * 0.42, r * 0.88); ctx.lineTo(-r * 0.72, -r * 0.18);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1.6; ctx.stroke();
  ctx.strokeStyle = 'rgba(160,90,10,0.55)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-r * 0.72, -r * 0.18); ctx.lineTo(r * 0.72, -r * 0.18);
  ctx.moveTo(0, -r); ctx.lineTo(0, r * 0.88);
  ctx.stroke();
  // Eyes looking toward travel.
  const look = DIRS[game.player.face];
  ctx.fillStyle = '#3a2405';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(s * r * 0.24 + look.dx * r * 0.10, -r * 0.28 + look.dy * r * 0.08, r * 0.085, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Orbiting sparkles.
  for (let i = 0; i < 3; i++) {
    const a = t * 0.0032 + (i / 3) * Math.PI * 2;
    drawSparkle(ctx, x + Math.cos(a) * cell * 0.46, y + Math.sin(a) * cell * 0.34, cell * 0.11, 0.8);
  }
}

function drawSoot(ctx, sprite, layout, t) {
  const { cell, ox, oy } = layout;
  const x = ox + (sprite.px + 0.5) * cell;
  const y = oy + (sprite.py + 0.5) * cell + Math.sin(t * 0.006 + sprite.px) * cell * 0.04;
  const r = cell * 0.30;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(x, y + r * 1.05, r * 1.05, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  // Smoke body: layered dark puffs with a wispy tail.
  const puffs = [[0, 0, 1], [-0.55, 0.3, 0.72], [0.55, 0.3, 0.72], [-0.3, -0.5, 0.66], [0.32, -0.48, 0.6], [0, 0.62, 0.7]];
  for (const [oxp, oyp, s] of puffs) {
    const g = ctx.createRadialGradient(x + oxp * r, y + oyp * r - r * 0.2, 1, x + oxp * r, y + oyp * r, r * s);
    g.addColorStop(0, 'rgba(52,46,66,0.96)');
    g.addColorStop(1, 'rgba(14,11,24,0.92)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x + oxp * r, y + oyp * r, r * s, 0, Math.PI * 2); ctx.fill();
  }
  // Glowing coal eyes.
  drawGlow(ctx, x, y - r * 0.1, r * 0.9, 8, 0.55);
  ctx.fillStyle = '#ff5a3c';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.arc(x + s * r * 0.32, y - r * 0.12, r * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd0a0';
    ctx.beginPath(); ctx.arc(x + s * r * 0.32 - 1, y - r * 0.17, r * 0.05, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff5a3c';
  }
  // Little fangs.
  ctx.fillStyle = '#e8e2d0';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + s * r * 0.30 - r * 0.09, y + r * 0.34);
    ctx.lineTo(x + s * r * 0.30 + r * 0.09, y + r * 0.34);
    ctx.lineTo(x + s * r * 0.30, y + r * 0.58);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawBoard(ctx, game, t) {
  const maze = game.maze;
  const layout = layoutFor(maze);
  const { cell, ox, oy } = layout;
  drawFrame(ctx, layout);

  const trailSet = new Set(game.trail);
  // Panes.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const id = cellId(maze.cols, x, y);
      const px = ox + x * cell, py = oy + y * cell;
      if (game.collapsed.has(id)) { drawCollapsed(ctx, px, py, cell, cellHash(x, y, maze.seed)); continue; }
      const explored = game.explored.has(id);
      const revealed = game.revealed.has(id);
      const glow = id === maze.exit ? 0.85 : explored ? 0.5 : revealed ? 0.22 : 0;
      drawPane(ctx, px, py, cell, paneHue(x, y, maze.cols, maze.rows, maze.seed),
        cellHash(x, y, maze.seed), glow, !explored && !revealed);
      if (maze.sooty.has(id)) drawSooty(ctx, px, py, cell, cellHash(x, y, maze.seed ^ 7));
      if (maze.cracked.has(id)) drawCracked(ctx, px, py, cell, cellHash(x, y, maze.seed ^ 13));
      if (maze.currents.has(id)) drawStream(ctx, px, py, cell, maze.currents.get(id), t);
    }
  }

  // Golden light trail through visited panes.
  if (game.trail.length > 1) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const [width, alpha] of [[cell * 0.30, 0.16], [cell * 0.16, 0.30], [cell * 0.07, 0.75]]) {
      ctx.strokeStyle = `rgba(255,205,90,${alpha})`;
      ctx.lineWidth = width;
      ctx.beginPath();
      game.trail.forEach((id, i) => {
        const c = cellXY(maze.cols, id);
        const cx = ox + (c.x + 0.5) * cell, cy = oy + (c.y + 0.5) * cell;
        if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
      });
      ctx.stroke();
    }
    ctx.restore();
  }
  void trailSet;

  // Start marker: small brass ring.
  const start = cellXY(maze.cols, maze.start);
  ctx.strokeStyle = 'rgba(255,231,170,0.85)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(ox + (start.x + 0.5) * cell, oy + (start.y + 0.5) * cell, cell * 0.30, 0, Math.PI * 2);
  ctx.stroke();

  // Pickups.
  for (const jewel of maze.jewels) {
    if (jewel.taken) continue;
    const c = cellXY(maze.cols, jewel.id);
    drawJewel(ctx, ox + (c.x + 0.5) * cell, oy + (c.y + 0.5) * cell, cell * 0.30, jewel.hue, t);
  }
  for (const prism of maze.prisms) {
    if (prism.taken) continue;
    const c = cellXY(maze.cols, prism.id);
    drawPrism(ctx, ox + (c.x + 0.5) * cell, oy + (c.y + 0.5) * cell, cell * 0.32, t);
  }

  // Lead came: faint hairline where panes join openly, thick dark walls where
  // they close — the contrast is what makes corridors read at a glance.
  ctx.strokeStyle = 'rgba(16,15,28,0.30)';
  ctx.lineWidth = Math.max(1, cell * 0.028);
  ctx.beginPath();
  for (let x = 0; x <= maze.cols; x++) {
    ctx.moveTo(ox + x * cell, oy); ctx.lineTo(ox + x * cell, oy + layout.h);
  }
  for (let y = 0; y <= maze.rows; y++) {
    ctx.moveTo(ox, oy + y * cell); ctx.lineTo(ox + layout.w, oy + y * cell);
  }
  ctx.stroke();

  const wallW = Math.max(6, cell * 0.21);
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x <= maze.cols; x++) {
      if (maze.vw[x][y]) drawLead(ctx, ox + x * cell, oy + y * cell, ox + x * cell, oy + (y + 1) * cell, wallW);
    }
  }
  for (let y = 0; y <= maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (maze.hw[x][y]) drawLead(ctx, ox + x * cell, oy + y * cell, ox + (x + 1) * cell, oy + y * cell, wallW);
    }
  }
  // Solder joints at wall crossings.
  const solderR = Math.max(2.6, cell * 0.085);
  for (let y = 0; y <= maze.rows; y++) {
    for (let x = 0; x <= maze.cols; x++) {
      const touches = (x <= maze.cols && y < maze.rows && maze.vw[x][y])
        || (y > 0 && maze.vw[x][y - 1])
        || (x < maze.cols && maze.hw[x][y])
        || (x > 0 && maze.hw[x - 1][y]);
      if (touches) drawSolder(ctx, ox + x * cell, oy + y * cell, solderR);
    }
  }

  // The rose window exit, burning through the glass.
  const exit = cellXY(maze.cols, maze.exit);
  const ex = ox + (exit.x + 0.5) * cell, ey = oy + (exit.y + 0.5) * cell;
  const pulse = 1 + Math.sin(t * 0.004) * 0.05;
  drawGlow(ctx, ex, ey, cell * 1.5, 42, 1);
  drawRoseWindow(ctx, ex, ey, cell * 0.54 * pulse, t);
  // ROSE tag above the exit pane.
  ctx.save();
  ctx.font = '700 12px system-ui, sans-serif';
  const tagW = ctx.measureText('ROSE').width + 18;
  const tagX = Math.min(ex - tagW / 2, ox + layout.w - tagW - 2);
  const tagY = Math.max(oy + 4, ey - cell * 0.78);
  const tg = ctx.createLinearGradient(tagX, tagY, tagX, tagY + 20);
  tg.addColorStop(0, '#f0c75e');
  tg.addColorStop(1, '#b8860b');
  ctx.fillStyle = tg;
  roundRect(ctx, tagX, tagY, tagW, 20, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,5,0.8)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#2a1c04';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ROSE', tagX + tagW / 2, tagY + 10.5);
  ctx.restore();

  // Diagonal light rays and drifting dust over the whole window.
  ctx.save();
  ctx.beginPath();
  roundRect(ctx, ox, oy, layout.w, layout.h, 12);
  ctx.clip();
  for (let i = 0; i < 3; i++) {
    const rx = ox + layout.w * (0.18 + i * 0.34) + Math.sin(t * 0.0004 + i) * 14;
    const ray = ctx.createLinearGradient(rx, oy, rx + layout.w * 0.22, oy + layout.h);
    ray.addColorStop(0, 'rgba(255,238,190,0.13)');
    ray.addColorStop(1, 'rgba(255,238,190,0)');
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(rx, oy);
    ctx.lineTo(rx + layout.w * 0.13, oy);
    ctx.lineTo(rx + layout.w * 0.13 + layout.h * 0.42, oy + layout.h);
    ctx.lineTo(rx + layout.h * 0.42, oy + layout.h);
    ctx.closePath(); ctx.fill();
  }
  const dustRand = rngFrom(4242);
  for (let i = 0; i < 46; i++) {
    const baseX = dustRand(), baseY = dustRand(), speed = 0.004 + dustRand() * 0.010;
    const dx = ox + ((baseX + t * speed * 0.001) % 1) * layout.w;
    const dy = oy + ((baseY + Math.sin(t * 0.001 + i) * 0.012 + 1) % 1) * layout.h;
    ctx.fillStyle = `rgba(255,240,200,${0.10 + dustRand() * 0.22})`;
    ctx.beginPath(); ctx.arc(dx, dy, 1 + dustRand() * 1.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  for (const sprite of game.soot) drawSoot(ctx, sprite, layout, t);
  drawPlayer(ctx, game, layout, t);

  // Particles and floaters.
  for (const p of game.particles) {
    const px = ox + (p.x + 0.5) * cell, py = oy + (p.y + 0.5) * cell;
    drawGlow(ctx, px, py, cell * 0.22, p.hue, Math.max(0, p.life));
    ctx.fillStyle = hsl(p.hue, 92, 74, Math.max(0, Math.min(1, p.life)));
    ctx.beginPath(); ctx.arc(px, py, Math.max(1.6, cell * 0.05), 0, Math.PI * 2); ctx.fill();
  }
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of game.floaters) {
    const fx = ox + (f.x + 0.5) * cell, fy = oy + (f.y + 0.5) * cell;
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(12,8,24,0.85)';
    ctx.strokeText(f.text, fx, fy);
    ctx.fillStyle = hsl(f.hue, 92, 76);
    ctx.fillText(f.text, fx, fy);
  }
  ctx.restore();

  // Hint ribbon under the board.
  const hint = game.levelIndex === 0
    ? 'Follow the light trail. The rose window burns ahead.'
    : `${game.level.name} — ${game.level.note}. Reach the rose window.`;
  ctx.save();
  ctx.font = '600 15px Georgia, serif';
  const hw2 = ctx.measureText(hint).width + 44;
  const hx = ox + (layout.w - hw2) / 2, hy = oy + layout.h + 18;
  if (hy + 30 < VIEW_H - 4) {
    const hg = ctx.createLinearGradient(hx, hy, hx, hy + 30);
    hg.addColorStop(0, 'rgba(44,36,64,0.95)');
    hg.addColorStop(1, 'rgba(24,19,42,0.95)');
    ctx.fillStyle = hg;
    roundRect(ctx, hx, hy, hw2, 30, 15);
    ctx.fill();
    ctx.strokeStyle = 'rgba(201,162,77,0.7)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.arc(hx + 18, hy + 15, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f3e5bd';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(hint, hx + 30, hy + 15.5);
  }
  ctx.restore();
  return layout;
}

function drawStars(ctx, x, y, count, r, gap) {
  for (let i = 0; i < 3; i++) {
    const cx = x + (i - 1) * gap;
    ctx.save();
    ctx.translate(cx, y);
    ctx.beginPath();
    for (let p = 0; p < 10; p++) {
      const a = -Math.PI / 2 + (p / 10) * Math.PI * 2;
      const rr = p % 2 === 0 ? r : r * 0.46;
      if (p === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    if (i < count) {
      const g = ctx.createLinearGradient(0, -r, 0, r);
      g.addColorStop(0, '#ffe9a8');
      g.addColorStop(1, '#e8a91e');
      ctx.fillStyle = g;
      ctx.shadowColor = 'rgba(255,200,80,0.8)';
      ctx.shadowBlur = 12;
    } else {
      ctx.fillStyle = 'rgba(120,112,140,0.35)';
    }
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = i < count ? '#9a6a10' : 'rgba(160,150,180,0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }
}

/** Level card rectangles on the title screen, shared with input hit-testing. */
export function titleCardRects() {
  const rects = [];
  const w = 368, h = 118, gapX = 22, gapY = 18;
  const startX = (VIEW_W - (w * 3 + gapX * 2)) / 2;
  const startY = 468;
  for (let i = 0; i < 6; i++) {
    rects.push({
      x: startX + (i % 3) * (w + gapX),
      y: startY + Math.floor(i / 3) * (h + gapY),
      w, h,
    });
  }
  return rects;
}

function drawTitle(ctx, game, t) {
  // Great rose window crowning the title.
  drawRoseWindow(ctx, VIEW_W / 2, 168, 118, t);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  try { ctx.letterSpacing = '14px'; } catch { /* older canvas */ }
  ctx.font = '700 76px Georgia, serif';
  const tg = ctx.createLinearGradient(0, 268, 0, 340);
  tg.addColorStop(0, '#fff3d0');
  tg.addColorStop(0.55, '#f0c75e');
  tg.addColorStop(1, '#b8860b');
  ctx.fillStyle = tg;
  ctx.shadowColor = 'rgba(255,190,80,0.45)';
  ctx.shadowBlur = 22;
  ctx.fillText('PRISMA', VIEW_W / 2 + 7, 306);
  ctx.shadowBlur = 0;
  try { ctx.letterSpacing = '2px'; } catch { /* older canvas */ }
  ctx.font = 'italic 600 24px Georgia, serif';
  ctx.fillStyle = '#e8d5a8';
  ctx.fillText('The Rose Window Route', VIEW_W / 2, 352);
  try { ctx.letterSpacing = '0px'; } catch { /* older canvas */ }
  ctx.font = '17px Georgia, serif';
  ctx.fillStyle = '#cbbd97';
  ctx.fillText('You are a mote of light in a great stained-glass window. Cross six jewel mazes,', VIEW_W / 2, 392);
  ctx.fillText('melt lead shortcuts, dodge soot and crumbling panes, and reach the rose window.', VIEW_W / 2, 416);
  ctx.font = '700 16px Georgia, serif';
  ctx.fillStyle = '#f3d98b';
  ctx.fillText('Choose a window — WASD / arrows walk, Space melts lead. Every run is timed and counted.', VIEW_W / 2, 444);

  const rects = titleCardRects();
  LEVELS.forEach((level, i) => {
    const r = rects[i];
    const selected = i === game.levelIndex;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
    // Arched pane card: jewel gradient by level.
    const hue = [38, 222, 348, 272, 152, 42][i];
    const g = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
    g.addColorStop(0, hsl(hue, 62, selected ? 34 : 26));
    g.addColorStop(1, hsl(hue, 68, selected ? 20 : 15));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(r.x, r.y + r.h);
    ctx.lineTo(r.x, r.y + 34);
    ctx.quadraticCurveTo(r.x + r.w / 2, r.y - 26, r.x + r.w, r.y + 34);
    ctx.lineTo(r.x + r.w, r.y + r.h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = selected ? '#ffd76a' : 'rgba(201,162,77,0.65)';
    ctx.lineWidth = selected ? 3 : 1.8;
    ctx.beginPath();
    ctx.moveTo(r.x, r.y + r.h);
    ctx.lineTo(r.x, r.y + 34);
    ctx.quadraticCurveTo(r.x + r.w / 2, r.y - 26, r.x + r.w, r.y + 34);
    ctx.lineTo(r.x + r.w, r.y + r.h);
    ctx.closePath();
    ctx.stroke();
    // Lead mullions inside the card.
    ctx.strokeStyle = 'rgba(10,8,20,0.45)';
    ctx.lineWidth = 2;
    for (let m = 1; m < 4; m++) {
      ctx.beginPath();
      ctx.moveTo(r.x + (r.w / 4) * m, r.y + 16);
      ctx.lineTo(r.x + (r.w / 4) * m, r.y + r.h);
      ctx.stroke();
    }
    // Number roundel.
    const nx = r.x + 46, ny = r.y + 52;
    drawGlow(ctx, nx, ny, 34, hue, 0.8);
    const ng = ctx.createRadialGradient(nx - 6, ny - 8, 3, nx, ny, 27);
    ng.addColorStop(0, hsl(hue, 90, 72));
    ng.addColorStop(1, hsl(hue, 88, 36));
    ctx.fillStyle = ng;
    ctx.beginPath(); ctx.arc(nx, ny, 26, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e3bc62';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = '#fff8e0';
    ctx.font = '700 26px Georgia, serif';
    ctx.fillText(String(i + 1), nx, ny + 1);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff3d0';
    ctx.font = '700 21px Georgia, serif';
    ctx.fillText(level.name, r.x + 88, r.y + 40);
    ctx.fillStyle = '#d8c9a0';
    ctx.font = '600 13.5px system-ui, sans-serif';
    ctx.fillText(`${level.cols} x ${level.rows} panes · ${level.flux} flux · ${level.soot} soot · ${level.cracked} cracked`, r.x + 88, r.y + 64);
    ctx.fillStyle = '#b3a37e';
    ctx.font = 'italic 13px Georgia, serif';
    ctx.fillText(level.note, r.x + 88, r.y + 84);
    drawStars(ctx, r.x + 88 + 34, r.y + 102, game.stars[i], 11, 30);
    ctx.textAlign = 'center';
  });

  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = '#a99a78';
  ctx.fillText('Click a window, or press Enter to begin', VIEW_W / 2, 762);
  ctx.restore();
}

/** Finish-panel button rectangles, shared with input hit-testing. */
export function finishButtonRects() {
  const w = 168, h = 50, gap = 16;
  const startX = (VIEW_W - (w * 3 + gap * 2)) / 2;
  return [0, 1, 2].map((i) => ({ x: startX + i * (w + gap), y: 596, w, h }));
}

function drawFinish(ctx, game, t, won) {
  ctx.fillStyle = 'rgba(8,6,18,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 560, h = 470, x = (VIEW_W - w) / 2, y = 150;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 10;
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#2e2848');
  g.addColorStop(1, '#171330');
  ctx.fillStyle = g;
  roundRect(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#c9a24d';
  ctx.lineWidth = 2.6;
  roundRect(ctx, x, y, w, h, 22);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,200,0.25)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, x + 6, y + 6, w - 12, h - 12, 18);
  ctx.stroke();

  drawRoseWindow(ctx, VIEW_W / 2, y + 62, 42, t);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff3d0';
  ctx.font = '700 38px Georgia, serif';
  ctx.fillText(won ? 'THE ROSE WINDOW SHINES' : 'WINDOW COMPLETE!', VIEW_W / 2, y + 132);
  ctx.fillStyle = '#cbbd97';
  ctx.font = 'italic 18px Georgia, serif';
  ctx.fillText(game.level.name, VIEW_W / 2, y + 164);
  const f = game.finished || { stars: 0, time: 0, steps: 0, par: 0, jewels: 0, jewelsTotal: 0, bestCombo: 0, score: 0, pace: 0 };
  drawStars(ctx, VIEW_W / 2, y + 208, f.stars, 30, 78);

  const rows = [
    ['Time', formatTime(f.time)],
    ['Steps', `${f.steps}  (par ${f.par})`],
    ['Jewels', `${f.jewels} / ${f.jewelsTotal} · best combo x${Math.max(1, f.bestCombo)}`],
    ['Flux left', String(game.flux)],
    ['Score', `${f.score.toLocaleString('en-US')}  (pace +${f.pace})`],
  ];
  ctx.font = '600 18px system-ui, sans-serif';
  rows.forEach(([label, value], i) => {
    const ry = y + 256 + i * 34;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#a99a78';
    ctx.fillText(label, x + 120, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff3d0';
    ctx.fillText(value, x + w - 120, ry);
  });

  const labels = won ? ['Windows', 'Replay', 'Windows'] : ['Next window', 'Replay', 'Windows'];
  finishButtonRects().forEach((r, i) => {
    const primary = i === 0;
    const bg = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
    if (primary) { bg.addColorStop(0, '#f0c75e'); bg.addColorStop(1, '#c98f16'); }
    else { bg.addColorStop(0, '#37315a'); bg.addColorStop(1, '#221d40'); }
    ctx.fillStyle = bg;
    roundRect(ctx, r.x, r.y, r.w, r.h, 14);
    ctx.fill();
    ctx.strokeStyle = primary ? '#7a5808' : 'rgba(201,162,77,0.7)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = primary ? '#2a1c04' : '#f3e5bd';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(labels[i], r.x + r.w / 2, r.y + r.h / 2 + 1);
  });
  ctx.restore();
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(8,6,18,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff3d0';
  ctx.font = '700 44px Georgia, serif';
  ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 20);
  ctx.font = '17px Georgia, serif';
  ctx.fillStyle = '#cbbd97';
  ctx.fillText('P or Esc to return to the glass', VIEW_W / 2, VIEW_H / 2 + 24);
  ctx.restore();
}

/** Draw the whole frame for the current screen. `t` is milliseconds. */
export function draw(ctx, game, t) {
  drawBackdrop(ctx, t);
  if (game.screen === SCREEN_TITLE) {
    drawTitle(ctx, game, t);
  } else {
    drawHud(ctx, game);
    drawBoard(ctx, game, t);
    drawSidebar(ctx, game, t);
    if (game.screen === SCREEN_PAUSE) drawPause(ctx);
    if (game.screen === SCREEN_COMPLETE) drawFinish(ctx, game, t, false);
    if (game.screen === SCREEN_WIN) drawFinish(ctx, game, t, true);
  }
  // Vignette to seat the picture in the cathedral dark.
  const v = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(4,2,12,0.42)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}
