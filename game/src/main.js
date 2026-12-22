// Gamelan Grove Grand Prix: race loop, input, collisions and shot scenes.
// Eight karts, three laps, item lanterns, drift boosts and a finish arch.

import { buildTrack, findSegment, trackLength, trackOutline, PLAYER_Z, SEGMENT_LENGTH, TOTAL_LAPS } from './track.js';
import { makeRacers, playerOf, racePosition, standings, driveRival, MAX_SPEED, ACCEL, BRAKING, DECEL, OFFROAD_DECEL, OFFROAD_LIMIT, CENTRIFUGAL } from './karts.js';
import { drawItem, useItem, ITEMS } from './items.js';
import { KartAudio } from './audio.js';
import { renderRace, drawHud, drawTitle, drawResults, drawConfetti, formatTime, VIEW_W, VIEW_H } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = new KartAudio();
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const overlap = (x1, w1, x2, w2, pct = 1) => {
  const half = (w1 * pct) / 2;
  const half2 = (w2 * pct) / 2;
  return !(x1 + half < x2 - half2 || x1 - half > x2 + half2);
};

const segments = buildTrack();
const trackLen = trackLength(segments);
const outline = trackOutline(segments);

const state = {
  segments,
  outline,
  racers: makeRacers(trackLen),
  position: 0,
  playerX: 0,
  skyOffset: 0,
  hillOffset: 0,
  time: 0,
  raceTime: 0,
  phase: 'ready', // ready | countdown | racing | finished
  countdown: 3.6,
  paused: false,
  item: null,
  coins: 0,
  boostTime: 0,
  driftBoostTime: 0,
  shieldTime: 0,
  magnetTime: 0,
  drifting: false,
  driftCharge: 0,
  steerVisual: 0,
  speedRatio: 0,
  banner: '',
  bannerTime: 0,
  lap: 1,
  position_: 8,
  results: [],
  playerPosition: 8,
  confetti: [],
  lastCount: 4,
  shot: new URLSearchParams(location.search).get('shot'),
};
state.player = playerOf(state.racers);

const keys = {};
let mouseSteer = 0;

function banner(text, seconds = 2.4) {
  state.banner = text;
  state.bannerTime = seconds;
}

function resetRace() {
  state.racers = makeRacers(trackLen);
  state.player = playerOf(state.racers);
  state.position = 0;
  state.playerX = 0;
  state.raceTime = 0;
  state.phase = 'ready';
  state.countdown = 3.6;
  state.lastCount = 4;
  state.item = null;
  state.coins = 0;
  state.boostTime = 0;
  state.driftBoostTime = 0;
  state.shieldTime = 0;
  state.magnetTime = 0;
  state.drifting = false;
  state.driftCharge = 0;
  state.lap = 1;
  state.results = [];
  state.confetti = [];
  for (const seg of segments) {
    for (const lantern of seg.itemLanterns) lantern.taken = 0;
    for (const coin of seg.coins) coin.taken = false;
  }
}

function startCountdown() {
  if (state.phase !== 'ready') return;
  audio.unlock();
  state.phase = 'countdown';
  state.countdown = 3.6;
  state.lastCount = 4;
}

function finishRace() {
  state.phase = 'finished';
  const rows = standings(state.racers);
  state.playerPosition = racePosition(state.racers, state.player);
  state.results = rows.map((r) => ({
    name: r.name,
    color: r.color,
    isPlayer: r.isPlayer,
    timeLabel: r.finishedAt ? formatTime(r.finishedAt) : `+${Math.max(1, Math.round((TOTAL_LAPS * trackLen - r.progress) / MAX_SPEED))}s`,
  }));
  const colors = ['#ff5d47', '#ffb03a', '#37c8ff', '#7ee06f', '#ff7eb6', '#ffd93d'];
  state.confetti = Array.from({ length: 170 }, (_, i) => ({
    x: (i * 137.5) % VIEW_W,
    y: -30 - ((i * 89.3) % 520),
    size: 9 + (i % 5) * 3,
    color: colors[i % colors.length],
    rot: i * 0.7,
    spin: 1.5 + (i % 4),
    fall: 95 + (i % 7) * 22,
  }));
  audio.fanfare();
}

function collectPickups(playerSegment) {
  const playerW = 0.62;
  for (const lantern of playerSegment.itemLanterns) {
    if (lantern.taken > 0) continue;
    if (overlap(state.playerX, playerW, lantern.offset, 0.5, 1.15)) {
      lantern.taken = 9;
      if (!state.item) {
        state.item = drawItem(state.position_, state.racers.length);
        banner(`${state.item.icon} ${state.item.label}!`, 1.8);
        audio.pickup();
      } else {
        state.coins += 3;
        banner('Item slot full — +3 coins', 1.4);
        audio.coin();
      }
    }
  }
  for (const coin of playerSegment.coins) {
    if (coin.taken) continue;
    const magnetPull = state.magnetTime > 0 && Math.abs(coin.offset - state.playerX) < 1.1;
    if (magnetPull || overlap(state.playerX, playerW, coin.offset, 0.34, 1.1)) {
      coin.taken = true;
      state.coins += 1;
      audio.coin();
      if (state.coins % 10 === 0) {
        state.boostTime = Math.max(state.boostTime, 1.4);
        banner('10 coins — mini boost!', 1.6);
      }
    }
  }
}

function bumpRivals() {
  for (const rival of state.racers) {
    if (rival.isPlayer || rival.finishedAt) continue;
    const dz = rival.progress - state.player.progress;
    if (dz > -260 && dz < 520 && overlap(state.playerX, 0.62, rival.offset, 0.58, 0.92)) {
      if (state.shieldTime > 0) {
        rival.slowed = Math.max(rival.slowed, 1.6);
        rival.offset = clamp(rival.offset + (rival.offset >= state.playerX ? 0.35 : -0.35), -0.9, 0.9);
        banner(`Shield bumped ${rival.name}!`, 1.4);
      } else if (state.boostTime <= 0) {
        state.player.speed = Math.min(state.player.speed, rival.speed * 0.82 + 900);
        state.playerX = clamp(state.playerX + (state.playerX >= rival.offset ? 0.16 : -0.16), -1.7, 1.7);
        audio.bump();
      }
    }
  }
}

function updatePlayer(dt) {
  const player = state.player;
  const playerSegment = findSegment(segments, state.position + PLAYER_Z);
  const speedPercent = player.speed / MAX_SPEED;
  const dx = dt * 2.15 * speedPercent;
  const startPosition = state.position;
  const steer = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0) + mouseSteer;
  state.steerVisual += (clamp(steer, -1, 1) - state.steerVisual) * Math.min(1, dt * 10);

  const wantDrift = (keys.ShiftLeft || keys.ShiftRight) && steer !== 0 && speedPercent > 0.42;
  if (wantDrift && !state.drifting) {
    state.drifting = true;
    state.driftCharge = 0;
  }
  if (state.drifting) {
    if (wantDrift) {
      state.driftCharge = Math.min(1.6, state.driftCharge + dt);
    } else {
      state.drifting = false;
      if (state.driftCharge > 0.45) {
        state.driftBoostTime = 0.7 + state.driftCharge * 0.8;
        banner('DRIFT BOOST!', 1.2);
        audio.boost();
      }
      state.driftCharge = 0;
    }
  }

  state.playerX += dx * steer * (state.drifting ? 1.55 : 1);
  state.playerX -= dx * speedPercent * playerSegment.curve * CENTRIFUGAL;
  state.playerX = clamp(state.playerX, -2.1, 2.1);

  const boosting = state.boostTime > 0 || state.driftBoostTime > 0;
  const topSpeed = MAX_SPEED * (boosting ? 1.24 : 1);
  if (keys.ArrowUp || keys.KeyW || state.shot) {
    player.speed += ACCEL * (boosting ? 1.5 : 1) * dt;
  } else if (keys.ArrowDown || keys.KeyS) {
    player.speed += BRAKING * dt;
  } else {
    player.speed += DECEL * dt;
  }
  if (Math.abs(state.playerX) > 1 && player.speed > OFFROAD_LIMIT) {
    player.speed += OFFROAD_DECEL * dt;
    if (Math.random() < dt * 8) audio.bump();
  }
  player.speed = clamp(player.speed, -2600, topSpeed);
  if (!boosting && player.speed > MAX_SPEED) player.speed = Math.max(MAX_SPEED, player.speed - ACCEL * 1.4 * dt);

  state.position += player.speed * dt;
  if (state.position < 0) state.position = 0;
  player.progress = state.position;
  player.offset = state.playerX;
  player.lap = Math.floor(state.position / trackLen) + 1;
  if (player.lap !== state.lap && player.lap <= TOTAL_LAPS) {
    state.lap = player.lap;
    banner(player.lap === TOTAL_LAPS ? '🏁 FINAL LAP!' : `LAP ${player.lap} — keep pushing!`, 2.2);
    audio.count(true);
  }
  state.lap = Math.min(TOTAL_LAPS, player.lap);

  state.skyOffset += playerSegment.curve * speedPercent * dt * 26;
  state.hillOffset += playerSegment.curve * speedPercent * dt * 52;
  state.speedRatio = clamp(player.speed / MAX_SPEED, 0, 1.25);

  collectPickups(playerSegment);
  bumpRivals();
  void startPosition;

  if (state.position >= TOTAL_LAPS * trackLen && !player.finishedAt) {
    player.finishedAt = state.raceTime;
    finishRace();
  }
}

function update(dt) {
  state.time += dt;
  if (state.bannerTime > 0) state.bannerTime -= dt;
  for (const key of ['boostTime', 'driftBoostTime', 'shieldTime', 'magnetTime']) {
    if (state[key] > 0) state[key] -= dt;
  }
  for (const seg of segments) {
    for (const lantern of seg.itemLanterns) if (lantern.taken > 0) lantern.taken -= dt;
  }
  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const n = Math.ceil(state.countdown);
    if (n !== state.lastCount && n >= 1 && n <= 3) {
      state.lastCount = n;
      audio.count(false);
    }
    if (state.countdown <= 0) {
      state.phase = 'racing';
      banner('GO! GO! GO!', 1.4);
      audio.count(true);
    }
  }
  if (state.phase === 'racing' && !state.paused) {
    state.raceTime += dt;
    updatePlayer(dt);
    for (const rival of state.racers) {
      if (rival.isPlayer || rival.finishedAt) continue;
      const ahead = findSegment(segments, rival.progress + SEGMENT_LENGTH * 9);
      driveRival(rival, dt, ahead.curve, state.player.progress, state.raceTime);
      if (rival.progress >= TOTAL_LAPS * trackLen && !rival.finishedAt) {
        rival.finishedAt = state.raceTime;
        banner(`${rival.name} finished!`, 1.6);
      }
    }
    state.position_ = racePosition(state.racers, state.player);
  }
  if (state.phase === 'finished') {
    for (const rival of state.racers) {
      if (!rival.isPlayer && !rival.finishedAt) rival.progress += rival.speed * dt * 0.6;
    }
    for (const piece of state.confetti) {
      piece.y += piece.fall * dt;
      piece.x += Math.sin(state.time * 2 + piece.rot) * 26 * dt;
      if (piece.y > VIEW_H + 30) piece.y = -30;
    }
  }
  audio.setEngine(state.phase === 'racing' ? state.speedRatio : 0, state.boostTime > 0);
}

function draw() {
  renderRace(ctx, state);
  drawHud(ctx, {
    ...state,
    lap: state.lap,
    position: state.position_,
    standingsNames: standings(state.racers).map((r) => ({ name: r.name, color: r.color, isPlayer: r.isPlayer })),
    speedKmh: Math.max(0, state.player.speed / MAX_SPEED) * 148,
  });
  if (state.phase === 'ready' || state.phase === 'countdown') drawTitle(ctx, state);
  if (state.phase === 'finished') {
    drawConfetti(ctx, state.confetti, state.time);
    drawResults(ctx, state);
  }
  if (state.paused) {
    ctx.fillStyle = 'rgba(6,16,30,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fff';
    ctx.font = '900 64px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED — press P', VIEW_W / 2, VIEW_H / 2);
  }
}

// Deterministic scenes for the entry screenshots: real game state, posed
// mid-action so each shot shows a different part of a complete race.
function poseShot(name) {
  resetRace();
  state.shot = name;
  const place = (progress, x, speed, lap, pos, item, coins, time) => {
    state.phase = 'racing';
    state.position = progress;
    state.player.progress = progress;
    state.playerX = x;
    state.player.offset = x;
    state.player.speed = speed;
    state.speedRatio = speed / MAX_SPEED;
    state.lap = lap;
    state.position_ = pos;
    state.item = item;
    state.coins = coins;
    state.raceTime = time;
  };
  if (name === 'grid') {
    state.phase = 'countdown';
    state.countdown = 2.4;
    state.position = trackLen - 2500;
    state.player.progress = state.position;
    for (const r of state.racers) if (!r.isPlayer) r.progress += trackLen - 2500;
    state.position_ = 8;
    state.lap = 1;
    state.raceTime = 0;
  } else if (name === 'race') {
    // Cover: lap 2, third place, boosting past two rivals toward item lanterns.
    const base = trackLen + 63 * SEGMENT_LENGTH;
    place(base, -0.28, MAX_SPEED * 1.08, 2, 3, ITEMS.sambal, 14, 74.6);
    state.boostTime = 2.2;
    state.steerVisual = 0.5;
    const gaps = [3600, 1850, -1500, -3800, -7200, -11200, -15600];
    state.racers.forEach((r, i) => {
      if (r.isPlayer) return;
      r.progress = base + gaps[i];
      r.offset = [-0.45, 0.4, 0.55, -0.6, 0.15, -0.3, 0.65][i];
      r.speed = MAX_SPEED * 0.94;
    });
  } else if (name === 'item') {
    const base = 142 * SEGMENT_LENGTH;
    place(base, 0.12, MAX_SPEED * 0.92, 1, 5, ITEMS.raincloud, 7, 31.2);
    state.shieldTime = 6;
    const gaps = [8600, 6200, 4300, 2700, -2600, -5900, -9800];
    state.racers.forEach((r, i) => {
      if (r.isPlayer) return;
      r.progress = base + gaps[i];
      r.offset = [0.3, -0.5, 0.48, 0.6, -0.35, 0.45, -0.6][i];
      r.speed = MAX_SPEED * 0.9;
      if (i === 2) r.slowed = 2.4;
    });
    banner('☂ RAINCLOUD over PUTRI!', 3);
  } else if (name === 'finish') {
    const base = TOTAL_LAPS * trackLen - 2100;
    place(base, 0.05, MAX_SPEED * 1.05, 3, 1, null, 23, 168.4);
    state.boostTime = 1.8;
    const gaps = [-2400, -5100, -8300, -12600, -17400, -22900, -29100];
    state.racers.forEach((r, i) => {
      if (r.isPlayer) return;
      r.progress = base + gaps[i];
      r.offset = [-0.5, 0.45, -0.15, 0.6, -0.65, 0.25, -0.4][i];
      r.speed = MAX_SPEED * 0.93;
    });
    banner('FINAL LAP — you lead!', 3);
  }
}

window.addEventListener('keydown', (event) => {
  keys[event.code] = true;
  audio.unlock();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  if (event.code === 'Enter') startCountdown();
  if (event.code === 'KeyR') {
    resetRace();
    startCountdown();
  }
  if (event.code === 'KeyP' && state.phase === 'racing') state.paused = !state.paused;
  if (event.code === 'KeyM') banner(audio.toggleMute() ? 'Sound off' : 'Sound on', 1.2);
  if ((event.code === 'Space' || event.code === 'KeyE') && state.phase === 'racing' && state.item) {
    const line = useItem(state.item, state);
    if (state.item.id === 'sambal') audio.boost();
    state.item = null;
    if (line) banner(line, 2);
  }
});
window.addEventListener('keyup', (event) => {
  keys[event.code] = false;
});
canvas.addEventListener('pointerdown', (event) => {
  audio.unlock();
  if (state.phase === 'ready') startCountdown();
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  mouseSteer = x < 0.42 ? -1 : x > 0.58 ? 1 : 0;
  keys.ArrowUp = true;
});
window.addEventListener('pointerup', () => {
  mouseSteer = 0;
  keys.ArrowUp = false;
});
for (const [id, code] of [['btn-left', 'ArrowLeft'], ['btn-right', 'ArrowRight']]) {
  const el = document.getElementById(id);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); keys[code] = true; keys.ArrowUp = true; startCountdown(); });
  el.addEventListener('pointerup', () => { keys[code] = false; });
}
document.getElementById('btn-item').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (state.phase === 'racing' && state.item) {
    banner(useItem(state.item, state), 2);
    state.item = null;
  }
});

if (state.shot) poseShot(state.shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.shot) update(dt);
  else {
    state.time += dt;
    if (state.bannerTime > 0) state.bannerTime -= dt;
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
