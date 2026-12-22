// The Gamelan Grove circuit: a closed pseudo-3D road built from segments.
// Each segment carries its curve, height, roadside scenery and item lanterns.

export const SEGMENT_LENGTH = 200;
export const RUMBLE_LENGTH = 3;
export const ROAD_WIDTH = 2150;
export const LANES = 3;
export const DRAW_DISTANCE = 96;
export const CAMERA_HEIGHT = 1180;
export const CAMERA_DEPTH = 0.84;
export const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;
export const TOTAL_LAPS = 3;

const lastY = (segments) => (segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y);
const easeIn = (a, b, t) => a + (b - a) * t * t;
const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    p1: { world: { x: 0, y: lastY(segments), z: n * SEGMENT_LENGTH }, camera: {}, screen: {} },
    p2: { world: { x: 0, y, z: (n + 1) * SEGMENT_LENGTH }, camera: {}, screen: {} },
    sprites: [],
    itemLanterns: [],
    coins: [],
    fog: 0,
    clip: 0,
    looped: false,
    color: Math.floor(n / RUMBLE_LENGTH) % 2,
  });
}

function addRoad(segments, enter, hold, leave, curve, dy) {
  const startY = lastY(segments);
  const endY = startY + dy * SEGMENT_LENGTH;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) addSegment(segments, easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  for (let n = 0; n < hold; n++) addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
  for (let n = 0; n < leave; n++) {
    addSegment(segments, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  }
}

function addSprite(segments, at, kind, offset, scale = 1) {
  const seg = segments[((at % segments.length) + segments.length) % segments.length];
  seg.sprites.push({ kind, offset, scale });
}

// Deterministic scenery so every run of the game shows the same circuit.
function dressRoadside(segments) {
  for (let n = 8; n < segments.length; n += 4) {
    const side = n % 8 === 0 ? -1 : 1;
    addSprite(segments, n, 'lantern-pole', side * 1.45, 1);
    if (n % 12 === 0) addSprite(segments, n + 2, 'bamboo', -side * 2.5, 1.15);
    if (n % 20 === 0) addSprite(segments, n + 5, 'stall', side * 2.9, 1.25);
    if (n % 28 === 0) addSprite(segments, n + 7, 'tree', -side * 3.4, 1.5);
    if (n % 44 === 0) addSprite(segments, n + 9, 'banner', 0, 1);
  }
  // Start/finish gantry and the painted grid behind it.
  addSprite(segments, 2, 'finish-arch', 0, 1);
  addSprite(segments, 26, 'banner', 0, 1);
  addSprite(segments, Math.floor(segments.length / 2), 'banner', 0, 1);
}

function placeItemLanterns(segments) {
  const rows = [70, 150, 235, 320, 405, 490, 575];
  for (const at of rows) {
    for (const offset of [-0.55, 0, 0.55]) {
      const seg = segments[at % segments.length];
      seg.itemLanterns.push({ offset, taken: 0, bob: (at + offset * 10) % 6 });
    }
  }
}

function placeCoins(segments) {
  for (let base = 40; base < segments.length - 20; base += 85) {
    const offset = ((base / 85) % 3 - 1) * 0.5;
    for (let i = 0; i < 5; i++) segments[base + i].coins.push({ offset, taken: false });
  }
}

export function buildTrack() {
  const segments = [];
  addRoad(segments, 25, 25, 25, 0, 0); // start straight past the market stalls
  addRoad(segments, 30, 30, 30, 2.2, 8); // lantern bend, climbing
  addRoad(segments, 25, 25, 25, -3.4, -4); // bamboo esses
  addRoad(segments, 30, 30, 30, 4.6, 14); // terrace hairpin up
  addRoad(segments, 20, 20, 20, 0, -18); // the drop toward the river
  addRoad(segments, 35, 35, 35, -2.6, 6); // firefly sweep
  addRoad(segments, 25, 25, 25, 5.2, -8); // coconut corner
  addRoad(segments, 30, 30, 30, -4.2, 10); // drum-tower climb
  addRoad(segments, 20, 20, 20, 0, -6); // home straight opens up
  addRoad(segments, 25, 25, 25, 1.8, -2);
  // Close the loop back to height zero so laps join seamlessly.
  const remaining = -lastY(segments) / SEGMENT_LENGTH;
  addRoad(segments, 20, 20, 20, -1.2, remaining);
  dressRoadside(segments);
  placeItemLanterns(segments);
  placeCoins(segments);
  return segments;
}

export const trackLength = (segments) => segments.length * SEGMENT_LENGTH;

export function findSegment(segments, z) {
  const n = segments.length;
  const wrapped = ((z % trackLength(segments)) + trackLength(segments)) % trackLength(segments);
  return segments[Math.floor(wrapped / SEGMENT_LENGTH) % n];
}

// Minimap outline: integrate the curve so the map matches the real circuit.
export function trackOutline(segments) {
  const points = [];
  let heading = -Math.PI / 2;
  let x = 0;
  let y = 0;
  for (let i = 0; i < segments.length; i += 4) {
    heading += segments[i].curve * 0.24;
    x += Math.cos(heading) * 4;
    y += Math.sin(heading) * 4;
    points.push({ x, y, index: i });
  }
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return points.map((p) => ({
    x: (p.x - minX) / Math.max(1, maxX - minX),
    y: (p.y - minY) / Math.max(1, maxY - minY),
    index: p.index,
  }));
}
