import { THREE, RoundedBoxGeometry, V, mat, basic, clamp, named, shadows, makeArrow } from '../core.js';

/*
 * «الأمواج وخصائصها» (book pp 92-101). Four set-ups from the book, one at a time (act buttons):
 *   rope   p93 / p94-95: a long elastic rope fixed to a wall, the hand moves up and down -> transverse wave;
 *          a ribbon tied to the rope only moves up and down («انتقال الطاقة دون انتقال المادة»).
 *   water  p93-94 / p100: a water tank, a vertical needle vibrating on the surface, a floating leaf («ورقة»)
 *          that bobs in place; a graduated ruler on the rim to measure the distance between two crests.
 *   spring p95: a light spring, the hand moves forward and back -> longitudinal wave, compressions and rarefactions.
 *   string p99 / p103: a vibrating ruler fixed to the end of a stretched string; «أتقدّم ربع دور» reproduces the
 *          p99 figure (t = T/4, T/2, 3T/4, T): after one period the wave has moved x = v.t = λ.
 * Waves are exact travelling waves: the source displacement is recorded in a time-history buffer and a point at
 * distance x repeats it after x / v (reflections at the far end are left out, as in the book's figures).
 * Readout: λ = v / f (p99), or x = v.t while stepping by quarter periods.
 */
const SC = {   // metres per scene unit, display amplitude (units), camera
  rope: { S: .4, A: .55, cam: [0, 4.3, 13.6], target: [0, 1.9, 0] },
  water: { S: .1, A: .1, cam: [1.4, 8.6, 10.6], target: [0, .7, 0] },
  spring: { S: .2, A: .34, cam: [0, 4.2, 12.6], target: [0, 1.9, 0] },
  string: { S: .2, A: .42, cam: [-1, 4.2, 13.6], target: [-.7, 1.9, 0] },
};
const Y0 = 2;           // height of the rope, spring and string axis
const R = 600;          // history samples per (simulated) second
const LRI = '⁦', PDI = '⁩';
const QLBL = ['T/4', 'T/2', '3T/4', 'T', '5T/4', '3T/2', '7T/4', '2T'];

/** Source displacement history: at(t) = displacement the source had at time t (0 before the start). */
class Hist {
  constructor(n = 16384) { this.n = n; this.b = new Float32Array(n); this.k = 0; }
  clear() { this.b.fill(0); this.k = 0; }
  push(v) { this.b[this.k % this.n] = v; this.k++; }
  last() { return this.k ? this.b[(this.k - 1) % this.n] : 0; }
  at(t) {
    const s = t * R; if (s < 0 || this.k === 0) return 0;
    const i = Math.floor(s); if (i >= this.k - 1) return this.last();
    if (i < this.k - this.n + 1) return 0;
    const fr = s - i; return this.b[i % this.n] * (1 - fr) + this.b[(i + 1) % this.n] * fr;
  }
}

function pill(text, { w = 512, h = 112, size = 50, bg = 'rgba(10,53,43,.9)', color = '#F5F6F4', scale = 1 } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.renderOrder = 5; let cur = null;
  sp.setText = t => {
    if (t === cur) return; cur = t;
    c.clearRect(0, 0, w, h);
    c.font = `600 ${size}px "IBM Plex Sans Arabic", sans-serif`;
    const tw = Math.min(w - 8, (c.measureText(t).width || t.length * size * .5) + size * .9);
    if (bg) { c.fillStyle = bg; const x = (w - tw) / 2, r = h / 2 - 6; c.beginPath(); c.roundRect ? c.roundRect(x, 6, tw, h - 12, r) : c.rect(x, 6, tw, h - 12); c.fill(); }
    c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, w / 2, h / 2 + 3);
    tex.needsUpdate = true;
  };
  sp.setText(text); sp.scale.set(scale * w / h * .42, scale * .42, 1);
  return sp;
}
function applyVariant(L, st) { const v = st.variant && L.variants?.[st.variant]; if (v) Object.assign(st, structuredClone(v.state)); delete st.variant; }
function sideUI(fn) { try { if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') fn(s => document.querySelectorAll(s)); } catch (_) { /* no DOM */ } }

function makeHand() {
  const g = new THREE.Group(); const m = mat(0xd6a47e, { roughness: .62 });
  const palm = new THREE.Mesh(new RoundedBoxGeometry(.5, .62, .5, 4, .16), m); g.add(palm);
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(.075, .24, 4, 10), m); f.rotation.x = Math.PI / 2; f.position.set(.21, .2 - .135 * i, .2); g.add(f); }
  const th = new THREE.Mesh(new THREE.CapsuleGeometry(.07, .22, 4, 10), m); th.position.set(.2, .3, -.14); th.rotation.z = -1.1; g.add(th);
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(.19, .21, .7, 20), m); wrist.rotation.z = Math.PI / 2; wrist.position.x = -.55; g.add(wrist);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(.3, .32, 1, 24), mat(0x2E6B5A, { roughness: .85 })); sleeve.rotation.z = Math.PI / 2; sleeve.position.x = -1.35; g.add(sleeve);
  return named(g, 'اليد');
}
function makeWall(color = 0xd9d2c3) {
  const w = named(new THREE.Mesh(new RoundedBoxGeometry(.4, 4.4, 2.6, 4, .1), mat(color, { roughness: .9 })), 'الجدار'); w.position.set(5.45, 2.2, 0); return w;
}
/** λ dimension bracket: horizontal line with two ticks and a label above. */
function makeBracket(g) {
  const pos = new Float32Array(18); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const line = named(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xB8976A, depthTest: false })), 'طول الموجة λ'); line.renderOrder = 4;
  const lbl = pill('λ', { w: 384, h: 96, size: 46, bg: 'rgba(212,184,150,.95)', color: '#0A352B', scale: .85 });
  g.add(line, lbl);
  return {
    set(x1, x2, y, z = 0, show = true) {
      line.visible = lbl.visible = show; if (!show) return;
      const t = .16; const P = [x1, y, z, x2, y, z, x1, y - t, z, x1, y + t, z, x2, y - t, z, x2, y + t, z];
      for (let i = 0; i < 18; i++) pos[i] = P[i];
      geo.attributes.position.needsUpdate = true; geo.computeBoundingSphere();
      lbl.position.set((x1 + x2) / 2, y + .38, z);
    },
    text: t => lbl.setText(t),
  };
}
function dashed(g, x, y1, y2, z = 0, name = 'موضع ثابت') {
  const l = named(new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(x, y1, z), V(x, y2, z)]), new THREE.LineDashedMaterial({ color: 0x55606a, dashSize: .12, gapSize: .09 })), name);
  l.computeLineDistances(); g.add(l); return l;
}
function arrowX(g, color, x, y, len, name, dir = 1) {
  const a = named(makeArrow(color, .7), name); a.position.set(x, y, 0); a.quaternion.setFromUnitVectors(V(0, 1, 0), V(dir, 0, 0)); a.setLen(len); g.add(a); return a;
}
/** Tube along x from x0 to x1 whose cross-section rings can be displaced each frame. */
function deformTube(curve, segs, radius, radial, m) {
  const geo = new THREE.TubeGeometry(curve, segs, radius, radial, false);
  const base = Float32Array.from(geo.attributes.position.array);
  return { mesh: new THREE.Mesh(geo, m), geo, base, segs, radial };
}
/** Local extrema along a sampled line: returns { max: [x...], min: [x...] } with |value| above frac * peak. */
function extrema(fn, x0, x1, N, frac = .5) {
  const xs = new Float32Array(N + 1), ys = new Float32Array(N + 1); let peak = 0;
  for (let i = 0; i <= N; i++) { xs[i] = x0 + (x1 - x0) * i / N; ys[i] = fn(xs[i]); peak = Math.max(peak, Math.abs(ys[i])); }
  const max = [], min = []; if (peak < 1e-4) return { max, min, peak };
  for (let i = 1; i < N; i++) {
    if (ys[i] > frac * peak && ys[i] >= ys[i - 1] && ys[i] > ys[i + 1]) max.push(xs[i]);
    if (ys[i] < -frac * peak && ys[i] <= ys[i - 1] && ys[i] < ys[i + 1]) min.push(xs[i]);
  }
  return { max, min, peak };
}

const LAB = {
  id: 'waves', tab: 'الأمواج',
  title: 'الأمواج وخصائصها',
  lead: 'تنشأ الموجة عن اهتزاز في الوسط ينتشر باتّجاه معيّن وبسرعة معيّنة. عند انتشار الأمواج يحدث انتقال الطاقة دون انتقال المادة. اختر التجربة، ثم غيّر تواتر المنبع وسرعة انتشار الموجة وراقب طول الموجة.',
  caption: 'اسحب اليد إلى الأعلى وإلى الأسفل، أو اجعل المنبع يهتزّ. اختر حبلاً مرناً أو سطح الماء أو نابضاً خفيفاً أو مسطرة ووتراً مشدوداً.',
  state: { scene: 'rope', f: 2, v: 3, run: false, slow: false },
  ctl: [
    { k: 'f', l: 'تواتر المنبع f', min: .5, max: 20, step: .5, u: 'Hz' },
    { k: 'v', l: 'سرعة انتشار الموجة v', min: .5, max: 5, step: .1, u: 'm.s⁻¹' },
  ],
  sw: [{ k: 'run', on: 'أوقف اهتزاز المنبع', off: 'أجعل المنبع يهتزّ', flip: true }, { k: 'slow', l: 'حركة بطيئة' }],
  act: [
    { l: 'حبل مرن', fn: 'rope' }, { l: 'سطح الماء', fn: 'water' }, { l: 'نابض خفيف', fn: 'spring' }, { l: 'مسطرة ووتر مشدود', fn: 'string' },
    { l: 'أتقدّم ربع دور', fn: 'quarter', show: st => st.scene === 'string' }, { l: 'من البداية', fn: 'restart' },
  ],
  goal: null,
  variants: {
    rope: { state: { scene: 'rope', f: 2, v: 3, run: false, slow: false }, caption: 'أثبّت طرف الحبل بالجدار وأمسك طرفه الآخر باليد. اسحب اليد إلى الأعلى وإلى الأسفل: ماذا ألاحظ؟ راقب الشريط المربوط بالحبل.' },
    transverse: { state: { scene: 'rope', f: 2, v: 3, run: true, slow: false }, caption: 'أحرّك يدي بشكل دوري إلى الأعلى وإلى الأسفل: تهتزّ جزيئات الوسط في اتّجاه عمودي على منحى انتشار الموجة.' },
    water: { state: { scene: 'water', f: 5, v: 2, run: true, slow: false }, caption: 'تهتزّ الإبرة فتلامس سطح الماء. هل تنتقل الورقة من مكانها؟ قِس بالمسطرة المسافة بين قمّتين متتاليتين.' },
    spring: { state: { scene: 'spring', f: 2, v: 2, run: true, slow: false }, caption: 'أحرّك يدي بشكل دوري إلى الأمام وإلى الخلف: تظهر سلسلة من الانضغاطات والتخلخلات. اسحب اليد بنفسك أيضاً.' },
    wavelength: { state: { scene: 'string', f: 5, v: 2, run: false, slow: false }, caption: 'اضغط «أتقدّم ربع دور» أربع مرّات: عندما تنجز المسطرة هزّة كاملة تتشكّل في الوتر موجة كاملة.' },
    solved: { state: { scene: 'water', f: 5, v: 2, run: true, slow: false }, caption: 'تطبيق محلول: تهتزّ إبرة شاقولية بتواتر f = 5 Hz، وسرعة انتشار الأمواج v = 2 m.s⁻¹. ثم اجعل f = 10 Hz وقارن طول الموجة.' },
  },

  build(g, st, ctx) {
    applyVariant(LAB, st);
    if (!SC[st.scene]) st.scene = 'rope';
    const hist = new Hist();
    const groups = {};
    const red = 0xc8392b;

    /* ================= rope (p93) ================= */
    {
      const G = groups.rope = new THREE.Group(); g.add(G);
      G.add(makeWall());
      const hook = named(new THREE.Mesh(new THREE.TorusGeometry(.12, .04, 10, 24), mat(0x8a8f94, { metalness: .9, roughness: .3 })), 'طرف الحبل المثبّت بالجدار'); hook.position.set(5.2, Y0, 0); hook.rotation.y = Math.PI / 2; G.add(hook);
      const T = deformTube(new THREE.LineCurve3(V(-5.1, Y0, 0), V(5.2, Y0, 0)), 420, .055, 8, mat(0x7a4f2c, { roughness: .85 }));
      named(T.mesh, 'حبل مرن طويل'); G.add(T.mesh);
      const hand = makeHand(); hand.position.set(-5.3, Y0, 0); G.add(hand);
      const XR = 1.6;   // ribbon
      const rib = named(new THREE.Group(), 'شريط ملوّن مربوط بالحبل');
      const knot = new THREE.Mesh(new THREE.TorusGeometry(.075, .03, 8, 20), mat(red, { roughness: .6 })); knot.rotation.y = Math.PI / 2; rib.add(knot);
      const tail = new THREE.Mesh(new RoundedBoxGeometry(.05, .42, .16, 2, .02), mat(red, { roughness: .6 })); tail.position.set(0, -.26, .02); tail.rotation.z = .15; rib.add(tail);
      G.add(rib); dashed(G, XR, Y0 - 1.3, Y0 + 1.3, 0, 'موضع الشريط');
      const waveArrow = arrowX(G, red, -1.2, Y0 + 1.55, 2.2, 'اتجاه حركة الموجة');
      const waveLbl = pill('اتجاه حركة الموجة', { scale: .8 }); waveLbl.position.set(0, Y0 + 2.05, 0); G.add(waveLbl);
      const up = named(makeArrow(red, .55), 'اتجاه حركة الحبل'), dn = named(makeArrow(red, .55), 'اتجاه حركة الحبل');
      up.setLen(.35); dn.setLen(.35); dn.rotation.z = Math.PI; G.add(up, dn);
      const ropeLbl = pill('اتجاه حركة الحبل', { scale: .7 }); G.add(ropeLbl);
      const crest = pill('قمة', { w: 256, scale: .75 }), trough = pill('قاع', { w: 256, scale: .75 }); G.add(crest, trough);
      const br = makeBracket(G);
      groups.rope.k = {
        T, hand, rib, up, dn, ropeLbl, crest, trough, br, waveArrow, XR, x0: -5.1, x1: 5.2, taper: 5.2,
      };
    }

    /* ================= water tank (p93-94, p100) ================= */
    {
      const G = groups.water = new THREE.Group(); g.add(G);
      const W = 10, D = 6, H = 1.5, WL = 1.05;
      const glass = new THREE.MeshPhysicalMaterial({ color: 0xdfeef2, roughness: .05, metalness: 0, transparent: true, opacity: .22, depthWrite: false });
      const tank = named(new THREE.Group(), 'حوض ماء');
      const floor = new THREE.Mesh(new RoundedBoxGeometry(W + .4, .2, D + .4, 3, .08), mat(0x3d4b55, { roughness: .6 })); floor.position.y = .1; tank.add(floor);
      [[0, D / 2 + .08, W + .3, .08], [0, -D / 2 - .08, W + .3, .08]].forEach(([x, z, w, d]) => { const p = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), glass); p.position.set(x, .2 + H / 2, z); tank.add(p); });
      [[W / 2 + .08], [-W / 2 - .08]].forEach(([x]) => { const p = new THREE.Mesh(new THREE.BoxGeometry(.08, H, D + .3), glass); p.position.set(x, .2 + H / 2, 0); tank.add(p); });
      const frameM = mat(0x2f3a40, { roughness: .5, metalness: .4 });
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => { const c = new THREE.Mesh(new THREE.BoxGeometry(.14, H + .1, .14), frameM); c.position.set(sx * (W / 2 + .08), .2 + H / 2, sz * (D / 2 + .08)); tank.add(c); });
      G.add(tank);
      const body = named(new THREE.Mesh(new THREE.BoxGeometry(W, WL - .2, D), basic(0x6fb3dc, { opacity: .38 })), 'ماء'); body.position.y = .2 + (WL - .2) / 2; G.add(body);
      const NX = 180, NZ = 108;
      const pg = new THREE.PlaneGeometry(W, D, NX, NZ); pg.rotateX(-Math.PI / 2); pg.translate(0, WL, 0);
      const surf = named(new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: 0x4f9cc8, roughness: .14, metalness: .05, transparent: true, opacity: .9 })), 'سطح الماء'); G.add(surf);
      const NXP = 3.7, NZP = 0;    // needle position (right side, as in the book's figure)
      const rr = new Float32Array(pg.attributes.position.count);
      for (let i = 0; i < rr.length; i++) rr[i] = Math.hypot(pg.attributes.position.getX(i) - NXP, pg.attributes.position.getZ(i) - NZP);
      // needle and its holder
      const steel = mat(0xb9c0c6, { metalness: .9, roughness: .25 });
      const needle = named(new THREE.Group(), 'إبرة');
      const nb = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 1.5, 12), steel); nb.position.y = .85; needle.add(nb);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(.025, .12, 12), steel); tip.rotation.x = Math.PI; tip.position.y = .06; needle.add(tip);
      const arm = new THREE.Mesh(new RoundedBoxGeometry(2.6, .1, .14, 2, .04), mat(0x5a646c, { metalness: .6, roughness: .35 })); arm.position.set(1.3, 1.6, 0); needle.add(arm);
      G.add(needle);
      const stand = named(new THREE.Group(), 'حامل الإبرة');
      const sb = new THREE.Mesh(new RoundedBoxGeometry(1, .2, 1, 3, .06), frameM); sb.position.set(NXP + 2.6, .1, 0); stand.add(sb);
      const sr = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 2.7, 16), steel); sr.position.set(NXP + 2.6, 1.35, 0); stand.add(sr);
      G.add(stand);
      // leaf
      const lshape = new THREE.Shape(); lshape.moveTo(-.42, 0); lshape.quadraticCurveTo(-.05, .3, .42, 0); lshape.quadraticCurveTo(-.05, -.3, -.42, 0);
      const lg = new THREE.ShapeGeometry(lshape, 12); lg.rotateX(-Math.PI / 2);
      const leaf = named(new THREE.Group(), 'الورقة');
      const lm = new THREE.Mesh(lg, mat(0x4f8f3a, { roughness: .6, side: THREE.DoubleSide })); lm.position.y = .012; leaf.add(lm);
      const vein = new THREE.Mesh(new THREE.BoxGeometry(.8, .01, .015), mat(0x2f5f22)); vein.position.y = .02; leaf.add(vein);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .2, 6), mat(0x3b6a2c)); stem.rotation.z = Math.PI / 2; stem.position.set(-.5, .02, 0); leaf.add(stem);
      const LX = -1.6, LZ = .3; leaf.rotation.y = .4; G.add(leaf);
      dashed(G, LX, WL - .55, WL + .9, LZ, 'موضع الورقة');
      // graduated ruler on the near rim (1 m = 10 units, cm ticks)
      const cv = document.createElement('canvas'); cv.width = 2048; cv.height = 96; const c = cv.getContext('2d');
      c.fillStyle = '#e9d7b0'; c.fillRect(0, 0, 2048, 96); c.fillStyle = '#3a2a18';
      for (let i = 0; i <= 100; i++) { const x = 4 + i * 20.4, h = i % 10 === 0 ? 44 : i % 5 === 0 ? 30 : 18; c.fillRect(x - 1, 0, 2, h); if (i % 10 === 0) { c.font = '600 26px sans-serif'; c.textAlign = 'center'; c.fillText(String(i), Math.min(2030, Math.max(18, x)), 72); } }
      const rt = new THREE.CanvasTexture(cv); rt.colorSpace = THREE.SRGBColorSpace; rt.anisotropy = 4;
      const rulerTop = new THREE.MeshStandardMaterial({ map: rt, roughness: .7 }), wood = mat(0xd9c39a, { roughness: .8 });
      const ruler = named(new THREE.Mesh(new THREE.BoxGeometry(10.04, .05, .5), [wood, wood, rulerTop, wood, wood, wood]), 'مسطرة مدرّجة (cm)');
      ruler.position.set(0, .2 + H + .03, D / 2 + .08); G.add(ruler);
      const crest = pill('قمة', { w: 256, scale: .75 }); G.add(crest);
      const br = makeBracket(G);
      groups.water.k = { pg, rr, needle, leaf, LX, LZ, NXP, NZP, WL, crest, br, surf };
    }

    /* ================= spring (p95) ================= */
    {
      const G = groups.spring = new THREE.Group(); g.add(G);
      G.add(makeWall(0x8a5a3a));
      const TURNS = 70, RS = .36;
      class Helix extends THREE.Curve { getPoint(u, o = new THREE.Vector3()) { const a = u * Math.PI * 2 * TURNS; return o.set(-5 + 10.2 * u, Y0 + RS * Math.cos(a), RS * Math.sin(a)); } }
      const T = deformTube(new Helix(), TURNS * 20, .03, 6, mat(0xb9c0c6, { metalness: .9, roughness: .28 }));
      named(T.mesh, 'نابض خفيف'); G.add(T.mesh);
      const hand = makeHand(); hand.position.set(-5.3, Y0, 0); G.add(hand);
      const XM = 1.5;
      const mark = named(new THREE.Mesh(new THREE.TorusGeometry(RS, .05, 10, 36), mat(red, { roughness: .5 })), 'لفّة مُعلَّمة من النابض'); mark.rotation.y = Math.PI / 2; G.add(mark);
      dashed(G, XM, Y0 - 1, Y0 + 1, .5, 'موضع اللفّة المعلَّمة');
      arrowX(G, 0x1f2a30, -1.2, Y0 + 1.5, 2.2, 'منحنى انتشار الموجة');
      const pl = pill('منحنى انتشار الموجة', { scale: .8 }); pl.position.set(0, Y0 + 2, 0); G.add(pl);
      const a1 = named(makeArrow(0x1f2a30, .5), 'منحنى الاهتزاز (الإزاحة)'), a2 = named(makeArrow(0x1f2a30, .5), 'منحنى الاهتزاز (الإزاحة)');
      a1.position.set(-5.3, Y0 - 1.05, 0); a1.quaternion.setFromUnitVectors(V(0, 1, 0), V(1, 0, 0)); a1.setLen(.35);
      a2.position.set(-5.3, Y0 - 1.05, 0); a2.quaternion.setFromUnitVectors(V(0, 1, 0), V(-1, 0, 0)); a2.setLen(.35); G.add(a1, a2);
      const dl = pill('منحنى الاهتزاز (الإزاحة)', { scale: .7 }); dl.position.set(-5.1, Y0 - 1.5, 0); G.add(dl);
      const comp = [pill('انضغاط', { w: 320, scale: .7 }), pill('انضغاط', { w: 320, scale: .7 })], rare = [pill('تخلخل', { w: 320, scale: .7 }), pill('تخلخل', { w: 320, scale: .7 })];
      comp.concat(rare).forEach(p => G.add(p));
      const br = makeBracket(G);
      groups.spring.k = { T, hand, mark, XM, comp, rare, br, x0: -5, x1: 5.2, turns: TURNS };
    }

    /* ================= vibrating ruler + stretched string (p99) ================= */
    {
      const G = groups.string = new THREE.Group(); g.add(G);
      const blk = named(new THREE.Mesh(new RoundedBoxGeometry(.9, Y0 + .3, 1.1, 3, .08), mat(0x6e4a30, { roughness: .75 })), 'قاعدة تثبيت المسطرة'); blk.position.set(-7.05, (Y0 + .3) / 2, 0); G.add(blk);
      const piv = new THREE.Group(); piv.position.set(-6.65, Y0, 0); G.add(piv);
      const rul = named(new THREE.Mesh(new RoundedBoxGeometry(1.75, .05, .38, 2, .02), mat(0xd8b56a, { roughness: .55 })), 'مسطرة مهتزّة'); rul.position.x = .82; piv.add(rul);
      const clampT = named(new THREE.Mesh(new RoundedBoxGeometry(.5, .16, .6, 2, .04), mat(0x2f3a40, { metalness: .5, roughness: .4 })), 'قاعدة تثبيت المسطرة'); clampT.position.set(-6.85, Y0 + .1, 0); G.add(clampT);
      const T = deformTube(new THREE.LineCurve3(V(-5, Y0, 0), V(5.2, Y0, 0)), 520, .024, 6, mat(0x2b2b2b, { roughness: .6 }));
      named(T.mesh, 'وتر مشدود'); G.add(T.mesh);
      const post = named(new THREE.Group(), 'حامل تثبيت الوتر');
      const pb = new THREE.Mesh(new RoundedBoxGeometry(.8, .2, .8, 3, .06), mat(0x2f3a40, { roughness: .5 })); pb.position.set(5.3, .1, 0); post.add(pb);
      const pr = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, Y0 + .2, 16), mat(0x9aa2a8, { metalness: .85, roughness: .3 })); pr.position.set(5.3, (Y0 + .2) / 2, 0); post.add(pr);
      G.add(post);
      const crest = pill('قمة', { w: 256, scale: .75 }), trough = pill('قاع', { w: 256, scale: .75 }); G.add(crest, trough);
      const br = makeBracket(G);
      const xbr = makeBracket(G);   // x = v.t while stepping by quarter periods
      groups.string.k = { T, piv, crest, trough, br, xbr, x0: -5, x1: 5.2, taper: 5.2 };
    }
    shadows(g);

    /* ================= source, time and interaction ================= */
    let tau = 0, phase = 0, active = false, stopping = false, manual = 0, manualPrev = 0, dragging = null, relax = 0, lastSig = -1e9;
    let q = { on: false, stage: 0, stop: 0 };
    let camTw = null, uiT = 0;
    const amp = () => {
      const s = SC[st.scene], lu = st.v / st.f / s.S;
      return st.scene === 'spring' ? Math.min(s.A, .6 * lu / (2 * Math.PI)) : s.A;
    };
    const reset = () => { hist.clear(); tau = 0; phase = 0; stopping = false; active = !!st.run; manual = manualPrev = relax = 0; lastSig = -1e9; };
    reset();
    const show = () => { for (const k in groups) groups[k].visible = k === st.scene; };
    show();
    const setScene = sc => {
      if (st.scene === sc) return; st.scene = sc; q.on = false; reset(); show();
      const s = SC[sc]; camTw = { p0: ctx.camera.position.clone(), t0: ctx.controls.target.clone(), p1: V(...s.cam), t1: V(...s.target), k: 0 };
      paintUI();
    };
    const paintUI = () => sideUI($$ => {
      ['rope', 'water', 'spring', 'string'].forEach(k => $$(`#side .sw button[data-a="${k}"]`).forEach(b => { const on = k === st.scene; b.style.background = on ? 'var(--z-sand)' : ''; b.style.color = on ? 'var(--z-green-deep)' : ''; b.style.fontWeight = on ? '600' : ''; }));
      $$('#side .sw button[data-a="quarter"]').forEach(b => { b.style.display = st.scene === 'string' ? '' : 'none'; });
    });

    // drag the hand (rope: up/down, spring: forward/back) or the ruler tip (string: up/down)
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(V(0, 0, 1), 0), hp = V();
    const grabbable = () => st.scene === 'rope' ? groups.rope.k.hand : st.scene === 'spring' ? groups.spring.k.hand : st.scene === 'string' ? groups.string.k.piv : null;
    const over = e => { const o = grabbable(); if (!o) return false; ctx.raycast(e, ray); return ray.intersectObject(o, true).length > 0; };
    const valAt = e => {
      ctx.raycast(e, ray); if (!ray.ray.intersectPlane(plane, hp)) return null;
      const A = SC[st.scene].A * 1.8;
      return st.scene === 'spring' ? clamp(hp.x + 5.3, -A, A) : clamp(hp.y - Y0, -A, A);
    };
    const down = e => {
      if (dragging !== null || !over(e)) return;
      e.stopImmediatePropagation(); e.stopPropagation(); ctx.controls.enabled = false; ctx.consumeClick();
      try { ctx.canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      dragging = e.pointerId; if (q.on) { q.on = false; reset(); }
      if (active) { active = false; stopping = false; }
      manual = manualPrev = hist.last(); ctx.canvas.style.cursor = 'grabbing';
    };
    const move = e => {
      if (dragging === null) { if (!e.buttons) ctx.canvas.style.cursor = over(e) ? 'grab' : ''; return; }
      if (e.pointerId !== dragging) return;
      const v = valAt(e); if (v !== null) manual = v;
    };
    const up = e => {
      if (dragging === null || (e && e.pointerId !== dragging)) return;
      dragging = null; ctx.controls.enabled = true; ctx.canvas.style.cursor = ''; relax = manual;
      if (st.run) { active = true; phase = Math.asin(clamp(manual / amp(), -1, 1)); }
    };
    ctx.canvas.addEventListener('pointerdown', down, true);
    ctx.canvas.addEventListener('pointermove', move);
    ctx.canvas.addEventListener('pointerup', up);
    ctx.canvas.addEventListener('pointercancel', up);
    ctx.onDispose(() => {
      ctx.canvas.removeEventListener('pointerdown', down, true); ctx.canvas.removeEventListener('pointermove', move);
      ctx.canvas.removeEventListener('pointerup', up); ctx.canvas.removeEventListener('pointercancel', up);
      ctx.controls.enabled = true; ctx.canvas.style.cursor = '';
    });

    /** displacement at distance x (m) from the source */
    const disp = xm => hist.at(tau - xm / st.v);

    /* ---- per-scene drawing ---- */
    const drawLine = (K, S, A, transverse) => {
      const { T } = K; const pos = T.geo.attributes.position.array, base = T.base, rad = T.radial + 1;
      for (let i = 0; i <= T.segs; i++) {
        const xr = K.x0 + (K.x1 - K.x0) * i / T.segs;
        const taper = clamp((K.x1 - xr) / .45, 0, 1);
        const d = disp((xr - K.x0) * S) * taper;
        for (let j = 0; j < rad; j++) { const o = (i * rad + j) * 3; if (transverse) pos[o + 1] = base[o + 1] + d; else pos[o] = base[o] + d; }
      }
      T.geo.attributes.position.needsUpdate = true; T.geo.computeVertexNormals(); T.geo.computeBoundingSphere();
    };
    const lamTxt = () => { const l = st.v / st.f; return `λ = ${l < .1 ? l.toFixed(3) : l.toFixed(2)} m`; };
    const transverseMarks = (K, S, A, yLbl) => {
      const fn = x => disp((x - K.x0) * S) * clamp((K.x1 - x) / .45, 0, 1);
      const ex = extrema(fn, K.x0 + .2, K.x1 - .5, 520, .55);
      const ok = ex.peak > A * .4;
      K.crest.visible = ok && ex.max.length > 0; K.trough.visible = ok && ex.min.length > 0;
      if (K.crest.visible) K.crest.position.set(ex.max[0], Y0 + fn(ex.max[0]) + .5, 0);
      if (K.trough.visible) K.trough.position.set(ex.min[0], Y0 + fn(ex.min[0]) - .45, 0);
      const two = ok && ex.max.length >= 2 && !q.on;
      K.br.set(ex.max[0] ?? 0, ex.max[1] ?? 0, yLbl, 0, two); if (two) K.br.text(lamTxt());
    };

    const UPV = V(0, 1, 0), tmp = V();
    const sim = {
      floor: 0, cam: SC[st.scene].cam, target: SC[st.scene].target,
      rope() { setScene('rope'); }, water() { setScene('water'); }, spring() { setScene('spring'); }, string() { setScene('string'); },
      quarter() {
        if (!q.on) { reset(); q = { on: true, stage: 0, stop: 0 }; active = true; }
        if (tau < q.stop - 1e-9) return;
        q.stage = Math.min(8, q.stage + 1); q.stop = q.stage / st.f / 4;
      },
      restart() { q.on = false; reset(); },
      readout() {
        const lam = st.v / st.f;
        if (q.on) {
          const t = tau, x = st.v * t;
          return { cap: 'المسافة التي تقطعها الموجة x', value: x, unit: 'm', formula: `x = v.t = ${st.v} × ${+t.toPrecision(4)}`,
            note: q.stage >= 4 && Math.abs(tau - 1 / st.f) < 1e-6 ? `من أجل زمن قدره دور كامل t = T تتقدّم الأمواج مسافة قدرها طول موجة x = λ، فيكون: ${LRI}λ = v.T = v / f = ${+lam.toPrecision(3)} m${PDI}` : 'أتقدّم ربع دور في كل مرّة، وأراقب الموجة وهي تتشكّل في الوتر.' };
        }
        const notes = {
          rope: 'راقب الشريط: يهتزّ إلى الأعلى وإلى الأسفل، أي في اتّجاه عمودي على منحى انتشار الموجة، ولا ينتقل معها. عند انتشار الأمواج يحدث انتقال الطاقة دون انتقال المادة.',
          water: 'تهتزّ الورقة للأعلى والأسفل دون أن تنتقل من مكانها. أُسمّي المسافة الفاصلة بين قمّتين متتاليتين أو بين قاعين متتاليين بطول الموجة.',
          spring: 'تهتزّ جزيئات الوسط في اتّجاه يوازي منحى انتشار الموجة، فتظهر سلسلة من الانضغاطات والتخلخلات. طول الموجة: المسافة بين انضغاطين أو تخلخلين متتاليين.',
          string: 'طول الموجة: المسافة التي تقطعها الموجة خلال دور كامل. اضغط «أتقدّم ربع دور» لترى تشكّل موجة كاملة.',
        };
        const span = (st.scene === 'water' ? 9.5 : 10.4) * SC[st.scene].S / st.v;
        const idle = !q.on && !active && dragging === null && tau - lastSig > span + .3;
        const start = st.scene === 'water' ? 'اجعل المنبع يهتزّ: تهتزّ الإبرة فتلامس سطح الماء.' : st.scene === 'string' ? 'اجعل المنبع يهتزّ، أو اسحب طرف المسطرة، أو اضغط «أتقدّم ربع دور».' : 'اسحب اليد بنفسك، أو اجعل المنبع يهتزّ.';
        return { cap: 'طول الموجة λ', value: lam, unit: 'm', formula: `λ = v / f = ${st.v} / ${st.f}`, note: idle ? start : notes[st.scene] };
      },
      probe() {
        if (!q.on || q.stage === 0) return null;
        const held = Math.abs(tau - q.stop) < 1e-7;
        return { pos: tmp.set(-5, Y0 + 1.25, 0), show: held, text: `t = ${QLBL[q.stage - 1]}` };
      },
      update(dt) {
        if (camTw) {
          camTw.k = Math.min(1, camTw.k + dt / 1.1); const e = camTw.k < .5 ? 4 * camTw.k ** 3 : 1 - (-2 * camTw.k + 2) ** 3 / 2;
          ctx.camera.position.lerpVectors(camTw.p0, camTw.p1, e); ctx.controls.target.lerpVectors(camTw.t0, camTw.t1, e);
          if (camTw.k >= 1) camTw = null;
        }
        uiT -= dt; if (uiT <= 0) { uiT = .5; paintUI(); }

        // run switch
        if (!q.on && dragging === null) {
          if (st.run && !active) { active = true; stopping = false; if (Math.abs(hist.last()) < 1e-3) phase = 0; }
          if (!st.run && active && !stopping) stopping = true;
        }
        // simulated time step
        let dtau = dt * (st.slow ? .2 : 1);
        if (q.on) { dtau = Math.min(Math.max(0, q.stop - tau), dt * (1 / st.f / 4) / .9); }
        const A = amp(), k0 = hist.k, t1 = tau + dtau;
        const nNew = Math.max(0, Math.floor(t1 * R) - k0 + 1);
        relax *= Math.exp(-dt * 7);
        for (let s = 0; s < nNew; s++) {
          let val;
          if (dragging !== null) val = manualPrev + (manual - manualPrev) * (s + 1) / nNew;
          else if (active) {
            phase += 2 * Math.PI * st.f / R;
            val = A * Math.sin(phase);
            if (stopping && Math.sin(phase) * Math.sin(phase - 2 * Math.PI * st.f / R) <= 0) { active = false; stopping = false; val = 0; }
          } else val = relax;
          hist.push(val); if (Math.abs(val) > 2e-3) lastSig = (hist.k - 1) / R;
        }
        tau = t1; manualPrev = manual;

        const src = hist.last();
        const sc = st.scene, S = SC[sc].S;
        if (sc === 'rope') {
          const K = groups.rope.k; drawLine(K, S, A, true);
          K.hand.position.y = Y0 + src;
          const yr = disp((K.XR - K.x0) * S); K.rib.position.set(K.XR, Y0 + yr, 0);
          K.up.position.set(K.XR + .38, Y0 + yr + .12, 0); K.dn.position.set(K.XR + .38, Y0 + yr - .12, 0);
          K.ropeLbl.position.set(K.XR + 1.1, Y0 + yr - .75, 0);
          transverseMarks(K, S, A, Y0 - A - .85);
        } else if (sc === 'string') {
          const K = groups.string.k; drawLine(K, S, A, true);
          K.piv.rotation.z = Math.asin(clamp(src / 1.65, -1, 1));
          transverseMarks(K, S, A, Y0 - A - .85);
          const showX = q.on && tau > 0; const xu = Math.min(K.x1 - K.x0, st.v * tau / S);
          K.xbr.set(K.x0, K.x0 + xu, Y0 + A + .9, 0, showX); if (showX) K.xbr.text(q.stage === 4 && Math.abs(tau - q.stop) < 1e-7 ? 'x = λ' : 'x = v.t');
        } else if (sc === 'spring') {
          const K = groups.spring.k; drawLine(K, S, A, false);
          K.hand.position.x = -5.3 + src;
          const dm = disp((K.XM - K.x0) * S); K.mark.position.set(K.XM + dm, Y0, 0);
          // strain d'(x): compressions where coils crowd (most negative), rarefactions where they spread
          const h = .05, fn = x => (disp((x + h - K.x0) * S) - disp((x - h - K.x0) * S)) / (2 * h) * clamp((K.x1 - x) / .45, 0, 1);
          const ex = extrema(fn, K.x0 + .3, K.x1 - .6, 400, .55), ok = ex.peak > .08;
          K.comp.forEach((p, i) => { const x = ex.min[i]; p.visible = ok && x !== undefined; if (p.visible) p.position.set(x + disp((x - K.x0) * S), Y0 + .85, 0); });
          K.rare.forEach((p, i) => { const x = ex.max[i]; p.visible = ok && x !== undefined; if (p.visible) p.position.set(x + disp((x - K.x0) * S), Y0 - .85, 0); });
          const two = ok && ex.min.length >= 2;
          if (two) { const xa = ex.min[0] + disp((ex.min[0] - K.x0) * S), xb = ex.min[1] + disp((ex.min[1] - K.x0) * S); K.br.set(xa, xb, Y0 + 1.35, 0, true); K.br.text(lamTxt()); } else K.br.set(0, 0, 0, 0, false);
        } else {
          const K = groups.water.k; const p = K.pg.attributes.position.array, rr = K.rr;
          for (let i = 0, n = rr.length; i < n; i++) { const r = rr[i]; p[i * 3 + 1] = K.WL + disp(r * S) / Math.sqrt(1 + r / .8); }
          K.pg.attributes.position.needsUpdate = true; K.pg.computeVertexNormals();
          K.needle.position.set(K.NXP, K.WL + src * .8 - .0, K.NZP);
          const lr = Math.hypot(K.LX - K.NXP, K.LZ - K.NZP), ly = disp(lr * S) / Math.sqrt(1 + lr / .8);
          const sl = (disp((lr + .05) * S) / Math.sqrt(1 + (lr + .05) / .8) - disp((lr - .05) * S) / Math.sqrt(1 + (lr - .05) / .8)) / .1;
          K.leaf.position.set(K.LX, K.WL + ly, K.LZ); K.leaf.rotation.z = Math.atan(sl) * -.9;
          // crests along the line from the needle toward the leaf side (-x)
          const fn = x => { const r = K.NXP - x; return r <= 0 ? 0 : disp(r * S) / Math.sqrt(1 + r / .8); };
          const ex = extrema(fn, -4.9, K.NXP - .25, 500, .4);
          const mx = ex.max.slice().sort((a, b) => b - a), ok = ex.peak > A * .25 && mx.length > 0;
          K.crest.visible = ok; if (ok) K.crest.position.set(mx[0], K.WL + .75, 0);
          const two = ok && mx.length >= 2;
          K.br.set(mx[1] ?? 0, mx[0] ?? 0, K.WL + 1.25, 0, two); if (two) K.br.text(lamTxt());
        }
      },
    };
    return sim;
  },
};
export default LAB;
