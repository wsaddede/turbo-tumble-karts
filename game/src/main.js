// Turbo Tumble Karts — race director: states, input, items,
// standings, laps, HUD and the finish. Physics in kart.js,
// track shape in track.js, drawing in render.js.
import { buildTrack, trackFurniture, scenery, LAPS, pointAt } from './track.js';
import { RACERS, makeKart, driveKart, aiInput, kartSpeed, rollItem, spinKart, ITEMS } from './kart.js';
import { drawWorld, drawMinimap } from './render.js';
import { initAudio, setMuted, engineSound, sfx, muted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const minimap = document.getElementById('minimap');
const mctx = minimap.getContext('2d');
const hud = document.getElementById('hud');
const panel = document.getElementById('panel');
const panelBody = document.getElementById('panel-body');
const panelActions = document.getElementById('panel-actions');
const el = (id) => document.getElementById(id);

const track = buildTrack();
const { boxes, pads } = trackFurniture(track);
const decor = scenery(track);
const N = track.samples.length;

let state = 'title';       // title | countdown | racing | paused | finished
let karts = [], player = null;
let bananas = [], missiles = [], particles = [];
let raceTime = 0, countT = 0, lastCount = 4, msgT = 0, flash = 0;
let cam = { x: 0, y: 0, zoom: 1 };
const keys = new Set();
const touch = { left: false, right: false, drift: false, gas: false };
for (const btn of document.querySelectorAll('[data-touch]')) {
  const name = btn.dataset.touch;
  const on = (e) => { e.preventDefault(); initAudio();
    if (name === 'item') useItem(player); else touch[name] = true; };
  const off = (e) => { e.preventDefault(); if (name !== 'item') touch[name] = false; };
  btn.addEventListener('pointerdown', on);
  btn.addEventListener('pointerup', off);
  btn.addEventListener('pointercancel', off);
  btn.addEventListener('pointerleave', off);
}
const shot = new URLSearchParams(location.search).get('shot');

function fmtTime(t) {
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
function ordinal(n) { return ['1st', '2nd', '3rd'][n - 1] || `${n}th`; }

function resetRace() {
  const slots = [4, 0, 1, 2, 3, 5, 6, 7];
  karts = RACERS.map((r, i) => {
    const k = makeKart(track, r, slots[i]);
    k.baseSkill = r.skill; k.star = 0;
    return k;
  });
  player = karts[0];
  bananas = []; missiles = []; particles = [];
  for (const b of boxes) b.taken = 0;
  raceTime = 0; flash = 0;
  cam.x = player.x; cam.y = player.y;
}

function standings() {
  return [...karts].sort((a, b) =>
    (b.finished - a.finished) ||
    (a.finished ? a.finishTime - b.finishTime : b.progress - a.progress));
}
function playerPosition() { return standings().indexOf(player) + 1; }

function showPanel(html, actions) {
  panel.hidden = false;
  panelBody.innerHTML = html;
  panelActions.innerHTML = '';
  for (const [label, fn, ghost] of actions) {
    const b = document.createElement('button');
    b.textContent = label;
    if (ghost) b.className = 'ghost';
    b.onclick = () => { initAudio(); fn(); };
    panelActions.appendChild(b);
  }
  const first = panelActions.querySelector('button');
  if (first) first.focus();
}

function titleScreen() {
  state = 'title';
  resetRace();
  hud.hidden = true; minimap.hidden = true;
  showPanel(
    `<p>Eight karts, three laps of Banana Bay, and item boxes that
     hand the back of the pack the good stuff. Drift the hairpins,
     thread the boost pads, and mind the banana peels — especially
     your own.</p>
     <p style="margin-top:10px">🚀 Turbo &nbsp; 🍌 Banana peel &nbsp;
     🎯 Homing shell &nbsp; ⭐ Star power</p>`,
    [['🏁 Start race', startCountdown]]);
}

function startCountdown() {
  resetRace();
  panel.hidden = true;
  hud.hidden = false; minimap.hidden = false;
  state = 'countdown';
  countT = 3.6; lastCount = 4;
  setMsg('On your marks…');
}

function setMsg(text, seconds = 2.2) {
  el('hud-msg').textContent = text;
  msgT = seconds;
}

function burst(x, y, color, count = 14, speed = 130) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * 6.28, v = speed * (0.35 + Math.random());
    particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.5 + Math.random() * 0.5, size: 2.5 + Math.random() * 3.5, color,
    });
  }
}

function useItem(k) {
  if (!k.item || k.spin > 0 || state !== 'racing') return;
  const item = k.item; k.item = null;
  if (item === 'boost') {
    k.boost = Math.max(k.boost, 1.25);
    if (k === player) { sfx.boost(); flash = 0.7; }
    burst(k.x, k.y, '#ffb340', 16, 90);
  } else if (item === 'banana') {
    bananas.push({
      x: k.x - Math.cos(k.angle) * 34, y: k.y - Math.sin(k.angle) * 34,
      angle: Math.random() * 6.28, owner: k, arm: 0.8,
    });
    if (k === player) sfx.banana();
  } else if (item === 'missile') {
    const order = standings();
    const ahead = order[order.indexOf(k) - 1] || order[0];
    missiles.push({
      x: k.x + Math.cos(k.angle) * 30, y: k.y + Math.sin(k.angle) * 30,
      angle: k.angle, owner: k, target: ahead === k ? null : ahead, life: 6,
    });
    if (k === player) sfx.missile();
  } else if (item === 'star') {
    k.star = 6; k.boost = Math.max(k.boost, 1.6);
    if (k === player) { sfx.lap(); flash = 0.9; }
    burst(k.x, k.y, '#ffe45e', 26, 170);
  }
}

function playerInput() {
  const up = keys.has('KeyW') || keys.has('ArrowUp');
  const down = keys.has('KeyS') || keys.has('ArrowDown');
  const left = keys.has('KeyA') || keys.has('ArrowLeft');
  const right = keys.has('KeyD') || keys.has('ArrowRight');
  return {
    throttle: (up || touch.gas) ? 1 : down ? -1 : 0,
    steer: ((right || touch.right) ? 1 : 0) - ((left || touch.left) ? 1 : 0),
    drift: keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.drift,
  };
}

function update(dt) {
  for (const p of particles) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.92; p.vy *= 0.92; p.life -= dt;
  }
  particles = particles.filter((p) => p.life > 0);
  flash = Math.max(0, flash - dt * 2.4);
  if (msgT > 0) { msgT -= dt; if (msgT <= 0) el('hud-msg').textContent = ''; }

  if (state === 'countdown') {
    countT -= dt;
    const c = Math.ceil(countT - 0.6);
    if (c !== lastCount && c >= 0) {
      lastCount = c;
      sfx.count(c === 0);
      setMsg(c === 0 ? 'GO! 🏁' : `${c}…`, c === 0 ? 1.1 : 0.95);
      if (c === 0) state = 'racing';
    }
    return;
  }
  if (state !== 'racing') return;

  raceTime += dt;
  const leader = Math.max(...karts.map((k) => k.progress));

  for (const k of karts) {
    if (k.star > 0) {
      k.star -= dt;
      if (Math.random() < 0.6) burst(k.x, k.y, '#ffe45e', 2, 60);
    }
    const input = k === player ? playerInput() : aiInput(k, track, dt, leader);
    driveKart(k, input, dt, track);

    // Lap counting: progress is in samples from the grid.
    const lapNow = Math.floor(k.progress / N) + 1;
    if (lapNow > k.lap && !k.finished) {
      k.lap = lapNow;
      const lapTime = raceTime - k.lastLapTime;
      k.lastLapTime = raceTime;
      if (k.bestLap === 0 || lapTime < k.bestLap) k.bestLap = lapTime;
      if (k.lap > LAPS) {
        k.finished = true; k.finishTime = raceTime;
        burst(k.x, k.y, k.color, 30, 190);
        if (k === player) return finishRace();
        setMsg(`${k.name} finished ${ordinal(standings().indexOf(k) + 1)}!`);
      } else if (k === player) {
        sfx.lap();
        setMsg(k.lap === LAPS ? '🔔 Final lap!' : `Lap ${k.lap} — ${fmtTime(lapTime)}`);
      }
    }

    // Boost pads.
    for (const pad of pads) {
      if (Math.hypot(pad.x - k.x, pad.y - k.y) < 52 && k.boost < 0.4) {
        k.boost = 0.85;
        if (k === player) { sfx.boost(); flash = Math.max(flash, 0.45); }
      }
    }
    // Item boxes.
    for (const b of boxes) {
      if (b.taken > 0) continue;
      if (!k.finished && Math.hypot(b.x - k.x, b.y - k.y) < 34 && !k.item) {
        b.taken = 4;
        k.item = rollItem(standings().indexOf(k) + 1, karts.length);
        if (k === player) {
          sfx.pickup();
          setMsg(`${ITEMS[k.item].icon} ${ITEMS[k.item].label} — Space to use!`, 1.6);
        }
      }
    }
    // AI spends its item after a think.
    if (k !== player && k.item && !k.finished) {
      k.aiItemTimer -= dt;
      if (k.aiItemTimer <= 0) { useItem(k); k.aiItemTimer = 2.5 + Math.random() * 4; }
    }
    if (k === player && k.driftSfx) { sfx.drift(); }
    if (k === player && k.boostSfx) { sfx.boost(); flash = Math.max(flash, 0.4); }
    k.driftSfx = false; k.boostSfx = false;
    // Drift sparks.
    if (k.drift > 0.25 && Math.random() < 0.8) {
      burst(k.x - Math.cos(k.angle) * 16, k.y - Math.sin(k.angle) * 16,
        k.drift > 0.9 ? '#ffb340' : '#7be7ff', 2, 55);
    }
  }
  for (const b of boxes) if (b.taken > 0) b.taken -= dt;

  // Kart-to-kart bumps (star karts shove through).
  for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) {
    const a = karts[i], b = karts[j];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d > 0 && d < 40) {
      const push = (40 - d) / 2, ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      if (a.star > 0 && spinKart(b)) burst(b.x, b.y, '#ffe45e', 18, 150);
      if (b.star > 0 && spinKart(a)) burst(a.x, a.y, '#ffe45e', 18, 150);
      if ((a === player || b === player) && player.bumpCd <= 0) { sfx.hit(); player.bumpCd = 0.25; }
    }
  }

  // Bananas.
  for (const b of bananas) {
    b.arm -= dt;
    for (const k of karts) {
      if (k.finished) continue;
      if (b.arm > 0 && k === b.owner) continue;
      if (Math.hypot(b.x - k.x, b.y - k.y) < 26) {
        if (spinKart(k)) {
          burst(k.x, k.y, '#ffe45e', 16, 130);
          if (k === player) { sfx.hit(); setMsg('🍌 Banana! You spun out!'); }
          else if (b.owner === player) setMsg(`🍌 ${k.name} slipped on your peel!`);
        }
        b.dead = true;
        break;
      }
    }
  }
  bananas = bananas.filter((b) => !b.dead);

  // Homing shells.
  for (const m of missiles) {
    m.life -= dt;
    const t = m.target;
    if (t && !t.finished) {
      const want = Math.atan2(t.y - m.y, t.x - m.x);
      let diff = want - m.angle;
      while (diff > Math.PI) diff -= 6.283;
      while (diff < -Math.PI) diff += 6.283;
      const dist = Math.hypot(t.x - m.x, t.y - m.y);
      const turn = dist < 220 ? 5.5 : 2.6;
      m.angle += Math.max(-turn * dt, Math.min(turn * dt, diff));
    }
    m.x += Math.cos(m.angle) * 460 * dt;
    m.y += Math.sin(m.angle) * 460 * dt;
    if (Math.random() < 0.9) burst(m.x, m.y, '#cfd8dc', 1, 24);
    for (const k of karts) {
      if (k === m.owner || k.finished) continue;
      if (Math.hypot(m.x - k.x, m.y - k.y) < 30) {
        if (spinKart(k, 1.35)) {
          burst(k.x, k.y, '#ff8a65', 24, 190);
          if (k === player) { sfx.hit(); setMsg('🎯 Shell hit! You spun out!'); }
          else if (m.owner === player) setMsg(`🎯 Direct hit on ${k.name}!`);
        }
        m.life = 0;
        break;
      }
    }
  }
  missiles = missiles.filter((m) => m.life > 0);

  // Camera: follow with look-ahead, ease the zoom with speed.
  const look = 90;
  const tx = player.x + Math.cos(player.angle) * look;
  const ty = player.y + Math.sin(player.angle) * look;
  cam.x += (tx - cam.x) * Math.min(1, dt * 4.2);
  cam.y += (ty - cam.y) * Math.min(1, dt * 4.2);
  const zoomT = 1.06 - Math.min(0.22, kartSpeed(player) / 2400);
  cam.zoom += (zoomT - cam.zoom) * Math.min(1, dt * 2);

  engineSound(Math.min(1, kartSpeed(player) / 430), true);
  updateHud();
}

function updateHud() {
  const pos = playerPosition();
  el('hud-pos').innerHTML = `${pos}<span>/${karts.length}</span>`;
  el('hud-lap').textContent = `LAP ${Math.min(player.lap, LAPS)}/${LAPS}`;
  el('hud-time').textContent = fmtTime(raceTime);
  el('hud-item').textContent = player.item ? ITEMS[player.item].icon : '—';
  el('hud-speed').textContent = `${Math.round(kartSpeed(player) * 0.36)} km/h`;
}

function finishRace() {
  state = 'finished';
  engineSound(0, false);
  // Project unfinished rivals by progress for the final table.
  const order = standings();
  const pos = order.indexOf(player) + 1;
  sfx.finish(pos <= 3);
  const rows = order.map((k, i) => {
    const time = k.finished ? fmtTime(k.finishTime)
      : `+${Math.max(0.4, (player.progress - k.progress) / 26).toFixed(1)}s`;
    return `<tr class="${k === player ? 'me' : ''}"><td>${ordinal(i + 1)}</td>
      <td><span class="kart-chip" style="background:${k.color}"></span>${k.name}</td>
      <td>${time}</td></tr>`;
  }).join('');
  const headline = pos === 1 ? '🏆 You win the Banana Bay GP!'
    : pos <= 3 ? `🥉 Podium — ${ordinal(pos)} place!`
    : `${ordinal(pos)} place — the trophy stays smug.`;
  showPanel(
    `<p style="font-size:22px;font-weight:900">${headline}</p>
     <p>Your time ${fmtTime(player.finishTime)} · best lap ${fmtTime(player.bestLap || player.finishTime)}</p>
     <table>${rows}</table>`,
    [['🏁 Race again', startCountdown], ['Title', titleScreen, true]]);
}

// Screenshot staging (?shot=cover|items|grid|finish): deterministic
// poses with injected particles so each frame tells a different story.
function stageShot(kind) {
  resetRace();
  hud.hidden = false; minimap.hidden = false;
  panel.hidden = true;
  state = 'racing';
  raceTime = 74.3;
  const place = (k, sample, lat, speed) => {
    const p = pointAt(track, sample, lat);
    k.x = p.x; k.y = p.y; k.angle = p.angle;
    k.vx = Math.cos(p.angle) * speed; k.vy = Math.sin(p.angle) * speed;
    k.sample = ((Math.round(sample) % N) + N) % N;
    k.progress = sample;
  };
  const sparks = (k, color, n = 26) => {
    for (let i = 0; i < n; i++) {
      const a = k.angle + Math.PI + (Math.random() - 0.5) * 1.1;
      const v = 60 + Math.random() * 170;
      const back = 20 + Math.random() * 55;
      particles.push({ x: k.x - Math.cos(k.angle) * back, y: k.y - Math.sin(k.angle) * back,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0.6 + Math.random() * 0.5, size: 3 + Math.random() * 4.5, color });
    }
  };
  if (kind === 'grid') {
    raceTime = 0;
    state = 'countdown';
    setMsg('3…', 99);
    cam.x = player.x + 60; cam.y = player.y - 40; cam.zoom = 1.12;
  } else if (kind === 'items') {
    // Item-box row at 0.58N: star power, drift sparks, peel + shell on tarmac.
    const at = Math.floor(N * 0.58);
    karts.forEach((k, i) => place(k, at - 14 + i * 5, (i % 3 - 1) * 36, 290));
    place(player, at + 16, 14, 320);
    player.item = 'star'; player.star = 5; player.drift = 1.2; player.boost = 0.8;
    karts[2].spin = 0.8;
    const bp = pointAt(track, at + 30, -20);
    bananas.push({ x: bp.x, y: bp.y, angle: 0.7, owner: karts[1], arm: 0 });
    const mp = pointAt(track, at + 26, 24);
    missiles.push({ x: mp.x, y: mp.y, angle: mp.angle, owner: player, target: karts[1], life: 5 });
    sparks(player, '#ffb340', 34); sparks(karts[2], '#ff8a65', 22);
    cam.x = player.x + 30; cam.y = player.y; cam.zoom = 1.0;
    setMsg('⭐ Star power — through the pack!', 99);
  } else if (kind === 'finish') {
    karts.forEach((k, i) => place(k, N * 3 - 30 - i * 11, (i % 3 - 1) * 32, 320));
    place(player, N * 3 + 4, 0, 345);
    player.finished = true; player.finishTime = 96.4; player.bestLap = 30.8;
    karts[1].finished = true; karts[1].finishTime = 98.1;
    raceTime = 96.4;
    cam.x = player.x; cam.y = player.y; cam.zoom = 1.0;
    for (const c of ['#ffd23f', '#ff5964', '#3aa7ff', '#2ed573']) burst(player.x, player.y - 60, c, 30, 230);
    finishRace();
  } else { // cover: final-lap charge under the gantry, pack in tow
    karts.forEach((k, i) => place(k, N * 3 - 34 + i * 3, (i % 3 - 1) * 34, 315));
    place(player, N * 3 - 7, -8, 350);
    player.item = 'missile'; player.boost = 1.1;
    const bp = pointAt(track, N * 3 + 14, 26);
    bananas.push({ x: bp.x, y: bp.y, angle: 1.2, owner: karts[3], arm: 0 });
    const mp = pointAt(track, N * 3 + 10, -28);
    missiles.push({ x: mp.x, y: mp.y, angle: mp.angle, owner: karts[1], target: player, life: 5 });
    sparks(player, '#ffb340', 38); sparks(player, '#7be7ff', 18);
    cam.x = player.x + 55; cam.y = player.y; cam.zoom = 1.02;
    setMsg('🏁 Final lap — bring it home!', 99);
  }
  for (const k of karts) k.lap = Math.min(LAPS, Math.floor(Math.max(0, k.progress) / N) + 1);
  if (kind === 'cover' || kind === 'finish') player.lap = LAPS;
  if (kind === 'items') player.lap = 2;
  updateHud();
}

addEventListener('blur', () => keys.clear());
addEventListener('keydown', (e) => {
  const panelOpen = !panel.hidden;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.code === 'Space' && !panelOpen) e.preventDefault();
  initAudio();
  keys.add(e.code);
  if (e.code === 'Space' && panel.hidden) useItem(player);
  if (e.code === 'KeyM') { setMuted(!muted); setMsg(muted ? '🔇 Sound off' : '🔊 Sound on', 1.2); }
  if (e.code === 'KeyR' && state !== 'title') startCountdown();
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (state === 'racing') {
      state = 'paused'; engineSound(0, false);
      showPanel('<p>Paused. The bananas wait for no one — except now.</p>',
        [['▶ Resume', () => { panel.hidden = true; state = 'racing'; }],
         ['Restart', startCountdown, true], ['Title', titleScreen, true]]);
    } else if (state === 'paused') { panel.hidden = true; state = 'racing'; }
  }
  if (e.code === 'Enter' && (state === 'title' || state === 'finished') &&
      document.activeElement?.tagName !== 'BUTTON') startCountdown();
});
addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('pointerdown', () => { initAudio(); useItem(player); });

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!shot) update(dt);
  drawWorld(ctx, { w: canvas.width, h: canvas.height, x: cam.x, y: cam.y, zoom: cam.zoom },
    { track, scenery: decor, boxes, pads, bananas, missiles, karts, particles, player, time: now / 1000, flash });
  if (!minimap.hidden) drawMinimap(mctx, track, karts, player);
  requestAnimationFrame(frame);
}

if (shot) stageShot(shot); else titleScreen();
requestAnimationFrame(frame);

// Headless self-test hook: lets the build verification drive a full
// race without a human at the keys.
window.__kart = {
  get state() { return state; },
  get player() { return player; },
  standings, startCountdown,
  autoDrive(seconds) {
    if (state === 'title' || state === 'finished') startCountdown();
    const step = 1 / 60;
    for (let t = 0; t < seconds; t += step) {
      if (state === 'countdown') { update(step); continue; }
      if (state !== 'racing') break;
      const input = aiInput(player, track, step, Math.max(...karts.map((k) => k.progress)));
      keys.clear();
      if (input.throttle > 0) keys.add('KeyW');
      if (input.steer < -0.15) keys.add('KeyA');
      if (input.steer > 0.15) keys.add('KeyD');
      if (input.drift) keys.add('ShiftLeft');
      if (player.item && Math.random() < 0.02) useItem(player);
      update(step);
    }
    return { state, pos: playerPosition(), lap: player.lap, time: raceTime };
  },
};
