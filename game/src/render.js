// All drawing: dusk sky, pseudo-3D road, vector karts, scenery and HUD.
// Everything is drawn with canvas shapes, so the game needs no image files.

import { CAMERA_DEPTH, CAMERA_HEIGHT, DRAW_DISTANCE, PLAYER_Z, ROAD_WIDTH, SEGMENT_LENGTH, TOTAL_LAPS } from './track.js';
import { ordinal } from './karts.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function project(p, cameraX, cameraY, cameraZ, width, height) {
  const dz = p.world.z - cameraZ;
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = dz;
  p.screen.scale = CAMERA_DEPTH / Math.max(1, dz);
  p.screen.x = Math.round(width / 2 + (p.screen.scale * p.camera.x * width) / 2);
  p.screen.y = Math.round(height / 2 - (p.screen.scale * p.camera.y * height) / 2);
  p.screen.w = Math.round((p.screen.scale * ROAD_WIDTH * width) / 2);
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

export function drawSky(ctx, skyOffset, hillOffset, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H * 0.62);
  grad.addColorStop(0, '#0a2547');
  grad.addColorStop(0.45, '#14506e');
  grad.addColorStop(0.78, '#e2703a');
  grad.addColorStop(1, '#ffb35c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Stars fading toward the horizon.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 90; i++) {
    const sx = ((i * 173.3 - skyOffset * 0.4) % VIEW_W + VIEW_W) % VIEW_W;
    const sy = (i * 47.7) % 250;
    const tw = 0.5 + 0.5 * Math.sin(time * 2 + i);
    ctx.globalAlpha = (1 - sy / 280) * (0.35 + tw * 0.6);
    ctx.fillRect(sx, sy, 2.4, 2.4);
  }
  ctx.globalAlpha = 1;
  // Moon with a warm halo.
  const moonX = 1050 - (skyOffset % 60);
  const halo = ctx.createRadialGradient(moonX, 96, 8, moonX, 96, 110);
  halo.addColorStop(0, 'rgba(255,236,190,0.55)');
  halo.addColorStop(1, 'rgba(255,236,190,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(moonX - 120, -20, 240, 240);
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath();
  ctx.arc(moonX, 96, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(230,205,160,0.7)';
  ctx.beginPath();
  ctx.arc(moonX - 11, 86, 7, 0, Math.PI * 2);
  ctx.arc(moonX + 13, 108, 5, 0, Math.PI * 2);
  ctx.fill();
  // Two mountain ridges, the far one hazier.
  ridge(ctx, hillOffset * 0.35, 356, 92, '#1d4a63');
  ridge(ctx, hillOffset * 0.7, 392, 64, '#123c33');
  // Fireflies drifting over the paddies.
  ctx.fillStyle = '#ffe98a';
  for (let i = 0; i < 26; i++) {
    const fx = ((i * 211.7 + Math.sin(time * 0.7 + i * 2.1) * 26 - hillOffset) % VIEW_W + VIEW_W) % VIEW_W;
    const fy = 400 + ((i * 61.3) % 190) + Math.cos(time + i) * 7;
    ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(time * 1.6 + i * 1.3));
    ctx.beginPath();
    ctx.arc(fx, fy, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function ridge(ctx, offset, baseY, amp, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  for (let x = 0; x <= VIEW_W; x += 32) {
    const t = (x + offset) / 190;
    const y = baseY - Math.abs(Math.sin(t) * amp + Math.sin(t * 2.7) * amp * 0.35);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(VIEW_W, baseY + 90);
  ctx.lineTo(0, baseY + 90);
  ctx.closePath();
  ctx.fill();
}

const ROAD_COLORS = [
  { road: '#3c4356', grass: '#14532d', rumble: '#f4e3c1', lane: '#ffe9b8', water: '#1b6f7a' },
  { road: '#454e63', grass: '#17603a', rumble: '#d9534f', lane: '#ffe9b8', water: '#21808d' },
];

function renderSegment(ctx, x1, y1, w1, x2, y2, w2, color, index) {
  const c = ROAD_COLORS[color];
  // Paddy fields either side, alternating flooded strips that catch the sky.
  ctx.fillStyle = c.grass;
  ctx.fillRect(0, y2, VIEW_W, y1 - y2);
  if (color === 0) {
    ctx.fillStyle = c.water;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(0, y2, Math.max(0, x2 - w2 * 1.55), y1 - y2);
    ctx.fillRect(x2 + w2 * 1.55, y2, VIEW_W, y1 - y2);
    ctx.globalAlpha = 1;
  }
  const r1 = w1 / 7;
  const r2 = w2 / 7;
  polygon(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, c.rumble);
  polygon(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, c.rumble);
  polygon(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, c.road);
  if (color === 0) {
    const lw1 = w1 * 0.018;
    const lw2 = w2 * 0.018;
    for (const laneX of [-1 / 3, 1 / 3]) {
      polygon(
        ctx,
        x1 + laneX * w1 - lw1, y1, x1 + laneX * w1 + lw1, y1,
        x2 + laneX * w2 + lw2, y2, x2 + laneX * w2 - lw2, y2,
        c.lane,
      );
    }
  }
  // Start/finish checker band.
  if (index === 1 || index === 2) {
    const cells = 12;
    for (let i = 0; i < cells; i++) {
      const t1 = -1 + (2 * i) / cells;
      const t2 = -1 + (2 * (i + 1)) / cells;
      polygon(
        ctx,
        x1 + t1 * w1, y1, x1 + t2 * w1, y1,
        x2 + t2 * w2, y2, x2 + t1 * w2, y2,
        (i + index) % 2 ? '#f8f8f8' : '#14181f',
      );
    }
  }
}

// --- Vector scenery -------------------------------------------------------

function drawLanternPole(ctx, x, y, s, glow) {
  const h = 340 * s;
  ctx.strokeStyle = '#2d1d12';
  ctx.lineWidth = Math.max(1, 9 * s);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - h);
  ctx.stroke();
  const colors = ['#ff5d47', '#ffb03a', '#ff7eb6'];
  for (let i = 0; i < 3; i++) {
    const ly = y - h + i * 52 * s;
    const r = (26 - i * 3) * s;
    if (glow) {
      const g = ctx.createRadialGradient(x, ly, 2, x, ly, r * 3.2);
      g.addColorStop(0, 'rgba(255,176,58,0.5)');
      g.addColorStop(1, 'rgba(255,176,58,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r * 3.2, ly - r * 3.2, r * 6.4, r * 6.4);
    }
    ctx.fillStyle = colors[i];
    ctx.beginPath();
    ctx.ellipse(x, ly, r * 0.82, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,20,0,0.45)';
    ctx.lineWidth = Math.max(1, 2 * s);
    for (const t of [-0.45, 0, 0.45]) {
      ctx.beginPath();
      ctx.ellipse(x, ly, Math.max(1, r * 0.82 * Math.abs(t) + 1), r, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffe9b8';
    ctx.fillRect(x - r * 0.3, ly - r - 4 * s, r * 0.6, 5 * s);
  }
}

function drawBamboo(ctx, x, y, s) {
  for (let i = -2; i <= 2; i++) {
    const bx = x + i * 26 * s;
    const h = (300 + (i + 2) * 26) * s;
    ctx.strokeStyle = i % 2 ? '#2e7d46' : '#3da35d';
    ctx.lineWidth = Math.max(1, 11 * s);
    ctx.beginPath();
    ctx.moveTo(bx, y);
    ctx.quadraticCurveTo(bx + i * 7 * s, y - h * 0.6, bx + i * 16 * s, y - h);
    ctx.stroke();
    ctx.fillStyle = '#57c46a';
    for (let leaf = 0; leaf < 4; leaf++) {
      const ly = y - h * (0.55 + leaf * 0.13);
      ctx.save();
      ctx.translate(bx + i * 12 * s, ly);
      ctx.rotate((leaf % 2 ? 1 : -1) * 0.7);
      ctx.beginPath();
      ctx.ellipse(26 * s, 0, 30 * s, 7 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawStall(ctx, x, y, s) {
  const w = 300 * s;
  const h = 150 * s;
  ctx.fillStyle = '#5a3a22';
  ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.fillStyle = '#ffdf9e';
  ctx.fillRect(x - w / 2 + 14 * s, y - h + 34 * s, w - 28 * s, h - 48 * s);
  // Striped awning.
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#f4e3c1' : '#d9534f';
    ctx.beginPath();
    ctx.moveTo(x - w / 2 - 18 * s + (i * (w + 36 * s)) / 6, y - h);
    ctx.lineTo(x - w / 2 - 18 * s + ((i + 1) * (w + 36 * s)) / 6, y - h);
    ctx.lineTo(x - w / 2 + ((i + 1) * w) / 6, y - h - 52 * s);
    ctx.lineTo(x - w / 2 + (i * w) / 6, y - h - 52 * s);
    ctx.closePath();
    ctx.fill();
  }
  // Jars and lanterns on the counter.
  const jarColors = ['#ff5d47', '#37c8ff', '#ffd93d', '#7ee06f', '#ff7eb6'];
  jarColors.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x - w / 2 + (36 + i * 56) * s, y - 34 * s, 17 * s, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawTree(ctx, x, y, s) {
  ctx.strokeStyle = '#3a2718';
  ctx.lineWidth = Math.max(1, 16 * s);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + 18 * s, y - 150 * s, x - 8 * s, y - 250 * s);
  ctx.stroke();
  const blobs = [[0, -300, 105], [-78, -248, 76], [80, -252, 82], [4, -360, 70]];
  for (const [bx, by, r] of blobs) {
    ctx.fillStyle = '#175c38';
    ctx.beginPath();
    ctx.arc(x + bx * s, y + by * s, r * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f7a4a';
    ctx.beginPath();
    ctx.arc(x + (bx - r * 0.25) * s, y + (by - r * 0.3) * s, r * 0.62 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffb03a';
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.arc(x + Math.sin(i * 2.4) * 80 * s, y - (240 + (i % 3) * 55) * s, 7 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBanner(ctx, x, y, s, roadHalfW) {
  const top = y - 330 * s;
  const half = Math.max(roadHalfW * 1.18, 190 * s);
  ctx.strokeStyle = '#2d1d12';
  ctx.lineWidth = Math.max(1, 8 * s);
  ctx.beginPath();
  ctx.moveTo(x - half, y);
  ctx.lineTo(x - half, top);
  ctx.moveTo(x + half, y);
  ctx.lineTo(x + half, top);
  ctx.stroke();
  const flags = ['#ff5d47', '#ffb03a', '#37c8ff', '#7ee06f', '#ff7eb6', '#ffd93d'];
  for (let row = 0; row < 2; row++) {
    const sag = 34 * s + row * 44 * s;
    ctx.strokeStyle = 'rgba(255,240,210,0.8)';
    ctx.lineWidth = Math.max(1, 2.5 * s);
    ctx.beginPath();
    ctx.moveTo(x - half, top + row * 46 * s);
    ctx.quadraticCurveTo(x, top + sag + row * 46 * s, x + half, top + row * 46 * s);
    ctx.stroke();
    for (let i = 0; i < 11; i++) {
      const t = (i + 0.5) / 11;
      const fx = x - half + t * half * 2;
      const fy = top + row * 46 * s + Math.sin(t * Math.PI) * sag * 0.92;
      ctx.fillStyle = flags[(i + row * 3) % flags.length];
      ctx.beginPath();
      ctx.moveTo(fx - 15 * s, fy);
      ctx.lineTo(fx + 15 * s, fy);
      ctx.lineTo(fx, fy + 34 * s);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawFinishArch(ctx, x, y, s, roadHalfW) {
  const half = Math.max(roadHalfW * 1.22, 210 * s);
  const top = y - 400 * s;
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#20304a';
    ctx.fillRect(x + side * half - 22 * s, top, 44 * s, y - top);
    ctx.fillStyle = '#ffd93d';
    for (let i = 0; i < 5; i++) ctx.fillRect(x + side * half - 22 * s, top + i * 82 * s, 44 * s, 16 * s);
  }
  ctx.fillStyle = '#14243c';
  roundRect(ctx, x - half - 30 * s, top - 74 * s, half * 2 + 60 * s, 92 * s, 16 * s);
  ctx.fill();
  ctx.strokeStyle = '#ffd93d';
  ctx.lineWidth = Math.max(1, 5 * s);
  ctx.stroke();
  ctx.fillStyle = '#fff3cf';
  ctx.font = `900 ${Math.max(9, 54 * s)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🏮 GAMELAN GROVE 🏮', x, top - 30 * s);
  ctx.font = `800 ${Math.max(7, 26 * s)}px "Trebuchet MS", sans-serif`;
  ctx.fillStyle = '#ffb03a';
  ctx.fillText('START • FINISH', x, top + 8 * s);
}

function drawSprite(ctx, sprite, seg, scale, destX, destY) {
  const s = scale * sprite.scale;
  if (s <= 0.002) return;
  // Overhead banners/arches would fill the frame when the camera is under them.
  if ((sprite.kind === 'banner' || sprite.kind === 'finish-arch') && seg.p1.camera.z < 1500) return;
  const clipH = seg.clip ? Math.max(0, destY - seg.clip) : 0;
  if (clipH > 420 * s) return;
  ctx.save();
  if (seg.clip) {
    ctx.beginPath();
    ctx.rect(0, 0, VIEW_W, seg.clip);
    ctx.clip();
  }
  if (sprite.kind === 'lantern-pole') drawLanternPole(ctx, destX, destY, s, s > 0.05);
  else if (sprite.kind === 'bamboo') drawBamboo(ctx, destX, destY, s);
  else if (sprite.kind === 'stall') drawStall(ctx, destX, destY, s);
  else if (sprite.kind === 'tree') drawTree(ctx, destX, destY, s);
  else if (sprite.kind === 'banner') drawBanner(ctx, seg.p1.screen.x, destY, s, seg.p1.screen.w);
  else if (sprite.kind === 'finish-arch') drawFinishArch(ctx, seg.p1.screen.x, destY, s, seg.p1.screen.w);
  ctx.restore();
}

// --- Karts ----------------------------------------------------------------

export function drawKart(ctx, x, y, s, racer, opts = {}) {
  const w = 230 * s;
  const h = 150 * s;
  const tilt = opts.tilt || 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 4 * s, w * 0.52, 20 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  if (opts.boost) {
    for (const side of [-1, 1]) {
      const flame = ctx.createLinearGradient(side * w * 0.28, -26 * s, side * w * 0.28, 66 * s);
      flame.addColorStop(0, '#fff3cf');
      flame.addColorStop(0.4, '#ffb03a');
      flame.addColorStop(1, 'rgba(255,71,87,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(side * w * 0.28 - 17 * s, -24 * s);
      ctx.lineTo(side * w * 0.28 + 17 * s, -24 * s);
      ctx.lineTo(side * w * 0.28, (58 + Math.sin(opts.time * 40 + side) * 14) * s);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (opts.smoke) {
    ctx.fillStyle = 'rgba(240,240,240,0.5)';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc((i - 2) * 34 * s, 2 * s - i * 4 * s, (13 + i * 4) * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Rear wheels with hubcaps.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#14181f';
    roundRect(ctx, side * w * 0.5 - 30 * s, -58 * s, 60 * s, 62 * s, 16 * s);
    ctx.fill();
    ctx.fillStyle = '#39415a';
    ctx.beginPath();
    ctx.arc(side * w * 0.5, -27 * s, 17 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dfe6f2';
    ctx.beginPath();
    ctx.arc(side * w * 0.5, -27 * s, 7 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  // Body shell.
  const bodyGrad = ctx.createLinearGradient(0, -h, 0, 0);
  bodyGrad.addColorStop(0, racer.color);
  bodyGrad.addColorStop(1, racer.trim);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-w * 0.46, -18 * s);
  ctx.quadraticCurveTo(-w * 0.5, -78 * s, -w * 0.3, -92 * s);
  ctx.lineTo(w * 0.3, -92 * s);
  ctx.quadraticCurveTo(w * 0.5, -78 * s, w * 0.46, -18 * s);
  ctx.quadraticCurveTo(0, 2 * s, -w * 0.46, -18 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = Math.max(1, 3 * s);
  ctx.stroke();
  // Racing stripe and number plate.
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(-13 * s, -92 * s, 26 * s, 66 * s);
  ctx.fillStyle = '#14243c';
  roundRect(ctx, -34 * s, -64 * s, 68 * s, 40 * s, 9 * s);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = `900 ${34 * s}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(opts.number || 1), 0, -43 * s);
  // Exhausts.
  ctx.fillStyle = '#9aa7bd';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * w * 0.28, -20 * s, 14 * s, 10 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14181f';
    ctx.beginPath();
    ctx.ellipse(side * w * 0.28, -20 * s, 8 * s, 5.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9aa7bd';
  }
  // Rear wing on two struts, in the trim colour with a gold edge.
  ctx.fillStyle = racer.trim;
  for (const side of [-1, 1]) ctx.fillRect(side * w * 0.3 - 6 * s, -118 * s, 12 * s, 34 * s);
  roundRect(ctx, -w * 0.52, -134 * s, w * 1.04, 24 * s, 10 * s);
  ctx.fill();
  ctx.fillStyle = '#ffd93d';
  ctx.fillRect(-w * 0.52, -134 * s, w * 1.04, 6 * s);
  // Seat, driver torso, arms to the wheel.
  ctx.fillStyle = '#20304a';
  roundRect(ctx, -46 * s, -128 * s, 92 * s, 52 * s, 16 * s);
  ctx.fill();
  ctx.fillStyle = racer.trim;
  roundRect(ctx, -38 * s, -122 * s, 76 * s, 48 * s, 18 * s);
  ctx.fill();
  ctx.strokeStyle = racer.trim;
  ctx.lineWidth = 17 * s;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 34 * s, -104 * s);
    ctx.quadraticCurveTo(side * 58 * s, -92 * s, side * 40 * s, -76 * s);
    ctx.stroke();
  }
  // Helmet with visor stripe and a flowing scarf.
  const scarfWave = Math.sin((opts.time || 0) * 9 + (opts.number || 1)) * 9 * s;
  ctx.fillStyle = '#ffd93d';
  ctx.beginPath();
  ctx.moveTo(20 * s, -128 * s);
  ctx.quadraticCurveTo(74 * s, -118 * s + scarfWave, 96 * s, -92 * s + scarfWave * 1.6);
  ctx.quadraticCurveTo(62 * s, -94 * s, 26 * s, -106 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = racer.color;
  ctx.beginPath();
  ctx.arc(0, -140 * s, 40 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = Math.max(1, 3 * s);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.ellipse(0, -158 * s, 40 * s, 17 * s, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#14243c';
  roundRect(ctx, -30 * s, -146 * s, 60 * s, 15 * s, 7 * s);
  ctx.fill();
  ctx.fillStyle = 'rgba(140,220,255,0.85)';
  roundRect(ctx, -26 * s, -144 * s, 24 * s, 6 * s, 3 * s);
  ctx.fill();
  if (opts.shield) {
    ctx.strokeStyle = 'rgba(255,240,200,0.9)';
    ctx.lineWidth = Math.max(1.5, 5 * s);
    ctx.beginPath();
    ctx.ellipse(0, -78 * s, w * 0.62, 104 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,240,200,0.13)';
    ctx.fill();
  }
  if (opts.rain) {
    ctx.fillStyle = '#43506b';
    for (const [cx, cy, r] of [[-38, -212, 34], [0, -228, 44], [40, -210, 32]]) {
      ctx.beginPath();
      ctx.arc(cx * s, cy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#7fb7ff';
    ctx.lineWidth = Math.max(1, 4 * s);
    for (let i = 0; i < 9; i++) {
      const rx = (-64 + i * 16) * s;
      const ry = (-188 + ((opts.time * 260 + i * 37) % 52)) * s;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6 * s, ry + 20 * s);
      ctx.stroke();
    }
  }
  ctx.restore();
  if (opts.label) {
    ctx.font = `800 ${Math.min(30, Math.max(11, 25 * s))}px "Trebuchet MS", sans-serif`;
    const tw = ctx.measureText(opts.label).width + 18;
    ctx.fillStyle = 'rgba(10,24,42,0.72)';
    roundRect(ctx, x - tw / 2, y - 228 * s, tw, Math.max(18, 34 * s), 9);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.label, x, y - 228 * s + Math.max(18, 34 * s) / 2);
  }
}

function drawItemLantern(ctx, x, y, s, time, bob) {
  const lift = Math.sin(time * 3 + bob) * 10 * s;
  const cy = y - 92 * s + lift;
  const r = 44 * s;
  const glow = ctx.createRadialGradient(x, cy, 2, x, cy, r * 2.6);
  glow.addColorStop(0, 'rgba(255,205,80,0.55)');
  glow.addColorStop(1, 'rgba(255,205,80,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 2.6, cy - r * 2.6, r * 5.2, r * 5.2);
  ctx.save();
  ctx.translate(x, cy);
  ctx.rotate(Math.sin(time * 2.2 + bob) * 0.12);
  const grad = ctx.createLinearGradient(0, -r, 0, r);
  grad.addColorStop(0, '#ffe29a');
  grad.addColorStop(0.5, '#ffb03a');
  grad.addColorStop(1, '#ff7b39');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.8, r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,45,0,0.55)';
  ctx.lineWidth = Math.max(1, 3 * s);
  for (const t of [-0.55, -0.25, 0, 0.25, 0.55]) {
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(1.5, r * 0.8 * Math.abs(t) + 1.5), r, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#7a2d00';
  ctx.font = `900 ${52 * s}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 2 * s);
  ctx.fillStyle = '#5c2e12';
  ctx.fillRect(-r * 0.32, -r - 7 * s, r * 0.64, 8 * s);
  ctx.fillRect(-r * 0.32, r - 1 * s, r * 0.64, 8 * s);
  ctx.restore();
}

function drawCoin(ctx, x, y, s, time, index) {
  const spin = Math.abs(Math.cos(time * 4 + index));
  const r = 26 * s;
  const cy = y - 52 * s + Math.sin(time * 3 + index) * 5 * s;
  ctx.fillStyle = '#ffd93d';
  ctx.beginPath();
  ctx.ellipse(x, cy, Math.max(2, r * spin), r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = Math.max(1, 3 * s);
  ctx.stroke();
  if (spin > 0.45) {
    ctx.fillStyle = '#8a5a00';
    ctx.font = `900 ${30 * s}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('¢', x, cy);
  }
}

// --- The road -------------------------------------------------------------

export function renderRace(ctx, state) {
  const { segments, playerX, skyOffset, hillOffset, time, racers, player } = state;
  const trackLenAll = segments.length * SEGMENT_LENGTH;
  const position = ((state.position % trackLenAll) + trackLenAll) % trackLenAll;
  drawSky(ctx, skyOffset, hillOffset, time);
  const baseSegment = segments[Math.floor(position / SEGMENT_LENGTH) % segments.length];
  const basePercent = (position % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const playerSegment = segments[Math.floor((position + PLAYER_Z) / SEGMENT_LENGTH) % segments.length];
  const playerPercent = ((position + PLAYER_Z) % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const playerY = lerp(playerSegment.p1.world.y, playerSegment.p2.world.y, playerPercent);
  let maxY = VIEW_H;
  let x = 0;
  let dx = -(baseSegment.curve * basePercent);
  const trackLen = segments.length * SEGMENT_LENGTH;

  for (let n = 0; n < DRAW_DISTANCE; n++) {
    const seg = segments[(baseSegment.index + n) % segments.length];
    seg.looped = seg.index < baseSegment.index;
    seg.fog = Math.pow(n / DRAW_DISTANCE, 2.1);
    seg.clip = maxY;
    const camZ = position - (seg.looped ? trackLen : 0);
    project(seg.p1, playerX * ROAD_WIDTH - x, playerY + CAMERA_HEIGHT, camZ, VIEW_W, VIEW_H);
    project(seg.p2, playerX * ROAD_WIDTH - x - dx, playerY + CAMERA_HEIGHT, camZ, VIEW_W, VIEW_H);
    x += dx;
    dx += seg.curve;
    if (seg.p1.camera.z <= CAMERA_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
    renderSegment(ctx, seg.p1.screen.x, seg.p1.screen.y, seg.p1.screen.w, seg.p2.screen.x, seg.p2.screen.y, seg.p2.screen.w, seg.color, seg.index);
    maxY = seg.p1.screen.y;
  }

  // Back to front: scenery, item lanterns, coins and rival karts.
  for (let n = DRAW_DISTANCE - 1; n > 0; n--) {
    const seg = segments[(baseSegment.index + n) % segments.length];
    for (const sprite of seg.sprites) {
      const scale = seg.p1.screen.scale;
      const destX = seg.p1.screen.x + scale * sprite.offset * ROAD_WIDTH * (VIEW_W / 2);
      drawSprite(ctx, sprite, seg, scale * VIEW_W * 1.35, destX, seg.p1.screen.y);
    }
    for (const lantern of seg.itemLanterns) {
      if (lantern.taken > 0) continue;
      const scale = seg.p1.screen.scale;
      const destX = seg.p1.screen.x + scale * lantern.offset * ROAD_WIDTH * (VIEW_W / 2);
      if (seg.p1.screen.y < seg.clip + 90) drawItemLantern(ctx, destX, seg.p1.screen.y, scale * VIEW_W * 1.35, time, lantern.bob);
    }
    seg.coins.forEach((coin, i) => {
      if (coin.taken) return;
      const scale = seg.p1.screen.scale;
      const destX = seg.p1.screen.x + scale * coin.offset * ROAD_WIDTH * (VIEW_W / 2);
      if (seg.p1.screen.y < seg.clip + 60) drawCoin(ctx, destX, seg.p1.screen.y, scale * VIEW_W * 1.35, time, seg.index + i);
    });
    for (const rival of racers) {
      if (rival.isPlayer) continue;
      const rivalSeg = Math.floor(((rival.progress % trackLen) + trackLen) % trackLen / SEGMENT_LENGTH);
      if (rivalSeg !== seg.index) continue;
      const percent = ((rival.progress % SEGMENT_LENGTH) + SEGMENT_LENGTH) % SEGMENT_LENGTH / SEGMENT_LENGTH;
      const scale = lerp(seg.p1.screen.scale, seg.p2.screen.scale, percent);
      const destX = lerp(seg.p1.screen.x, seg.p2.screen.x, percent) + scale * rival.offset * ROAD_WIDTH * (VIEW_W / 2);
      const destY = lerp(seg.p1.screen.y, seg.p2.screen.y, percent);
      if (destY > seg.clip + 130 * scale * VIEW_W * 1.35) continue;
      const kartScale = scale * VIEW_W * 1.35;
      drawKart(ctx, destX, destY, kartScale, rival, {
        number: racers.indexOf(rival) + 1,
        time,
        label: kartScale > 0.42 ? rival.name : '',
        rain: rival.slowed > 0,
        tilt: clamp(seg.curve * 0.012, -0.06, 0.06),
      });
    }
    if (seg.fog > 0.02) {
      ctx.fillStyle = `rgba(238,150,90,${seg.fog * 0.24})`;
      ctx.fillRect(0, seg.p2.screen.y, VIEW_W, seg.p1.screen.y - seg.p2.screen.y);
    }
  }

  // The player's own kart, big at the bottom of the frame.
  const bounce = Math.abs(player.speed) > 100 ? Math.sin(time * 26) * 2.2 : 0;
  const kartX = VIEW_W / 2 + state.steerVisual * 26;
  const kartY = VIEW_H - 26 + bounce;
  drawKart(ctx, kartX, kartY, 1.32, player, {
    number: 8,
    time,
    tilt: state.steerVisual * 0.055 + (state.drifting ? state.steerVisual * 0.09 : 0),
    boost: state.boostTime > 0 || state.driftBoostTime > 0,
    smoke: state.drifting,
    shield: state.shieldTime > 0,
  });
  if (state.speedRatio > 0.82) {
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const sx = (i * 197.3 + time * 900) % VIEW_W;
      const sy = 120 + ((i * 83.7) % 430);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (sx < VIEW_W / 2 ? -46 : 46), sy + 12);
      ctx.stroke();
    }
  }
}

// --- HUD and screens ------------------------------------------------------

function hudPanel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8,22,40,0.78)';
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,61,0.75)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

export function formatTime(seconds) {
  if (!seconds && seconds !== 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function drawHud(ctx, state) {
  const { lap, position, item, coins, raceTime, speedKmh, banner, bannerTime } = state;
  ctx.textBaseline = 'middle';
  // Lap and clock, top left.
  hudPanel(ctx, 22, 20, 248, 92);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd93d';
  ctx.font = '900 40px "Trebuchet MS", sans-serif';
  ctx.fillText(`LAP ${Math.min(lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 40, 52);
  ctx.fillStyle = '#eaf2ff';
  ctx.font = '700 25px "Trebuchet MS", sans-serif';
  ctx.fillText(`⏱ ${formatTime(raceTime)}   ◉ ${coins}`, 40, 90);
  // Position, top right.
  hudPanel(ctx, VIEW_W - 270, 20, 248, 92);
  ctx.textAlign = 'center';
  ctx.fillStyle = position === 1 ? '#7ee06f' : '#fff';
  ctx.font = '900 52px "Trebuchet MS", sans-serif';
  ctx.fillText(ordinal(position), VIEW_W - 146, 58);
  ctx.fillStyle = '#ffd93d';
  ctx.font = '800 21px "Trebuchet MS", sans-serif';
  ctx.fillText('OF 8 KARTS', VIEW_W - 146, 94);
  // Item slot, top centre (hidden under the title on the grid).
  if (state.phase !== 'ready' && state.phase !== 'countdown') {
  hudPanel(ctx, VIEW_W / 2 - 190, 20, 380, 92);
  ctx.textAlign = 'center';
  if (item) {
    ctx.fillStyle = item.color;
    ctx.font = '44px "Trebuchet MS", sans-serif';
    ctx.fillText(item.icon, VIEW_W / 2 - 128, 66);
    ctx.fillStyle = item.color;
    ctx.font = '900 31px "Trebuchet MS", sans-serif';
    ctx.fillText(item.label, VIEW_W / 2 + 26, 54);
    ctx.fillStyle = '#eaf2ff';
    ctx.font = '700 20px "Trebuchet MS", sans-serif';
    ctx.fillText('SPACE to use', VIEW_W / 2 + 26, 88);
  } else {
    ctx.fillStyle = '#ffb03a';
    ctx.font = '900 29px "Trebuchet MS", sans-serif';
    ctx.fillText('★ GRAB AN ITEM LANTERN', VIEW_W / 2, 66);
  }
  }
  // Speedometer, bottom right.
  hudPanel(ctx, VIEW_W - 238, VIEW_H - 118, 216, 96);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = '900 54px "Trebuchet MS", sans-serif';
  ctx.fillText(String(Math.round(speedKmh)), VIEW_W - 150, VIEW_H - 82);
  ctx.fillStyle = '#ffd93d';
  ctx.font = '800 20px "Trebuchet MS", sans-serif';
  ctx.fillText('km/h', VIEW_W - 72, VIEW_H - 66);
  if (state.boostTime > 0 || state.driftBoostTime > 0) {
    ctx.fillStyle = '#ff8a3d';
    ctx.font = '900 22px "Trebuchet MS", sans-serif';
    ctx.fillText('★ BOOST!', VIEW_W - 130, VIEW_H - 38);
  } else if (state.drifting) {
    ctx.fillStyle = '#7fb7ff';
    ctx.font = '900 22px "Trebuchet MS", sans-serif';
    ctx.fillText('DRIFTING…', VIEW_W - 130, VIEW_H - 38);
  }
  // Live standings tower, right side under the position panel.
  if (state.standingsNames && state.phase !== 'ready' && state.phase !== 'countdown') {
    const sx = VIEW_W - 270;
    const sy = 124;
    hudPanel(ctx, sx, sy, 248, 34 + state.standingsNames.length * 27);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd93d';
    ctx.font = '800 18px "Trebuchet MS", sans-serif';
    ctx.fillText('STANDINGS', sx + 16, sy + 19);
    state.standingsNames.forEach((row, i) => {
      const ry = sy + 48 + i * 27;
      if (row.isPlayer) {
        ctx.fillStyle = 'rgba(255,217,61,0.22)';
        roundRect(ctx, sx + 8, ry - 13, 232, 25, 7);
        ctx.fill();
      }
      ctx.fillStyle = row.color;
      ctx.beginPath();
      ctx.arc(sx + 26, ry, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '800 19px "Trebuchet MS", sans-serif';
      ctx.fillText(`${i + 1}  ${row.name}`, sx + 44, ry + 1);
    });
  }
  drawMinimap(ctx, state);
  // Controls strip.
  ctx.fillStyle = 'rgba(8,22,40,0.66)';
  roundRect(ctx, VIEW_W / 2 - 430, VIEW_H - 44, 860, 34, 10);
  ctx.fill();
  ctx.fillStyle = '#eaf2ff';
  ctx.font = '700 19px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('W/↑ drive   A D steer   SHIFT drift   SPACE item   P pause   M mute   R restart', VIEW_W / 2, VIEW_H - 27);
  if (banner && bannerTime > 0) {
    ctx.globalAlpha = clamp(bannerTime, 0, 1);
    ctx.font = '900 46px "Trebuchet MS", sans-serif';
    const tw = ctx.measureText(banner).width + 56;
    ctx.fillStyle = 'rgba(8,22,40,0.82)';
    roundRect(ctx, VIEW_W / 2 - tw / 2, 138, tw, 68, 16);
    ctx.fill();
    ctx.strokeStyle = '#ffd93d';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#fff3cf';
    ctx.fillText(banner, VIEW_W / 2, 173);
    ctx.globalAlpha = 1;
  }
}

function drawMinimap(ctx, state) {
  const { outline, racers, segments } = state;
  const x0 = 22;
  const y0 = VIEW_H - 218;
  const w = 196;
  const h = 196;
  hudPanel(ctx, x0, y0, w, h);
  ctx.fillStyle = '#ffd93d';
  ctx.font = '800 17px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('GAMELAN GROVE', x0 + 14, y0 + 20);
  const px = (p) => x0 + 18 + p.x * (w - 36);
  const py = (p) => y0 + 36 + p.y * (h - 52);
  ctx.strokeStyle = '#f4e3c1';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  outline.forEach((p, i) => (i === 0 ? ctx.moveTo(px(p), py(p)) : ctx.lineTo(px(p), py(p))));
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#3c4356';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  const trackLen = segments.length * SEGMENT_LENGTH;
  for (const racer of racers) {
    const frac = (((racer.progress % trackLen) + trackLen) % trackLen) / trackLen;
    const idx = Math.min(outline.length - 1, Math.floor(frac * outline.length));
    const p = outline[idx];
    ctx.fillStyle = racer.color;
    ctx.beginPath();
    ctx.arc(px(p), py(p), racer.isPlayer ? 7 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

export function drawTitle(ctx, state) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const title = 'GAMELAN GROVE';
  ctx.font = '900 92px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(10,24,42,0.9)';
  ctx.strokeText(title, VIEW_W / 2, 108);
  const grad = ctx.createLinearGradient(0, 60, 0, 160);
  grad.addColorStop(0, '#fff3cf');
  grad.addColorStop(1, '#ffb03a');
  ctx.fillStyle = grad;
  ctx.fillText(title, VIEW_W / 2, 108);
  ctx.font = '900 44px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 9;
  ctx.strokeText('GRAND PRIX', VIEW_W / 2, 172);
  ctx.fillStyle = '#7ee06f';
  ctx.fillText('GRAND PRIX', VIEW_W / 2, 172);
  ctx.font = '800 27px "Trebuchet MS", sans-serif';
  ctx.fillStyle = 'rgba(8,22,40,0.78)';
  const line = '8 karts • 3 laps • drift, grab item lanterns, finish first!';
  const tw = ctx.measureText(line).width + 48;
  roundRect(ctx, VIEW_W / 2 - tw / 2, 204, tw, 46, 12);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillText(line, VIEW_W / 2, 228);
  if (state.phase === 'countdown') {
    const n = Math.ceil(state.countdown);
    ctx.font = '900 150px "Trebuchet MS", sans-serif';
    ctx.lineWidth = 18;
    ctx.strokeStyle = 'rgba(10,24,42,0.9)';
    const label = state.countdown > 0.25 ? String(Math.max(1, n)) : 'GO!';
    ctx.strokeText(label, VIEW_W / 2, 360);
    ctx.fillStyle = label === 'GO!' ? '#7ee06f' : '#ffd93d';
    ctx.fillText(label, VIEW_W / 2, 360);
  } else if (state.phase === 'ready') {
    const pulse = 0.75 + 0.25 * Math.sin(state.time * 4);
    ctx.globalAlpha = pulse;
    ctx.font = '900 40px "Trebuchet MS", sans-serif';
    ctx.lineWidth = 9;
    ctx.strokeStyle = 'rgba(10,24,42,0.9)';
    ctx.strokeText('PRESS ENTER OR CLICK TO RACE', VIEW_W / 2, 330);
    ctx.fillStyle = '#fff';
    ctx.fillText('PRESS ENTER OR CLICK TO RACE', VIEW_W / 2, 330);
    ctx.globalAlpha = 1;
  }
}

export function drawResults(ctx, state) {
  const { results, playerPosition } = state;
  ctx.fillStyle = 'rgba(6,16,30,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const panelW = 620;
  const panelX = VIEW_W / 2 - panelW / 2;
  hudPanel(ctx, panelX, 74, panelW, 560);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd93d';
  ctx.font = '900 58px "Trebuchet MS", sans-serif';
  ctx.fillText(playerPosition === 1 ? '🏆 YOU WIN!' : `FINISH — ${ordinal(playerPosition)}`, VIEW_W / 2, 132);
  ctx.fillStyle = '#eaf2ff';
  ctx.font = '700 24px "Trebuchet MS", sans-serif';
  ctx.fillText('Gamelan Grove Grand Prix • 3 laps', VIEW_W / 2, 176);
  results.forEach((row, i) => {
    const y = 228 + i * 46;
    if (row.isPlayer) {
      ctx.fillStyle = 'rgba(255,217,61,0.22)';
      roundRect(ctx, panelX + 26, y - 21, panelW - 52, 42, 10);
      ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = row.color;
    ctx.beginPath();
    ctx.arc(panelX + 62, y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '900 27px "Trebuchet MS", sans-serif';
    ctx.fillText(`${i + 1}.  ${row.name}`, panelX + 92, y);
    ctx.textAlign = 'right';
    ctx.font = '700 25px "Trebuchet MS", sans-serif';
    ctx.fillText(row.timeLabel, panelX + panelW - 44, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7ee06f';
  ctx.font = '900 30px "Trebuchet MS", sans-serif';
  ctx.fillText('PRESS R TO RACE AGAIN', VIEW_W / 2, 606);
}

export function drawConfetti(ctx, pieces, time) {
  for (const p of pieces) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot + time * p.spin);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    ctx.restore();
  }
}
