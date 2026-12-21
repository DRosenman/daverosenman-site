'use strict';
// The Universe Would Have to Be Lying. A silent 1920x1080 animation, drawn frame by frame on a canvas.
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
const TITLE = 'The Universe Would Have to Be Lying';
const LEAF = '#63b06f', SAND = '#d9b36c';

function trex(x, y, s, col = LEAF) {   // y is ground level; the animal faces left
  const dark = '#468a55';
  ctx.save(); ctx.translate(x, y - 189 * s); ctx.scale(s, s); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = dark; ctx.lineWidth = 40; ctx.beginPath(); ctx.moveTo(50, 20); ctx.lineTo(40, 105); ctx.stroke();
  ctx.lineWidth = 24; ctx.beginPath(); ctx.moveTo(40, 105); ctx.lineTo(66, 168); ctx.lineTo(20, 176); ctx.stroke();
  ctx.fillStyle = col; ctx.strokeStyle = col;
  ctx.beginPath(); ctx.moveTo(60, -50); ctx.quadraticCurveTo(230, -64, 370, -34); ctx.quadraticCurveTo(220, 22, 60, 52); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0, 118, 66, -0.18, 0, 7); ctx.fill();
  ctx.lineWidth = 74; ctx.beginPath(); ctx.moveTo(-70, -25); ctx.lineTo(-128, -108); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(-300, -176, 200, 78, [34, 28, 10, 26]); ctx.fill();
  ctx.save(); ctx.translate(-122, -98); ctx.rotate(-0.2); ctx.beginPath(); ctx.roundRect(-158, 0, 158, 28, 12); ctx.fill(); ctx.restore();
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 8; i++) { const tx0 = -288 + i * 17; ctx.beginPath(); ctx.moveTo(tx0, -99); ctx.lineTo(tx0 + 13, -99); ctx.lineTo(tx0 + 6.5, -80); ctx.fill(); }
  ctx.beginPath(); ctx.arc(-168, -146, 10, 0, 7); ctx.fill(); ctx.fillStyle = '#101010'; ctx.beginPath(); ctx.arc(-171, -146, 4.5, 0, 7); ctx.fill();
  ctx.strokeStyle = dark; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(-86, 14); ctx.lineTo(-120, 40); ctx.lineTo(-138, 28); ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = 46; ctx.beginPath(); ctx.moveTo(4, 25); ctx.lineTo(-16, 105); ctx.stroke();
  ctx.lineWidth = 26; ctx.beginPath(); ctx.moveTo(-16, 105); ctx.lineTo(14, 168); ctx.lineTo(-40, 176); ctx.stroke();
  ctx.restore();
}
function person(x, y, s, col = INK, wave = 0) {   // y is ground level
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, -152, 19, 0, 7); ctx.fill();
  const seg = (a, b, c, d) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); };
  seg(0, -130, 0, -60); seg(0, -60, -22, 0); seg(0, -60, 22, 0); seg(0, -116, 30, -84);
  seg(0, -116, -30 - 6 * Math.sin(wave), -150 + 8 * Math.cos(wave));
  ctx.restore();
}
function card(x, y, w, h, color, a) { rrect(x, y, w, h, 20, { fill: 'rgba(255,255,255,0.05)', stroke: color, lw: 4, alpha: a }); }
const MWG = { cx: 620, cy: 570, R: 410, sx: 620, sy: 783 };

function s1(t) {
  const A = win(t, 0.3, 19.3), B = er(t, 19.6, 21);
  if (A > 0) {
    ctx.save(); ctx.globalAlpha = A;
    const cx = 250, cy = 170, cw = 640, chh = 700;
    rrect(cx, cy, cw, chh, 16, { fill: '#f3efe3' });
    ctx.save(); ctx.beginPath(); ctx.roundRect(cx, cy, cw, 150, [16, 16, 0, 0]); ctx.fillStyle = '#b3261e'; ctx.fill(); ctx.restore();
    tx('OCTOBER', cx + cw / 2, cy + 56, { size: 64, color: '#fff', weight: 800 });
    tx('4004 BC', cx + cw / 2, cy + 116, { size: 40, color: '#ffe1dd', weight: 600 });
    'SMTWTFS'.split('').forEach((d, i) => tx(d, cx + 62 + i * 86, cy + 200, { size: 30, color: '#7a7466', weight: 700 }));
    for (let d = 1; d <= 31; d++) {
      const k = d + 5, col = k % 7, row = Math.floor(k / 7);   // 1 October falls on a Saturday
      tx(String(d), cx + 62 + col * 86, cy + 270 + row * 80, { size: 38, color: '#2a2a33', weight: 600 });
    }
    const k = ramp(t, 4.5, 5.3), dx = cx + 62, dy = cy + 270 + 4 * 80;
    if (k > 0) { ctx.save(); ctx.strokeStyle = '#b3261e'; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(dx, dy, 44, 36, -0.1, -1.5, -1.5 + 6.5 * k); ctx.stroke(); ctx.restore(); }
    const h = er(t, 6, 7);
    arrow(cx + cw + 70, dy - 60, dx + 50, dy - 14, { color: RED, w: 4, alpha: h });
    tx('Creation: the evening before', cx + cw + 86, dy - 76, { size: 44, font: HAND, color: RED, align: 'left', weight: 700, alpha: h });
    tx('Archbishop James Ussher, 1650', 1410, 300, { size: 46, alpha: er(t, 2, 3) });
    tx('worked it out to the day', 1410, 366, { size: 36, color: DIM, weight: 500, alpha: er(t, 2.6, 3.6) });
    tx('Universe age:', 1410, 730, { size: 44, color: DIM, alpha: er(t, 10, 11) });
    tx('about 6,000 years', 1410, 810, { size: 80, color: AMBER, weight: 800, alpha: er(t, 10, 11) });
    tx('Let\u2019s take that seriously.', 1410, 920, { size: 48, alpha: er(t, 13.5, 14.5) });
    ctx.restore();
  }
  if (B > 0) {
    stars(t, 0.7 * B);
    tx('THE UNIVERSE WOULD', 960, 380, { size: 132, weight: 800, alpha: B });
    tx('HAVE TO BE LYING', 960, 530, { size: 132, weight: 800, color: AMBER, alpha: B });
    tx('A field guide to the 6,000-year-old cosmos', 960, 690, { size: 52, color: DIM, italic: true, weight: 400, alpha: er(t, 22, 23) });
  }
}

const farGal = (() => { const r = rng(77); return Array.from({ length: 46 }, () => ({ x: 1180 + r() * 680, y: 560 + r() * 460, R: 14 + r() * 30, rot: r() * 3, sq: 0.25 + r() * 0.7, d: r() })); })();
function s2(t) {
  heading('PROBLEM 1: THE SKY', ramp(t, 0.3, 1.2), 70);
  drawGalaxy(MW, MWG.cx, MWG.cy, MWG.R, ramp(t, 0.5, 1.8), 0.3);
  const dark = er(t, 6, 8);
  if (dark > 0) {
    ctx.save(); ctx.globalAlpha = dark * 0.94; ctx.fillStyle = BG;
    ctx.beginPath(); ctx.rect(190, 130, 860, 950); ctx.arc(MWG.sx, MWG.sy, 49, 0, Math.PI * 2, true); ctx.fill('evenodd'); ctx.restore();
  }
  const ra = er(t, 3, 4);
  circ(MWG.sx, MWG.sy, 49, { stroke: RED, w: 4, alpha: ra }); circ(MWG.sx, MWG.sy, 5, { fill: '#fff', alpha: ra });
  tx('6,000 light-years', MWG.sx, MWG.sy + 80, { size: 30, color: RED, weight: 700, alpha: ra });
  tx('us', MWG.sx + 14, MWG.sy - 16, { size: 24, color: INK, align: 'left', alpha: ra });
  const L = (s, y, o) => tx(s, 1120, y, Object.assign({ size: 42, align: 'left', weight: 600 }, o));
  L('In a 6,000-year-old universe,', 220, { alpha: er(t, 4, 5) }); L('light from beyond this bubble', 274, { alpha: er(t, 4, 5) }); L('has not arrived yet.', 328, { alpha: er(t, 4, 5) });
  L('Not visible:', 420, { alpha: er(t, 10, 11), color: DIM });
  L('99% of our own galaxy', 484, { alpha: er(t, 10, 11), size: 60, color: AMBER, weight: 800 });
  const g = ramp(t, 15, 21);
  farGal.forEach(q => { const k = clamp((g - q.d * 0.8) * 5); drawGalaxy(M31, q.x, q.y, q.R, k * 0.9, q.rot, q.sq); });
  L('\u2026and hundreds of billions of these', 1040, { alpha: er(t, 16, 17), size: 38, color: INK });
}

function s3(t) {
  stars(t, 0.5);
  heading('The fix: the light was created already on its way', ramp(t, 0.3, 1.2), 90);
  const x0 = 220, x1 = 1700, y = 480, a = er(t, 1, 2.5);
  ctx.save(); ctx.globalAlpha = a;
  star(x0, y, 12, cA, 1); tx('a distant star', x0, y + 90, { size: 30, color: DIM });
  tx('created on Day 4', x0, y + 130, { size: 30, color: DIM });
  circ(x1, y, 22, { fill: '#4aa3ff', stroke: '#bfe3ff', w: 3 }); tx('Earth', x1, y + 70, { size: 30, color: DIM });
  ctx.restore();
  const k1 = er(t, 4, 5.5), xr = x0 + 54;
  line(x0 + 16, y, lerp(x0 + 16, xr, k1), y, { color: RED, w: 8, alpha: k1 });
  line(xr, y - 110, xr, y - 14, { color: RED, w: 3, alpha: k1 });
  tx('how far real light gets in 6,000 years', xr - 20, y - 140, { size: 32, color: RED, align: 'left', weight: 700, alpha: k1 });
  const k2 = er(t, 8, 11);
  line(xr + 6, y, lerp(xr + 6, x1 - 30, k2), y, { color: CYAN, w: 6, dash: [22, 14], alpha: ramp(t, 8, 8.4) });
  tx('the rest of the beam: installed in mid-flight', (xr + x1) / 2 + 60, y + 60, { size: 36, color: CYAN, alpha: er(t, 10, 11) });
  tx('But light is not just a glow.', 960, 800, { size: 60, alpha: er(t, 12.5, 13.5) });
  tx('Light carries news.', 960, 900, { size: 72, color: AMBER, weight: 800, alpha: er(t, 15, 16) });
}

const CREDITS = [['SUPERNOVA 1987A', 76, AMBER, 800], ['', 30], ['Starring', 30, DIM, 500], ['a star that never existed', 46, INK, 600], ['', 30],
  ['Explosion', 30, DIM, 500], ['did not occur', 46, INK, 600], ['', 30], ['Distance', 30, DIM, 500], ['168,000 light-years', 46, INK, 600], ['', 30],
  ['Light', 30, DIM, 500], ['pre-installed', 46, INK, 600], ['', 30], ['Also showing', 30, DIM, 500], ['every galaxy collision', 46, INK, 600], ['every pulsar', 46, INK, 600], ['every distant supernova', 46, INK, 600],
  ['', 40], ['Any resemblance to actual events', 34, DIM, 500], ['is entirely intentional.', 34, DIM, 500]];
function s4(t) {
  const A = win(t, 0.3, 19.6), B = er(t, 19.9, 21);
  if (A > 0) {
    ctx.save(); ctx.globalAlpha = A;
    heading('In 1987 we watched a star explode', 1, 90);
    // clapperboard
    const bx = 150, by = 300, snap = t > 3 ? Math.max(0, 0.42 * (1 - ramp(t, 3, 3.25))) : 0.42;
    rrect(bx, by, 620, 430, 12, { fill: '#15161c', stroke: '#e9e9ee', lw: 5 });
    ctx.save(); ctx.translate(bx, by); ctx.rotate(-snap);
    rrect(0, -78, 620, 70, 8, { fill: '#15161c', stroke: '#e9e9ee', lw: 5 });
    ctx.save(); ctx.beginPath(); ctx.rect(4, -74, 612, 62); ctx.clip(); ctx.fillStyle = '#e9e9ee';
    for (let i = -1; i < 8; i++) { ctx.beginPath(); ctx.moveTo(i * 90, -8); ctx.lineTo(i * 90 + 45, -8); ctx.lineTo(i * 90 + 90, -78); ctx.lineTo(i * 90 + 45, -78); ctx.fill(); }
    ctx.restore(); ctx.restore();
    [['PRODUCTION', 'Creation Week'], ['SCENE', 'Supernova 1987A'], ['TAKE', '1'], ['DATE', 'Day 4']].forEach(([a, b], i) => {
      tx(a, bx + 36, by + 70 + i * 96, { size: 24, color: '#9aa0b5', align: 'left', weight: 700 });
      tx(b, bx + 36, by + 110 + i * 96, { size: 46, color: '#fff', align: 'left', font: HAND, weight: 700 });
      if (i < 3) line(bx + 20, by + 142 + i * 96, bx + 600, by + 142 + i * 96, { color: '#3a3d4a', w: 2 });
    });
    // film strip
    const fx = 900, fy = 330, fw = 215, fh = 250;
    rrect(fx - 20, fy - 46, fw * 4 + 70, fh + 92, 8, { fill: '#0d0e13', stroke: '#3a3d4a', lw: 3 });
    for (let i = 0; i < 18; i++) { rrect(fx - 4 + i * 50, fy - 34, 26, 18, 4, { fill: '#2b2e3a' }); rrect(fx - 4 + i * 50, fy + fh + 16, 26, 18, 4, { fill: '#2b2e3a' }); }
    for (let i = 0; i < 4; i++) {
      const k = er(t, 5 + i * 1.6, 5.8 + i * 1.6), x = fx + i * (fw + 10), mx = x + fw / 2, my = fy + fh / 2;
      rrect(x, fy, fw, fh, 6, { fill: '#070a16', alpha: k });
      ctx.save(); ctx.globalAlpha *= k;
      if (i === 0) star(mx, my, 5, cB, 1);
      if (i === 1) { glow(mx, my, 110, cA, 1); circ(mx, my, 18, { fill: '#fff' }); }
      if (i === 2) { glow(mx, my, 60, cA, 0.8); circ(mx, my, 60, { stroke: rgba(cW, 0.5), w: 3 }); circ(mx, my, 6, { fill: '#fff' }); }
      if (i === 3) { ctx.save(); ctx.translate(mx, my); ctx.rotate(-0.25); ctx.strokeStyle = AMBER; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(0, 0, 80, 32, 0, 0, 7); ctx.stroke(); ctx.restore(); circ(mx, my, 5, { fill: '#fff' }); }
      ctx.restore();
    }
    tx('168,000 light-years away', fx + 2 * fw + 15, fy - 86, { size: 40, color: DIM, alpha: er(t, 6, 7) });
    tx('If the light was made in transit, none of this happened.', 960, 990, { size: 50, alpha: er(t, 12, 13) });
    stamp('NEVER HAPPENED', fx + 2 * fw + 15, fy + fh + 215, ramp(t, 14.5, 14.9), RED, 84);
    ctx.restore();
  }
  if (B > 0) {
    ctx.save(); ctx.globalAlpha = B; stars(t, 0.4 * B);
    ctx.beginPath(); ctx.rect(0, 60, W, 960); ctx.clip();
    let y = 1080 - (t - 20) * 118;
    for (const [s, size, color, weight] of CREDITS) { if (s) tx(s, 960, y, { size, color, weight }); y += size * 1.5; }
    ctx.restore();
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, BG); g.addColorStop(0.16, 'rgba(6,10,24,0)'); g.addColorStop(0.84, 'rgba(6,10,24,0)'); g.addColorStop(1, BG);
    ctx.save(); ctx.globalAlpha = B; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
  }
}

function s5(t) {
  const A = win(t, 0.3, 13), B = win(t, 13, 25.5), C = win(t, 25.5, 36.5), D = er(t, 36.8, 38);
  if (A > 0) {
    ctx.save(); ctx.globalAlpha = A;
    ctx.save(); ctx.translate(480, 560); ctx.rotate(-0.05);
    rrect(-230, -330, 460, 660, 10, { fill: '#5a3a22' }); rrect(-204, -304, 408, 608, 4, { stroke: '#d8b25a', lw: 4 });
    tx('OMPHALOS', 0, -150, { size: 64, font: SERIF, color: '#e7c66f', weight: 700 });
    line(-120, -96, 120, -96, { color: '#d8b25a', w: 3 });
    tx('An Attempt to Untie', 0, -40, { size: 30, font: SERIF, color: '#e7c66f', italic: true, weight: 400 });
    tx('the Geological Knot', 0, 2, { size: 30, font: SERIF, color: '#e7c66f', italic: true, weight: 400 });
    tx('Philip Henry Gosse', 0, 190, { size: 34, font: SERIF, color: '#e7c66f', weight: 400 });
    tx('1857', 0, 240, { size: 34, font: SERIF, color: '#e7c66f', weight: 400 });
    ctx.restore();
    const L = (s, y, o) => tx(s, 860, y, Object.assign({ size: 46, align: 'left', weight: 600 }, o));
    L('This idea has a name.', 260, { alpha: er(t, 1, 2) });
    L('omphalos: Greek for \u201cbelly button\u201d', 350, { alpha: er(t, 4, 5), color: DIM, size: 38, weight: 500 });
    L('Adam had a navel,', 520, { alpha: er(t, 7, 8), size: 56 });
    L('from a birth that never happened.', 600, { alpha: er(t, 9, 10), size: 56, color: AMBER, weight: 800 });
    ctx.restore();
  }
  if (B > 0) {
    ctx.save(); ctx.globalAlpha = B;
    heading('The trees of Eden: rings for years that never were');
    const cx = 560, cy = 590;
    circ(cx, cy, 300, { fill: '#6b4a2c' }); circ(cx, cy, 276, { fill: '#c99a5e' });
    for (let i = 1; i <= 11; i++) circ(cx + Math.sin(i * 1.7) * 4, cy + Math.cos(i * 2.3) * 4, i * 24, { stroke: 'rgba(96,62,30,0.75)', w: i % 4 === 0 ? 7 : 3 });
    circ(cx, cy, 6, { fill: '#4a2f16' });
    const notes = [[72, 'a summer that never happened', 330, 14.5], [168, 'a drought that never happened', 480, 16.5], [264, 'a winter that never happened', 630, 18.5]];
    for (const [r, s, y, t0] of notes) { const k = er(t, t0, t0 + 0.8); arrow(1030, y, cx + r * Math.cos((y - 480) / 260), cy + r * Math.sin((y - 480) / 260), { color: INK, w: 3, alpha: k, head: 14 }); tx(s, 1050, y, { size: 42, align: 'left', alpha: k }); }
    tx('Rocks: fossils pre-installed.', 1050, 830, { size: 46, color: AMBER, align: 'left', weight: 700, alpha: er(t, 21, 22) });
    ctx.restore();
  }
  if (C > 0) {
    ctx.save(); ctx.globalAlpha = C;
    tx('His fellow Christians hated it.', 960, 170, { size: 54, weight: 700 });
    card(240, 290, 1440, 520, AMBER, er(t, 27, 28));
    const k = er(t, 27.5, 28.5);
    tx('\u201c', 310, 420, { size: 200, font: SERIF, color: AMBER, alpha: k });
    tx('I cannot \u2026 believe that God has', 960, 420, { size: 54, font: SERIF, italic: true, weight: 400, alpha: k });
    tx('written on the rocks one enormous', 960, 500, { size: 62, font: SERIF, italic: true, weight: 700, color: AMBER, alpha: k });
    tx('and superfluous lie.', 960, 584, { size: 62, font: SERIF, italic: true, weight: 700, color: AMBER, alpha: k });
    tx('The Reverend Charles Kingsley, in a letter to Gosse', 960, 720, { size: 34, color: DIM, weight: 500, alpha: er(t, 30, 31) });
    ctx.restore();
  }
  if (D > 0) {
    tx('By the same logic:', 960, 300, { size: 48, color: DIM, alpha: D });
    tx('the universe was created last Thursday.', 960, 440, { size: 84, weight: 800, alpha: D * er(t, 38.2, 39) });
    tx('Your memory of this morning\u2019s breakfast: pre-installed.', 960, 600, { size: 46, color: AMBER, alpha: D * er(t, 40.5, 41.3) });
  }
}

function s6(t) {
  const A = win(t, 0.3, 12.5), B = er(t, 12.8, 14);
  if (A > 0) {
    ctx.save(); ctx.globalAlpha = A;
    heading('PROBLEM 2: THE DINOSAURS', 1, 70);
    line(120, 860, 1800, 860, { color: '#3d5a3f', w: 6 });
    trex(640, 860, 1.85);
    const k = er(t, 5, 6);
    ctx.save(); ctx.globalAlpha *= k; person(1180, 860, 1.25, INK, t * 6); ctx.restore();
    tx('Hi, neighbor!', 1240, 610, { size: 44, font: HAND, weight: 700, align: 'left', alpha: er(t, 6, 7) });
    tx('DAY 6', 1600, 220, { size: 110, color: AMBER, weight: 800, alpha: er(t, 2.5, 3.5) });
    tx('land animals  ✓', 1600, 320, { size: 40, alpha: er(t, 3.5, 4.5) });
    tx('humans  ✓', 1600, 376, { size: 40, alpha: er(t, 5, 6) });
    tx('T. rex and Adam: same Friday.', 960, 975, { size: 56, weight: 700, alpha: er(t, 8, 9) });
    ctx.restore();
  }
  if (B > 0) {
    ctx.save(); ctx.globalAlpha = B;
    heading('Earth\u2019s whole history, squeezed into one year', 1, 90);
    const x0 = 160, x1 = 1760, y = 330, mw = (x1 - x0) / 12;
    'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').forEach((m, i) => {
      rrect(x0 + i * mw + 3, y, mw - 6, 70, 8, { fill: i % 2 ? 'rgba(98,214,234,0.16)' : 'rgba(98,214,234,0.28)' });
      tx(m, x0 + i * mw + mw / 2, y + 35, { size: 30, color: INK, weight: 600 });
    });
    tx('January 1: the Earth forms', x0, y - 44, { size: 32, color: CYAN, align: 'left', alpha: er(t, 15, 16) });
    // zoom on the last week
    const k = er(t, 17, 18.5), zx0 = 330, zx1 = 1590, zy = 640, dw = (zx1 - zx0) / 7;
    ctx.save(); ctx.globalAlpha *= k;
    ctx.fillStyle = 'rgba(255,200,87,0.10)'; ctx.beginPath(); ctx.moveTo(x1 - mw * 7 / 31, y + 70); ctx.lineTo(x1, y + 70); ctx.lineTo(zx1, zy); ctx.lineTo(zx0, zy); ctx.fill();
    for (let d = 0; d < 7; d++) { rrect(zx0 + d * dw + 3, zy, dw - 6, 90, 8, { fill: 'rgba(255,200,87,0.2)' }); tx('Dec ' + (25 + d), zx0 + d * dw + dw / 2, zy + 45, { size: 32, weight: 600 }); }
    ctx.restore();
    const xd = zx0 + 1.7 * dw, k1 = er(t, 19.5, 20.5), k2 = er(t, 24, 25), k3 = er(t, 28, 29);
    line(xd, zy - 20, xd, zy + 110, { color: LEAF, w: 6, alpha: k1 });
    tx('December 26: the last dinosaurs die', xd, zy + 150, { size: 38, color: LEAF, weight: 700, alpha: k1 });
    line(zx1 - 4, zy - 20, zx1 - 4, zy + 110, { color: RED, w: 6, alpha: k2 });
    tx('December 31, 11:25 pm:', zx1 + 20, zy + 150, { size: 38, color: RED, align: 'right', weight: 700, alpha: k2 });
    tx('the first humans', zx1 + 20, zy + 198, { size: 38, color: RED, align: 'right', weight: 700, alpha: k2 });
    line(xd, zy + 250, zx1 - 4, zy + 250, { color: INK, w: 3, alpha: k3 }); line(xd, zy + 236, xd, zy + 264, { color: INK, w: 3, alpha: k3 }); line(zx1 - 4, zy + 236, zx1 - 4, zy + 264, { color: INK, w: 3, alpha: k3 });
    tx('the real gap: 66 million years', (xd + zx1) / 2, zy + 304, { size: 50, color: AMBER, weight: 800, alpha: k3 });
    ctx.restore();
  }
}

function bison(x, y, s, col) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(0, 0, 90, 48, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(-50, -30, 52, 46, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-104, 2, 30, 26, 0.3, 0, 7); ctx.fill();
  [[-60, 40], [-30, 44], [40, 44], [66, 40]].forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(a - 4, b + 50); ctx.stroke(); });
  ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-112, -20); ctx.quadraticCurveTo(-128, -40, -112, -52); ctx.stroke(); ctx.beginPath(); ctx.moveTo(88, -10); ctx.lineTo(112, 20); ctx.stroke();
  ctx.restore();
}
function s7(t) {
  const A = win(t, 0.3, 14.3), B = er(t, 14.6, 15.8);
  if (A > 0) {
    ctx.save(); ctx.globalAlpha = A;
    heading('No death before the Fall. So\u2026', 1, 90);
    line(60, 900, 1100, 900, { color: '#3d5a3f', w: 6 });
    trex(520, 900, 1.65);
    // a watermelon
    const k = er(t, 3, 4);
    ctx.save(); ctx.globalAlpha *= k; ctx.translate(140, 836);
    ctx.fillStyle = '#2f8f4a'; ctx.beginPath(); ctx.ellipse(0, 0, 100, 68, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#1f6a35'; ctx.lineWidth = 9; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.ellipse(0, 0, Math.abs(i) * 34 + 8, 66, 0, 0, 7); ctx.stroke(); }
    ctx.restore();
    const L = (s, y, o) => tx(s, 1240, y, Object.assign({ size: 46, align: 'left', weight: 600 }, o));
    L('Tyrannosaurus rex:', 300, { alpha: er(t, 2, 3), color: DIM });
    L('vegetarian', 380, { alpha: er(t, 3, 4), size: 96, color: LEAF, weight: 800 });
    L('60 teeth the size of bananas', 540, { alpha: er(t, 6, 7) });
    L('Stated purpose: fruit', 620, { alpha: er(t, 8.5, 9.5), color: AMBER, weight: 800 });
    stamp('SALAD', 1520, 800, ramp(t, 10.5, 10.9), LEAF, 100);
    ctx.restore();
  }
  if (B > 0) {
    ctx.save(); ctx.globalAlpha = B;
    heading('Meanwhile, in every cave painting ever found', 1, 90);
    rrect(200, 170, 1520, 640, 40, { fill: '#3a2b20' });
    const r = rng(53); for (let i = 0; i < 260; i++) circ(220 + r() * 1480, 190 + r() * 600, 2 + r() * 14, { fill: r() > 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,220,180,0.05)' });
    const och = '#c8662f', blk = '#1d1410';
    bison(520, 420, 1.3, och); bison(900, 560, 1.0, blk); bison(1180, 380, 0.9, och);
    ctx.save(); ctx.globalAlpha *= 0.95; person(380, 720, 0.6, blk); person(460, 730, 0.55, och); person(1050, 740, 0.55, blk); ctx.restore();
    for (const [hx, hy] of [[330, 300], [1560, 300]]) { glow(hx, hy, 60, [200, 102, 47], 0.5); circ(hx, hy, 22, { fill: '#3a2b20' }); }
    const k = er(t, 20, 21);
    ctx.save(); ctx.globalAlpha *= k; ctx.strokeStyle = '#f1e6d4'; ctx.lineWidth = 4; ctx.setLineDash([14, 12]); ctx.strokeRect(1290, 480, 360, 270); ctx.restore();
    tx('T. rex', 1470, 590, { size: 44, font: HAND, color: '#f1e6d4', weight: 700, alpha: k });
    tx('(not pictured)', 1470, 650, { size: 34, font: HAND, color: '#f1e6d4', weight: 700, alpha: k });
    tx('Caves, tombs, ancient texts: zero forty-foot monsters.', 960, 900, { size: 50, alpha: er(t, 22, 23) });
    tx('Nobody thought it was worth a mention.', 960, 985, { size: 42, color: AMBER, alpha: er(t, 25, 26) });
    ctx.restore();
  }
}

function s8(t) {
  const A = win(t, 0.3, 12.5), B = er(t, 12.8, 14);
  if (A > 0) {
    ctx.save(); ctx.globalAlpha = A;
    heading('Then there is the Flood: 2348 BC, by Ussher\u2019s count', 1, 90);
    const bob = Math.sin(t * 1.6) * 8;
    ctx.save(); ctx.translate(640, 560 + bob); ctx.rotate(Math.sin(t * 1.6 + 1) * 0.015);
    ctx.fillStyle = '#7a4f2a'; ctx.beginPath(); ctx.moveTo(-420, -40); ctx.lineTo(420, -40); ctx.quadraticCurveTo(380, 150, 280, 150); ctx.lineTo(-280, 150); ctx.quadraticCurveTo(-380, 150, -420, -40); ctx.fill();
    rrect(-250, -190, 500, 150, 10, { fill: '#93643a' }); ctx.fillStyle = '#5d3b1e'; ctx.beginPath(); ctx.moveTo(-280, -190); ctx.lineTo(0, -270); ctx.lineTo(280, -190); ctx.fill();
    for (let i = -3; i <= 3; i++) line(-380 + 20 * Math.abs(i), i * 0 + 20, 380 - 20 * Math.abs(i), 20, { color: '#5d3b1e', w: 3 });
    for (const [wx, c] of [[-150, LEAF], [0, '#d08a4a'], [150, '#7fb6d9']]) {
      rrect(wx - 46, -150, 92, 76, 8, { fill: '#2a1a0e' });
      const pk = er(t, 5 + (wx + 150) / 150, 5.8 + (wx + 150) / 150);
      ctx.save(); ctx.beginPath(); ctx.rect(wx - 46, -150, 92, 76); ctx.clip();
      circ(wx, -74 - 44 * pk, 26, { fill: c }); circ(wx - 9, -80 - 44 * pk, 5, { fill: '#fff' }); circ(wx - 10, -80 - 44 * pk, 2.4, { fill: '#111' });
      ctx.restore();
    }
    ctx.restore();
    ctx.save(); ctx.fillStyle = 'rgba(60,130,220,0.55)'; ctx.beginPath(); ctx.moveTo(0, 720);
    for (let x = 0; x <= W; x += 20) ctx.lineTo(x, 690 + Math.sin(x * 0.012 + t * 2) * 14);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill(); ctx.restore();
    const L = (s, y, o) => tx(s, 1180, y, Object.assign({ size: 46, align: 'left', weight: 600 }, o));
    L('Dinosaurs on the boat?', 330, { alpha: er(t, 3, 4) });
    L('The official answer:', 430, { alpha: er(t, 6, 7), color: DIM, size: 38 });
    L('\u201cHe took babies.\u201d', 500, { alpha: er(t, 6.5, 7.5), size: 64, color: AMBER, weight: 800 });
    ctx.restore();
  }
  if (B > 0) {
    ctx.save(); ctx.globalAlpha = B;
    heading('And here is my favorite part', 1, 90);
    const x0 = 200, x1 = 1720, y = 620, X = yr => x0 + (2700 - yr) / 500 * (x1 - x0);
    line(x0, y, x1, y, { color: DIM, w: 4 });
    for (let yr = 2700; yr >= 2200; yr -= 100) { line(X(yr), y - 12, X(yr), y + 12, { color: DIM, w: 3 }); tx(yr + ' BC', X(yr), y + 46, { size: 28, color: DIM, weight: 500 }); }
    const k1 = er(t, 16, 17.5), px = X(2560);
    ctx.save(); ctx.globalAlpha *= k1; ctx.fillStyle = SAND; ctx.beginPath(); ctx.moveTo(px - 150, y - 6); ctx.lineTo(px, y - 6 - 190 * k1); ctx.lineTo(px + 150, y - 6); ctx.fill();
    ctx.fillStyle = '#b8914f'; ctx.beginPath(); ctx.moveTo(px, y - 6 - 190 * k1); ctx.lineTo(px + 150, y - 6); ctx.lineTo(px + 40, y - 6); ctx.fill(); ctx.restore();
    tx('Great Pyramid finished', px, y - 290, { size: 38, color: SAND, weight: 700, alpha: k1 }); tx('about 2560 BC', px, y - 244, { size: 34, color: SAND, weight: 500, alpha: k1 });
    const k2 = er(t, 20, 21), fx = X(2348);
    line(fx, y - 230, fx, y + 80, { color: '#5aa2ff', w: 8, alpha: k2 });
    tx('The Flood', fx + 24, y - 200, { size: 44, color: '#5aa2ff', align: 'left', weight: 800, alpha: k2 }); tx('2348 BC', fx + 24, y - 150, { size: 36, color: '#5aa2ff', align: 'left', weight: 500, alpha: k2 });
    const k3 = er(t, 23.5, 24.5);
    [['4th Dynasty', 2613, 2494], ['5th Dynasty', 2494, 2345], ['6th Dynasty', 2345, 2200]].forEach(([n, a, b], i) => {
      rrect(X(a) + 3, y + 100, X(b) - X(a) - 6, 70, 8, { fill: i % 2 ? 'rgba(217,179,108,0.3)' : 'rgba(217,179,108,0.18)', alpha: k3 });
      tx(n, (X(a) + X(b)) / 2, y + 135, { size: 32, color: INK, weight: 600, alpha: k3 });
    });
    tx('Egypt\u2019s kings, in order (conventional dates)', x0, y + 208, { size: 26, color: DIM, align: 'left', weight: 500, italic: true, alpha: k3 });
    tx('Same language. Same kings. Same paperwork. No gap.', 960, 930, { size: 48, alpha: er(t, 27, 28) });
    tx('Nobody in Egypt mentioned the water.', 960, 1010, { size: 44, color: AMBER, weight: 700, alpha: er(t, 31.5, 32.5) });
    ctx.restore();
  }
}

const SCHOLARS = [['1669', 'Nicolas Steno', ['worked out how rock', 'layers are laid down'], 'later a Catholic bishop'],
  ['1824', 'William Buckland', ['named the first dinosaur,', 'Megalosaurus'], 'Anglican priest'],
  ['1831', 'Adam Sedgwick', ['named the Cambrian;', 'gave up Flood geology'], 'Anglican priest']];
function s9(t) {
  heading('Plot twist: who worked out that the Earth is old?', ramp(t, 0.3, 1.2), 90);
  const q = win(t, 2, 8.3);
  tx('Atheists out to get the Bible?', 960, 500, { size: 70, alpha: q });
  const kx = ramp(t, 4.6, 5.2); if (kx > 0) line(460, 504, 460 + 1000 * kx, 504, { color: RED, w: 8, alpha: q });
  tx('Christians.', 960, 640, { size: 110, color: AMBER, weight: 800, alpha: q * er(t, 5.6, 6.4) });
  SCHOLARS.forEach(([yr, name, what, role], i) => {
    const k = er(t, 8.6 + i * 7, 9.6 + i * 7), x = 110 + i * 580, w = 540;
    card(x, 210, w, 560, CYAN, k);
    tx(yr, x + w / 2, 300, { size: 96, color: AMBER, weight: 800, alpha: k });
    tx(name, x + w / 2, 410, { size: 46, font: SERIF, weight: 700, alpha: k });
    what.forEach((s, j) => tx(s, x + w / 2, 500 + j * 48, { size: 34, weight: 500, alpha: k }));
    rrect(x + 60, 640, w - 120, 70, 35, { fill: 'rgba(255,200,87,0.16)', alpha: k });
    tx(role, x + w / 2, 676, { size: 32, color: AMBER, weight: 700, alpha: k });
  });
  tx('An ancient Earth was settled decades before Darwin published a word (1859).', 960, 900, { size: 44, alpha: er(t, 31, 32) });
}

function s10(t) {
  heading('It kept going', ramp(t, 0.3, 1.2), 90);
  const rows = [['1862', 'Lord Kelvin', 'devout Christian', 'calculates an Earth many millions of years old', 2],
    ['1931', 'Georges Lema\u00eetre', 'Catholic priest', 'proposes what we now call the Big Bang', 8],
    ['c. 415', 'Augustine of Hippo', 'saint', 'warns Christians: talk nonsense about nature and the faith looks ridiculous', 15]];
  rows.forEach(([yr, name, role, what, t0], i) => {
    const k = er(t, t0, t0 + 1), y = 250 + i * 210;
    card(150, y - 80, 1620, 170, i === 2 ? AMBER : CYAN, k);
    tx(yr, 320, y + 4, { size: 72, color: AMBER, weight: 800, alpha: k });
    tx(name, 500, y - 26, { size: 46, font: SERIF, weight: 700, align: 'left', alpha: k });
    tx(role, 500 + 26 * name.length + 30, y - 24, { size: 30, color: AMBER, align: 'left', weight: 700, alpha: k });
    tx(what, 500, y + 36, { size: 34, weight: 500, align: 'left', alpha: k });
  });
  tx('He saw this coming. Sixteen hundred years ago.', 960, 920, { size: 56, weight: 700, alpha: er(t, 26, 27) });
}

function s11(t) {
  heading('So how old is young-earth creationism?', ramp(t, 0.3, 1.2), 90);
  const x0 = 200, x1 = 1720, y = 470, X = yr => x0 + (yr - 1900) / 100 * (x1 - x0), a = er(t, 2, 3);
  line(x0, y, x1, y, { color: DIM, w: 4, alpha: a });
  for (let yr = 1900; yr <= 2000; yr += 20) { line(X(yr), y - 12, X(yr), y + 12, { color: DIM, w: 3, alpha: a }); tx(String(yr), X(yr), y + 48, { size: 30, color: DIM, weight: 500, alpha: a }); }
  const k1 = er(t, 5, 6), bx = X(1961);
  line(bx, y - 125, bx, y, { color: RED, w: 5, alpha: k1 }); circ(bx, y, 12, { fill: RED, alpha: k1 });
  ctx.save(); ctx.globalAlpha *= k1; ctx.translate(bx, y - 215); ctx.rotate(0.04); ctx.scale(0.8, 0.8);
  rrect(-90, -110, 180, 220, 8, { fill: '#27406e', stroke: '#9db7e6', lw: 3 }); tx('THE', 0, -50, { size: 26, color: '#fff', weight: 700 }); tx('GENESIS', 0, -12, { size: 30, color: '#fff', weight: 800 }); tx('FLOOD', 0, 26, { size: 30, color: '#fff', weight: 800 }); tx('1961', 0, 78, { size: 24, color: '#9db7e6', weight: 600 });
  ctx.restore();
  tx('the book that launched', bx + 100, y - 236, { size: 34, align: 'left', weight: 500, alpha: k1 }); tx('the modern movement', bx + 100, y - 192, { size: 34, align: 'left', weight: 500, alpha: k1 });
  const k2 = er(t, 15, 16), sx = X(1928);
  line(sx, y, sx, y + 110, { color: SAND, w: 4, alpha: k2 }); circ(sx, y, 10, { fill: SAND, alpha: k2 });
  ctx.save(); ctx.globalAlpha *= k2; rrect(sx - 76, y + 112, 150, 84, [42, 42, 12, 12], { fill: '#c98f4a' }); for (let i = 1; i < 6; i++) line(sx - 76 + i * 25, y + 120, sx - 76 + i * 25, y + 192, { color: '#8c5c25', w: 3 }); ctx.restore();
  tx('1928: sliced bread', sx - 90, y + 154, { size: 34, color: SAND, align: 'right', weight: 700, alpha: k2 });
  const k3 = er(t, 20, 21), lx = X(1931);
  line(lx, y, lx, y + 225, { color: CYAN, w: 4, alpha: k3 }); circ(lx, y, 10, { fill: CYAN, alpha: k3 });
  tx('1931: the Big Bang, proposed by a priest', lx + 20, y + 240, { size: 34, color: CYAN, align: 'left', weight: 700, alpha: k3 });
  tx('About 65 years old.', 960, 850, { size: 76, weight: 800, alpha: er(t, 10, 11) });
  stamp('YOUNGER THAN SLICED BREAD', 960, 975, ramp(t, 16.5, 16.9), RED, 60);
}

function s12(t) {
  const A = win(t, 0.3, 30.5), B = er(t, 30.8, 32);
  if (A > 0) {
    ctx.save(); ctx.globalAlpha = A;
    heading('So here is the choice', 1, 80);
    card(120, 160, 800, 600, GREEN, er(t, 2, 3));
    tx('OLD UNIVERSE', 520, 230, { size: 54, color: GREEN, weight: 800, alpha: er(t, 2, 3) });
    ['Starlight: real', 'Supernovae: real', 'Fossils: real', 'Tree rings: real'].forEach((s, i) => tx(s, 520, 330 + i * 64, { size: 40, weight: 500, alpha: er(t, 3.5 + i * 0.6, 4.3 + i * 0.6) }));
    tx('Deceptions required: 0', 520, 680, { size: 50, color: GREEN, weight: 800, alpha: er(t, 7, 8) });
    card(1000, 160, 800, 600, RED, er(t, 9, 10));
    tx('YOUNG UNIVERSE', 1400, 230, { size: 54, color: RED, weight: 800, alpha: er(t, 9, 10) });
    ['Fake starlight', 'Fake supernovae', 'Fake fossils', 'Fake tree rings', 'A navel on a man never born'].forEach((s, i) => tx(s, 1400, 318 + i * 60, { size: 40, weight: 500, alpha: er(t, 11 + i * 1.5, 11.8 + i * 1.5) }));
    tx('Built to fool you', 1400, 680, { size: 50, color: RED, weight: 800, alpha: er(t, 18.5, 19.5) });
    tx('You don\u2019t have to give up God to accept an old universe.', 960, 870, { size: 50, alpha: er(t, 22.5, 23.5) });
    tx('Christians got there first.', 960, 970, { size: 64, color: AMBER, weight: 800, alpha: er(t, 26.5, 27.5) });
    ctx.restore();
  }
  if (B > 0) {
    stars(t, 0.7 * B);
    tx('The old universe needs no lies.', 960, 460, { size: 100, weight: 800, alpha: B });
    tx('daverosenman.com', 960, 680, { size: 40, color: DIM, weight: 500, alpha: B * er(t, 33, 34) });
  }
}

// dur: seconds on screen. say: the narration for that scene.
const SCENES = [
  { id: 'October 4004 BC', dur: 28, draw: s1, say: 'According to young earth creationism, the universe was created around 4004 B.C. One archbishop even pinned down the date: the evening before October twenty-third. Call it six thousand years. Today, let\u2019s take that idea seriously. Completely seriously. And watch what it does to the stars, to the dinosaurs, and to God\u2019s reputation.' },
  { id: 'Problem 1: the sky', dur: 26, draw: s2, say: 'Problem one: the sky. We can see galaxies whose light took millions and billions of years to get here. In a six-thousand-year-old universe, nothing farther than six thousand light-years should be visible. That rules out ninety-nine percent of our own galaxy, never mind the hundreds of billions of other galaxies.' },
  { id: 'Light created in transit', dur: 20, draw: s3, say: 'The popular fix: God created the light already on its way. The stars are real, but the beams were installed in mid-flight. Fine. But light is not just a glow. Light carries news. It tells us what happened.' },
  { id: 'The cosmic film studio', dur: 35, draw: s4, say: 'In 1987 we watched a star explode, one hundred sixty-eight thousand light-years away. If that light was made in transit, the star never exploded. There was no star. God wrote a death scene for a character who never lived, and beamed it at the Earth. Every galaxy collision, every pulsar, every distant supernova: special effects. The universe would be a planetarium show, and the projectionist would be lying to you.' },
  { id: 'Omphalos', dur: 44, draw: s5, say: 'This idea has a name. In 1857 a devout naturalist, Philip Gosse, proposed it in a book called Omphalos: Greek for belly button. Adam had a navel, he said, though he was never born. The trees in Eden had rings, for years that never happened. Rocks came with fossils pre-installed. His fellow Christians hated it. The Reverend Charles Kingsley wrote that he could not believe God had written on the rocks one enormous and superfluous lie. And by the same logic, the universe could have been created last Thursday, with your memory of breakfast included.' },
  { id: 'Problem 2: the dinosaurs', dur: 34, draw: s6, say: 'Problem two: the dinosaurs. If everything was made in one week, then people and dinosaurs were neighbors. T. rex and Adam, same Friday. The real gap between the last dinosaurs and the first humans is sixty-six million years. Squeeze the history of the Earth into a single year, and the dinosaurs die out the day after Christmas. Humans show up in the last half hour of New Year\u2019s Eve.' },
  { id: 'The vegetarian T. rex', dur: 29, draw: s7, say: 'It gets better. In this story there was no death before Adam sinned, so Tyrannosaurus rex was a vegetarian. Sixty teeth the size of bananas, designed, we are told, for fruit. And somehow, in all the cave paintings, all the tombs, all the ancient texts, nobody thought to mention the forty-foot monsters next door.' },
  { id: 'The Flood and the pyramid', dur: 37, draw: s8, say: 'Then there is the Flood, which Ussher dated to 2348 B.C. Noah needs dinosaurs on the boat. The creationist answer is that he took babies. And here is my favorite part. The Great Pyramid of Giza was finished around 2560 B.C. Two centuries before the Flood. So the Egyptians built it, got wiped off the face of the Earth, and then carried on with the same language, the same kings, and the same paperwork. Nobody wrote it down.' },
  { id: 'Christians discovered deep time', dur: 40, draw: s9, say: 'Now the twist. The people who discovered that the Earth is old were not atheists out to get the Bible. They were Christians. Nicolas Steno, who worked out how rock layers are laid down, became a Catholic bishop. William Buckland, who named the first dinosaur, was an Anglican priest. Adam Sedgwick, who named the Cambrian period, was a priest too, and he publicly gave up Flood geology in 1831. Geologists, most of them devout, had settled on an ancient Earth decades before Darwin published a word.' },
  { id: 'Kelvin, Lema\u00eetre, Augustine', dur: 34, draw: s10, say: 'It kept going. Lord Kelvin, a devout Christian, calculated that the Earth was many millions of years old. The Big Bang itself was first proposed by Georges Lema\u00eetre, a Catholic priest. And sixteen hundred years ago, Saint Augustine warned Christians not to make confident claims about nature that any educated person could see were nonsense, because it makes the faith look ridiculous. He saw this coming.' },
  { id: 'Younger than sliced bread', dur: 29, draw: s11, say: 'So where did young earth creationism come from? As a mass movement, mostly from one book: The Genesis Flood, published in 1961. The idea that defends a six-thousand-year-old Earth is about sixty-five years old. It is younger than sliced bread. It is younger than the Big Bang theory, which, again, came from a priest.' },
  { id: 'The choice', dur: 37, draw: s12, say: 'So here is the choice. Either the universe is old, the way every rock, every fossil, and every beam of starlight says it is. Or it is young, and it was built to fool you: fake light, fake history, fake fossils, a belly button on a man who was never born. The old universe needs no deception at all. And for the record, you do not have to give up God to accept it. Christians got there first.' }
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
  let md = '# ' + TITLE + ': narration script\n\n' +
    `Video length ${clock(TOTAL)}. About ${words} words. Each scene fades in and out, so start speaking about half a second after the time shown and finish two or three seconds before the next one. This file is written from \`video.js\` (the \`say\` text of each scene); edit it there.\n\n`;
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
  // index.html?render=N starts rendering at frame N by itself (for headless Chrome).
  const auto = new URLSearchParams(location.search).get('render');
  if (auto !== null) window.renderAll(+auto || 0);
});
