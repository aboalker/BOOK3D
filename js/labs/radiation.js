import { THREE, RoundedBoxGeometry, V, mat, basic, clamp, named, shadows } from '../core.js';

/*
 * «النشاط الإشعاعي» (book pp 192-199). Three set-ups from the book, one at a time (act buttons):
 *   nucleus p193 «أتأمّل وأجيب» + «النظائر» activity: the carbon nucleus built of protons and neutrons; the student adds
 *           or removes neutrons (buttons, slider or a tap on a neutron / on the dish of spare neutrons) and gets
 *           ¹²₆C, ¹³₆C, ¹⁴₆C: same number of protons (6), different numbers of neutrons (6, 7, 8).
 *           Colours exactly as the book's legend on p193: النيوترون red, البروتون grey (the p193 isotope figure agrees:
 *           ¹³C and ¹⁴C add red balls). If the owner wants the opposite, swap COL_P / COL_N below.
 *   field   p194 figure: radium in a lead box, two perforated plates, two charged plates (+ blue on top, − red below,
 *           as drawn), a curved photographic paper / phosphor screen. α bends a little toward the − plate, β bends
 *           strongly toward the + plate, γ goes straight (beam colours as the figure: α orange, β purple, γ green).
 *           The student can discharge / charge the plates (switch or tap on a plate).
 *   shield  p195 figure: α, β, γ sent toward paper, aluminium and lead: α stopped by the paper, β by the aluminium,
 *           γ crosses both and is reduced inside the thick lead. Each sheet can be pulled back (switch or tap).
 * Readouts quote the p195 table (الرمز، الطبيعة، الشحنة، النفوذية). No numbers beyond counting are introduced.
 */
const COL_P = 0x8d9196, COL_N = 0xd9302a;          // book p193 legend: proton grey, neutron red
const RAY = { a: 0xe8922a, b: 0x7b3c9e, g: 0x3f9a3f, mix: 0xf1d35c };   // p194 beams
const GAMMA_WAVE = 0x3d8fd6, BETA_DOT = 0x9fd0f0;  // p195 figure
const LRI = '⁦', PDI = '⁩';
const SYM = { 6: '¹²₆C', 7: '¹³₆C', 8: '¹⁴₆C' };
const ISO = n => LRI + SYM[n] + PDI;

/** The p195 table, wording of the book (spelling of hamzas corrected). */
const TABLE = {
  a: { name: 'جسيمات ألفا', sym: 'α', nature: `جسيمات تطابق نواة الهليوم ${LRI}⁴₂He${PDI}`, charge: 'موجبة', pen: 'ضعيفة، يمكن إيقافها بالورق المقوّى' },
  b: { name: 'جسيمات بيتا', sym: 'β', nature: `إلكترونات ${LRI}⁰₋₁e${PDI} عالية السرعة`, charge: 'سالبة', pen: 'أكثر نفوذيّة من جسيمات ألفا، يمكن إيقافها برقاقة من الألمنيوم أو القصدير' },
  g: { name: 'أشعّة غاما', sym: 'γ', nature: 'أمواج كهرطيسيّة', charge: 'ليس لها شحنة', pen: 'شديدة النفوذيّة، يُستخدم حاجز سميك من الرصاص لإيقافها' },
};
const row = k => { const T = TABLE[k]; return `${T.name} ${T.sym}: الطبيعة: ${T.nature}. الشحنة: ${T.charge}. النفوذيّة: ${T.pen}.`; };

const SC = {
  nucleus: { cam: [0.4, 2.7, 7.6], target: [0.3, 1.7, 0] },
  field: { cam: [-0.8, 3.6, 11.6], target: [-0.9, 2.2, 0] },
  shield: { cam: [-0.2, 3.1, 10.4], target: [-0.2, 1.5, 0] },
};

/* ---------------- labels ---------------- */
function pill(text, { w = 512, h = 112, size = 50, bg = 'rgba(10,53,43,.9)', color = '#F5F6F4', scale = 1 } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.renderOrder = 5; let cur = null;
  sp.setText = (t, b = bg, col = color) => {
    const key = t + b + col; if (key === cur) return; cur = key;
    c.clearRect(0, 0, w, h);
    c.font = `600 ${size}px "IBM Plex Sans Arabic", sans-serif`; c.direction = 'rtl';
    const tw = Math.min(w - 8, (c.measureText(t).width || t.length * size * .5) + size * .9);
    if (b) { c.fillStyle = b; const x = (w - tw) / 2, r = h / 2 - 6; c.beginPath(); c.roundRect ? c.roundRect(x, 6, tw, h - 12, r) : c.rect(x, 6, tw, h - 12); c.fill(); }
    c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, w / 2, h / 2 + 3);
    tex.needsUpdate = true;
  };
  sp.setText(text); sp.scale.set(scale * w / h * .42, scale * .42, 1);
  return sp;
}
/** Nuclide symbol as printed in the book: mass number top-left, atomic number bottom-left. */
function nuclide(A, Z, X, { scale = 1 } = {}) {
  const w = 256, h = 176, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.renderOrder = 6; let cur = null;
  sp.set = (a, z, x, on = true) => {
    const key = `${a}|${z}|${x}|${on}`; if (key === cur) return; cur = key;
    c.clearRect(0, 0, w, h);
    c.fillStyle = on ? 'rgba(212,184,150,.96)' : 'rgba(10,53,43,.55)';
    c.beginPath(); c.roundRect ? c.roundRect(10, 10, w - 20, h - 20, 34) : c.rect(10, 10, w - 20, h - 20); c.fill();
    c.direction = 'ltr'; c.textBaseline = 'middle';
    c.fillStyle = on ? '#0A352B' : '#F5F6F4';
    c.font = '600 92px "IBM Plex Sans Arabic", serif'; c.textAlign = 'left'; c.fillText(x, 128, h / 2 + 6);
    c.font = '600 44px "IBM Plex Sans Arabic", serif'; c.textAlign = 'right';
    c.fillText(String(a), 122, 54); c.fillText(String(z), 122, 128);
    tex.needsUpdate = true;
  };
  sp.set(A, Z, X); sp.scale.set(scale * .92, scale * .92 * h / w, 1);
  return sp;
}
function applyVariant(L, st) { const v = st.variant && L.variants?.[st.variant]; if (v) Object.assign(st, structuredClone(v.state)); delete st.variant; }
function sideUI(fn) { try { if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') fn(s => document.querySelectorAll(s)); } catch (_) { /* no DOM */ } }
/** Is o (a hit object) inside group G? */
const inside = (o, G) => { while (o) { if (o === G) return true; o = o.parent; } return false; };
const tapKey = o => { while (o) { if (o.userData.tap) return o.userData.tap; o = o.parent; } return null; };

/* deterministic pseudo-random for the nucleus packing */
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** Pack points into a compact ball: pull toward the centre, push apart pairs closer than d. */
function relax(P, d, iters, pull = .03) {
  const tmp = V();
  for (let it = 0; it < iters; it++) {
    P.forEach(p => p.multiplyScalar(1 - pull));
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      tmp.subVectors(P[j], P[i]); const L = tmp.length() || 1e-4;
      if (L < d) { tmp.multiplyScalar((d - L) / L / 2); P[i].sub(tmp); P[j].add(tmp); }
    }
  }
  const c = V(); P.forEach(p => c.add(p)); c.multiplyScalar(1 / P.length); P.forEach(p => p.sub(c));
  return P;
}

const LAB = {
  id: 'radiation', tab: 'النشاط الإشعاعي',
  title: 'النشاط الإشعاعي',
  lead: 'النشاط الإشعاعي: إصدار نوى بعض العناصر غير المستقرّة لإشعاعات نوويّة غير مرئيّة. أبني نواة الكربون ونظائره، ثمّ أراقب الإشعاعات بين الألواح المشحونة، وأجرّب نفوذيّتها عبر الورقة والألمنيوم والرصاص.',
  caption: 'أختار التجربة: نواة الكربون ونظائره، أو الإشعاعات بين الألواح المشحونة، أو نفوذيّة الإشعاعات.',
  state: { scene: 'nucleus', n: 6, charged: true, a: true, b: true, g: true, paper: true, al: true, lead: true },
  ctl: [{ k: 'n', l: 'عدد النيوترونات في نواة الكربون', min: 6, max: 8, step: 1, u: '', show: st => st.scene === 'nucleus' }],
  sw: [
    { k: 'charged', on: 'أفرّغ شحنة الألواح', off: 'أشحن الألواح', flip: true, show: st => st.scene === 'field' },
    { k: 'a', l: 'جسيمات ألفا α', show: st => st.scene !== 'nucleus' },
    { k: 'b', l: 'جسيمات بيتا β', show: st => st.scene !== 'nucleus' },
    { k: 'g', l: 'أشعّة غاما γ', show: st => st.scene !== 'nucleus' },
    { k: 'paper', l: 'ورقة', show: st => st.scene === 'shield' },
    { k: 'al', l: 'ألمنيوم', show: st => st.scene === 'shield' },
    { k: 'lead', l: 'رصاص', show: st => st.scene === 'shield' },
  ],
  act: [
    { l: 'نواة الكربون ونظائره', fn: 'nucleus' }, { l: 'بين الألواح المشحونة', fn: 'field' }, { l: 'نفوذيّة الإشعاعات', fn: 'shield' },
    { l: 'أضيف نيوتروناً', fn: 'addN', show: st => st.scene === 'nucleus' },
    { l: 'أنزع نيوتروناً', fn: 'remN', show: st => st.scene === 'nucleus' },
  ],
  goal: null,
  variants: {
    nucleus: { state: { scene: 'nucleus', n: 6 }, caption: 'أتأمّل وأجيب: تتكوّن نواة الكربون من نوعين من الجسيمات. أنقر على الكرات لأعرف اسم كلّ منها، وأعدّ البروتونات والنيوترونات.' },
    isotopes: { state: { scene: 'nucleus', n: 6 }, caption: `نشاط: أضيف نيوتروناً من الطبق أو أنزعه من النواة لأحصل على ${ISO(6)} و${ISO(7)} و${ISO(8)}. أقارن عدد البروتونات وعدد النيوترونات في كلّ من النوى. ماذا ألاحظ؟` },
    field: { state: { scene: 'field', charged: true, a: true, b: true, g: true }, caption: 'أتأمّل الشكل، ثمّ أجيب: تخرج الإشعاعات من الراديوم عبر الألواح المثقوبة وتمرّ بين ألواح مشحونة. أفرّغ شحنة الألواح ثمّ أشحنها من جديد، وأراقب أين تصل الإشعاعات إلى ورقة التصوير.' },
    shield: { state: { scene: 'shield', a: true, b: true, g: true, paper: true, al: true, lead: true }, caption: 'أختار الإشعاع والحواجز: ورقة، ألمنيوم، رصاص. أنقر على حاجز لأبعده أو أعيده، وأراقب أين يتوقّف كلّ إشعاع.' },
  },

  build(g, st, ctx) {
    applyVariant(LAB, st);
    if (!SC[st.scene]) st.scene = 'nucleus';
    const groups = {};
    const label = (G, t, x, y, z = 0, o = {}) => { const p = pill(t, { scale: .7, ...o }); p.position.set(x, y, z); G.add(p); return p; };

    /* ================= nucleus and isotopes (p193) ================= */
    {
      const G = groups.nucleus = new THREE.Group();
      const R = .3, NC = V(0, 1.85, 0);
      // packings for 12, 13, 14 nucleons, each grown from the previous one so the extra neutrons stick on the surface
      const rnd = rng(9);
      const P12 = relax(Array.from({ length: 12 }, () => V(rnd() - .5, rnd() - .5, rnd() - .5).multiplyScalar(1.6)), 2 * R * .9, 260);
      const P13 = relax([...P12.map(p => p.clone()), V(.95, .25, .55)], 2 * R * .9, 40, .012);
      const P14 = relax([...P13.map(p => p.clone()), V(-.35, .85, .7)], 2 * R * .9, 40, .012);
      const LAY = { 12: P12, 13: P13, 14: P14 };
      const nuc = named(new THREE.Group(), 'نواة ذرّة الكربون'); nuc.position.copy(NC); G.add(nuc);
      const sg = new THREE.SphereGeometry(R, 32, 20);
      const mP = mat(COL_P, { roughness: .35, metalness: .15 }), mN = mat(COL_N, { roughness: .35 });
      const balls = [];
      for (let i = 0; i < 14; i++) {
        const isP = i < 12 && i % 2 === 0;
        const m = named(new THREE.Mesh(sg, isP ? mP : mN), isP ? 'بروتون' : 'نيوترون');
        m.userData.tap = isP ? 'proton' : 'neutron'; m.userData.i = i;
        m.position.copy(i < 12 ? P12[i] : V(2.2 + (i - 12) * .7, -1.45, .9)); nuc.add(m); balls.push(m);
      }
      // dish of spare neutrons
      const dish = named(new THREE.Group(), 'نيوترونات إضافية'); dish.userData.tap = 'dish';
      const db = new THREE.Mesh(new THREE.CylinderGeometry(.75, .6, .14, 40), mat(0xe8e2d6, { roughness: .6 })); db.position.y = .07; dish.add(db);
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(.18, .26, .12, 24), mat(0x5b5f63, { roughness: .5, metalness: .3 })); stand.position.y = -.06; dish.add(stand);
      dish.position.set(NC.x + 2.55, .12, NC.z + .9); G.add(dish);
      const spare = i => V(2.2 + (i - 12) * .7, .12 + .14 + R - NC.y, .9);
      label(G, 'نيوترونات إضافية', dish.position.x, .95, dish.position.z + .3, { scale: .62 });
      // legend as in the book (red = النيوترون, grey = البروتون), with counts
      const legend = named(new THREE.Group(), 'مفتاح الشكل'); legend.position.set(-3, 2.6, 0); G.add(legend);
      const lN = new THREE.Mesh(new THREE.SphereGeometry(.16, 24, 14), mN); lN.position.set(.9, 0, 0); named(lN, 'نيوترون'); legend.add(lN);
      const lP = new THREE.Mesh(new THREE.SphereGeometry(.16, 24, 14), mP); lP.position.set(.9, -.62, 0); named(lP, 'بروتون'); legend.add(lP);
      const tN = pill('النيوترونات: 6', { scale: .66 }); tN.position.set(-.15, 0, 0); legend.add(tN);
      const tP = pill('البروتونات: 6', { scale: .66 }); tP.position.set(-.15, -.62, 0); legend.add(tP);
      // the symbol of the current nucleus and the row of the three isotopes (book p193 activity)
      const big = nuclide(12, 6, 'C', { scale: 1.15 }); big.position.set(NC.x, NC.y + 1.55, 0); G.add(big);
      const isoRow = [6, 7, 8].map((n, k) => {
        const s = nuclide(6 + n, 6, 'C', { scale: .62 }); s.position.set(-1.6 + k * 1.6, .32, 1.4); G.add(s);
        const hit = named(new THREE.Mesh(new THREE.PlaneGeometry(.66, .48), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })), `نظير الكربون ${SYM[n]}`);
        hit.position.copy(s.position); hit.userData.tap = 'iso' + n; G.add(hit);
        return s;
      });
      label(G, 'نواة ذرّة الكربون', NC.x, NC.y - 1.05, .9, { scale: .66 });
      groups.nucleus.k = { nuc, balls, LAY, spare, big, isoRow, tN, tP };
    }

    /* ================= deflection between charged plates (p194) ================= */
    const Y = 2.4;                                   // beam axis height
    const X0 = -1.6, X1 = .4, PL = X1 - X0;          // charged plates
    const SCX = 1, SCR = 2.6, ARC = 65 * Math.PI / 180;   // screen (centre x, radius, half-angle)
    const XS = -5.4;                                 // radium
    const KB = { a: -.07, b: .28, g: 0 };            // curvature with the plates charged (book: α a little to −, β strongly to +)
    const yAt = (x, k) => x <= X0 ? 0 : x <= X1 ? k * (x - X0) ** 2 / 2 : k * PL * PL / 2 + k * PL * (x - X1);
    const xEnd = k => { const a = k * PL * PL / 2, m = k * PL, b = a + m * (SCX - X1); const A = 1 + m * m, B = 2 * m * b, C = b * b - SCR * SCR; return SCX + (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A); };
    {
      const G = groups.field = new THREE.Group();
      const leadM = mat(0x7c8288, { roughness: .45, metalness: .35 });
      // lead box, open at the front so the radium inside is visible (as the book draws it), hole toward the plates
      const box = named(new THREE.Group(), 'صندوق واقٍ من الرصاص'); box.position.set(XS, Y, 0);
      const S = 1.3, T = .14, hole = .2;
      [[0, S / 2 - T / 2, 0, S, T, S], [0, -S / 2 + T / 2, 0, S, T, S], [0, 0, -S / 2 + T / 2, S, S, T], [-S / 2 + T / 2, 0, 0, T, S, S],
        [S / 2 - T / 2, (S / 2 + hole / 2) / 2, 0, T, S / 2 - hole / 2, S], [S / 2 - T / 2, -(S / 2 + hole / 2) / 2, 0, T, S / 2 - hole / 2, S],
        [S / 2 - T / 2, 0, (S / 2 + hole / 2) / 2, T, hole, S / 2 - hole / 2], [S / 2 - T / 2, 0, -(S / 2 + hole / 2) / 2, T, hole, S / 2 - hole / 2],
      ].forEach(([x, y, z, w, h, d]) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, .02), leadM); m.position.set(x, y, z); box.add(m); });
      G.add(box);
      const ped = named(new THREE.Mesh(new RoundedBoxGeometry(1.1, Y - S / 2, 1.1, 3, .06), mat(0x6e5440, { roughness: .8 })), 'حامل'); ped.position.set(XS, (Y - S / 2) / 2, 0); G.add(ped);
      const ra = named(new THREE.Mesh(new THREE.SphereGeometry(.17, 24, 16), mat(0xf0d35a, { roughness: .4, emissive: 0xb8902a, emissiveIntensity: .35 })), 'راديوم');
      ra.position.set(XS, Y, 0); G.add(ra);
      // two perforated plates (hole on the beam axis)
      const sh = new THREE.Shape(); sh.moveTo(-.55, -.65); sh.lineTo(.55, -.65); sh.lineTo(.55, .65); sh.lineTo(-.55, .65); sh.lineTo(-.55, -.65);
      const hp = new THREE.Path(); hp.absarc(0, 0, .07, 0, Math.PI * 2, true); sh.holes.push(hp);
      const pg = new THREE.ExtrudeGeometry(sh, { depth: .1, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 2, curveSegments: 24 });
      pg.translate(0, 0, -.05); pg.rotateY(Math.PI / 2);
      const steel = mat(0xb4bac0, { metalness: .7, roughness: .3 });
      [-4.05, -3.25].forEach(x => {
        const p = named(new THREE.Group(), 'ألواح مثقوبة');
        const m = new THREE.Mesh(pg, steel); m.position.set(x, Y, 0); p.add(m);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, Y - .65, 12), steel); post.position.set(x, (Y - .65) / 2, 0); p.add(post);
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(.28, .3, .06, 24), mat(0x2f3a40, { roughness: .5 })); foot.position.set(x, .03, 0); p.add(foot);
        G.add(p);
      });
      // charged plates: + on top (blue in the book's figure), − below (red)
      const mPos = mat(0x4a8fd8, { roughness: .4 }), mNeg = mat(0xd8483a, { roughness: .4 }), grey = new THREE.Color(0xa3a8ad);
      const cPos = new THREE.Color(0x4a8fd8), cNeg = new THREE.Color(0xd8483a);
      const top = named(new THREE.Mesh(new RoundedBoxGeometry(PL, .09, 1.1, 2, .03), mPos), 'ألواح مشحونة: اللوح الموجب (+)'); top.position.set((X0 + X1) / 2, Y + .9, 0); top.userData.tap = 'plates';
      const bot = named(new THREE.Mesh(new RoundedBoxGeometry(PL, .09, 1.1, 2, .03), mNeg), 'ألواح مشحونة: اللوح السالب (−)'); bot.position.set((X0 + X1) / 2, Y - .9, 0); bot.userData.tap = 'plates';
      G.add(top, bot);
      const ins = mat(0xeeeae2, { roughness: .6 });
      [X0 + .2, X1 - .2].forEach(x => {
        const r1 = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, Y + .9, 12), ins); r1.position.set(x, (Y + .9) / 2, -.62); named(r1, 'حامل عازل'); G.add(r1);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(.06, .06, .14), ins); arm.position.set(x, Y - .9, -.56); G.add(arm);
        const arm2 = arm.clone(); arm2.position.y = Y + .9; G.add(arm2);
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(.2, .22, .06, 20), mat(0x2f3a40, { roughness: .5 })); foot.position.set(x, .03, -.62); G.add(foot);
      });
      const plus = pill('+', { w: 128, h: 112, size: 64, bg: 'rgba(74,143,216,.95)', scale: .7 }); plus.position.set((X0 + X1) / 2, Y + 1.32, 0); G.add(plus);
      const minus = pill('−', { w: 128, h: 112, size: 64, bg: 'rgba(216,72,58,.95)', scale: .7 }); minus.position.set((X0 + X1) / 2, Y - 1.3, .6); G.add(minus);
      // curved photographic paper / phosphor screen around +x
      const scr = new THREE.Mesh(new THREE.CylinderGeometry(SCR, SCR, 1.2, 72, 1, true, Math.PI / 2 - ARC, 2 * ARC), mat(0xebe7de, { roughness: .85, side: THREE.DoubleSide }));
      scr.rotation.x = Math.PI / 2; scr.position.set(SCX, Y, 0); named(scr, 'ورقة تصوير أو شاشة فوسفوريّة'); G.add(scr);
      const scrFoot = new THREE.Mesh(new RoundedBoxGeometry(1.2, .1, 1.5, 2, .04), mat(0x2f3a40, { roughness: .5 })); scrFoot.position.set(SCX + SCR * Math.cos(ARC) - .1, .05, 0); G.add(scrFoot);
      // beams: shared yellow part from the source to the plates, then one tube per radiation
      const tubeM = c => basic(c, { opacity: .8 });
      const pre = named(new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, X0 - XS, 10), tubeM(RAY.mix)), 'الإشعاعات النوويّة'); pre.rotation.z = Math.PI / 2; pre.position.set((XS + X0) / 2, Y, 0); G.add(pre);
      const beams = {};
      ['a', 'b', 'g'].forEach(k => {
        const mesh = named(new THREE.Mesh(new THREE.BufferGeometry(), tubeM(RAY[k])), k === 'g' ? 'أشعّة γ' : k === 'a' ? 'جسيمات α' : 'جسيمات β'); G.add(mesh);
        const spot = named(new THREE.Mesh(new THREE.CircleGeometry(.1, 24), basic(RAY[k], { opacity: .9, side: THREE.DoubleSide })), 'أثر على ورقة التصوير'); G.add(spot);
        const lbl = pill(k === 'g' ? 'أشعّة γ' : k === 'a' ? 'جسيمات α' : 'جسيمات β', { scale: .62 }); G.add(lbl);
        const dots = [];
        for (let i = 0; i < 9; i++) {
          let d;
          if (k === 'a') {
            d = named(new THREE.Group(), 'جسيم ألفا');
            [[.05, .05, 0, COL_P], [-.05, -.05, 0, COL_P], [-.05, .05, .02, COL_N], [.05, -.05, -.02, COL_N]].forEach(([x, y, z, c]) => { const s = new THREE.Mesh(new THREE.SphereGeometry(.058, 12, 8), mat(c, { roughness: .4 })); s.position.set(x, y, z); d.add(s); });
          } else if (k === 'b') d = named(new THREE.Mesh(new THREE.SphereGeometry(.045, 12, 8), mat(BETA_DOT, { roughness: .3 })), 'جسيم بيتا');
          else d = named(new THREE.Mesh(new THREE.BoxGeometry(.22, .035, .035), basic(RAY.g, { opacity: .95 })), 'أشعّة غاما');
          G.add(d); dots.push(d);
        }
        beams[k] = { mesh, spot, lbl, dots, amt: -1 };
      });
      label(G, 'صندوق واقٍ من الرصاص', XS, Y + 1.05, 0, { scale: .62 });
      label(G, 'راديوم', XS, Y - .95, .8, { scale: .6, w: 256 });
      label(G, 'ألواح مثقوبة', -3.65, Y + 1.05, 0, { scale: .62 });
      label(G, 'ألواح مشحونة', (X0 + X1) / 2, Y + 1.8, 0, { scale: .62 });
      label(G, 'ورقة تصوير أو شاشة فوسفوريّة', SCX + .4, Y + SCR + .45, 0, { scale: .62, w: 640 });
      groups.field.k = { beams, pre, top, bot, mPos, mNeg, grey, cPos, cNeg, plus, minus, amt: st.charged ? 1 : 0 };
    }

    /* ================= penetration (p195) ================= */
    const XA = -4.3, XE = 4.6;                                     // sources, end of the run
    const ROW = { a: 2.35, b: 1.65, g: .95 };
    const BAR = { paper: -1.7, al: .2, lead: 2.1 };                // front faces
    const LEADW = 1.1;
    {
      const G = groups.shield = new THREE.Group();
      const mk = (key, name, mesh, foot) => { const o = named(new THREE.Group(), name); o.add(mesh); if (foot) o.add(foot); o.userData.tap = key; o.userData.home = 0; G.add(o); return o; };
      const footM = mat(0x2f3a40, { roughness: .5 });
      const paperM = mat(0xf7f5ef, { roughness: .9, side: THREE.DoubleSide });
      const pm = new THREE.Mesh(new RoundedBoxGeometry(.03, 2.3, 1.25, 2, .01), paperM); pm.position.set(BAR.paper + .015, 1.65, 0);
      const pf = new THREE.Mesh(new RoundedBoxGeometry(.3, .5, .7, 2, .05), footM); pf.position.set(BAR.paper + .015, .25, 0);
      const paper = mk('paper', 'ورقة', pm, pf);
      const am = new THREE.Mesh(new RoundedBoxGeometry(.06, 2.3, 1.25, 2, .015), mat(0xc9ced3, { metalness: .85, roughness: .28 })); am.position.set(BAR.al + .03, 1.65, 0);
      const af = pf.clone(); af.position.x = BAR.al + .03;
      const al = mk('al', 'رقاقة من الألمنيوم', am, af);
      const lm = new THREE.Mesh(new RoundedBoxGeometry(LEADW, 2.9, 1.6, 3, .05), mat(0x5d6268, { roughness: .5, metalness: .4 })); lm.position.set(BAR.lead + LEADW / 2, 1.45, 0);
      const lead = mk('lead', 'حاجز سميك من الرصاص', lm);
      const bars = { paper, al, lead };
      const lbls = { paper: label(G, 'ورقة', BAR.paper, .2, 1.0, { scale: .62, w: 256 }), al: label(G, 'ألمنيوم', BAR.al, .2, 1.0, { scale: .62, w: 320 }), lead: label(G, 'رصاص', BAR.lead + LEADW / 2, .2, 1.1, { scale: .62, w: 256 }) };
      ['a', 'b', 'g'].forEach(k => { const s = pill(TABLE[k].sym, { w: 128, h: 112, size: 74, bg: null, color: '#14231E', scale: 1.1 }); s.position.set(XA - .75, ROW[k], 0); G.add(s); });
      // emitters (small sources) and particles
      const src = named(new THREE.Group(), 'مصدر الإشعاع');
      ['a', 'b', 'g'].forEach(k => { const m = new THREE.Mesh(new RoundedBoxGeometry(.3, .3, .3, 2, .05), mat(0x7c8288, { metalness: .35, roughness: .45 })); m.position.set(XA - .2, ROW[k], 0); src.add(m); });
      G.add(src);
      const lineM = new THREE.LineBasicMaterial({ color: 0x3a3f44 });
      const guides = {}, heads = {}, parts = { a: [], b: [] };
      ['a', 'b'].forEach(k => {
        const geo = new THREE.BufferGeometry().setFromPoints([V(XA, ROW[k], 0), V(XE, ROW[k], 0)]);
        guides[k] = named(new THREE.Line(geo, lineM), k === 'a' ? 'مسار جسيمات ألفا' : 'مسار جسيمات بيتا'); G.add(guides[k]);
        heads[k] = new THREE.Mesh(new THREE.ConeGeometry(.05, .16, 12), mat(0x3a3f44)); heads[k].rotation.z = -Math.PI / 2; G.add(heads[k]);
        for (let i = 0; i < 5; i++) {
          let d;
          if (k === 'a') {
            d = named(new THREE.Group(), 'جسيم ألفا');
            [[.07, .07, 0, COL_N], [-.07, -.07, 0, COL_P], [-.07, .07, .03, COL_P], [.07, -.07, -.03, COL_N]].forEach(([x, y, z, c]) => { const s = new THREE.Mesh(new THREE.SphereGeometry(.085, 14, 10), mat(c, { roughness: .4 })); s.position.set(x, y, z); d.add(s); });
          } else d = named(new THREE.Mesh(new THREE.SphereGeometry(.07, 14, 10), mat(BETA_DOT, { roughness: .3 })), 'جسيم بيتا');
          G.add(d); parts[k].push(d);
        }
      });
      const NW = 220, waves = [];
      [.18, 0, -.18].forEach(dy => {
        const pos = new Float32Array(NW * 3), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const l = named(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: GAMMA_WAVE })), 'أشعّة غاما'); G.add(l); waves.push({ l, pos, geo, dy });
      });
      groups.shield.k = { bars, lbls, guides, heads, parts, waves, NW, inAmt: { paper: 1, al: 1, lead: 1 } };
    }
    for (const k in groups) shadows(groups[k]);

    /* ================= scene switching ================= */
    let camTw = null, uiT = 0, touched = false;
    const seen = new Set([Math.round(st.n)]);
    const show = () => { for (const k in groups) { if (k === st.scene) { if (groups[k].parent !== g) g.add(groups[k]); } else if (groups[k].parent) g.remove(groups[k]); } };
    show();
    const paintUI = () => sideUI($$ => {
      ['nucleus', 'field', 'shield'].forEach(k => $$(`#side .sw button[data-a="${k}"]`).forEach(b => { const on = k === st.scene; b.style.background = on ? 'var(--z-sand)' : ''; b.style.color = on ? 'var(--z-green-deep)' : ''; b.style.fontWeight = on ? '600' : ''; }));
    });
    const setScene = sc => {
      if (st.scene === sc) return; st.scene = sc; show();
      const s = SC[sc]; camTw = { p0: ctx.camera.position.clone(), t0: ctx.controls.target.clone(), p1: V(...s.cam), t1: V(...s.target), k: 0 };
      paintUI(); ctx.repaint();
    };
    const setN = n => { st.n = clamp(Math.round(n), 6, 8); seen.add(st.n); touched = true; ctx.repaint(); };

    /* ================= readouts ================= */
    const sel = () => ['a', 'b', 'g'].filter(k => st[k]);
    const stopOf = k => {   // where a radiation stops in the penetration scene: { x, by }
      if (k === 'a') for (const b of ['paper', 'al', 'lead']) if (st[b]) return { x: BAR[b], by: b };
      if (k === 'b') for (const b of ['al', 'lead']) if (st[b]) return { x: BAR[b], by: b };
      if (k === 'g' && st.lead) return { x: BAR.lead + LEADW * .75, by: 'lead' };
      return { x: XE, by: null };
    };
    const BY = { paper: 'الورقة', al: 'رقاقة الألمنيوم', lead: 'الرصاص' };

    const tmp = V(), YAX = V(0, 1, 0);
    const sim = {
      floor: 0, cam: SC[st.scene].cam, target: SC[st.scene].target,
      nucleus() { setScene('nucleus'); }, field() { setScene('field'); }, shield() { setScene('shield'); },
      addN() { setN(st.n + 1); }, remN() { setN(st.n - 1); },
      onTap(hit) {
        const G = groups[st.scene]; if (!inside(hit.object, G)) return false;
        const key = tapKey(hit.object); if (!key) return false;
        if (st.scene === 'nucleus') {
          // the two extra neutrons move between the dish and the nucleus; the other balls only show their names
          if (key === 'neutron' && hit.object.userData.i >= 12) { setN(hit.object.userData.i >= 6 + st.n ? st.n + 1 : st.n - 1); return true; }
          if (key === 'dish') { setN(st.n + 1); return true; }
          if (key === 'neutron' || key === 'proton') { touched = true; return false; }
          if (key.startsWith('iso')) { setN(+key.slice(3)); return true; }
        }
        if (st.scene === 'field' && key === 'plates') { st.charged = !st.charged; ctx.repaint(); return true; }
        if (st.scene === 'shield' && BAR[key] !== undefined) { st[key] = !st[key]; ctx.repaint(); return true; }
        return false;
      },
      readout() {
        if (st.scene === 'nucleus') {
          const n = clamp(Math.round(st.n), 6, 8);
          let note;
          if (seen.size === 3) note = 'أستنتج: النظائر: ذرّات للعنصر نفسه، تحوي نواة كلٍّ منها العدد نفسه من البروتونات وتختلف بعدد النيوترونات. تتشابه نظائر العنصر الواحد في الخصائص الكيميائيّة، وتختلف في خصائصها الفيزيائيّة والنوويّة.';
          else if (seen.size > 1) note = `${ISO(n)}: عدد البروتونات 6، وعدد النيوترونات ${n}. أتابع حتّى أبني النوى الثلاث ${ISO(6)} و${ISO(7)} و${ISO(8)}، وأقارن بينها.`;
          else if (touched) note = 'أستنتج: تتكوّن النواة من بروتونات موجبة الشحنة، ونيوترونات معتدلة الشحنة الكهربائيّة. عدد البروتونات الموجودة في النواة يحدّد رقم شحنتها.';
          else note = 'أعدّ الكرات في نواة الكربون: البروتونات (الرماديّة) والنيوترونات (الحمراء). أنقر على كرة لأعرف اسمها، ثمّ أضيف نيوتروناً من الطبق.';
          return { cap: `عدد البروتونات + عدد النيوترونات في نواة ${ISO(n)}`, value: 6 + n, unit: '', formula: `6 + ${n}`, note, meter: (6 + n) / 14 };
        }
        const s = sel();
        if (st.scene === 'field') {
          let note;
          if (!s.length) note = 'أختار إشعاعاً واحداً على الأقلّ: جسيمات ألفا α أو جسيمات بيتا β أو أشعّة غاما γ.';
          else if (!st.charged) note = 'الألواح غير مشحونة: تسير الإشعاعات في خطّ مستقيم وتصل إلى الموضع نفسه من ورقة التصوير. أشحن الألواح وأراقب.';
          else if (s.length === 1) note = row(s[0]);
          else note = 'أتأمّل الشكل: إلى أيّ لوح ينحرف كلّ إشعاع؟ وأيّها ينحرف أكثر؟ تصنّف الإشعاعات النوويّة إلى ثلاثة أصناف: جسيمات ألفا α، وجسيمات بيتا β، وأشعّة غاما γ. أختار إشعاعاً واحداً لأقرأ صفاته من جدول «أستنتج».';
          return { cap: 'أصناف الإشعاعات النوويّة الصادرة عن الراديوم', value: s.length, unit: '', formula: '', note, meter: s.length / 3 };
        }
        const pass = s.filter(k => stopOf(k).by === null);
        let note;
        if (!s.length) note = 'أختار إشعاعاً واحداً على الأقلّ: جسيمات ألفا α أو جسيمات بيتا β أو أشعّة غاما γ.';
        else {
          const lines = s.map(k => {
            const b = stopOf(k).by, T = TABLE[k], order = ['paper', 'al', 'lead'];
            const crossed = order.slice(0, b ? order.indexOf(b) : 3).filter(x => st[x]).map(x => BY[x]);
            const cr = crossed.length ? `تعبر ${T.name} ${T.sym} ${crossed.join(' و')}` : '';
            if (b === null) return crossed.length ? `${cr}.` : `لا يعترض ${T.name} ${T.sym} أيّ حاجز.`;
            if (k === 'g') return `${cr ? cr + '، ' : ''}${cr ? 'ويُضعفها' : 'يُضعف'} الرصاص${cr ? '' : ` ${T.name} ${T.sym}`}.`;
            return cr ? `${cr}، وتوقفها ${BY[b]}.` : `توقف ${BY[b]} ${T.name} ${T.sym}.`;
          });
          note = s.length === 1 ? `${lines[0]} ${row(s[0])}` : lines.join(' ');
        }
        return { cap: 'عدد الإشعاعات التي تعبر جميع الحواجز', value: pass.length, unit: '', formula: '', note, meter: s.length ? pass.length / s.length : 0 };
      },
      update(dt, time) {
        if (camTw) {
          camTw.k = Math.min(1, camTw.k + dt / 1.1); const e = camTw.k < .5 ? 4 * camTw.k ** 3 : 1 - (-2 * camTw.k + 2) ** 3 / 2;
          ctx.camera.position.lerpVectors(camTw.p0, camTw.p1, e); ctx.controls.target.lerpVectors(camTw.t0, camTw.t1, e);
          if (camTw.k >= 1) camTw = null;
        }
        uiT -= dt; if (uiT <= 0) { uiT = .5; paintUI(); }
        const n = clamp(Math.round(st.n), 6, 8); if (n !== st.n) st.n = n; seen.add(n);
        const k6 = Math.min(1, dt * 7);

        if (st.scene === 'nucleus') {
          const K = groups.nucleus.k, L = K.LAY[6 + n];
          K.balls.forEach((b, i) => { if (i < 6 + n) b.position.lerp(L[i], k6); });
          K.nuc.rotation.y += dt * .15;
          // spare neutrons sit in the dish: undo the slow turn of the nucleus for them
          K.balls.forEach((b, i) => { if (i >= 6 + n) { tmp.copy(K.spare(i)).applyAxisAngle(YAX, -K.nuc.rotation.y); b.position.lerp(tmp, Math.min(1, dt * 9)); } });
          K.big.set(6 + n, 6, 'C');
          K.isoRow.forEach((s, j) => s.set(12 + j, 6, 'C', j === n - 6));
          K.tN.setText(`النيوترونات: ${n}`); K.tP.setText('البروتونات: 6');
        } else if (st.scene === 'field') {
          const K = groups.field.k;
          K.amt += ((st.charged ? 1 : 0) - K.amt) * Math.min(1, dt * 3); if (Math.abs(K.amt - (st.charged ? 1 : 0)) < 1e-3) K.amt = st.charged ? 1 : 0;
          K.top.material.color.lerpColors(K.grey, K.cPos, K.amt); K.bot.material.color.lerpColors(K.grey, K.cNeg, K.amt);
          K.plus.material.opacity = K.minus.material.opacity = K.amt;
          const s = sel(); K.pre.visible = s.length > 0; K.pre.material.color.set(s.length === 1 ? RAY[s[0]] : RAY.mix);
          const SPD = { a: 1.5, b: 2.6, g: 3.4 };
          for (const k of ['a', 'b', 'g']) {
            const B = K.beams[k], on = !!st[k];
            const kc = KB[k] * K.amt, xe = xEnd(kc);
            B.mesh.visible = B.spot.visible = on; B.lbl.visible = on && K.amt > .6;
            if (on && Math.abs(B.amt - K.amt) > 1e-4) {
              B.amt = K.amt; const pts = [];
              for (let i = 0; i <= 48; i++) { const x = X0 + (xe - X0) * i / 48; pts.push(V(x, Y + yAt(x, kc), 0)); }
              B.mesh.geometry.dispose(); B.mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, .028, 8, false);
              const ye = yAt(xe, kc), ang = Math.atan2(ye, xe - SCX);
              B.spot.position.set(xe - Math.cos(ang) * .015, Y + ye - Math.sin(ang) * .015, 0); B.spot.lookAt(SCX, Y, 0);
              B.lbl.position.set(SCX + Math.cos(ang) * (SCR + .95), Y + Math.sin(ang) * (SCR + .55) + (k === 'g' ? .3 : 0), 0);
            }
            const len = xe - XS;
            B.dots.forEach((d, i) => {
              d.visible = on; if (!on) return;
              const x = XS + .2 + (((time * SPD[k]) / len + i / B.dots.length) % 1) * (len - .25);
              d.position.set(x, Y + yAt(x, kc), 0);
              if (k === 'g') { const sl = x <= X0 ? 0 : x <= X1 ? kc * (x - X0) : kc * PL; d.rotation.z = Math.atan(sl); }
            });
          }
        } else {
          const K = groups.shield.k;
          for (const b of ['paper', 'al', 'lead']) {
            K.inAmt[b] += ((st[b] ? 1 : 0) - K.inAmt[b]) * Math.min(1, dt * 5);
            const o = K.bars[b], a = K.inAmt[b]; o.position.z = -(1 - a) * 2.3; o.position.y = Math.sin(Math.PI * (1 - a)) * .25;
            K.lbls[b].position.z = (b === 'lead' ? 1.1 : 1) - (1 - a) * 2.3;
          }
          const s = new Set(sel());
          for (const k of ['a', 'b']) {
            const on = s.has(k), stp = stopOf(k).x;
            K.guides[k].visible = K.heads[k].visible = on;
            const p = K.guides[k].geometry.attributes.position; p.setX(1, stp - .02); p.needsUpdate = true; K.guides[k].geometry.computeBoundingSphere();
            K.heads[k].position.set(stp - .1, ROW[k], 0);
            const spd = k === 'a' ? 1.2 : 2.2, len = XE - XA + .6;
            K.parts[k].forEach((d, i) => {
              d.visible = on; if (!on) return;
              const xr = XA + ((time * spd / len + i / K.parts[k].length) % 1) * len;
              const over = xr - (stp - .12), sc = over > 0 ? Math.max(0, 1 - over / .3) : 1;
              d.position.set(Math.min(xr, stp - .12), ROW[k] + .16, 0); d.scale.setScalar(Math.max(.001, sc)); d.visible = sc > .01;
            });
          }
          // γ: three waves, reduced inside the lead
          const gOn = s.has('g'), lf = BAR.lead, le = st.lead ? lf + LEADW * .75 : XE, kw = 2 * Math.PI / .32;
          const leadIn = K.inAmt.lead;
          K.waves.forEach(w => {
            w.l.visible = gOn; if (!gOn) return;
            let cnt = 0;
            for (let i = 0; i < K.NW; i++) {
              const x = XA + (XE - XA) * i / (K.NW - 1);
              let A = .07;
              if (x > lf && leadIn > .5) A *= clamp(1 - (x - lf) / (le - lf), 0, 1);
              if (x > le + .001 && leadIn > .5) break;
              w.pos[i * 3] = x; w.pos[i * 3 + 1] = ROW.g + w.dy + A * Math.sin(kw * (x - time * 1.6)); w.pos[i * 3 + 2] = 0; cnt++;
            }
            w.geo.setDrawRange(0, cnt); w.geo.attributes.position.needsUpdate = true; w.geo.computeBoundingSphere();
          });
        }
      },
    };
    return sim;
  },
};
export default LAB;
