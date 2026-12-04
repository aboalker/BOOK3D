import { THREE, RoundedBoxGeometry, V, mat, basic, named, LIQ, makeBeaker, makeBalance } from '../chem.js';
import { shadows, clamp, easeIO } from '../core.js';

/*
 * Lesson «المحاليل المائية» (book pp 108-115). Four scenes switched in place (no rebuild):
 *   mix    - p109 «مفهوم المحلول»: four beakers of 50 mL distilled water; a little كلوريد الصوديوم، برمنغنات البوتاسيوم،
 *            كربونات الكالسيوم، زيت is added to each and stirred. NaCl crystals vanish, KMnO4 colour spreads to the
 *            whole beaker (homogeneous); CaCO3 settles as a white layer, oil floats as a separate layer (heterogeneous).
 *   prep   - p110 «مفهوم تركيز المحلول»: distilled water in the glass vessel, 58.5 g NaCl weighed on the sensitive
 *            balance, dissolved, volume completed to one litre; n = m/M, C(mol.l⁻¹) = n/V, C(g.l⁻¹) = m/V.
 *   app    - p111 «تطبيق محلول»: 100 mL of hydrochloric acid solution containing 3.65 g of acid (H:1, Cl:35.5).
 *   dilute - p112 «تمديد المحلول»: 100 mL of NaOH solution 0.2 mol.L⁻¹ + 100 mL distilled water; the dots of the
 *            dissolved substance keep their number (n₁ = n₂) and spread over a larger volume: C₁ × V₁ = C₂ × V₂.
 * Local helpers (rich canvas tag, reagent bottle, stirring rod, spatula, pour stream, step runner, grains) could move
 * into chem.js: salts.js carries copies of the same helpers.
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
const SUBS = [
  { k: 'nacl', n: 'كلوريد الصّوديوم', ord: 'الأوّل', homo: true },
  { k: 'kmno4', n: 'برمنغنات البوتاسيوم', ord: 'الثّاني', homo: true },
  { k: 'caco3', n: 'كربونات الكالسيوم', ord: 'الثّالث', homo: false },
  { k: 'oil', n: 'زيت', ord: 'الرّابع', homo: false },
];
const OBS = {
  nacl: 'ذابت بلّورات كلوريد الصّوديوم في الماء واختفت: محلول متجانس، يكون المحلول بطور واحد.',
  kmno4: 'ذابت برمنغنات البوتاسيوم وانتشر لونها في الماء كلّه: محلول متجانس، يكون المحلول بطور واحد.',
  caco3: 'لم تذب كربونات الكالسيوم وترسّبت في قعر البيشر: محلول غير متجانس، يكون المحلول بأكثر من طور.',
  oil: 'لم يذب الزيت في الماء وطفا فوقه طبقةً منفصلة: محلول غير متجانس، يكون المحلول بأكثر من طور.',
};
const M_NACL = 58.5, M_HCL = 36.5;
const MIX_X = [1.2, .4, -.4, -1.2];        // first beaker on the right, as in the book's figure
const SCENES = {
  mix: view(0, .4, .2, 4.3, .36),
  prep: view(-.35, .85, 0, 6.2),
  app: view(.25, .75, 0, 4.2),
  dilute: view(.2, .7, 0, 4.6),
};
const VARIANTS = {
  mix: { state: { scene: 'mix', mx: [0, 0, 0, 0] }, caption: 'أضع كمّيّة قليلة من كلوريد الصّوديوم في البيشر الأوّل، ثمّ أحرّكه وأنتظر عدّة دقائق. ماذا ألاحظ؟ ثمّ أكرّر التجربة مع كلّ من برمنغنات البوتاسيوم وكربونات الكالسيوم والزيت.' },
  prep: { state: { scene: 'prep', m: 58.5, V: 1, ps: 0, cg: false }, caption: 'أحضّر محلولاً لكلوريد الصّوديوم: أتّبع خطوات التجربة بالترتيب، ثمّ أحسب النسبتين n/V وm/V.' },
  app: { state: { scene: 'app', mA: 3.65, VA: 100, cg: true }, caption: 'تطبيق محلول: محلول لحمض كلور الماء حجمه 100 mL يحوي 3.65 g من الحمض. أحسب التركيز الغرامي والتركيز المولي لهذا المحلول (H:1, Cl:35.5).' },
  dilute: { state: { scene: 'dilute', C1: .2, V1: 100, Vw: 100, added: false }, caption: 'تطبيق محلول: لديك 100 mL من محلول لهيدروكسيد الصّوديوم تركيزه 0.2 mol.L⁻¹، أضيف إليه 100 mL من الماء المقطّر. أحسب تركيز محلول هيدروكسيد الصّوديوم بعد التمديد.' },
};
const isPrep = st => st.scene === 'prep' || st.scene === 'app';
/** Typed values bypass the slider steps: snap every control back onto its grid (keeps exercise data unreachable). */
function snapAll(st) {
  for (const c of LAB.ctl) { const v = st[c.k]; if (typeof v !== 'number') continue; const s = +clamp(c.min + Math.round((v - c.min) / c.step) * c.step, c.min, c.max).toFixed(4); if (s !== v) st[c.k] = s; }
}

const LAB = {
  id: 'solution', tab: 'المحاليل المائية',
  title: 'المحاليل المائية: المحلول وتركيزه وتمديده',
  lead: 'يتكوّن المحلول من مادّة مذيبة (المُحِلّ) ومن مادّة مُذابة (المُنحلّ). تسمّى نسبة عدد مولات المادّة المذابة إلى حجم المحلول بالتركيز المولي للمحلول <span class="ltr">C<sub>(mol.l⁻¹)</sub> = n / V</span>، وتسمّى نسبة كتلة المادّة المذابة إلى حجم المحلول بالتركيز الغرامي للمحلول <span class="ltr">C<sub>(g.l⁻¹)</sub> = m / V</span>. قانون التمديد: <span class="ltr">C<sub>1</sub> × V<sub>1</sub> = C<sub>2</sub> × V<sub>2</sub></span>.',
  caption: VARIANTS.mix.caption,
  state: { scene: 'mix', mx: [0, 0, 0, 0], m: 58.5, V: 1, ps: 0, cg: false, mA: 3.65, VA: 100, C1: .2, V1: 100, Vw: 100, added: false },
  variants: VARIANTS,
  ctl: [
    // ranges and steps keep the book's solved examples and avoid the data of the unsolved exercises (p111 نشاط, p114 Q2.1, p115 problems)
    { k: 'm', l: 'كتلة المادّة المذابة m', min: .5, max: 120, step: .05, u: 'g', show: st => st.scene === 'prep' },
    { k: 'V', l: 'حجم المحلول V', min: .25, max: 1, step: .25, u: 'L', show: st => st.scene === 'prep' },
    { k: 'mA', l: 'كتلة المادّة المذابة m', min: .5, max: 8, step: .05, u: 'g', show: st => st.scene === 'app' },
    { k: 'VA', l: 'حجم المحلول V', min: 40, max: 490, step: 30, u: 'mL', show: st => st.scene === 'app' },
    { k: 'C1', l: 'تركيز المحلول قبل التمديد C₁', min: .05, max: .95, step: .15, u: 'mol.L⁻¹', show: st => st.scene === 'dilute' },
    { k: 'V1', l: 'حجم المحلول قبل التمديد V₁', min: 20, max: 250, step: 10, u: 'mL', show: st => st.scene === 'dilute' },
    { k: 'Vw', l: 'حجم الماء المقطّر المضاف', min: 0, max: 300, step: 10, u: 'mL', show: st => st.scene === 'dilute' },
  ],
  sw: [{ k: 'cg', on: 'أعرض التركيز الغرامي', off: 'أعرض التركيز المولي', flip: true, show: isPrep }],
  act: [
    { l: 'أضع كمّيّة قليلة من كلوريد الصّوديوم في البيشر الأوّل، ثمّ أحرّكه', fn: 'add0', show: st => st.scene === 'mix' && !st.mx[0] },
    { l: 'أكرّر التجربة مع برمنغنات البوتاسيوم', fn: 'add1', show: st => st.scene === 'mix' && !st.mx[1] },
    { l: 'أكرّر التجربة مع كربونات الكالسيوم', fn: 'add2', show: st => st.scene === 'mix' && !st.mx[2] },
    { l: 'أكرّر التجربة مع الزيت', fn: 'add3', show: st => st.scene === 'mix' && !st.mx[3] },
    { l: '1. أضع كمّيّة من الماء المقطّر (أقلّ من ليتر) في الوعاء الزّجاجيّ', fn: 'pWater', show: st => st.scene === 'prep' && st.ps === 0 },
    { l: '2. أزن بدقّة الكتلة m من ملح كلوريد الصّوديوم النّقي بميزان حسّاس', fn: 'pWeigh', show: st => st.scene === 'prep' && st.ps === 1 },
    { l: '4. أذيب الملح في الماء المقطّر بشكل تامّ', fn: 'pDissolve', show: st => st.scene === 'prep' && st.ps === 2 },
    { l: '4. ثمّ أكمل حجم المحلول بالماء المقطّر إلى الحجم V', fn: 'pFill', show: st => st.scene === 'prep' && st.ps === 3 },
    { l: 'أضيف الماء المقطّر إلى المحلول', fn: 'dAdd', show: st => st.scene === 'dilute' && !st.added },
    { l: 'أعيد التجربة', fn: 'reset' },
    { l: 'مفهوم المحلول', fn: 'goMix', show: st => st.scene !== 'mix' },
    { l: 'مفهوم تركيز المحلول', fn: 'goPrep', show: st => st.scene !== 'prep' },
    { l: 'تطبيق محلول: حمض كلور الماء', fn: 'goApp', show: st => st.scene !== 'app' },
    { l: 'تمديد المحلول', fn: 'goDilute', show: st => st.scene !== 'dilute' },
  ],
  goal: null,

  build(g, st, ctx) {
    if (st.variant) { const v = VARIANTS[st.variant]; if (v) Object.assign(st, structuredClone(v.state)); delete st.variant; }
    if (!SCENES[st.scene]) st.scene = 'mix';
    Object.assign(st, { mx: [0, 0, 0, 0], ps: 0, added: false });   // animations do not survive a rebuild: start the steps again
    const cam = camTween(ctx);
    const scenes = {};
    for (const k of Object.keys(SCENES)) { scenes[k] = new THREE.Group(); g.add(scenes[k]); }
    const mix = buildMix(scenes.mix, st);
    const prep = buildPrep(scenes.prep, st);
    const app = buildApp(scenes.app, st);
    const dil = buildDilute(scenes.dilute, st);
    shadows(g);
    const parts = { mix, prep, app, dilute: dil };
    let shown = null;
    const show = (k, tween) => { shown = k; for (const s of Object.keys(scenes)) setShown(scenes[s], s === k); if (tween) { cam.go(SCENES[k].cam, SCENES[k].target); ctx.setCaption?.(VARIANTS[k].caption); } };
    show(st.scene, false);
    const go = k => { if (st.scene === k) return; st.scene = k; show(k, true); };
    const S = SCENES[st.scene];
    return {
      floor: 0, cam: S.cam, target: S.target,
      add0: () => mix.add(0), add1: () => mix.add(1), add2: () => mix.add(2), add3: () => mix.add(3),
      pWater: () => prep.step(0), pWeigh: () => prep.step(1), pDissolve: () => prep.step(2), pFill: () => prep.step(3),
      dAdd: () => dil.add(),
      reset() { parts[st.scene].reset(); },
      goMix: () => go('mix'), goPrep: () => go('prep'), goApp: () => go('app'), goDilute: () => go('dilute'),
      onTap(hit) { return st.scene === 'mix' ? mix.tap(hit) : false; },
      probe: () => parts[st.scene].probe?.() || { pos: V(), show: false },
      readout: () => parts[st.scene].readout(),
      update(dt, t) {
        snapAll(st);
        if (shown !== st.scene) show(st.scene, true);
        cam.update(dt);
        parts[st.scene].update(dt, t);
      },
    };
  },
};

/* ======================= p109: four beakers ======================= */
function buildMix(g, st) {
  const R = .25, H = .7, LV = levelOf({ radius: R, height: H }, 50);   // 50 mL of distilled water
  const tools = runner();
  const shelf = named(new THREE.Mesh(new RoundedBoxGeometry(3.4, .06, 1.5, 3, .02), mat(0xc8894e, { roughness: .7 })), 'سطح العمل'); shelf.position.set(0, .03, .2); g.add(shelf);
  const B = SUBS.map((s, i) => {
    const bk = makeBeaker({ r: R, h: H }); named(bk, `البيشر ${s.ord}: 50 mL ماء مقطّر`);
    bk.position.set(MIX_X[i], .06, 0); addMeniscus(bk); bk.setLevel(LV); g.add(bk);
    const surf = surfY(bk), Rin = R * .93;
    const tag = makeTag({ w: 420, h: 96, height: .17, size: 40 }); tag.set(s.n); tag.position.set(MIX_X[i], .02, .62); g.add(tag);
    const res = makeTag({ w: 360, h: 96, height: .16, size: 40, color: '#0A352B', bg: 'rgba(227,237,233,.95)' }); res.position.set(MIX_X[i], H + .32, 0); res.visible = false; g.add(res);
    // the substance in front of its beaker: watch glass with crystals / powder, or a small bottle of oil
    let src;
    if (s.k === 'oil') { src = makeBottle({ name: 'زيت', label: ['زيت'], r: .075, h: .22, liquid: LIQ.oil, liqOpacity: .9 }); src.position.set(MIX_X[i] + .05, .06, .55); g.add(src); }
    else {
      src = named(new THREE.Group(), s.n); src.position.set(MIX_X[i] + .05, .06, .5); g.add(src);
      const dish = new THREE.Mesh(new THREE.SphereGeometry(.16, 24, 8, 0, Math.PI * 2, Math.PI * .78, Math.PI * .22), glassM()); dish.rotation.x = Math.PI; dish.position.y = .155; src.add(dish);
      const heapC = s.k === 'kmno4' ? 0x3a1438 : 0xf3f1ec;
      const heap = new THREE.Mesh(new THREE.SphereGeometry(.07, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(heapC, { roughness: s.k === 'kmno4' ? .35 : .9, metalness: s.k === 'kmno4' ? .2 : 0 })); heap.scale.y = .45; heap.position.y = .012; src.add(heap);
    }
    const o = { s, i, bk, surf, Rin, tag, res, src, ph: 0, t: 0, stir: 0 };
    if (s.k === 'nacl') o.gr = makeGrains(bk, 60, { color: 0xf7f7f4, size: .014, shape: 'box', name: 'بلّورات كلوريد الصّوديوم' });
    if (s.k === 'kmno4') {
      o.gr = makeGrains(bk, 26, { color: 0x2f0f2e, size: .016, shape: 'ico', name: 'بلّورات برمنغنات البوتاسيوم' });
      o.cloud = makeGrains(bk, 150, { color: LIQ.kmno4, size: .03, shape: 'ball', name: 'دقائق برمنغنات البوتاسيوم تنتشر في الماء', opacity: .5 });
    }
    if (s.k === 'caco3') o.gr = makeGrains(bk, 170, { color: 0xf4f2ec, size: .011, shape: 'ico', name: 'مسحوق كربونات الكالسيوم' });
    if (s.k === 'oil') {
      o.gr = makeGrains(bk, 80, { color: LIQ.oil, size: .03, shape: 'ball', name: 'قطرات الزيت', opacity: .85 });
      o.layer = named(new THREE.Mesh(new THREE.CylinderGeometry(Rin, Rin, 1, 36), new THREE.MeshStandardMaterial({ color: LIQ.oil, roughness: .2, transparent: true, opacity: .88, depthWrite: false })), 'طبقة الزيت فوق الماء');
      o.layer.visible = false; o.oil = 0; bk.add(o.layer);
    }
    return o;
  });
  const spoon = makeSpatula(); g.add(spoon);
  const spoonHome = V(-1.75, .08, .55); spoon.position.copy(spoonHome); spoon.rotation.y = .3;
  const load = new THREE.Mesh(new THREE.SphereGeometry(.034, 12, 8), mat(0xf3f1ec, { roughness: .9 })); load.scale.y = .5; load.position.y = .005; load.visible = false; spoon.add(load);
  const rod = makeRod(); g.add(rod); const rodHome = V(1.75, .05, .45);
  const restRod = () => { rod.position.copy(rodHome); rod.rotation.set(0, 0, Math.PI / 2 - .04); };
  restRod();
  const stream = makeStream(LIQ.oil, .01); g.add(stream);
  const queue = []; let active = null, last = -1, doneAll = false;
  const W = V(), L = V();

  function schedule(o) {
    active = o; o.ph = 1; o.t = 0;
    const bx = MIX_X[o.i], top = V(bx, .06 + H + .12, 0);
    if (o.s.k === 'oil') {
      const home = o.src.position.clone(), b = o.src;
      const lipLocal = V(-b.r * .32, b.lipY, 0), th = 1.9;
      const pourPos = top.clone().add(V(.06, .05, 0)).sub(lipLocal.clone().applyAxisAngle(V(0, 0, 1), th));
      tools.add(.7, k => { b.position.lerpVectors(home, pourPos, easeIO(k)); b.position.y += Math.sin(Math.PI * k) * .15; })
        .add(.4, k => { b.rotation.z = th * easeIO(k); })
        .add(1.6, k => { b.setLevel(.75 - .3 * k); W.copy(lipLocal).applyAxisAngle(V(0, 0, 1), b.rotation.z).add(b.position); L.set(bx, .06 + o.surf + o.oil * .04, 0); stream.set(W, L); o.oil = k; }, null, () => { stream.visible = false; })
        .add(.4, k => { b.rotation.z = th * (1 - easeIO(k)); })
        .add(.7, k => { b.position.lerpVectors(pourPos, home, easeIO(k)); b.position.y += Math.sin(Math.PI * k) * .15; });
    } else {
      const pick = o.src.position.clone().add(V(0, .1, 0)), over = top.clone();
      tools.add(.6, k => { spoon.position.lerpVectors(spoonHome, pick, easeIO(k)); spoon.position.y += Math.sin(Math.PI * k) * .2; spoon.rotation.x = 0; }, null, () => { load.visible = true; load.material.color.set(o.s.k === 'kmno4' ? 0x3a1438 : 0xf3f1ec); })
        .add(.7, k => { spoon.position.lerpVectors(pick, over, easeIO(k)); spoon.position.y += Math.sin(Math.PI * k) * .25; })
        .add(1.1, k => {
          spoon.rotation.x = -1.2 * Math.min(1, k * 3);
          const n = o.gr.all.length, want = Math.round(n * Math.min(1, k * 1.15));
          while (o.gr.used() < want) o.gr.spawn(V(0, H + .08, 0), .05);
          load.visible = k < .8;
        })
        .add(.6, k => { spoon.rotation.x = -1.2 * (1 - k); spoon.position.lerpVectors(over, spoonHome, easeIO(k)); spoon.position.y += Math.sin(Math.PI * k) * .25; });
    }
    // stir («أحرّكه»)
    const rodIn = V(bx + .05, .12, 0);
    tools.add(.6, k => { rod.position.lerpVectors(rodHome, rodIn, easeIO(k)); rod.rotation.z = (Math.PI / 2 - .04) * (1 - easeIO(k)) + .12 * easeIO(k); }, () => { o.ph = 2; o.t = 0; })
      .add(2.6, (k, d) => { o.stir = 1; const a = k * Math.PI * 2 * 4; rod.position.set(bx + Math.cos(a) * .1, .12, Math.sin(a) * .1); rod.rotation.set(Math.sin(a) * .12, 0, -Math.cos(a) * .12); }, null, () => { o.stir = 0; o.ph = 3; o.t = 0; })
      .add(.6, k => { rod.position.lerpVectors(rodIn, rodHome, easeIO(k)); rod.position.y += Math.sin(Math.PI * k) * .3; rod.rotation.x = 0; rod.rotation.z = .12 + (Math.PI / 2 - .16) * easeIO(k); }, null, () => { restRod(); active = null; });
  }
  function add(i) {
    if (st.mx[i]) return; st.mx[i] = 1; last = i;
    queue.push(B[i]);
  }
  function stepSub(o, dt, t) {
    o.t += dt;
    const base = { surf: o.surf, R: o.Rin };
    switch (o.s.k) {
      case 'nacl':
        o.gr.update(dt, { ...base, sink: .18, swirl: o.stir ? 7 : 0, jitter: o.stir ? .4 : 0, dissolve: o.ph >= 2 ? .32 : 0 });
        if (o.ph === 3 && o.gr.left() < .01) o.ph = 4;
        break;
      case 'kmno4': {
        o.gr.update(dt, { ...base, sink: .2, swirl: o.stir ? 7 : 0, dissolve: o.ph >= 2 ? .12 : o.ph === 1 ? .03 : 0 });
        // coloured particles leave the crystals and spread through the water
        if (o.ph >= 1 && o.cloud.used() < o.cloud.all.length && Math.random() < dt * 40) {
          const src = o.gr.all[Math.floor(Math.random() * Math.max(1, o.gr.used()))];
          if (src && src.p.y < o.surf) { const q = o.cloud.spawn(src.p, .01); if (q) q.v.set((Math.random() - .5) * .2, .08 + Math.random() * .12, (Math.random() - .5) * .2); }
        }
        o.cloud.update(dt, { ...base, sink: -.01, swirl: o.stir ? 6 : 0, jitter: 1.6, top: o.surf - .005 });
        o.col = Math.min(1, (o.col || 0) + dt * (o.ph >= 2 ? .16 : o.ph === 1 ? .05 : 0));
        o.bk.setColor(new THREE.Color(LIQ.water).lerp(new THREE.Color(LIQ.kmno4), o.col));
        o.bk.setOpacity(.78 + .12 * o.col);
        o.cloud.material.opacity = .5 * (1 - o.col);
        if (o.ph === 3 && o.col >= 1) o.ph = 4;
        break;
      }
      case 'caco3': {
        const settling = o.ph === 3 ? .05 : .2;
        o.gr.update(dt, { ...base, sink: settling, swirl: o.stir ? 6 : 0, suspend: o.stir ? 1 : 0, jitter: o.ph === 3 ? .05 : 0, pile: .012 });
        o.cloudy = clamp((o.cloudy || 0) + dt * (o.stir ? 1.5 : -.18), 0, 1);
        o.bk.setColor(new THREE.Color(LIQ.water).lerp(new THREE.Color(LIQ.milky), o.cloudy * .8));
        o.bk.setOpacity(.78 + .15 * o.cloudy);
        if (o.ph === 3 && o.t > 6.5) o.ph = 4;
        break;
      }
      case 'oil': {
        // stirring breaks the layer into droplets; then they rise and the layer forms again on top
        const th = .045;
        if (o.stir) { o.oil = Math.max(.15, o.oil - dt * .6); while (o.gr.used() < o.gr.all.length) { const q = o.gr.spawn(V((Math.random() - .5) * .3, o.surf - .02, (Math.random() - .5) * .3), .05); q.ty = Math.random(); } }
        o.gr.update(dt, { ...base, sink: o.stir ? 0 : -.07 - .05 * Math.random(), swirl: o.stir ? 6 : 0, suspend: o.stir ? .8 : 0, jitter: o.stir ? .3 : .02, top: o.surf, absorb: o.ph === 3 });
        if (o.ph === 3) o.oil = Math.min(1, .15 + .85 * (1 - o.gr.left()));
        o.layer.visible = o.oil > .01; o.layer.scale.y = Math.max(.001, o.oil * th); o.layer.position.y = o.surf + o.layer.scale.y / 2 - .002;
        if (o.ph === 3 && o.gr.left() < .02) o.ph = 4;
        break;
      }
    }
    if (o.ph === 4 && !o.res.visible) { o.res.visible = true; o.res.set(o.s.homo ? 'محلول متجانس' : 'محلول غير متجانس'); }
  }
  return {
    add,
    tap(hit) {
      let ob = hit.object;
      while (ob && ob !== g) { const i = B.findIndex(b => b.bk === ob || b.src === ob); if (i >= 0) { add(i); return true; } ob = ob.parent; }
      return false;
    },
    reset() {
      tools.clear(); queue.length = 0; active = null; last = -1; stream.visible = false;
      st.mx = [0, 0, 0, 0]; spoon.position.copy(spoonHome); spoon.rotation.set(0, .3, 0); load.visible = false; restRod();
      B.forEach(o => {
        o.ph = 0; o.t = 0; o.stir = 0; o.col = 0; o.cloudy = 0; o.gr.reset(); o.cloud?.reset(); o.res.visible = false;
        o.bk.setColor(LIQ.water); o.bk.setOpacity(.78);
        if (o.layer) { o.oil = 0; o.layer.visible = false; o.src.setLevel(.75); o.src.rotation.set(0, 0, 0); o.src.position.set(MIX_X[o.i] + .05, .06, .55); }
      });
    },
    update(dt, t) {
      if (!active && queue.length) schedule(queue.shift());
      tools.update(dt);
      B.forEach(o => { if (o.ph) stepSub(o, dt, t); });
      doneAll = B.every(o => o.ph === 4);
    },
    probe() {
      const o = B.find(b => b.ph === 3);
      return o ? { pos: V(MIX_X[o.i], H + .42, 0), show: true, text: 'أنتظر عدّة دقائق' } : { pos: V(), show: false };
    },
    readout() {
      const o = last >= 0 ? B[last] : B[0];
      let note;
      if (doneAll) note = 'يتكوّن المحلول من مادّة مذيبة (المُحِلّ) ومن مادّة مُذابة (المُنحلّ). عمليّة ذوبان المادّة المنحلّة في مُحِلّ مناسب تحوّل فيزيائي. الماء مذيب جيّد لمعظم المركبات الأيونيّة لأنّه مذيب قطبيّ.';
      else if (last < 0) note = 'أبدأ بالخطوة الأولى: أضع كمّيّة قليلة من كلوريد الصّوديوم في البيشر الأوّل، أو أنقر على البيشر نفسه.';
      else if (o.ph === 4) note = OBS[o.s.k];
      else if (o.ph === 3) note = 'أنتظر عدّة دقائق، وأراقب ما يحدث في البيشر.';
      else note = `أضع كمّيّة قليلة من ${o.s.n} في البيشر ${o.s.ord}، ثمّ أحرّكه.`;
      return { cap: `حجم الماء المقطّر في البيشر ${o.s.ord}`, value: 50, unit: 'mL', formula: '', note, meter: B.filter(b => b.ph === 4).length / 4 };
    },
  };
}

/* ======================= p110: preparing a solution of known concentration ======================= */
function volumeMarks(g, vs, x, z, list) {
  list.forEach(([mL, txt]) => {
    const y = vs.position.y + .01 + levelOf(vs, mL) * vs.height * .92;
    const t = new THREE.Mesh(new THREE.BoxGeometry(.12, .006, .006), basic(0x23282b, { opacity: .7 })); t.position.set(x + vs.radius * .62, y, z + vs.radius * .8); t.rotation.y = -.7; g.add(t);
    const s = makeTag({ w: 200, h: 72, height: .09, size: 40, bg: null }); s.set(txt); s.position.set(x + vs.radius + .17, y, z + .1); g.add(s);
  });
}
function buildPrep(g, st) {
  const tools = runner();
  const bench = named(new THREE.Mesh(new RoundedBoxGeometry(5.4, .06, 1.9, 3, .02), mat(0xc8894e, { roughness: .7 })), 'سطح العمل'); bench.position.set(-.3, .03, .1); g.add(bench);
  const Y0 = .06;
  const bal = makeBalance(); bal.position.set(-1.7, Y0, .1); g.add(bal);
  const panY = Y0 + .275;
  const dish = named(new THREE.Group(), 'زجاجة ساعة'); dish.position.set(-1.7, panY, .05); g.add(dish);
  const dg = new THREE.Mesh(new THREE.SphereGeometry(.3, 28, 8, 0, Math.PI * 2, Math.PI * .8, Math.PI * .2), glassM()); dg.rotation.x = Math.PI; dg.position.y = .29; dish.add(dg);
  const heap = named(new THREE.Mesh(new THREE.SphereGeometry(.13, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xf5f4f0, { roughness: .95 })), 'ملح كلوريد الصّوديوم'); heap.scale.set(1, .5, 1); heap.position.y = .01; heap.visible = false; dish.add(heap);
  const jar = makeBottle({ name: 'ملح كلوريد الصّوديوم', label: ['NaCl', 'كلوريد الصّوديوم'], r: .16, h: .32, liquid: 0xf2f1ec, liqOpacity: 1, cap: 0x2a5f8a }); jar.position.set(-2.65, Y0, .2); g.add(jar);
  const vs = makeBeaker({ r: .58, h: 1.25 }); named(vs, 'وعاء زجاجيّ'); vs.position.set(.35, Y0, 0); addMeniscus(vs); vs.setLevel(0); g.add(vs);
  volumeMarks(g, vs, .35, 0, [[250, '0.25 L'], [500, '0.5 L'], [750, '0.75 L'], [1000, '1 L']]);
  const wb = makeBottle({ name: 'ماء مقطّر', label: ['ماء مقطّر'], r: .2, h: .62, liquid: LIQ.water, cap: 0x2b6b8a }); wb.position.set(1.75, Y0, -.05); g.add(wb);
  const spoon = makeSpatula(); const spoonHome = V(-2.25, Y0 + .02, .75); spoon.position.copy(spoonHome); spoon.rotation.y = .4; g.add(spoon);
  const rod = makeRod(); const rodHome = V(1.2, Y0 + .02, .75); g.add(rod);
  const restRod = () => { rod.position.copy(rodHome); rod.rotation.set(0, 0, Math.PI / 2 - .04); }; restRod();
  const grains = makeGrains(vs, 90, { color: 0xf7f7f4, size: .022, shape: 'box', name: 'بلّورات كلوريد الصّوديوم' });
  const stream = makeStream(LIQ.water, .018); g.add(stream);
  const board = makeTag({ w: 860, h: 300, height: .5, size: 46 }); board.position.set(-.6, 2.0, -.4); g.add(board);
  let water = 0, shownM = 0, stir = 0, dissolving = false;   // water in mL, balance reading
  const W = V(), L = V();
  const pourWater = (toML, dur) => {
    const home = wb.position.clone(), b = wb, th = 1.75;
    const lipLocal = V(-b.r * .32, b.lipY, 0);
    const target = V(.35 + .2, Y0 + 1.42, 0);
    const pos = target.clone().sub(lipLocal.clone().applyAxisAngle(V(0, 0, 1), th));
    let from = 0;
    tools.add(.8, k => { b.position.lerpVectors(home, pos, easeIO(k)); b.position.y += Math.sin(Math.PI * k) * .2; }, () => { from = water; })
      .add(.5, k => { b.rotation.z = th * easeIO(k); })
      .add(dur, k => { water = from + (toML - from) * k; W.copy(lipLocal).applyAxisAngle(V(0, 0, 1), b.rotation.z).add(b.position); L.set(.55, Y0 + vs.top(), 0); stream.set(W, L); b.setLevel(.75 - .25 * (water / 1000)); }, null, () => { stream.visible = false; })
      .add(.5, k => { b.rotation.z = th * (1 - easeIO(k)); })
      .add(.8, k => { b.position.lerpVectors(pos, home, easeIO(k)); b.position.y += Math.sin(Math.PI * k) * .2; });
  };
  const steps = [
    () => pourWater(.6 * st.V * 1000, 2.2),
    () => {
      const pick = jar.position.clone().add(V(0, .45, 0)), over = dish.position.clone().add(V(.02, .25, 0));
      for (let r = 0; r < 3; r++) {
        tools.add(.55, k => { spoon.position.lerpVectors(r ? over : spoonHome, pick, easeIO(k)); spoon.position.y += Math.sin(Math.PI * k) * .15; spoon.rotation.x = 0; })
          .add(.55, k => { spoon.position.lerpVectors(pick, over, easeIO(k)); spoon.position.y += Math.sin(Math.PI * k) * .15; })
          .add(.6, k => { spoon.rotation.x = -1 * Math.sin(Math.PI * k); shownM = st.m * Math.min(1, (r + k) / 3); heap.visible = true; });
      }
      tools.add(.5, k => { spoon.position.lerpVectors(over, spoonHome, easeIO(k)); }, null, () => { shownM = st.m; });
    },
    () => {
      const home = dish.position.clone(), over = V(.35 + .35, Y0 + 1.5, 0);
      tools.add(.8, k => { dish.position.lerpVectors(home, over, easeIO(k)); dish.position.y += Math.sin(Math.PI * k) * .2; })
        .add(1.2, k => {
          dish.rotation.z = 1.3 * Math.min(1, k * 2);
          if (k > .3) { heap.scale.setScalar(Math.max(.01, 1 - (k - .3) / .7)); heap.scale.y *= .5; while (grains.used() < Math.round(grains.all.length * (k - .3) / .7)) grains.spawn(V(.3, 1.3, 0), .12); }
        }, null, () => { heap.visible = false; heap.scale.set(1, .5, 1); })
        .add(.5, k => { dish.rotation.z = 1.3 * (1 - k); })
        .add(.8, k => { dish.position.lerpVectors(over, home, easeIO(k)); dish.position.y += Math.sin(Math.PI * k) * .2; }, null, () => { shownM = 0; });
      const rodIn = V(.4, Y0 + .1, 0);
      tools.add(.6, k => { rod.position.lerpVectors(rodHome, rodIn, easeIO(k)); rod.rotation.z = (Math.PI / 2 - .04) * (1 - easeIO(k)) + .1 * easeIO(k); rod.scale.y = 1 + .6 * k; }, () => { dissolving = true; })
        .add(3, k => { stir = 1; const a = k * Math.PI * 2 * 4; rod.position.set(.35 + Math.cos(a) * .25, Y0 + .1, Math.sin(a) * .25); rod.rotation.set(Math.sin(a) * .1, 0, -Math.cos(a) * .1); }, null, () => { stir = 0; })
        .add(.6, k => { rod.position.lerpVectors(rodIn, rodHome, easeIO(k)); rod.position.y += Math.sin(Math.PI * k) * .5; rod.rotation.z = .1 + (Math.PI / 2 - .14) * easeIO(k); rod.scale.y = 1.6 - .6 * k; }, null, restRod);
    },
    () => pourWater(st.V * 1000, 2),
  ];
  const step = i => { if (st.ps !== i) return; st.ps = i + 1; steps[i](); };
  const reset = () => {
    tools.clear(); st.ps = 0; water = 0; shownM = 0; stir = 0; dissolving = false; grains.reset(); heap.visible = false; heap.scale.set(1, .5, 1);
    dish.position.set(-1.7, panY, .05); dish.rotation.set(0, 0, 0); spoon.position.copy(spoonHome); spoon.rotation.set(0, .4, 0); restRod(); rod.scale.y = 1;
    wb.position.set(1.75, Y0, -.05); wb.rotation.set(0, 0, 0); wb.setLevel(.75); stream.visible = false;
  };
  const calc = () => {
    const n = st.m / M_NACL;
    return { n, Cmol: n / st.V, Cg: st.m / st.V };
  };
  return {
    step, reset,
    update(dt) {
      tools.update(dt);
      if (st.ps >= 4 && !tools.busy()) water = st.V * 1000;
      if (st.ps >= 2 && !tools.busy() && st.ps < 3) shownM = st.m;
      vs.setLevel(levelOf(vs, water));
      grains.update(dt, { surf: vs.top(), R: vs.radius * .9, sink: .25, swirl: stir ? 5 : 0, jitter: stir ? .5 : 0, dissolve: dissolving ? .35 : 0 });
      bal.setReading(shownM);
      if (heap.visible && st.ps === 2 && !tools.busy()) { const s = Math.cbrt(st.m / M_NACL); heap.scale.set(s, s * .5, s); }
      const c = calc(), lines = [];
      if (st.ps >= 2) lines.push(`n = m / M = ${nf(st.m)} / 58.5 = ${nf(c.n)} mol`);
      if (st.ps >= 4) { lines.push(`C_{(mol.l^{-1})} = n / V = ${nf(c.n)} / ${nf(st.V)} = ${nf(c.Cmol)} mol.L^{-1}`); lines.push(`C_{(g.l^{-1})} = m / V = ${nf(st.m)} / ${nf(st.V)} = ${nf(c.Cg)} g.L^{-1}`); }
      board.visible = lines.length > 0; if (lines.length) board.set(lines.concat(Array(Math.max(0, 3 - lines.length)).fill('')));
    },
    probe: () => ({ pos: V(-1.7, Y0 + .75, .1), show: st.ps >= 2 && st.ps < 3 && !tools.busy(), text: `m = ${nf(st.m)} g` }),
    readout() {
      const c = calc();
      if (st.ps < 2) return { cap: 'عدد مولات الملح n', value: 0, unit: 'mol', formula: '', note: st.ps === 0 ? 'أبدأ بالخطوة الأولى: أضع كمّيّة من الماء المقطّر (أقلّ من ليتر) في الوعاء الزّجاجيّ.' : `أزن بدقّة ${nf(st.m)} g من ملح كلوريد الصّوديوم النّقي بميزان حسّاس.` };
      if (st.ps < 4) return { cap: 'عدد مولات الملح الموجودة في العيّنة n', value: c.n, unit: 'mol', formula: `n = m / M = ${nf(st.m)} / 58.5`, note: st.ps === 2 ? 'أذيب الملح في الماء المقطّر بشكل تامّ.' : (st.V === 1 ? 'ثمّ أكمل حجم المحلول بالماء المقطّر إلى ليتر واحد.' : `ثمّ أكمل حجم المحلول بالماء المقطّر إلى ${iso(nf(st.V) + ' L')}.`) };
      if (st.cg) return { cap: 'التركيز الغرامي للمحلول', value: c.Cg, unit: 'g.L⁻¹', formula: `C(g.l⁻¹) = m / V = ${nf(st.m)} / ${nf(st.V)}`, note: 'تسمّى نسبة كتلة المادّة المذابة إلى حجم المحلول بالتركيز الغرامي للمحلول (ويساوي عدد الغرامات المذابة في ليتر واحد من المحلول).' };
      return { cap: 'التركيز المولي للمحلول', value: c.Cmol, unit: 'mol.L⁻¹', formula: `C(mol.l⁻¹) = n / V = ${nf(c.n)} / ${nf(st.V)}`, note: 'تسمّى نسبة عدد مولات المادّة المذابة إلى حجم المحلول بالتركيز المولي للمحلول (ويساوي عدد المولات المذابة في ليتر واحد من المحلول).' };
    },
  };
}

/* ======================= p111: «تطبيق محلول» (hydrochloric acid) ======================= */
function buildApp(g, st) {
  const bench = named(new THREE.Mesh(new RoundedBoxGeometry(3.4, .06, 1.6, 3, .02), mat(0xc8894e, { roughness: .7 })), 'سطح العمل'); bench.position.set(0, .03, 0); g.add(bench);
  const Y0 = .06;
  // the book's figure: a clear graduated bottle with a black cap
  const bt = named(new THREE.Group(), 'محلول حمض كلور الماء'); bt.position.set(-.55, Y0, 0); g.add(bt);
  const r = .58, h = 1.3;
  const pts = [[0, 0], [r, 0], [r, h * .82], [r * .5, h * .95], [r * .38, h], [r * .38, h * 1.08]].map(([x, y]) => new THREE.Vector2(x, y));
  bt.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 40), glassM()));
  const capM = new THREE.Mesh(new THREE.CylinderGeometry(r * .42, r * .42, .14, 28), mat(0x1b1b1b, { roughness: .5 })); capM.position.y = h * 1.08 + .05; bt.add(capM);
  const liq = new THREE.Mesh(new THREE.CylinderGeometry(r * .95, r * .95, 1, 36), new THREE.MeshPhysicalMaterial({ color: 0xdcebf0, roughness: .12, transmission: .35, transparent: true, opacity: .62, depthWrite: false })); bt.add(liq);
  const lb = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.01, r * 1.01, .34, 32, 1, true, -.8, 1.6), new THREE.MeshStandardMaterial({ map: labelTex(['HCl', 'حمض كلور الماء']), roughness: .8 })); lb.position.y = h * .55; bt.add(lb);
  const vsFake = { radius: r, height: h };
  for (let i = 1; i <= 9; i++) { const t = new THREE.Mesh(new THREE.BoxGeometry(i % 5 ? .06 : .12, .006, .006), basic(0x23282b, { opacity: .55 })); t.position.set(-r * .55, .01 + levelOf(vsFake, i * 100) * h * .92, r * .84); t.rotation.y = .55; bt.add(t); }
  const board = makeTag({ w: 900, h: 400, height: .72, size: 44 }); board.position.set(1.05, 1.1, -.3); g.add(board);
  return {
    reset() { st.mA = 3.65; st.VA = 100; },
    update() {
      const m = st.mA, Vl = st.VA / 1000;
      const k = levelOf(vsFake, st.VA); liq.scale.y = Math.max(.001, k * h * .92); liq.position.y = liq.scale.y / 2 + .01;
      const Cg = m / Vl, n = m / M_HCL, Cm = n / Vl;
      board.set([
        `V = ${nf(st.VA)} mL = ${nf(Vl)} L`,
        `C_{(g.l^{-1})} = m / V = ${nf(m)} / ${nf(Vl)} = ${nf(Cg)} g.L^{-1}`,
        'M = 35.5 + 1 = 36.5 g.mol^{-1}',
        `n = m / M = ${nf(m)} / 36.5 = ${nf(n)} mol`,
        `C_{(mol.l^{-1})} = n / V = ${nf(n)} / ${nf(Vl)} = ${nf(Cm)} mol.L^{-1}`,
      ]);
    },
    readout() {
      const m = st.mA, Vl = st.VA / 1000, n = m / M_HCL;
      const note = 'الكتلة الموليّة لحمض كلور الماء M = 35.5 + 1 = 36.5 g.mol⁻¹. أغيّر الكتلة m أو الحجم V وأراقب كيف يتغيّر التركيز.';
      if (st.cg) return { cap: 'التركيز الغرامي لمحلول حمض كلور الماء', value: m / Vl, unit: 'g.L⁻¹', formula: `C(g.l⁻¹) = m / V = ${nf(m)} / ${nf(Vl)}`, note };
      return { cap: 'التركيز المولي لمحلول حمض كلور الماء', value: n / Vl, unit: 'mol.L⁻¹', formula: `C(mol.l⁻¹) = n / V = ${nf(n)} / ${nf(Vl)}`, note };
    },
  };
}

/* ======================= p111-112: dilution ======================= */
function buildDilute(g, st) {
  const tools = runner();
  const bench = named(new THREE.Mesh(new RoundedBoxGeometry(3.8, .06, 1.6, 3, .02), mat(0xc8894e, { roughness: .7 })), 'سطح العمل'); bench.position.set(0, .03, 0); g.add(bench);
  const Y0 = .06;
  const bk = makeBeaker({ r: .5, h: 1.05 }); named(bk, 'محلول هيدروكسيد الصّوديوم'); bk.position.set(-.55, Y0, 0); addMeniscus(bk); g.add(bk);
  const lb = new THREE.Mesh(new THREE.PlaneGeometry(.34, .17), new THREE.MeshStandardMaterial({ map: labelTex(['NaOH']), roughness: .8, transparent: true })); lb.position.set(-.55 - .2, Y0 + .2, .45); lb.rotation.y = -.4; g.add(lb);
  const wbk = makeBeaker({ r: .4, h: .95 }); named(wbk, 'ماء مقطّر'); wbk.position.set(1.05, Y0, -.1); addMeniscus(wbk); g.add(wbk);
  const wl = new THREE.Mesh(new THREE.PlaneGeometry(.4, .17), new THREE.MeshStandardMaterial({ map: labelTex(['ماء مقطّر']), roughness: .8, transparent: true })); wl.position.set(1.05, Y0 + .18, .3); g.add(wl);
  volumeMarks(g, bk, -.55, 0, [[100, '100 mL'], [200, '200 mL'], [300, '300 mL'], [400, '400 mL'], [500, '500 mL']]);
  const NMAX = 400;
  const dots = named(new THREE.InstancedMesh(new THREE.SphereGeometry(.02, 8, 6), mat(0x34495e, { roughness: .5 }), NMAX), 'دقائق المادّة المذابة'); dots.frustumCulled = false; bk.add(dots);
  const D = Array.from({ length: NMAX }, () => ({ p: V((Math.random() - .5) * .6, Math.random() * .3, (Math.random() - .5) * .6), v: V().randomDirection().multiplyScalar(.05) }));
  const stream = makeStream(LIQ.water, .02); g.add(stream);
  const board = makeTag({ w: 900, h: 300, height: .5, size: 46 }); board.position.set(.2, 1.75, -.5); g.add(board);
  let poured = 0, wv = st.added ? 0 : st.Vw;    // mL already poured, water left in the water beaker
  if (st.added) poured = st.Vw;
  const M4 = new THREE.Matrix4(), W = V(), L = V();
  const add = () => {
    if (st.added || tools.busy()) return; st.added = true;
    const home = wbk.position.clone(), th = 1.55, lipLocal = V(-wbk.radius, wbk.height, 0);
    const target = V(-.55 + .25, Y0 + 1.25, 0), pos = target.clone().sub(lipLocal.clone().applyAxisAngle(V(0, 0, 1), th));
    tools.add(.8, k => { wbk.position.lerpVectors(home, pos, easeIO(k)); wbk.position.y += Math.sin(Math.PI * k) * .2; }, () => { poured = 0; })
      .add(.5, k => { wbk.rotation.z = th * easeIO(k); })
      .add(2.4, k => { poured = st.Vw * k; W.copy(lipLocal).applyAxisAngle(V(0, 0, 1), wbk.rotation.z).add(wbk.position); L.set(-.3, Y0 + bk.top(), 0); if (st.Vw > 0) stream.set(W, L); }, null, () => { stream.visible = false; })
      .add(.5, k => { wbk.rotation.z = th * (1 - easeIO(k)); })
      .add(.8, k => { wbk.position.lerpVectors(pos, home, easeIO(k)); wbk.position.y += Math.sin(Math.PI * k) * .2; });
  };
  const reset = () => { tools.clear(); st.added = false; poured = 0; stream.visible = false; wbk.position.set(1.05, Y0, -.1); wbk.rotation.set(0, 0, 0); };
  return {
    add, reset,
    update(dt) {
      tools.update(dt);
      if (st.added && !tools.busy()) poured = st.Vw;
      wv = st.added ? Math.max(0, st.Vw - poured) : st.Vw;
      const Vtot = st.V1 + poured;
      bk.setLevel(levelOf(bk, Vtot)); wbk.setLevel(levelOf(wbk, wv));
      const n = st.C1 * st.V1 / 1000, N = clamp(Math.round(n * 4000), 6, NMAX);
      dots.count = N;
      const top = bk.top() - .03, R = bk.radius * .85;
      for (let i = 0; i < N; i++) {
        const q = D[i], p = q.p, v = q.v;
        v.x += (Math.random() - .5) * dt * .8; v.y += (Math.random() - .5) * dt * .8; v.z += (Math.random() - .5) * dt * .8; v.multiplyScalar(.99);
        p.addScaledVector(v, dt);
        const r = Math.hypot(p.x, p.z); if (r > R) { p.x *= R / r; p.z *= R / r; v.x *= -1; v.z *= -1; }
        if (p.y < .04) { p.y = .04; v.y = Math.abs(v.y); }
        if (p.y > top) { p.y = Math.max(.04, top); v.y = -Math.abs(v.y); }
        M4.makeTranslation(p.x, p.y, p.z); dots.setMatrixAt(i, M4);
      }
      dots.instanceMatrix.needsUpdate = true;
      const V2 = st.V1 + st.Vw, C2 = st.C1 * st.V1 / V2;
      board.set(st.added && !tools.busy()
        ? [`n_{1} = n_{2} = ${nf(n)} mol`, `V_{2} = ${nf(st.V1)} + ${nf(st.Vw)} = ${nf(V2)} mL`, `${nf(st.C1)} × ${nf(st.V1)} = C_{2} × ${nf(V2)}  ⟹  C_{2} = ${nf(C2)} mol.L^{-1}`]
        : [`V_{1} = ${nf(st.V1)} mL`, `C_{1} = ${nf(st.C1)} mol.L^{-1}`]);
    },
    readout() {
      const V2 = st.V1 + st.Vw, C2 = st.C1 * st.V1 / V2;
      if (!st.added || tools.busy()) return { cap: 'تركيز المحلول قبل التمديد C₁', value: st.C1, unit: 'mol.L⁻¹', formula: '', note: 'أضيف الماء المقطّر إلى المحلول، وأراقب حجم المحلول وعدد دقائق المادّة المذابة فيه.' };
      return { cap: 'تركيز المحلول بعد التمديد C₂', value: C2, unit: 'mol.L⁻¹', formula: `C₁ × V₁ = C₂ × V₂ ⟹ C₂ = ${nf(st.C1)} × ${nf(st.V1)} / ${nf(V2)}`, note: 'عند تمديد محلول ما بإضافة ماء مقطّر إليه يزداد حجم المحلول، ويقلّ تركيزه بينما تبقى كمّيّة المادّة المُذابة ثابتة: n₁ = n₂.' };
    },
  };
}

export default LAB;
