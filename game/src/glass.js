// glass.js — jewel palette, seeded randomness, and stained-glass drawing primitives.
// Every pane in Prisma is coloured from a small set of jewel hues so the whole
// board reads as one picture made of coloured glass joined by lead came.

export const VIEW_W = 1280;
export const VIEW_H = 800;

/** Deterministic PRNG (mulberry32) so a seed always builds the same window. */
export function rngFrom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable 0..1 hash of a cell coordinate, for per-pane texture. */
export function cellHash(x, y, seed) {
  let h = (seed ^ Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Jewel hues: sapphire, ruby, emerald, amethyst, amber, teal.
export const JEWEL_HUES = [222, 348, 152, 272, 38, 186];

/**
 * Hue for a pane. The board is composed like a picture: hue sweeps in broad
 * diagonal bands with a radial pull toward the rose window corner, snapped to
 * the nearest jewel so neighbouring panes contrast like real stained glass.
 */
export function paneHue(x, y, cols, rows, seed) {
  const band = (x * 0.62 + y * 1.05) / Math.max(cols, rows);
  const dx = (x - (cols - 1)) / cols;
  const dy = y / rows;
  const radial = Math.sqrt(dx * dx + dy * dy);
  const wobble = (cellHash(x, y, seed ^ 0x9e37) - 0.5) * 0.55;
  const pick = Math.abs(Math.floor(band * 3.1 + radial * 2.2 + wobble)) % JEWEL_HUES.length;
  const jitter = (cellHash(x, y, seed ^ 0x51f7) - 0.5) * 14;
  return JEWEL_HUES[pick] + jitter;
}

export function hsl(h, s, l, a = 1) {
  return `hsla(${((h % 360) + 360) % 360},${s}%,${l}%,${a})`;
}

/**
 * Draw one glass pane: jewel gradient, seeded bubbles and streaks, a bright
 * bevel on the top lip and shade on the bottom lip so light seems to pass
 * through uneven old glass. `glow` 0..1 lifts the pane toward white-gold.
 */
export function drawPane(ctx, px, py, size, hue, seedCell, glow, dim) {
  const inset = Math.max(2, size * 0.045);
  const x = px + inset, y = py + inset, w = size - inset * 2, h = size - inset * 2;
  const sat = dim ? 40 : 80;
  const top = (dim ? 23 : 48) + glow * 22;
  const mid = (dim ? 15 : 35) + glow * 18;
  const bot = (dim ? 9 : 23) + glow * 12;
  const g = ctx.createLinearGradient(x, y, x + w * 0.35, y + h);
  g.addColorStop(0, hsl(hue, sat, top));
  g.addColorStop(0.45, hsl(hue + 8, sat, mid));
  g.addColorStop(1, hsl(hue - 10, sat + 6, bot));
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);

  // Seeded bubbles and seed-streaks inside the glass.
  const rand = rngFrom(Math.floor(seedCell * 1e9) + 7);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const bubbles = Math.max(3, Math.floor(size / 9));
  for (let i = 0; i < bubbles; i++) {
    const bx = x + rand() * w, by = y + rand() * h, br = 0.8 + rand() * size * 0.045;
    ctx.fillStyle = `rgba(255,255,255,${0.05 + rand() * 0.13})`;
    ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < 3; i++) {
    const sx = x + rand() * w;
    ctx.strokeStyle = `rgba(255,255,255,${0.04 + rand() * 0.07})`;
    ctx.lineWidth = 1 + rand() * 2.2;
    ctx.beginPath();
    ctx.moveTo(sx, y - 2);
    ctx.quadraticCurveTo(sx + (rand() - 0.5) * size * 0.3, y + h * 0.5, sx + (rand() - 0.5) * size * 0.2, y + h + 2);
    ctx.stroke();
  }
  // Diagonal light wash across the pane.
  const wash = ctx.createLinearGradient(x, y, x + w, y + h);
  wash.addColorStop(0, `rgba(255,244,214,${0.10 + glow * 0.16})`);
  wash.addColorStop(0.5, 'rgba(255,244,214,0)');
  wash.addColorStop(1, 'rgba(10,6,30,0.16)');
  ctx.fillStyle = wash;
  ctx.fillRect(x, y, w, h);
  ctx.restore();

  // Bevel: bright top/left lip, shaded bottom/right lip.
  ctx.strokeStyle = `rgba(255,250,230,${0.35 + glow * 0.4})`;
  ctx.lineWidth = Math.max(1, size * 0.028);
  ctx.beginPath();
  ctx.moveTo(x, y + h); ctx.lineTo(x, y); ctx.lineTo(x + w, y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(8,4,24,0.45)';
  ctx.beginPath();
  ctx.moveTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h);
  ctx.stroke();
}

/** Thick lead came line with a soft highlight, the wall between panes. */
export function drawLead(ctx, x1, y1, x2, y2, width) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(5,4,14,0.55)';
  ctx.lineWidth = width + 2.5;
  ctx.beginPath(); ctx.moveTo(x1, y1 + 1.5); ctx.lineTo(x2, y2 + 1.5); ctx.stroke();
  const g = ctx.createLinearGradient(x1, y1, x2, y2);
  g.addColorStop(0, '#3a3f52');
  g.addColorStop(0.5, '#14161f');
  g.addColorStop(1, '#2b2f42');
  ctx.strokeStyle = g;
  ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = 'rgba(225,233,255,0.42)';
  ctx.lineWidth = Math.max(1.2, width * 0.26);
  ctx.beginPath(); ctx.moveTo(x1, y1 - width * 0.22); ctx.lineTo(x2, y2 - width * 0.22); ctx.stroke();
}

/** Round solder joint where lead lines meet. */
export function drawSolder(ctx, x, y, r) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r);
  g.addColorStop(0, '#9aa3bd');
  g.addColorStop(0.55, '#454b61');
  g.addColorStop(1, '#171a26');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

/** Soft radial glow, drawn with screen-like additive feel via alpha layers. */
export function drawGlow(ctx, x, y, r, hue, strength = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, hsl(hue, 95, 78, 0.55 * strength));
  g.addColorStop(0.35, hsl(hue, 90, 60, 0.28 * strength));
  g.addColorStop(1, hsl(hue, 90, 55, 0));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

/** Four-point sparkle star. */
export function drawSparkle(ctx, x, y, r, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#fff6d8';
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
  ctx.restore();
}

/** Faceted jewel drop: a cut gem with facet lines and a bright table. */
export function drawJewel(ctx, x, y, r, hue, t) {
  const bob = Math.sin(t * 0.004 + x * 0.05) * r * 0.08;
  const cy = y + bob;
  drawGlow(ctx, x, cy, r * 2.1, hue, 0.8);
  ctx.save();
  ctx.translate(x, cy);
  const pts = [[0, -r], [r * 0.78, -r * 0.32], [r * 0.5, r * 0.82], [-r * 0.5, r * 0.82], [-r * 0.78, -r * 0.32]];
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, hsl(hue, 92, 72));
  g.addColorStop(0.5, hsl(hue, 88, 50));
  g.addColorStop(1, hsl(hue, 90, 32));
  ctx.fillStyle = g;
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-r * 0.78, -r * 0.32); ctx.lineTo(r * 0.78, -r * 0.32);
  ctx.moveTo(0, -r); ctx.lineTo(-r * 0.3, -r * 0.32); ctx.lineTo(0, r * 0.82);
  ctx.moveTo(0, -r); ctx.lineTo(r * 0.3, -r * 0.32); ctx.lineTo(0, r * 0.82);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.ellipse(-r * 0.25, -r * 0.55, r * 0.16, r * 0.09, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  drawSparkle(ctx, x + r * 0.7, cy - r * 0.8, r * 0.42, 0.55 + 0.45 * Math.sin(t * 0.006 + x));
}

/** Triangular prism shard splitting a white beam into a small rainbow. */
export function drawPrism(ctx, x, y, r, t) {
  const bob = Math.sin(t * 0.0035 + y * 0.04) * r * 0.07;
  const cy = y + bob;
  drawGlow(ctx, x, cy, r * 2.3, 45, 0.75);
  ctx.save();
  ctx.translate(x, cy);
  // Rainbow fan leaving the prism.
  const hues = [348, 38, 55, 152, 222, 272];
  hues.forEach((hue, i) => {
    ctx.fillStyle = hsl(hue, 90, 62, 0.30);
    ctx.beginPath();
    ctx.moveTo(r * 0.25, 0);
    ctx.lineTo(r * 1.7, -r * 0.85 + i * r * 0.34);
    ctx.lineTo(r * 1.7, -r * 0.55 + i * r * 0.34);
    ctx.closePath(); ctx.fill();
  });
  // Incoming beam.
  ctx.fillStyle = 'rgba(255,250,230,0.35)';
  ctx.beginPath();
  ctx.moveTo(-r * 1.6, -r * 0.55); ctx.lineTo(-r * 0.3, -r * 0.08);
  ctx.lineTo(-r * 0.3, r * 0.16); ctx.lineTo(-r * 1.6, -r * 0.2);
  ctx.closePath(); ctx.fill();
  // Glass triangle.
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, 'rgba(230,246,255,0.95)');
  g.addColorStop(1, 'rgba(150,200,255,0.75)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(r * 0.85, r * 0.75); ctx.lineTo(-r * 0.85, r * 0.75);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1.6; ctx.stroke();
  ctx.strokeStyle = 'rgba(120,170,255,0.7)';
  ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(0, r * 0.75); ctx.stroke();
  ctx.restore();
}

/**
 * The rose window itself: concentric rings of jewel petals around a bright
 * core, slowly turning. Drawn at the exit cell and large on the title screen.
 */
export function drawRoseWindow(ctx, x, y, r, t) {
  drawGlow(ctx, x, y, r * 2.5, 42, 1);
  ctx.save();
  ctx.translate(x, y);
  // Outer stone ring.
  ctx.fillStyle = '#23202e';
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c9a24d';
  ctx.lineWidth = Math.max(1.5, r * 0.05);
  ctx.beginPath(); ctx.arc(0, 0, r * 0.97, 0, Math.PI * 2); ctx.stroke();

  const spin = t * 0.00006;
  // Petal ring: 12 jewel petals.
  for (let i = 0; i < 12; i++) {
    const a = spin + (i / 12) * Math.PI * 2;
    const hue = JEWEL_HUES[i % JEWEL_HUES.length];
    ctx.save();
    ctx.rotate(a);
    const g = ctx.createLinearGradient(0, -r * 0.92, 0, -r * 0.3);
    g.addColorStop(0, hsl(hue, 88, 62));
    g.addColorStop(1, hsl(hue, 85, 34));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.94);
    ctx.quadraticCurveTo(r * 0.20, -r * 0.66, r * 0.13, -r * 0.38);
    ctx.quadraticCurveTo(0, -r * 0.28, -r * 0.13, -r * 0.38);
    ctx.quadraticCurveTo(-r * 0.20, -r * 0.66, 0, -r * 0.94);
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,8,20,0.85)';
    ctx.lineWidth = Math.max(1, r * 0.035);
    ctx.stroke();
    ctx.restore();
  }
  // Inner ring of small roundels.
  for (let i = 0; i < 8; i++) {
    const a = -spin * 1.6 + (i / 8) * Math.PI * 2;
    const hue = JEWEL_HUES[(i + 2) % JEWEL_HUES.length];
    const cx = Math.cos(a) * r * 0.30, cy = Math.sin(a) * r * 0.30;
    const g = ctx.createRadialGradient(cx - r * 0.04, cy - r * 0.04, 1, cx, cy, r * 0.13);
    g.addColorStop(0, hsl(hue, 92, 74));
    g.addColorStop(1, hsl(hue, 88, 36));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.125, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(10,8,20,0.85)';
    ctx.lineWidth = Math.max(1, r * 0.03);
    ctx.stroke();
  }
  // Bright core.
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.24);
  core.addColorStop(0, '#fffbe8');
  core.addColorStop(0.55, '#ffd76a');
  core.addColorStop(1, '#e08a1e');
  ctx.fillStyle = core;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c9a24d';
  ctx.lineWidth = Math.max(1.2, r * 0.04);
  ctx.stroke();
  ctx.restore();
}
