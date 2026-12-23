// Canvas rendering: grass, tarmac with kerbs, scenery, karts,
// items, particles and the minimap. Camera follows the player with
// a slight look-ahead; everything is drawn in world coordinates.
import { ROAD_HALF } from './track.js';

export function drawWorld(ctx, view, state) {
  const { track, scenery, boxes, pads, bananas, missiles, karts, particles, time } = state;
  ctx.save();
  ctx.translate(view.w / 2, view.h / 2);
  ctx.scale(view.zoom, view.zoom);
  ctx.translate(-view.x, -view.y);

  // Grass with mowing stripes.
  ctx.fillStyle = '#58a447';
  ctx.fillRect(view.x - view.w, view.y - view.h, view.w * 2, view.h * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = -8; i < 9; i++) {
    if (i % 2 === 0) ctx.fillRect(i * 220, view.y - view.h, 220, view.h * 2);
  }
  // Bay water in the south-east corner.
  ctx.fillStyle = '#3aa7c9';
  ctx.beginPath(); ctx.ellipse(1250, 900, 620, 380, 0.4, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 7; i++) {
    const wx = 900 + i * 110, wy = 760 + Math.sin(time * 1.4 + i) * 8 + (i % 3) * 70;
    ctx.fillRect(wx, wy, 54, 5);
  }

  drawRoad(ctx, track, time);

  for (const pad of pads) drawBoostPad(ctx, pad, time);
  for (const b of boxes) if (b.taken <= 0) drawItemBox(ctx, b, time);
  for (const s of scenery) drawScenery(ctx, s, time);
  for (const b of bananas) drawBanana(ctx, b);
  for (const m of missiles) drawMissile(ctx, m, time);
  for (const p of particles) drawParticle(ctx, p);
  const sorted = [...karts].sort((a, b) => a.y - b.y);
  for (const k of sorted) drawKart(ctx, k, time, k === state.player);
  ctx.restore();

  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255,240,180,${state.flash * 0.35})`;
    ctx.fillRect(0, 0, view.w, view.h);
  }
}

function strokeCentreline(ctx, track, width, style, dash = null) {
  const s = track.samples;
  ctx.beginPath();
  ctx.moveTo(s[0].x, s[0].y);
  for (let i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y);
  ctx.closePath();
  ctx.lineWidth = width; ctx.strokeStyle = style;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.setLineDash(dash || []);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawRoad(ctx, track, time) {
  strokeCentreline(ctx, track, ROAD_HALF * 2 + 26, '#e8e3d5');           // apron
  strokeCentreline(ctx, track, ROAD_HALF * 2 + 14, '#d63c3c', [46, 46]); // kerb red
  ctx.lineDashOffset = 46;
  strokeCentreline(ctx, track, ROAD_HALF * 2 + 14, '#ffffff', [46, 46]); // kerb white
  ctx.lineDashOffset = 0;
  strokeCentreline(ctx, track, ROAD_HALF * 2, '#4a4a52');               // tarmac
  strokeCentreline(ctx, track, ROAD_HALF * 2 - 10, '#55555f');
  strokeCentreline(ctx, track, 5, 'rgba(255,255,255,0.55)', [34, 40]);   // centre dashes

  // Start/finish chequers across the road at sample 0.
  const s = track.samples[0];
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.ty, s.tx));
  const cell = (ROAD_HALF * 2) / 8;
  for (let r = 0; r < 2; r++) for (let c = 0; c < 8; c++) {
    ctx.fillStyle = (r + c) % 2 ? '#111' : '#fff';
    ctx.fillRect(-cell / 2 + r * cell / 2, -ROAD_HALF + c * cell, cell / 2, cell);
  }
  // Gantry posts + banner.
  ctx.fillStyle = '#7a4a21';
  ctx.fillRect(-8, -ROAD_HALF - 34, 16, 30);
  ctx.fillRect(-8, ROAD_HALF + 4, 16, 30);
  ctx.restore();
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.ty, s.tx) + Math.PI / 2);
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(-ROAD_HALF - 20, -16, (ROAD_HALF + 20) * 2, 32);
  ctx.fillStyle = '#7a2d00';
  ctx.font = '900 21px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('★ BANANA BAY GP ★', 0, 1);
  ctx.restore();
  void time;
}

function drawBoostPad(ctx, pad, time) {
  ctx.save();
  ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
  const glow = 0.65 + Math.sin(time * 6) * 0.3;
  ctx.fillStyle = `rgba(255,140,0,${glow})`;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-26 + i * 24, -34); ctx.lineTo(-6 + i * 24, 0); ctx.lineTo(-26 + i * 24, 34);
    ctx.lineTo(-38 + i * 24, 0); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawItemBox(ctx, b, time) {
  const bob = Math.sin(time * 3.4 + b.x * 0.01) * 4;
  ctx.save();
  ctx.translate(b.x, b.y + bob);
  ctx.rotate(Math.sin(time * 2 + b.y * 0.01) * 0.18);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 22 - bob, 17, 6, 0, 0, 6.29); ctx.fill();
  const g = ctx.createLinearGradient(-18, -18, 18, 18);
  g.addColorStop(0, '#7be7ff'); g.addColorStop(0.5, '#3aa7ff'); g.addColorStop(1, '#b06bff');
  ctx.fillStyle = g;
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(-18, -18, 36, 36, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = '900 26px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 2);
  ctx.restore();
}

function drawScenery(ctx, s, time) {
  ctx.save();
  ctx.translate(s.x, s.y); ctx.scale(s.size, s.size);
  if (s.kind < 0.55) {           // palm
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(6, 8, 22, 8, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.quadraticCurveTo(4, -16, 10, -30); ctx.stroke();
    ctx.strokeStyle = '#2e8b3a'; ctx.lineWidth = 5;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28 + Math.sin(time * 1.3 + s.sway) * 0.06;
      ctx.beginPath(); ctx.moveTo(10, -30);
      ctx.quadraticCurveTo(10 + Math.cos(a) * 20, -38 + Math.sin(a) * 8,
        10 + Math.cos(a) * 34, -26 + Math.sin(a) * 16);
      ctx.stroke();
    }
    ctx.fillStyle = '#6b4423';
    ctx.beginPath(); ctx.arc(6, -27, 4.5, 0, 6.29); ctx.arc(14, -26, 4.5, 0, 6.29); ctx.fill();
  } else if (s.kind < 0.8) {     // round tree
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(5, 9, 24, 8, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#7a4a21'; ctx.fillRect(-3, -8, 7, 16);
    ctx.fillStyle = '#2f7d32';
    ctx.beginPath(); ctx.arc(0, -24, 24, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#3c9a40';
    ctx.beginPath(); ctx.arc(-9, -32, 15, 0, 6.29); ctx.arc(11, -30, 13, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ff5964';
    for (const [fx, fy] of [[-12, -22], [8, -18], [2, -36]]) {
      ctx.beginPath(); ctx.arc(fx, fy, 3.4, 0, 6.29); ctx.fill();
    }
  } else {                       // rock
    ctx.fillStyle = '#9aa0a6';
    ctx.beginPath();
    ctx.moveTo(-16, 8); ctx.lineTo(-8, -10); ctx.lineTo(6, -14); ctx.lineTo(17, 2); ctx.lineTo(12, 9);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b8bec4';
    ctx.beginPath(); ctx.moveTo(-8, -10); ctx.lineTo(6, -14); ctx.lineTo(8, -2); ctx.lineTo(-4, 0);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawBanana(ctx, b) {
  ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(2, 6, 16, 6, 0, 0, 6.29); ctx.fill();
  // Vector peel: three yellow arcs fanning from a brown stem.
  for (const a of [-0.85, 0, 0.85]) {
    ctx.save(); ctx.rotate(a);
    ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#c98a00'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.quadraticCurveTo(-7, -8, 3, -20);
    ctx.quadraticCurveTo(9, -6, 6, 8);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#7a4a21'; ctx.fillRect(-3, 6, 6, 8);
  ctx.restore();
}

function drawMissile(ctx, m, time) {
  ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(m.angle);
  ctx.fillStyle = 'rgba(255,120,0,0.8)';
  ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-30 - Math.sin(time * 30) * 6, 5);
  ctx.lineTo(-30, -5); ctx.closePath(); ctx.fill();
  // Vector homing shell: red dome, white rim, spikes, pointing +x.
  ctx.fillStyle = '#d63c3c'; ctx.strokeStyle = '#7d1a1a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, 0, 17, 13, 0, 0, 6.29); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.ellipse(0, 0, 11, 8, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#d63c3c';
  for (const [sx, sy] of [[-6,-4],[3,-5],[-2,4],[7,3]]) {
    ctx.beginPath(); ctx.arc(sx, sy, 3.2, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = '#ffe45e';
  ctx.beginPath(); ctx.moveTo(15, -5); ctx.lineTo(23, 0); ctx.lineTo(15, 5); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawParticle(ctx, p) {
  ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.6));
  ctx.fillStyle = p.color;
  ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.29); ctx.fill();
  ctx.globalAlpha = 1;
}

export function drawKart(ctx, k, time, isPlayer) {
  ctx.save();
  ctx.translate(k.x, k.y);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(3, 7, 24, 13, 0, 0, 6.29); ctx.fill();
  ctx.rotate(k.angle);
  if (k.star > 0) {
    ctx.strokeStyle = `hsl(${(time * 360) % 360} 100% 65%)`;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, 30 + Math.sin(time * 10) * 3, 0, 6.29); ctx.stroke();
  }
  if (k.boost > 0) {
    ctx.fillStyle = 'rgba(255,140,0,0.9)';
    ctx.beginPath(); ctx.moveTo(-20, 0);
    ctx.lineTo(-44 - Math.sin(time * 34) * 8, 7); ctx.lineTo(-44, -7);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,220,90,0.95)';
    ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(-34, 4); ctx.lineTo(-34, -4);
    ctx.closePath(); ctx.fill();
  }
  // wheels
  ctx.fillStyle = '#1b1b1f';
  for (const [wx, wy] of [[13, -15], [13, 15], [-13, -16], [-13, 16]]) {
    ctx.beginPath(); ctx.roundRect(wx - 7, wy - 5, 14, 10, 3); ctx.fill();
  }
  // body
  const g = ctx.createLinearGradient(-20, 0, 22, 0);
  g.addColorStop(0, k.dark); g.addColorStop(1, k.color);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(-20, -14, 42, 28, 9); ctx.fill();
  ctx.fillStyle = k.color;
  ctx.beginPath(); ctx.roundRect(8, -11, 15, 22, 6); ctx.fill();      // nose
  ctx.fillStyle = '#fff';
  ctx.fillRect(-2, -3, 22, 6);                                        // stripe
  ctx.fillStyle = k.dark;
  ctx.beginPath(); ctx.roundRect(-22, -15, 8, 30, 3); ctx.fill();     // spoiler
  // driver: helmet + visor, bobbing with speed
  const bob = Math.sin(time * 14 + k.wobble) * Math.min(1.6, Math.hypot(k.vx, k.vy) / 220);
  ctx.fillStyle = k.dark;
  ctx.beginPath(); ctx.arc(-4, bob * 0.4, 10.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = k.color;
  ctx.beginPath(); ctx.arc(-4, bob * 0.4, 9, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#20303c';
  ctx.beginPath(); ctx.roundRect(0, -6 + bob * 0.4, 7, 12, 3); ctx.fill();
  ctx.restore();

  // name tag + player marker
  ctx.save();
  ctx.translate(k.x, k.y - 34);
  ctx.font = '800 13px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  const label = isPlayer ? '▼ YOU' : k.name;
  ctx.strokeText(label, 0, 0);
  ctx.fillStyle = isPlayer ? '#ffe45e' : '#fff';
  ctx.fillText(label, 0, 0);
  ctx.restore();
}

export function drawMinimap(ctx, track, karts, player) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);
  const sx = (x) => (x + 1250) / 2500 * w;
  const sy = (y) => (y + 1000) / 2000 * h;
  ctx.beginPath();
  track.samples.forEach((s, i) => i ? ctx.lineTo(sx(s.x), sy(s.y)) : ctx.moveTo(sx(s.x), sy(s.y)));
  ctx.closePath();
  ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineJoin = 'round'; ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = '#3c3c44'; ctx.stroke();
  for (const k of karts) {
    ctx.fillStyle = k === player ? '#ffe45e' : k.color;
    ctx.strokeStyle = '#000'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(sx(k.x), sy(k.y), k === player ? 5 : 4, 0, 6.29);
    ctx.fill(); ctx.stroke();
  }
}
