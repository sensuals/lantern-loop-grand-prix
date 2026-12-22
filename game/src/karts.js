// The eight racers: you plus seven rivals with names, colours and tempers.

export const MAX_SPEED = 12600;
export const ACCEL = MAX_SPEED / 4.2;
export const BRAKING = -MAX_SPEED * 0.9;
export const DECEL = -MAX_SPEED / 6;
export const OFFROAD_DECEL = -MAX_SPEED / 1.1;
export const OFFROAD_LIMIT = MAX_SPEED / 3.4;
export const CENTRIFUGAL = 0.31;

export const RIVAL_DEFS = [
  { name: 'SARI', color: '#ffcf3f', trim: '#7a4b00', skill: 0.985, aggression: 0.7 },
  { name: 'BIMO', color: '#37c8ff', trim: '#064b66', skill: 0.972, aggression: 0.5 },
  { name: 'PUTRI', color: '#ff6fa5', trim: '#6e1236', skill: 0.978, aggression: 0.6 },
  { name: 'JOKO', color: '#7ee06f', trim: '#1e5714', skill: 0.955, aggression: 0.4 },
  { name: 'DEWI', color: '#b78bff', trim: '#3d1a78', skill: 0.962, aggression: 0.55 },
  { name: 'RUDI', color: '#ff8a3d', trim: '#6e3200', skill: 0.945, aggression: 0.8 },
  { name: 'LALA', color: '#4fe3c1', trim: '#06594a', skill: 0.95, aggression: 0.45 },
];

export function makeRacers(trackLen) {
  const racers = RIVAL_DEFS.map((def, i) => ({
    ...def,
    isPlayer: false,
    // Grid slots ahead of the player, two abreast.
    progress: 4400 - Math.floor(i / 2) * 800,
    offset: i % 2 === 0 ? -0.42 : 0.42,
    speed: 0,
    wobble: i * 1.7,
    slowed: 0,
    finishedAt: 0,
    lap: 1,
  }));
  racers.push({
    name: 'YOU',
    color: '#ff4757',
    trim: '#5c0d18',
    skill: 1,
    aggression: 0.5,
    isPlayer: true,
    progress: 0,
    offset: 0,
    speed: 0,
    wobble: 0,
    slowed: 0,
    finishedAt: 0,
    lap: 1,
  });
  for (const r of racers) r.trackLen = trackLen;
  return racers;
}

export function playerOf(racers) {
  return racers.find((r) => r.isPlayer);
}

// Live race position: 1 is first. Finished racers keep their finish order.
export function racePosition(racers, who) {
  const sorted = [...racers].sort((a, b) => {
    if (a.finishedAt && b.finishedAt) return a.finishedAt - b.finishedAt;
    if (a.finishedAt) return -1;
    if (b.finishedAt) return 1;
    return b.progress - a.progress;
  });
  return sorted.indexOf(who) + 1;
}

export function standings(racers) {
  return [...racers].sort((a, b) => {
    if (a.finishedAt && b.finishedAt) return a.finishedAt - b.finishedAt;
    if (a.finishedAt) return -1;
    if (b.finishedAt) return 1;
    return b.progress - a.progress;
  });
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// One rival brain tick: chase the racing line, dodge the player a little,
// rubber-band gently so the pack stays in sight but never gifts the win.
export function driveRival(rival, dt, curveAhead, playerProgress, raceTime) {
  const gap = rival.progress - playerProgress;
  const rubber = clamp(-gap / 90000, -0.045, 0.06);
  const cornerCap = MAX_SPEED * (1 - Math.min(0.34, Math.abs(curveAhead) * 0.045));
  let target = Math.min(MAX_SPEED * rival.skill * (1 + rubber), cornerCap + MAX_SPEED * 0.12);
  if (rival.slowed > 0) {
    rival.slowed -= dt;
    target *= 0.42;
  }
  const rate = rival.speed < target ? ACCEL * 0.92 : BRAKING * 0.55;
  rival.speed = clamp(rival.speed + rate * dt, 0, MAX_SPEED * 1.02);
  if (rival.speed > target) rival.speed = Math.max(target, rival.speed + BRAKING * 0.4 * dt);
  rival.wobble += dt * (0.7 + rival.aggression * 0.5);
  const line = clamp(-curveAhead * 0.11, -0.62, 0.62);
  const targetOffset = line + Math.sin(rival.wobble) * 0.18;
  rival.offset += clamp(targetOffset - rival.offset, -dt * 0.55, dt * 0.55);
  rival.offset = clamp(rival.offset, -0.85, 0.85);
  rival.progress += rival.speed * dt;
  rival.lap = Math.floor(rival.progress / rival.trackLen) + 1;
  return raceTime;
}

export const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 10 > 3 || (n % 100 >= 11 && n % 100 <= 13) ? 0 : n % 10]}`;
