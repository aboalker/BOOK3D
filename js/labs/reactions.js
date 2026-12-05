import { THREE, V, mat, basic, named, cable, makeBattery, makeSwitch, stepSwitch,
  LIQ, glassMat, liquidMat, makeBeaker, makeTestTube, makeBurner } from '../chem.js';
import { shadows, clamp, easeIO } from '../core.js';
import { camTween } from './energy.js';

/*
 * Lesson «أنواع التفاعلات الكيميائية» (book pp 132-145). One lab, one scene per experiment of the book, in the book's order:
 *   تفاعلات الاتحاد      cao    p133  CaO + water in a test tube, red litmus paper turns blue
 *                        nh3    p134  HCl(g) tube brought to the NH3(g) tube: white smoke of NH4Cl
 *                        fes    p134  solved application: Fe + S heated -> FeS
 *   تفاعلات التفكك       water  p135-136 electrolysis in a Volta vessel; H2 collects twice the O2; splint tests
 *                        caco3  p136  heating CaCO3, the gas turns lime water milky
 *   تفاعلات الإزاحة      nail   p137-138 iron nail in CuSO4 (copper grows, blue fades to green) + copper in FeSO4 (nothing)
 *                        zn     p139  solved application: Zn in HCl, bubbles, the zinc wears away
 *                        series p139  activity series (book order); pick a metal and a solution and test
 *   تفاعلات التبادل الثنائي agcl p140-141 AgNO3 + NaCl -> white AgCl precipitate, ionic view
 *                        cuoh   p141  solved application: CuSO4 + KOH -> blue Cu(OH)2 precipitate, ionic view
 * Scenes are built on demand inside g and disposed when the student moves on. Units: chem.js bench units
 * (1 = 10 cm) scaled by K for the lab view. Answers of the unsolved questions of pp 135-145 are never shown:
 * metal/solution pairs that are asked in the lesson's questions are "locked" in the series scene.
 */

const K = 2.5;
const LRI = '⁦', PDI = '⁩';
const eq = s => LRI + s + PDI;
const ss = (t, a, b) => { const k = clamp((t - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;
const COL = {
  cuso4: LIQ.cuso4, feso4: 0xa9d39a, water: LIQ.water, milky: 0xeeede6, lime: 0xe6f1f3,
  copper: 0xa4512b, cuoh: 0x3f93d6, agcl: 0xf5f5f0, litRed: '#c8473f', litBlue: '#3f68b8',
};
const _c1 = new THREE.Color(), _c2 = new THREE.Color();
const mixHex = (a, b, k) => _c1.setHex(a).lerp(_c2.setHex(b), clamp(k, 0, 1));

/* ---------------- canvas text: chemical formulas with sub/superscripts, the book's serif look ---------------- */
// markup: X_{..} subscript, X^{..} superscript, '→' arrow, '->Δ' arrow with Δ above
function fTok(s) {
  const out = []; let buf = '', i = 0;
  const flush = () => { if (buf) { out.push({ t: buf, k: 'n' }); buf = ''; } };
  while (i < s.length) {
    const ch = s[i];
    if ((ch === '_' || ch === '^') && i + 1 < s.length) {
      flush(); let t;
      if (s[i + 1] === '{') { const j = s.indexOf('}', i + 2); t = s.slice(i + 2, j); i = j + 1; } else { t = s[i + 1]; i += 2; }
      out.push({ t, k: ch === '_' ? 'sub' : 'sup' }); continue;
    }
    if (s.startsWith('->Δ', i)) { flush(); out.push({ t: '', k: 'arrD' }); i += 3; continue; }
    if (ch === '→') { flush(); out.push({ t: '', k: 'arr' }); i++; continue; }
    buf += ch; i++;
  }
  flush(); return out;
}
const FF = sz => `${Math.round(sz)}px "Times New Roman", "Cambria Math", "Noto Serif", serif`;
const AF = sz => `600 ${Math.round(sz)}px "IBM Plex Sans Arabic", sans-serif`;
function fLayout(c, toks, size) {
  let x = 0, prev = null; const items = [];
  for (const t of toks) {
    if (t.k === 'arr' || t.k === 'arrD') { const w = size * (t.k === 'arrD' ? 1.9 : 1.5); items.push({ ...t, x, w, sz: size, dy: 0 }); x += w; prev = null; continue; }
    const scr = t.k !== 'n', sz = scr ? size * .62 : size;
    c.font = FF(sz); const w = c.measureText(t.t).width || t.t.length * sz * .55;
    const dy = t.k === 'sub' ? size * .3 : t.k === 'sup' ? -size * .36 : 0;
    if (scr && prev && prev.k !== 'n' && prev.k !== t.k) { items.push({ ...t, x: prev.x, w, sz, dy }); x += Math.max(0, w - prev.w); prev = null; continue; }
    const it = { ...t, x, w, sz, dy }; items.push(it); x += w; prev = it;
  }
  return { w: x, items };
}
function fDraw(c, L, x0, y, size, color) {
  c.fillStyle = color; c.strokeStyle = color; c.textBaseline = 'middle'; c.textAlign = 'left';
  for (const it of L.items) {
    if (it.k === 'arr' || it.k === 'arrD') {
      const a = x0 + it.x + size * .2, b = x0 + it.x + it.w - size * .2;
      c.lineWidth = Math.max(2, size * .06); c.beginPath(); c.moveTo(a, y); c.lineTo(b, y); c.stroke();
      c.beginPath(); c.moveTo(b, y); c.lineTo(b - size * .22, y - size * .12); c.lineTo(b - size * .22, y + size * .12); c.closePath(); c.fill();
      if (it.k === 'arrD') { c.font = FF(size * .55); c.textAlign = 'center'; c.fillText('Δ', (a + b) / 2, y - size * .36); c.textAlign = 'left'; }
      continue;
    }
    c.font = FF(it.sz); c.fillText(it.t, x0 + it.x, y + it.dy);
  }
}
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
const isAr = s => /[؀-ۿ]/.test(s);
/** Small camera-facing label (formula or Arabic) like the book's label boxes. h = height in bench units. */
function tag(markup, { h = .075, color = '#14231E', bg = 'rgba(245,246,244,.9)', size = 56 } = {}) {
  const sc = document.createElement('canvas').getContext('2d');
  const ar = isAr(markup); let L = null, tw;
  if (ar) { sc.font = AF(size); tw = sc.measureText(markup).width || markup.length * size * .5; } else { L = fLayout(sc, fTok(markup), size); tw = L.w; }
  const H = Math.round(size * 1.6), W = Math.ceil(tw + size * .9);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  if (bg) { c.fillStyle = bg; rr(c, 2, 2, W - 4, H - 4, H * .3); c.fill(); }
  if (ar) { c.font = AF(size); c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'rtl'; c.fillText(markup, W / 2, H / 2 + 2); }
  else fDraw(c, L, (W - tw) / 2, H * .53, size, color);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(h * W / H, h, 1); s.renderOrder = 6; return s;
}
function softTex(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
  const gr = c.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, inner); gr.addColorStop(1, outer);
  c.fillStyle = gr; c.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ---------------- bench hardware (local helpers; candidates for chem.js) ---------------- */
function kf(out, t, keys) {
  if (t <= keys[0][0]) return out.copy(keys[0][1]);
  for (let i = 1; i < keys.length; i++) { const [t1, p1] = keys[i]; if (t <= t1) { const [t0, p0] = keys[i - 1]; return out.lerpVectors(p0, p1, easeIO((t - t0) / (t1 - t0))); } }
  return out.copy(keys[keys.length - 1][1]);
}
/** Test tube whose liquid also fills the round bottom; starts empty. */
function tubeT(o = {}) {
  const t = makeTestTube(o);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(t.radius * .93, 20, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), t.liquid.material); cap.position.y = .012; t.add(cap);
  const sl = t.setLevel; t.setLevel = k => { sl(k); cap.visible = k > .003; };
  t.liqTop = () => t.position.y + (t.userData.level > .003 ? t.top() : 0);
  t.setLevel(0); return t;
}
function rack(n, dx = .34) {
  const g = named(new THREE.Group(), 'حامل أنابيب الاختبار'), wood = mat(0x9a7350, { roughness: .7 }), W = n * dx + .16;
  const base = new THREE.Mesh(new THREE.BoxGeometry(W, .05, .3), wood); base.position.y = .025;
  const top = new THREE.Mesh(new THREE.BoxGeometry(W, .03, .3), wood); top.position.y = .5;
  g.add(base, top);
  [-1, 1].forEach(s => { const p = new THREE.Mesh(new THREE.BoxGeometry(.035, .47, .26), wood); p.position.set(s * (W / 2 - .03), .26, 0); g.add(p); });
  for (let i = 0; i < n; i++) { const h = new THREE.Mesh(new THREE.RingGeometry(.088, .105, 24), new THREE.MeshBasicMaterial({ color: 0x3b2a1c })); h.rotation.x = -Math.PI / 2; h.position.set((i - (n - 1) / 2) * dx, .517, 0); g.add(h); }
  g.slot = i => (i - (n - 1) / 2) * dx; return g;
}
/** Retort stand with a clamp holding something at (x, y, z). */
function stand(rodX, z, h, clampAt) {
  const g = named(new THREE.Group(), 'حامل وملقط'), steel = mat(0x8d949a, { metalness: .8, roughness: .35 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(.42, .035, .3), mat(0x3a4046, { metalness: .4, roughness: .5 })); base.position.set(rodX, .0175, z);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(.013, .013, h, 12), steel); rod.position.set(rodX, h / 2 + .035, z);
  g.add(base, rod);
  if (clampAt) {
    const [x, y, cz] = clampAt, len = Math.abs(x - rodX);
    const boss = new THREE.Mesh(new THREE.BoxGeometry(.05, .05, .05), mat(0x2b2f33)); boss.position.set(rodX, y, z);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, len, 10), steel); arm.rotation.z = Math.PI / 2; arm.position.set((x + rodX) / 2, y, z);
    g.add(boss, arm);
    [-1, 1].forEach(s => { const j = new THREE.Mesh(new THREE.BoxGeometry(.04, .07, .03), mat(0x6b4a33, { roughness: .8 })); j.position.set(x, y, cz + s * .1); g.add(j); });
  }
  return g;
}
function pivotFor(b, lip, base) { const P = new THREE.Group(); b.position.set(-lip.x, -lip.y, 0); P.add(b); P.position.copy(base).add(lip); P.userData.home = P.position.clone(); return P; }
/** Move a pivoted beaker to `at`, tilt and pour, then bring it back. Returns the flow 0..1. */
function pourPose(P, at, t, hold = 1.6, tilt = -1.9) {
  if (t < 0) { P.position.copy(P.userData.home); P.rotation.z = 0; return 0; }
  const m1 = ss(t, 0, .8), m2 = ss(t, 1.5 + hold, 2.2 + hold), k = m1 * (1 - m2);
  P.position.lerpVectors(P.userData.home, at, k); P.position.y += Math.sin(Math.PI * k) * .12;
  P.rotation.z = tilt * (ss(t, .7, 1.2) - ss(t, 1.1 + hold, 1.55 + hold));
  return ss(t, 1.0, 1.2) * (1 - ss(t, 1.0 + hold, 1.2 + hold));
}
function mkStream(color = LIQ.water) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(.009, .007, 1, 10), basic(color, { opacity: .6 })); named(m, 'المحلول المضاف'); m.visible = false;
  m.set = (from, toY, on) => { m.visible = on > .05 && from.y > toY; if (!m.visible) return; m.position.set(from.x + .01, (from.y + toY) / 2, from.z); m.scale.set(on, from.y - toY, on); };
  return m;
}
/** Rising bubbles between y0 and y1 (changeable each frame). */
function bubbles(n, r, size = .011) {
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(size, 8, 6), basic(0xffffff, { opacity: .8 }), n); named(im, 'فقاعات غازيّة'); im.frustumCulled = false;
  const P = Array.from({ length: n }, () => ({ x: 0, z: 0, y: Math.random(), s: .6 + Math.random() * .7, on: false }));
  const m4 = new THREE.Matrix4();
  im.step = (dt, rate, y0, y1, cx = 0, cz = 0, speed = .32) => {
    const H = Math.max(.002, y1 - y0);
    for (let i = 0; i < n; i++) {
      const p = P[i]; p.y += dt * speed * (.7 + (i % 5) * .12) / H;
      if (p.y >= 1) { p.y -= Math.floor(p.y); p.on = Math.random() < rate; p.x = (Math.random() - .5) * r; p.z = (Math.random() - .5) * r; }
      const s = p.on && y1 > y0 ? p.s : 0; m4.makeScale(s, s, s).setPosition(cx + p.x + Math.sin(p.y * 9 + i) * .004, y0 + p.y * H, cz + p.z); im.setMatrixAt(i, m4);
    }
    im.instanceMatrix.needsUpdate = true;
  };
  im.step(0, 0, 0, 1); return im;
}
function splint() {
  const g = named(new THREE.Group(), 'عود ثقاب مشتعل');
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(.007, .007, .42, 8), mat(0xd9b98a, { roughness: .8 })); stick.rotation.z = Math.PI / 2 - .5; stick.position.set(-.18, -.1, 0);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(.012, 10, 8), mat(0x2a2320)); g.add(stick, tip);
  const fl = new THREE.Group(); g.add(fl);
  const fo = new THREE.Mesh(new THREE.ConeGeometry(.02, .075, 14, 1, true), basic(0xf0953a, { opacity: .8 })); fo.position.y = .04;
  const fi = new THREE.Mesh(new THREE.ConeGeometry(.01, .04, 12, 1, true), basic(0xfff0b8, { opacity: .9 })); fi.position.y = .025;
  fl.add(fo, fi); g.flame = fl; g.outer = fo; return g;
}
function disposeTree(o) { o.traverse(c => { c.geometry?.dispose?.(); if (c.material) [].concat(c.material).forEach(m => { m.map?.dispose?.(); m.dispose?.(); }); }); }

/* ---------------- ionic view (book pp 141, 143-144: magnified circles of ions) ---------------- */
const ION = {
  'Ag+': { p: [[0xbfc4c9, .034]], n: 'أيون الفضّة Ag⁺', l: 'Ag^{+}' },
  'Cl-': { p: [[0x3fa34d, .042]], n: 'أيون الكلوريد Cl⁻', l: 'Cl^{−}' },
  'Na+': { p: [[0x8e5bb5, .03]], n: 'أيون الصّوديوم Na⁺', l: 'Na^{+}' },
  'NO3-': { p: [[0x2f6fb5, .022], [0xd8352a, .018, .032, 0], [0xd8352a, .018, -.016, .028], [0xd8352a, .018, -.016, -.028]], n: 'أيون النّترات NO₃⁻', l: 'NO_3^{−}' },
  'Cu2+': { p: [[0x2f86d0, .034]], n: 'أيون النّحاس Cu²⁺', l: 'Cu^{2+}' },
  'SO42-': { p: [[0xe8c547, .023], [0xd8352a, .017, .031, 0], [0xd8352a, .017, -.031, 0], [0xd8352a, .017, 0, .031], [0xd8352a, .017, 0, -.031]], n: 'أيون الكبريتات SO₄²⁻', l: 'SO_4^{2−}' },
  'K+': { p: [[0x8fc46a, .036]], n: 'أيون البوتاسيوم K⁺', l: 'K^{+}' },
  'OH-': { p: [[0xd8352a, .026], [0xf4f4f1, .016, .03, .008]], n: 'أيون الهدروكسيد OH⁻', l: 'OH^{−}' },
  'Fe2+': { p: [[0x9fcf8f, .034]], n: 'أيون الحديد II Fe²⁺', l: 'Fe^{2+}' },
  Fe: { p: [[0x5d6266, .034]], n: 'ذرّة حديد', l: 'Fe' },
  Cu: { p: [[0xb4643c, .034]], n: 'ذرّة نحاس', l: 'Cu' },
};
function ionMesh(kind) {
  const d = ION[kind], g = named(new THREE.Group(), d.n);
  d.p.forEach(([c, r, x = 0, y = 0]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat(c, { roughness: .35 })); m.position.set(x, y, 0); g.add(m); });
  g.recolor = (hex, name) => { g.children[0].material.color.setHex(hex); if (name) g.userData.name = name; };
  return g;
}
function legend(kinds) {
  const size = 44, cw = 190, W = kinds.length * cw, H = 84;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  c.fillStyle = 'rgba(245,246,244,.92)'; rr(c, 2, 2, W - 4, H - 4, 26); c.fill();
  kinds.forEach((k, i) => {
    const x = i * cw + 30, col = '#' + ION[k].p[0][0].toString(16).padStart(6, '0');
    c.fillStyle = col; c.beginPath(); c.arc(x, H / 2, 15, 0, 7); c.fill(); c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 2; c.stroke();
    fDraw(c, fLayout(c, fTok(ION[k].l), size), x + 26, H / 2 + 2, size, '#14231E');
  });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true })); s.renderOrder = 6;
  const h = .085; s.scale.set(h * W / H, h, 1); return s;
}
function magnifier(kinds, R = .4) {
  const g = named(new THREE.Group(), 'منظر مكبّر للأيونات');
  const disc = new THREE.Mesh(new THREE.CircleGeometry(R + .02, 56), new THREE.MeshBasicMaterial({ color: 0xe9f2f4 })); g.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R + .02, .012, 8, 64), mat(0x8f989e, { metalness: .6, roughness: .35 })); g.add(ring);
  const inner = new THREE.Group(); g.add(inner);
  const lg = legend(kinds); lg.position.set(0, -R - .1, 0); g.add(lg);
  g.inner = inner; g.R = R; return g;
}
function wander(R, top = false) {
  const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * R * .85, v = Math.random() * 6.283;
  return top ? { x: (Math.random() - .5) * R, y: R * .85, vx: Math.cos(v) * .05, vy: -.12 } : { x: Math.cos(a) * r, y: Math.sin(a) * r, vx: Math.cos(v) * .07, vy: Math.sin(v) * .07 };
}
function stepW(w, dt, R) {
  w.x += w.vx * dt; w.y += w.vy * dt; const d = Math.hypot(w.x, w.y);
  if (d > R) { const nx = w.x / d, ny = w.y / d, dot = w.vx * nx + w.vy * ny; w.vx -= 2 * dot * nx; w.vy -= 2 * dot * ny; w.x = nx * R; w.y = ny * R; }
  const sp = Math.hypot(w.vx, w.vy); if (sp > .09) { w.vx *= .09 / sp; w.vy *= .09 / sp; } if (sp < .04) { w.vx *= 1.05; w.vy += .002; }
}
function ionSet(mg, kind, n, top = false) {
  return Array.from({ length: n }, () => { const m = ionMesh(kind); mg.inner.add(m); return { m, w: wander(mg.R * .9, top), slot: null, k: 0 }; });
}
function placeIons(list, dt, R, vis = 1) {
  for (const o of list) {
    stepW(o.w, dt, R * .9);
    o.m.visible = vis > 0;
    const k = o.slot ? easeIO(clamp(o.k, 0, 1)) : 0;
    o.m.position.set(lerp(o.w.x, o.slot?.x ?? 0, k), lerp(o.w.y, o.slot?.y ?? 0, k), .03);
  }
}

/* ---------------- precipitate (agcl, cuoh) ---------------- */
function precipitate(n, r, color, size, name) {
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(size, 7, 5), mat(color, { roughness: .9 }), n); named(im, name); im.frustumCulled = false;
  const P = [];
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, b = Math.random() * 6.283, r1 = Math.sqrt(Math.random()) * r * .85, r2 = Math.sqrt(Math.random()) * r * .9;
    P.push({ c: V(Math.cos(a) * r1, .15 + Math.random() * .75, Math.sin(a) * r1), b: V(Math.cos(b) * r2, .02 + Math.random() * .018, Math.sin(b) * r2), s: i / n, d: Math.random(), w: .5 + Math.random() }); }
  const m4 = new THREE.Matrix4(), p = V();
  im.set = (form, settle, top, impact, time) => {
    for (let i = 0; i < n; i++) {
      const q = P[i], e1 = easeIO(clamp((form - q.s) * 3, 0, 1)), e2 = easeIO(clamp(settle * 1.5 - q.d * .5, 0, 1));
      p.copy(impact).lerp(V(q.c.x, q.c.y * top, q.c.z), e1);
      p.x += Math.sin(time * q.w + i) * .01 * (1 - e2); p.y += Math.cos(time * q.w * .7 + i) * .008 * (1 - e2);
      p.lerp(q.b, e2);
      const s = form > q.s ? 1 : 0; m4.makeScale(s, s, s).setPosition(p); im.setMatrixAt(i, m4);
    }
    im.instanceMatrix.needsUpdate = true;
  };
  im.set(0, 0, .3, V(), 0); return im;
}

/* ============================================================== scenes ============================================================== */
const SC = {};
const steps = (done, n) => ({ cap: 'خطوات التّجربة المنفّذة', value: done, unit: `من ${n}`, formula: '', meter: done / n });

/* ---------- تفاعلات الاتحاد: CaO + water (p133) ---------- */
SC.cao = { type: 'union', cam: [1.09, 3.74, 5.88], target: [0.24, 1.01, -0.19],
  cap: 'تفاعلات الاتّحاد – أجرّب وأستنتج (ص 133): أضع في أنبوب اختبار كمّيّة قليلة من أكسيد الكالسيوم، وأضيف إليه الماء مع التّحريك، ثمّ أغمس ورقة عبّاد الشّمس لونها أحمر. ماذا ألاحظ؟',
  build({ st }) {
    const root = new THREE.Group();
    const rk = rack(1); rk.position.x = .3; root.add(rk);
    const T = tubeT(); T.position.set(.3, .125, 0); root.add(T); named(T, 'أنبوب اختبار');
    const mouthY = .875;
    const pwM = mat(0xf3f1ea, { roughness: .95 });
    const pw = named(new THREE.Group(), 'أكسيد الكالسيوم CaO(s)');
    const pwB = new THREE.Mesh(new THREE.SphereGeometry(.076, 20, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), pwM); pwB.position.y = .012;
    const pwC = new THREE.Mesh(new THREE.CylinderGeometry(.076, .076, .025, 20), pwM); pwC.position.y = .024; pw.add(pwB, pwC); pw.visible = false; T.add(pw);
    const dish = named(new THREE.Group(), 'طبق زجاجي فيه أكسيد الكالسيوم'); dish.position.set(-.55, 0, .1); root.add(dish);
    const dw = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .045, 40, 1, true), glassMat()); dw.position.y = .0225;
    const db = new THREE.Mesh(new THREE.CircleGeometry(.22, 40), glassMat()); db.rotation.x = -Math.PI / 2; db.position.y = .003;
    const mound = named(new THREE.Mesh(new THREE.SphereGeometry(.19, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xf1efe8, { roughness: .95 })), 'أكسيد الكالسيوم CaO(s)'); mound.scale.y = .4; mound.position.y = .005;
    dish.add(dw, db, mound);
    const t1 = tag('CaO_{(s)}'); t1.position.set(-.55, .03, .4); root.add(t1);
    const t2 = tag('Ca(OH)_{2(aq)}'); t2.position.set(.3, .03, .3); t2.visible = false; root.add(t2);
    const wb = makeBeaker({ r: .16, h: .4, name: 'ماء مقطّر' }); wb.setLevel(.62); wb.setColor(LIQ.water);
    const P = pivotFor(wb, V(.18, .38, 0), V(-.2, 0, -.4)); root.add(P);
    const stream = mkStream(); root.add(stream);
    const sp = named(new THREE.Group(), 'ملعقة'); const spM = mat(0xb9bfc4, { metalness: .8, roughness: .3 });
    const sh = new THREE.Mesh(new THREE.BoxGeometry(.34, .01, .025), spM); sh.position.x = -.17;
    const sc = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .01, 16), spM);
    const sPow = new THREE.Mesh(new THREE.SphereGeometry(.025, 12, 8), pwM); sPow.scale.y = .5; sPow.position.y = .012; sPow.visible = false;
    sp.add(sh, sc, sPow); const spHome = V(-.55, .012, -.25); sp.position.copy(spHome); root.add(sp);
    const SPK = [[0, spHome], [.5, V(-.55, .12, .1)], [.75, V(-.55, .03, .1)], [.95, V(-.5, .3, .05)], [1.45, V(.3, mouthY + .07, 0)], [1.8, V(.3, mouthY + .07, 0)], [2.3, spHome]];
    const rod = named(new THREE.Mesh(new THREE.CylinderGeometry(.009, .009, .72, 12), new THREE.MeshPhysicalMaterial({ color: 0xf2f7f8, roughness: .08, transparent: true, opacity: .6 })), 'ساق زجاجيّة للتّحريك');
    const rodHome = V(.72, .012, -.3); rod.rotation.z = Math.PI / 2; rod.position.copy(rodHome); root.add(rod);
    const RK = [[0, rodHome], [.6, V(.3, mouthY + .45, 0)], [1.0, V(.3, .52, 0)], [2.4, V(.3, .52, 0)], [2.8, V(.3, mouthY + .45, 0)], [3.4, rodHome]];
    // litmus paper with a wet part that changes colour
    const lcv = document.createElement('canvas'); lcv.width = 32; lcv.height = 256; const lc = lcv.getContext('2d');
    const ltex = new THREE.CanvasTexture(lcv); ltex.colorSpace = THREE.SRGBColorSpace;
    let lastK = -1;
    const paint = k => { const q = Math.round(k * 40) / 40; if (q === lastK) return; lastK = q; lc.fillStyle = COL.litRed; lc.fillRect(0, 0, 32, 256);
      if (q > 0) { _c1.set(COL.litRed).lerp(_c2.set(COL.litBlue), q); lc.fillStyle = '#' + _c1.getHexString(); lc.fillRect(0, 256 * .62, 32, 256 * .38); } ltex.needsUpdate = true; };
    paint(0);
    const lit = named(new THREE.Mesh(new THREE.BoxGeometry(.04, .4, .004), new THREE.MeshStandardMaterial({ map: ltex, roughness: .9 })), 'ورقة عبّاد الشّمس');
    const litHome = V(.75, .004, .22); lit.rotation.x = -Math.PI / 2; lit.position.copy(litHome); root.add(lit);
    const LK = [[0, litHome], [.7, V(.32, 1.25, 0)], [1.4, V(.32, .57, 0)]];
    let tA = -1, tB = -1, wantB = false; const aEnd = 9.2, bEnd = 4.2;
    return {
      root, acts: {
        caoWater() { if (tA < 0) { tA = 0; st.step = 1; } },
        caoLitmus() { if (st.step >= 1 && !wantB) { wantB = true; st.step = 2; } },
      },
      update(dt) {
        if (tA >= 0) {
          tA += dt; const t = tA;
          kf(sp.position, t, SPK); sp.rotation.x = -2.3 * (ss(t, 1.45, 1.65) - ss(t, 1.8, 2.0));
          sPow.visible = t > .75 && t < 1.6; pw.visible = t > 1.55; mound.scale.y = .4 - .05 * ss(t, .6, .75);
          const pt = t - 2.4, flow = pourPose(P, V(.27, mouthY + .08, 0), pt, 1.4);
          const lv = .55 * ss(pt, 1.0, 2.6); T.setLevel(lv); wb.setLevel(.62 - .38 * ss(pt, 1.0, 2.6));
          stream.set(P.position, T.liqTop(), flow);
          const rt = t - 5.6; kf(rod.position, rt, RK); rod.rotation.z = Math.PI / 2 * (1 - ss(rt, 0, .6) + ss(rt, 2.8, 3.4));
          if (rt > 1.0 && rt < 2.4) { rod.position.x += Math.cos(rt * 9) * .03; rod.position.z += Math.sin(rt * 9) * .03; }
          const mk = ss(rt, 1.0, 2.6); T.setColor(mixHex(COL.water, COL.milky, mk).getHex()); T.setOpacity(.75 + .17 * mk);
          pwC.scale.y = 1 - .6 * mk; t2.visible = mk > .9;
        }
        if (wantB && tA >= aEnd && tB < 0) tB = 0;
        if (tB >= 0) { tB += dt; kf(lit.position, tB, LK); lit.rotation.x = -Math.PI / 2 * (1 - ss(tB, 0, .7)); paint(ss(tB, 1.6, 3.8)); }
      },
      readout() {
        const done = (tA >= aEnd ? 1 : 0) + (tB >= bEnd ? 1 : 0); let note;
        if (tA < 0) note = 'أدوات التّجربة: أكسيد الكالسيوم – ماء مقطّر – أنبوب اختبار – ورق عبّاد الشّمس. أبدأ بالخطوة الأولى.';
        else if (tA < aEnd) note = 'أضع في أنبوب اختبار كمّيّة قليلة من أكسيد الكالسيوم، وأضيف إليه الماء مع التّحريك.';
        else if (tB < 0) note = 'أغمس ورقة عبّاد الشّمس لونها أحمر في الأنبوب، ماذا ألاحظ؟';
        else if (tB < bEnd) note = 'ماذا ألاحظ؟ أراقب لون الجزء المغموس من ورقة عبّاد الشّمس.';
        else note = 'أستنتج: تتلوّن ورقة عبّاد الشّمس باللّون الأزرق. يتفاعل أكسيد الكالسيوم مع الماء مشكّلاً هدروكسيد الكالسيوم وفق المعادلة: ' + eq('CaO(s) + H₂O(l) → Ca(OH)₂(aq)');
        return { ...steps(done, 2), note };
      },
    };
  },
};

/* ---------- تفاعلات الاتحاد: NH3 + HCl (p134) ---------- */
SC.nh3 = { type: 'union', cam: [0.99, 5.89, 8.38], target: [-0.19, 2.13, 0.0],
  cap: 'تفاعلات الاتّحاد – نشاط (ص 134): أقرّب أنبوباً يحتوي على غاز كلور الهدروجين عديم اللّون من أنبوب يحتوي على غاز النّشادر عديم اللّون. ماذا ألاحظ؟',
  build({ st }) {
    const root = new THREE.Group();
    const rk = rack(1); root.add(rk);
    const H = tubeT({ name: 'أنبوب يحتوي على غاز كلور الهدروجين HCl(g)' }); H.position.set(0, .125, 0); root.add(H);
    const NG = named(new THREE.Group(), 'أنبوب يحتوي على غاز النّشادر NH₃(g)'); root.add(NG);
    const N = makeTestTube({ name: 'أنبوب يحتوي على غاز النّشادر NH₃(g)' }); N.setLevel(0); N.rotation.z = Math.PI; NG.add(N);
    const clip = named(new THREE.Group(), 'ملقط أنابيب'); const wood = mat(0xa8805a, { roughness: .7 });
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(.24, .035, .05), wood); c1.position.set(-.16, -.15, 0);
    const c2 = new THREE.Mesh(new THREE.TorusGeometry(.095, .012, 8, 24), mat(0x8d949a, { metalness: .8, roughness: .3 })); c2.rotation.x = Math.PI / 2; c2.position.y = -.15;
    clip.add(c1, c2); NG.add(clip);
    const home = V(-.6, 1.5, 0), joined = V(0, .875 + .75 + .004, 0); NG.position.copy(home);
    const tN = tag('NH_{3(g)}'); tN.position.set(-.17, -.45, .05); NG.add(tN);
    const tH = tag('HCl_{(g)}'); tH.position.set(.22, .5, .05); root.add(tH);
    const tP = tag('NH_4Cl_{(s)}'); tP.position.set(.28, 1.0, .05); tP.visible = false; root.add(tP);
    const tex = softTex('rgba(255,255,255,.95)', 'rgba(255,255,255,0)'), puffs = [];
    for (let i = 0; i < 34; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 })); named(s, 'دخان أبيض من كلوريد الأمونيوم NH₄Cl(s)');
      const a = Math.random() * 6.28, r = Math.random() * .045, u = (Math.random() - .55) * .55;
      s.userData = { ...s.userData, a, r, u, t0: 1.7 + (Math.abs(u) / .3) * 1.6 + Math.random() * .5, sz: .05 + Math.random() * .05 };
      s.visible = false; root.add(s); puffs.push(s);
    }
    let t = -1; const end = 6;
    const join = () => { if (t < 0) { t = 0; st.step = 1; } };
    return {
      root, acts: { nh3Join: join },
      tap(hit) { let o = hit.object; while (o && o !== NG) o = o.parent; if (o === NG && t < 0) { join(); return true; } return false; },
      update(dt, time) {
        if (t < 0) { NG.position.copy(home); return; }
        t += dt; const k = ss(t, 0, 1.6); NG.position.lerpVectors(home, joined, k); NG.position.y += Math.sin(Math.PI * k) * .2;
        const Jy = .879;
        for (const s of puffs) {
          const u = s.userData, a = clamp((t - u.t0) / 1.4, 0, 1); s.visible = a > 0;
          if (!s.visible) continue;
          const drift = Math.sin(time * .7 + u.a) * .01;
          s.position.set(Math.cos(u.a + time * .2) * u.r + drift, Jy + u.u * (.4 + .6 * a), Math.sin(u.a + time * .2) * u.r);
          s.material.opacity = .55 * a; s.scale.setScalar(u.sz * (.5 + .5 * a));
        }
        tP.visible = t > 3.5;
      },
      readout() {
        let note;
        if (t < 0) note = 'في الأنبوب العلويّ غاز النّشادر، وفي الأنبوب السّفليّ غاز كلور الهدروجين، وكلاهما عديم اللّون. أقرّب الأنبوبين أحدهما من الآخر (أو أنقر على الأنبوب العلويّ).';
        else if (t < end) note = 'ماذا ألاحظ؟';
        else note = 'أستنتج: يتّحد النّشادر مع غاز كلور الهدروجين، فيتشكّل دخان أبيض من كلوريد الأمونيوم وفق المعادلة: ' + eq('NH₃(g) + HCl(g) → NH₄Cl(s)') + '. نتيجة: تفاعلات الاتّحاد هي التّغيّرات الكيميائيّة التي تتفاعل فيها عدّة موادّ، فتتشكّل مادّة واحدة.';
        return { ...steps(t >= end ? 1 : 0, 1), note };
      },
    };
  },
};

/* ---------- تفاعلات الاتحاد: Fe + S heated (p134 solved) ---------- */
SC.fes = { type: 'union', cam: [1.41, 6.68, 10.38], target: [0, 2.18, 0.36],
  cap: 'تفاعلات الاتّحاد – تطبيق محلول (ص 134): يتفاعل الحديد مع الكبريت بالحرارة مشكّلاً كبريتيد الحديد. أسخّن المزيج وأراقب ما يحدث.',
  build({ st }) {
    const root = new THREE.Group();
    root.add(stand(-.38, -.02, 1.45, [0, 1.3, 0]));
    const T = tubeT(); T.position.set(0, .98, 0); root.add(T);
    const B = makeBurner(); B.setOn(false); root.add(B);
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
    c.fillStyle = '#d4bc45'; c.fillRect(0, 0, 64, 64); for (let i = 0; i < 260; i++) { c.fillStyle = i % 3 ? '#6b6f73' : '#4f5357'; c.fillRect(Math.random() * 64, Math.random() * 64, 2, 2); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const mix = named(new THREE.Group(), 'مزيج الحديد والكبريت'); T.add(mix); const slices = [];
    for (let j = 0; j < 5; j++) {
      const m = new THREE.MeshStandardMaterial({ map: tex, roughness: .95, emissive: 0xa02a0e, emissiveIntensity: 0 });
      const geo = j === 0 ? new THREE.SphereGeometry(.076, 20, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2) : new THREE.CylinderGeometry(.076, .076, .034, 20);
      const s = new THREE.Mesh(geo, m); s.position.y = j === 0 ? .012 : .012 + .017 + (j - 1) * .034; mix.add(s); slices.push(s);
    }
    const dish = (x, col, name, f) => { const d = named(new THREE.Group(), name); d.position.set(x, 0, .4); root.add(d);
      const gl = new THREE.Mesh(new THREE.CylinderGeometry(.15, .13, .03, 32), glassMat()); gl.position.y = .015;
      const pile = new THREE.Mesh(new THREE.SphereGeometry(.11, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(col, { roughness: .95 })); pile.scale.y = .45; pile.position.y = .01;
      d.add(gl, pile); const tg = tag(f); tg.position.set(x, .03, .62); root.add(tg); };
    dish(-.6, 0x5f6368, 'الحديد Fe(s)', 'Fe_{(s)}'); dish(.6, 0xe8c547, 'الكبريت S(s)', 'S_{(s)}');
    const tP = tag('FeS_{(s)}'); tP.position.set(.25, 1.0, .05); tP.visible = false; root.add(tP);
    let t = -1; const end = 7.2;
    return {
      root, acts: { fesHeat() { if (t < 0) { t = 0; st.step = 1; B.setOn(true); } } },
      update(dt) {
        B.update(dt); if (t < 0) return; t += dt;
        slices.forEach((s, j) => { const sj = 1.4 + j * .9, gl = ss(t, sj, sj + .4) * (1 - ss(t, sj + .9, sj + 1.8)), cv_ = ss(t, sj + .3, sj + 1.2);
          s.material.color.copy(mixHex(0xffffff, 0x333333, cv_)); s.material.emissiveIntensity = 1.1 * gl; });
        if (t > end) B.setOn(false); tP.visible = t > end - .5;
      },
      readout() {
        let note;
        if (t < 0) note = 'مزيج من الحديد والكبريت في أنبوب اختبار. أسخّن المزيج.';
        else if (t < end) note = 'أراقب ما يحدث للمزيج عند تسخينه.';
        else note = 'الحل: ' + eq('Fe(s) + S(s) —Δ→ FeS(s)') + '  تفاعل اتّحاد.';
        return { ...steps(t >= end ? 1 : 0, 1), note };
      },
    };
  },
};

/* ---------- تفاعلات التفكك: electrolysis of water (pp 135-136) ---------- */
function invTube(name, r = .07, h = .72) {
  const g = named(new THREE.Group(), name), L = h - r;
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 28, 1, true), glassMat()); wall.position.y = L / 2;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), glassMat()); cap.position.y = L;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r, .007, 8, 28), glassMat()); rim.rotation.x = Math.PI / 2;
  g.add(wall, cap, rim);
  for (let i = 1; i <= 6; i++) { const tk = new THREE.Mesh(new THREE.BoxGeometry(.035, .004, .003), basic(0x33413c, { opacity: .7 })); tk.position.set(0, L + r * .9 - i * .09, r + .002); g.add(tk); }
  const wM = liquidMat(LIQ.water); wM.opacity = .55;
  const water = new THREE.Mesh(new THREE.CylinderGeometry(r * .93, r * .93, 1, 24), wM); g.add(water);
  const wcap = new THREE.Mesh(new THREE.SphereGeometry(r * .93, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), wM); wcap.position.y = L; g.add(wcap);
  const inner = L + r * .9;
  g.inner = inner;
  g.setGas = len => { wcap.visible = len < .001; const wl = clamp(inner - len, 0, L); water.scale.y = Math.max(.001, wl); water.position.y = wl / 2; water.visible = wl > .002; };
  g.empty = () => { water.visible = wcap.visible = false; };
  g.setGas(0); return g;
}
SC.water = { type: 'decomp', cam: [0.52, 5.78, 9.59], target: [-0.78, 1.6, 0.3],
  cap: 'تفاعلات التّفكّك – أجرّب وأستنتج (ص 135): أنفّذ خطوات التّجربة بالتّرتيب، ثمّ أغلق الدّارة وأراقب الأنبوبين. ماذا ألاحظ؟',
  build({ st, repaint }) {
    const root = new THREE.Group();
    const base = named(new THREE.Mesh(new THREE.BoxGeometry(1.0, .22, .9), mat(0x4a3a2c, { roughness: .7 })), 'حامل وعاء فولتا'); base.position.y = .11; root.add(base);
    const VB = makeBeaker({ r: .42, h: .62, graduated: false, name: 'وعاء فولتا' }); VB.position.y = .22; VB.setLevel(0); root.add(VB);
    const plug = named(new THREE.Mesh(new THREE.CylinderGeometry(.405, .405, .05, 40), mat(0x2b2b2b, { roughness: .8 })), 'سدادة مطّاطيّة'); plug.position.y = .025; VB.add(plug);
    const eM = mat(0xd9dde0, { metalness: .9, roughness: .25 });
    const E1 = named(new THREE.Mesh(new THREE.CylinderGeometry(.013, .013, .26, 12), eM), 'مسرى متّصل بالقطب السّالب'); E1.position.set(-.16, .18, 0); VB.add(E1);
    const E2 = named(new THREE.Mesh(new THREE.CylinderGeometry(.013, .013, .26, 12), eM), 'مسرى متّصل بالقطب الموجب'); E2.position.set(.16, .18, 0); VB.add(E2);
    const tipY = .22 + .31, surf = () => .22 + VB.top();
    const TH = invTube('أنبوب اختبار فوق القطب السّالب'), TO = invTube('أنبوب اختبار فوق القطب الموجب');
    const hH = V(-.16, .3, 0), hO = V(.16, .3, 0), up = 1.15;
    TH.position.set(-.16, up, 0); TO.position.set(.16, up, 0); root.add(TH, TO);
    const post = x => { const p = named(new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .05, 14), mat(0xc9a14a, { metalness: 1, roughness: .3 })), 'مربط المسرى'); p.rotation.x = Math.PI / 2; p.position.set(x, .12, .47); root.add(p); };
    post(-.16); post(.16);
    const bat = makeBattery(); bat.scale.setScalar(.4); bat.position.set(-1.05, 0, .45); named(bat, 'منبع تيّار مستمرّ (بطارية)'); root.add(bat);
    const sw = makeSwitch(); sw.userData.toggle = false; sw.scale.setScalar(.3); sw.position.set(.55, 0, .78); root.add(sw);
    const bp = V(-1.17, .37, .45), bn = V(-.93, .37, .45), sa = V(.37, .09, .78), sb = V(.73, .09, .78);
    cable(root, [bn, V(-.85, .5, .5), V(-.55, .16, .5), V(-.16, .12, .49)], 0x1e1e1e, .016);
    cable(root, [bp, V(-1.25, .55, .6), V(-.8, .05, .9), V(.1, .04, .9), sa], 0xb5332b, .016);
    cable(root, [sb, V(.85, .2, .72), V(.5, .15, .56), V(.16, .12, .49)], 0xb5332b, .016);
    const lp = tag('القطب الموجب', { h: .055 }); lp.position.set(-1.27, .52, .5); root.add(lp);
    const ln = tag('القطب السّالب', { h: .055 }); ln.position.set(-.8, .52, .5); root.add(ln);
    // acid bottle + dropper
    const bot = named(new THREE.Group(), 'محلول حمضيّ'); bot.position.set(.95, 0, -.3); root.add(bot);
    const bg = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .22, 24), glassMat()); bg.position.y = .11;
    const bl = new THREE.Mesh(new THREE.CylinderGeometry(.074, .074, .14, 24), liquidMat(0xf4f1e2)); bl.position.y = .08; bot.add(bg, bl);
    const dr = named(new THREE.Group(), 'قطّارة فيها محلول الحمض');
    const dg = new THREE.Mesh(new THREE.CylinderGeometry(.016, .008, .28, 12), glassMat()); dg.position.y = .14;
    const dbulb = new THREE.Mesh(new THREE.SphereGeometry(.03, 14, 10), mat(0xb03a2e, { roughness: .6 })); dbulb.scale.y = 1.4; dbulb.position.y = .3; dr.add(dg, dbulb);
    const drHome = V(.95, .1, -.3); dr.position.copy(drHome); root.add(dr);
    const DK = [[0, drHome], [.6, V(.95, .55, -.3)], [1.4, V(.12, .95, .12)], [3.0, V(.12, .95, .12)], [3.8, V(.95, .55, -.3)], [4.4, drHome]];
    const drops = [0, 1, 2].map(() => { const d = new THREE.Mesh(new THREE.SphereGeometry(.012, 10, 8), liquidMat(0xf4f1e2)); d.visible = false; named(d, 'قطرة من محلول الحمض'); root.add(d); return d; });
    const bH = bubbles(36, .03), bO = bubbles(24, .03); root.add(bH, bO);
    const spl = splint(); spl.visible = false; root.add(spl);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex('rgba(255,214,140,1)', 'rgba(255,170,80,0)'), transparent: true, depthWrite: false, opacity: 0 })); root.add(flash);
    const tPop = tag('صوت فرقعة', { h: .06 }), tGlow = tag('يشتدّ توهّج عود الثّقاب', { h: .06 }); tPop.visible = tGlow.visible = false; root.add(tPop, tGlow);
    const tH2 = tag('غاز الهدروجين H₂', { h: .06 }), tO2 = tag('غاز الأكسجين O₂', { h: .06 }); tH2.visible = tO2.visible = false; root.add(tH2, tO2);
    let t1 = -1, t2 = -1, vH = 0, vO = 0, test = null, tt = 0, outH = false, outO = false; const G = .03, VMAX = 20;
    const sideH = V(-.62, .9, .3), sideO = V(.62, .9, .3);
    const setGas = () => { st.gasOk = vH >= 6; };
    const startTest = w => { if (test || !(vH >= 6)) return; test = w; tt = 0; spl.visible = true; spl.outer.material.color.setHex(0xf0953a); spl.flame.scale.setScalar(1); };
    const pv = V();
    return {
      root,
      acts: {
        w1() { if (st.step === 0) { st.step = 1; t1 = 0; } },
        w2() { if (st.step === 1) { st.step = 2; t2 = 0; } },
        wOn() { if (st.step >= 2) { st.cur = true; if (st.step === 2) st.step = 3; } },
        wOff() { st.cur = false; },
        testH() { if (!st.th) { startTest('H'); } },
        testO() { if (!st.to) { startTest('O'); } },
      },
      tap(hit) { let o = hit.object; while (o && o !== sw) o = o.parent; if (o === sw && st.step >= 2) { st.cur = !st.cur; if (st.step === 2) st.step = 3; repaint(); return true; } return false; },
      update(dt, time) {
        stepSwitch(sw, !!st.cur, dt);
        if (t1 >= 0) { t1 += dt; VB.setLevel(.84 * ss(t1, 0, 2)); const k = ss(t1, 2, 3.4);
          if (!outH) TH.position.set(-.16, lerp(up, hH.y, k), 0); if (!outO) TO.position.set(.16, lerp(up, hO.y, k), 0); }
        if (t2 >= 0) { t2 += dt; kf(dr.position, t2, DK); drops.forEach((d, i) => { const a = t2 - (1.6 + i * .45), y = .95 - .02 - a * a * 4.9; d.visible = a > 0 && y > surf(); d.position.set(.12, y, .12); }); }
        const running = st.cur && st.step >= 3 && t1 > 3.4;
        if (running) { if (!outH) vH = Math.min(VMAX, vH + dt * 1.1); if (!outO) vO = Math.min(VMAX / 2, vO + dt * .55); const was = st.gasOk; setGas(); if (st.gasOk !== was) repaint(); }
        if (!outH) TH.setGas(vH * G); if (!outO) TO.setGas(vO * G);
        const rate = running ? 1 : 0;
        bH.step(dt, rate, tipY, outH ? surf() : Math.min(surf() + .3, TH.position.y + TH.inner - vH * G), -.16, 0);
        bO.step(dt, rate * .55, tipY, outO ? surf() : Math.min(surf() + .3, TO.position.y + TO.inner - vO * G), .16, 0);
        if (test) {
          tt += dt; const isH = test === 'H', T = isH ? TH : TO, from = isH ? hH : hO, side = isH ? sideH : sideO;
          kf(T.position, tt, [[0, from], [.8, V(from.x, .95, 0)], [1.5, side]]);
          const mouth = T.position; spl.position.copy(kf(pv, tt, [[1.2, V(side.x - .35 * Math.sign(side.x), .5, .45)], [2.1, V(mouth.x, mouth.y - .06, mouth.z)]]));
          spl.flame.scale.setScalar(1 + .9 * Math.sin(time * 30) * .05);
          if (isH) {
            const a = (tt - 2.2) / .35; flash.position.set(mouth.x, mouth.y - .02, mouth.z); flash.material.opacity = a > 0 && a < 1 ? 1 - a : 0; flash.scale.setScalar(.05 + .3 * clamp(a, 0, 1));
            if (tt > 2.2 && !st.th) { st.th = true; outH = true; TH.empty(); tPop.position.set(mouth.x - .3, mouth.y + .3, .3); tPop.visible = true; tH2.position.set(mouth.x - .3, mouth.y + .4, .3); tH2.visible = true; repaint(); }
          } else {
            const g = ss(tt, 2.2, 3.2); spl.flame.scale.setScalar(1 + 1.3 * g); spl.outer.material.color.copy(mixHex(0xf0953a, 0xffc35a, g));
            if (tt > 2.4 && !st.to) { st.to = true; outO = true; TO.empty(); tGlow.position.set(mouth.x + .3, mouth.y + .3, .3); tGlow.visible = true; tO2.position.set(mouth.x + .3, mouth.y + .4, .3); tO2.visible = true; repaint(); }
          }
          if (tt > 3.6) { test = null; spl.visible = false; }
        }
      },
      readout() {
        const vols = `حجم الغاز فوق القطب السّالب ${eq(vH.toFixed(1) + ' mL')}، وفوق القطب الموجب ${eq(vO.toFixed(1) + ' mL')}.`;
        let note;
        if (st.step === 0) note = 'أدوات التّجربة: وعاء فولتا – ماء مقطّر – محلول حمضيّ – منبع تيّار مستمرّ – أنبوبا اختبار. أبدأ بالخطوة الأولى.';
        else if (st.step === 1) note = 'أضيف قطرات من محلول الحمض إلى الوعاء.';
        else if (st.step === 2) note = 'أغلق الدّارة بالضّغط على القاطعة، ماذا ألاحظ؟';
        else if (st.th && st.to) note = 'أستنتج: يتفكّك الماء في وعاء فولتا إلى عناصره الأوّليّة وفق التّفاعل: ' + eq('2H₂O(l) → 2H₂(g) + O₂(g)') + '. يشتدّ توهّج عود الثّقاب عند تقريبه من الأنبوب الذي يحتوي على غاز الأكسجين، بينما يحدث صوت فرقعة عند تقريبه من الأنبوب الذي يحتوي على غاز الهدروجين.';
        else if (st.th) note = 'حدث صوت فرقعة عند تقريب عود الثّقاب المشتعل من الأنبوب فوق القطب السّالب. أكشف عن الغاز في الأنبوب الآخر.';
        else if (st.to) note = 'اشتدّ توهّج عود الثّقاب عند تقريبه من الأنبوب فوق القطب الموجب. أكشف عن الغاز في الأنبوب الآخر.';
        else if (!st.cur) note = 'الدّارة مفتوحة: لا تتصاعد فقاعات. ' + vols;
        else if (vH < 6) note = 'تتصاعد فقاعات غازيّة عند المسريين وتتجمّع في أعلى الأنبوبين، فينخفض مستوى الماء فيهما. ' + vols;
        else note = vols + ' ألاحظ أنّ حجم الغاز فوق القطب السّالب ضعف حجم الغاز فوق القطب الموجب. أكشف عن الغازين بتقريب عود ثقاب مشتعل.';
        return { cap: 'حجم الغاز المتجمّع فوق القطب السّالب', value: +vH.toFixed(1), unit: 'mL', formula: '', note, meter: vH / VMAX };
      },
    };
  },
};

/* ---------- تفاعلات التفكك: heating CaCO3 (p136) ---------- */
SC.caco3 = { type: 'decomp', cam: [0.84, 5.07, 7.57], target: [-0.22, 1.67, 0],
  cap: 'تفاعلات التّفكّك – نشاط (ص 136): عند تسخين كربونات الكالسيوم إلى درجة حرارة معيّنة، ينطلق غاز يعكّر رائق الكلس. أسخّن الأنبوب وأراقب رائق الكلس.',
  build({ st }) {
    const root = new THREE.Group();
    root.add(stand(-1.0, -.02, 1.3, [-.36, .93, 0]));
    const T = tubeT({ name: 'أنبوب اختبار فيه كربونات الكالسيوم' }); T.position.set(-.62, .95, 0); T.rotation.z = -1.62; root.add(T);
    const pw = named(new THREE.Mesh(new THREE.BoxGeometry(.05, .24, .1), mat(0xf6f5f0, { roughness: .95 })), 'كربونات الكالسيوم CaCO₃(s)'); pw.position.set(.03, .15, 0); T.add(pw);
    const stp = named(new THREE.Mesh(new THREE.CylinderGeometry(.092, .075, .07, 20), mat(0x7a3b2e, { roughness: .8 })), 'سدادة'); stp.position.y = .76; T.add(stp);
    const B = makeBurner(); B.position.set(-.47, 0, 0); B.setOn(false); root.add(B);
    const path = new THREE.CatmullRomCurve3([V(.17, .912, 0), V(.36, .91, 0), V(.55, .97, 0), V(.7, 1.04, 0), V(.78, .95, 0), V(.78, .65, 0), V(.78, .3, 0)]);
    const dt_ = named(new THREE.Mesh(new THREE.TubeGeometry(path, 80, .013, 10), new THREE.MeshPhysicalMaterial({ color: 0xeaf4f6, roughness: .05, transparent: true, opacity: .45 })), 'أنبوب توصيل'); root.add(dt_);
    const rk = rack(1); rk.position.x = .78; root.add(rk);
    const LW = tubeT({ name: 'رائق الكلس' }); LW.position.set(.78, .125, 0); LW.setLevel(.55); LW.setColor(COL.lime); LW.setOpacity(.45); root.add(LW);
    const bb = bubbles(26, .03, .01); root.add(bb);
    const t1 = tag('CaCO_{3(s)}'); t1.position.set(-.5, 1.17, .05); root.add(t1);
    const t2 = tag('رائق الكلس'); t2.position.set(1.06, .4, .05); root.add(t2);
    let t = -1; const end = 10;
    return {
      root, acts: { caco3Heat() { if (t < 0) { t = 0; st.step = 1; B.setOn(true); } } },
      update(dt) {
        B.update(dt); const run = t >= 0; if (run) t += dt;
        const rate = run ? ss(t, 2, 3) * (1 - ss(t, end - .5, end)) : 0;
        bb.step(dt, rate, .3, LW.liqTop(), .78, 0);
        const mk = run ? ss(t, 3.5, 9) : 0; LW.setColor(mixHex(COL.lime, COL.milky, mk).getHex()); LW.setOpacity(.45 + .45 * mk);
        if (run && t > end) B.setOn(false);
      },
      readout() {
        let note;
        if (t < 0) note = 'أنبوب اختبار فيه كربونات الكالسيوم، يخرج منه أنبوب توصيل يغوص في رائق الكلس. أسخّن الأنبوب.';
        else if (t < 5) note = 'ماذا ألاحظ؟ أراقب رائق الكلس.';
        else if (t < end) note = 'ينطلق غاز يعكّر رائق الكلس.';
        else note = 'أستنتج: تتفكّك كربونات الكالسيوم إلى أكسيد الكالسيوم وغاز ثنائي أكسيد الكربون، والذي يعكّر رائق الكلس وفق المعادلة: ' + eq('CaCO₃(s) —Δ→ CaO(s) + CO₂(g)') + '. نتيجة: تفاعلات التّفكّك هي التّغيّرات الكيميائيّة التي تتفكّك فيها مادّة واحدة إلى عدّة موادّ.';
        return { ...steps(t >= end ? 1 : 0, 1), note };
      },
    };
  },
};

/* ---------- تفاعلات الإزاحة: iron nail in CuSO4, copper in FeSO4 (pp 137-138) ---------- */
SC.nail = { type: 'disp', cam: [-0.16, 4.59, 7.37], target: [-1.12, 1.5, 0.5],
  cap: 'تفاعلات الإزاحة – أجرّب وأستنتج (ص 137-138): أغمس مسمار الحديد في محلول مائي لكبريتات النّحاس ذي اللّون الأزرق، وأتركه فترة من الزّمن، ثمّ أكرّر التّجربة بغمس صفيحة النّحاس في محلول كبريتات الحديد II. ماذا ألاحظ؟',
  build({ st, ctx, repaint }) {
    const root = new THREE.Group();
    const rk = rack(2, .36); root.add(rk);
    const T1 = tubeT({ name: 'محلول كبريتات النّحاس CuSO₄(aq)' }); T1.position.set(-.18, .125, 0); T1.setLevel(.72); T1.setColor(COL.cuso4); root.add(T1);
    const T2 = tubeT({ name: 'محلول كبريتات الحديد II FeSO₄(aq)' }); T2.position.set(.18, .125, 0); T2.setLevel(.72); T2.setColor(COL.feso4); T2.setOpacity(.6); root.add(T2);
    const nail = named(new THREE.Group(), 'مسمار حديد'), steel = mat(0x8d9399, { metalness: .8, roughness: .35 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, .62, 12), steel); shaft.position.y = .36;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .014, 20), steel); head.position.y = .675;
    const tipC = new THREE.Mesh(new THREE.ConeGeometry(.011, .05, 12), steel); tipC.rotation.x = Math.PI; tipC.position.y = .025;
    nail.add(shaft, head, tipC);
    const depM = mat(COL.copper, { roughness: .95, transparent: true, opacity: 0 });
    const dep = named(new THREE.Mesh(new THREE.CylinderGeometry(.0135, .0135, .46, 14), depM), 'طبقة من النّحاس الأحمر'); dep.position.y = .25; nail.add(dep);
    const depT = new THREE.Mesh(new THREE.ConeGeometry(.0135, .052, 12), depM); depT.rotation.x = Math.PI; depT.position.y = .025; nail.add(depT);
    const NF = 70, flakes = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.007, 0), mat(COL.copper, { roughness: 1 }), NF); flakes.frustumCulled = false; named(flakes, 'طبقة من النّحاس الأحمر'); nail.add(flakes);
    const FP = Array.from({ length: NF }, () => ({ a: Math.random() * 6.28, y: .03 + Math.random() * .43, s: Math.random(), r: .6 + Math.random() * .9 }));
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), sv = V(), pv = V();
    const nailHome = V(-.75, .015, .3); nail.rotation.z = Math.PI / 2; nail.position.copy(nailHome); root.add(nail);
    const NK = [[0, nailHome], [.7, V(-.16, 1.15, 0)], [1.3, V(-.16, .16, 0)]];
    const cu = named(new THREE.Mesh(new THREE.BoxGeometry(.05, .5, .008), mat(0xb87333, { metalness: .6, roughness: .35 })), 'صفيحة النّحاس'); const cuHome = V(.75, .004, .3);
    cu.rotation.x = -Math.PI / 2; cu.position.copy(cuHome); root.add(cu);
    const CK = [[0, cuHome], [.7, V(.18, 1.2, 0)], [1.3, V(.18, .43, 0)]];
    const tg1 = tag('CuSO_{4(aq)}'), tg2 = tag('FeSO_{4(aq)}'); tg1.position.set(-.3, .03, .3); tg2.position.set(.3, .03, .3); root.add(tg1, tg2);
    // ionic view near the nail surface
    const mg = magnifier(['Cu2+', 'SO42-', 'Fe', 'Fe2+', 'Cu']); mg.position.set(-1.0, .78, .1); root.add(mg);
    const R = mg.R, cuI = ionSet(mg, 'Cu2+', 6), so = ionSet(mg, 'SO42-', 6), wall = [], left = [];
    for (let r = 0; r < 7; r++) for (let c = 0; c < 2; c++) { const m = ionMesh('Fe'); const p = { x: -.33 + c * .065, y: -.21 + r * .07 }; m.position.set(p.x, p.y, .03); mg.inner.add(m); if (c === 1 && r > 0 && r < 7) left.push({ m, p, w: null }); wall.push(m); }
    const surfFe = left.slice(0, 6).map((o, i) => ({ ...o, w: { x: o.p.x, y: o.p.y, vx: .05 + Math.random() * .03, vy: (Math.random() - .5) * .06 }, i }));
    cuI.forEach((o, i) => { o.slot = { x: surfFe[i].p.x, y: surfFe[i].p.y }; });
    let tN = -1, tC = -1, waiting = false, tNail = 0, tCu = 0, uiT = 0;
    st.ions = !!st.ions;
    return {
      root,
      acts: {
        dipNail() { if (!st.nail) { st.nail = true; tN = 0; st.t = 0; tNail = 0; } },
        dipCu() { if (!st.cuIn) { st.cuIn = true; tC = 0; tCu = st.t; } },
        wait() { waiting = true; },
      },
      update(dt, time) {
        if (waiting) { st.t = Math.min(60, st.t + dt * 7); if (st.t >= 60) { waiting = false; repaint(); } uiT -= dt; if (uiT <= 0) { uiT = .2; repaint(); } }
        if (tN >= 0) { tN += dt; kf(nail.position, tN, NK); nail.rotation.z = lerp(Math.PI / 2, -.08, ss(tN, 0, .7)); }
        if (tC >= 0) { tC += dt; kf(cu.position, tC, CK); cu.rotation.x = -Math.PI / 2 * (1 - ss(tC, 0, .7)); }
        const te = st.nail && tN > 1.3 ? Math.max(0, st.t - tNail) : 0;
        const pd = 1 - Math.exp(-te / 6), pc = 1 - Math.exp(-te / 22);
        depM.opacity = .95 * ss(pd, .05, .5); depM.color.copy(mixHex(0x8d9399, COL.copper, ss(pd, 0, .4)));
        for (let i = 0; i < NF; i++) { const f = FP[i], s = clamp((pd - f.s * .7) * 3, 0, 1) * f.r; e4.set(f.a, f.y * 40, f.s * 6); q4.setFromEuler(e4); sv.setScalar(s); pv.set(Math.cos(f.a) * .014, f.y, Math.sin(f.a) * .014); m4.compose(pv, q4, sv); flakes.setMatrixAt(i, m4); }
        flakes.instanceMatrix.needsUpdate = true;
        T1.setColor(mixHex(COL.cuso4, COL.feso4, pc).getHex()); T1.setOpacity(.78 - .18 * pc);
        // ions
        mg.visible = !!st.ions;
        if (mg.visible) {
          mg.quaternion.copy(ctx.camera.quaternion);
          const k = te > 0 ? pd : 0;
          wall.forEach(m => { m.visible = st.nail; });
          cuI.forEach((o, i) => { o.k = clamp(k * 7 - i, 0, 1); const done = o.k >= 1; o.m.recolor(done ? ION.Cu.p[0][0] : ION['Cu2+'].p[0][0], done ? ION.Cu.n : ION['Cu2+'].n); });
          placeIons(cuI, dt, R); placeIons(so, dt, R);
          surfFe.forEach((o, i) => { const leave = st.nail && clamp(k * 7 - i, 0, 1) > .05; if (leave) { stepW(o.w, dt, R * .85); o.m.recolor(ION['Fe2+'].p[0][0], ION['Fe2+'].n); o.m.position.set(o.w.x, o.w.y, .03); } else { o.m.recolor(ION.Fe.p[0][0], ION.Fe.n); o.m.position.set(o.p.x, o.p.y, .03); } });
        }
      },
      readout() {
        const te = st.nail ? Math.max(0, st.t - tNail) : 0, pc = 1 - Math.exp(-te / 22);
        let note;
        if (!st.nail) note = 'أدوات التّجربة: محلول كبريتات النّحاس – مسمار حديد – قطعة نحاس – محلول كبريتات الحديد II – أنابيب اختبار. أغمس مسمار الحديد في محلول كبريتات النّحاس.';
        else if (te < 3) note = 'أترك المسمار فترة من الزّمن: أحرّك مؤشّر الزّمن أو أضغط «أترك الأنبوبين فترة من الزّمن». ماذا ألاحظ؟';
        else if (pc < .6) note = 'تترسّب طبقة حمراء على مسمار الحديد، ويبدأ اللّون الأزرق بالزّوال.';
        else if (!st.cuIn) note = 'زال اللّون الأزرق وتشكّل اللّون الأخضر، وترسّبت طبقة حمراء على مسمار الحديد. أكرّر التّجربة بغمس صفيحة النّحاس في محلول كبريتات الحديد II.';
        else if (tC < 5) note = 'أترك صفيحة النّحاس فترة من الزّمن في محلول كبريتات الحديد II، ماذا ألاحظ؟';
        else note = 'أستنتج: في التّجربة الأولى استطاع الحديد أن يُزيح أيونات النّحاس ' + eq('Cu²⁺(aq)') + ' ذات اللّون الأزرق لتتشكّل أيونات الحديد II ' + eq('Fe²⁺(aq)') + ' ذات اللّون الأخضر؛ لأنّ الحديد أكثر نشاطاً كيميائيّاً من النّحاس، فتترسّب طبقة من النّحاس الأحمر على قطعة الحديد: ' + eq('Fe(s) + CuSO₄(aq) → FeSO₄(aq) + Cu(s)') + '. في التّجربة الثّانية لم يحدث تفاعل كيميائيّ لأنّ النّحاس أقلّ نشاطاً كيميائيّاً من الحديد، وبالتّالي لا يمكن أن يزيحه: ' + eq('Cu(s) + FeSO₄(aq) →') + ' لا يحدث التّفاعل. تفاعلات الإزاحة: هي التّفاعلات التي يحلّ فيها عنصر نشيط كيميائيّاً محلّ عنصر أقلّ نشاطاً كيميائيّاً منه.';
        return { cap: 'الزّمن المنقضي', value: Math.round(st.t), unit: 'min', formula: '', note, meter: st.t / 60 };
      },
    };
  },
};

/* ---------- تفاعلات الإزاحة: Zn in HCl (p139 solved) ---------- */
SC.zn = { type: 'disp', cam: [0.77, 3.22, 4.92], target: [0.1, 1.1, 0.19],
  cap: 'تفاعلات الإزاحة – تطبيق محلول (ص 139): عند غمس قطعة من الزّنك في محلول حمض كلور الماء تنطلق فقاعات غازيّة مع تآكل الزّنك.',
  build({ st }) {
    const root = new THREE.Group();
    const rk = rack(1); root.add(rk);
    const T = tubeT({ name: 'محلول حمض كلور الماء HCl(aq)' }); T.position.set(0, .125, 0); T.setLevel(.6); T.setOpacity(.45); root.add(T);
    const pts = []; for (let i = 0; i <= 120; i++) { const a = i / 120 * Math.PI * 7; pts.push(V(Math.cos(a) * .045, i / 120 * .26, Math.sin(a) * .045)); }
    const znM = mat(0x9aa4ad, { metalness: .7, roughness: .4 });
    const zn = named(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, .011, 8), znM), 'قطعة من الزّنك Zn(s)');
    const znHome = V(.55, .05, .25); zn.rotation.z = Math.PI / 2; zn.position.copy(znHome); root.add(zn);
    const ZK = [[0, znHome], [.7, V(0, 1.15, 0)], [1.4, V(0, .17, 0)]];
    const bb = bubbles(60, .1, .01); root.add(bb);
    const tg1 = tag('HCl_{(aq)}'); tg1.position.set(.22, .03, .3); root.add(tg1);
    const tg2 = tag('Zn_{(s)}'); tg2.position.set(.55, .03, .45); root.add(tg2);
    const tg3 = tag('H_{2(g)}'); tg3.position.set(.18, 1.02, .05); tg3.visible = false; root.add(tg3);
    let t = -1; const end = 5;
    return {
      root, acts: { dipZn() { if (t < 0) { t = 0; st.step = 1; } } },
      update(dt) {
        if (t >= 0) { t += dt; kf(zn.position, t, ZK); zn.rotation.z = Math.PI / 2 * (1 - ss(t, 0, .7)); tg2.position.copy(zn.position).add(V(.2, .02, .2)); tg2.visible = t < .3; }
        const on = t > 1.4 ? 1 : 0, wear = t > 1.4 ? 1 - Math.exp(-(t - 1.4) / 40) : 0;
        zn.scale.set(1 - .3 * wear, 1, 1 - .3 * wear); znM.color.copy(mixHex(0x9aa4ad, 0x6f777e, wear * 2));
        bb.step(dt, on * (1 - .5 * wear), .18, T.liqTop(), 0, 0, .4); tg3.visible = t > 3;
      },
      readout() {
        let note;
        if (t < 0) note = 'أغمس قطعة الزّنك في محلول حمض كلور الماء.';
        else if (t < end) note = 'ماذا ألاحظ؟';
        else note = 'تنطلق فقاعات غازيّة مع تآكل الزّنك. الحل: 1. يحدث تفاعل إزاحة وفق المعادلة: ' + eq('Zn(s) + 2HCl(aq) → ZnCl₂(aq) + H₂(g)') + '. 2. يحدث التّفاعل لأنّ الزّنك أكثر نشاطاً كيميائيّاً من الهدروجين فيزيحه ويحلّ محلّه.';
        return { ...steps(t >= end ? 1 : 0, 1), note };
      },
    };
  },
};

/* ---------- تفاعلات الإزاحة: activity series (p139), pick metal + solution ---------- */
const SERIES = ['Au', 'Hg', 'Ag', 'Cu', 'H', 'Pb', 'Fe', 'Zn', 'Mn', 'Al', 'Mg', 'Na', 'Ca', 'Ba', 'K', 'Li'];   // book order, activity increases to the right
const PALE = new Set(['Cu', 'H', 'Fe', 'Zn']);
const METALS = [
  { s: 'Au', n: 'الذّهب', c: 0xd4af37 }, { s: 'Ag', n: 'الفضّة', c: 0xcfd3d6, f: 1 }, { s: 'Cu', n: 'النّحاس', c: 0xb87333 },
  { s: 'Pb', n: 'الرّصاص', c: 0x70757b }, { s: 'Fe', n: 'الحديد', c: 0x7d8388 }, { s: 'Zn', n: 'الزّنك', c: 0xa7b0b8 },
  { s: 'Al', n: 'الألمنيوم', c: 0xd3d7db }, { s: 'Mg', n: 'المغنزيوم', c: 0xc2c6ca },
];
const SOLS = [
  { m: 'MgSO_4', t: 'MgSO₄', n: 'محلول كبريتات المغنزيوم', el: 'Mg', en: 'المغنزيوم', c: COL.water },
  { m: 'ZnSO_4', t: 'ZnSO₄', n: 'محلول كبريتات الزّنك', el: 'Zn', en: 'الزّنك', c: COL.water },
  { m: 'FeSO_4', t: 'FeSO₄', n: 'محلول كبريتات الحديد II', el: 'Fe', en: 'الحديد', c: COL.feso4 },
  { m: 'CuSO_4', t: 'CuSO₄', n: 'محلول كبريتات النّحاس', el: 'Cu', en: 'النّحاس', c: COL.cuso4 },
  { m: 'AgNO_3', t: 'AgNO₃', n: 'محلول نترات الفضّة', el: 'Ag', en: 'الفضّة', c: COL.water, f: 1 },
  { m: 'HCl', t: 'HCl', n: 'محلول حمض كلور الماء', el: 'H', en: 'الهدروجين', c: COL.water },
];
const DEP = { Cu: COL.copper, Ag: 0xdadcdc, Fe: 0x4a4e52, Zn: 0x8b939a };
// pairs asked in the lesson's own questions (pp 140, 143, 144, 145): the lab never shows their result
const LOCK = new Set(['Fe|Zn', 'Al|H', 'Au|H', 'Cu|H', 'Fe|H', 'Zn|Fe', 'Ag|Fe', 'Au|Fe', 'Mg|Cu', 'Cu|Ag', 'Al|Ag']);
const pairOf = st => ({ M: METALS[clamp(st.metal | 0, 0, METALS.length - 1)], S: SOLS[clamp(st.sol | 0, 0, SOLS.length - 1)] });
const isLocked = st => { const { M, S } = pairOf(st); return LOCK.has(M.s + '|' + S.el); };
SC.series = { type: 'disp', cam: [1.43, 6.8, 9.73], target: [0, 2.22, -0.46],
  cap: 'تفاعلات الإزاحة – إضاءة (ص 139): رُتّبت العناصر بحسب نشاطها الكيميائيّ. أختار معدناً ومحلولاً بالنّقر عليهما، وأتوقّع: هل يحدث تفاعل إزاحة؟ ثمّ أغمس المعدن في المحلول.',
  build({ st, repaint }) {
    const root = new THREE.Group();
    const W = 1620, H = 600, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
    const btex = new THREE.CanvasTexture(cv); btex.colorSpace = THREE.SRGBColorSpace; btex.anisotropy = 8;
    const x0 = 60, tw = (W - 120) / 16, y0 = 110, th = 90;
    const draw = () => {
      const { M, S } = pairOf(st), mi = SERIES.indexOf(M.s), ei = SERIES.indexOf(S.el);
      c.fillStyle = '#fbf6e2'; c.fillRect(0, 0, W, H);
      c.font = AF(40); c.direction = 'rtl'; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillStyle = '#14231E'; c.fillText('رُتّبت العناصر بحسب نشاطها الكيميائيّ كما يلي:', W - 50, 55); c.direction = 'ltr';
      SERIES.forEach((s, i) => { const x = x0 + i * tw; c.fillStyle = PALE.has(s) ? '#cde7c8' : '#7fcab9'; c.fillRect(x, y0, tw, th); c.strokeStyle = '#1d2a25'; c.lineWidth = 3; c.strokeRect(x, y0, tw, th);
        c.fillStyle = '#14231E'; c.font = FF(48); c.textAlign = 'center'; c.fillText(s, x + tw / 2, y0 + th / 2 + 2); });
      const hi = (i, col, label, dy) => { if (i < 0) return; const x = x0 + i * tw; c.strokeStyle = col; c.lineWidth = 10; c.strokeRect(x + 5, y0 + 5, tw - 10, th - 10);
        c.fillStyle = col; c.font = AF(26); c.textAlign = 'center'; c.direction = 'rtl'; c.fillText(label, x + tw / 2, y0 + th + 28 + dy); c.direction = 'ltr'; };
      hi(ei, '#B8976A', 'في المحلول', mi === ei ? 30 : 0); hi(mi, '#0F4A3C', 'المعدن', 0);
      const arrow = (xa, xb, y) => { c.strokeStyle = c.fillStyle = '#14231E'; c.lineWidth = 4; c.beginPath(); c.moveTo(xa, y); c.lineTo(xb, y); c.stroke(); c.beginPath(); c.moveTo(xb + 6, y); c.lineTo(xb - 24, y - 13); c.lineTo(xb - 24, y + 13); c.closePath(); c.fill(); };
      c.font = AF(32); c.direction = 'rtl'; c.textAlign = 'center'; c.fillStyle = '#14231E';
      c.fillText('زيادة النّشاط الكيميائيّ للمعادن والهدروجين', x0 + 11.5 * tw, 300); c.direction = 'ltr'; arrow(x0 + 8 * tw, x0 + 15.5 * tw, 335);
      const hx = x0 + 9 * tw; ['I', 'Br', 'Cl', 'F'].forEach((s, i) => { const x = hx + i * tw; c.fillStyle = '#86aebf'; c.fillRect(x, 395, tw, 80); c.strokeStyle = '#1d2a25'; c.lineWidth = 3; c.strokeRect(x, 395, tw, 80); c.fillStyle = '#14231E'; c.font = FF(46); c.textAlign = 'center'; c.fillText(s, x + tw / 2, 437); });
      c.font = AF(30); c.direction = 'rtl'; c.fillText('زيادة نشاط الهالوجينات', hx + 2 * tw, 515); c.direction = 'ltr'; arrow(hx - .3 * tw, hx + 4.2 * tw, 550);
      btex.needsUpdate = true;
    };
    const BW = 2.7, BH = BW * H / W;
    const board = named(new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), new THREE.MeshStandardMaterial({ map: btex, roughness: .85 })), 'سلسلة النّشاط الكيميائيّ'); board.position.set(0, 1.25, -.55); root.add(board);
    const back = new THREE.Mesh(new THREE.BoxGeometry(BW + .06, BH + .06, .03), mat(0x6b4a33, { roughness: .7 })); back.position.set(0, 1.25, -.57); named(back, 'سلسلة النّشاط الكيميائيّ'); root.add(back);
    [-1, 1].forEach(s => { const leg = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .92, 10), mat(0x6b4a33)); leg.position.set(s * 1.2, .46, -.57); root.add(leg); });
    // reaction tube
    const rk = rack(1); rk.position.x = .05; root.add(rk);
    const T = tubeT({ name: 'أنبوب التّفاعل' }); T.position.set(.05, .125, 0); T.setLevel(.55); root.add(T);
    const bb = bubbles(40, .09, .009); root.add(bb);
    // bottles
    const bottles = SOLS.map((S, i) => {
      const g = named(new THREE.Group(), S.n + ' ' + S.t); g.position.set(-1.2 + i * .17, 0, .15); g.userData.sol = i; root.add(g);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .2, 24), glassMat()); body.position.y = .1;
      const liq = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .15, 24), liquidMat(S.c)); liq.position.y = .08; if (S.c === COL.water) liq.material.opacity = .4;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(.025, .045, .05, 18), glassMat()); neck.position.y = .225;
      const capM = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, .035, 18), mat(0x2b2f33, { roughness: .6 })); capM.position.y = .265;
      const lcv = document.createElement('canvas'); lcv.width = 200; lcv.height = 110; const lc = lcv.getContext('2d'); lc.fillStyle = '#f7f5ee'; lc.fillRect(0, 0, 200, 110);
      const L = fLayout(lc, fTok(S.m), 54); fDraw(lc, L, (200 - L.w) / 2, 58, 54, '#14231E');
      const lt = new THREE.CanvasTexture(lcv); lt.colorSpace = THREE.SRGBColorSpace;
      const lab = new THREE.Mesh(new THREE.CylinderGeometry(.0605, .0605, .065, 24, 1, true, -Math.PI / 2.6, Math.PI / 1.3), new THREE.MeshStandardMaterial({ map: lt, roughness: .9 })); lab.position.y = .11; lab.rotation.y = Math.PI / 2 - Math.PI / 2.6 + Math.PI / 2.6;
      g.add(body, liq, neck, capM, lab); return g;
    });
    // metals standing in a block
    const block = named(new THREE.Mesh(new THREE.BoxGeometry(.9, .08, .14), mat(0x9a7350, { roughness: .7 })), 'حامل قطع المعادن'); block.position.set(.82, .04, .15); root.add(block);
    const bcv = document.createElement('canvas'); bcv.width = 900; bcv.height = 80; const bc = bcv.getContext('2d'); bc.fillStyle = '#efe6d6'; bc.fillRect(0, 0, 900, 80);
    METALS.forEach((M, i) => { bc.fillStyle = '#14231E'; bc.font = FF(52); bc.textAlign = 'center'; bc.textBaseline = 'middle'; bc.fillText(M.s, 56 + i * 112.5, 42); });
    const bt = new THREE.CanvasTexture(bcv); bt.colorSpace = THREE.SRGBColorSpace;
    const bl = new THREE.Mesh(new THREE.PlaneGeometry(.9, .08), new THREE.MeshBasicMaterial({ map: bt })); bl.position.set(.82, .04, .222); named(bl, 'حامل قطع المعادن'); root.add(bl);
    const strips = METALS.map((M, i) => {
      const g = named(new THREE.Group(), 'قطعة من ' + M.n + ' ' + M.s); g.userData.metal = i;
      const s = new THREE.Mesh(new THREE.BoxGeometry(.05, .3, .008), mat(M.c, { metalness: .75, roughness: .3 })); s.position.y = .15; g.add(s);
      const dM = mat(0xffffff, { roughness: .95, transparent: true, opacity: 0 }); const d = new THREE.Mesh(new THREE.BoxGeometry(.056, .2, .014), dM); d.position.y = .1; g.add(d);
      g.dep = dM; g.home = V(.82 - .45 + .056 + i * .1125, .06, .15); g.position.copy(g.home); root.add(g); return g;
    });
    const mouthY = .875, holdP = V(.05, mouthY + .1, 0), dipP = V(.05, .17, 0);
    let mT = 0, prevM = st.metal | 0, from = V(), te = -1, dipT = -1;
    const resetPick = () => { st.dip = false; te = -1; dipT = -1; mT = 0; strips.forEach(s => { s.dep.opacity = 0; }); const { S } = pairOf(st); T.setColor(S.c); T.setOpacity(S.c === COL.water ? .45 : .75); draw(); };
    resetPick();
    const selMetal = i => { const old = strips[prevM]; old.position.copy(old.home); prevM = i; st.metal = i; from.copy(strips[i].home); resetPick(); repaint(); };
    const selSol = i => { strips[prevM].position.copy(holdP); st.sol = i; from.copy(holdP); mT = 1; resetPick(); mT = 1; repaint(); };
    from.copy(strips[prevM].home);
    return {
      root,
      acts: {
        nextMetal() { selMetal(((st.metal | 0) + 1) % METALS.length); },
        nextSol() { selSol(((st.sol | 0) + 1) % SOLS.length); },
        dipPick() { if (!st.dip && !isLocked(st)) { st.dip = true; dipT = 0; } },
      },
      tap(hit) {
        if (hit.object === board && hit.uv) {
          const x = hit.uv.x * W, y = (1 - hit.uv.y) * H; if (y < y0 || y > y0 + th) return false;
          const s = SERIES[Math.floor((x - x0) / tw)]; const mi = METALS.findIndex(M => M.s === s), si = SOLS.findIndex(S => S.el === s);
          if (mi >= 0) { selMetal(mi); return true; } if (si >= 0) { selSol(si); return true; } return false;
        }
        let o = hit.object; while (o && o.userData.metal === undefined && o.userData.sol === undefined) o = o.parent;
        if (!o) return false; if (o.userData.metal !== undefined) selMetal(o.userData.metal); else selSol(o.userData.sol); return true;
      },
      update(dt) {
        const { M, S } = pairOf(st), sg = strips[st.metal | 0];
        bottles.forEach((b, i) => { b.position.y += ((i === (st.sol | 0) ? .05 : 0) - b.position.y) * Math.min(1, dt * 8); });
        if (!st.dip) { mT = Math.min(1, mT + dt / .9); sg.position.lerpVectors(from, holdP, easeIO(mT)); sg.position.y += Math.sin(Math.PI * mT) * .15; }
        else { dipT += dt; sg.position.lerpVectors(holdP, dipP, easeIO(clamp(dipT / .8, 0, 1))); }
        const yes = SERIES.indexOf(M.s) > SERIES.indexOf(S.el);
        const run = st.dip && dipT > .8; te = run ? dipT - .8 : -1;
        const p = run && yes ? 1 - Math.exp(-te / 4) : 0;
        if (S.el !== 'H') { sg.dep.color.setHex(DEP[S.el] ?? 0xffffff); sg.dep.opacity = .92 * ss(p, .05, .6); }
        const prod = M.s === 'Fe' ? COL.feso4 : COL.water;
        T.setColor(mixHex(S.c, prod, p * .9).getHex());
        bb.step(dt, run && yes && S.el === 'H' ? (M.s === 'Pb' ? .25 : 1) : 0, .2, T.liqTop(), .05, 0, .38);
      },
      readout() {
        const { M, S } = pairOf(st), sel = `المعدن: ${M.n} ${eq(M.s)}، والمحلول: ${S.n} ${eq(S.t)}. `;
        let note;
        if (isLocked(st)) note = sel + 'هذه الحالة من أسئلة الدّرس (ص 140 و143 و144 و145)، فلن يُظهر المختبر نتيجتها: أقارن بنفسي موقع ' + M.n + ' بموقع ' + S.en + ' في سلسلة النّشاط الكيميائيّ.';
        else if (!st.dip || te < 0) note = sel + 'أحدّد موقعَي ' + eq(M.s) + ' و' + eq(S.el) + ' في السّلسلة، وأتوقّع: هل يحدث تفاعل إزاحة؟ ثمّ أغمس المعدن في المحلول.';
        else if (te < 3) note = sel + 'ماذا ألاحظ؟';
        else if (M.s === S.el) note = sel + M.n + ' والعنصر الموجود في المحلول عنصر واحد، فلا يحدث تفاعل إزاحة.';
        else if (SERIES.indexOf(M.s) > SERIES.indexOf(S.el)) note = sel + 'يحدث تفاعل إزاحة: ' + M.n + ' أكثر نشاطاً كيميائيّاً من ' + S.en + '، فيحلّ محلّه' + (S.f ? 'ا' : '') + (S.el === 'H' ? '، وتنطلق فقاعات غازيّة.' : (S.f ? '، وتترسّب ' : '، ويترسّب ') + S.en + ' على سطح ' + M.n + '.');
        else note = sel + 'لا يحدث التّفاعل: ' + M.n + ' أقلّ نشاطاً كيميائيّاً من ' + S.en + '، وبالتّالي لا يمكن أن ' + (M.f ? 'تزيح' : 'يزيح') + (S.f ? 'ها.' : 'ه.');
        return { cap: 'مدّة الغمس', value: Math.max(0, Math.round(te)), unit: 's', formula: '', note, meter: te > 0 ? Math.min(1, te / 10) : 0 };
      },
    };
  },
};

/* ---------- تفاعلات التبادل الثنائي: AgNO3 + NaCl (pp 140-141), CuSO4 + KOH (p141 solved) ---------- */
function doubleScene(o) {
  return { type: 'double', cam: [2.01, 5.25, 8.53], target: [0.81, 1.42, 0], cap: o.cap,
    build({ st, ctx }) {
      const root = new THREE.Group();
      const TB = makeBeaker({ r: .3, h: .75, name: o.tName }); TB.position.set(.2, 0, 0); TB.setLevel(.45); TB.setColor(o.tCol); TB.setOpacity(o.tCol === COL.water ? .45 : .78); root.add(TB);
      const SB = makeBeaker({ r: .22, h: .55, name: o.sName }); SB.setLevel(.5); SB.setColor(COL.water); SB.setOpacity(.45);
      const P = pivotFor(SB, V(.24, .53, 0), V(-.7, 0, -.05)); root.add(P);
      const stream = mkStream(); root.add(stream);
      const pr = precipitate(110, .3, o.pCol, o.pSize, o.pName); TB.add(pr);
      const layer = named(new THREE.Mesh(new THREE.CylinderGeometry(.27, .275, 1, 32), mat(o.pCol, { roughness: .95 })), o.pName); layer.visible = false; TB.add(layer);
      const t1 = tag(o.tTag), t2 = tag(o.sTag), t3 = tag(o.pTag); t1.position.set(.2, .03, .42); t2.position.set(-.7, .03, .35); t3.position.set(.62, .08, .2); t3.visible = false; root.add(t1, t2, t3);
      const mg = magnifier(o.kinds); mg.position.set(1.15, .7, .05); root.add(mg);
      const R = mg.R, A = ionSet(mg, o.ions[0], o.n[0]), Bx = ionSet(mg, o.ions[1], o.n[1]), C = ionSet(mg, o.ions[2], o.n[2], true), D = ionSet(mg, o.ions[3], o.n[3], true);
      // lattice slots at the bottom of the circle: A pairs with `per` D ions
      A.forEach((a, i) => { const col = i % 3, row = Math.floor(i / 3), x = -.18 + col * .17, y = -.3 + row * .09; a.slot = { x, y };
        for (let j = 0; j < o.per; j++) { const d = D[i * o.per + j]; if (d) d.slot = { x: x + (j ? -.06 : .06), y: y + (o.per > 1 ? .02 : 0) }; } });
      let t = -1; const end = 11;
      const impact = V(-.05, .3, 0);
      return {
        root, acts: { [o.fn]() { if (t < 0) { t = 0; st.step = 1; } } },
        update(dt, time) {
          const pt = t < 0 ? -1 : t, flow = pourPose(P, V(.2 - .2, .75 + .1, 0), pt, 1.6);
          if (t >= 0) t += dt;
          const pk = ss(pt, 1.1, 2.8); SB.setLevel(.5 - .45 * pk); TB.setLevel(.45 + .3 * pk);
          stream.set(P.position, TB.position.y + TB.top(), flow);
          const form = t < 0 ? 0 : ss(t, 1.1, 3.2), settle = t < 0 ? 0 : ss(t, 4, 10.5);
          impact.set(-.06, TB.top() - .03, 0); pr.set(form, settle, TB.top() - .02, impact, time);
          layer.visible = settle > .05; layer.scale.y = .004 + .03 * settle; layer.position.y = .012 + layer.scale.y / 2;
          const cloud = form * (1 - .75 * settle);
          TB.setColor(mixHex(o.fade ? mixHex(o.tCol, COL.water, form * .85).getHex() : o.tCol, o.cCol, cloud * .7).getHex());
          TB.setOpacity((o.tCol === COL.water ? .45 : .78) + .35 * cloud);
          t3.visible = settle > .4;
          mg.visible = !!st.ions;
          if (mg.visible) {
            mg.quaternion.copy(ctx.camera.quaternion);
            const q = ss(pt, 1.0, 2.8), r = t < 0 ? 0 : ss(t, 2.5, 8);
            C.forEach((c_, i) => { c_.m.visible = q > i / C.length; });
            D.forEach((d, i) => { d.m.visible = q > i / D.length; d.k = clamp(r * A.length - Math.floor(i / o.per), 0, 1); });
            A.forEach((a, i) => { a.k = clamp(r * A.length - i, 0, 1); });
            placeIons(A, dt, R); placeIons(Bx, dt, R);
            [C, D].forEach(L => L.forEach(x => { stepW(x.w, dt, R * .9); const k = x.slot ? easeIO(x.k) : 0; x.m.position.set(lerp(x.w.x, x.slot?.x ?? 0, k), lerp(x.w.y, x.slot?.y ?? 0, k), .03); }));
          }
        },
        readout() {
          let note;
          if (t < 0) note = o.n0; else if (t < end) note = 'ماذا ألاحظ؟' + (st.ions ? '' : ' (يمكنني عرض الأيونات لأرى ما يحدث بينها.)'); else note = o.done;
          return { ...steps(t >= end ? 1 : 0, 1), note };
        },
      };
    } };
}
SC.agcl = doubleScene({
  cap: 'تفاعلات التّبادل الثّنائيّ – أجرّب وأستنتج (ص 140): أضيف محلولاً من كلوريد الصّوديوم إلى محلول نترات الفضّة كما في الشّكل. ماذا ألاحظ؟',
  fn: 'pourNa', tName: 'محلول نترات الفضّة AgNO₃', sName: 'محلول كلوريد الصّوديوم NaCl', tCol: COL.water, cCol: COL.milky, fade: false,
  pCol: COL.agcl, pSize: .012, pName: 'راسب أبيض من كلوريد الفضّة AgCl(s)', tTag: 'AgNO_3', sTag: 'NaCl', pTag: 'AgCl_{(s)}',
  kinds: ['Ag+', 'NO3-', 'Na+', 'Cl-'], ions: ['Ag+', 'NO3-', 'Na+', 'Cl-'], n: [6, 6, 6, 6], per: 1,
  n0: 'أدوات التّجربة: أنبوبا اختبار – محلول نترات الفضّة – محلول كلوريد الصّوديوم. أضيف محلول كلوريد الصّوديوم إلى محلول نترات الفضّة.',
  done: 'أستنتج: يتشكّل راسب من كلوريد الفضّة وفق المعادلة: ' + eq('AgNO₃(aq) + NaCl(aq) → AgCl(s) + NaNO₃(aq)') + '، ' + eq('(Ag⁺(aq) + NO₃⁻(aq)) + (Na⁺(aq) + Cl⁻(aq)) → AgCl(s) + (Na⁺(aq) + NO₃⁻(aq))') + '. يحدث تبادل ثنائيّ بين الأيونات المختلفة بالشّحنة، حيث يتّحد أيون الفضّة ' + eq('Ag⁺(aq)') + ' مع أيون الكلوريد ' + eq('Cl⁻(aq)') + ' ويشكّل راسباً أبيض من كلوريد الفضّة ' + eq('AgCl(s)') + ' وفق المعادلة المختصرة: ' + eq('Ag⁺(aq) + Cl⁻(aq) → AgCl(s)') + '. أسمّي هذا النّوع من التّفاعلات: تبادلاً ثنائيّاً.',
});
SC.cuoh = doubleScene({
  cap: 'تفاعلات التّبادل الثّنائيّ – تطبيق محلول (ص 141): يتفاعل هدروكسيد البوتاسيوم مع كبريتات النّحاس، فيتشكّل راسب هلاميّ من هدروكسيد النّحاس.',
  fn: 'pourK', tName: 'محلول كبريتات النّحاس CuSO₄', sName: 'محلول هدروكسيد البوتاسيوم KOH', tCol: COL.cuso4, cCol: COL.cuoh, fade: true,
  pCol: COL.cuoh, pSize: .019, pName: 'راسب هلاميّ من هدروكسيد النّحاس Cu(OH)₂(s)', tTag: 'CuSO_4', sTag: 'KOH', pTag: 'Cu(OH)_{2(s)}',
  kinds: ['Cu2+', 'SO42-', 'K+', 'OH-'], ions: ['Cu2+', 'SO42-', 'K+', 'OH-'], n: [4, 4, 8, 8], per: 2,
  n0: 'أضيف محلول هدروكسيد البوتاسيوم إلى محلول كبريتات النّحاس.',
  done: 'الحل: 1. ' + eq('CuSO₄(aq) + 2KOH(aq) → Cu(OH)₂(s) + K₂SO₄(aq)') + ' تفاعل تبادل ثنائي. 2. ' + eq('(Cu²⁺(aq) + SO₄²⁻(aq)) + 2(K⁺(aq) + OH⁻(aq)) → Cu(OH)₂(s) + (2K⁺(aq) + SO₄²⁻(aq))') + '. 3. ' + eq('Cu²⁺(aq) + 2OH⁻(aq) → Cu(OH)₂(s)') + '.',
});

/* ============================================================== lab ============================================================== */
const TYPES = { union: ['cao', 'nh3', 'fes'], decomp: ['water', 'caco3'], disp: ['nail', 'zn', 'series'], double: ['agcl', 'cuoh'] };
const variants = Object.fromEntries(Object.keys(SC).map(k => [k, { state: { sc: k }, caption: SC[k].cap }]));
const is = (...ks) => st => ks.includes(st.sc);
const ACTS = [
  { l: '1. أضع أكسيد الكالسيوم في الأنبوب وأضيف إليه الماء مع التّحريك', fn: 'caoWater', show: st => st.sc === 'cao' && st.step === 0 },
  { l: '2. أغمس ورقة عبّاد الشّمس الحمراء في الأنبوب', fn: 'caoLitmus', show: st => st.sc === 'cao' && st.step === 1 },
  { l: 'أقرّب الأنبوبين أحدهما من الآخر', fn: 'nh3Join', show: st => st.sc === 'nh3' && st.step === 0 },
  { l: 'أسخّن مزيج الحديد والكبريت', fn: 'fesHeat', show: st => st.sc === 'fes' && st.step === 0 },
  { l: '1. أضع الماء المقطّر في وعاء فولتا، وأنكّس فوق المسريين أنبوبي اختبار مملوءين بالماء', fn: 'w1', show: st => st.sc === 'water' && st.step === 0 },
  { l: '2. أضيف قطرات من محلول الحمض إلى الوعاء', fn: 'w2', show: st => st.sc === 'water' && st.step === 1 },
  { l: '3. أغلق الدّارة', fn: 'wOn', show: st => st.sc === 'water' && st.step >= 2 && !st.cur },
  { l: 'أفتح الدّارة', fn: 'wOff', show: st => st.sc === 'water' && !!st.cur },
  { l: '4. أقرّب عود ثقاب مشتعل من الأنبوب فوق القطب السّالب', fn: 'testH', show: st => st.sc === 'water' && st.gasOk && !st.th },
  { l: '4. أقرّب عود ثقاب مشتعل من الأنبوب فوق القطب الموجب', fn: 'testO', show: st => st.sc === 'water' && st.gasOk && !st.to },
  { l: 'أسخّن كربونات الكالسيوم', fn: 'caco3Heat', show: st => st.sc === 'caco3' && st.step === 0 },
  { l: '1. أغمس مسمار الحديد في محلول كبريتات النّحاس', fn: 'dipNail', show: st => st.sc === 'nail' && !st.nail },
  { l: 'أترك الأنبوبين فترة من الزّمن', fn: 'wait', show: st => st.sc === 'nail' && st.nail && st.t < 60 },
  { l: '2. أغمس صفيحة النّحاس في محلول كبريتات الحديد II', fn: 'dipCu', show: st => st.sc === 'nail' && st.nail && !st.cuIn },
  { l: 'أغمس قطعة الزّنك في محلول حمض كلور الماء', fn: 'dipZn', show: st => st.sc === 'zn' && st.step === 0 },
  { l: 'أختار معدناً آخر', fn: 'nextMetal', kind: 'step', show: is('series') },
  { l: 'أختار محلولاً آخر', fn: 'nextSol', kind: 'step', show: is('series') },
  { l: 'أغمس المعدن في المحلول', fn: 'dipPick', show: st => st.sc === 'series' && !st.dip && !isLocked(st) },
  { l: 'أضيف محلول كلوريد الصّوديوم إلى محلول نترات الفضّة', fn: 'pourNa', show: st => st.sc === 'agcl' && st.step === 0 },
  { l: 'أضيف محلول هدروكسيد البوتاسيوم إلى محلول كبريتات النّحاس', fn: 'pourK', show: st => st.sc === 'cuoh' && st.step === 0 },
];
const isType = t => st => SC[st.sc]?.type === t;   // marks the current nav chip
const freshState = st => Object.assign(st, { step: 0, cur: false, gasOk: false, th: false, to: false, nail: false, cuIn: false, dip: false, t: 0 });
const setCap = t => { try { const el = globalThis.document?.getElementById?.('capText'); if (el) el.textContent = t; } catch (_) { /* no DOM */ } };

export default {
  id: 'reactions', tab: 'أنواع التفاعلات',
  title: 'أنواع التفاعلات الكيميائية',
  lead: 'تفاعلات الاتّحاد – تفاعلات التّفكّك – تفاعلات الإزاحة – تفاعلات التّبادل الثّنائيّ. أختار نوع التّفاعل، ثمّ أنفّذ خطوات تجربة الكتاب بالتّرتيب، وأراقب ماذا يحدث.',
  caption: SC.cao.cap,
  state: { sc: 'cao', step: 0, t: 0, ions: false, cur: false, gasOk: false, th: false, to: false, nail: false, cuIn: false, metal: 4, sol: 3, dip: false },
  rebuild: [],
  variants,
  ctl: [{ k: 't', l: 'الزّمن المنقضي', min: 0, max: 60, step: 1, u: 'min', show: is('nail') }],
  sw: [{ k: 'ions', l: 'عرض الأيونات (منظر مكبّر)', show: is('nail', 'agcl', 'cuoh') }],
  act: [
    ...ACTS,
    { l: 'أعيد التّجربة من البداية', fn: 'restart', show: st => st.step > 0 || st.nail || st.dip },
    { l: 'تفاعلات الاتّحاد', fn: 'goUnion', on: isType('union') },
    { l: 'تفاعلات التّفكّك', fn: 'goDecomp', on: isType('decomp') },
    { l: 'تفاعلات الإزاحة', fn: 'goDisp', on: isType('disp') },
    { l: 'تفاعلات التّبادل الثّنائيّ', fn: 'goDouble', on: isType('double') },
    { l: 'التّجربة التّالية من النّوع نفسه', fn: 'nextExp', on: () => false, show: st => (TYPES[SC[st.sc]?.type] || []).length > 1 },
  ],
  goal: null,

  build(g, st, ctx) {
    if (st.variant && variants[st.variant]) { Object.assign(st, structuredClone(variants[st.variant].state)); delete st.variant; }
    if (!SC[st.sc]) st.sc = 'cao';
    const cam = camTween(ctx);
    const api = { st, ctx, repaint: () => ctx.repaint?.() };
    let cur = null, curRoot = null;
    const show = (name, move) => {
      if (curRoot) { g.remove(curRoot); disposeTree(curRoot); }
      freshState(st); st.sc = name;
      cur = SC[name].build(api); curRoot = cur.root; curRoot.scale.setScalar(K); g.add(curRoot); shadows(curRoot);
      if (move) { cam.go(SC[name].cam, SC[name].target); setCap(SC[name].cap); api.repaint(); }
    };
    show(st.sc, false);
    const goType = k => () => { const L = TYPES[k]; show(L[0], true); };
    const sim = {
      floor: 0, cam: SC[st.sc].cam, target: SC[st.sc].target,
      goUnion: goType('union'), goDecomp: goType('decomp'), goDisp: goType('disp'), goDouble: goType('double'),
      nextExp() { const L = TYPES[SC[st.sc].type]; show(L[(L.indexOf(st.sc) + 1) % L.length], true); },
      restart() { show(st.sc, false); api.repaint(); },
      update(dt, time) { dt = Math.min(dt, .05); cam.update(dt); cur.update(dt, time); },
      readout() { return cur.readout(); },
      onTap(hit) { return cur.tap?.(hit) || false; },
    };
    ACTS.forEach(a => { sim[a.fn] = () => { cur.acts?.[a.fn]?.(); api.repaint(); }; });
    return sim;
  },
};
