// Kart physics, AI drivers and item effects.
// A kart is a point with a heading; grip pulls velocity toward the
// heading, drifting loosens that grip and banks a boost.
import { ROAD_HALF, nearestSample, pointAt } from './track.js';

export const RACERS = [
  { name: 'You', color: '#ff4757', dark: '#c0392b', skill: 1 },
  { name: 'Pippa', color: '#ffa502', dark: '#cc7a00', skill: 0.965 },
  { name: 'Bruno', color: '#2ed573', dark: '#1e9e52', skill: 0.95 },
  { name: 'Ziggy', color: '#1e90ff', dark: '#1466b8', skill: 0.94 },
  { name: 'Momo', color: '#eccc68', dark: '#b89b3e', skill: 0.925 },
  { name: 'Vera', color: '#ff6b81', dark: '#c94a5e', skill: 0.915 },
  { name: 'Otto', color: '#7bed9f', dark: '#4da866', skill: 0.90 },
  { name: 'Nix', color: '#a55eea', dark: '#7d3fc4', skill: 0.885 },
];

const TOP = 335;            // px/s on tarmac
const ACCEL = 300;
const TURN = 2.55;          // rad/s at full lock

export function makeKart(track, racer, gridSlot) {
  // Two columns behind the start line (sample 0), front row first.
  const row = Math.floor(gridSlot / 2), col = gridSlot % 2;
  const back = 14 + row * 13;
  const p = pointAt(track, -back, col === 0 ? -30 : 30);
  return {
    ...racer, x: p.x, y: p.y, angle: p.angle, vx: 0, vy: 0,
    sample: ((track.samples.length - back) % track.samples.length),
    progress: -back, lap: 1, finished: false, finishTime: 0,
    item: null, boost: 0, spin: 0, drift: 0, driftDir: 0, bumpCd: 0, driftSfx: false,
    offroad: false, wobble: Math.random() * 6.28, lane: (col === 0 ? -26 : 26),
    aiItemTimer: 2 + Math.random() * 4, lastLapTime: 0, bestLap: 0,
  };
}

export function kartSpeed(k) { return Math.hypot(k.vx, k.vy); }

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// input: {throttle -1..1, steer -1..1, drift bool}
export function driveKart(k, input, dt, track) {
  const speed = kartSpeed(k);
  const fx = Math.cos(k.angle), fy = Math.sin(k.angle);
  const forward = k.vx * fx + k.vy * fy;

  if (k.spin > 0) {
    k.spin -= dt;
    if (k.spin <= 0) {
      const s0 = track.samples[k.sample];
      k.angle = Math.atan2(s0.ty, s0.tx);
    }
    k.angle += dt * 11;
    k.vx *= Math.max(0, 1 - 3.2 * dt);
    k.vy *= Math.max(0, 1 - 3.2 * dt);
  } else {
    const drifting = input.drift && speed > 150 && input.steer !== 0 &&
      (k.drift === 0 || Math.sign(input.steer) === k.driftDir);
    if (drifting) {
      if (k.drift === 0) { k.driftDir = Math.sign(input.steer); k.driftSfx = true; }
      k.drift = Math.min(1.6, k.drift + dt);
    } else if (!input.drift || speed <= 150) {
      if (k.drift > 0.55) {
        k.boost = Math.max(k.boost, 0.55 + k.drift * 0.45);
        k.boostSfx = true;
      }
      k.drift = 0; k.driftDir = 0;
    }
    const lock = TURN * (drifting ? 1.45 : 1) * Math.min(1, Math.abs(forward) / 130 + 0.25);
    k.angle += input.steer * lock * dt * (forward < -5 ? -1 : 1);

    let top = TOP * k.skill * ((k.offroad && !(k.star > 0)) ? 0.52 : 1);
    if (k.star > 0) top *= 1.18;
    if (k.boost > 0) { k.boost -= dt; top *= 1.42; }
    const target = input.throttle > 0 ? top * input.throttle : input.throttle < 0 ? -95 * Math.abs(input.throttle) : 0;
    const rate = input.throttle !== 0 ? ACCEL : 190;
    const nf = forward + Math.max(-rate * dt, Math.min(rate * dt, target - forward));
    // Rebuild velocity: forward along heading, sideways kept by grip.
    const sx = k.vx - fx * forward, sy = k.vy - fy * forward;
    const grip = drifting ? 1.6 : 9;
    const keep = Math.exp(-grip * dt);
    k.vx = fx * nf + sx * keep;
    k.vy = fy * nf + sy * keep;
  }

  k.x += k.vx * dt;
  k.y += k.vy * dt;

  // Progress along the centreline, unwrapped across laps.
  const prev = k.sample;
  k.sample = nearestSample(track, k.x, k.y, k.sample);
  const n = track.samples.length;
  let delta = k.sample - prev;
  if (delta > n / 2) delta -= n;
  if (delta < -n / 2) delta += n;
  k.progress += delta;
  const s = track.samples[k.sample];
  const latDist = Math.hypot(s.x - k.x, s.y - k.y);
  k.offroad = latDist > ROAD_HALF - 4;
  const limit = ROAD_HALF + 85;
  if (latDist > limit) {
    const ux = (k.x - s.x) / latDist, uy = (k.y - s.y) / latDist;
    k.x = s.x + ux * limit; k.y = s.y + uy * limit;
    const outward = k.vx * ux + k.vy * uy;
    if (outward > 0) { k.vx -= ux * outward; k.vy -= uy * outward; }
  }
  if (k.bumpCd > 0) k.bumpCd -= dt;
}

// AI: chase a point ahead on the racing line, ease off for sharp
// corners, hold a personal lane, rubber-band gently toward the pack.
export function aiInput(k, track, dt, leaderProgress) {
  const look = 16 + Math.round(kartSpeed(k) / 14);
  const target = pointAt(track, k.sample + look, k.lane + Math.sin(k.wobble) * 10);
  k.wobble += dt * 0.35;
  const want = Math.atan2(target.y - k.y, target.x - k.x);
  const diff = wrapAngle(want - k.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  const ahead = pointAt(track, k.sample + 30, 0);
  const bend = Math.abs(wrapAngle(ahead.angle - k.angle));
  let throttle = bend > 0.85 ? 0.45 : bend > 0.5 ? 0.75 : 1;
  if (Math.abs(diff) > 1.1) throttle = 0.25;
  const gap = leaderProgress - k.progress;
  k.skill = k.baseSkill * (gap > 260 ? 1.045 : gap < -260 ? 0.96 : 1);
  return { throttle, steer, drift: bend > 0.55 && kartSpeed(k) > 210 };
}

export const ITEMS = {
  boost: { icon: '🚀', label: 'Turbo' },
  banana: { icon: '🍌', label: 'Banana peel' },
  missile: { icon: '🎯', label: 'Homing shell' },
  star: { icon: '⭐', label: 'Star power' },
};

// Worse position, better item: the classic comeback table.
export function rollItem(position, total) {
  const r = Math.random();
  const back = position / total;
  if (back > 0.72) return r < 0.4 ? 'star' : r < 0.75 ? 'missile' : 'boost';
  if (back > 0.4) return r < 0.45 ? 'boost' : r < 0.8 ? 'missile' : 'banana';
  return r < 0.55 ? 'banana' : r < 0.85 ? 'boost' : 'missile';
}

export function spinKart(k, seconds = 1.15) {
  if (k.star > 0 || k.spin > 0) return false;
  k.spin = seconds;
  k.boost = 0;
  k.drift = 0;
  return true;
}
