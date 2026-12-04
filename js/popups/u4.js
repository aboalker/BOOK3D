// Pop-up models for Unit 4 «الكيمياء اللاعضوية» (pages 106-159): aqueous solutions (108-115), acidic solutions
// (116-123), basic solutions (124-131), types of chemical reactions (132-145), salts (146-156), unit questions (157-159).
// Contract: README.md in this folder. Every model is built in "unit" space (figure width = 1, origin on the page at the
// figure centre, +y up out of the paper, +z towards the page bottom) inside a child group scaled by s. Glassware comes
// from js/chem.js (built at lab scale, then scaled down). Animations loop and are chemically correct: ions drift to the
// electrode of opposite sign, litmus turns red in acids / blue in bases, H2 collects twice as fast as O2, iron plates out
// copper, AgCl and PbI2 precipitate and settle, water pulls Na+ and Cl- out of the crystal (O towards Na+, H towards Cl-).
import { THREE, V, mat, basic, named, cable, textSprite, glassMat, liquidMat, LIQ, makeBeaker, makeTestTube } from '../chem.js';
import { RoundedBoxGeometry, clamp } from '../core.js';

const PI = Math.PI, TAU = Math.PI * 2;
const mod = (a, b) => ((a % b) + b) % b;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;
/** deterministic pseudo-random (same model every load) */
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/* ---------------- small builders ---------------- */
function unit(g, s) { const m = new THREE.Group(); m.scale.setScalar(s); g.add(m); return m; }
function put(parent, o, x = 0, y = 0, z = 0) { o.position.set(x, y, z); parent.add(o); return o; }
function rbox(w, h, d, r, material) {
  const rr = Math.max(.001, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001));
  return new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, rr), material);
}
function cyl(rt, rb, h, material, seg = 20, open = false) { return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), material); }
function ball(r, material, seg = 16) { return new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg * 3 >> 2)), material); }
function cylZ(r, len, material, seg = 20) { const m = cyl(r, r, len, material, seg); m.rotation.x = PI / 2; return m; }
function capsule(r, len, material) { return new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), material); }
function rod(parent, a, b, r, material, seg = 8) {
  const d = V().subVectors(b, a), m = cyl(r, r, d.length(), material, seg);
  m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); parent.add(m); return m;
}
function wire(parent, pts, color, r = .006, name = 'أسلاك توصيل') { return named(cable(parent, pts, color, r), name); }

/** Camera-facing label as printed on the figure. segs: [[text, 0 normal | -1 subscript | 1 superscript], ...] */
function fx(segs, h, { color = '#1d2a4d', bg = 'rgba(255,250,240,.9)' } = {}) {
  if (typeof segs === 'string') segs = [[segs, 0]];
  const H = 128, big = 64, sm = 40, ar = /[؀-ۿ]/.test(segs.map(s => s[0]).join(''));
  const font = k => ar ? `700 ${k ? sm : big - 8}px "IBM Plex Sans Arabic", sans-serif` : `${k ? sm : big}px "Times New Roman", serif`;
  const cv = document.createElement('canvas'), c = cv.getContext('2d');
  let w = 0; for (const [t, k] of segs) { c.font = font(k); w += c.measureText(t).width; }
  const W = Math.max(64, Math.ceil(w + 44)); cv.width = W; cv.height = H;
  if (bg) {
    const r = 26, x0 = 4, y0 = 16, x1 = W - 4, y1 = H - 16;
    c.fillStyle = bg; c.beginPath(); c.moveTo(x0 + r, y0); c.lineTo(x1 - r, y0); c.arcTo(x1, y0, x1, y0 + r, r); c.lineTo(x1, y1 - r);
    c.arcTo(x1, y1, x1 - r, y1, r); c.lineTo(x0 + r, y1); c.arcTo(x0, y1, x0, y1 - r, r); c.lineTo(x0, y0 + r); c.arcTo(x0, y0, x0 + r, y0, r); c.fill();
  }
  c.fillStyle = color; c.textBaseline = 'middle'; c.textAlign = 'left';
  let x = 22; for (const [t, k] of segs) { c.font = font(k); c.fillText(t, x, H / 2 + 4 + (k < 0 ? 16 : k > 0 ? -18 : 0)); x += c.measureText(t).width; }
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true }));
  sp.scale.set(h * W / H, h, 1); sp.renderOrder = 6; return sp;
}
/** '+' / '−' printed on an ion */
function sign(ch, size, color = '#fff') { const s = textSprite(ch, { size: 104, color }); s.scale.setScalar(size); s.renderOrder = 7; return s; }
/** An ion as the book draws it: coloured ball with its charge sign. */
function ion(r, color, ch, name, signColor = '#fff') {
  const g = named(new THREE.Group(), name);
  g.add(ball(r, mat(color, { roughness: .35 }), 18));
  if (ch) g.add(sign(ch, r * 1.9, signColor));
  return g;
}

/** chem.js beaker scaled to a drawn diameter d and height h (unit space); contents stay in lab units inside it. */
function beaker(parent, x, z, d, h, { level = .6, color = LIQ.water, spout = true, graduated = true } = {}) {
  const k = d / .68, b = makeBeaker({ r: .34, h: h / k, spout, graduated });
  b.scale.setScalar(k); b.position.set(x, 0, z); b.setLevel(level); b.setColor(color); b.k = k; parent.add(b); return b;
}
/** chem.js test tube scaled to diameter d and height h, standing with its round bottom on the page. */
function tube(parent, x, z, d, h, { level = .5, color = LIQ.water } = {}) {
  const k = d / .17, t = makeTestTube({ h: h / k });
  t.scale.setScalar(k); t.position.set(x, .083 * k, z); t.setLevel(level); t.setColor(color); t.k = k; parent.add(t); return t;
}
/** y (unit space, page = 0) of the liquid surface of a chem.js vessel made by beaker()/tube() */
const surfaceY = v => v.position.y + v.top() * v.k;

/** A hand pinching at its origin (fingers at 0,0,0, palm and wrist up to the right, +x). */
function hand(color, sc = 1) {
  const h = named(new THREE.Group(), 'اليد'), sk = mat(color, { roughness: .65 });
  put(h, rbox(.11, .05, .085, .022, sk), .085, .045, 0).rotation.z = .45;
  put(h, capsule(.014, .05, sk), .022, .02, .018).rotation.z = 1.0;
  put(h, capsule(.014, .045, sk), .022, .016, -.018).rotation.z = 1.25;
  put(h, capsule(.013, .045, sk), .05, .012, .04).rotation.z = 1.35;
  put(h, capsule(.034, .1, sk), .17, .11, 0).rotation.z = .9;
  h.scale.setScalar(sc); return h;
}
/** Rounded heap of grains (noise-displaced cone), one mesh. */
function heap(r, h, color, seed, rough = .45) {
  const geo = new THREE.ConeGeometry(r, h, 28, 6), p = geo.attributes.position, R = rng(seed);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = (y + h / 2) / h, n = 1 + (R() - .5) * .25 * (1 - k);
    p.setXYZ(i, p.getX(i) * n * (1 - .35 * k * k), y + (R() - .5) * h * .06 - (k > .95 ? h * .25 : 0), p.getZ(i) * n * (1 - .35 * k * k));
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat(color, { roughness: rough, flatShading: true })); m.position.y = h / 2; return m;
}
/** Litmus strip held by a hand; dip it into a liquid whose surface is at y = surf. Returns { g, update(k01) } */
function litmus(parent, x, z, surf, len, wid, to, skin, handSc) {
  const g = put(parent, new THREE.Group(), x, 0, z);
  named(put(g, rbox(wid, len, .005, .002, mat(LIQ.neutralLitmus, { roughness: .85 })), 0, len / 2, 0), 'ورقة عبّاد الشّمس');
  const wetM = mat(LIQ.neutralLitmus, { roughness: .85 });
  const wet = named(put(g, new THREE.Mesh(new THREE.BoxGeometry(wid * 1.04, 1, .007), wetM), 0, 0, 0), 'ورقة عبّاد الشّمس');
  put(g, hand(skin, handSc), 0, len, 0);
  const c0 = new THREE.Color(LIQ.neutralLitmus), c1 = new THREE.Color(to), up = surf + len * .12, down = surf - len * .38;
  // k: 0..1 over one cycle. lower, soak (colour spreads up the wet part), lift, start again with a fresh strip.
  return {
    g, update(k) {
      const dip = smooth(.05, .2, k) * (1 - smooth(.72, .86, k));
      g.position.y = lerp(up, down, dip);
      const wetLen = (surf - down) * smooth(.15, .25, k) + len * .08 * smooth(.2, .6, k);
      wet.visible = wetLen > .002 && k < .97; wet.scale.y = Math.max(.001, wetLen); wet.position.y = wetLen / 2;
      wetM.color.copy(c0).lerp(c1, smooth(.2, .45, k));
    },
  };
}

/* ======================================================================== */
/* p108: a mineral-water spring (photo)                                      */
/* ======================================================================== */
function buildSpring(g, s) {
  const m = unit(g, s);
  const stone = mat(0x6e5b4a, { roughness: .9 }), stone2 = mat(0x8a7764, { roughness: .9 });
  const src = named(new THREE.Group(), 'النّبع'); m.add(src);
  put(src, rbox(.13, .62, .16, .03, stone), -.41, .31, -.06);
  put(src, rbox(.03, .1, .005, .004, mat(0xd9d4c6)), -.37, .5, .022);
  put(src, rbox(.26, .055, .1, .02, stone2), -.27, .44, -.06).rotation.z = -.08;
  const basin = named(new THREE.Group(), 'الحوض'); m.add(basin);
  put(basin, rbox(.82, .025, .38, .01, stone), .05, .012, .05);
  put(basin, rbox(.82, .09, .06, .02, stone2), .05, .045, .21);
  put(basin, rbox(.82, .09, .06, .02, stone2), .05, .045, -.11);
  put(basin, rbox(.06, .09, .38, .02, stone2), -.33, .045, .05);
  put(basin, rbox(.06, .09, .38, .02, stone2), .43, .045, .05);
  const water = new THREE.MeshStandardMaterial({ color: 0x3f8fd0, roughness: .12, metalness: .1, transparent: true, opacity: .85 });
  const pool = named(put(m, new THREE.Mesh(new THREE.PlaneGeometry(.7, .26), water), .05, .078, .05), 'المياه المعدنيّة');
  pool.rotation.x = -PI / 2;
  // falling stream: parabola from the spout lip to the pool
  const lip = V(-.14, .43, -.06), hit = V(-.04, .08, -.02), arc = k => V(lerp(lip.x, hit.x, k), lerp(lip.y, hit.y, k * k), lerp(lip.z, hit.z, k));
  const pts = []; for (let i = 0; i <= 12; i++) pts.push(arc(i / 12));
  named(m.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, .011, 8, false), basic(0xd8eef9, { opacity: .7 }))) && m.children[m.children.length - 1], 'المياه المعدنيّة');
  const dropM = basic(0xeaf6fd, { opacity: .85 }), drops = [];
  for (let i = 0; i < 7; i++) drops.push(put(m, ball(.008, dropM, 8)));
  const ringM = [], rings = [];
  for (let i = 0; i < 3; i++) { const mm = basic(0xffffff, { opacity: .5 }); ringM.push(mm); const r = put(m, new THREE.Mesh(new THREE.TorusGeometry(1, .06, 6, 32), mm), hit.x, .082, hit.z); r.rotation.x = PI / 2; rings.push(r); }
  const tmp = V();
  return {
    update(dt, t) {
      drops.forEach((d, i) => { const k = mod(t * 1.3 + i / 7, 1); tmp.copy(arc(k)); d.position.set(tmp.x + Math.sin(i * 7) * .01, tmp.y, tmp.z + Math.cos(i * 5) * .01); });
      rings.forEach((r, i) => { const k = mod(t * .7 + i / 3, 1); r.scale.setScalar(.01 + .12 * k); ringM[i].opacity = .45 * (1 - k); });
    },
  };
}

/* ======================================================================== */
/* p109: four beakers, 50 mL distilled water each, with NaCl, KMnO4, CaCO3, oil */
/* ======================================================================== */
function buildFourBeakers(g, s) {
  const m = unit(g, s);
  const D = .098, H = .141, L = .62, T = 10;
  const xs = [-.374, -.126, .123, .372];
  const B = xs.map(x => beaker(m, x, 0, D, H, { level: L, color: LIQ.water }));
  B.forEach(b => named(b, 'بيشر فيه 50 مل ماء مقطّر'));
  const [bOil, bCa, bMn, bNa] = B;
  named(bNa.liquid, 'محلول كلوريد الصّوديوم في الماء: محلول متجانس');
  named(bMn.liquid, 'محلول برمنغنات البوتاسيوم في الماء: محلول متجانس');
  named(bCa.liquid, 'كربونات الكالسيوم في الماء: محلول غير متجانس');
  named(bOil.liquid, 'الزّيت مع الماء: محلول غير متجانس');
  const top = bNa.top(), r = .3;               // lab units inside a beaker
  // NaCl crystals: fall in, then dissolve completely (clear liquid)
  const naM = mat(0xf7f7f4, { roughness: .3 }), salt = [];
  for (let i = 0; i < 4; i++) salt.push(named(put(bNa, new THREE.Mesh(new THREE.BoxGeometry(.07, .07, .07), naM), (i - 1.5) * .1, 0, (i % 2 - .5) * .1), 'كلوريد الصّوديوم'));
  // KMnO4 grain: falls, colour spreads until the whole liquid is evenly purple
  const mnM = mat(0x5b1a5e, { roughness: .4 }), grain = named(put(bMn, new THREE.Mesh(new THREE.IcosahedronGeometry(.05, 0), mnM)), 'برمنغنات البوتاسيوم');
  const plumeM = liquidMat(0x9b2a8f); plumeM.opacity = 0;
  const plume = put(bMn, ball(.18, plumeM, 16), 0, .15, 0);
  // CaCO3: powder clouds the water then settles to the bottom
  const caM = mat(0xf4f1ea, { roughness: .9 }), sedi = named(put(bCa, cyl(r, r, 1, caM, 32)), 'كربونات الكالسيوم (راسب)');
  const caDust = []; for (let i = 0; i < 6; i++) caDust.push(put(bCa, ball(.04, caM, 8), Math.cos(i * 2) * .15, 0, Math.sin(i * 2) * .15));
  // oil: droplets rise and gather in a layer floating on the water
  const oilM = liquidMat(LIQ.oil); oilM.opacity = .9;
  const layer = named(put(bOil, cyl(r * 1.02, r * 1.02, 1, oilM, 32)), 'الزّيت');
  const oilDrops = []; for (let i = 0; i < 6; i++) oilDrops.push(named(put(bOil, ball(.045, oilM, 10), Math.cos(i * 2.3) * .16, 0, Math.sin(i * 2.3) * .16), 'قطرات الزّيت'));
  const cW = new THREE.Color(LIQ.water), cMn = new THREE.Color(0xb43f9b), cMilk = new THREE.Color(0xeeebe4), tc = new THREE.Color();
  return {
    update(dt, t) {
      const u = mod(t, T), fall = k => top + .5 - (top + .5 - k) * smooth(0, .9, u);
      salt.forEach((c, i) => { const y = Math.max(.04, fall(.04) - i * .02); const d = 1 - smooth(1.2, 4.5 + i * .4, u); c.position.y = y; c.scale.setScalar(Math.max(.001, d)); c.visible = d > .01; c.rotation.y = i + u * .3; });
      grain.position.y = Math.max(.05, fall(.05)); const g1 = 1 - smooth(1.5, 5, u); grain.scale.setScalar(Math.max(.001, g1)); grain.visible = g1 > .01;
      const mix = smooth(1, 6, u); plumeM.opacity = .75 * smooth(.9, 1.5, u) * (1 - smooth(4, 6, u)); plume.scale.setScalar(.4 + 1.4 * mix); plume.position.y = .1 + .2 * mix;
      bMn.setColor(tc.copy(cW).lerp(cMn, mix)); bMn.setOpacity(.78 + .12 * mix);
      const cloud = smooth(.9, 2, u) * (1 - smooth(4, 8.5, u)); bCa.setColor(tc.copy(cW).lerp(cMilk, cloud)); bCa.setOpacity(.78 + .17 * cloud);
      const sk = smooth(3.5, 8.5, u); sedi.scale.y = .002 + .07 * sk; sedi.position.y = sedi.scale.y / 2 + .01;
      caDust.forEach((d, i) => { d.visible = u > .4 && u < 8.6; d.position.y = Math.max(.05, u < 2 ? fall(.3 + i * .05) : lerp(.3 + i * .05, .05, smooth(3.5, 8, u))); });
      const ol = smooth(1, 5, u); layer.scale.y = .002 + .09 * ol; layer.position.y = top - layer.scale.y / 2 + .02 * ol;
      oilDrops.forEach((d, i) => { const k = smooth(.8 + i * .35, 3 + i * .35, u); d.visible = u > .6 && k < .99; d.position.y = u < 1 ? fall(.1) : lerp(.08 + i * .03, top - .04, k); });
      if (u > T - .4) { const f = 1 - smooth(T - .4, T, u); [bMn, bCa].forEach(b => b.setColor(tc.copy(b.liquid.material.color).lerp(cW, 1 - f))); }
    },
  };
}

/* ======================================================================== */
/* p111: the bottle of the solved example (100 mL HCl solution)              */
/* ======================================================================== */
function buildBottle(g, s) {
  const m = unit(g, s), b = named(new THREE.Group(), 'زجاجة محلول حمض كلور الماء'); m.add(b);
  const prof = [[.0, 0], [.25, 0], [.27, .03], [.275, .7], [.24, .8], [.15, .86], [.14, .93]].map(([x, y]) => new THREE.Vector2(x, y));
  b.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 40), glassMat()));
  const lq = [[.0, .01], [.25, .01], [.262, .035], [.265, .62], [0, .62]].map(([x, y]) => new THREE.Vector2(x, y));
  const lm = liquidMat(0xd5ebf2); lm.opacity = .7;
  named(b.add(new THREE.Mesh(new THREE.LatheGeometry(lq, 40), lm)) && b.children[1], 'محلول لحمض كلور الماء حجمه 100 mL');
  const cap = named(new THREE.Group(), 'السّدادة'); put(b, cap, 0, .93, 0);
  put(cap, cyl(.165, .165, .12, mat(0x1d1f22, { roughness: .5 }), 40), 0, .06, 0);
  put(cap, cyl(.15, .15, .01, mat(0x2b2e31, { roughness: .4 }), 40), 0, .125, 0);
  const lp = []; for (let i = 0; i < 15; i++) { const y = .1 + i * .036, w = i % 5 === 0 ? .085 : .06; lp.push(-.2, y, 0, -.2 + w, y, 0); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  const ticks = named(put(b, new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x1d1d1d })), 0, 0, .27), 'تدريجات الحجم');
  ticks.renderOrder = 3;
  return { update(dt, t) { b.rotation.y = .35 * Math.sin(t * .6); } };
}

/* ======================================================================== */
/* p118 / p126 / p154: conductivity circuit (supply, beaker, electrodes, lamp) */
/* ======================================================================== */
function buildRig(g, s, o) {
  const m = unit(g, s);
  const sup = named(new THREE.Group(), o.supply); put(m, sup, -.365, 0, 0);
  put(sup, rbox(.2, .25, .13, .025, mat(0xd3d7da, { roughness: .45, metalness: .3 })), 0, .125, 0);
  put(sup, rbox(.15, .06, .01, .006, mat(0x1d2124, { roughness: .4 })), 0, .19, .066);
  put(sup, textSprite('V', { size: 96, color: '#b9df6f' }), 0, .19, .08).scale.setScalar(.055);
  put(sup, cylZ(.035, .012, mat(0xf2f2f0, { roughness: .4 }), 24), -.035, .085, .066);
  put(sup, rbox(.012, .045, .01, .004, mat(0x2b2b2b)), -.035, .085, .075);
  put(sup, rbox(.04, .015, .01, .004, mat(0x9aa1a7)), .05, .085, .066);
  put(sup, cyl(.012, .014, .025, mat(0x1d1d1d)), -.07, .262, 0);
  put(sup, cyl(.012, .014, .025, mat(0xc8342b)), .07, .262, 0);
  const bk = beaker(m, -.01, 0, .325, .35, { level: o.solid ? .9 : .85, color: o.solid ? 0xf8f8f6 : 0xbfe0ef });
  named(bk, o.vessel); named(bk.liquid, o.sol); if (o.solid) bk.setOpacity(.97);
  const elM = mat(0x6d7378, { metalness: .5, roughness: .45 });
  named(put(m, rbox(.034, .35, .034, .01, elM), -.095, .25, 0), 'المسرى السّالب');
  named(put(m, rbox(.034, .35, .034, .01, elM), .08, .25, 0), 'المسرى الموجب');
  put(m, sign('−', .06, '#1d1d1d'), -.095, .39, .03);
  put(m, sign('+', .06, '#d8352a'), .08, .39, .03);
  const lamp = named(new THREE.Group(), 'مصباح'); put(m, lamp, .3, 0, 0);
  put(lamp, rbox(.13, .035, .1, .012, mat(0xe9ebec, { roughness: .5 })), 0, .018, 0);
  put(lamp, cyl(.035, .042, .05, mat(0xc9ced2, { metalness: .6, roughness: .3 })), 0, .06, 0);
  const bulbM = new THREE.MeshPhysicalMaterial({ color: 0xfff7e2, roughness: .1, transmission: .45, transparent: true, opacity: .78, emissive: 0xffc24a, emissiveIntensity: 0 });
  put(lamp, ball(.075, bulbM, 24), 0, .165, 0);
  put(lamp, cyl(.022, .03, .05, bulbM), 0, .1, 0);
  const filM = mat(0x8a6a3a, { emissive: 0xffa21a, emissiveIntensity: 0 });
  put(lamp, new THREE.Mesh(new THREE.TorusGeometry(.02, .003, 6, 16, PI), filM), 0, .15, 0);
  wire(m, [V(-.435, .27, 0), V(-.42, .4, 0), V(-.25, .52, 0), V(.12, .5, 0), V(.38, .36, 0), V(.36, .03, 0)], 0xc0392b);
  wire(m, [V(-.295, .27, 0), V(-.26, .36, 0), V(-.16, .46, 0), V(-.095, .425, 0)], 0x232323);
  wire(m, [V(.08, .425, 0), V(.13, .48, 0), V(.21, .4, 0), V(.24, .1, 0), V(.245, .03, 0)], 0xc0392b);
  const ions = [], mols = [], arrM = { p: mat(0xc0392b), n: mat(0x222222) };
  const X0 = -.125, X1 = .125, Y0 = .04, Y1 = .26, Z = .1, R = rng(o.seed || 7);
  const add = (sgn, color, name) => {
    const gI = ion(.022, color, sgn > 0 ? '+' : '−', name); m.add(gI);
    if (o.arrows) {
      const am = sgn > 0 ? arrM.p : arrM.n, dir = sgn > 0 ? -1 : 1;
      put(gI, cyl(.004, .004, .06, am, 6), dir * .055, 0, 0).rotation.z = PI / 2;
      put(gI, new THREE.Mesh(new THREE.ConeGeometry(.011, .025, 10), am), dir * .095, 0, 0).rotation.z = -dir * PI / 2;
    }
    ions.push({ g: gI, sgn, p: V(lerp(X0, X1, R()), lerp(Y0, Y1, R()), lerp(-Z, Z, R()) * .6), ph: R() * TAU });
  };
  for (let i = 0; i < o.n; i++) { add(1, o.cat[1], o.cat[0]); add(-1, o.an[1], o.an[0]); }
  for (let i = 0; i < (o.mol || 0); i++) {
    const mg = named(new THREE.Group(), o.molName);
    put(mg, ball(.021, mat(0x3a3d40, { roughness: .35 })), -.019, 0, 0); put(mg, ball(.021, mat(0xd8352a, { roughness: .35 })), .019, 0, 0);
    m.add(mg); mols.push({ g: mg, p: V(lerp(X0, X1, R()), lerp(Y0, Y1, R()), 0), ph: R() * TAU });
  }
  const v = .05;
  return {
    update(dt, t) {
      for (const i of ions) {
        i.p.x += -i.sgn * v * dt;   // cations (+) go to the negative electrode, anions (-) to the positive one
        if (i.sgn > 0 && i.p.x < X0) { i.p.x = X1; i.p.y = lerp(Y0, Y1, Math.random()); }
        if (i.sgn < 0 && i.p.x > X1) { i.p.x = X0; i.p.y = lerp(Y0, Y1, Math.random()); }
        i.g.position.set(i.p.x, i.p.y + .008 * Math.sin(t * 2.3 + i.ph), i.p.z + .01 * Math.cos(t * 1.7 + i.ph));
      }
      for (const q of mols) { q.g.position.set(q.p.x + .03 * Math.sin(t * .6 + q.ph), q.p.y + .02 * Math.cos(t * .8 + q.ph), .03 * Math.sin(t * .5 + q.ph * 2)); q.g.rotation.set(t * .5 + q.ph, t * .7, 0); }
      const k = o.bright * smooth(0, 1, t);
      bulbM.emissiveIntensity = 1.4 * k; filM.emissiveIntensity = 2 * k;
    },
  };
}
const acidRig = strong => (g, s) => buildRig(g, s, {
  supply: 'منبع للتّيّار المتواصل', vessel: 'وعاء فولتا', arrows: true, seed: strong ? 3 : 5,
  sol: strong ? 'محلول ممدّد لحمض كلور الماء: حمض قويّ' : 'محلول ممدّد لحمض الخلّ: حمض ضعيف',
  cat: ['أيون الهيدروجين H⁺', 0xd8352a], an: [strong ? 'أيون الكلور Cl⁻' : 'أيون الخلات CH₃COO⁻', 0x4a4f55],
  n: strong ? 3 : 1, mol: strong ? 0 : 2, molName: 'جزيء حمض الخلّ غير المتأيّن', bright: strong ? 1 : .3,
});
const baseRig = strong => (g, s) => buildRig(g, s, {
  supply: 'منبع تيّار متواصل', vessel: 'وعاء فولتا', arrows: true, seed: strong ? 11 : 13,
  sol: strong ? 'محلول هدروكسيد الصّوديوم: أساس قويّ' : 'محلول هدروكسيد الأمونيوم: أساس ضعيف',
  cat: [strong ? 'أيون الصّوديوم Na⁺' : 'أيون الأمونيوم NH₄⁺', 0xd8352a], an: ['أيون الهيدروكسيد OH⁻', 0x4a4f55],
  n: strong ? 3 : 1, mol: strong ? 0 : 2, molName: 'جزيء هدروكسيد الأمونيوم غير المتأيّن', bright: strong ? 1 : .3,
});
const saltRig = solid => (g, s) => buildRig(g, s, {
  supply: 'منبع تيّار متواصل', vessel: 'وعاء للتّحليل الكهربائيّ', arrows: false, seed: 17, solid,
  sol: solid ? 'ملح كلوريد الصّوديوم الصّلب: أيوناته مقيّدة في الشّبكة البلّوريّة' : 'محلول مائيّ لملح كلوريد الصّوديوم: أيوناته حرّة الحركة',
  cat: ['أيون الصّوديوم Na⁺', 0xe0474c], an: ['أيون الكلور Cl⁻', 0x8cc63f], n: solid ? 0 : 3, bright: solid ? 0 : 1,
});

/* ======================================================================== */
/* p119 / p127: a litmus strip dipped in 5 mL of acid / base                 */
/* ======================================================================== */
function buildDip(g, s, o) {
  const m = unit(g, s);
  const bk = beaker(m, -.01, 0, .4, .58, { level: .75, color: 0xc4e2ef }); named(bk, 'بيشر'); named(bk.liquid, o.sol);
  const st = litmus(m, 0, 0, surfaceY(bk), .42, .07, o.to, 0xf7cdb8, 1.5);
  return { update(dt, t) { st.update(mod(t, 7) / 7); } };
}

/* ======================================================================== */
/* p123: three acid solutions of equal concentration HX, HY, HZ              */
/* ======================================================================== */
function buildAcidBoxes(g, s) {
  const m = unit(g, s), R = rng(21);
  const W = .213, H = .262, D = .1, parts = [];
  const sets = [
    { x: -.323, name: 'HX', c: 0xd47fb5, mol: 6, ion: 2 },
    { x: -.002, name: 'HY', c: 0xd8352a, mol: 0, ion: 8 },
    { x: .319, name: 'HZ', c: 0xf2b21b, mol: 5, ion: 3 },
  ];
  const hM = mat(0xf4f4f1, { roughness: .35 });
  for (const st of sets) {
    const box = named(put(m, new THREE.Group(), st.x, 0, 0), `محلول الحمض ${st.name}`);
    const lm = liquidMat(0x9db8d6); lm.opacity = .55;
    put(box, new THREE.Mesh(new THREE.BoxGeometry(W, H, D), lm), 0, H / 2, 0);
    put(box, new THREE.Mesh(new THREE.BoxGeometry(W + .01, .008, D + .01), mat(0xf6f6f6)), 0, .004, 0);
    put(box, fx(st.name, .055, { bg: null }), 0, H + .04, 0);
    const aM = mat(st.c, { roughness: .35 });
    const add = (obj, r) => { box.add(obj); parts.push({ o: obj, p: V(lerp(-W / 2 + r, W / 2 - r, R()), lerp(r + .01, H - r, R()), lerp(-D / 2 + r, D / 2 - r, R())), v: V(R() - .5, R() - .5, R() - .5).multiplyScalar(.05), r, W, H, D }); };
    for (let i = 0; i < st.mol; i++) {
      const mg = named(new THREE.Group(), `جزيء ${st.name} غير متأيّن`);
      mg.add(ball(.02, aM)); put(mg, ball(.012, hM, 12), .022, .008, 0); add(mg, .03);
    }
    for (let i = 0; i < st.ion; i++) {
      const a = named(new THREE.Group(), 'أيون سالب'); a.add(ball(.02, aM)); a.add(sign('−', .032, '#1d1d1d')); add(a, .022);
      const h = named(new THREE.Group(), 'أيون الهيدروجين H⁺'); h.add(ball(.012, hM, 12)); h.add(sign('+', .026, '#1d1d1d')); add(h, .014);
    }
  }
  return {
    update(dt, t) {
      for (const q of parts) {
        q.v.x += (Math.random() - .5) * dt * .08; q.v.y += (Math.random() - .5) * dt * .08; q.v.z += (Math.random() - .5) * dt * .08; q.v.clampLength(0, .05);
        q.p.addScaledVector(q.v, dt);
        if (Math.abs(q.p.x) > q.W / 2 - q.r) { q.p.x = Math.sign(q.p.x) * (q.W / 2 - q.r); q.v.x *= -1; }
        if (Math.abs(q.p.z) > q.D / 2 - q.r) { q.p.z = Math.sign(q.p.z) * (q.D / 2 - q.r); q.v.z *= -1; }
        if (q.p.y < q.r + .01) { q.p.y = q.r + .01; q.v.y *= -1; } if (q.p.y > q.H - q.r) { q.p.y = q.H - q.r; q.v.y *= -1; }
        q.o.position.copy(q.p); q.o.rotation.y += dt * .6;
      }
    },
  };
}

/* ======================================================================== */
/* p133: CaO in a dish, and Ca(OH)2(aq) in a test tube (litmus turns blue)   */
/* ======================================================================== */
function buildCaO(g, s) {
  const m = unit(g, s);
  const dish = named(put(m, new THREE.Group(), -.272, 0, 0), 'أكسيد الكالسيوم CaO(s)');
  put(dish, cyl(.135, .135, .03, glassMat(), 40, true), 0, .015, 0);
  put(dish, cyl(.135, .135, .004, glassMat(), 40), 0, .002, 0);
  dish.add(heap(.11, .075, 0xf3efe6, 5, .95));
  put(m, fx([['CaO', 0], ['(s)', -1]], .05), -.272, .03, .17);
  const tt = tube(m, .256, 0, .055, .26, { level: .55, color: LIQ.water }); named(tt, 'أنبوب اختبار'); named(tt.liquid, 'هدروكسيد الكالسيوم Ca(OH)₂(aq)');
  put(m, fx([['Ca(OH)', 0], ['2(aq)', -1]], .05), .256, .03, .17);
  const surf = surfaceY(tt), grM = mat(0xf3efe6, { roughness: .9 }), grains = [];
  for (let i = 0; i < 5; i++) grains.push(named(put(m, new THREE.Mesh(new THREE.BoxGeometry(.012, .012, .012), grM), .256 + (i - 2) * .006), 'أكسيد الكالسيوم'));
  const st = litmus(m, .256, 0, surf, .2, .022, LIQ.baseLitmus, 0xf7cdb8, .55);
  const cW = new THREE.Color(LIQ.water), cM = new THREE.Color(0xf1efe9), tc = new THREE.Color(), T = 10;
  return {
    update(dt, t) {
      const u = mod(t, T);
      grains.forEach((gr, i) => { const k = smooth(.2 + i * .15, 1.4 + i * .15, u); gr.position.y = lerp(.42, surf - .05 - i * .01, k); gr.visible = u > .1 && u < 3; gr.scale.setScalar(1 - smooth(1.5, 3, u) + .001); });
      const milk = smooth(1.2, 3, u) * (1 - smooth(T - .5, T, u)); tt.setColor(tc.copy(cW).lerp(cM, milk)); tt.setOpacity(.78 + .15 * milk);
      st.update(clamp((u - 3) / 7, 0, 1));
    },
  };
}

/* ======================================================================== */
/* p134: NH3 and HCl tubes; white smoke of NH4Cl where the gases meet        */
/* ======================================================================== */
function buildSmokeTubes(g, s) {
  const m = unit(g, s);
  const D = .09, L = .37, Y = L + .02;
  const pair = (x, nameTop, nameBot) => {
    const lo = tube(m, x, 0, D, L, { level: 0 }); named(lo, nameBot);
    const up = tube(m, x, 0, D, L, { level: 0 }); named(up, nameTop); up.rotation.x = PI; up.position.y = 2 * Y - lo.position.y;
    named(put(m, cyl(D * .62, D * .62, .025, mat(0xd6ecf5, { roughness: .4 }), 24), x, Y, 0), 'موضع التقاء الأنبوبين');
  };
  pair(-.287, 'أنبوب يحتوي على غاز النّشادر NH₃(g)', 'أنبوب يحتوي على غاز كلور الهيدروجين HCl(g)');
  pair(.126, 'أنبوب غاز النّشادر', 'أنبوب غاز كلور الهيدروجين');
  put(m, fx([['NH', 0], ['3(g)', -1]], .06), -.36, .6, .06);
  put(m, fx([['HCl', 0], ['(g)', -1]], .06), -.2, .22, .06);
  put(m, fx([['NH', 0], ['4', -1], ['Cl', 0], ['(s)', -1]], .06), .13, .52, .08);
  // NH3 is lighter and diffuses faster, so the white smoke forms a little nearer the HCl end
  const N = 36, smoke = named(new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), basic(0xffffff, { opacity: .55 }), N), 'دخان أبيض من كلوريد الأمونيوم NH₄Cl');
  m.add(smoke); const R = rng(9), P = [], m4 = new THREE.Matrix4();
  for (let i = 0; i < N; i++) P.push({ x: (R() - .5) * D * .5, y: Y - .03 + (R() - .6) * .2, z: (R() - .5) * D * .5, r: .012 + R() * .016, d: R() });
  const T = 9;
  return {
    update(dt, t) {
      const u = mod(t, T), grow = smooth(.5, 4, u) * (1 - smooth(T - .6, T, u));
      P.forEach((p, i) => {
        const on = grow > p.d * .8 ? Math.min(1, (grow - p.d * .8) * 4) : 0, spread = .4 + .6 * grow;
        const sc = Math.max(.0001, p.r * on);
        m4.makeScale(sc, sc, sc).setPosition(.126 + p.x * spread + .004 * Math.sin(t + i), Y - .03 + (p.y - Y + .03) * spread + .006 * Math.sin(t * .7 + i), p.z * spread);
        smoke.setMatrixAt(i, m4);
      });
      smoke.instanceMatrix.needsUpdate = true;
    },
  };
}

/* ======================================================================== */
/* p135: decomposition of water in a voltameter: H2 : O2 = 2 : 1            */
/* ======================================================================== */
function buildElectrolysis(g, s) {
  const m = unit(g, s);
  const B0 = .08, BH = .22;
  const stand = named(new THREE.Group(), 'حامل'); m.add(stand);
  for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .5; put(stand, cyl(.008, .008, B0, mat(0x8e959b, { metalness: .6, roughness: .35 }), 8), Math.cos(a) * .2, B0 / 2, Math.sin(a) * .2); }
  const bas = beaker(m, -.01, -.03, .46, BH, { level: .82, color: LIQ.water, spout: false, graduated: false }); bas.position.y = B0;
  named(bas, 'وعاء فولتا'); named(bas.liquid, 'ماء مقطّر مع قطرات من محلول حمضيّ');
  bas.traverse(o => { if (o.isMesh && o.material.transmission) o.material.color.set(0x9fdde0); });
  const wTop = surfaceY(bas), tubeM = new THREE.MeshPhysicalMaterial({ color: 0xf08a5d, roughness: .15, transmission: .4, transparent: true, opacity: .42, depthWrite: false });
  const Y0 = .12, Y1 = .45, TR = .045, xs = [-.084, .061];
  const waterM = liquidMat(LIQ.water), cols = [], bubbles = [], bubM = basic(0xffffff, { opacity: .85 });
  xs.forEach((x, k) => {
    const tg = named(put(m, new THREE.Group(), x, 0, -.03), k === 0 ? 'غاز الهيدروجين H₂' : 'غاز الأكسجين O₂');
    put(tg, cyl(TR, TR, Y1 - Y0, tubeM, 24, true), 0, (Y0 + Y1) / 2, 0);
    put(tg, new THREE.Mesh(new THREE.SphereGeometry(TR, 24, 8, 0, TAU, 0, PI / 2), tubeM), 0, Y1, 0);
    const col = named(put(tg, cyl(TR * .9, TR * .9, 1, waterM, 20), 0, 0, 0), 'ماء'); cols.push(col);
    named(put(m, cyl(.009, .009, .2, mat(0xe9c04a, { metalness: .6, roughness: .3 }), 10), x, .1, -.03), k === 0 ? 'القطب السّالب' : 'القطب الموجب');
    const bs = []; for (let i = 0; i < 7; i++) bs.push(put(tg, ball(.007, bubM, 8))); bubbles.push(bs);
  });
  put(m, fx([['H', 0], ['2', -1]], .06), xs[0] - .04, Y1 + .1, -.03);
  put(m, fx([['O', 0], ['2', -1]], .06), xs[1] + .04, Y1 + .1, -.03);
  const bat = named(new THREE.Group(), 'بطارية'); put(m, bat, 0, 0, .36);
  put(bat, rbox(.3, .12, .15, .02, mat(0x3d7f9f, { roughness: .5 })), 0, .06, 0);
  put(bat, cyl(.016, .016, .02, mat(0xe7c14a, { metalness: .5, roughness: .3 })), -.07, .13, 0);
  put(bat, cyl(.016, .016, .02, mat(0xe7c14a, { metalness: .5, roughness: .3 })), .07, .13, 0);
  put(bat, sign('−', .06), -.07, .08, .08); put(bat, sign('+', .06), .07, .08, .08);
  wire(m, [V(xs[0], .005, -.03), V(xs[0] - .02, .01, .12), V(-.07, .05, .3), V(-.07, .14, .36)], 0xd2452f);
  wire(m, [V(xs[1], .005, -.03), V(xs[1] + .02, .01, .12), V(.07, .05, .3), V(.07, .14, .36)], 0x2f9fd8);
  const T = 12;
  return {
    update(dt, t) {
      const u = mod(t, T), f = smooth(.5, T - 1.5, u) * (1 - smooth(T - .6, T, u));
      const gas = [.2 * f, .1 * f];                       // hydrogen volume = 2 x oxygen volume
      cols.forEach((c, k) => { const top = Y1 - gas[k]; c.scale.y = top - Y0; c.position.y = (top + Y0) / 2; });
      bubbles.forEach((bs, k) => {
        const top = Y1 - gas[k], n = k === 0 ? 7 : 4;
        bs.forEach((b, i) => { const q = mod(t * (k === 0 ? .9 : .6) + i / n, 1); b.visible = i < n && u < T - .6; b.position.set(.01 * Math.sin(i * 3 + t), lerp(.2, top, q), .01 * Math.cos(i * 5)); });
      });
    },
  };
}

/* ======================================================================== */
/* p138: iron nail in blue copper sulfate: red copper plates out, solution turns green */
/* ======================================================================== */
function buildNail(g, s) {
  const m = unit(g, s), D = .153, H = .663, steel = mat(0x9ea4aa, { metalness: .85, roughness: .3 });
  const nail = (x, name) => {
    const a = V(x - .022, .035, 0), b = V(x + .03, .56, 0), n = named(new THREE.Group(), name); m.add(n);
    rod(n, a, b, .009, steel, 10);
    const hd = put(n, cyl(.024, .024, .01, steel, 20), b.x, b.y, 0); hd.quaternion.setFromUnitVectors(V(0, 1, 0), V().subVectors(b, a).normalize());
    const tip = put(n, new THREE.Mesh(new THREE.ConeGeometry(.009, .03, 10), steel), a.x - .0015, a.y - .014, 0); tip.quaternion.setFromUnitVectors(V(0, -1, 0), V().subVectors(a, b).normalize());
    return { a, b };
  };
  const t1 = tube(m, -.289, 0, D, H, { level: .41, color: LIQ.cuso4 }); named(t1, 'أنبوب اختبار'); named(t1.liquid, 'محلول مائيّ لكبريتات النّحاس ذو اللّون الأزرق');
  nail(-.289, 'مسمار الحديد');
  const t2 = tube(m, .303, 0, D, H, { level: .41, color: LIQ.cuso4 }); named(t2, 'أنبوب اختبار'); named(t2.liquid, 'المحلول: أيونات النّحاس Cu²⁺ الزّرقاء تحلّ محلّها أيونات الحديد Fe²⁺ الخضراء');
  const { a, b } = nail(.303, 'مسمار الحديد');
  const surf = surfaceY(t2), N = 46, cu = named(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat(0xa4532c, { roughness: .7, flatShading: true }), N), 'طبقة حمراء من النّحاس');
  m.add(cu); const R = rng(4), P = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = V(), dir = V().subVectors(b, a).normalize();
  for (let i = 0; i < N; i++) {
    const y = lerp(a.y + .01, surf - .01, R()), k = (y - a.y) / (b.y - a.y), ang = R() * TAU;
    P.push({ p: V(lerp(a.x, b.x, k) + Math.cos(ang) * .009, y, Math.sin(ang) * .009), r: .006 + R() * .006, d: R(), rot: [R() * 6, R() * 6, R() * 6] });
  }
  const cB = new THREE.Color(LIQ.cuso4), cG = new THREE.Color(0x8fcca0), tc = new THREE.Color(), T = 10; void dir;
  return {
    update(dt, t) {
      const u = mod(t, T), k = smooth(.5, 7, u) * (1 - smooth(T - .5, T, u));
      t2.setColor(tc.copy(cB).lerp(cG, k));
      P.forEach((p, i) => { const s1 = Math.max(.0001, p.r * clamp((k - p.d * .6) * 3, 0, 1)); q.setFromEuler(e.set(...p.rot)); m4.compose(p.p, q, sc.set(s1, s1, s1)); cu.setMatrixAt(i, m4); });
      cu.instanceMatrix.needsUpdate = true;
    },
  };
}

/* ======================================================================== */
/* p139: a piece of zinc in hydrochloric acid releases hydrogen bubbles      */
/* ======================================================================== */
function buildZinc(g, s) {
  const m = unit(g, s), D = .166, H = .67;
  const tt = tube(m, -.003, 0, D, H, { level: .47, color: 0xe4eef2 }); named(tt, 'أنبوب اختبار'); named(tt.liquid, 'محلول حمض كلور الماء');
  const surf = surfaceY(tt), Rh = .045, y0 = .05, y1 = .34, turns = 3.2, n = 140, hw = .016;
  const pos = [], idx = [];
  for (let i = 0; i <= n; i++) { const k = i / n, a = k * turns * TAU, y = lerp(y0, y1, k); const x = Math.cos(a) * Rh - .003, z = Math.sin(a) * Rh; pos.push(x, y - hw, z, x, y + hw, z); if (i < n) { const j = i * 2; idx.push(j, j + 2, j + 1, j + 1, j + 2, j + 3); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  named(m.add(new THREE.Mesh(geo, mat(0x8b9198, { metalness: .7, roughness: .35, side: THREE.DoubleSide }))) && m.children[m.children.length - 1], 'قطعة من الزّنك');
  const N = 22, bub = named(new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), basic(0xffffff, { opacity: .8 }), N), 'فقاعات غاز الهيدروجين');
  m.add(bub); const R = rng(12), P = [], m4 = new THREE.Matrix4();
  const spawn = p => { const k = Math.random(), a = k * turns * TAU; p.x = Math.cos(a) * Rh - .003; p.z = Math.sin(a) * Rh; p.y = lerp(y0, Math.min(y1, surf - .02), k); p.v = .06 + Math.random() * .08; };
  for (let i = 0; i < N; i++) { const p = { r: .004 + R() * .004 }; spawn(p); p.y = lerp(y0, surf, R()); P.push(p); }
  return {
    update(dt, t) {
      P.forEach((p, i) => { p.y += p.v * dt; p.x *= 1 - dt * .3; if (p.y > surf - .005) spawn(p); m4.makeScale(p.r, p.r, p.r).setPosition(p.x, p.y, p.z); bub.setMatrixAt(i, m4); });
      bub.instanceMatrix.needsUpdate = true;
    },
  };
}

/* ======================================================================== */
/* Pouring one solution into another with a precipitate (p140, p144, p153)  */
/* ======================================================================== */
/** target beaker at x; a hand tilts a source beaker over it; a cloud of precipitate forms and settles. */
function pourScene(m, o) {
  const tgt = beaker(m, o.x, 0, o.d, o.h, { level: o.level, color: 0xd3e9f2 }); named(tgt, o.tgtName); named(tgt.liquid, o.tgtSol);
  const piv = put(m, new THREE.Group(), o.x + o.d * .22, o.h + o.lift, 0);
  const src = beaker(piv, o.sd / 2, 0, o.sd, o.sh, { level: .45, color: 0xd3e9f2 }); src.position.y = -o.sh; named(src, o.srcName); named(src.liquid, o.srcSol);
  put(piv, hand(o.skin, o.handSc), o.sd * .95, -o.sh * .45, 0).rotation.z = -.4;
  const lip = piv.position, surf = surfaceY(tgt);
  const stream = put(m, cyl(.006, .006, 1, basic(0xe6f2f7, { opacity: .75 }), 8), lip.x, 0, 0);
  const pM = basic(o.ppt, { opacity: 0 }), cloud = [], R = rng(o.seed || 2), inner = .28, top = tgt.top();
  for (let i = 0; i < 8; i++) cloud.push(put(tgt, ball(.09 + R() * .05, pM, 10), (R() - .5) * inner, top * (.35 + R() * .55), (R() - .5) * inner));
  const home = cloud.map(c => c.position.clone());
  const layerM = mat(o.ppt, { roughness: .9 }), layer = named(put(tgt, cyl(.31, .31, 1, layerM, 32)), o.pptName);
  cloud.forEach(c => named(c, o.pptName));
  return {
    update(u, T) {                       // u: seconds into the cycle of length T
      const tilt = smooth(0, 1, u) * (1 - smooth(3.5, 4.5, u));
      piv.rotation.z = lerp(1.05, 1.95, tilt);
      src.setLevel(.45 * (1 - .6 * smooth(1, 3.5, u)) * (1 - smooth(T - .4, T, u)) + .27 * smooth(T - .4, T, u));
      const on = u > 1 && u < 3.6; stream.visible = on; stream.scale.y = Math.max(.001, lip.y - surf); stream.position.y = (lip.y + surf) / 2;
      const form = smooth(1.2, 3.4, u), settle = smooth(4.2, T - 1.2, u), gone = smooth(T - .6, T, u);
      pM.opacity = .7 * form * (1 - settle);
      cloud.forEach((c, i) => { c.position.y = lerp(home[i].y, .06, settle); c.scale.setScalar(.6 + .5 * form - .5 * settle + .001); });
      layer.scale.y = .002 + .06 * settle * (1 - gone); layer.position.y = layer.scale.y / 2 + .01;
    },
  };
}

/* p140: AgNO3 and NaCl solutions; NaCl poured into AgNO3 gives a white AgCl precipitate */
function buildAgCl(g, s) {
  const m = unit(g, s);
  const b1 = beaker(m, -.382, 0, .199, .224, { level: .55, color: 0xd3e9f2 }); named(b1, 'محلول نترات الفضّة AgNO₃'); named(b1.liquid, 'محلول نترات الفضّة AgNO₃');
  const b2 = beaker(m, -.124, 0, .199, .224, { level: .55, color: 0xd3e9f2 }); named(b2, 'محلول كلوريد الصّوديوم NaCl'); named(b2.liquid, 'محلول كلوريد الصّوديوم NaCl');
  put(m, fx([['AgNO', 0], ['3', -1]], .05), -.382, .03, .14); put(m, fx('NaCl', .05), -.124, .03, .14);
  const p = pourScene(m, { x: .2, d: .16, h: .19, level: .5, lift: .07, sd: .13, sh: .15, skin: 0xf3a63c, handSc: 1, ppt: 0xf6f6f2,
    tgtName: 'محلول نترات الفضّة', tgtSol: 'محلول نترات الفضّة', srcName: 'محلول كلوريد الصّوديوم', srcSol: 'محلول كلوريد الصّوديوم', pptName: 'راسب أبيض من كلوريد الفضّة AgCl' });
  return { update(dt, t) { p.update(mod(t, 9), 9); } };
}

/* p153: the same, then filtering the cloudy mixture: AgCl stays on the paper, NaNO3 solution passes */
function buildFilter(g, s) {
  const m = unit(g, s);
  const b1 = beaker(m, -.42, 0, .105, .11, { level: .55, color: 0xd3e9f2 }); named(b1, 'محلول ملح نترات الفضّة AgNO₃'); named(b1.liquid, 'محلول ملح نترات الفضّة AgNO₃');
  const b2 = beaker(m, -.27, 0, .105, .11, { level: .55, color: 0xd3e9f2 }); named(b2, 'محلول ملح كلوريد الصّوديوم NaCl'); named(b2.liquid, 'محلول ملح كلوريد الصّوديوم NaCl');
  put(m, fx([['AgNO', 0], ['3', -1]], .04), -.42, .02, .09); put(m, fx('NaCl', .04), -.27, .02, .09);
  const p = pourScene(m, { x: .0, d: .095, h: .11, level: .5, lift: .05, sd: .085, sh: .1, skin: 0xf3a63c, handSc: .7, ppt: 0xf6f6f2,
    tgtName: 'محلول ملح نترات الفضّة', tgtSol: 'محلول ملح نترات الفضّة', srcName: 'محلول ملح كلوريد الصّوديوم', srcSol: 'محلول ملح كلوريد الصّوديوم', pptName: 'راسب أبيض من ملح كلوريد الفضّة' });
  // filtration
  const X = .33, met = mat(0x5d6368, { metalness: .6, roughness: .35 });
  const st = named(new THREE.Group(), 'حامل'); m.add(st);
  put(st, rbox(.14, .012, .08, .004, met), X - .03, .006, -.05);
  put(st, cyl(.006, .006, .3, met, 8), X - .08, .15, -.05);
  put(st, rbox(.09, .01, .012, .004, mat(0xb58a3a, { metalness: .6, roughness: .35 })), X - .035, .2, -.05);
  put(st, new THREE.Mesh(new THREE.TorusGeometry(.04, .005, 6, 24), met), X + .01, .2, -.03).rotation.x = PI / 2;
  const fun = named(put(m, new THREE.Group(), X + .01, 0, -.03), 'قمع'); const gm = glassMat();
  put(fun, new THREE.Mesh(new THREE.CylinderGeometry(.045, .006, .07, 24, 1, true), gm), 0, .195, 0);
  put(fun, cyl(.005, .005, .06, gm, 8), 0, .13, 0);
  const paper = named(put(fun, new THREE.Mesh(new THREE.CylinderGeometry(.04, .004, .062, 20, 1, true), mat(0xffffff, { roughness: .95, side: THREE.DoubleSide })), 0, .2, 0), 'ورقة ترشيح');
  const caked = named(put(fun, new THREE.Mesh(new THREE.ConeGeometry(.03, .04, 16), mat(0xf2f2ee, { roughness: .95 })), 0, .186, 0), 'راسب كلوريد الفضّة على ورقة التّرشيح');
  caked.rotation.x = PI; void paper;
  const rec = beaker(m, X + .01, -.03, .08, .085, { level: .05, color: 0xdcedf4 }); named(rec, 'بيشر'); named(rec.liquid, 'محلول نترات الصّوديوم الذّوّابة (الرّشاحة)');
  const pp = put(m, new THREE.Group(), X + .045, .29, -.03);
  const sb = beaker(pp, .035, 0, .07, .08, { level: .4, color: 0xeeeeea }); sb.position.y = -.08; named(sb, 'المحلول العكر'); named(sb.liquid, 'المحلول العكر');
  put(pp, hand(0xf3a63c, .55), .07, -.04, 0).rotation.z = -.4; pp.rotation.z = 1.6;
  const dropM = basic(0xdcedf4, { opacity: .85 }), drops = [0, 1, 2].map(() => put(m, ball(.005, dropM, 8), X + .01, .1, -.03));
  return {
    update(dt, t) {
      p.update(mod(t, 9), 9);
      const u = mod(t, 9), f = smooth(.5, 7.5, u) * (1 - smooth(8.5, 9, u));
      pp.rotation.z = lerp(1.2, 1.75, smooth(0, .6, u) * (1 - smooth(5, 6, u)));
      caked.scale.set(.2 + .8 * f, .2 + .8 * f, .2 + .8 * f); caked.visible = f > .02;
      rec.setLevel(.05 + .5 * f);
      drops.forEach((d, i) => { const k = mod(t * 1.2 + i / 3, 1); d.visible = u > .8 && u < 7.8; d.position.y = lerp(.1, surfaceY(rec), k); });
    },
  };
}

/* ======================================================================== */
/* p143: a copper wire in silver nitrate: silver plates out, the solution turns blue (Cu2+) */
/* ======================================================================== */
function buildCuAg(g, s) {
  const m = unit(g, s), D = .124, H = .54, cuM = mat(0xc9783f, { metalness: .9, roughness: .3 });
  const coil = x => {
    const pts = []; for (let i = 0; i <= 80; i++) { const k = i / 80, a = k * 5 * TAU; pts.push(V(x + Math.cos(a) * .03, lerp(.04, .62, k), Math.sin(a) * .03)); }
    return named(put(m, new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, .0045, 6, false), cuM)), 'شريط من النّحاس Cu');
  };
  const t1 = tube(m, -.307, 0, D, H, { level: .62, color: 0xe3ecef }); named(t1, 'أنبوب اختبار'); named(t1.liquid, 'محلول نترات الفضّة: أيونات Ag⁺ و NO₃⁻ (مواد متفاعلة)');
  coil(-.307);
  const t2 = tube(m, .386, 0, D, H, { level: .62, color: 0xe3ecef }); named(t2, 'أنبوب اختبار'); named(t2.liquid, 'المحلول: أيونات Cu²⁺ و NO₃⁻ (مواد ناتجة)');
  coil(.386);
  const surf = surfaceY(t2), N = 70, ag = named(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat(0x7f9ea0, { metalness: .6, roughness: .45, flatShading: true }), N), 'الفضّة Ag');
  m.add(ag); const R = rng(31), P = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = V();
  for (let i = 0; i < N; i++) { const k = R(), a = k * 5 * TAU, y = lerp(.04, .62, k); if (y > surf - .01) { i--; continue; } P.push({ p: V(.386 + Math.cos(a) * .03 + (R() - .5) * .01, y + (R() - .5) * .01, Math.sin(a) * .03 + (R() - .5) * .01), r: .006 + R() * .006, d: R(), rot: [R() * 6, R() * 6, R() * 6] }); }
  const c0 = new THREE.Color(0xe3ecef), c1 = new THREE.Color(0x4aa3dc), tc = new THREE.Color(), T = 11;
  return {
    update(dt, t) {
      const u = mod(t, T), k = smooth(.5, 8, u) * (1 - smooth(T - .5, T, u));
      t2.setColor(tc.copy(c0).lerp(c1, k)); t2.setOpacity(.6 + .25 * k);
      P.forEach((p, i) => { const s1 = Math.max(.0001, p.r * clamp((k - p.d * .7) * 3, 0, 1)); q.setFromEuler(e.set(...p.rot)); m4.compose(p.p, q, sc.set(s1, s1, s1)); ag.setMatrixAt(i, m4); });
      ag.instanceMatrix.needsUpdate = true;
    },
  };
}

/* ======================================================================== */
/* p144: Pb(NO3)2 + KI: yellow PbI2 precipitate, and its layered crystal     */
/* ======================================================================== */
function buildPbI2(g, s) {
  const m = unit(g, s);
  const p = pourScene(m, { x: -.258, d: .123, h: .159, level: .5, lift: .07, sd: .11, sh: .13, skin: 0xf3a63c, handSc: .9, ppt: 0xf2c21b, seed: 6,
    tgtName: 'مواد متفاعلة', tgtSol: 'محلول يحوي أيونات Pb²⁺ و NO₃⁻', srcName: 'مواد متفاعلة', srcSol: 'محلول يحوي أيونات K⁺ و I⁻', pptName: 'PbI₂(s)' });
  const big = beaker(m, .246, 0, .314, .234, { level: .72, color: 0xd3e9f2 }); named(big, 'مواد ناتجة'); named(big.liquid, 'محلول يحوي أيونات K⁺ و NO₃⁻');
  named(put(big, cyl(.31, .31, .12, mat(0xf2c21b, { roughness: .9 }), 32), 0, .07, 0), 'الرّاسب PbI₂(s)');
  // layered crystal of PbI2 (I- blue, Pb2+ yellow), slowly turning
  const cr = named(put(m, new THREE.Group(), .41, .34, 0), 'PbI₂(s)');
  const sp = .026, iP = [], pP = [];
  for (let L = 0; L < 2; L++) for (let r = 0; r < 3; r++) {
    const y = L * .085 + r * .026 - .05;
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) (r === 1 ? pP : iP).push(V((a - 1.5) * sp + (r === 1 ? sp / 2 : 0), y, (b - 1.5) * sp + (r === 1 ? sp / 2 : 0)));
  }
  const pb = pP.filter(v => Math.abs(v.x) < .04 && Math.abs(v.z) < .04);
  const mk = (P, r, c, name) => { const im = named(new THREE.InstancedMesh(new THREE.SphereGeometry(r, 12, 8), mat(c, { roughness: .35 }), P.length), name); const m4 = new THREE.Matrix4(); P.forEach((v, i) => im.setMatrixAt(i, m4.makeTranslation(v.x, v.y, v.z))); cr.add(im); };
  mk(iP, .016, 0x1f5f9e, 'أيون I⁻'); mk(pb, .011, 0xf2c21b, 'أيون Pb²⁺');
  return { update(dt, t) { p.update(mod(t, 9), 9); cr.rotation.y = t * .3; } };
}

/* ======================================================================== */
/* p147: litmus in NaOH (blue), in HCl (red), and in the NaCl formed (unchanged violet) */
/* ======================================================================== */
function buildThreeLitmus(g, s) {
  const m = unit(g, s), D = .104, H = .141;
  const set = [[-.321, 'محلول هدروكسيد الصّوديوم', LIQ.baseLitmus], [.005, 'محلول حمض كلور الماء', LIQ.acidLitmus], [.32, 'محلول كلوريد الصّوديوم الناتج: لا يتغيّر لون عبّاد الشّمس', LIQ.neutralLitmus]];
  const strips = set.map(([x, name, to], i) => {
    const b = beaker(m, x, 0, D, H, { level: .7, color: 0xc9e3ef }); named(b, 'بيشر'); named(b.liquid, name);
    return { st: litmus(m, x, 0, surfaceY(b), .13, .022, to, 0xf6b38a, .55), d: i * .35 };
  });
  return { update(dt, t) { strips.forEach(q => q.st.update(mod(t / 8 - q.d / 8, 1))); } };
}

/* ======================================================================== */
/* p150: salt colours: BaSO4 white, CuSO4 blue, FeSO4 green                  */
/* ======================================================================== */
function buildSaltColours(g, s) {
  const m = unit(g, s), dishes = [];
  [[-.352, 0xf4f4f2, 'ملح كبريتات الباريوم BaSO₄'], [-.001, 0x2b9ee0, 'ملح كبريتات النّحاس CuSO₄'], [.343, 0x3e9c7c, 'ملح كبريتات الحديد II FeSO₄']].forEach(([x, c, name], i) => {
    const d = put(m, new THREE.Group(), x, 0, 0); dishes.push(d);
    const R = .26, th = .5; const wg = new THREE.SphereGeometry(R, 40, 8, 0, TAU, PI - th, th);
    named(put(d, new THREE.Mesh(wg, glassMat()), 0, R + .002, 0), 'زجاجة ساعة');
    named(put(d, heap(.095, .07, c, 40 + i, .3)), name).position.y = .03;
  });
  return { update(dt, t) { dishes.forEach((d, i) => { d.rotation.y = t * .25 + i; }); } };
}

/* ======================================================================== */
/* Sodium chloride crystal and its ions (p151, p152)                         */
/* ======================================================================== */
const NA_C = 0xe0474c, CL_C = 0x8cc63f;
/** NaCl lattice n x n x n (spacing a): two instanced meshes; returns { g, sites:[{p, na, im, i}], show(i, k) } */
function lattice(n, a, rNa, rCl) {
  const g = new THREE.Group(), sites = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) sites.push({ p: V((i - (n - 1) / 2) * a, (j - (n - 1) / 2) * a, (k - (n - 1) / 2) * a), na: (i + j + k) % 2 === 1 });
  const nNa = sites.filter(q => q.na).length;
  const imNa = named(new THREE.InstancedMesh(new THREE.SphereGeometry(rNa, 14, 10), mat(NA_C, { roughness: .35 }), nNa), 'أيون الصّوديوم Na⁺');
  const imCl = named(new THREE.InstancedMesh(new THREE.SphereGeometry(rCl, 14, 10), mat(CL_C, { roughness: .35 }), sites.length - nNa), 'أيون الكلور Cl⁻');
  g.add(imNa, imCl); let a1 = 0, a2 = 0; const m4 = new THREE.Matrix4();
  sites.forEach(q => { q.im = q.na ? imNa : imCl; q.i = q.na ? a1++ : a2++; q.im.setMatrixAt(q.i, m4.makeTranslation(q.p.x, q.p.y, q.p.z)); });
  return { g, sites, show(q, k) { const s1 = Math.max(.0001, k); m4.makeScale(s1, s1, s1).setPosition(q.p); q.im.setMatrixAt(q.i, m4); q.im.instanceMatrix.needsUpdate = true; } };
}
/** salt shaker; returns group, with its holes at local (0, top, 0) */
function shaker(h) {
  const g = named(new THREE.Group(), 'ملح الطّعام (كلوريد الصّوديوم)');
  put(g, cyl(h * .3, h * .33, h * .75, glassMat(), 24), 0, h * .375, 0);
  put(g, cyl(h * .27, h * .3, h * .45, mat(0xf5f5f2, { roughness: .9 }), 20), 0, h * .23, 0);
  put(g, new THREE.Mesh(new THREE.SphereGeometry(h * .31, 24, 10, 0, TAU, 0, PI / 2), mat(0xb9c0c6, { metalness: .85, roughness: .3 })), 0, h * .75, 0);
  return g;
}
/** magnifier circle (callout), facing +z, with a red rim */
function lens(R) {
  const g = named(new THREE.Group(), 'صورة مكبّرة');
  const disc = cylZ(R, .006, basic(0xaee0f5, { opacity: .85, side: THREE.DoubleSide }), 40); g.add(disc);
  g.add(new THREE.Mesh(new THREE.TorusGeometry(R, .005, 6, 48), mat(0xd8352a, { roughness: .4 })));
  return g;
}

/* p151 (top): table salt, magnified crystals, the ionic lattice, a beaker of distilled water */
function buildSaltLattice(g, s) {
  const m = unit(g, s);
  const bk = beaker(m, -.372, 0, .153, .172, { level: .72, color: 0xc9e3ef }); named(bk, 'بيشر'); named(bk.liquid, 'ماء مقطّر');
  const L = lattice(3, .048, .016, .024); named(L.g, 'الشّبكة البلّوريّة لكلوريد الصّوديوم: أيونات Na⁺ و Cl⁻'); put(m, L.g, -.149, .09, 0);
  const ln = put(m, lens(.09), .109, .11, 0); named(ln, 'بلّورات ملح الطّعام مكبّرة');
  const cubeM = mat(0xf4f6f7, { roughness: .25 }), cubes = [];
  for (let i = 0; i < 6; i++) cubes.push(named(put(ln, new THREE.Mesh(new THREE.BoxGeometry(.032, .032, .032), cubeM), Math.cos(i * 1.1) * .045, Math.sin(i * 1.9) * .035, .03), 'بلّورة ملح'));
  const sh = put(m, shaker(.18), .348, 0, 0); sh.rotation.z = .15;
  const red = mat(0xd8352a, { roughness: .4 });
  [[V(.3, .2, .02), V(.2, .14, .02)], [V(.02, .11, .02), V(-.06, .1, .02)]].forEach(([a, b]) => {
    rod(m, a, b, .004, red, 6);
    const c = put(m, new THREE.Mesh(new THREE.ConeGeometry(.012, .025, 10), red), b.x, b.y, b.z); c.quaternion.setFromUnitVectors(V(0, 1, 0), V().subVectors(b, a).normalize());
  });
  return { update(dt, t) { L.g.rotation.y = t * .35; cubes.forEach((c, i) => { c.rotation.set(t * .3 + i, t * .4 + i * 2, 0); }); } };
}

/* p151 (bottom): water molecules pull Na+ and Cl- out of the crystal; O faces Na+, H faces Cl- */
function buildDissolve(g, s) {
  const m = unit(g, s);
  const bk = beaker(m, -.363, .12, .194, .278, { level: .75, color: 0xc4e2ef }); named(bk, 'بيشر'); named(bk.liquid, 'محلول كلوريد الصّوديوم');
  const C = V(-.09, .2, 0), A = .085, L = lattice(4, A, .03, .043); put(m, L.g, C.x, C.y, C.z);
  named(L.g, 'بلّورة كلوريد الصّوديوم');
  const rO = .024, rH = .014, oM = mat(0xf5a623, { roughness: .35 }), hM = mat(0x2bb5b8, { roughness: .35 });
  // six surface ions on the +x face leave one by one
  const face = L.sites.filter(q => q.p.x > A).sort((a, b) => b.p.y - a.p.y || a.p.z - b.p.z);
  const pick = [face[0], face[1], face[6], face[9], face[13], face[14]];
  const R = rng(41), targets = [V(.36, .4, .05), V(.42, .12, -.02), V(.22, .48, -.05), V(.3, .25, .08), V(.44, .3, -.06), V(.25, .06, .04)];
  const free = pick.map((q, i) => {
    const gI = q.na ? ion(.03, NA_C, '+', 'أيون الصّوديوم Na⁺ محاط بجزيئات الماء') : ion(.043, CL_C, '−', 'أيون الكلور Cl⁻ محاط بجزيئات الماء', '#1d1d1d');
    gI.visible = false; m.add(gI);
    const from = V().addVectors(q.p, C);
    const dirs = [V(1, 1, 1), V(1, -1, -1), V(-1, 1, -1), V(-1, -1, 1)].map(v => v.normalize());
    return { q, g: gI, from, to: targets[i], t0: 1 + i * 1.7, dirs, rI: q.na ? .03 : .043 };
  });
  const NW = free.length * 4 + 10, imO = named(new THREE.InstancedMesh(new THREE.SphereGeometry(rO, 12, 8), oM, NW), 'جزيء ماء');
  const imH = named(new THREE.InstancedMesh(new THREE.SphereGeometry(rH, 10, 6), hM, NW * 2), 'جزيء ماء'); m.add(imO, imH);
  const wat = []; for (let i = 0; i < NW; i++) wat.push({ home: V(lerp(.08, .48, R()), lerp(.03, .52, R()), lerp(-.12, .12, R())), ph: R() * TAU, h1: V(R() - .5, R() - .5, R() - .5).normalize(), h2: V() });
  wat.forEach(w => { const u = V(R() - .5, R() - .5, R() - .5).cross(w.h1).normalize(); w.h2.copy(w.h1).multiplyScalar(-.25).addScaledVector(u, .97).normalize(); });
  const m4 = new THREE.Matrix4(), P = V(), O = V(), H1 = V(), H2 = V(), d = V(), u1 = V(), tmp = V(), T = 14;
  const setW = (j, o, h1, h2, sc) => { m4.makeScale(sc, sc, sc).setPosition(o); imO.setMatrixAt(j, m4); m4.makeScale(sc, sc, sc).setPosition(h1); imH.setMatrixAt(2 * j, m4); m4.makeScale(sc, sc, sc).setPosition(h2); imH.setMatrixAt(2 * j + 1, m4); };
  return {
    update(dt, t) {
      const u = mod(t, T), fade = 1 - smooth(T - 1, T - .2, u);
      free.forEach((f, i) => {
        const k = smooth(f.t0, f.t0 + 2.2, u), out = u > f.t0;
        L.show(f.q, out ? 0 : 1);
        f.g.visible = out && fade > .01; f.g.scale.setScalar(Math.max(.001, fade));
        P.lerpVectors(f.from, f.to, k); P.y += .01 * Math.sin(t * 1.3 + i) * k; f.g.position.copy(P);
        f.dirs.forEach((dv, n) => {
          const j = i * 4 + n, w = wat[j];
          tmp.copy(w.home); tmp.y += .015 * Math.sin(t + w.ph);
          d.copy(dv); u1.crossVectors(d, Math.abs(d.z) < .9 ? V(0, 0, 1) : V(0, 1, 0)).normalize();
          if (f.q.na) {   // oxygen (partly negative) towards Na+
            O.copy(P).addScaledVector(d, f.rI + rO + .004);
            H1.copy(O).addScaledVector(d, (rO + rH) * .62).addScaledVector(u1, (rO + rH) * .79); H2.copy(O).addScaledVector(d, (rO + rH) * .62).addScaledVector(u1, -(rO + rH) * .79);
          } else {        // hydrogen (partly positive) towards Cl-
            H1.copy(P).addScaledVector(d, f.rI + rH + .002); O.copy(H1).addScaledVector(d, rH + rO * .75);
            H2.copy(O).addScaledVector(d, (rO + rH) * .25).addScaledVector(u1, (rO + rH) * .97);
          }
          const a = smooth(f.t0 - 1, f.t0 + .8, u);
          O.lerpVectors(tmp, O, a); H1.sub(P).add(O).sub(P).lerp(H1, 0); // keep shape: shift H's with O
          H1.copy(O).add(d.copy(dv).multiplyScalar(0)); // placeholder overwritten below
          if (f.q.na) { H1.copy(O).addScaledVector(dv, (rO + rH) * .62).addScaledVector(u1, (rO + rH) * .79); H2.copy(O).addScaledVector(dv, (rO + rH) * .62).addScaledVector(u1, -(rO + rH) * .79); }
          else { H1.copy(O).addScaledVector(dv, -(rH + rO * .75)); H2.copy(O).addScaledVector(dv, (rO + rH) * .25).addScaledVector(u1, (rO + rH) * .97); }
          setW(j, O, H1, H2, Math.max(.0001, fade));
        });
      });
      for (let j = free.length * 4; j < NW; j++) {
        const w = wat[j]; O.copy(w.home); O.x += .02 * Math.sin(t * .5 + w.ph); O.y += .02 * Math.cos(t * .6 + w.ph);
        H1.copy(O).addScaledVector(w.h1, rO + rH * .5); H2.copy(O).addScaledVector(w.h2, rO + rH * .5); setW(j, O, H1, H2, 1);
      }
      imO.instanceMatrix.needsUpdate = true; imH.instanceMatrix.needsUpdate = true;
    },
  };
}

/* p152: NaCl(s) -> Na+(aq) + Cl-(aq): salt sprinkled into water, the crystal breaks up into free ions */
function buildIonize(g, s) {
  const m = unit(g, s);
  const b1 = beaker(m, -.353, 0, .142, .21, { level: .72, color: 0xc4e2ef }); named(b1, 'بيشر'); named(b1.liquid, 'ماء');
  const b2 = beaker(m, .148, 0, .142, .21, { level: .72, color: 0xc4e2ef }); named(b2, 'بيشر'); named(b2.liquid, 'محلول كلوريد الصّوديوم: أيونات Na⁺(aq) و Cl⁻(aq)');
  const sh = put(m, shaker(.13), -.45, .28, 0); sh.rotation.z = -2.3;
  const R = rng(55), N = 18, grains = named(new THREE.InstancedMesh(new THREE.BoxGeometry(.008, .008, .008), mat(0xffffff, { roughness: .3 }), N), 'حبيبات الملح');
  m.add(grains); const G = []; for (let i = 0; i < N; i++) G.push({ x: (R() - .5) * .04, z: (R() - .5) * .04, d: R() });
  const surf = surfaceY(b1), m4 = new THREE.Matrix4();
  const lensAt = (x, y) => { const l = put(m, lens(.09), x, y, .02); return l; };
  const l1 = lensAt(-.15, .2), l2 = lensAt(.35, .2), red = mat(0xd8352a, { roughness: .4 });
  [[V(-.33, .12, .02), V(-.23, .27, .02)], [V(-.33, .12, .02), V(-.22, .13, .02)], [V(.17, .12, .02), V(.27, .27, .02)], [V(.17, .12, .02), V(.28, .13, .02)]].forEach(([a, b]) => rod(m, a, b, .003, red, 6));
  const mk = (parent, na) => { const o = na ? ion(.012, NA_C, '', 'أيون الصّوديوم Na⁺') : ion(.017, CL_C, '', 'أيون الكلور Cl⁻'); parent.add(o); return o; };
  const crowd = []; for (let i = 0; i < 16; i++) { const a = i % 4, b = i >> 2; const o = mk(l1, (a + b) % 2 === 1); crowd.push({ o, home: V((a - 1.5) * .028 - .01, (b - 1.5) * .028 - .01, .03), far: V((R() - .5) * .13, (R() - .5) * .13, .03), ph: R() * TAU }); }
  const loose = []; for (let i = 0; i < 6; i++) loose.push({ o: mk(l2, i % 2 === 0), ph: R() * TAU, a: .02 + R() * .04 });
  const T = 10;
  return {
    update(dt, t) {
      const u = mod(t, T);
      G.forEach((q, i) => { const k = mod(t * .8 + q.d, 1), y = lerp(.2, surf, k); m4.makeTranslation(-.37 + q.x * (1 + k), y, q.z); grains.setMatrixAt(i, m4); });
      grains.instanceMatrix.needsUpdate = true;
      const k = smooth(1, 7, u) * (1 - smooth(T - .6, T, u));
      crowd.forEach((c, i) => { c.o.position.lerpVectors(c.home, c.far, k); c.o.position.x += .004 * Math.sin(t * 3 + c.ph); c.o.position.y += .004 * Math.cos(t * 2.6 + c.ph); });
      loose.forEach((c, i) => { const r = c.a + .02; c.o.position.set(r * Math.cos(t * .5 + c.ph), r * Math.sin(t * .4 + c.ph * 2), .03); });
    },
  };
}

/* ======================================================================== */
export default {
  108: [{ u: .492, v: .661, w: .688, lab: 'solution', label: 'ينبوع مياه معدنيّة', build: buildSpring }],
  109: [{ u: .490, v: .330, w: .762, lab: 'solution', label: 'ذوبان المواد في الماء', build: buildFourBeakers }],
  111: [{ u: .197, v: .233, w: .167, lab: 'solution', label: 'محلول حمض كلور الماء حجمه 100 mL', build: buildBottle }],
  118: [
    { u: .320, v: .555, w: .370, lab: 'conductivity', label: 'ناقليّة محلول حمض ضعيف', build: acidRig(false) },
    { u: .709, v: .555, w: .374, lab: 'conductivity', label: 'ناقليّة محلول حمض قويّ', build: acidRig(true) },
  ],
  119: [{ u: .330, v: .694, w: .247, lab: 'acidbase', label: 'ورقة عبّاد الشّمس في محلول حمض كلور الماء', build: (g, s) => buildDip(g, s, { sol: 'محلول حمض كلور الماء 5 mL', to: LIQ.acidLitmus }) }],
  123: [{ u: .493, v: .240, w: .592, lab: 'conductivity', label: 'محاليل لحموض متساوية في التّركيز', build: buildAcidBoxes }],
  126: [
    { u: .320, v: .576, w: .370, lab: 'conductivity', label: 'ناقليّة محلول أساس ضعيف', build: baseRig(false) },
    { u: .708, v: .576, w: .377, lab: 'conductivity', label: 'ناقليّة محلول أساس قويّ', build: baseRig(true) },
  ],
  127: [{ u: .321, v: .608, w: .246, lab: 'acidbase', label: 'ورقة عبّاد الشّمس في محلول هدروكسيد الصّوديوم', build: (g, s) => buildDip(g, s, { sol: 'محلول هدروكسيد الصّوديوم 5 mL', to: LIQ.baseLitmus }) }],
  133: [{ u: .490, v: .555, w: .762, lab: 'reactions', label: 'تفاعل أكسيد الكالسيوم مع الماء', build: buildCaO }],
  134: [{ u: .275, v: .265, w: .261, lab: 'reactions', label: 'تشكّل دخان أبيض من كلوريد الأمونيوم', build: buildSmokeTubes }],
  135: [{ u: .294, v: .690, w: .380, lab: 'reactions', label: 'تفكّك الماء في وعاء فولتا', build: buildElectrolysis }],
  138: [{ u: .297, v: .293, w: .380, lab: 'reactions', label: 'مسمار حديد في محلول كبريتات النّحاس', build: buildNail }],
  139: [{ u: .298, v: .350, w: .380, lab: 'reactions', label: 'الزّنك في محلول حمض كلور الماء', build: buildZinc }],
  140: [{ u: .377, v: .794, w: .523, lab: 'reactions', label: 'إضافة كلوريد الصّوديوم إلى نترات الفضّة', build: buildAgCl }],
  143: [{ u: .256, v: .802, w: .254, lab: 'reactions', label: 'شريط نحاس في محلول نترات الفضّة', build: buildCuAg }],
  144: [{ u: .494, v: .752, w: .743, lab: 'reactions', label: 'تشكّل الرّاسب PbI₂', build: buildPbI2 }],
  147: [{ u: .490, v: .737, w: .761, lab: 'acidbase', label: 'عبّاد الشّمس في ثلاثة محاليل', build: buildThreeLitmus }],
  150: [{ u: .523, v: .838, w: .718, lab: 'salts', label: 'ألوان بعض الأملاح', build: buildSaltColours }],
  151: [
    { u: .490, v: .326, w: .761, lab: 'salts', label: 'ملح الطّعام وشبكته البلّوريّة', build: buildSaltLattice },
    { u: .325, v: .799, w: .380, lab: 'salts', label: 'الماء يفكّك أيونات ملح كلوريد الصّوديوم', build: buildDissolve },
  ],
  152: [{ u: .496, v: .284, w: .737, lab: 'salts', label: 'تأيّن ملح كلوريد الصّوديوم في الماء', build: buildIonize }],
  153: [{ u: .490, v: .230, w: .762, lab: 'salts', label: 'ترسيب كلوريد الفضّة وترشيحه', build: buildFilter }],
  154: [
    { u: .350, v: .416, w: .480, lab: 'conductivity', label: 'ناقليّة محلول كلوريد الصّوديوم', build: saltRig(false) },
    { u: .350, v: .617, w: .480, lab: 'conductivity', label: 'ناقليّة ملح كلوريد الصّوديوم الصّلب', build: saltRig(true) },
  ],
};
