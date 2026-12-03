import { THREE, RoundedBoxGeometry, COL, UP, V, mat, basic, clamp, easeIO, named, shadows, makeArrow } from '../core.js';

/*
 * عزم المزدوجة (book pp 44-51).
 *  - bolts  p46-47 «أجرّب وأستنتج»: two identical bolts («عزقتين متماثلتين») fixed in wooden pieces, a metal rod
 *           through each bolt's axis, a couple on each rod: two equal, parallel, opposite forces at the rod's ends,
 *           so the rod's length is the couple's arm d. Step 1: same rod, F₂ > F₁. Steps 2-3: same force, d₂ > d₁.
 *           p48 «نشاط»: F = 20 N, the student changes d and records each measurement in the book's table.
 *           «تفكير ناقد» p46: one force alone also pushes the bolt's axis sideways; the couple only turns it.
 *  - wheel  p45 figures and p49 «تطبيق محلول»: the steering wheel, F₁ up on one side and F₂ down on the other,
 *           d = the wheel's diameter (30 N, 40 cm -> 12 m.N).
 * The sliders F and d act on the selected bolt (switch) or on the wheel. Angular speed is proportional to the
 * torque (axle friction, first-order lag).
 */
const DEG = Math.PI / 180;
const n3 = (a, d = 3) => String(+(+a).toFixed(d));
const RBG = (w, h, d, s = 3, r = .04) => new RoundedBoxGeometry(w, h, d, s, r);
const SC = 4;              // bolts: scene units per metre
const SWH = 5;             // wheel: scene units per metre
const BX = 3.1;            // bolts at x = +BX (the first, on the right as in the book) and -BX
const YB = .9;             // top of the wooden pieces
const YR = YB + 1.85;      // rod height
const YW = 3.3;            // wheel centre height
const K = .12;             // rad/s per m.N
const TABLE = [            // p48, read from right to left: [given d, given Γ]
  [null, 0], [.1, null], [.3, null], [null, 10], [.7, null],
];
const VIEWS = { bolts: { cam: [0, 6.6, 10.6], t: [0, 2.1, -.4] }, wheel: { cam: [1.6, 4.6, 8.6], t: [0, 2.9, 0] } };

function vlabel(txt, { vec = false, sub = '', color = '#23272b', s = .55, italic = true } = {}) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d');
  c.font = `${italic ? 'italic ' : ''}700 74px "Times New Roman", serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const w = c.measureText(txt).width, x = sub ? 52 : 64;
  c.lineJoin = 'round'; c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 10; c.strokeText(txt, x, 76);
  c.fillStyle = color; c.fillText(txt, x, 76);
  if (sub) { c.font = '700 40px "Times New Roman", serif'; c.strokeText(sub, x + w / 2 + 13, 96); c.fillText(sub, x + w / 2 + 13, 96); }
  if (vec) {
    const y = 26, x0 = x - w / 2 + 2, x1 = x + w / 2 + 8;
    c.lineCap = 'round'; c.strokeStyle = color; c.lineWidth = 5;
    c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.moveTo(x1, y); c.lineTo(x1 - 11, y - 8); c.moveTo(x1, y); c.lineTo(x1 - 11, y + 8); c.stroke();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  sp.scale.setScalar(s); sp.renderOrder = 5; return sp;
}
function makeDim(color = 0x23272b) {
  const g = new THREE.Group(); const m = mat(color, { roughness: .6 });
  const geo = new THREE.CylinderGeometry(.022, .022, 1, 8), dashes = [];
  for (let i = 0; i < 22; i++) { const d = new THREE.Mesh(geo, m); g.add(d); dashes.push(d); }
  const capG = new THREE.SphereGeometry(.05, 12, 10); const c1 = new THREE.Mesh(capG, m), c2 = new THREE.Mesh(capG, m); g.add(c1, c2);
  const dir = V(), q = new THREE.Quaternion();
  g.set = (a, b) => {
    dir.subVectors(b, a); const L = dir.length(); g.visible = L > .03; if (!g.visible) return;
    dir.multiplyScalar(1 / L); q.setFromUnitVectors(UP, dir);
    let i = 0;
    for (let s = 0; s < L && i < dashes.length; s += .2, i++) {
      const l = Math.min(.12, L - s), d = dashes[i]; d.visible = true; d.scale.y = Math.max(l, .001);
      d.position.copy(a).addScaledVector(dir, s + l / 2); d.quaternion.copy(q);
    }
    for (; i < dashes.length; i++) dashes[i].visible = false;
    c1.position.copy(a); c2.position.copy(b);
  };
  return g;
}

const bolts = (F1, d1, F2, d2, extra = {}) => ({ scene: 'bolts', F1, d1, F2, d2, F: F1, d: d1, sel2: false, push: true, one: false, ...extra });
const VARIANTS = {
  force: { state: bolts(10, .3, 20, .3), caption: 'أطبّق على العزقة الأولى مزدوجة شدّة كلّ من قوّتيها F₁، وعلى العزقة الثانية مزدوجة شدّة كلّ من قوّتيها ⁦F₂ > F₁⁩: أيّهما تدور بسهولة أكثر؟' },
  arm: { state: bolts(10, .2, 10, .4), caption: 'ساق طولها d₁ في العزقة الأولى، وساق طولها ⁦d₂ > d₁⁩ في العزقة الثانية، وشدّة كلّ من القوّتين F₁ في الحالتين: أيّهما تدور بسهولة أكبر؟' },
  table: { state: bolts(20, .1, 20, .3), caption: 'نشاط: شدّة كلّ من قوّتي المزدوجة ثابتة 20 N. أغيّر طول ذراع المزدوجة d، ثم أضغط «أسجّل القياس» لأملأ الجدول.' },
  critical: { state: bolts(20, .4, 20, .4, { one: true }), caption: 'تفكير ناقد: لماذا لا تسبّب المزدوجة حركة انسحابية للجسم؟ أطبّق إحدى القوّتين فقط، ثم أطبّق المزدوجة، وأقارن.' },
  wheel: { state: { scene: 'wheel', F: 30, d: .4, sel2: false, push: true, one: false }, caption: 'قوّتان متوازيتان حاملاً، ومتعاكستان جهةً، ومتساويتان شدّةً تُدوّران مقود السيارة: هذه هي المزدوجة.' },
  solved: { state: { scene: 'wheel', F: 30, d: .4, sel2: false, push: true, one: false }, caption: 'تطبيق محلول: شدّة كلّ من قوّتي المزدوجة 30 N، وقطر المقود 40 cm. احسب عزم المزدوجة.' },
};

export default {
  id: 'couple', tab: 'عزم المزدوجة',
  title: 'عزم المزدوجة: قوّتان متوازيتان حاملاً، ومتعاكستان جهةً، ومتساويتان شدّةً',
  lead: 'المزدوجة تُدير الجسم حول محوره. يتناسب عزم المزدوجة طرداً مع شدّة إحدى قوّتيها F ومع طول ذراعها d (البعد العمودي بين حاملي القوّتين)، ويُعطى بالعلاقة Γ = d.F، ويُقدّر بالمتر × نيوتن (m.N).',
  caption: 'أختار العزقة التي أضبطها، ثم أغيّر شدّة قوّتي المزدوجة وطول ذراعها، وأقارن سهولة دوران العزقتين.',
  state: bolts(10, .3, 20, .3),
  variants: VARIANTS,
  ctl: [
    { k: 'F', l: 'أغيّر شدّة كلّ من قوّتي المزدوجة F', min: 0, max: 60, step: 1, u: 'N' },
    { k: 'd', l: 'أغيّر طول ذراع المزدوجة d', min: 0, max: .8, step: .01, u: 'm' },
  ],
  sw: [
    { k: 'sel2', on: 'أضبط العزقة الثانية', off: 'أضبط العزقة الأولى', flip: true, show: st => st.scene === 'bolts' },
    { k: 'push', l: 'أطبّق المزدوجة' },
    { k: 'one', l: 'أطبّق إحدى القوّتين فقط' },
  ],
  act: [
    { l: 'أسجّل القياس', fn: 'record', show: st => st.scene === 'bolts' },
    { l: 'أمحو الجدول', fn: 'clearTable', show: st => st.scene === 'bolts' },
    { l: 'العزقتان والساقان', fn: 'showBolts' },
    { l: 'مقود السيارة', fn: 'showWheel' },
    { l: 'أعيد التجربة', fn: 'reset' },
  ],
  goal: null,

  build(g, st, ctx) {
    if (st.variant) { const v = VARIANTS[st.variant]; if (v) Object.assign(st, structuredClone(v.state)); delete st.variant; }
    if (st.scene !== 'wheel') st.scene = 'bolts';
    for (const [k, v] of [['F1', 10], ['d1', .3], ['F2', 20], ['d2', .3]]) if (typeof st[k] !== 'number') st[k] = v;

    const steel = mat(0x9aa1a8, { metalness: .85, roughness: .32 });
    const darkSteel = mat(0x5b6168, { metalness: .75, roughness: .38 });
    const wood = mat(0xb06a36, { roughness: .7 }), woodSide = mat(0x8a5a3a, { roughness: .8 });
    const rodM = mat(0x3f9b5a, { metalness: .4, roughness: .45 });   // the book draws the rods green
    const axisM = mat(0xc62828, { roughness: .5 });
    const lineM = basic(0x23272b, { opacity: .3 });
    const loaGeo = new THREE.CylinderGeometry(.012, .012, 1, 8);

    /* =============== the two bolts (p46-48) =============== */
    const boltScene = new THREE.Group(); g.add(boltScene);
    const B = [1, 2].map(k => {
      const x = k === 1 ? BX : -BX;
      const piece = named(new THREE.Mesh(RBG(2.8, .26, 2.2, 3, .06), wood), 'قطعة خشبية تُثبَّت بها العزقة'); piece.position.set(x, YB - .13, 0); boltScene.add(piece);
      [-1, 1].forEach(s => { const leg = named(new THREE.Mesh(RBG(.36, YB - .26, 1.9, 3, .05), woodSide), 'قطعة خشبية تُثبَّت بها العزقة'); leg.position.set(x + s * 1.1, (YB - .26) / 2, 0); boltScene.add(leg); });
      const sel = new THREE.Mesh(new THREE.RingGeometry(.48, .56, 40), basic(0x23272b, { opacity: .35 })); sel.rotation.x = -Math.PI / 2; sel.position.set(x, YB + .005, 0); boltScene.add(sel);
      const axis = named(new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, 3.6, 8), axisM), 'محور الدوران'); axis.position.set(x, YB + 1.3, 0); boltScene.add(axis);
      // lean: a single force pushes the axis sideways (the couple does not)
      const lean = new THREE.Group(); lean.position.set(x, YB, 0); boltScene.add(lean);
      const bolt = named(new THREE.Group(), k === 1 ? 'العزقة الأولى' : 'العزقة الثانية'); lean.add(bolt);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(.24, .34, .36, 6), steel); collar.position.y = .18; bolt.add(collar);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, 1.9, 20), steel); shaft.position.y = .36 + .95; bolt.add(shaft);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(.13, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), steel); cap.position.y = 2.26; bolt.add(cap);
      const thr = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .9, 16), darkSteel); thr.position.y = -.26 - .45; bolt.add(thr);
      for (let i = 0; i < 7; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(.115, .02, 6, 18), darkSteel); r.rotation.x = Math.PI / 2; r.position.y = -.34 - i * .11; bolt.add(r); }
      const rod = named(new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 1, 16), rodM), k === 1 ? 'الساق المعدنية (طولها d₁)' : 'الساق المعدنية (طولها d₂)');
      rod.rotation.z = Math.PI / 2; rod.position.y = YR - YB; bolt.add(rod);
      const arrows = [0, 1].map(() => named(makeArrow(COL.force, 1.1), k === 1 ? 'قوّة المزدوجة على العزقة الأولى' : 'قوّة المزدوجة على العزقة الثانية'));
      arrows.forEach(a => boltScene.add(a));
      const loas = [0, 1].map(() => { const l = named(new THREE.Mesh(loaGeo, lineM), 'حامل القوة'); l.scale.y = 6; boltScene.add(l); return l; });
      const labs = [0, 1].map(() => ({ s1: vlabel('F', { vec: true, sub: '1', s: .6 }), s2: vlabel('F', { vec: true, sub: '2', s: .6 }) }));
      labs.forEach(l => boltScene.add(l.s1, l.s2));
      const dim = named(makeDim(), 'ذراع المزدوجة d'); boltScene.add(dim);
      const dl = vlabel('d', { sub: String(k), s: .5 }); boltScene.add(dl);
      return { k, x, sel, lean, bolt, rod, arrows, loas, labs, dim, dl, th: 0, w: 0, tilt: V() };
    });

    /* table board (p48) on an easel behind the bolts */
    const easel = named(new THREE.Group(), 'جدول النشاط'); easel.position.set(0, 0, -2.7); boltScene.add(easel);
    [-2.5, 2.5].forEach(x => { const l = new THREE.Mesh(RBG(.12, 4.6, .12, 2, .04), woodSide); l.position.set(x, 2.3, 0); easel.add(l); });
    const boardBack = new THREE.Mesh(RBG(5.5, 2.0, .08, 3, .04), mat(0x6e4a30, { roughness: .8 })); boardBack.position.set(0, 3.45, 0); easel.add(boardBack);
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 360; const c2 = cv.getContext('2d');
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.83), new THREE.MeshStandardMaterial({ map: tex, roughness: .9 })); sheet.position.set(0, 3.45, .05); easel.add(sheet);
    const filled = TABLE.map(() => null);
    function drawTable() {
      const W = 1024, Hh = 360;
      c2.fillStyle = '#fbf7ee'; c2.fillRect(0, 0, W, Hh);
      c2.fillStyle = '#23272b'; c2.font = '700 40px "Times New Roman", serif'; c2.textAlign = 'center'; c2.textBaseline = 'middle';
      c2.fillText('F = 20 N', W / 2, 46);
      const top = 92, rh = 120, hx = 190, x0 = 40, cw = (W - 2 * x0 - hx) / 5;
      c2.fillStyle = '#fbe7a6'; c2.fillRect(W - x0 - hx, top, hx, 2 * rh);
      c2.strokeStyle = '#5b6168'; c2.lineWidth = 3; c2.strokeRect(x0, top, W - 2 * x0, 2 * rh);
      c2.beginPath(); c2.moveTo(x0, top + rh); c2.lineTo(W - x0, top + rh);
      for (let i = 0; i <= 5; i++) { const xx = W - x0 - hx - i * cw; c2.moveTo(xx, top); c2.lineTo(xx, top + 2 * rh); }
      c2.stroke();
      c2.fillStyle = '#23272b'; c2.font = 'italic 700 46px "Times New Roman", serif';
      c2.fillText('d (m)', W - x0 - hx / 2, top + rh / 2); c2.fillText('Γ (m.N)', W - x0 - hx / 2, top + rh * 1.5);
      TABLE.forEach(([dg, gg], i) => {
        const cx = W - x0 - hx - (i + .5) * cw;
        [[dg, 0], [gg, 1]].forEach(([v, row]) => {
          const cy = top + rh * (row + .5);
          if (v !== null) { c2.fillStyle = '#23272b'; c2.font = '44px "Times New Roman", serif'; c2.fillText(String(v), cx, cy); return; }
          const f = filled[i];
          if (f !== null) { c2.fillStyle = '#1f6f43'; c2.font = '700 46px "Times New Roman", serif'; c2.fillText(n3(f), cx, cy); }
          else { c2.fillStyle = '#8a8f95'; c2.font = '40px "Times New Roman", serif'; c2.fillText('.........', cx, cy + 10); }
        });
      });
      tex.needsUpdate = true;
    }
    drawTable();

    /* =============== steering wheel (p45, p49) =============== */
    const wheelScene = new THREE.Group(); g.add(wheelScene);
    const dash = named(new THREE.Mesh(RBG(5.2, 1.4, 2.2, 4, .25), mat(0x3b3f44, { roughness: .7 })), 'لوحة قيادة السيارة'); dash.position.set(0, .7, -1.6); wheelScene.add(dash);
    const colG = named(new THREE.Mesh(new THREE.CylinderGeometry(.16, .22, 2.6, 20), mat(0x2b2e33, { roughness: .5 })), 'عمود المقود');
    colG.position.set(0, 2.25, -1.15); colG.rotation.x = -.62; wheelScene.add(colG);
    const wFrame = new THREE.Group(); wFrame.position.set(0, YW, 0); wFrame.rotation.x = -.42; wheelScene.add(wFrame);
    const wRot = named(new THREE.Group(), 'مقود السيارة'); wFrame.add(wRot);
    const rimM = mat(0x2a2d31, { roughness: .55 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1, .1, 18, 72), rimM); wRot.add(rim);
    const hubW = new THREE.Mesh(new THREE.CylinderGeometry(.36, .4, .26, 32), mat(0x3a3e44, { roughness: .5 })); hubW.rotation.x = Math.PI / 2; wRot.add(hubW);
    const spokes = [Math.PI / 2 + Math.PI / 3 * 0, Math.PI * 7 / 6, -Math.PI / 6].map(a => { const s = new THREE.Mesh(RBG(1, .16, .08, 2, .04), rimM); s.userData.a = a; s.rotation.z = a - Math.PI / 2 + Math.PI / 2; wRot.add(s); return s; });
    const wArrows = [0, 1].map(i => named(makeArrow(COL.force, 1.1), i ? 'القوة F₂' : 'القوة F₁')); wArrows.forEach(a => wFrame.add(a));
    const wLoas = [0, 1].map(() => { const l = named(new THREE.Mesh(loaGeo, lineM), 'حامل القوة'); l.scale.y = 5; wFrame.add(l); return l; });
    const wLabs = [vlabel('F', { vec: true, sub: '1', s: .6 }), vlabel('F', { vec: true, sub: '2', s: .6 })]; wLabs.forEach(l => wFrame.add(l));
    const wDim = named(makeDim(), 'ذراع المزدوجة d (قطر المقود)'); wFrame.add(wDim);
    const wDl = vlabel('d', { s: .5 }); wFrame.add(wDl);
    const wO = vlabel('O', { italic: false, s: .38 }); wO.position.set(.22, -.24, .3); wFrame.add(wO);
    let wTh = 0, wW = 0; const wShift = V();

    shadows(g);

    /* =============== state =============== */
    let cur = st.sel2 ? 2 : 1, msg = '', msgT = 0, camTw = null;
    const P = V(), Dv = V(), E1 = V(), E2 = V(), T = V(), A2 = V(), B2 = V(), Q = new THREE.Quaternion();
    const Fk = k => st['F' + k], dk = k => st['d' + k];
    const torque = (F, d) => (st.one ? d / 2 : d) * F;
    const say = (t, s = 6) => { msg = t; msgT = s; };
    const goView = s => { camTw = { p0: ctx.camera.position.clone(), t0: ctx.controls.target.clone(), p1: V(...VIEWS[s].cam), t1: V(...VIEWS[s].t), k: 0 }; };

    const sim = {
      floor: 0, cam: VIEWS[st.scene].cam, target: VIEWS[st.scene].t,
      showBolts() { Object.assign(st, bolts(st.F1, st.d1, st.F2, st.d2)); cur = 1; goView('bolts'); },
      showWheel() { st.scene = 'wheel'; st.F = 30; st.d = .4; st.one = false; st.push = true; goView('wheel'); },
      reset() { B.forEach(b => { b.th = 0; b.w = 0; }); wTh = 0; wW = 0; },
      clearTable() { filled.fill(null); drawTable(); say('مُحي الجدول.', 3); },
      record() {
        if (st.scene !== 'bolts') { say('أسجّل القياسات في تجربة العزقتين: أضغط «العزقتان والساقان».'); return; }
        const F = Fk(cur), d = dk(cur);
        if (st.one) { say('أطبّق المزدوجة (القوّتين معاً) قبل أن أسجّل القياس.'); return; }
        if (Math.abs(F - 20) > .01) { say('في هذا النشاط شدّة كلّ من قوّتي المزدوجة ثابتة: أضبطها على 20 N.'); return; }
        const G = d * F;
        const i = TABLE.findIndex(([dg, gg]) => (dg !== null && Math.abs(d - dg) < .005) || (gg !== null && Math.abs(G - gg) < .01));
        if (i < 0) { say(`القياس ⁦d = ${n3(d)} m⁩ ليس من قياسات الجدول. أغيّر طول ذراع المزدوجة.`); return; }
        filled[i] = TABLE[i][0] === null ? d : G; drawTable();
        say(filled.every(v => v !== null) ? 'اكتمل الجدول. يتناسب عزم المزدوجة طرداً مع طول ذراعها.' : `سجّلت القياس: ⁦d = ${n3(d)} m⁩، ⁦Γ = ${n3(G)} m.N⁩.`, 8);
      },
      readout() {
        if (st.scene === 'wheel') {
          const F = st.F, d = st.d, G = st.push ? torque(F, d) : 0;
          let note = msgT > 0 ? msg : !st.push ? 'أطبّق المزدوجة على المقود.'
            : st.one ? 'أطبّق إحدى القوّتين فقط، وأراقب محور المقود. ثم أطبّق المزدوجة وأقارن: لماذا لا تسبّب المزدوجة حركة انسحابية للجسم؟'
              : Math.abs(wTh) >= 3 * Math.PI - 1e-3 ? 'وصل المقود إلى نهاية دورانه. أضغط «أعيد التجربة».'
                : 'ذراع المزدوجة d هو البعد العمودي بين حاملي القوّتين، وهو هنا قطر المقود.';
          return { cap: 'عزم المزدوجة Γ', value: +G.toFixed(4), unit: 'm.N', formula: !st.push ? null : st.one ? `Γ = (d/2).F = ${n3(d / 2)} × ${n3(F, 2)}` : `Γ = d.F = ${n3(d)} × ${n3(F, 2)}`, note };
        }
        const F = Fk(cur), d = dk(cur), G = st.push ? torque(F, d) : 0;
        const G1 = torque(st.F1, st.d1), G2 = torque(st.F2, st.d2);
        let note;
        if (msgT > 0) note = msg;
        else if (!st.push) note = 'أطبّق المزدوجة على العزقتين.';
        else if (st.one) note = 'أطبّق إحدى القوّتين فقط، وأراقب محور العزقة. ثم أطبّق المزدوجة وأقارن: لماذا لا تسبّب المزدوجة حركة انسحابية للجسم؟';
        else {
          note = `⁦Γ₁ = ${n3(G1)} m.N⁩ على العزقة الأولى، و⁦Γ₂ = ${n3(G2)} m.N⁩ على العزقة الثانية. `;
          const sameD = Math.abs(st.d1 - st.d2) < .005, sameF = Math.abs(st.F1 - st.F2) < .01;
          if (sameD && !sameF && st.d1 > 0) note += `العزقة ${st.F2 > st.F1 ? 'الثانية' : 'الأولى'} تدور بسهولة أكثر. أستنتج: كلّما زادت شدّة القوة ازدادت سهولة دوران الجسم، وبالتالي ازداد عزم المزدوجة.`;
          else if (sameF && !sameD && st.F1 > 0) note += `العزقة ${st.d2 > st.d1 ? 'الثانية' : 'الأولى'} تدور بسهولة أكبر. أستنتج: كلّما زاد طول ذراع المزدوجة ازدادت سهولة دوران الجسم، وبالتالي ازداد عزم المزدوجة.`;
          else if (sameF && sameD) note += 'تدور العزقتان بالسهولة نفسها.';
          else note += 'أغيّر عاملاً واحداً فقط (شدّة القوة أو طول الذراع) لأقارن.';
        }
        return {
          cap: `عزم المزدوجة على العزقة ${cur === 1 ? 'الأولى' : 'الثانية'}`, value: +G.toFixed(4), unit: 'm.N',
          formula: !st.push ? null : st.one ? `Γ = (d/2).F = ${n3(d / 2)} × ${n3(F, 2)}` : `Γ = d.F = ${n3(d)} × ${n3(F, 2)}`, note,
        };
      },
      update(dt) {
        dt = Math.min(dt, .05);
        msgT = Math.max(0, msgT - dt);
        const wheel = st.scene === 'wheel';
        boltScene.visible = !wheel; wheelScene.visible = wheel;
        if (camTw) {
          camTw.k = Math.min(1, camTw.k + dt / 1.1); const e = easeIO(camTw.k);
          ctx.camera.position.lerpVectors(camTw.p0, camTw.p1, e); ctx.controls.target.lerpVectors(camTw.t0, camTw.t1, e);
          if (camTw.k >= 1) camTw = null;
        }
        // the sliders F, d belong to the selected bolt
        const want = st.sel2 ? 2 : 1;
        if (!wheel) {
          if (want !== cur) { cur = want; st.F = Fk(cur); st.d = dk(cur); ctx.repaint(); }
          else { st['F' + cur] = st.F; st['d' + cur] = st.d; }
        } else if (st.d < .2 || st.d > .8) { st.d = clamp(st.d, .2, .8); ctx.repaint(); }

        /* ---- bolts ---- */
        B.forEach(b => {
          const F = Fk(b.k), d = dk(b.k), on = st.push && F > 0, G = on ? torque(F, d) : 0;
          b.w += (K * G - b.w) * Math.min(1, dt * 4); b.th += b.w * dt;
          b.sel.visible = b.k === cur;
          b.bolt.rotation.y = b.th;
          const L = Math.max(d * SC, .001); b.rod.scale.y = L; b.rod.visible = d > .004;
          const c = Math.cos(b.th), s = Math.sin(b.th);
          E1.set(c, 0, -s); E2.set(-s, 0, -c);      // along the rod; the force at its +end (turns it opposite to the clock hands, from above)
          // a single force pushes the axis toward the force's direction
          T.copy(E2).multiplyScalar(on && st.one ? .14 * F / 60 : 0);
          b.tilt.lerp(T, Math.min(1, dt * 5));
          const ang = b.tilt.length(); if (ang > 1e-5) { T.crossVectors(UP, b.tilt).normalize(); b.lean.quaternion.setFromAxisAngle(T, ang); } else b.lean.quaternion.identity();
          const sub2 = Math.abs(st.F1 - st.F2) > .01 && b.k === 2;
          const len = .4 + F / 60 * 2.0;
          b.lean.updateMatrixWorld(true);
          [1, -1].forEach((sg, i) => {
            const show = on && (i === 0 || !st.one) && d > .004;
            const a = b.arrows[i], l = b.loas[i], lb = b.labs[i];
            a.visible = l.visible = show; lb.s1.visible = show && !sub2; lb.s2.visible = show && sub2;
            if (!show) return;
            P.set(0, YR - YB, 0).addScaledVector(E1, sg * L / 2); b.lean.localToWorld(P); P.sub(boltScene.position);
            Dv.copy(E2).multiplyScalar(sg);
            a.position.copy(P); a.quaternion.setFromUnitVectors(UP, Dv); a.setLen(len);
            l.position.copy(P); l.quaternion.copy(a.quaternion);
            lb.s1.position.copy(P).addScaledVector(Dv, len + .5); lb.s2.position.copy(lb.s1.position);
          });
          // d: between the two lines of action, along the rod, a little above it
          A2.set(b.x, YR + .32, 0).addScaledVector(E1, -L / 2); B2.set(b.x, YR + .32, 0).addScaledVector(E1, L / 2);
          b.dim.set(A2, B2); b.dim.visible = b.dim.visible && on && !st.one;
          b.dl.visible = b.dim.visible; b.dl.position.set(b.x, YR + .62, 0);
        });

        /* ---- wheel ---- */
        {
          const F = st.F, d = st.d, on = wheel && st.push && F > 0, G = on ? torque(F, d) : 0, R = d * SWH / 2;
          wW += (K * 1.6 * G - wW) * Math.min(1, dt * 4); wTh += wW * dt;
          const lim = 3 * Math.PI; if (Math.abs(wTh) > lim) { wTh = Math.sign(wTh) * lim; wW = 0; }
          wRot.rotation.z = wTh;
          rim.scale.set(R, R, R); rim.scale.z = 1;
          spokes.forEach(s => { s.scale.x = R - .3; s.position.set(Math.cos(s.userData.a) * (R + .3) / 2, Math.sin(s.userData.a) * (R + .3) / 2, 0); s.rotation.z = s.userData.a; });
          T.set(0, on && st.one ? .16 * F / 60 : 0, 0); wShift.lerp(T, Math.min(1, dt * 5));
          wRot.position.copy(wShift);
          const len = .4 + F / 60 * 1.8;
          [1, -1].forEach((sg, i) => {
            const show = on && (i === 0 || !st.one);
            wArrows[i].visible = wLoas[i].visible = wLabs[i].visible = show; if (!show) return;
            P.set(sg * R, 0, .14).add(wShift); Dv.set(0, sg, 0);
            wArrows[i].position.copy(P); wArrows[i].quaternion.setFromUnitVectors(UP, Dv); wArrows[i].setLen(len);
            wLoas[i].position.copy(P); wLoas[i].quaternion.copy(wArrows[i].quaternion);
            wLabs[i].position.copy(P).addScaledVector(Dv, len + .5).x += sg * .25;
          });
          A2.set(-R, 0, .16).add(wShift); B2.set(R, 0, .16).add(wShift);
          wDim.set(A2, B2); wDim.visible = wDim.visible && on && !st.one;
          wDl.visible = wDim.visible; wDl.position.set(-R / 2, .3, .2).add(wShift);
        }
      },
    };
    return sim;
  },
};
