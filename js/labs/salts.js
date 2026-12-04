import { THREE, RoundedBoxGeometry, V, mat, basic, named, LIQ, makeBeaker } from '../chem.js';
import { shadows, clamp, easeIO } from '../core.js';

/*
 * Lesson «الأملاح» (book pp 146-156). Four scenes switched in place (no rebuild):
 *   neut     - p147 «التفاعل الأوّل»: 10 mL NaOH + a drop of litmus (blue), 10 mL HCl + a drop (red), 5 mL + 5 mL + a drop
 *              (violet: NaCl solution); NaOH(aq) + HCl(aq) → NaCl(aq) + H₂O(l). Ion labels as in the book's insets.
 *   colors   - p150 «إضاءة»: FeSO₄ green, CuSO₄ blue, BaSO₄ white on watch glasses; dissolving them in water shows the
 *              p153 result (sulfates are soluble except BaSO₄...).
 *   dissolve - p151-152 «ذوبان الأملاح في الماء»: water poured, salt added; a magnified view (sphere joined to a red circle
 *              on the beaker, like the book's figure) shows the NaCl lattice (Cl⁻ large green, Na⁺ small red) taken apart
 *              by water molecules (O orange, H teal): O faces Na⁺, H faces Cl⁻. NaCl(s) → Na⁺(aq) + Cl⁻(aq).
 *   precip   - p152-153: AgNO₃ + NaCl → white AgCl precipitate that drifts and settles; filtration through the funnel and
 *              filter paper on a stand; NaNO₃ solution in the third beaker.
 * The local helpers are copies of those in solution.js (candidates for chem.js).
 */

const LRI = '⁦', PDI = '⁩';
const iso = s => LRI + s + PDI;
/** numbers as the book prints them: 58.5, 0.1, 36.5, 0.02 */
const nf = v => { if (!isFinite(v)) return '0'; const a = Math.abs(v); if (a === 0) return '0'; if (a >= 100) return String(+v.toFixed(1)); if (a >= 1) return String(+v.toFixed(2)); return String(+v.toPrecision(2)); };

/* ======================= local helpers ======================= */
/** Draw one line. Arabic lines are drawn right-to-left as they are; formula lines support _{sub} and ^{sup}. */
function drawRich(c, s, cx, cy, size, color, align = 'center') {
  const font = k => `600 ${Math.round(size * k)}px "IBM Plex Sans Arabic", "Segoe UI", sans-serif`;
  c.fillStyle = color; c.textBaseline = 'middle';
  if (/[؀-ۿ]/.test(s)) { c.font = font(1); c.direction = 'rtl'; c.textAlign = align === 'center' ? 'center' : 'right'; c.fillText(s.replace(/[_^]\{([^}]*)\}/g, '$1'), align === 'center' ? cx : cx, cy); c.direction = 'ltr'; return; }
  const parts = []; let i = 0, buf = '';
  while (i < s.length) {
    if ((s[i] === '_' || s[i] === '^') && s[i + 1] === '{') { const j = s.indexOf('}', i); if (buf) parts.push({ t: buf }); buf = ''; parts.push({ t: s.slice(i + 2, j), k: s[i] }); i = j + 1; }
    else buf += s[i++];
  }
  if (buf) parts.push({ t: buf });
  let W = 0; parts.forEach(p => { c.font = font(p.k ? .62 : 1); p.w = c.measureText(p.t).width || p.t.length * size * .5; W += p.w; });
  let x = align === 'center' ? cx - W / 2 : cx - W; c.textAlign = 'left'; c.direction = 'ltr';
  parts.forEach(p => { c.font = font(p.k ? .62 : 1); c.fillText(p.t, x, cy + (p.k === '_' ? size * .28 : p.k === '^' ? -size * .32 : 0)); x += p.w; });
}
function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
/** Camera-facing note; .set(lines, colors?) redraws only on change. */
function makeTag({ w = 512, h = 128, height = .3, size = 44, color = '#14231E', bg = 'rgba(245,246,244,.94)' } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(height * w / h, height, 1); s.renderOrder = 6; let last = null;
  s.set = (lines, colors) => {
    lines = [].concat(lines); const key = lines.join('|') + (colors || []).join(''); if (key === last) return; last = key;
    c.clearRect(0, 0, w, h);
    if (bg) { c.fillStyle = bg; rrect(c, 4, 4, w - 8, h - 8, Math.min(24, h / 4)); c.fill(); }
    const lh = (h - 16) / lines.length;
    lines.forEach((ln, i) => drawRich(c, ln, w / 2, 8 + lh * (i + .5) + 2, Math.min(size, lh * .7), colors?.[i] || color));
    tex.needsUpdate = true;
  };
  return s;
}
/** Paper label texture for bottles and beakers. */
function labelTex(lines, { w = 256, h = 128, bg = '#f4efe2', color = '#1d2a25' } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
  c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = '#b9ae96'; c.lineWidth = 4; c.strokeRect(6, 6, w - 12, h - 12);
  const lh = (h - 16) / lines.length; lines.forEach((ln, i) => drawRich(c, ln, w / 2, 8 + lh * (i + .5) + 2, Math.min(40, lh * .62), color));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const glassM = () => new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .05, transmission: .9, thickness: .04, transparent: true, opacity: .3, side: THREE.DoubleSide, depthWrite: false });
/** Reagent bottle: glass body, neck, stopper, paper label; .setLevel(0..1); lip() local pour point. */
function makeBottle({ name, label, r = .12, h = .36, liquid = LIQ.water, amber = false, cap = 0x2b2d2f, liqOpacity = .7 }) {
  const g = named(new THREE.Group(), name);
  const pts = [V(0, 0), V(r, 0), V(r, h * .78), V(r * .45, h * .95), V(r * .32, h), V(r * .32, h * 1.14)].map(p => new THREE.Vector2(p.x, p.y));
  const gm = glassM(); if (amber) { gm.color.set(0x9a5a22); gm.opacity = .55; }
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), gm); g.add(body);
  const stop = new THREE.Mesh(new THREE.CylinderGeometry(r * .36, r * .3, h * .14, 20), mat(cap, { roughness: .5 })); stop.position.y = h * 1.18; g.add(stop);
  const liq = new THREE.Mesh(new THREE.CylinderGeometry(r * .93, r * .93, 1, 28), new THREE.MeshPhysicalMaterial({ color: liquid, roughness: .15, transmission: .3, transparent: true, opacity: liqOpacity, depthWrite: false }));
  g.add(liq);
  if (label) { const lb = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.01, r * 1.01, h * .38, 24, 1, true, -.95, 1.9), new THREE.MeshStandardMaterial({ map: labelTex(label), roughness: .8 })); lb.position.y = h * .42; g.add(lb); }
  g.setLevel = k => { k = clamp(k, 0, 1); liq.visible = k > .01; liq.scale.y = Math.max(.001, k * h * .74); liq.position.y = liq.scale.y / 2 + .01; };
  g.setLevel(.75); g.stopper = stop; g.r = r; g.h = h; g.lipY = h * 1.12; g.liquidMesh = liq;
  return g;
}
/** Glass stirring rod (the book only says «أحرّكه»). */
function makeRod() {
  const g = named(new THREE.Group(), 'ساق زجاجية للتحريك');
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, .95, 12), new THREE.MeshPhysicalMaterial({ color: 0xe9f3f5, roughness: .05, transparent: true, opacity: .6 }));
  rod.position.y = .475; g.add(rod); return g;
}
/** Laboratory spatula (spoon end at local origin, handle along +x). */
function makeSpatula() {
  const g = named(new THREE.Group(), 'ملعقة');
  const steel = mat(0xb9c0c6, { metalness: .85, roughness: .3 });
  const scoop = new THREE.Mesh(new THREE.SphereGeometry(.045, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), steel); scoop.scale.set(1.2, .45, 1); g.add(scoop);
  const handle = new THREE.Mesh(new RoundedBoxGeometry(.6, .012, .03, 2, .005), steel); handle.position.set(.34, .02, 0); handle.rotation.z = .08; g.add(handle);
  return g;
}
/** Thin falling stream of liquid between two points. */
function makeStream(color, r = .012) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * .8, 1, 10, 1, true), new THREE.MeshPhysicalMaterial({ color, roughness: .1, transmission: .3, transparent: true, opacity: .75, depthWrite: false }));
  m.visible = false; const d = V(), up = V(0, 1, 0);
  m.set = (a, b) => { d.subVectors(b, a); const L = d.length(); if (L < 1e-3) { m.visible = false; return; } m.visible = true; m.scale.set(1, L, 1); m.position.addVectors(a, b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(up, d.normalize()); };
  return m;
}
/** Sequential timed steps: add(duration, fn(k, dt), start?, end?). */
function runner() {
  const q = []; let cur = null, t = 0;
  return {
    add(d, fn, start, end) { q.push({ d, fn, start, end }); return this; },
    busy: () => !!cur || q.length > 0,
    clear() { q.length = 0; cur = null; },
    update(dt) {
      let left = dt, guard = 0;
      while (guard++ < 50) {
        if (!cur) { cur = q.shift(); if (!cur) return; t = 0; cur.start?.(); }
        const use = Math.min(cur.d - t, left); t += use; left -= use;
        cur.fn?.(cur.d > 0 ? Math.min(1, t / cur.d) : 1, use);
        if (t >= cur.d) { cur.end?.(); cur = null; } else return;
      }
    },
  };
}
function camTween(ctx) {
  let tw = null;
  return {
    go(p, t, d = 1.1) { tw = { p0: ctx.camera.position.clone(), t0: ctx.controls.target.clone(), p1: V(...p), t1: V(...t), k: 0, d }; },
    update(dt) { if (!tw) return; tw.k = Math.min(1, tw.k + dt / tw.d); const e = easeIO(tw.k); ctx.camera.position.lerpVectors(tw.p0, tw.p1, e); ctx.controls.target.lerpVectors(tw.t0, tw.t1, e); if (tw.k >= 1) tw = null; },
  };
}
/** Hide a scene from rendering and from picking (layer 1), or show it again. */
function setShown(o, on) { o.visible = on; o.traverse(c => c.layers.set(on ? 0 : 1)); }
/** Camera that keeps the bench centred in the part of the canvas not covered by the side panel (left ~27%). */
const view = (cx, cy, cz, d, elev = .42) => ({ cam: [cx - .15 * d, cy + d * elev, cz + d * .9], target: [cx - .15 * d, cy, cz] });
/** Thin curved rim of liquid against the glass (meniscus) that follows vessel.setLevel; shares the liquid material. */
function addMeniscus(vs) {
  const liq = vs.liquid, r = vs.radius * .94;
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, .011, 6, 48), liq.material); m.rotation.x = Math.PI / 2; vs.add(m);
  const set = vs.setLevel;
  vs.setLevel = k => { set(k); m.visible = liq.visible; m.position.y = vs.top() - .004; };
  vs.setLevel(vs.userData.level); return vs;
}
/** liquid height fraction (for vessel.setLevel) of `mL` in a chem.js vessel */
const levelOf = (vs, mL) => { const rc = vs.radius * .95 * 10; return (mL / (Math.PI * rc * rc)) / 10 / (vs.height * .92); };
const surfY = vs => vs.top();

/**
 * Grains / powder / droplets inside a vessel (vessel-local coordinates). Instanced; spawn(pos) adds one.
 * update(dt, o): o.surf liquid top, o.R inner radius, o.sink terminal speed in the liquid (negative = rises),
 * o.swirl angular speed of stirring, o.suspend 0..1 lifts particles to random heights, o.dissolve rate (1/s), o.top float level.
 */
function makeGrains(parent, n, { color, size = .012, shape = 'box', name, opacity = 1 }) {
  const geo = shape === 'box' ? new THREE.BoxGeometry(1, 1, 1) : shape === 'ball' ? new THREE.SphereGeometry(.5, 10, 8) : new THREE.IcosahedronGeometry(.5, 0);
  const m = opacity < 1 ? new THREE.MeshStandardMaterial({ color, roughness: .45, transparent: true, opacity, depthWrite: false }) : mat(color, { roughness: .6 });
  const im = named(new THREE.InstancedMesh(geo, m, n), name); im.count = 0; im.frustumCulled = false; parent.add(im);
  const P = Array.from({ length: n }, () => ({ p: V(), v: V(), s: size * (.65 + Math.random() * .7), k: 1, ty: Math.random(), rate: .6 + Math.random() * .8, q: new THREE.Quaternion().random() }));
  const M4 = new THREE.Matrix4(), SC = V();
  let used = 0;
  im.used = () => used;
  im.spawn = (pos, spread = .02) => { if (used >= n) return null; const q = P[used++]; q.k = 1; q.p.set(pos.x + (Math.random() - .5) * spread, pos.y, pos.z + (Math.random() - .5) * spread); q.v.set(0, 0, 0); im.count = used; return q; };
  im.reset = () => { used = 0; im.count = 0; };
  im.all = P;
  im.left = () => { let s = 0; for (let i = 0; i < used; i++) s += P[i].k; return used ? s / used : 0; };
  im.update = (dt, o) => {
    const floor = o.floor ?? .006;
    for (let i = 0; i < used; i++) {
      const q = P[i], p = q.p, v = q.v;
      if (q.k > 0) {
        if (p.y > o.surf + .002 && !(o.sink < 0)) { v.y -= 2.6 * dt; v.x *= .98; v.z *= .98; }
        else {
          v.y += (-(o.sink ?? .2) - v.y) * Math.min(1, dt * 3);
          v.x *= Math.max(0, 1 - dt * 3); v.z *= Math.max(0, 1 - dt * 3);
          if (o.jitter) { v.x += (Math.random() - .5) * o.jitter * dt; v.z += (Math.random() - .5) * o.jitter * dt; v.y += (Math.random() - .5) * o.jitter * dt; }
          if (o.swirl) { const r = Math.hypot(p.x, p.z), a = Math.atan2(p.z, p.x) + o.swirl * dt * (.6 + .4 * q.ty); p.x = r * Math.cos(a); p.z = r * Math.sin(a); }
          if (o.suspend) { const ty = floor + q.ty * (o.surf - floor - .02); p.y += (ty - p.y) * Math.min(1, dt * 2.5 * o.suspend); v.y *= 1 - o.suspend; }
          if (o.dissolve) q.k = Math.max(0, q.k - dt * o.dissolve * q.rate);
        }
        p.addScaledVector(v, dt);
        const lim = o.R - q.s, r = Math.hypot(p.x, p.z); if (r > lim) { p.x *= lim / r; p.z *= lim / r; }
        const bot = floor + q.s * .5 + (o.pile ? q.ty * o.pile : 0); if (p.y < bot) { p.y = bot; v.set(0, 0, 0); }
        if (o.top !== undefined && p.y > o.top - q.s * .5) { p.y = o.top - q.s * .5; if (o.absorb) q.k = 0; }
      }
      SC.setScalar(q.s * Math.max(0, q.k)); M4.compose(p, q.q, SC); im.setMatrixAt(i, M4);
    }
    im.instanceMatrix.needsUpdate = true;
  };
  return im;
}

/* ======================= book data ======================= */
const ORD = ['الأوّل', 'الثّاني', 'الثّالث'];
const ION = { Na: 0xd8473f, Cl: 0x8cc63f, O: 0xf0a320, H: 0x45b8c6 };     // p151 figure: Na⁺ red, Cl⁻ green, water orange/teal
const PPT = 0xf6f6f2;
const SALTS = [   // p150 «إضاءة», right to left as in the book
  { k: 'fe', n: 'ملح كبريتات الحديد II', f: 'FeSO_{4}', fp: 'FeSO₄', ion: 'Fe²⁺', c: 0x3f8f6b, sol: 0xb9dcc4, soluble: true, cn: 'أخضر' },
  { k: 'cu', n: 'ملح كبريتات النحاس', f: 'CuSO_{4}', fp: 'CuSO₄', ion: 'Cu²⁺', c: 0x2f98d6, sol: LIQ.cuso4, soluble: true, cn: 'أزرق' },
  { k: 'ba', n: 'ملح كبريتات الباريوم', f: 'BaSO_{4}', fp: 'BaSO₄', ion: 'Ba²⁺', c: 0xf5f5f2, sol: LIQ.water, soluble: false, cn: 'أبيض' },
];
const SCENES = {
  neut: view(0, .3, 0, 3.6, .4),
  colors: view(0, .3, .1, 3.5, .45),
  dissolve: view(-.15, .95, 0, 5.6, .3),
  precip: view(-.05, .45, 0, 4.0, .38),
};
const VARIANTS = {
  neut: { state: { scene: 'neut', ns: 0 }, caption: 'التفاعل الأوّل: أضع 10 mL من محلول هدروكسيد الصّوديوم في البيشر الأوّل، ثمّ أضيف قطرة من محلول عبّاد الشّمس. ماذا ألاحظ؟' },
  colors: { state: { scene: 'colors', cs: 0, cd: false }, caption: 'تختلف ألوان الأملاح بسبب اختلاف لون أيونها الموجب. أنقر على أحد الأملاح لأتعرّفه.' },
  dissolve: { state: { scene: 'dissolve', ds: 0 }, caption: 'ذوبان الأملاح في الماء: أسكب الماء في البيشر، ثمّ أضيف ملح كلوريد الصّوديوم إلى الماء، وأراقب في المنظر المكبّر دور الماء في إذابة الملح.' },
  precip: { state: { scene: 'precip', ps: 0 }, caption: 'أسكب 10 mL من محلول ملح نترات الفضّة في البيشر الأوّل، و10 mL من محلول ملح كلوريد الصّوديوم في البيشر الثّاني، ثمّ أضيف محلول ملح كلوريد الصّوديوم إلى محلول ملح نترات الفضّة. ماذا ألاحظ؟' },
};

const LAB = {
  id: 'salts', tab: 'الأملاح',
  title: 'الأملاح: تحضيرها وألوانها وذوبانها في الماء',
  lead: 'الملح مركّب أيونيّ يتكوّن من أيون موجب (أيون معدن أو جذر الأمونيوم) وأيون سالب (أيون لا معدن عدا الأكسجين أو جذر حمضيّ). يتشكّل الملح من تفاعل تعديل أساس مع حمض، وتختلف قابليّة ذوبان الأملاح في الماء من ملح إلى آخر.',
  caption: VARIANTS.neut.caption,
  state: { scene: 'neut', ns: 0, cs: 0, cd: false, ds: 0, ps: 0 },
  variants: VARIANTS,
  act: [
    { l: '1. أضع 10 mL من محلول هدروكسيد الصّوديوم في البيشر الأوّل، ثمّ أضيف قطرة من محلول عبّاد الشّمس', fn: 'n1', show: st => st.scene === 'neut' && st.ns === 0 },
    { l: '2. أضع 10 mL من محلول حمض كلور الماء في البيشر الثّاني، ثمّ أضيف قطرة من محلول عبّاد الشّمس', fn: 'n2', show: st => st.scene === 'neut' && st.ns === 1 },
    { l: '3. أضيف 5 mL من محلول هدروكسيد الصّوديوم إلى 5 mL من محلول حمض كلور الماء في البيشر الثّالث، ثمّ أضيف قطرة من محلول عبّاد الشّمس', fn: 'n3', show: st => st.scene === 'neut' && st.ns === 2 },
    { l: 'أذيب كلّاً من الأملاح الثلاثة في الماء', fn: 'cDissolve', show: st => st.scene === 'colors' && !st.cd },
    { l: '1. أسكب الماء في البيشر', fn: 'd1', show: st => st.scene === 'dissolve' && st.ds === 0 },
    { l: '2. أضيف ملح كلوريد الصّوديوم إلى الماء في البيشر', fn: 'd2', show: st => st.scene === 'dissolve' && st.ds === 1 },
    { l: '1. أسكب 10 mL من محلول ملح نترات الفضّة في البيشر الأوّل', fn: 'p1', show: st => st.scene === 'precip' && st.ps === 0 },
    { l: '2. أسكب 10 mL من محلول ملح كلوريد الصّوديوم في البيشر الثّاني', fn: 'p2', show: st => st.scene === 'precip' && st.ps === 1 },
    { l: '3. أضيف محلول ملح كلوريد الصّوديوم إلى محلول ملح نترات الفضّة', fn: 'p3', show: st => st.scene === 'precip' && st.ps === 2 },
    { l: '4. أرشّح المحلول العَكِر', fn: 'p4', show: st => st.scene === 'precip' && st.ps === 3 },
    { l: 'أعيد التجربة', fn: 'reset' },
    { l: 'تحضير ملح بتفاعل التعديل', fn: 'goNeut', show: st => st.scene !== 'neut' },
    { l: 'ألوان الأملاح', fn: 'goColors', show: st => st.scene !== 'colors' },
    { l: 'ذوبان الأملاح في الماء', fn: 'goDissolve', show: st => st.scene !== 'dissolve' },
    { l: 'ملح نترات الفضّة مع ملح كلوريد الصّوديوم', fn: 'goPrecip', show: st => st.scene !== 'precip' },
  ],
  goal: null,

  build(g, st, ctx) {
    if (st.variant) { const v = VARIANTS[st.variant]; if (v) Object.assign(st, structuredClone(v.state)); delete st.variant; }
    if (!SCENES[st.scene]) st.scene = 'neut';
    Object.assign(st, { ns: 0, cd: false, ds: 0, ps: 0 });   // animations do not survive a rebuild: start the steps again
    const cam = camTween(ctx);
    const scenes = {};
    for (const k of Object.keys(SCENES)) { scenes[k] = new THREE.Group(); g.add(scenes[k]); }
    const parts = { neut: buildNeut(scenes.neut, st), colors: buildColors(scenes.colors, st), dissolve: buildDissolve(scenes.dissolve, st), precip: buildPrecip(scenes.precip, st) };
    shadows(g);
    let shown = null;
    const show = (k, tween) => { shown = k; for (const s of Object.keys(scenes)) setShown(scenes[s], s === k); if (tween) { cam.go(SCENES[k].cam, SCENES[k].target); ctx.setCaption?.(VARIANTS[k].caption); } };
    show(st.scene, false);
    const go = k => { if (st.scene === k) return; st.scene = k; show(k, true); };
    const S = SCENES[st.scene];
    return {
      floor: 0, cam: S.cam, target: S.target,
      n1: () => parts.neut.step(0), n2: () => parts.neut.step(1), n3: () => parts.neut.step(2),
      cDissolve: () => parts.colors.dissolve(),
      d1: () => parts.dissolve.step(0), d2: () => parts.dissolve.step(1),
      p1: () => parts.precip.step(0), p2: () => parts.precip.step(1), p3: () => parts.precip.step(2), p4: () => parts.precip.step(3),
      reset() { parts[st.scene].reset(); },
      goNeut: () => go('neut'), goColors: () => go('colors'), goDissolve: () => go('dissolve'), goPrecip: () => go('precip'),
      onTap(hit) { return parts[st.scene].tap?.(hit) || false; },
      probe: () => parts[st.scene].probe?.() || { pos: V(), show: false },
      readout: () => parts[st.scene].readout(),
      update(dt, t) { if (shown !== st.scene) show(st.scene, true); cam.update(dt); parts[st.scene].update(dt, t); },
    };
  },
};

/* ---------- shared bench pieces ---------- */
function bench(g, w, d, x = 0, z = 0) { const b = named(new THREE.Mesh(new RoundedBoxGeometry(w, .06, d, 3, .02), mat(0xc8894e, { roughness: .7 })), 'سطح العمل'); b.position.set(x, .03, z); g.add(b); return .06; }
/** Pour from `obj` (group with lip at lipLocal) so that the lip ends above `at`; flow(k) is called while it pours. */
function pour(R, obj, lipLocal, at, { th = 1.7, dur = 1.6, stream, flow, end, lift = .2 }) {
  const home = obj.position.clone(), homeRot = obj.rotation.z, pos = V(), W = V();
  const sgn = Math.sign(th);
  R.add(.7, k => { pos.copy(at).sub(lipLocal.clone().applyAxisAngle(V(0, 0, 1), th)); obj.position.lerpVectors(home, pos, easeIO(k)); obj.position.y += Math.sin(Math.PI * k) * lift; })
    .add(.45, k => { obj.rotation.z = homeRot + th * easeIO(k); })
    .add(dur, k => { W.copy(lipLocal).applyAxisAngle(V(0, 0, 1), obj.rotation.z).add(obj.position); flow?.(k, W); if (stream) stream.set(W, stream.to()); obj.rotation.z = homeRot + th + sgn * .12 * k; }, null, () => { if (stream) stream.visible = false; end?.(); })
    .add(.45, k => { obj.rotation.z = homeRot + (th + sgn * .12) * (1 - easeIO(k)); })
    .add(.7, k => { obj.position.lerpVectors(pos, home, easeIO(k)); obj.position.y += Math.sin(Math.PI * k) * lift; });
}
/** Rubber-bulb dropper standing in the litmus bottle; .drop(R, over, onDrop) moves it, squeezes one drop and returns. */
function makeDropper(g, home, color) {
  const d = named(new THREE.Group(), 'قطّارة'); d.position.copy(home); g.add(d);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(.012, .006, .32, 12), glassM()); tube.position.y = .16; d.add(tube);
  const inside = new THREE.Mesh(new THREE.CylinderGeometry(.008, .005, .14, 10), basic(color, { opacity: .8 })); inside.position.y = .08; d.add(inside);
  const bulb = new THREE.Mesh(new THREE.CapsuleGeometry(.032, .07, 6, 14), mat(0x2b2b2b, { roughness: .7 })); bulb.position.y = .38; d.add(bulb);
  const drop = new THREE.Mesh(new THREE.SphereGeometry(.014, 12, 8), new THREE.MeshPhysicalMaterial({ color, roughness: .1, transmission: .2, transparent: true, opacity: .9 })); drop.visible = false; g.add(drop);
  d.drop = (R, over, surfY, onDrop) => {
    const top = home.clone().add(V(0, .35, 0)), above = over.clone().add(V(0, .12, 0));
    R.add(.5, k => { d.position.lerpVectors(home, top, easeIO(k)); })
      .add(.7, k => { d.position.lerpVectors(top, above, easeIO(k)); d.position.y += Math.sin(Math.PI * k) * .15; })
      .add(.35, k => { bulb.scale.set(1 + .25 * Math.sin(Math.PI * k), 1 - .2 * Math.sin(Math.PI * k), 1 + .25 * Math.sin(Math.PI * k)); }, () => { drop.visible = true; drop.position.copy(above); })
      .add(.45, k => { drop.position.set(above.x, above.y - (above.y - surfY) * k * k, above.z); }, null, () => { drop.visible = false; onDrop(); })
      .add(.7, k => { d.position.lerpVectors(above, top, easeIO(k)); d.position.y += Math.sin(Math.PI * k) * .15; })
      .add(.5, k => { d.position.lerpVectors(top, home, easeIO(k)); });
  };
  return d;
}
function stickerLabel(g, txt, x, z, w = .34) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * .4), new THREE.MeshStandardMaterial({ map: labelTex([txt], { w: 256, h: 102 }), roughness: .85 }));
  m.rotation.x = -Math.PI / 2 + .25; m.position.set(x, .068, z); named(m, txt.replace('_{3}', '₃')); g.add(m); return m;
}

/* ======================= p147: neutralisation ======================= */
function buildNeut(g, st) {
  const Y0 = bench(g, 3.6, 1.8, 0, -.1), R = runner();
  const X = [.75, 0, -.75];
  const BK = X.map((x, i) => {
    const b = addMeniscus(makeBeaker({ r: .17, h: .45 })); named(b, `البيشر ${ORD[i]}`); b.position.set(x, Y0, .15); b.setLevel(0); g.add(b);
    const plume = makeGrains(b, 70, { color: LIQ.neutralLitmus, size: .028, shape: 'ball', name: 'محلول عبّاد الشّمس ينتشر في المحلول', opacity: .5 });
    const tag = makeTag({ w: 300, h: 150, height: .2, size: 46 }); tag.position.set(x, Y0 + .66, .15); tag.visible = false; g.add(tag);
    return { b, plume, tag, vol: 0, col: 0, from: new THREE.Color(LIQ.water), to: null, k: 1 };
  });
  const naoh = makeBottle({ name: 'محلول هدروكسيد الصّوديوم', label: ['NaOH'], r: .1, h: .3, cap: 0x2a5f8a }); naoh.position.set(1.45, Y0, -.45); g.add(naoh);
  const hcl = makeBottle({ name: 'محلول حمض كلور الماء', label: ['HCl'], r: .1, h: .3, cap: 0x8a2a2a }); hcl.position.set(-1.45, Y0, -.45); g.add(hcl);
  const lit = makeBottle({ name: 'محلول عبّاد الشّمس', label: ['عبّاد الشّمس'], r: .08, h: .22, liquid: LIQ.neutralLitmus, amber: true, liqOpacity: .9 }); lit.position.set(0, Y0, -.6); g.add(lit);
  const dropper = makeDropper(g, V(0, Y0 + .2, -.6), LIQ.neutralLitmus);
  const stream = makeStream(LIQ.water, .01); g.add(stream);
  const IONS = [['NaOH', 'Na^{+} + OH^{-}'], ['HCl', 'H^{+} + Cl^{-}'], ['NaCl', 'Na^{+} + Cl^{-}']];
  const COL = [LIQ.baseLitmus, LIQ.acidLitmus, LIQ.neutralLitmus];
  let last = -1, busyStep = -1;
  const pourInto = (bottle, i, mL, sgn) => {
    const B = BK[i], target = B.b.position.clone().add(V(sgn * .05, .45 + .1, 0));
    let v0 = 0; stream.to = () => V(B.b.position.x, Y0 + B.b.top(), B.b.position.z);
    pour(R, bottle, V(sgn * bottle.r * .32, bottle.lipY, 0), target, { th: -sgn * 1.85, dur: 1.2, stream, flow: k => { if (k < .02) v0 = B.vol; B.vol = v0 + mL * k; } });
  };
  const steps = [
    () => { pourInto(naoh, 0, 10, -1); addDrop(0); },
    () => { pourInto(hcl, 1, 10, 1); addDrop(1); },
    () => { pourInto(naoh, 2, 5, -1); pourInto(hcl, 2, 5, 1); addDrop(2); },
  ];
  function addDrop(i) {
    const B = BK[i];
    R.add(0, null, () => { busyStep = i; });
    dropper.drop(R, B.b.position.clone().add(V(0, .45, 0)), Y0 + .01 + levelOf(B.b, 10) * .45 * .92, () => {
      B.to = new THREE.Color(COL[i]); B.col = 0;
      B.plume.material.color.set(COL[i]);
      for (let n = 0; n < 70; n++) { const q = B.plume.spawn(V(0, B.b.top() - .01, 0), .03); if (q) q.v.set((Math.random() - .5) * .15, -.05 - Math.random() * .15, (Math.random() - .5) * .15); }
    });
    R.add(0, null, () => { B.tag.visible = true; B.tag.set(IONS[i]); busyStep = -1; });
  }
  const step = i => { if (st.ns !== i) return; st.ns = i + 1; last = i; steps[i](); };
  return {
    step,
    reset() { R.clear(); st.ns = 0; last = -1; busyStep = -1; stream.visible = false; [naoh, hcl].forEach((b, j) => { b.rotation.set(0, 0, 0); b.position.set(j ? -1.45 : 1.45, Y0, -.45); }); dropper.position.set(0, Y0 + .2, -.6); BK.forEach(B => { B.vol = 0; B.col = 0; B.to = null; B.plume.reset(); B.tag.visible = false; B.b.setColor(LIQ.water); }); },
    update(dt) {
      R.update(dt);
      BK.forEach(B => {
        B.b.setLevel(levelOf(B.b, B.vol));
        if (B.to) { B.col = Math.min(1, B.col + dt * .5); B.b.setColor(B.from.clone().lerp(B.to, easeIO(B.col))); B.b.setOpacity(.78 + .1 * B.col); B.plume.material.opacity = .55 * (1 - B.col); }
        B.plume.update(dt, { surf: B.b.top(), R: .15, sink: .03, jitter: .5, swirl: .6 });
      });
    },
    readout() {
      const i = Math.max(0, last), B = BK[i], done = B.to && B.col >= 1;
      const NOTES = [
        'يتلوّن محلول هدروكسيد الصّوديوم باللّون الأزرق عند إضافة قطرة من محلول عبّاد الشّمس.',
        'يتلوّن محلول حمض كلور الماء باللّون الأحمر عند إضافة قطرة من محلول عبّاد الشّمس.',
        'يُلوّن محلول ملح كلوريد الصّوديوم عبّاد الشّمس باللّون البنفسجيّ. المعادلة المعبّرة عن التفاعل: ' + iso('NaOH(aq) + HCl(aq) → NaCl(aq) + H₂O(l)') + '. نتيجة: يتشكّل الملح من تفاعل تعديل أساس مع حمض.',
      ];
      const note = last < 0 ? 'أبدأ بالخطوة الأولى من خطوات التجربة.' : done ? NOTES[i] : 'أضيف قطرة من محلول عبّاد الشّمس، ماذا ألاحظ؟';
      return { cap: `حجم المحلول في البيشر ${ORD[i]}`, value: Math.round(B.vol * 10) / 10, unit: 'mL', formula: '', note, meter: B.vol / 10 };
    },
  };
}

/* ======================= p150: colours of salts ======================= */
function heapCrystals(parent, color, n = 130, r = .17, h = .1, name) {
  const im = named(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.5, 0), mat(color, { roughness: .35, metalness: .05 }), n), name); parent.add(im);
  const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(), p = V();
  for (let i = 0; i < n; i++) {
    const y = Math.pow(Math.random(), 1.6) * h, rr = Math.sqrt(Math.random()) * r * (1 - y / h * .9), a = Math.random() * 6.283;
    p.set(rr * Math.cos(a), y + .01, rr * Math.sin(a)); s.setScalar(.018 + Math.random() * .022); q.random(); M4.compose(p, q, s); im.setMatrixAt(i, M4);
  }
  const col = new THREE.Color(color), c = new THREE.Color();
  for (let i = 0; i < n; i++) { c.copy(col).offsetHSL(0, 0, (Math.random() - .5) * .12); im.setColorAt(i, c); }
  return im;
}
function buildColors(g, st) {
  const Y0 = bench(g, 3.6, 2, 0, -.1), R = runner();
  const X = [.95, 0, -.95];
  const S = SALTS.map((s, i) => {
    const grp = named(new THREE.Group(), `${s.n} ${s.fp}`); grp.position.set(X[i], Y0, .4); g.add(grp);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(.42, 32, 8, 0, Math.PI * 2, Math.PI * .8, Math.PI * .2), glassM()); dish.rotation.x = Math.PI; dish.position.y = .4; grp.add(dish);
    const heap = heapCrystals(grp, s.c, 140, .19, .12, `${s.n} ${s.fp}`);
    const tag = makeTag({ w: 420, h: 150, height: .2, size: 40 }); tag.set([s.n, s.f]); tag.position.set(X[i], Y0 + .02, .95); g.add(tag);
    const bk = addMeniscus(makeBeaker({ r: .24, h: .6 })); named(bk, 'بيشر فيه ماء مقطّر'); bk.position.set(X[i], Y0, -.45); bk.setLevel(.55); g.add(bk);
    const gr = makeGrains(bk, 90, { color: s.c, size: .016, shape: 'ico', name: s.soluble ? `${s.n} يذوب في الماء` : `${s.n} لا يذوب في الماء` });
    return { s, grp, heap, tag, bk, gr, col: 0, ph: 0, stir: 0 };
  });
  const rod = makeRod(); const rodHome = V(1.65, Y0 + .02, .2); rod.rotation.z = Math.PI / 2 - .04; rod.position.copy(rodHome); g.add(rod);
  const ring = new THREE.Mesh(new THREE.RingGeometry(.44, .48, 48), basic(0x0F4A3C, { opacity: .55 })); ring.rotation.x = -Math.PI / 2; g.add(ring);
  const dissolve = () => {
    if (st.cd) return; st.cd = true;
    S.forEach(o => {
      const home = o.grp.position.clone(), over = o.bk.position.clone().add(V(.18, .78, 0));
      R.add(.7, k => { o.grp.position.lerpVectors(home, over, easeIO(k)); o.grp.position.y += Math.sin(Math.PI * k) * .2; })
        .add(1, k => { o.grp.rotation.z = 1.2 * Math.min(1, k * 2); o.heap.scale.setScalar(Math.max(.02, 1 - k)); while (o.gr.used() < Math.round(o.gr.all.length * k)) o.gr.spawn(V(-.05, .62, 0), .12); o.ph = 1; })
        .add(.4, k => { o.grp.rotation.z = 1.2 * (1 - k); })
        .add(.7, k => { o.grp.position.lerpVectors(over, home, easeIO(k)); o.grp.position.y += Math.sin(Math.PI * k) * .2; });
      const rin = o.bk.position.clone().add(V(.04, .08, 0));
      R.add(.5, k => { rod.position.lerpVectors(rodHome, rin, easeIO(k)); rod.rotation.z = (Math.PI / 2 - .04) * (1 - easeIO(k)) + .1 * easeIO(k); }, () => { o.ph = 2; })
        .add(2, k => { o.stir = 1; const a = k * Math.PI * 8; rod.position.set(rin.x + Math.cos(a) * .09, rin.y, rin.z + Math.sin(a) * .09); rod.rotation.set(Math.sin(a) * .1, 0, -Math.cos(a) * .1); }, null, () => { o.stir = 0; o.ph = 3; })
        .add(.5, k => { rod.position.lerpVectors(rin, rodHome, easeIO(k)); rod.position.y += Math.sin(Math.PI * k) * .3; rod.rotation.x = 0; rod.rotation.z = .1 + (Math.PI / 2 - .14) * easeIO(k); });
    });
  };
  return {
    dissolve,
    tap(hit) { let ob = hit.object; while (ob && ob !== g) { const i = S.findIndex(o => o.grp === ob || o.bk === ob); if (i >= 0) { st.cs = i; return true; } ob = ob.parent; } return false; },
    reset() { R.clear(); st.cd = false; S.forEach((o, i) => { o.grp.position.set(X[i], Y0, .4); o.grp.rotation.set(0, 0, 0); o.heap.scale.setScalar(1); o.gr.reset(); o.col = 0; o.ph = 0; o.stir = 0; o.bk.setColor(LIQ.water); o.bk.setOpacity(.78); }); rod.position.copy(rodHome); rod.rotation.set(0, 0, Math.PI / 2 - .04); },
    update(dt) {
      R.update(dt);
      const so = S[clamp(st.cs | 0, 0, 2)]; ring.position.set(so.grp.position.x, Y0 + .005, so.grp.position.z);
      S.forEach(o => {
        if (!o.ph) return;
        const surf = o.bk.top();
        if (o.s.soluble) {
          o.gr.update(dt, { surf, R: .21, sink: .2, swirl: o.stir ? 6 : 0, dissolve: o.ph >= 2 ? .45 : 0 });
          if (o.ph >= 2) o.col = Math.min(1, o.col + dt * .35);
          o.bk.setColor(new THREE.Color(LIQ.water).lerp(new THREE.Color(o.s.sol), o.col)); o.bk.setOpacity(.78 + .12 * o.col);
        } else {
          o.gr.update(dt, { surf, R: .21, sink: o.ph === 3 ? .06 : .2, swirl: o.stir ? 6 : 0, suspend: o.stir ? 1 : 0, pile: .012 });
          o.col = clamp(o.col + dt * (o.stir ? 1.2 : -.15), 0, 1);
          o.bk.setColor(new THREE.Color(LIQ.water).lerp(new THREE.Color(LIQ.milky), o.col * .7)); o.bk.setOpacity(.78 + .12 * o.col);
        }
      });
    },
    readout() {
      const o = S[clamp(st.cs | 0, 0, 2)], n = S.filter(x => x.s.soluble && x.col >= 1).length;
      let note = `${o.s.n} ${iso(o.s.fp)} لونه ${o.s.cn}. تختلف ألوان الأملاح بسبب اختلاف لون أيونها الموجب.`;
      if (S.every(x => x.ph === 3 && !x.stir) && n === 2) note += ` أملاح الكبريتات ذوّابة ما عدا ${iso('BaSO₄، CaSO₄، PbSO₄')}.`;
      return { cap: 'عدد الأملاح التي ذابت في الماء', value: n, unit: 'من 3', formula: '', note, meter: n / 3 };
    },
  };
}

/* ======================= p151-152: NaCl dissolving into ions (magnified view) ======================= */
function buildDissolve(g, st) {
  const Y0 = bench(g, 5.4, 1.9, -.4, -.1), R = runner();
  const BX = -1.75;
  const bk = addMeniscus(makeBeaker({ r: .32, h: .8 })); named(bk, 'بيشر'); bk.position.set(BX, Y0, 0); bk.setLevel(0); g.add(bk);
  const wb = makeBottle({ name: 'ماء مقطّر', label: ['ماء مقطّر'], r: .15, h: .48, cap: 0x2b6b8a }); wb.position.set(-2.75, Y0, -.3); g.add(wb);
  // salt shaker (p151 figure): glass jar with a perforated metal cap
  const sh = named(new THREE.Group(), 'ملح الطّعام (كلوريد الصّوديوم)'); sh.position.set(-.95, Y0, .45); g.add(sh);
  const shp = [[0, 0], [.11, 0], [.12, .05], [.12, .3], [.1, .34]].map(([x, y]) => new THREE.Vector2(x, y));
  sh.add(new THREE.Mesh(new THREE.LatheGeometry(shp, 28), glassM()));
  const salt = new THREE.Mesh(new THREE.CylinderGeometry(.105, .105, .16, 24), mat(0xf4f4f1, { roughness: .95 })); salt.position.y = .09; sh.add(salt);
  const capS = new THREE.Mesh(new THREE.CylinderGeometry(.1, .105, .08, 24), mat(0xb9c0c6, { metalness: .85, roughness: .3 })); capS.position.y = .38; sh.add(capS);
  const grains = makeGrains(bk, 50, { color: 0xf7f7f4, size: .012, shape: 'box', name: 'بلّورات ملح الطّعام' });
  const stream = makeStream(LIQ.water, .015); g.add(stream);

  // ---- magnified view (book p151 «أستنتج» figure): a sphere joined to a red circle on the beaker ----
  const C = V(.75, 1.2, 0), RS = 1.12;
  const inset = named(new THREE.Group(), 'منظر مكبّر لما يحدث في الماء'); inset.position.copy(C); g.add(inset);
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(RS, 48, 32), new THREE.MeshPhysicalMaterial({ color: 0xdcecf3, roughness: .1, transmission: .5, transparent: true, opacity: .22, depthWrite: false, side: THREE.BackSide })); inset.add(sphere);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(RS, .012, 8, 96), basic(0xc0392b, { opacity: .85 })); inset.add(rim);
  const red = basic(0xc0392b, { opacity: .85 });
  const spot = V(BX + .05, Y0 + .3, .33);
  const circ = named(new THREE.Mesh(new THREE.TorusGeometry(.09, .008, 6, 40), red), 'المنطقة المكبّرة'); circ.position.copy(spot); g.add(circ);
  [1, -1].forEach(s => { const a = spot.clone().add(V(0, s * .09, 0)), b = C.clone().add(V(0, s * RS, 0)); const d = b.clone().sub(a); const l = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, d.length(), 6), red); l.position.copy(a).add(b).multiplyScalar(.5); l.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); g.add(l); });

  // ions: 4 x 4 x 4 lattice, Cl⁻ large green, Na⁺ smaller red (as drawn in the book)
  const D = .2, RNA = .068, RCL = .1, RO = .05, RH = .03, OH = .072, HA = 52 * Math.PI / 180;
  const naM = named(new THREE.InstancedMesh(new THREE.SphereGeometry(RNA, 20, 14), mat(ION.Na, { roughness: .35 }), 32), 'أيون صوديوم موجب Na⁺');
  const clM = named(new THREE.InstancedMesh(new THREE.SphereGeometry(RCL, 20, 14), mat(ION.Cl, { roughness: .35 }), 32), 'أيون كلور سالب Cl⁻');
  inset.add(naM, clM);
  const ions = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) {
    const na = (i + j + k) % 2 === 1, home = V(i - 1.5, j - 1.5, k - 1.5).multiplyScalar(D);
    ions.push({ na, home, p: home.clone(), v: V(), r: na ? RNA : RCL, idx: 0, out: V(), t0: 0, w: [] });
  }
  let ni = 0, ci = 0; ions.forEach(o => { o.idx = o.na ? ni++ : ci++; });
  // order: corners, edges, faces, then the inner ions
  ions.forEach(o => { o.key = o.home.length() + Math.random() * .05; o.out.copy(o.home).normalize(); if (o.out.lengthSq() < .5) o.out.randomDirection(); });
  const order = ions.slice().sort((a, b) => b.key - a.key);
  order.forEach((o, n) => { o.t0 = .6 + n * .19; });
  // water molecules: 3 for each ion's shell + free ones
  const NW = 64 * 3 + 40;
  const oM = named(new THREE.InstancedMesh(new THREE.SphereGeometry(RO, 14, 10), mat(ION.O, { roughness: .4 }), NW), 'جزيء ماء');
  const hM = named(new THREE.InstancedMesh(new THREE.SphereGeometry(RH, 10, 8), mat(ION.H, { roughness: .4 }), NW * 2), 'جزيء ماء');
  inset.add(oM, hM);
  const rndIn = (rmin, rmax) => V().randomDirection().multiplyScalar(rmin + Math.random() * (rmax - rmin));
  const W = Array.from({ length: NW }, (_, i) => ({ p: rndIn(.55, RS * .88), v: V().randomDirection().multiplyScalar(.1), ax: V().randomDirection(), ph: Math.random() * 6.3, sp: .6 + Math.random(), q: new THREE.Quaternion(), ion: i < 192 ? ions.indexOf(order[Math.floor(i / 3)]) : null, slot: i % 3, blend: 0, from: V(), fq: new THREE.Quaternion() }));
  ions.forEach(o => {
    const a = o.out, perp = new THREE.Vector3().crossVectors(a, Math.abs(a.y) < .9 ? V(0, 1, 0) : V(1, 0, 0)).normalize();
    o.slots = [0, 1, 2].map(s => { const pp = perp.clone().applyAxisAngle(a, s * 2.094); return a.clone().multiplyScalar(Math.cos(1.05)).addScaledVector(pp, Math.sin(1.05)).normalize(); });
  });
  const naTag = makeTag({ w: 160, h: 80, height: .1, size: 48, bg: 'rgba(245,246,244,.85)' }); naTag.set('Na^{+}'); naTag.visible = false; inset.add(naTag);
  const clTag = makeTag({ w: 160, h: 80, height: .1, size: 48, bg: 'rgba(245,246,244,.85)' }); clTag.set('Cl^{-}'); clTag.visible = false; inset.add(clTag);
  const firstNa = order.find(o => o.na), firstCl = order.find(o => !o.na);
  const eq = makeTag({ w: 760, h: 110, height: .2, size: 54 }); eq.set('NaCl_{(s)} → Na^{+}_{(aq)} + Cl^{-}_{(aq)}'); eq.position.set(C.x, C.y + RS + .2, 0); eq.visible = false; g.add(eq);

  let water = 0, clock = -1, wAlpha = 0, lattice = 0;   // clock: seconds since the salt reached the water (-1 = not yet)
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = V(0, 1, 0), H1 = V(Math.sin(HA), Math.cos(HA), 0), H2 = V(-Math.sin(HA), Math.cos(HA), 0), T = V(), T2 = V(), S1 = V(1, 1, 1);
  const tq = new THREE.Quaternion(), tp = V(), negd = V();
  const steps = [
    () => { stream.to = () => V(BX, Y0 + bk.top(), 0); pour(R, wb, V(wb.r * .32, wb.lipY, 0), V(BX - .12, Y0 + .95, 0), { th: -1.8, dur: 2, stream, flow: k => { water = 250 * k; } }); },
    () => {
      const home = sh.position.clone(), over = V(BX + .15, Y0 + 1.15, 0);
      R.add(.8, k => { sh.position.lerpVectors(home, over, easeIO(k)); sh.position.y += Math.sin(Math.PI * k) * .2; })
        .add(.4, k => { sh.rotation.z = 2.4 * easeIO(k); })
        .add(1.6, k => { sh.rotation.z = 2.4 + .25 * Math.sin(k * Math.PI * 10); while (grains.used() < Math.round(50 * k)) grains.spawn(V(.05 + Math.random() * .1 - .05, .95, 0), .1); }, null, () => { clock = 0; })
        .add(.4, k => { sh.rotation.z = 2.4 * (1 - easeIO(k)); })
        .add(.8, k => { sh.position.lerpVectors(over, home, easeIO(k)); sh.position.y += Math.sin(Math.PI * k) * .2; });
    },
  ];
  const step = i => { if (st.ds !== i) return; st.ds = i + 1; steps[i](); };
  const reset = () => {
    R.clear(); st.ds = 0; water = 0; clock = -1; wAlpha = 0; lattice = 0; grains.reset(); stream.visible = false;
    wb.position.set(-2.75, Y0, -.3); wb.rotation.set(0, 0, 0); sh.position.set(-.95, Y0, .45); sh.rotation.set(0, 0, 0);
    ions.forEach(o => { o.p.copy(o.home); o.v.set(0, 0, 0); }); W.forEach(w => { w.blend = 0; w.p.copy(rndIn(.55, RS * .88)); }); naTag.visible = clTag.visible = eq.visible = false;
  };
  const freed = () => clock < 0 ? 0 : ions.filter(o => clock > o.t0).length / 64;
  return {
    step, reset,
    update(dt, t) {
      R.update(dt);
      bk.setLevel(levelOf(bk, water));
      if (clock >= 0) clock += dt;
      const f = freed();
      grains.update(dt, { surf: bk.top(), R: .29, sink: .15, dissolve: clock >= 0 ? .25 : 0 });
      // inset fades in with the water; the crystal grows in when the salt is added
      wAlpha = Math.min(1, wAlpha + dt * (water > 10 ? 1.5 : 0));
      lattice = Math.min(1, lattice + dt * (clock >= 0 || grains.used() > 0 ? 1.4 : 0));
      oM.visible = hM.visible = wAlpha > .01; naM.visible = clM.visible = lattice > .01;
      const ext = .32 * Math.cbrt(1 - f) + .12;
      // ions
      ions.forEach(o => {
        const dtI = clock - o.t0;
        if (clock < 0 || dtI < 0) o.p.copy(o.home).multiplyScalar(lattice);
        else if (dtI < 1.4) { const e = easeIO(dtI / 1.4); o.p.copy(o.home).addScaledVector(o.out, e * .55); o.v.copy(o.out).multiplyScalar(.12); }
        else {
          o.v.x += (Math.random() - .5) * dt * .6; o.v.y += (Math.random() - .5) * dt * .6; o.v.z += (Math.random() - .5) * dt * .6;
          const rr = o.p.length(); if (rr < ext + .2) o.v.addScaledVector(o.p, dt * .4 / Math.max(.05, rr));
          o.v.multiplyScalar(.985); o.p.addScaledVector(o.v, dt);
          const lim = RS * .8; if (o.p.length() > lim) { o.p.setLength(lim); o.v.reflect(T.copy(o.p).normalize()).multiplyScalar(.6); }
        }
        T.copy(o.p); M4.compose(T, Q.identity(), S1.setScalar(lattice > .01 ? Math.max(.01, lattice) : .01));
        (o.na ? naM : clM).setMatrixAt(o.idx, M4);
      });
      naM.instanceMatrix.needsUpdate = clM.instanceMatrix.needsUpdate = true;
      // water molecules
      W.forEach((w, i) => {
        const o = w.ion !== null ? ions[w.ion] : null;
        const attach = o && clock >= 0 && clock > o.t0 - .9;
        // free motion
        w.q.setFromAxisAngle(w.ax, w.ph + t * w.sp);
        w.v.x += (Math.random() - .5) * dt * .8; w.v.y += (Math.random() - .5) * dt * .8; w.v.z += (Math.random() - .5) * dt * .8; w.v.multiplyScalar(.985);
        w.p.addScaledVector(w.v, dt);
        const rr = w.p.length(); if (rr > RS * .88) { w.p.setLength(RS * .88); w.v.multiplyScalar(-.5); }
        if (lattice > .5 && Math.max(Math.abs(w.p.x), Math.abs(w.p.y), Math.abs(w.p.z)) < ext + .06) w.p.addScaledVector(T.copy(w.p).normalize(), dt * .8);
        let P = w.p, q = w.q;
        if (attach) {
          w.blend = Math.min(1, w.blend + dt / .9);
          const d = o.slots[w.slot];
          if (o.na) { tp.copy(o.p).addScaledVector(d, o.r + RO * .9); tq.setFromUnitVectors(Y, d); }
          else { tp.copy(o.p).addScaledVector(d, o.r + RH + OH * .95); tq.setFromUnitVectors(H1, negd.copy(d).negate()); }
          const e = easeIO(w.blend); T2.lerpVectors(w.p, tp, e); P = T2; q = Q.copy(w.q).slerp(tq, e);
          if (w.blend >= 1) w.p.copy(tp);
        }
        const s = wAlpha;
        M4.compose(P, q, S1.setScalar(Math.max(.001, s))); oM.setMatrixAt(i, M4);
        T.copy(H1).multiplyScalar(OH).applyQuaternion(q).add(P); M4.compose(T, q, S1.setScalar(Math.max(.001, s))); hM.setMatrixAt(2 * i, M4);
        T.copy(H2).multiplyScalar(OH).applyQuaternion(q).add(P); M4.compose(T, q, S1.setScalar(Math.max(.001, s))); hM.setMatrixAt(2 * i + 1, M4);
      });
      oM.instanceMatrix.needsUpdate = hM.instanceMatrix.needsUpdate = true;
      if (clock > firstNa.t0 + .4) { naTag.visible = true; naTag.position.copy(firstNa.p).add(V(0, .2, 0)); }
      if (clock > firstCl.t0 + .4) { clTag.visible = true; clTag.position.copy(firstCl.p).add(V(0, .22, 0)); }
      eq.visible = f >= 1 && clock > order[63].t0 + 1.5;
    },
    readout() {
      const f = freed();
      let note;
      if (st.ds === 0) note = 'أسكب الماء في البيشر.';
      else if (clock < 0) note = 'أضيف ملح كلوريد الصّوديوم إلى الماء في البيشر، ماذا ألاحظ؟';
      else if (f < 1) note = 'يلعب الماء دوراً في تفكيك أيونات ملح كلوريد الصّوديوم: تحيط جزيئات الماء بكلّ أيون موجب وكلّ أيون سالب وتفصله عن البلّورة.';
      else note = 'يلعب الماء دوراً في تفكيك أيونات ملح كلوريد الصّوديوم بشكل تامّ، حيث تتوزّع الأيونات الموجبة والسّالبة في المحلول بشكل منتظم. محلول كلوريد الصّوديوم النّاتج هو محلول متجانس. معادلة تأيّن ملح كلوريد الصّوديوم: ' + iso('NaCl(s) → Na⁺(aq) + Cl⁻(aq)') + '.';
      return { cap: 'نسبة أيونات البلّورة التي فكّكها الماء', value: Math.round(f * 100), unit: '%', formula: '', note, meter: f };
    },
  };
}

/* ======================= p152-153: silver chloride precipitate and filtration ======================= */
function buildPrecip(g, st) {
  const Y0 = bench(g, 3.8, 1.9, 0, -.1), R = runner();
  const X1 = -1.1, X2 = -.35, X3 = .95;
  const b1 = addMeniscus(makeBeaker({ r: .19, h: .5 })); named(b1, 'البيشر الأوّل'); b1.position.set(X1, Y0, .15); b1.setLevel(0); g.add(b1);
  const b2 = addMeniscus(makeBeaker({ r: .19, h: .5 })); named(b2, 'البيشر الثّاني'); b2.position.set(X2, Y0, .15); b2.setLevel(0); g.add(b2);
  const b3 = addMeniscus(makeBeaker({ r: .19, h: .5 })); named(b3, 'البيشر الثّالث'); b3.position.set(X3, Y0, 0); b3.setLevel(0); g.add(b3);
  stickerLabel(g, 'AgNO_{3}', X1, .5); stickerLabel(g, 'NaCl', X2, .5);
  const ag = makeBottle({ name: 'محلول ملح نترات الفضّة', label: ['AgNO_{3}'], r: .1, h: .3, amber: true }); ag.position.set(-1.65, Y0, -.5); g.add(ag);
  const na = makeBottle({ name: 'محلول ملح كلوريد الصّوديوم', label: ['NaCl'], r: .1, h: .3, cap: 0x2a5f8a }); na.position.set(.2, Y0, -.55); g.add(na);
  // stand («حامل»), clamp, funnel («قمع») and filter paper («ورقة ترشيح») as in the book's third panel
  const steel = mat(0x8d949a, { metalness: .8, roughness: .3 });
  const stand = named(new THREE.Group(), 'حامل'); g.add(stand);
  const base = new THREE.Mesh(new RoundedBoxGeometry(.55, .04, .4, 3, .015), mat(0x3a3f44, { metalness: .4, roughness: .5 })); base.position.set(X3 + .45, Y0 + .02, -.15); stand.add(base);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, 1.4, 14), steel); pole.position.set(X3 + .58, Y0 + .72, -.2); stand.add(pole);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .58, 10), steel); arm.rotation.z = Math.PI / 2; arm.position.set(X3 + .3, Y0 + .9, -.1); arm.rotation.y = .35; stand.add(arm);
  const ringC = new THREE.Mesh(new THREE.TorusGeometry(.13, .012, 8, 32), steel); ringC.rotation.x = Math.PI / 2; ringC.position.set(X3, Y0 + .9, 0); stand.add(ringC);
  const nut = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .05, 12), mat(0xc0703a, { roughness: .5 })); nut.position.set(X3 + .58, Y0 + .9, -.2); stand.add(nut);
  const funnel = named(new THREE.Group(), 'قمع'); funnel.position.set(X3, Y0 + .36, 0); g.add(funnel);
  const fp = [[.012, 0], [.014, .38], [.03, .44], [.21, .66], [.22, .67]].map(([x, y]) => new THREE.Vector2(x, y));
  funnel.add(new THREE.Mesh(new THREE.LatheGeometry(fp, 32), glassM()));
  const paper = named(new THREE.Mesh(new THREE.ConeGeometry(.19, .2, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0xfbfaf6, roughness: .95, side: THREE.DoubleSide, transparent: true, opacity: .93 })), 'ورقة ترشيح'); paper.rotation.x = Math.PI; paper.position.y = .565; funnel.add(paper);
  const residue = named(new THREE.Mesh(new THREE.ConeGeometry(.17, .17, 28), mat(PPT, { roughness: .95 })), 'راسب أبيض من ملح كلوريد الفضّة'); residue.rotation.x = Math.PI; residue.position.y = .55; residue.scale.setScalar(.001); funnel.add(residue);
  const dropM = new THREE.Mesh(new THREE.SphereGeometry(.012, 10, 8), new THREE.MeshPhysicalMaterial({ color: LIQ.water, roughness: .1, transparent: true, opacity: .8 })); dropM.visible = false; g.add(dropM);
  const ppt = makeGrains(b1, 260, { color: PPT, size: .012, shape: 'ico', name: 'راسب أبيض من ملح كلوريد الفضّة' });
  const stream = makeStream(LIQ.water, .01); g.add(stream);
  let v1 = 0, v2 = 0, v3 = 0, milky = 0, mixing = 0, filtering = false, filt = 0, dripT = 0, settleT = 0;
  const steps = [
    () => { stream.to = () => V(X1, Y0 + b1.top(), .15); stream.material.color.set(LIQ.water); pour(R, ag, V(ag.r * .32, ag.lipY, 0), V(X1 - .05, Y0 + .62, .15), { th: -1.85, dur: 1.2, stream, flow: k => { v1 = 10 * k; } }); },
    () => { stream.to = () => V(X2, Y0 + b2.top(), .15); stream.material.color.set(LIQ.water); pour(R, na, V(-na.r * .32, na.lipY, 0), V(X2 + .05, Y0 + .62, .15), { th: 1.85, dur: 1.2, stream, flow: k => { v2 = 10 * k; } }); },
    () => {
      stream.to = () => V(X1 + .03, Y0 + b1.top(), .15); stream.material.color.set(LIQ.water);
      pour(R, b2, V(-.19, .5, 0), V(X1 + .1, Y0 + .64, .15), { th: 1.75, dur: 2.2, stream, flow: k => { v2 = 10 * (1 - k); v1 = 10 + 10 * k; mixing = 1; const want = Math.round(ppt.all.length * Math.min(1, k * 1.1)); while (ppt.used() < want) { const q = ppt.spawn(V(.04 + (Math.random() - .5) * .05, b1.top() - .02, (Math.random() - .5) * .05), .03); if (q) { q.v.set((Math.random() - .5) * .35, -.15 - Math.random() * .2, (Math.random() - .5) * .35); } } }, end: () => { mixing = 0; settleT = 0; } });
    },
    () => {
      stream.to = () => V(X3, Y0 + .36 + .6, 0);
      pour(R, b1, V(.19, .5, 0), V(X3 - .1, Y0 + 1.1, 0), { th: -1.7, dur: 3.2, stream, lift: .3, flow: k => { filtering = true; filt = k; v1 = 20 * (1 - k); stream.material.color.set(new THREE.Color(LIQ.water).lerp(new THREE.Color(LIQ.milky), .85)); }, end: () => { stream.material.color.set(LIQ.water); } });
    },
  ];
  const step = i => { if (st.ps !== i) return; st.ps = i + 1; steps[i](); };
  const reset = () => {
    R.clear(); st.ps = 0; v1 = v2 = v3 = 0; milky = 0; mixing = 0; filtering = false; filt = 0; ppt.reset(); residue.scale.setScalar(.001); stream.visible = false; dropM.visible = false;
    [[ag, -1.65, -.5], [na, .2, -.55]].forEach(([b, x, z]) => { b.position.set(x, Y0, z); b.rotation.set(0, 0, 0); });
    b1.position.set(X1, Y0, .15); b1.rotation.set(0, 0, 0); b2.position.set(X2, Y0, .15); b2.rotation.set(0, 0, 0); b1.setColor(LIQ.water); b1.setOpacity(.78);
  };
  return {
    step, reset,
    update(dt) {
      R.update(dt);
      // milky («عكر») as soon as the white precipitate forms
      milky = clamp(milky + dt * (ppt.used() > 0 ? 1.2 : 0) - dt * (settleT > 6 ? .04 : 0), 0, 1);
      if (!mixing && ppt.used() > 0) settleT += dt;
      b1.setColor(new THREE.Color(LIQ.water).lerp(new THREE.Color(LIQ.milky), milky * .85)); b1.setOpacity(.78 + .17 * milky);
      // filtration: the precipitate stays on the filter paper, the clear solution drips into the third beaker
      if (filtering) {
        const gone = Math.round(ppt.used() * filt); for (let i = 0; i < gone; i++) ppt.all[i].k = 0;
        residue.scale.set(1, Math.max(.001, filt), 1).multiplyScalar(Math.max(.05, Math.pow(filt, .5)));
        const target = 20 * Math.max(0, filt - .1) / .9;
        v3 += (Math.min(20, target) - v3) * Math.min(1, dt * .8);
        if (filt >= 1 && !R.busy()) v3 += (20 - v3) * Math.min(1, dt * .8);
        dripT -= dt; if (v3 < 19.9 && filt > .05) { if (dripT <= 0) { dripT = .35; dropM.visible = true; dropM.position.set(X3, Y0 + .36, 0); } dropM.position.y -= dt * 1.2; if (dropM.position.y < Y0 + b3.top()) dropM.visible = false; } else dropM.visible = false;
      }
      b1.setLevel(levelOf(b1, v1)); b2.setLevel(levelOf(b2, v2)); b3.setLevel(levelOf(b3, v3));
      ppt.update(dt, { surf: b1.top(), R: .17, sink: mixing ? .05 : .012, jitter: mixing ? .9 : .12, swirl: mixing ? 2.5 : .15, pile: .015 });
    },
    readout() {
      if (st.ps <= 2 && ppt.used() === 0) {
        const done2 = st.ps >= 2 && !R.busy();
        return { cap: done2 ? 'حجم محلول ملح كلوريد الصّوديوم في البيشر الثّاني' : 'حجم محلول ملح نترات الفضّة في البيشر الأوّل', value: done2 ? v2 : v1, unit: 'mL', formula: '', note: st.ps === 0 ? 'أسكب 10 mL من محلول ملح نترات الفضّة في البيشر الأوّل.' : st.ps === 1 ? 'أسكب 10 mL من محلول ملح كلوريد الصّوديوم في البيشر الثّاني.' : 'أضيف محلول ملح كلوريد الصّوديوم إلى محلول ملح نترات الفضّة، ماذا ألاحظ؟', meter: (v1 + v2) / 20 };
      }
      if (!filtering) return { cap: 'حجم المحلول العَكِر في البيشر الأوّل', value: v1, unit: 'mL', formula: '', note: 'يتعكّر المحلول ويظهر فيه راسب أبيض. أرشّح المحلول العَكِر، ماذا ألاحظ؟ ثمّ أستنتج.', meter: v1 / 20 };
      const end = filt >= 1 && v3 > 19.5;
      return {
        cap: 'حجم محلول ملح نترات الصّوديوم في البيشر الثّالث', value: Math.round(v3 * 10) / 10, unit: 'mL', formula: '', meter: v3 / 20,
        note: end ? 'يتشكّل راسب أبيض من ملح كلوريد الفضّة، يتمّ فصله بعمليّة الترشيح، ونلاحظ تشكّل محلول ملح نترات الصّوديوم الذّوّابة في البيشر الثّالث: ' + iso('(Ag⁺(aq) + NO₃⁻(aq)) + (Na⁺(aq) + Cl⁻(aq)) → AgCl(s) + (Na⁺(aq) + NO₃⁻(aq))') + '.' : 'يبقى الراسب الأبيض على ورقة الترشيح، ويمرّ المحلول الرائق إلى البيشر الثّالث.',
      };
    },
  };
}

export default LAB;
