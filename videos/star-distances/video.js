'use strict';
// How Far Are the Stars? A silent 1920x1080 animation, drawn frame by frame on a canvas.
// Every frame is a pure function of time, so the preview and the rendered video match.
// Scene lengths and narration live in SCENES at the bottom of this file.

const W = 1920, H = 1080, FPS = 30;
const BG = '#060a18', INK = '#eef2ff', DIM = '#93a0c8', AMBER = '#ffc857', CYAN = '#62d6ea',
  RED = '#ff5f5f', GREEN = '#7fe3a0';
const cW = [255, 255, 255], cA = [255, 200, 87], cC = [98, 214, 234], cR = [255, 95, 95], cB = [150, 180, 255];
const SANS = '"Segoe UI",system-ui,Arial,sans-serif', SERIF = 'Georgia,"Times New Roman",serif',
  HAND = '"Segoe Print","Ink Free","Comic Sans MS",cursive';
let ctx;

// ---------- timing helpers ----------
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ramp = (t, a, b) => clamp((t - a) / (b - a));
const ease = x => x * x * (3 - 2 * x);
const er = (t, a, b) => ease(ramp(t, a, b));
const lerp = (a, b, x) => a + (b - a) * x;
const win = (t, a, b, f = 0.6) => Math.min(ramp(t, a, a + f), 1 - ramp(t, b - f, b)); // on between a and b
const fmt = n => Math.round(n).toLocaleString('en-US');
function rng(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

// ---------- drawing helpers ----------
function tx(s, x, y, o = {}) {
  const { size = 48, color = INK, align = 'center', weight = 600, font = SANS, alpha = 1, italic = false, base = 'middle' } = o;
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${font}`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = base;
  ctx.fillText(s, x, y);
  ctx.restore();
}
function line(x1, y1, x2, y2, o = {}) {
  const { color = INK, w = 3, alpha = 1, dash = null } = o;
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha; ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.restore();
}
function arrow(x1, y1, x2, y2, o = {}) {
  const { color = INK, alpha = 1, head = 18 } = o;
  if (alpha <= 0) return;
  line(x1, y1, x2, y2, o);
  const a = Math.atan2(y2 - y1, x2 - x1);
  ctx.save();
  ctx.globalAlpha *= alpha; ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(a - 0.4), y2 - head * Math.sin(a - 0.4));
  ctx.lineTo(x2 - head * Math.cos(a + 0.4), y2 - head * Math.sin(a + 0.4));
  ctx.fill(); ctx.restore();
}
function circ(x, y, r, o = {}) {
  const { fill = null, stroke = null, w = 3, alpha = 1, dash = null } = o;
  if (alpha <= 0 || r <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w; if (dash) ctx.setLineDash(dash); ctx.stroke(); }
  ctx.restore();
}
function rrect(x, y, w, h, r, o = {}) {
  const { fill = null, stroke = null, lw = 3, alpha = 1 } = o;
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  ctx.restore();
}
function glow(x, y, r, c, alpha = 1) {
  if (alpha <= 0 || r <= 0) return;
  ctx.save();
  ctx.globalAlpha *= clamp(alpha);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(c, 1)); g.addColorStop(0.35, rgba(c, 0.35)); g.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.restore();
}
function star(x, y, r, c = cW, alpha = 1) {
  glow(x, y, r * 7, c, alpha * 0.55);
  glow(x, y, r * 2.6, c, alpha);
  circ(x, y, r, { fill: '#fff', alpha });
}
function panel(x, y, w, h, alpha = 1) {
  rrect(x, y, w, h, 18, { fill: 'rgba(255,255,255,0.045)', stroke: 'rgba(255,255,255,0.2)', lw: 2, alpha });
}
function heading(s, alpha = 1, y = 90) { tx(s, 960, y, { size: 54, weight: 700, alpha }); }

const STARS = (() => {
  const r = rng(3);
  return Array.from({ length: 520 }, () => ({ x: r() * W, y: r() * H, s: 0.6 + r() * r() * 2.4, p: r() * 6.28, w: 0.5 + r() * 1.5, c: r() }));
})();
function stars(t, a = 1) {
  if (a <= 0) return;
  ctx.save();
  for (const s of STARS) {
    const tw = 0.65 + 0.35 * Math.sin(s.p + t * s.w);
    ctx.globalAlpha = a * tw * (0.3 + 0.7 * s.c);
    ctx.fillStyle = s.c > 0.85 ? '#ffe2b8' : s.c < 0.15 ? '#b9d2ff' : '#fff';
    ctx.beginPath(); ctx.arc(s.x, s.y, s.s, 0, 7); ctx.fill();
  }
  ctx.restore();
}

// A face-on spiral galaxy painted once into an offscreen canvas.
function makeGalaxy(seed) {
  const size = 1000, R = size / 2, c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d'), r = rng(seed);
  let gr = g.createRadialGradient(R, R, 0, R, R, R);
  gr.addColorStop(0, 'rgba(255,238,205,0.95)'); gr.addColorStop(0.07, 'rgba(255,222,170,0.6)');
  gr.addColorStop(0.25, 'rgba(150,165,255,0.17)'); gr.addColorStop(0.7, 'rgba(110,130,235,0.05)');
  gr.addColorStop(1, 'rgba(90,110,220,0)');
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = 'lighter';
  for (let arm = 0; arm < 4; arm++) {
    for (let i = 0; i < 6500; i++) {
      const u = r(), th = 8.5 * u, rad = 0.075 * R * Math.exp(0.285 * th);
      const spread = (0.012 + 0.05 * u) * R, n = (r() + r() + r() - 1.5) * 1.6;
      const a = th + arm * Math.PI / 2 + (r() - 0.5) * 0.25;
      const x = R + (rad + n * spread) * Math.cos(a), y = R + (rad + n * spread) * Math.sin(a);
      const k = r();
      g.fillStyle = k > 0.93 && u > 0.3 ? 'rgba(255,170,190,0.5)' : k > 0.5 ? 'rgba(200,215,255,0.33)' : 'rgba(255,255,255,0.2)';
      const s = 0.7 + r() * 1.7; g.globalAlpha = 0.25 + 0.75 * u;
      g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
    }
  }
  g.globalAlpha = 0.55; g.save(); g.translate(R, R); g.rotate(0.5); g.scale(1, 0.42);
  gr = g.createRadialGradient(0, 0, 0, 0, 0, 0.2 * R);
  gr.addColorStop(0, 'rgba(255,240,210,0.9)'); gr.addColorStop(1, 'rgba(255,220,170,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 0.2 * R, 0, 7); g.fill(); g.restore();
  return c;
}
let MW, M31;
function drawGalaxy(img, cx, cy, R, alpha = 1, rot = 0, squash = 1) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(1, squash);
  ctx.drawImage(img, -R, -R, 2 * R, 2 * R);
  ctx.restore();
}
const andromeda = (cx, cy, R, a = 1) => drawGalaxy(M31, cx, cy, R, a, -0.55, 0.33);

// Cepheid light curve: quick rise, slow fade. phase 0..1 -> 0..1
function ceph(ph) {
  ph = ((ph % 1) + 1) % 1;
  return ph < 0.26 ? ease(ph / 0.26) : 1 - Math.pow((ph - 0.26) / 0.74, 0.85);
}
// Period-luminosity relation (V band, rounded): 5.4 d -> ~2,000 Suns, 31 d -> ~10,000 Suns
const lumOf = p => Math.pow(10, 3.29 + 0.972 * (Math.log10(p) - 0.73));
const PLPTS = (() => { const r = rng(11); return Array.from({ length: 25 }, () => ({ p: Math.pow(10, 0.15 + r() * 1.75), d: (r() + r() - 1) * 0.16 })); })();
function plChart(x, y, w, h, o = {}) {
  const { a = 1, pts = 1, ln = 1, look = 0, P = 31.4, fs = 28, title = '' } = o;
  if (a <= 0) return;
  const lx = p => x + Math.log10(p) / 2 * w, ly = L => y + h - (Math.log10(L) - 2) / 3 * h;
  ctx.save(); ctx.globalAlpha *= a;
  line(x, y, x, y + h, { color: DIM, w: 3 }); line(x, y + h, x + w, y + h, { color: DIM, w: 3 });
  for (const p of [1, 3, 10, 30, 100]) {
    line(lx(p), y + h, lx(p), y + h + 10, { color: DIM, w: 2 });
    tx(String(p), lx(p), y + h + 34, { size: fs, color: DIM, weight: 500 });
  }
  for (const L of [100, 1000, 10000, 100000]) {
    line(x - 10, ly(L), x, ly(L), { color: DIM, w: 2 });
    line(x, ly(L), x + w, ly(L), { color: 'rgba(255,255,255,0.07)', w: 1 });
    tx(fmt(L), x - 18, ly(L), { size: fs, color: DIM, weight: 500, align: 'right' });
  }
  tx('Pulse period (days)', x + w / 2, y + h + 84, { size: fs + 4, color: INK, weight: 600 });
  ctx.save(); ctx.translate(x - 150, y + h / 2); ctx.rotate(-Math.PI / 2);
  tx('True brightness (× the Sun)', 0, 0, { size: fs + 4, color: INK, weight: 600 }); ctx.restore();
  if (title) tx(title, x + w / 2, y - 44, { size: fs + 12, color: AMBER, weight: 700 });
  PLPTS.forEach((q, i) => {
    const k = clamp(pts * PLPTS.length - i);
    if (k > 0) { const px = lx(q.p), py = ly(lumOf(q.p) * Math.pow(10, q.d)); glow(px, py, 22, cC, 0.35 * k); circ(px, py, 7 * k, { fill: CYAN }); }
  });
  if (ln > 0) { const p2 = Math.pow(10, lerp(0.05, 1.95, ln)); line(lx(1.12), ly(lumOf(1.12)), lx(p2), ly(lumOf(p2)), { color: AMBER, w: 5 }); }
  if (look > 0) {
    const px = lx(P), py = ly(lumOf(P)), k1 = ramp(look, 0, 0.5), k2 = ramp(look, 0.5, 1);
    line(px, y + h, px, lerp(y + h, py, k1), { color: RED, w: 4, dash: [12, 10] });
    if (k2 > 0) line(px, py, lerp(px, x, k2), py, { color: RED, w: 4, dash: [12, 10] });
    if (k1 >= 1) circ(px, py, 11, { fill: RED });
  }
  ctx.restore();
}

function thumb(x, yBottom, s, alpha = 1) {
  const w = 92 * s, h = 300 * s;
  rrect(x - w / 2, yBottom - h, w, h + 80, w / 2, { fill: '#e2a67e', alpha });
  rrect(x - w * 0.3, yBottom - h + w * 0.16, w * 0.6, w * 0.75, w * 0.26, { fill: '#f7dccb', alpha });
}
function eyeTop(x, y, open) {
  circ(x, y, 30, { fill: open ? '#f4f6ff' : '#3b4466', stroke: open ? AMBER : '#59648f', w: 4 });
  if (open) circ(x, y - 15, 13, { fill: '#27406e' });
  else line(x - 20, y, x + 20, y, { color: '#8c97bd', w: 4 });
}
function eyeSide(x, y, s = 1, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha;
  ctx.beginPath(); ctx.moveTo(x - 46 * s, y); ctx.quadraticCurveTo(x, y - 40 * s, x + 46 * s, y);
  ctx.quadraticCurveTo(x, y + 40 * s, x - 46 * s, y); ctx.fillStyle = '#f4f6ff'; ctx.fill();
  circ(x, y, 17 * s, { fill: '#3b6ea8' }); circ(x, y, 8 * s, { fill: '#0a1022' });
  ctx.restore();
}
function stamp(s, x, y, k, color = RED, size = 88) {
  if (k <= 0) return;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(-0.11); const sc = 1 + (1 - ease(k)) * 1.6; ctx.scale(sc, sc);
  ctx.globalAlpha *= ease(k);
  ctx.font = `800 ${size}px ${SANS}`; const w = ctx.measureText(s).width + 80;
  rrect(-w / 2, -size * 0.78, w, size * 1.56, 14, { stroke: color, lw: 9 });
  rrect(-w / 2 + 14, -size * 0.78 + 14, w - 28, size * 1.56 - 28, 8, { stroke: color, lw: 3 });
  tx(s, 0, 4, { size, color, weight: 800 });
  ctx.restore();
}

// ====================== SCENES ======================

function s1(t) {
  const out = er(t, 24.3, 25.5);
  stars(t, 1 - 0.55 * out);
  const sx = 1180, sy = 400, sa = 1 - out;
  star(sx, sy, 7, cW, sa);
  const ra = win(t, 2, 24.5) * sa;
  if (ra > 0) {
    ctx.save(); ctx.globalAlpha = ra; ctx.translate(sx, sy); ctx.rotate(t * 0.5);
    ctx.strokeStyle = AMBER; ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, 0, 50, i * Math.PI / 2 + 0.25, (i + 1) * Math.PI / 2 - 0.25); ctx.stroke(); }
    ctx.restore();
  }
  tx('How far away is that star?', 960, 880, { size: 70, alpha: win(t, 2, 9.5) });
  const ta = win(t, 10, 18);
  if (ta > 0) {
    const ox = 250, oy = 800, ang = Math.atan2(sy - oy, sx - ox);
    const L = 520 * er(t, 10.5, 13.5) + (t > 13.5 ? 5 * Math.sin(t * 40) * Math.exp(-(t - 13.5) * 3) : 0);
    ctx.save(); ctx.globalAlpha = ta; ctx.translate(ox, oy); ctx.rotate(ang);
    ctx.fillStyle = '#f2c230'; ctx.fillRect(0, -15, L, 30);
    ctx.strokeStyle = '#3a2c00'; ctx.lineWidth = 2;
    for (let d = 20; d < L; d += 20) { ctx.beginPath(); ctx.moveTo(d, -15); ctx.lineTo(d, d % 100 === 0 ? 8 : -3); ctx.stroke(); }
    ctx.fillStyle = '#d7dbe8'; ctx.fillRect(L, -20, 9, 40);
    rrect(-100, -56, 112, 112, 20, { fill: '#d39b00', stroke: '#7a5900', lw: 4 });
    circ(-44, 0, 26, { fill: '#7a5900' });
    ctx.restore();
    tx('Nobody has been there. No tape measure is this long.', 960, 965, { size: 48, color: DIM, alpha: ta });
  }
  const ea = win(t, 18.5, 24.5);
  tx('4.2465 ± 0.0003 light-years', sx, sy + 105, { size: 56, color: AMBER, alpha: ea, weight: 700 });
  tx('(Proxima Centauri)', sx, sy + 165, { size: 32, color: DIM, alpha: ea, weight: 500 });
  tx('And yet astronomers will tell you. With error bars.', 960, 900, { size: 52, alpha: ea });
  tx('HOW FAR ARE THE STARS?', 960, 440, { size: 134, weight: 800, alpha: er(t, 25.2, 26.6) });
  tx('Two methods. Zero tape measures.', 960, 585, { size: 62, color: AMBER, alpha: er(t, 26.8, 27.8) });
  tx('(and awkward news for a 6,000-year-old universe)', 960, 700, { size: 40, color: DIM, italic: true, weight: 400, alpha: er(t, 29.5, 30.5) });
}

const COLS = ['#ff7b7b', '#ffb05c', '#ffe06b', '#9be37a', '#5fd6c4', '#62b8ff', '#9a8cff', '#e08cff', '#ff8cc0'];
const BH = [210, 150, 260, 180, 300, 160, 240, 200, 140];
function s2(t) {
  const eyeY = 930, wallY = 215, ex = [430, 590], cx = 510;
  let yT = 640; yT = lerp(yT, 780, er(t, 14, 16)); yT = lerp(yT, 430, er(t, 19.5, 21.5)); yT = lerp(yT, 640, er(t, 26, 28));
  const active = t < 6 ? 0 : Math.floor((t - 6) / 1.2) % 2;
  const hit = e => ex[e] + (cx - ex[e]) * (eyeY - wallY) / (eyeY - yT);
  const a = ramp(t, 0.3, 1.5);
  ctx.save(); ctx.globalAlpha = a;
  tx('TOP VIEW', 510, 80, { size: 32, color: DIM, weight: 700 });
  tx('WHAT YOU SEE', 1410, 80, { size: 32, color: DIM, weight: 700 });
  // top view
  for (let i = 0; i < 9; i++) {
    const x = 140 + i * 92.5;
    rrect(x - 32, wallY - 56, 64, 56, 6, { fill: COLS[i] });
    tx(String(i + 1), x, wallY - 27, { size: 32, color: '#0b1020', weight: 800 });
  }
  line(110, wallY, 910, wallY, { color: DIM, w: 4 });
  tx('background', 510, wallY - 86, { size: 26, color: DIM, weight: 500 });
  if (t > 6) line(ex[1 - active], eyeY, hit(1 - active), wallY, { color: DIM, w: 2, dash: [8, 12], alpha: 0.6 });
  line(ex[active], eyeY, hit(active), wallY, { color: AMBER, w: 4 });
  circ(hit(active), wallY, 10, { fill: AMBER });
  ctx.save(); ctx.translate(cx, yT); ctx.scale(1, 0.7); circ(0, 0, 22, { fill: '#e2a67e', stroke: '#fff', w: 2 }); ctx.restore();
  tx('thumb', cx + 44, yT, { size: 26, color: DIM, align: 'left', weight: 500 });
  eyeTop(ex[0], eyeY, active === 0); eyeTop(ex[1], eyeY, active === 1);
  tx('left eye', ex[0] - 46, eyeY + 4, { size: 26, color: active === 0 ? AMBER : DIM, align: 'right', weight: 600 });
  tx('right eye', ex[1] + 46, eyeY + 4, { size: 26, color: active === 1 ? AMBER : DIM, align: 'left', weight: 600 });
  // what you see
  const px0 = 1020, pw = 780, py0 = 130, ph = 580, map = x => px0 + (x - 140) / 740 * pw * 0.9 + pw * 0.05;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(px0, py0, pw, ph, 18); ctx.clip();
  const sky = ctx.createLinearGradient(0, py0, 0, py0 + ph);
  sky.addColorStop(0, '#16224a'); sky.addColorStop(1, '#3a4f86');
  ctx.fillStyle = sky; ctx.fillRect(px0, py0, pw, ph);
  const gy = py0 + ph - 110;
  for (let i = 0; i < 9; i++) {
    const x = map(140 + i * 92.5);
    ctx.fillStyle = COLS[i]; ctx.globalAlpha = a * 0.85; ctx.fillRect(x - 34, gy - BH[i], 68, BH[i]); ctx.globalAlpha = a;
    tx(String(i + 1), x, gy - BH[i] + 34, { size: 34, color: '#0b1020', weight: 800 });
  }
  ctx.fillStyle = '#1b2748'; ctx.fillRect(px0, gy, pw, 120);
  const sc = 290 / (eyeY - yT);
  if (t > 6) thumb(map(hit(1 - active)), py0 + ph, sc, 0.16);
  thumb(map(hit(active)), py0 + ph, sc, 1);
  ctx.restore();
  rrect(px0, py0, pw, ph, 18, { stroke: 'rgba(255,255,255,0.3)', lw: 3 });
  tx(active === 0 ? 'left eye open' : 'right eye open', 1410, 752, { size: 34, color: AMBER, weight: 700 });
  ctx.restore();
  tx('That jump is called PARALLAX', 1410, 850, { size: 54, weight: 700, alpha: er(t, 10.5, 11.5) });
  const c1 = win(t, 14.5, 19.8), c2 = win(t, 20, 26.2), c3 = er(t, 26.4, 27.4);
  tx('Closer  →  bigger jump', 1410, 950, { size: 50, color: CYAN, alpha: c1 });
  tx('Farther  →  smaller jump', 1410, 950, { size: 50, color: CYAN, alpha: c2 });
  tx('The size of the jump tells you the distance', 1410, 950, { size: 42, color: AMBER, alpha: c3 });
}

function s3(t) {
  const Sx = 260, Sy = 560, Stx = 860, Sty = 560, stripX = 1240;
  const h1 = win(t, 0.3, 5.5), h2 = win(t, 5.5, 20), h3 = er(t, 20, 21);
  tx('Eyes 6 cm apart: great for thumbs, useless for stars.', 960, 90, { size: 50, alpha: h1 });
  tx('So we use a bigger pair of eyes: Earth\u2019s orbit.', 960, 90, { size: 50, alpha: h2 });
  tx('Measure the angle. The rest is high-school trigonometry.', 960, 90, { size: 50, alpha: h3 });
  const a = er(t, 4.5, 6);
  if (a <= 0) return;
  let th;
  if (t < 13) th = -Math.PI / 2; else if (t < 19) th = -Math.PI / 2 + Math.PI * er(t, 13, 19);
  else if (t < 27) th = Math.PI / 2; else { const s = t - 27, ph = s < 1 ? s * s / 2 : s - 0.5; th = Math.PI / 2 + ph / 6 * 2 * Math.PI; }
  const Ex = Sx + 80 * Math.cos(th), Ey = Sy + 250 * Math.sin(th);
  const yhit = Sty + (Sty - Ey) / (Stx - Ex) * (stripX - Stx);
  ctx.save(); ctx.globalAlpha = a;
  // orbit and Sun
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 2; ctx.setLineDash([6, 10]);
  ctx.beginPath(); ctx.ellipse(Sx, Sy, 80, 250, 0, 0, 7); ctx.stroke(); ctx.restore();
  glow(Sx, Sy, 90, cA, 0.8); circ(Sx, Sy, 26, { fill: '#ffd76a' });
  tx('Sun', Sx - 48, Sy, { size: 28, color: DIM, align: 'right', weight: 500 });
  // background strip
  const r = rng(5);
  for (let i = 0; i < 46; i++) circ(stripX - 40 + r() * 80, 170 + r() * 780, 1 + r() * 2.2, { fill: '#fff', alpha: 0.35 + r() * 0.5 });
  tx('distant background stars', stripX, 985, { size: 26, color: DIM, weight: 500 });
  // sight line
  line(Ex, Ey, stripX, yhit, { color: AMBER, w: 3, alpha: 0.9 });
  circ(stripX, yhit, 12, { stroke: AMBER, w: 3 });
  star(Stx, Sty, 6, cW, 1);
  tx('nearby star', Stx, Sty - 46, { size: 28, color: DIM, weight: 500 });
  // Earth
  glow(Ex, Ey, 34, cC, 0.6); circ(Ex, Ey, 13, { fill: '#4aa3ff', stroke: '#bfe3ff', w: 2 });
  tx('January', Sx + 20, Sy - 296, { size: 28, color: CYAN, weight: 600, alpha: ramp(t, 8.5, 9.5) });
  tx('July', Sx + 20, Sy + 296, { size: 28, color: CYAN, weight: 600, alpha: ramp(t, 18.5, 19.5) });
  // baseline label
  const ba = win(t, 14, 20.5);
  line(Sx - 120, Sy - 250, Sx - 120, Sy + 250, { color: CYAN, w: 3, alpha: ba });
  line(Sx - 134, Sy - 250, Sx - 106, Sy - 250, { color: CYAN, w: 3, alpha: ba }); line(Sx - 134, Sy + 250, Sx - 106, Sy + 250, { color: CYAN, w: 3, alpha: ba });
  ctx.save(); ctx.translate(Sx - 160, Sy); ctx.rotate(-Math.PI / 2); tx('300 million km', 0, 0, { size: 30, color: CYAN, alpha: ba }); ctx.restore();
  // triangle
  const tr = er(t, 20.5, 22);
  if (tr > 0) {
    const Jx = Sx, Jy = Sy + 250;
    ctx.save(); ctx.globalAlpha *= tr;
    ctx.fillStyle = 'rgba(98,214,234,0.12)'; ctx.beginPath(); ctx.moveTo(Sx, Sy); ctx.lineTo(Jx, Jy); ctx.lineTo(Stx, Sty); ctx.fill();
    line(Sx, Sy, Jx, Jy, { color: CYAN, w: 4 }); line(Sx, Sy, Stx, Sty, { color: CYAN, w: 4 }); line(Jx, Jy, Stx, Sty, { color: CYAN, w: 4 });
    tx('1 AU', Sx + 16, Sy + 130, { size: 30, color: CYAN, align: 'left' });
    tx('distance d', (Sx + Stx) / 2 + 40, Sy - 28, { size: 32, color: CYAN });
    const ang = Math.atan2(Jy - Sty, Jx - Stx);
    ctx.strokeStyle = AMBER; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(Stx, Sty, 150, ang, Math.PI, false); ctx.stroke();
    tx('p', Stx - 178, Sty + 34, { size: 44, color: AMBER, italic: true, font: SERIF });
    ctx.restore();
  }
  // telescope inset
  const ix = 1340, iy = 300, iw = 500, ih = 500, icx = ix + iw / 2, icy = iy + ih / 2;
  panel(ix, iy, iw, ih); tx('THROUGH THE TELESCOPE', icx, iy - 34, { size: 28, color: DIM, weight: 700 });
  const r2 = rng(9);
  for (let i = 0; i < 40; i++) circ(ix + 20 + r2() * (iw - 40), iy + 20 + r2() * (ih - 40), 1 + r2() * 2.4, { fill: '#fff', alpha: 0.35 + r2() * 0.5 });
  const dxOf = y => (y - Sty) / 158 * 120, dx = dxOf(yhit);
  const g1 = ramp(t, 11.5, 11.8), g2 = ramp(t, 19.5, 19.8);
  if (g1 > 0) { circ(icx + 120, icy, 22, { stroke: CYAN, w: 3, dash: [6, 6] }); tx('Jan', icx + 120, icy + 52, { size: 28, color: CYAN }); }
  if (g2 > 0) { circ(icx - 120, icy, 22, { stroke: CYAN, w: 3, dash: [6, 6] }); tx('Jul', icx - 120, icy + 52, { size: 28, color: CYAN }); }
  if (t > 20.5) { arrow(icx, icy - 60, icx + 118, icy - 60, { color: AMBER, w: 3, alpha: tr }); arrow(icx, icy - 60, icx - 118, icy - 60, { color: AMBER, w: 3, alpha: tr }); tx('the shift', icx, icy - 96, { size: 30, color: AMBER, alpha: tr }); }
  star(icx + dx, icy, 7, cW, 1);
  for (const f of [11.5, 19.5]) { const k = t >= f ? Math.exp(-(t - f) * 5) : 0; if (k > 0.01) rrect(ix, iy, iw, ih, 18, { fill: '#fff', alpha: k * 0.8 }); }
  tx('photo 1', icx, iy + ih + 40, { size: 30, color: CYAN, alpha: win(t, 11.5, 14, 0.3) });
  tx('photo 2, six months later', icx, iy + ih + 40, { size: 30, color: CYAN, alpha: win(t, 19.5, 23, 0.3) });
  ctx.restore();
  const f1 = er(t, 27, 28), f2 = er(t, 29.5, 30.5), f3 = er(t, 32, 33);
  tx('d = 1 AU ÷ tan(p)', 620, 925, { size: 56, color: INK, font: SERIF, italic: true, weight: 400, alpha: f1 * (1 - er(t, 29.3, 29.8)) });
  tx('distance in parsecs = 1 ÷ parallax in arcseconds', 620, 925, { size: 44, color: INK, weight: 600, alpha: f2 });
  tx('One triangle. Zero assumptions about how stars work.', 620, 1010, { size: 36, color: AMBER, alpha: f3 });
  tx('diagram not to scale', 1590, 1040, { size: 24, color: DIM, weight: 400, italic: true, alpha: a });
}

function s4(t) {
  const A = win(t, 0.3, 17.5), B = er(t, 17.8, 19);
  if (A > 0) {
    ctx.save(); ctx.globalAlpha = A;
    heading('The catch: the angle is absurdly small.', 1);
    tx('Proxima Centauri, the nearest star: 0.77 arcseconds', 960, 180, { size: 44, color: AMBER, alpha: er(t, 3.5, 4.5) });
    const x0 = 360, rows = [['1 degree', 1200, 300], ['1 arcminute  =  1/60 of a degree', 20, 400], ['1 arcsecond  =  1/3600 of a degree', 0.33, 500]];
    rows.forEach((rw, i) => {
      const k = er(t, 6 + i * 1.3, 7 + i * 1.3);
      tx(rw[0], x0, rw[2] - 30, { size: 30, color: DIM, align: 'left', weight: 600, alpha: k });
      rrect(x0, rw[2], Math.max(1, rw[1] * k), 22, i === 0 ? 6 : 0, { fill: i === 2 ? AMBER : CYAN, alpha: k });
    });
    const k3 = er(t, 9.5, 10.3);
    arrow(x0 + 150, 548, x0 + 8, 520, { color: AMBER, w: 2, alpha: k3, head: 12 });
    tx('this line is drawn too thick: at this scale it would be 1/3 of a pixel', x0 + 164, 552, { size: 26, color: AMBER, align: 'left', weight: 500, italic: true, alpha: k3 });
    // quarter at 5 km
    const q = er(t, 11, 12.2);
    ctx.save(); ctx.globalAlpha *= q;
    circ(400, 800, 62, { fill: '#c9ced9', stroke: '#8a90a0', w: 5 }); tx('25¢', 400, 802, { size: 40, color: '#4a5060', weight: 800 });
    eyeSide(1520, 800, 1.1);
    line(480, 800, 1450, 800, { color: DIM, w: 2, dash: [10, 12] });
    tx('5 km  (3 miles)', 960, 765, { size: 34, color: DIM });
    tx('A quarter seen from 5 kilometers away  ≈  1 arcsecond', 960, 930, { size: 44 });
    ctx.restore();
    ctx.restore();
  }
  if (B > 0) {
    ctx.save(); ctx.globalAlpha = B;
    stars(t, 0.5 * B);
    tx('1838', 960, 230, { size: 170, color: AMBER, weight: 800 });
    tx('Friedrich Bessel measures the star 61 Cygni', 960, 400, { size: 56 });
    const k1 = er(t, 22, 23), k2 = er(t, 24, 25), k3 = er(t, 29, 30), k4 = er(t, 31, 32);
    tx('parallax ≈ 0.31 arcseconds', 620, 560, { size: 50, color: CYAN, alpha: k1 });
    arrow(960, 560, 1080, 560, { color: INK, w: 4, alpha: k2 });
    tx('≈ 10 light-years', 1360, 560, { size: 62, color: AMBER, weight: 800, alpha: k2 });
    tx('(modern value: 11.4)', 1360, 625, { size: 30, color: DIM, weight: 500, alpha: k2 });
    tx('That is about 60 trillion miles.', 960, 780, { size: 60, alpha: k3 });
    tx('By triangle.', 960, 880, { size: 60, color: AMBER, weight: 800, alpha: k4 });
    ctx.restore();
  }
}

const GAL = { cx: 760, cy: 570, R: 440, sx: 760, sy: 799, s: 0.0088 };
function galaxyBase(t, a, ringA = 1) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a;
  tx('The Milky Way: about 100,000 light-years across', GAL.cx, 55, { size: 36, color: DIM });
  line(320, 98, 1200, 98, { color: DIM, w: 2 }); line(320, 86, 320, 110, { color: DIM, w: 2 }); line(1200, 86, 1200, 110, { color: DIM, w: 2 });
  drawGalaxy(MW, GAL.cx, GAL.cy, GAL.R, 1, 0.3 + t * 0.004);
  ctx.restore();
}
function sunMark(a) {
  circ(GAL.sx, GAL.sy, 5, { fill: '#fff', alpha: a }); glow(GAL.sx, GAL.sy, 16, cW, a);
  arrow(486, 958, GAL.sx - 16, GAL.sy + 12, { color: INK, w: 2, alpha: a, head: 14 });
  tx('You are here', 476, 968, { size: 32, align: 'right', alpha: a });
}
function callout(r, y, head, subs, color, a) {
  if (a <= 0) return;
  line(GAL.sx + r, GAL.sy, 1250, y, { color, w: 2, alpha: a * 0.8 });
  tx(head, 1270, y, { size: 38, color, align: 'left', weight: 700, alpha: a });
  subs.forEach((s, i) => tx(s, 1270, y + 46 + i * 40, { size: 30, align: 'left', weight: 500, color: i > 1 ? DIM : INK, alpha: a }));
}
function s5(t) {
  const A = win(t, 0.3, 10.3);
  if (A > 0) {
    ctx.save(); ctx.globalAlpha = A;
    heading('Farther star  →  smaller wobble');
    const rows = [['10 light-years away', 150], ['100 light-years away', 15], ['1,000 light-years away', 1.5]];
    rows.forEach((rw, i) => {
      const y = 330 + i * 210, k = er(t, 1 + i * 1.6, 2 + i * 1.6);
      tx(rw[0], 700, y, { size: 42, align: 'right', alpha: k });
      line(1100, y - 50, 1100, y + 50, { color: 'rgba(255,255,255,0.18)', w: 2, dash: [5, 8], alpha: k });
      const x = 1100 + rw[1] * Math.sin(t * 2.3);
      glow(x, y, 46, cW, 0.5 * k); circ(x, y, 15, { fill: 'rgba(255,255,255,0.85)', alpha: k });
    });
    tx('lost in the blur', 1420, 750, { size: 42, color: RED, alpha: er(t, 6.5, 7.3) });
    ctx.restore();
  }
  const ga = er(t, 10.3, 11.8);
  galaxyBase(t, ga); sunMark(ga * er(t, 11.5, 12.5));
  const a1 = er(t, 14, 15), a2 = er(t, 19, 20), a3 = er(t, 24, 25), gr = lerp(8.8, 141, er(t, 24.5, 28));
  circ(GAL.sx, GAL.sy, 3, { fill: RED, alpha: a1 });
  callout(3, 480, 'From the ground', ['a few hundred light-years'], RED, a1);
  circ(GAL.sx, GAL.sy, 8.8, { stroke: AMBER, w: 2, alpha: a2 });
  callout(9, 640, 'Hipparcos satellite (1989\u201393)', ['roughly 1,000 light-years'], AMBER, a2);
  if (a3 > 0) { circ(GAL.sx, GAL.sy, gr, { stroke: CYAN, w: 3, fill: 'rgba(98,214,234,0.10)', alpha: a3 }); }
  callout(gr, 800, 'Gaia space telescope (2013\u20132025)', ['nearly 2 billion stars mapped', 'precise well past 10,000 light-years', 'as fine as a human hair seen from 1,000 km'], CYAN, a3);
}

function s6(t) {
  galaxyBase(t + 37, 1);
  circ(GAL.sx, GAL.sy, 141, { stroke: CYAN, w: 2, alpha: 0.45 });
  const ra = er(t, 1.5, 2.5), dark = er(t, 8, 10) * (1 - er(t, 19, 21));
  if (dark > 0) {
    ctx.save(); ctx.globalAlpha = dark * 0.95; ctx.fillStyle = BG;
    ctx.beginPath(); ctx.rect(250, 115, 1000, 965); ctx.arc(GAL.sx, GAL.sy, 52.8, 0, Math.PI * 2, true); ctx.fill('evenodd');
    ctx.restore();
    circ(GAL.cx, GAL.cy, 20, { stroke: DIM, w: 2, dash: [5, 6], alpha: dark * er(t, 12.5, 13.5) });
    tx('Light from the galactic center:', GAL.cx, GAL.cy - 150, { size: 32, color: INK, weight: 500, alpha: dark * er(t, 12.5, 13.5) });
    tx('arriving in about 20,000 years. Please be patient.', GAL.cx, GAL.cy - 106, { size: 32, color: INK, weight: 500, alpha: dark * er(t, 12.5, 13.5) });
    line(GAL.cx, GAL.cy - 84, GAL.cx, GAL.cy - 24, { color: DIM, w: 2, alpha: dark * er(t, 12.5, 13.5) });
  }
  circ(GAL.sx, GAL.sy, 52.8, { stroke: RED, w: 4, alpha: ra });
  circ(GAL.sx, GAL.sy, 5, { fill: '#fff' });
  tx('6,000 light-years', GAL.sx, GAL.sy + 82, { size: 30, color: RED, weight: 700, alpha: ra });
  const L = (s, y, o) => tx(s, 1270, y, Object.assign({ size: 40, align: 'left', weight: 600 }, o));
  const p1 = win(t, 2, 8.2), p2 = win(t, 8.2, 19.2), p3 = win(t, 19.4, 25), p4 = er(t, 25, 25.8);
  L('We have already measured', 420, { alpha: p1 }); L('stars farther than 6,000', 474, { alpha: p1 }); L('light-years away.', 528, { alpha: p1 });
  L('With triangles.', 610, { alpha: p1, color: AMBER, weight: 800 });
  L('The Young-Universe', 370, { alpha: p2, color: RED, weight: 800, size: 46 }); L('Viewing Area™', 428, { alpha: p2, color: RED, weight: 800, size: 46 });
  L('If the universe were 6,000', 520, { alpha: p2 }); L('years old, only light from', 574, { alpha: p2 }); L('inside this bubble would', 628, { alpha: p2 }); L('have had time to get here.', 682, { alpha: p2 });
  L('Instead, we see…', 500, { alpha: p3, size: 50 }); L('all of this.', 580, { alpha: p3 * er(t, 21, 22), size: 64, color: AMBER, weight: 800 });
  L('Hold that thought.', 540, { alpha: p4, size: 60, color: AMBER, weight: 800 });
}

function s7(t) {
  const A = win(t, 0.3, 14.3), B = win(t, 14.3, 19.6), C = er(t, 19.8, 21);
  if (A > 0) {
    ctx.save(); ctx.globalAlpha = A; stars(t, 0.6 * A);
    heading('But even Gaia cannot reach another galaxy.');
    drawGalaxy(MW, 300, 400, 80, 1, 0.4, 0.5); tx('Milky Way', 300, 500, { size: 30, color: DIM });
    andromeda(1560, 380, 190); tx('Andromeda galaxy', 1560, 500, { size: 30, color: DIM });
    line(400, 400, 1380, 400, { color: DIM, w: 2, dash: [8, 12], alpha: er(t, 2, 3) });
    const k1 = er(t, 5, 6), k2 = er(t, 7.5, 8.5), k3 = er(t, 10, 11);
    tx('Smallest angle Gaia can measure', 560, 640, { size: 34, align: 'right', alpha: k1 }); rrect(590, 622, 900 * k1, 36, 6, { fill: CYAN, alpha: k1 });
    tx('≈ 0.00002″', 1510, 640, { size: 34, color: CYAN, align: 'left', alpha: k1 });
    tx('Andromeda\u2019s parallax', 560, 730, { size: 34, align: 'right', alpha: k2 }); rrect(590, 712, 58 * k2, 36, 4, { fill: RED, alpha: k2 });
    tx('≈ 0.0000013″', 668, 730, { size: 34, color: RED, align: 'left', alpha: k2 });
    tx('About fifteen times too small to measure.', 960, 880, { size: 50, alpha: k3 });
    ctx.restore();
  }
  if (B > 0) {
    tx('Triangles have left the building.', 960, 420, { size: 80, weight: 800, alpha: B });
    tx('METHOD 2: STANDARD CANDLES', 960, 600, { size: 64, color: AMBER, weight: 800, alpha: B * er(t, 16.3, 17.2) });
  }
  if (C > 0) {
    ctx.save(); ctx.globalAlpha = C;
    heading('Light spreads out: twice as far, four times dimmer.');
    const bx = 240, by = 500, d0 = 360, half = 60;
    const k = [er(t, 21, 22), er(t, 24, 25), er(t, 27, 28)], far = k[2] > 0 ? 3 : k[1] > 0 ? 2 : 1;
    const xe = bx + d0 * (far - 1 + (far === 1 ? k[0] : k[far - 1]));
    ctx.fillStyle = 'rgba(255,200,87,0.10)'; ctx.beginPath(); ctx.moveTo(bx, by);
    ctx.lineTo(xe, by - half * (xe - bx) / d0); ctx.lineTo(xe, by + half * (xe - bx) / d0); ctx.fill();
    glow(bx, by, 120, cA, 0.9); circ(bx, by, 30, { fill: '#fff3c4' });
    tx('light source', bx, by + 150, { size: 28, color: DIM });
    const lab = [['1× distance', 'full brightness'], ['2× distance', '¼ as bright'], ['3× distance', '⅑ as bright']];
    for (let n = 1; n <= 3; n++) {
      const kk = k[n - 1]; if (kk <= 0) continue;
      const x = bx + d0 * n, s = half * 2;
      ctx.save(); ctx.globalAlpha *= kk; ctx.translate(x, by); ctx.transform(0.35, 0, 0, 1, 0, 0);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const cx0 = (i - n / 2) * s, cy0 = (j - n / 2) * s;
        ctx.fillStyle = `rgba(255,200,87,${0.9 / (n * n)})`; ctx.fillRect(cx0, cy0, s, s);
        ctx.strokeStyle = AMBER; ctx.lineWidth = 3; ctx.strokeRect(cx0, cy0, s, s);
      }
      ctx.restore();
      tx(lab[n - 1][0], x, by + half * n + 50, { size: 30, color: DIM, alpha: kk });
      tx(lab[n - 1][1], x, by + half * n + 96, { size: 38, color: AMBER, weight: 700, alpha: kk });
    }
    tx('apparent brightness  =  true brightness  ÷  4πd²', 960, 880, { size: 48, font: SERIF, italic: true, weight: 400, alpha: er(t, 30, 31) });
    tx('Know the true brightness. Measure how dim it looks. Out pops the distance.', 960, 980, { size: 40, color: AMBER, alpha: er(t, 34.5, 35.5) });
    ctx.restore();
  }
}

function s8(t) {
  const A = win(t, 0.3, 10.3), B = win(t, 10.3, 21.3), C = er(t, 21.3, 22.5);
  if (A > 0) {
    ctx.save(); ctx.globalAlpha = A;
    tx('Henrietta Swan Leavitt', 130, 360, { size: 84, font: SERIF, weight: 700, align: 'left' });
    tx('Harvard College Observatory, early 1900s', 134, 470, { size: 42, color: DIM, align: 'left', weight: 500 });
    tx('Job: measuring stars on photographic plates', 134, 590, { size: 42, align: 'left', weight: 500, alpha: er(t, 3, 4) });
    tx('Pay: about 30 cents an hour', 134, 670, { size: 48, color: AMBER, align: 'left', weight: 700, alpha: er(t, 5, 6) });
    // a glass plate negative
    ctx.save(); ctx.translate(1570, 540); ctx.rotate(0.06); ctx.scale(0.88, 0.88);
    rrect(-270, -330, 540, 660, 10, { fill: '#d9d6cc', stroke: '#8d8a80', lw: 6 });
    const r = rng(17);
    for (let i = 0; i < 260; i++) circ(-250 + r() * 500, -310 + r() * 620, 0.8 + r() * r() * 5, { fill: '#1c1c22', alpha: 0.5 + r() * 0.5 });
    const k = er(t, 6.5, 7.5);
    circ(-60, -90, 26, { stroke: '#b3261e', w: 4, alpha: k }); circ(110, 140, 26, { stroke: '#b3261e', w: 4, alpha: er(t, 7.5, 8.5) });
    ctx.restore();
    ctx.restore();
  }
  if (B > 0) {
    ctx.save(); ctx.globalAlpha = B;
    heading('Cepheid variables: stars that pulse on a steady rhythm');
    const rowsC = [[330, 1.4, 5, 'Fast pulse', 'fainter star', 0.55], [720, 4.2, 9, 'Slow pulse', 'brighter star', 1]];
    for (const [y, per, rad, l1, l2, br] of rowsC) {
      const tt = t - 10.5, c = ceph(tt / per), x0 = 760, x1 = 1760, span = 10.8;
      glow(300, y, (60 + 90 * c) * br + 30, cA, 0.5 + 0.5 * c); circ(300, y, rad * (2.2 + 0.5 * c), { fill: '#fff6dc' });
      tx(l1, 480, y - 26, { size: 38, align: 'left', weight: 700 }); tx(l2, 480, y + 26, { size: 32, color: DIM, align: 'left', weight: 500 });
      line(x0, y + 100, x1, y + 100, { color: 'rgba(255,255,255,0.2)', w: 2 }); line(x0, y - 110, x0, y + 100, { color: 'rgba(255,255,255,0.2)', w: 2 });
      ctx.save(); ctx.strokeStyle = AMBER; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.beginPath();
      const tEnd = clamp(tt, 0, span);
      for (let s = 0; s <= tEnd; s += 0.02) { const px = x0 + s / span * (x1 - x0), py = y + 80 - 160 * br * ceph(s / per); if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.stroke(); ctx.restore();
      circ(x0 + tEnd / span * (x1 - x0), y + 80 - 160 * br * ceph(tEnd / per), 9, { fill: '#fff' });
    }
    tx('brightness over time  →', 1260, 965, { size: 28, color: DIM, weight: 500 });
    ctx.restore();
  }
  if (C > 0) {
    plChart(520, 200, 800, 640, { a: C, pts: ramp(t, 22.5, 28), ln: er(t, 28, 30), title: 'Leavitt\u2019s Law (1912)' });
    tx('Slower pulse', 1420, 380, { size: 46, align: 'left', weight: 700, alpha: C * er(t, 28.5, 29.5) });
    tx('= truly brighter star', 1420, 440, { size: 46, align: 'left', weight: 700, alpha: C * er(t, 28.5, 29.5) });
    tx('Time the pulse and the', 1420, 560, { size: 34, color: DIM, align: 'left', weight: 500, alpha: C * er(t, 30.5, 31.5) });
    tx('star tells you its wattage.', 1420, 606, { size: 34, color: DIM, align: 'left', weight: 500, alpha: C * er(t, 30.5, 31.5) });
    tx('A light bulb with the label still on.', 960, 1020, { size: 46, color: AMBER, weight: 700, alpha: er(t, 33, 34) });
  }
}

function box(x, y, w, h, title, lines, color, a) {
  if (a <= 0) return;
  rrect(x, y, w, h, 20, { fill: 'rgba(255,255,255,0.05)', stroke: color, lw: 4, alpha: a });
  tx(title, x + w / 2, y + 64, { size: 40, color, weight: 800, alpha: a });
  lines.forEach((s, i) => tx(s, x + w / 2, y + 140 + i * 46, { size: 31, weight: 500, alpha: a }));
}
function s9(t) {
  heading('How do we know the label is right?', ramp(t, 0.3, 1.2), 150);
  const y = 330, w = 500, h = 340;
  box(110, y, w, h, 'PARALLAX', ['Triangles give the distance', 'to nearby stars', '', 'No candles needed'], CYAN, er(t, 2, 3));
  arrow(626, y + h / 2, 694, y + h / 2, { color: INK, w: 6, alpha: er(t, 4.5, 5.2), head: 24 });
  box(710, y, w, h, 'NEARBY CEPHEIDS', ['Some are close enough', 'for parallax', '', 'Delta Cephei: about 900 ly'], AMBER, er(t, 5.2, 6.2));
  arrow(1226, y + h / 2, 1294, y + h / 2, { color: INK, w: 6, alpha: er(t, 8, 8.7), head: 24 });
  box(1310, y, w, h, 'FARAWAY CEPHEIDS', ['Same pulse = same wattage', '', 'Dimmer only because', 'they are farther'], GREEN, er(t, 8.7, 9.7));
  tx('Method 1 calibrates Method 2.', 960, 820, { size: 64, weight: 800, alpha: er(t, 10.5, 11.5) });
  tx('The triangle hands the baton to the candle.', 960, 920, { size: 42, color: AMBER, alpha: er(t, 12.3, 13.3) });
}

const lcPts = (() => { const r = rng(23); return Array.from({ length: 34 }, () => ({ d: r() * 80, e: (r() - 0.5) * 0.12 })); })();
function s10(t) {
  const A = win(t, 0, 17.3), B = win(t, 17.3, 31.3), C = win(t, 31.3, 39.3), D = er(t, 39.3, 40.5);
  if (A > 0) {
    ctx.save(); ctx.globalAlpha = A; stars(t, 0.8 * A);
    andromeda(960, 500, 560 + t * 4);
    tx('October 1923  ·  Mount Wilson, California', 960, 90, { size: 54, weight: 700, alpha: ramp(t, 0.5, 1.5) });
    tx('Edwin Hubble  ·  the 100-inch Hooker Telescope, the largest on Earth', 960, 165, { size: 36, color: DIM, weight: 500, alpha: er(t, 2.5, 3.5) });
    tx('A small cloud inside the Milky Way?', 500, 930, { size: 46, alpha: er(t, 8.5, 9.5) });
    tx('Or a whole other galaxy?', 1440, 930, { size: 46, color: AMBER, alpha: er(t, 11.5, 12.5) });
    ctx.restore();
  }
  if (B > 0) {
    ctx.save(); ctx.globalAlpha = B;
    const px = 360, py = 110, pw = 1200, ph = 800;
    ctx.save(); ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 8); ctx.clip();
    ctx.fillStyle = '#0a0f22'; ctx.fillRect(px, py, pw, ph);
    andromeda(640, 900, 1000);
    const r = rng(31); for (let i = 0; i < 300; i++) circ(px + r() * pw, py + r() * ph, 0.7 + r() * r() * 3, { fill: '#fff', alpha: 0.3 + r() * 0.6 });
    ctx.restore();
    rrect(px, py, pw, ph, 8, { stroke: '#cfc9b6', lw: 8 });
    const marks = [[1260, 300], [900, 420], [1390, 600]];
    marks.forEach(([x, y], i) => {
      const k = er(t, 19 + i * 0.7, 19.6 + i * 0.7);
      circ(x, y, 4, { fill: '#fff' });
      line(x - 34, y, x - 14, y, { color: INK, w: 3, alpha: k }); line(x, y + 14, x, y + 34, { color: INK, w: 3, alpha: k });
      tx('N', x - 62, y - 6, { size: 46, font: HAND, color: INK, weight: 700, alpha: k });
    });
    const [vx, vy] = marks[0], kx = ramp(t, 23, 23.5), kv = ramp(t, 24, 25.3);
    if (kx > 0) { line(vx - 86, vy - 34, vx - 86 + 50 * kx, vy - 34 + 52 * kx, { color: RED, w: 6 }); line(vx - 36, vy - 34, vx - 36 - 50 * kx, vy - 34 + 52 * kx, { color: RED, w: 6 }); }
    if (kv > 0) { ctx.save(); ctx.beginPath(); ctx.rect(vx - 70, vy - 170, 330 * kv, 120); ctx.clip(); tx('VAR!', vx - 60, vy - 100, { size: 92, font: HAND, color: RED, weight: 700, align: 'left' }); ctx.restore(); }
    tx('Plate H335H. Hubble marked novae with an N, then crossed one out.', 960, 975, { size: 36, color: DIM, weight: 500 });
    ctx.restore();
  }
  if (C > 0) {
    ctx.save(); ctx.globalAlpha = C;
    heading('The same star, night after night');
    const x0 = 300, x1 = 1620, y0 = 300, y1 = 760, P = 31.4, X = d => x0 + d / 80 * (x1 - x0), Y = c => y1 - 40 - c * (y1 - y0 - 90);
    line(x0, y0, x0, y1, { color: DIM, w: 3 }); line(x0, y1, x1, y1, { color: DIM, w: 3 });
    tx('days', (x0 + x1) / 2, y1 + 50, { size: 30, color: DIM }); ctx.save(); ctx.translate(x0 - 50, (y0 + y1) / 2); ctx.rotate(-Math.PI / 2); tx('brightness', 0, 0, { size: 30, color: DIM }); ctx.restore();
    const kp = ramp(t, 32, 35.5), kl = er(t, 34.5, 36.5);
    ctx.save(); ctx.strokeStyle = rgba(cA, 0.7); ctx.lineWidth = 4; ctx.beginPath();
    for (let d = 0; d <= 80 * kl; d += 0.25) { const px = X(d), py = Y(ceph((d - 6) / P)); if (d === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
    ctx.stroke(); ctx.restore();
    lcPts.forEach((p, i) => { if (i / lcPts.length < kp) circ(X(p.d), Y(ceph((p.d - 6) / P) + p.e), 8, { fill: CYAN }); });
    const kb = er(t, 36.5, 37.3), pa = X(6 + 0.26 * P), pb = X(6 + 1.26 * P);
    line(pa, y0 - 10, pb, y0 - 10, { color: INK, w: 3, alpha: kb }); line(pa, y0 - 24, pa, y0 + 4, { color: INK, w: 3, alpha: kb }); line(pb, y0 - 24, pb, y0 + 4, { color: INK, w: 3, alpha: kb });
    tx('one pulse: 31.4 days', (pa + pb) / 2, y0 - 50, { size: 44, color: AMBER, weight: 800, alpha: kb });
    tx('It is a Cepheid.', 960, 900, { size: 60, weight: 800, alpha: kb });
    ctx.restore();
  }
  if (D > 0) {
    plChart(330, 210, 640, 560, { a: D, pts: 1, ln: 1, look: ramp(t, 40.5, 43), fs: 24, title: 'Look it up on Leavitt\u2019s chart' });
    const L = (s, y, o) => tx(s, 1090, y, Object.assign({ size: 40, align: 'left', weight: 600 }, o));
    const k1 = D * er(t, 42.5, 43.3), k2 = D * er(t, 44, 44.8), k3 = D * er(t, 45.8, 46.6);
    L('True brightness:', 300, { alpha: k1, color: DIM }); L('about 10,000 Suns', 356, { alpha: k1, size: 54, color: AMBER, weight: 800 });
    L('How it looks from Earth:', 480, { alpha: k2, color: DIM }); L('100,000× too faint', 536, { alpha: k2, size: 54, color: CYAN, weight: 800 }); L('to see without a telescope', 594, { alpha: k2, size: 36 });
    L('It is not in our galaxy.', 730, { alpha: k3, size: 52, weight: 800 }); L('It is not close to in our galaxy.', 800, { alpha: k3 * er(t, 46.6, 47.2), size: 40, color: AMBER });
  }
}

function s11(t) {
  stars(t, 0.45);
  const x0 = 260, full = 1400;
  const k1 = er(t, 1, 3), k2 = er(t, 9, 12);
  tx('Hubble\u2019s first estimate (1925)', x0, 150, { size: 36, color: DIM, align: 'left', alpha: ramp(t, 0.5, 1.2) });
  rrect(x0, 180, Math.max(1, full * 0.36 * k1), 44, 8, { fill: CYAN, alpha: ramp(t, 0.8, 1.2) });
  tx('about 900,000 light-years', x0 + full * 0.36 * k1 + 24, 202, { size: 40, color: CYAN, align: 'left', alpha: k1 });
  tx('After the calibration was fixed', x0, 320, { size: 36, color: DIM, align: 'left', alpha: ramp(t, 8.2, 9) });
  rrect(x0, 350, Math.max(1, full * k2), 44, 8, { fill: AMBER, alpha: ramp(t, 8.6, 9) });
  tx('2,500,000 light-years', x0 + full, 432, { size: 52, color: AMBER, align: 'right', weight: 800, alpha: er(t, 11.5, 12.5) });
  tx('Notice which way the fix went.', x0, 432, { size: 40, align: 'left', alpha: er(t, 13, 14) });
  // to-scale strip
  const s = er(t, 17, 18.5), y = 680;
  if (s > 0) {
    ctx.save(); ctx.globalAlpha = s;
    drawGalaxy(MW, x0, y, 28, 1, 0.3, 0.6); tx('Milky Way', x0, y + 70, { size: 30, color: DIM });
    andromeda(x0 + full, y, 44); tx('Andromeda', x0 + full, y + 70, { size: 30, color: DIM });
    line(x0 + 40, y, x0 + full - 56, y, { color: 'rgba(255,255,255,0.25)', w: 2, dash: [4, 10] });
    tx('to scale: 25 Milky Ways end to end', x0 + full / 2, y + 70, { size: 28, color: DIM, italic: true, weight: 400 });
    const kp = ramp(t, 19, 27.5), px = x0 + full - 50 - (full - 90) * kp;
    if (kp > 0 && kp < 1) { glow(px, y, 26, cA, 1); circ(px, y, 5, { fill: '#fff' }); line(px + 8, y, Math.min(px + 90, x0 + full - 50), y, { color: rgba(cA, 0.5), w: 3 }); }
    tx(fmt(2500000 * kp) + ' years in transit', x0 + full / 2, y - 80, { size: 50, color: INK, weight: 700, alpha: ramp(t, 19, 19.6) });
    ctx.restore();
  }
  tx('About 15 million trillion miles.', 960, 880, { size: 48, alpha: er(t, 22, 23) });
  tx('The light arriving tonight left before our species existed.', 960, 975, { size: 48, color: AMBER, weight: 700, alpha: er(t, 28, 29) });
}

const cephDots = (() => { const r = rng(41); return Array.from({ length: 420 }, () => { const a = r() * 6.283, q = Math.sqrt(r()) * 0.85; return { x: q * Math.cos(a), y: q * Math.sin(a) }; }); })();
function s12(t) {
  const A = win(t, 0, 9.3), B = win(t, 9.3, 28.3), C = er(t, 28.3, 29.5);
  if (A > 0) {
    ctx.save(); ctx.globalAlpha = A; stars(t, 0.6 * A);
    heading('Not one star. Not one astronomer.');
    andromeda(960, 540, 600);
    const k = ramp(t, 1.5, 7), n = Math.floor(k * cephDots.length);
    ctx.save(); ctx.translate(960, 540); ctx.rotate(-0.55); ctx.scale(1, 0.33);
    for (let i = 0; i < n; i++) { ctx.fillStyle = AMBER; ctx.beginPath(); ctx.ellipse(cephDots[i].x * 600, cephDots[i].y * 600, 4, 12, 0, 0, 7); ctx.fill(); }
    ctx.restore();
    tx(k < 1 ? fmt(k * 2000) + ' Cepheids found in Andromeda' : 'Over 2,000 Cepheids found in Andromeda', 960, 960, { size: 54, color: AMBER, weight: 700, alpha: ramp(t, 1.5, 2.2) });
    ctx.restore();
  }
  if (B > 0) {
    ctx.save(); ctx.globalAlpha = B;
    heading('Distance to Andromeda, by independent methods');
    const x0 = 560, u = 400, X = v => x0 + v * u, yA = 820;
    rrect(X(2.4), 220, u * 0.24, yA - 220, 0, { fill: 'rgba(255,200,87,0.10)', alpha: er(t, 18, 19) });
    line(x0, yA, X(3) + 20, yA, { color: DIM, w: 3 });
    for (let v = 0; v <= 3; v += 0.5) { line(X(v), yA, X(v), yA + 12, { color: DIM, w: 2 }); tx(v.toFixed(1), X(v), yA + 42, { size: 28, color: DIM, weight: 500 }); }
    tx('million light-years', X(1.5), yA + 96, { size: 32, color: INK });
    const rows = [['Cepheid variable stars', 2.48, 0.04, 320, 11], ['Red giant stars (brightest tip)', 2.56, 0.08, 470, 14], ['Eclipsing binary stars', 2.52, 0.14, 620, 17]];
    for (const [name, v, e, y, t0] of rows) {
      const k = er(t, t0, t0 + 1);
      tx(name, x0 - 30, y, { size: 34, align: 'right', alpha: k });
      line(x0, y, X(3), y, { color: 'rgba(255,255,255,0.08)', w: 1 });
      line(X(v - e), y, X(v + e), y, { color: CYAN, w: 4, alpha: k }); line(X(v - e), y - 14, X(v - e), y + 14, { color: CYAN, w: 4, alpha: k }); line(X(v + e), y - 14, X(v + e), y + 14, { color: CYAN, w: 4, alpha: k });
      circ(X(v), y, 12, { fill: CYAN, alpha: k });
      tx(v.toFixed(2), X(v + e) + 24, y, { size: 34, color: CYAN, align: 'left', alpha: k });
    }
    const kr = er(t, 21.5, 22.5);
    line(X(0.006), 230, X(0.006), yA, { color: RED, w: 5, alpha: kr });
    arrow(X(0.006) + 150, 722, X(0.006) + 10, 700, { color: RED, w: 3, alpha: kr });
    tx('6,000 light-years: as far as light gets in a 6,000-year-old universe', X(0.006) + 166, 726, { size: 32, color: RED, align: 'left', weight: 700, alpha: kr });
    ctx.restore();
  }
  if (C > 0) {
    ctx.save(); ctx.globalAlpha = C; stars(t, 0.5 * C);
    heading('Supernova 1987A: distance by plain geometry');
    const cx = 520, cy = 560, k = ramp(t, 30.5, 34.5), boom = ramp(t, 30, 30.6), lit = er(t, 34.3, 35.3);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.25);
    ctx.strokeStyle = lit > 0 ? rgba(cA, 0.35 + 0.65 * lit) : 'rgba(255,255,255,0.25)'; ctx.lineWidth = 6 + 8 * lit;
    ctx.beginPath(); ctx.ellipse(0, 0, 300, 120, 0, 0, 7); ctx.stroke();
    if (k > 0 && k < 1) { ctx.strokeStyle = rgba(cW, 0.6 * (1 - k * 0.5)); ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, 0, 300 * k, 120 * k, 0, 0, 7); ctx.stroke(); }
    ctx.restore();
    star(cx, cy, 6 + 10 * boom * Math.max(0.35, 1 - ramp(t, 31, 36)), boom > 0 ? cA : cW, 1);
    tx('a ring of gas around the star', cx, cy + 220, { size: 30, color: DIM, weight: 500 });
    tx(k < 1 ? 'light from the blast: day ' + fmt(k * 240) : 'ring lights up about 8 months later', cx, cy - 220, { size: 34, color: AMBER, alpha: ramp(t, 30.5, 31) });
    const L = (s, y, o) => tx(s, 1000, y, Object.assign({ size: 40, align: 'left', weight: 600 }, o));
    const k1 = er(t, 34.5, 35.5), k2 = er(t, 36.5, 37.5), k3 = er(t, 38.5, 39.5), k4 = er(t, 40.5, 41.3);
    L('So the ring\u2019s real radius is', 330, { alpha: k1, color: DIM }); L('about 0.66 light-years.', 384, { alpha: k1 });
    L('From here, that radius spans', 490, { alpha: k2, color: DIM }); L('0.8 arcseconds.', 544, { alpha: k2 });
    L('168,000 light-years', 690, { alpha: k3, size: 76, color: AMBER, weight: 800 });
    L('A triangle again. No candles needed.', 790, { alpha: k4, size: 36 });
    ctx.restore();
  }
}

function s13(t) {
  const A = win(t, 0.3, 11.3), B = win(t, 11.3, 19.3), C = er(t, 19.3, 20.3);
  if (A > 0) {
    ctx.save(); ctx.globalAlpha = A;
    const x0 = 260, full = 1400;
    tx('Age of a young-earth universe', x0, 210, { size: 38, color: DIM, align: 'left' });
    rrect(x0, 245, 3.4, 50, 0, { fill: RED }); tx('6,000 years', x0 + 30, 270, { size: 44, color: RED, align: 'left', weight: 700 });
    arrow(x0 + 150, 370, x0 + 6, 306, { color: RED, w: 2, alpha: er(t, 2, 3), head: 12 }); tx('(the bar is that sliver on the left)', x0 + 166, 376, { size: 28, color: RED, align: 'left', italic: true, weight: 400, alpha: er(t, 2, 3) });
    const k = er(t, 3.5, 6);
    tx('Time Andromeda\u2019s light needed', x0, 490, { size: 38, color: DIM, align: 'left', alpha: ramp(t, 3, 3.6) });
    rrect(x0, 525, Math.max(1, full * k), 50, 8, { fill: AMBER, alpha: ramp(t, 3.3, 3.6) }); tx('2,500,000 years', x0 + full, 620, { size: 44, color: AMBER, align: 'right', weight: 700, alpha: k });
    tx('Off by a factor of 400.', 960, 840, { size: 96, weight: 800, alpha: er(t, 6.5, 7.5) });
    ctx.restore();
  }
  if (B > 0) {
    ctx.save(); ctx.globalAlpha = B;
    line(700, 560, 700, 900, { color: '#8a90a0', w: 16 }); line(1220, 560, 1220, 900, { color: '#8a90a0', w: 16 });
    rrect(460, 250, 1000, 340, 28, { fill: '#1d7a45' }); rrect(476, 266, 968, 308, 20, { stroke: '#fff', lw: 6 });
    tx('NEW YORK CITY', 960, 330, { size: 40, color: '#fff', weight: 600 });
    tx('Los Angeles', 540, 470, { size: 100, color: '#fff', align: 'left', weight: 700 });
    tx('6', 1380, 470, { size: 130, color: '#fff', align: 'right', weight: 700 });
    tx('Same size of mistake: New York to Los Angeles, six miles.', 960, 990, { size: 44 });
    ctx.restore();
  }
  if (C > 0) {
    ctx.save(); ctx.globalAlpha = C;
    heading('Older than a 6,000-year-old universe', 1, 130);
    const rows = [['The light from Andromeda', '2,500,000 years'], ['The light from Supernova 1987A', '168,000 years'], ['Dogs', '15,000+ years'], ['Beer', 'about 13,000 years'], ['The temple at G\u00f6bekli Tepe', 'about 11,000 years']];
    rows.forEach(([a, b], i) => {
      const k = er(t, 20.5 + i * 2, 21.3 + i * 2), y = 290 + i * 120;
      rrect(330, y - 46, 1260, 92, 14, { fill: 'rgba(255,255,255,0.05)', alpha: k });
      tx('✓', 380, y + 2, { size: 50, color: GREEN, weight: 800, alpha: k });
      tx(a, 440, y, { size: 44, align: 'left', alpha: k }); tx(b, 1550, y, { size: 44, color: AMBER, align: 'right', weight: 700, alpha: k });
    });
    tx('On that timeline, people were brewing beer before the universe began.', 960, 960, { size: 38, color: DIM, italic: true, weight: 500, alpha: er(t, 31, 32) });
    ctx.restore();
  }
}

const HATCH = [
  ['“Light used to travel faster.”', ['At least 400 times faster, just to cover Andromeda.', 'E = mc²: crank up c, and every nuclear reaction cranks up with it.', 'Sunbathing in Eden would have been brief.'], 'TOO HOT'],
  ['“The light was created already on its way.”', ['Then Supernova 1987A is footage of an explosion that never happened,', 'from a star that never existed.', 'That is not a young universe. That is a forged one.'], 'COSMIC DEEPFAKE'],
  ['“The astronomers are all just wrong.”', ['All in the same direction.', 'All by the same amount.', 'With different methods. For a hundred years.'], 'SOME COINCIDENCE']
];
function s14(t) {
  const span = 16.5;
  HATCH.forEach(([claim, lines, st], i) => {
    const t0 = 0.3 + i * span, a = win(t, t0, t0 + span, 0.5); if (a <= 0) return;
    ctx.save(); ctx.globalAlpha = a;
    tx('ESCAPE HATCH #' + (i + 1), 960, 150, { size: 40, color: DIM, weight: 800 });
    line(760, 190, 1160, 190, { color: DIM, w: 2 });
    tx(claim, 960, 320, { size: 76, font: SERIF, italic: true, weight: 400 });
    lines.forEach((s, j) => tx(s, 960, 500 + j * 80, { size: 44, weight: 500, color: j === 2 ? AMBER : INK, alpha: er(t, t0 + 4 + j * 2.6, t0 + 4.8 + j * 2.6) }));
    stamp(st, 960, 880, ramp(t, t0 + 12.2, t0 + 12.6));
    ctx.restore();
  });
}

function s15(t) {
  stars(t, 0.7);
  tx('Nobody asked you to take this on faith.', 960, 540, { size: 78, font: SERIF, weight: 700, alpha: win(t, 0.5, 8) });
  const B = win(t, 8, 20.5);
  if (B > 0) {
    ctx.save(); ctx.globalAlpha = B;
    const k1 = er(t, 8.5, 9.5), k2 = er(t, 12.5, 13.5);
    ctx.save(); ctx.globalAlpha *= k1; thumb(480, 620, 1); ctx.restore();
    tx('Method 1', 480, 760, { size: 36, color: DIM, alpha: k1 }); tx('a triangle', 480, 830, { size: 64, color: CYAN, weight: 800, alpha: k1 });
    const c = ceph((t - 8) / 2.2);
    glow(1440, 470, 110 + 110 * c, cA, k2 * (0.5 + 0.5 * c)); circ(1440, 470, 20 + 6 * c, { fill: '#fff6dc', alpha: k2 });
    tx('Method 2', 1440, 760, { size: 36, color: DIM, alpha: k2 }); tx('a blinking light', 1440, 830, { size: 64, color: AMBER, weight: 800, alpha: k2 });
    tx('and we measured the universe.', 960, 980, { size: 50, alpha: er(t, 16, 17) });
    ctx.restore();
  }
  const C = win(t, 20.5, 31.5);
  if (C > 0) {
    ctx.save(); ctx.globalAlpha = C;
    andromeda(1380, 330, 330);
    const k = ramp(t, 21.5, 27), px = lerp(1180, 420, k), py = lerp(430, 760, k);
    eyeSide(360, 790, 1.5);
    if (k < 1) { glow(px, py, 30, cA, 1); circ(px, py, 6, { fill: '#fff' }); line(px + 12, py - 5, px + 110, py - 48, { color: rgba(cA, 0.5), w: 3 }); }
    tx('2,500,000 years in transit', 1240, 700, { size: 60, color: AMBER, weight: 800 });
    tx('The least we can do is admit it made the trip.', 1180, 880, { size: 46, alpha: er(t, 26.5, 27.5) });
    ctx.restore();
  }
  const D = er(t, 31.8, 33);
  if (D > 0) {
    tx('Go outside.', 960, 380, { size: 130, weight: 800, alpha: D });
    tx('On a dark night you can see Andromeda with your own eyes.', 960, 540, { size: 50, color: AMBER, alpha: D * er(t, 33.5, 34.5) });
    tx('daverosenman.com', 960, 800, { size: 40, color: DIM, weight: 500, alpha: D * er(t, 35.5, 36.5) });
  }
}

// dur: seconds on screen. say: the narration for that scene.
const SCENES = [
  { id: 'Cold open', dur: 34, draw: s1, say: 'Look up at night and pick a star. How far away is it? Nobody has ever been there. Nobody has stretched a tape measure across the galaxy. And yet astronomers will tell you the distance, with error bars, and a straight face. Today: two of the methods they use, why you should believe them, and why this is awkward news for anyone who thinks the universe is six thousand years old.' },
  { id: 'Your thumb', dur: 31, draw: s2, say: 'Hold your thumb out at arm\u2019s length. Close one eye. Now switch eyes. Your thumb jumps against the background. That jump is called parallax. Bring your thumb closer, and it jumps more. Move it farther away, and it jumps less. Your brain uses this trick all day long. The size of the jump tells you how far away the thing is.' },
  { id: 'Earth\u2019s orbit as two eyes', dur: 36, draw: s3, say: 'Stars are much too far for two eyes six centimeters apart. So we use a bigger pair of eyes. Take a picture of a star in January. Wait six months, until the Earth is on the other side of the Sun, three hundred million kilometers away, and take another. A nearby star shifts against the distant stars behind it. Measure that tiny angle, and the rest is high school trigonometry. One triangle. No assumptions about how stars work at all.' },
  { id: 'How small the angle is', dur: 35, draw: s4, say: 'The catch is that the angle is absurdly small. The nearest star, Proxima Centauri, shifts by about three quarters of one arcsecond. An arcsecond is one thirty-six-hundredth of a degree: a quarter, seen from five kilometers away. That is why nobody pulled this off until 1838, when Friedrich Bessel measured a star called 61 Cygni and got about ten light-years. Sixty trillion miles. By triangle.' },
  { id: 'The limits of parallax', dur: 37, draw: s5, say: 'And here is the limit. The farther the star, the smaller the wobble, until it drowns in the blur. From the ground, looking through our shaky atmosphere, parallax runs out after a few hundred light-years. So we went to space. The Hipparcos satellite pushed that to around a thousand. Then came Gaia, which measured angles as small as a human hair seen from a thousand kilometers away, and mapped nearly two billion stars, well past ten thousand light-years.' },
  { id: 'The 6,000 light-year bubble', dur: 29, draw: s6, say: 'Quick pause. Notice that we have already measured stars more than six thousand light-years away, using nothing but triangles. If the universe were six thousand years old, light from those stars would still be on its way. We would see a little bubble of stars, and then darkness. Instead we see all of this. Hold that thought.' },
  { id: 'Parallax runs out: standard candles', dur: 43, draw: s7, say: 'But even Gaia cannot reach another galaxy. For the Andromeda galaxy, the parallax would be about one millionth of an arcsecond, far too small to measure. Triangles have left the building. We need a second method. We need something whose true brightness we already know: a standard candle. Because light spreads out. Twice as far away, four times dimmer. Always. So if you know how bright a light really is, and you measure how dim it looks, you know how far away it is.' },
  { id: 'Henrietta Leavitt and the Cepheids', dur: 37, draw: s8, say: 'Enter Henrietta Swan Leavitt. In the early nineteen hundreds, at Harvard, she was paid about thirty cents an hour to study photographic plates of stars. She tracked a kind of star called a Cepheid variable, which brightens and dims on a steady rhythm. And she found the pattern: the slower the pulse, the brighter the star truly is. Time the pulse, and the star tells you its own wattage. It is a light bulb with the label still on.' },
  { id: 'Method 1 calibrates method 2', dur: 16, draw: s9, say: 'And how do we know the label is right? Because some Cepheids are close enough for parallax. Method one calibrates method two. The triangle hands the baton to the candle.' },
  { id: 'Hubble, 1923', dur: 48, draw: s10, say: 'October, 1923. Edwin Hubble is photographing the Andromeda nebula with the largest telescope on Earth. Back then, plenty of astronomers thought Andromeda was a small cloud inside our own Milky Way. Hubble marks what he thinks is a nova with the letter N. Then he checks older plates, sees that the star is pulsing, crosses out the N, and writes: VAR, exclamation point. A Cepheid. Its period is thirty-one days. Look that up on Leavitt\u2019s chart, compare it to how faint the star appears, and Andromeda is not in our galaxy. It is not close to in our galaxy.' },
  { id: 'Two and a half million light-years', dur: 35, draw: s11, say: 'Hubble\u2019s first number was about nine hundred thousand light-years. Later astronomers found that his calibration was off, and fixed it. Notice which way the fix went. The modern figure is two and a half million light-years. About fifteen million trillion miles. The light hitting your eye from Andromeda tonight left before our species existed.' },
  { id: 'Overwhelming evidence', dur: 43, draw: s12, say: 'And this does not rest on one star, or one astronomer. We have found thousands of Cepheids in Andromeda. Completely different methods, using different physics, agree: red giant stars that max out at a known brightness, and pairs of stars that eclipse each other. They all land on the same answer. And in 1987 we watched a star explode in a neighboring galaxy, then measured its distance using a glowing ring and plain geometry. One hundred sixty-eight thousand light-years.' },
  { id: 'Off by a factor of 400', dur: 37, draw: s13, say: 'So. Young earth creationism says the universe is about six thousand years old. Andromeda\u2019s light needed two and a half million. That is not a rounding error. That is being off by a factor of four hundred. It is like saying the drive from New York to Los Angeles is six miles. On that timeline, people were brewing beer and petting dogs thousands of years before the universe began.' },
  { id: 'The escape hatches', dur: 50, draw: s14, say: 'The replies are creative. One: light used to travel faster. But E equals m c squared. Crank up the speed of light and you crank up every nuclear reaction with it. Sunbathing in Eden would have been brief. Two: the light was created already on its way. Which means the supernova we watched in 1987 never happened. It is footage of a star that never existed, exploding. At that point the universe is not young. It is lying to you. Three: the astronomers are all just wrong. All in the same direction, by the same amount, with different methods, for a hundred years. That would be the greatest coincidence in the history of science.' },
  { id: 'Close', dur: 41, draw: s15, say: 'Here is what I love about this. Nobody asked you to take it on faith. Hold out your thumb: that is method one. Watch a star blink and time it with a clock: that is method two. A triangle and a blinking light, and we measured the universe. The light from Andromeda traveled for two and a half million years to reach your eye. The least we can do is admit it made the trip. Go outside. On a dark night, you can see it for yourself.' }
];
// timing.js (from narrate.ps1) stretches each scene to fit its narration; the scene's own
// animation cues keep their place by running on a scaled clock.
const TIMING = window.TIMING || [];
SCENES.forEach((s, i) => { s.design = s.dur; if (TIMING[i]) s.dur = TIMING[i]; });
let acc = 0;
for (const s of SCENES) { s.start = acc; acc += s.dur; }
const TOTAL = acc;

function sceneAt(T) { for (let i = SCENES.length - 1; i >= 0; i--) if (T >= SCENES[i].start) return SCENES[i]; return SCENES[0]; }
function render(T) {
  T = clamp(T, 0, TOTAL - 1e-6);
  const s = sceneAt(T), t = T - s.start;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
  ctx.save(); s.draw(t * s.design / s.dur, s.design); ctx.restore();
  const f = Math.min(ramp(t, 0, 0.45), 1 - ramp(t, s.dur - 0.45, s.dur));
  if (f < 1) { ctx.globalAlpha = 1 - f; ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
}
const clock = T => { const m = Math.floor(T / 60), s = Math.floor(T % 60); return m + ':' + String(s).padStart(2, '0'); };
function scriptMarkdown() {
  const words = SCENES.reduce((n, s) => n + s.say.split(/\s+/).length, 0);
  let md = '# How Far Are the Stars? Narration script\n\n' +
    `Video length ${clock(TOTAL)}. About ${words} words. Each scene fades in and out, so start speaking about half a second after the time shown and finish a second or two before the next one. This file is written from \`video.js\` (the \`say\` text of each scene); edit it there.\n\n`;
  SCENES.forEach((s, i) => { md += `## ${i + 1}. ${s.id}  (${clock(s.start)} to ${clock(s.start + s.dur)}, ${s.dur} s)\n\n${s.say}\n\n`; });
  return md;
}

// ---------- page wiring ----------
window.addEventListener('DOMContentLoaded', async () => {
  const cv = document.getElementById('c'); cv.width = W; cv.height = H; ctx = cv.getContext('2d');
  try { await Promise.all([document.fonts.load('700 40px "Segoe Print"'), document.fonts.load('600 40px "Segoe UI"')]); } catch (e) { }
  MW = makeGalaxy(7); M31 = makeGalaxy(21);
  const bar = document.getElementById('bar'), btn = document.getElementById('play'), lab = document.getElementById('time'), say = document.getElementById('say'), ttl = document.getElementById('scene');
  let T = 0, playing = false, last = 0;
  bar.max = TOTAL; bar.step = 1 / FPS;
  function show() {
    render(T); bar.value = T; lab.textContent = clock(T) + ' / ' + clock(TOTAL);
    const s = sceneAt(T); ttl.textContent = (SCENES.indexOf(s) + 1) + '. ' + s.id; say.textContent = s.say;
  }
  function tick(now) { if (!playing) return; T += (now - last) / 1000; last = now; if (T >= TOTAL) { T = TOTAL - 0.001; playing = false; btn.textContent = 'Play'; } show(); if (playing) requestAnimationFrame(tick); }
  btn.onclick = () => { playing = !playing; btn.textContent = playing ? 'Pause' : 'Play'; if (playing) { if (T >= TOTAL - 0.01) T = 0; last = performance.now(); requestAnimationFrame(tick); } };
  bar.oninput = () => { T = +bar.value; show(); };
  window.seek = x => { T = x; show(); return clock(T); };
  window.renderState = { done: 0, total: Math.round(TOTAL * FPS), running: false, error: null };
  // Posts every frame to serve.ps1 as a JPEG; ffmpeg joins them afterwards.
  window.renderAll = async (from = 0, to = Math.round(TOTAL * FPS)) => {
    const st = window.renderState; st.running = true; st.error = null; playing = false;
    try {
      for (let n = from; n < to; n++) {
        render(n / FPS);
        const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.94));
        const rs = await fetch('/frame?n=' + n, { method: 'POST', body: blob });
        if (!rs.ok) throw new Error('frame ' + n + ': HTTP ' + rs.status);
        st.done = n + 1;
      }
    } catch (e) { st.error = String(e); }
    st.running = false;
  };
  window.saveScript = () => fetch('/script', { method: 'POST', body: scriptMarkdown() }).then(r => r.status);
  show();
  // index.html?thumb=1 draws the YouTube thumbnail and posts it as frame 999999.
  window.renderThumb = async () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
    stars(0, 1);
    glow(1500, 680, 800, cB, 0.25);
    andromeda(1500, 690, 720);
    const sh = ctx.createLinearGradient(0, 0, 1300, 0);
    sh.addColorStop(0, 'rgba(4,7,18,0.92)'); sh.addColorStop(0.5, 'rgba(4,7,18,0.4)'); sh.addColorStop(1, 'rgba(4,7,18,0)');
    ctx.fillStyle = sh; ctx.fillRect(0, 0, 1300, H);
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 28; ctx.shadowOffsetY = 6;
    tx('HOW DO WE KNOW?', 80, 170, { size: 128, weight: 800, align: 'left' });
    tx('2.5 MILLION', 70, 430, { size: 250, weight: 800, color: AMBER, align: 'left' });
    tx('LIGHT-YEARS', 78, 660, { size: 170, weight: 800, color: AMBER, align: 'left' });
    ctx.restore();
    stamp('6,000 YEARS? NOPE.', 640, 900, 1, RED, 104);
    const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.96));
    return (await fetch('/frame?n=999999', { method: 'POST', body: blob })).status;
  };
  if (new URLSearchParams(location.search).get('thumb')) { playing = false; window.renderThumb(); return; }
  // index.html?render=N starts rendering at frame N by itself (for headless Chrome).
  const auto = new URLSearchParams(location.search).get('render');
  if (auto !== null) window.renderAll(+auto || 0);
});
