// Banana Bay circuit: a closed Catmull-Rom spline sampled into a
// centreline. Everything (road, progress, AI line, minimap) reads
// from these samples, so the track shape lives in exactly one place.

export const ROAD_HALF = 62;          // half the tarmac width, world px
export const LAPS = 3;

const CONTROL = [
  [0, -760], [520, -700], [880, -430], [820, -60], [1080, 260],
  [760, 560], [300, 430], [60, 760], [-420, 820], [-860, 560],
  [-700, 160], [-1020, -180], [-760, -560], [-380, -480],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = [];
  const n = CONTROL.length, per = 36;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < per; j++) pts.push(catmull(p0, p1, p2, p3, j / per));
  }
  const samples = pts.map(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % pts.length];
    const [px, py] = pts[(i - 1 + pts.length) % pts.length];
    const dx = nx - px, dy = ny - py, len = Math.hypot(dx, dy) || 1;
    return { x, y, tx: dx / len, ty: dy / len, nx: -dy / len, ny: dx / len, dist: 0 };
  });
  let total = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], b = samples[(i + 1) % samples.length];
    a.dist = total;
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return { samples, length: total };
}

// Nearest sample near a hint index (karts move continuously, so a
// window search is enough and never teleports across the infield).
export function nearestSample(track, x, y, hint) {
  const s = track.samples, n = s.length;
  let best = hint, bestD = Infinity;
  for (let k = -26; k <= 42; k++) {
    const i = ((hint + k) % n + n) % n;
    const d = (s[i].x - x) ** 2 + (s[i].y - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

export function pointAt(track, index, lateral = 0) {
  const s = track.samples;
  const p = s[((index % s.length) + s.length) % s.length];
  return { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral, angle: Math.atan2(p.ty, p.tx) };
}

// Item-box rows and boost pads, placed by sample index so they always
// sit on the tarmac whatever the spline does.
export function trackFurniture(track) {
  const n = track.samples.length;
  const boxes = [];
  for (const frac of [0.10, 0.34, 0.58, 0.82]) {
    const at = Math.floor(frac * n);
    for (const lat of [-38, 0, 38]) boxes.push({ ...pointAt(track, at, lat), taken: 0 });
  }
  const pads = [];
  for (const frac of [0.22, 0.47, 0.70, 0.93]) {
    const at = Math.floor(frac * n);
    pads.push({ ...pointAt(track, at, 0), index: at });
  }
  return { boxes, pads };
}

// Deterministic scenery (palms, rocks, crowd dots) kept off the road.
export function scenery(track) {
  let seed = 1234567;
  const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const out = [];
  for (let i = 0; i < 420 && out.length < 190; i++) {
    const x = (rand() - 0.5) * 2900, y = (rand() - 0.5) * 2300;
    let clear = true;
    for (let j = 0; j < track.samples.length; j += 4) {
      const s = track.samples[j];
      if ((s.x - x) ** 2 + (s.y - y) ** 2 < (ROAD_HALF + 46) ** 2) { clear = false; break; }
    }
    if (clear) out.push({ x, y, kind: rand(), size: 0.7 + rand() * 0.9, sway: rand() * 6.28 });
  }
  return out;
}
