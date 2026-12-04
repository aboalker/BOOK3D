import { THREE, RoundedBoxGeometry, V, mat, named, makeBeaker, makeTestTube, LIQ, glassMat, liquidMat } from '../chem.js';
import { shadows, easeIO } from '../core.js';
import { camTween } from './energy.js';

/*
 * «الكشف عن الحموض والأسس» with litmus («عبّاد الشّمس»), and the neutralisation that prepares a salt
 * (book pp 119, 127, 128, 147-148). Four scenes (st.scene), switched in place:
 *   acid  p119 «الكشف عن الحموض»: 5 mL of HCl and of vinegar (حمض الخلّ); the student dips a litmus paper in each
 *   base  p127 «الكشف عن الأسس»: same with NaOH and NH₄OH
 *   home  p128 activity: three test tubes of distilled water; dissolve toothpaste, soap, an antacid tablet, then put
 *         a violet litmus paper in each. The book leaves «ماذا ألاحظ؟ وماذا أستنتج؟» to the student: the lab shows the
 *         papers but never writes the conclusion.
 *   neut  p147 «التفاعل الأوّل» (أجرّب وأستنتج): beaker 1 10 mL NaOH + a drop of litmus solution; beaker 2 10 mL HCl
 *         + a drop; beaker 3 5 mL HCl, then 5 mL NaOH added from a graduated dropper the student taps (0.5 mL per tap),
 *         then a drop of litmus. The «أستنتج» of p148 (violet colour, the equation) is shown at the end.
 * Paper colours as the book draws them: violet (lilac) paper, red in acids, blue in bases. The wet colour climbs the
 * paper above the liquid (capillary wicking).
 */
const LRI = '⁦', PDI = '⁩', eq = s => LRI + s + PDI;
const PAPER = new THREE.Color(0xb9a0da), WETV = new THREE.Color(LIQ.neutralLitmus);
const RED = new THREE.Color(LIQ.acidLitmus), BLUE = new THREE.Color(LIQ.baseLitmus), WATER = new THREE.Color(LIQ.water);

const SOLS = {
  acid: [{ name: 'محلول حمض كلور الماء', tag: 'HCl' }, { name: 'محلول حمض الخلّ', tag: 'CH_3COOH' }],
  base: [{ name: 'محلول هدروكسيد الصّوديوم', tag: 'NaOH' }, { name: 'محلول هدروكسيد الأمونيوم', tag: 'NH_4OH' }],
};
const HOME = [
  { prop: 'معجون الأسنان', tube: 'الأنبوب الأوّل', col: 0xf1efe9 },
  { prop: 'صابون', tube: 'الأنبوب الثّاني', col: 0xe6ecee },
  { prop: 'دواء مضادّ للحموضة', tube: 'الأنبوب الثّالث', col: 0xf1efe9 },
];
const CAP = {
  acid: 'آخذ 5 mL من محلول حمض كلور الماء وأغمس بها ورقة عبّاد الشّمس. ماذا ألاحظ؟ أكرّر التّجربة مع محلول حمض الخلّ. ماذا ألاحظ؟ (أضغط على الكأس لأغمس فيها الورقة.)',
  base: 'آخذ 5 mL من محلول هدروكسيد الصّوديوم وأغمس بها ورقة عبّاد الشّمس. ماذا ألاحظ؟ أكرّر التّجربة مع محلول هدروكسيد الأمونيوم. ماذا ألاحظ؟ (أضغط على الكأس لأغمس فيها الورقة.)',
  home: 'ثلاثة أنابيب اختبار تحوي ماءً مقطّراً: أذيب قليلاً من معجون الأسنان في الأوّل، وقليلاً من الصّابون في الثّاني، وحبّة الدواء في الثّالث، ثمّ أضع ورقة عبّاد الشّمس البنفسجيّة في كلٍّ منها. ماذا ألاحظ؟ وماذا أستنتج؟',
  neut: 'محلولان متساويان في التّركيز لكلٍّ من حمض كلور الماء وهدروكسيد الصّوديوم، ومشعر عبّاد الشّمس، وثلاثة بيشرات. أتّبع خطوات التّجربة بالتّرتيب: ماذا ألاحظ في كلّ بيشر؟',
};

function applyVariant(L, st) { const v = st.variant && L.variants?.[st.variant]; if (v) Object.assign(st, structuredClone(v.state)); delete st.variant; }

/** Small folded paper card standing on the table (tent card). Each line is measured and its font shrunk to fit the
 *  card width with padding; `_n` makes n a lowered subscript (CH_3COOH). Drawn at 2x for crisp text. Depth-tested, so it
 *  never covers the glassware. card.set(lines) redraws. Origin at the table, centred. */
function makeCard(lines, { w = 320, h = 110, height = .1, size = 48 } = {}) {
  const R = 2, cv = document.createElement('canvas'); cv.width = w * R; cv.height = h * R; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const FONT = '"IBM Plex Sans Arabic", "Segoe UI", sans-serif';
  const rr = (x, y, ww, hh, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + ww, y, x + ww, y + hh, r); c.arcTo(x + ww, y + hh, x, y + hh, r); c.arcTo(x, y + hh, x, y, r); c.arcTo(x, y, x + ww, y, r); c.closePath(); };
  const segs = s => { const out = []; let buf = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '_' && i + 1 < s.length) { if (buf) out.push({ t: buf }); buf = ''; out.push({ t: s[++i], sub: true }); } else buf += s[i]; } if (buf) out.push({ t: buf }); return out; };
  const fitLine = (s, cx, cy, px, maxW, weight) => {
    c.fillStyle = '#14231E'; c.textBaseline = 'middle';
    if (/[؀-ۿ]/.test(s)) {
      c.font = `${weight} ${px}px ${FONT}`; const tw = c.measureText(s).width || 1;
      if (tw > maxW) { px = Math.floor(px * maxW / tw); c.font = `${weight} ${px}px ${FONT}`; }
      c.direction = 'rtl'; c.textAlign = 'center'; c.fillText(s, cx, cy); c.direction = 'ltr'; return;
    }
    const parts = segs(s), measure = p => { let W = 0; parts.forEach(q => { c.font = `${weight} ${q.sub ? Math.round(p * .66) : p}px ${FONT}`; q.w = c.measureText(q.t).width || 0; W += q.w; }); return W; };
    let W = measure(px); if (W > maxW) { px = Math.floor(px * maxW / W); W = measure(px); }
    let x = cx - W / 2; c.textAlign = 'left';
    parts.forEach(q => { c.font = `${weight} ${q.sub ? Math.round(px * .66) : px}px ${FONT}`; c.fillText(q.t, x, q.sub ? cy + px * .28 : cy); x += q.w; });
  };
  let last = null;
  const draw = ls => {
    ls = [].concat(ls).filter(x => x); const key = ls.join('|'); if (key === last) return; last = key;
    const W = cv.width, H = cv.height, pad = 18 * R, padY = 10 * R;
    c.clearRect(0, 0, W, H);
    rr(2 * R, 2 * R, W - 4 * R, H - 4 * R, 14 * R); c.fillStyle = '#faf9f4'; c.fill();
    c.strokeStyle = 'rgba(20,35,30,.22)'; c.lineWidth = 1.5 * R; c.stroke();
    const n = Math.max(1, ls.length), lh = (H - 2 * padY) / n;
    ls.forEach((s, i) => fitLine(s, W / 2, padY + lh * (i + .5) + R, Math.round(Math.min(size * R, lh * .72)), W - 2 * pad, n > 1 && i === 0 ? 600 : 500));
    tex.needsUpdate = true;
  };
  draw(lines);
  const H = height, Wd = height * w / h, a = .36, g = new THREE.Group();
  const front = new THREE.Mesh(new THREE.PlaneGeometry(Wd, H), new THREE.MeshStandardMaterial({ map: tex, roughness: .85, alphaTest: .4 }));
  front.rotation.x = -a; front.position.set(0, H * Math.cos(a) / 2 + .003, H * Math.sin(a) / 2);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(Wd * .94, H * .94), mat(0xe9e5da, { roughness: .9, side: THREE.DoubleSide }));
  back.rotation.x = a; back.position.set(0, H * Math.cos(a) / 2, -H * Math.sin(a) / 2);
  g.add(front, back); g.set = draw;
  return g;
}
const hex = c => '#' + c.getHexString();

/** Litmus paper strip held by a small wooden clip. Origin at the clip; the paper hangs down (-y). */
function makeStrip(len = .42, w = .06) {
  const g = named(new THREE.Group(), 'ورقة عبّاد الشّمس');
  const cv = document.createElement('canvas'); cv.width = 16; cv.height = 128; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(w, len), new THREE.MeshStandardMaterial({ map: tex, roughness: .92, side: THREE.DoubleSide }));
  paper.position.y = -len / 2 - .02; g.add(paper);
  const wood = mat(0xb98a5a, { roughness: .75 });
  const clip = named(new THREE.Group(), 'ملقط'); g.add(clip);
  [-.017, .017].forEach(z => { const j = new THREE.Mesh(new RoundedBoxGeometry(w + .05, .09, .025, 2, .008), wood); j.position.set(0, .01, z); clip.add(j); });
  const spring = new THREE.Mesh(new THREE.TorusGeometry(.02, .005, 6, 16), mat(0x9aa2a8, { metalness: .8, roughness: .3 })); spring.position.y = .03; clip.add(spring);
  const S = { g, len, wet: 0, k: 0, target: WETV.clone(), last: '', t: 0, dip: false, wetMax: 0, done: false };
  const cur = new THREE.Color();
  S.draw = () => {
    cur.copy(WETV).lerp(S.target, S.k);
    const px = Math.round(S.wet * 128), key = px + hex(cur);
    if (key === S.last) return; S.last = key;
    c.fillStyle = hex(PAPER); c.fillRect(0, 0, 16, 128);
    if (px > 0) {
      c.fillStyle = hex(cur); c.fillRect(0, 128 - px, 16, px);
      c.globalAlpha = .45; c.fillRect(0, Math.max(0, 128 - px - 6), 16, 6); c.globalAlpha = 1;
    }
    tex.needsUpdate = true;
  };
  S.draw();
  return S;
}

/** Moves a strip from above a vessel down into the liquid, then wets and colours it. */
function stepStrip(S, dt, up, down, surface, target) {
  if (!S.dip) { S.g.position.y = up; S.g.rotation.z = 0; return; }
  S.t += dt; const e = easeIO(Math.min(1, S.t / .8));
  S.g.position.y = up + (down - up) * e; S.g.rotation.z = .07 * e;
  if (S.t > .8) {
    const bottom = down - .02 - S.len;
    S.wetMax = Math.min(.95, (surface - bottom + .1) / S.len);
    S.target.copy(target);
    S.wet = Math.min(S.wetMax, S.wet + dt * .22);
    S.k = Math.min(1, S.k + dt * 1.1);
    if (S.wet >= S.wetMax - .001 && S.k >= 1) S.done = true;
  }
  S.draw();
}

/* ---------------- the lab ---------------- */
const LAB = {
  id: 'acidbase', tab: 'مشعر عبّاد الشّمس',
  title: 'الكشف عن الحموض والأسس',
  lead: 'تتغيّر ألوان ورقة عبّاد الشّمس (أو محلوله) بحسب نوع المحلول الّذي توضع فيه. أغمس الورقة في المحاليل، وأضيف قطرات المشعر، وألاحظ اللّون.',
  caption: CAP.acid,
  state: { scene: 'acid' },
  ctl: [], sw: [],
  act: [
    { l: 'أغمس ورقة عبّاد الشّمس في محلول حمض كلور الماء', fn: 'dipAcid1', show: st => st.scene === 'acid' },
    { l: 'أكرّر التّجربة مع محلول حمض الخلّ', fn: 'dipAcid2', show: st => st.scene === 'acid' },
    { l: 'أغمس ورقة عبّاد الشّمس في محلول هدروكسيد الصّوديوم', fn: 'dipBase1', show: st => st.scene === 'base' },
    { l: 'أكرّر التّجربة مع محلول هدروكسيد الأمونيوم', fn: 'dipBase2', show: st => st.scene === 'base' },
    { l: 'أذيب قليلاً من معجون الأسنان في الأنبوب الأوّل', fn: 'dissolve1', show: st => st.scene === 'home' },
    { l: 'أذيب قليلاً من الصّابون في الأنبوب الثّاني', fn: 'dissolve2', show: st => st.scene === 'home' },
    { l: 'أذيب حبّة الدواء في الأنبوب الثّالث', fn: 'dissolve3', show: st => st.scene === 'home' },
    { l: 'أضع ورقة عبّاد الشّمس البنفسجيّة في كلٍّ من المحاليل', fn: 'dipHome', show: st => st.scene === 'home' },
    { l: 'أضيف قطرة من محلول عبّاد الشّمس إلى البيشر الأوّل', fn: 'litmus1', show: st => st.scene === 'neut' },
    { l: 'أضيف قطرة من محلول عبّاد الشّمس إلى البيشر الثّاني', fn: 'litmus2', show: st => st.scene === 'neut' },
    { l: 'أضيف 0.5 mL من محلول هدروكسيد الصّوديوم إلى البيشر الثّالث', fn: 'addNaOH', show: st => st.scene === 'neut' },
    { l: 'أضيف قطرة من محلول عبّاد الشّمس إلى البيشر الثّالث', fn: 'litmus3', show: st => st.scene === 'neut' },
    { l: 'أعيد التّجربة', fn: 'again' },
    { l: 'الكشف عن الحموض', fn: 'goAcid', show: st => st.scene !== 'acid' },
    { l: 'الكشف عن الأسس', fn: 'goBase', show: st => st.scene !== 'base' },
    { l: 'الأسس في حياتنا', fn: 'goHome', show: st => st.scene !== 'home' },
    { l: 'تحضير ملح بتفاعل التّعديل', fn: 'goNeut', show: st => st.scene !== 'neut' },
  ],
  goal: null,
  variants: {
    acid: { state: { scene: 'acid' }, caption: CAP.acid },
    base: { state: { scene: 'base' }, caption: CAP.base },
    home: { state: { scene: 'home' }, caption: CAP.home },
    neut: { state: { scene: 'neut' }, caption: CAP.neut },
  },

  build(g, st, ctx) {
    applyVariant(LAB, st);
    if (!CAP[st.scene]) st.scene = 'acid';
    const cam = camTween(ctx);
    let root = null, sceneKey = null, S = null;   // S: per-scene live objects

    const clear = () => {
      if (!root) return; g.remove(root);
      root.traverse(o => { o.geometry?.dispose?.(); if (o.material) [].concat(o.material).forEach(m => { m.map?.dispose?.(); m.dispose(); }); });
    };
    // framing: target shifted left because the side panel covers the left ~27% of the canvas on laptops
    const view = k => ({ acid: { cam: [-.25, 1.5, 3.0], target: [-.45, .5, .2] }, base: { cam: [-.25, 1.5, 3.0], target: [-.45, .5, .2] }, home: { cam: [-.2, 1.75, 3.2], target: [-.4, .6, .2] }, neut: { cam: [-.3, 2.45, 5.0], target: [-.65, .8, .2] } })[k];

    /* ----- acid / base: two beakers, one strip each ----- */
    function buildDip(kind) {
      const out = { kind, cups: [] };
      SOLS[kind].forEach((s, i) => {
        const x = i === 0 ? .62 : -.62;                 // first solution on the right, as the book reads
        const b = makeBeaker({ r: .27, h: .6 }); named(b, `بيشر فيه 5 mL من ${s.name}`); b.position.x = x; b.setLevel(.55); b.setColor(LIQ.water); root.add(b);
        named(b.liquid, s.name);
        b.traverse(o => { o.userData.tapIx = i; });
        const card = makeCard([s.name, s.tag], { w: 440, h: 170, height: .13, size: 50 }); named(card, s.name); card.position.set(x, 0, .5); root.add(card);
        card.traverse(o => { o.userData.tapIx = i; });
        const strip = makeStrip(); strip.g.position.set(x, 1.1, 0); root.add(strip.g);
        strip.g.traverse(o => { o.userData.tapIx = i; });
        out.cups.push({ b, strip, x });
      });
      return out;
    }
    /* ----- home: three test tubes in a rack ----- */
    function buildHome() {
      const out = { tubes: [] };
      const wood = mat(0xa8784e, { roughness: .7 });
      const rack = named(new THREE.Group(), 'حامل أنابيب الاختبار'); root.add(rack);
      const base = new THREE.Mesh(new RoundedBoxGeometry(1.35, .05, .32, 2, .02), wood); base.position.y = .025; rack.add(base);
      const top = new THREE.Mesh(new RoundedBoxGeometry(1.35, .04, .32, 2, .015), wood); top.position.y = .42; rack.add(top);
      [-.65, .65].forEach(x => { const p = new THREE.Mesh(new RoundedBoxGeometry(.05, .42, .3, 2, .015), wood); p.position.set(x, .22, 0); rack.add(p); });
      HOME.forEach((h, i) => {
        const x = [.42, 0, -.42][i];
        const t = makeTestTube(); named(t, `${h.tube}: ماء مقطّر`); t.position.set(x, .05, 0); t.setLevel(.5); t.setColor(LIQ.water); root.add(t);
        named(t.liquid, 'ماء مقطّر');
        t.traverse(o => { o.userData.tapIx = i; });
        const tag = makeCard([h.tube, 'ماء مقطّر'], { w: 380, h: 170, height: .115, size: 48 }); named(tag, h.tube); tag.position.set(x, 0, .3); root.add(tag);
        const strip = makeStrip(.58, .035); strip.g.position.set(x, 1.3, 0); root.add(strip.g);
        // the product on the bench in front of its tube
        let prop;
        if (i === 0) {
          prop = named(new THREE.Group(), h.prop);
          const body = new THREE.Mesh(new THREE.CapsuleGeometry(.045, .2, 6, 14), mat(0xf2f2ef, { roughness: .5 })); body.rotation.z = Math.PI / 2; body.scale.set(1, 1, .6); prop.add(body);
          const band = new THREE.Mesh(new THREE.CylinderGeometry(.047, .047, .06, 16), mat(0x2f6fb5, { roughness: .5 })); band.rotation.z = Math.PI / 2; band.position.x = .03; band.scale.set(1, 1, .62); prop.add(band);
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .05, 14), mat(0xd8352a, { roughness: .5 })); cap.rotation.z = Math.PI / 2; cap.position.x = -.16; prop.add(cap);
          prop.position.set(x, .045, .62);
        } else if (i === 1) {
          prop = named(new THREE.Mesh(new RoundedBoxGeometry(.2, .07, .12, 3, .03), mat(0xd9e6c8, { roughness: .6 })), h.prop); prop.position.set(x, .035, .62);
        } else {
          prop = named(new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .02, 24), mat(0xf6f6f2, { roughness: .7 })), h.prop); prop.position.set(x, .01, .62);
        }
        root.add(prop); prop.traverse(o => { o.userData.tapIx = i; });
        const blob = new THREE.Mesh(new THREE.SphereGeometry(i === 2 ? .045 : .03, 12, 8), mat(i === 1 ? 0xd9e6c8 : 0xf4f4f0, { roughness: .6 })); blob.visible = false; root.add(blob);
        out.tubes.push({ t, tag, strip, prop, blob, x, done: false, anim: -1, mix: 0, col: new THREE.Color(h.col) });
      });
      return out;
    }
    /* ----- neut: three beakers, litmus bottle with dropper, graduated dropper of NaOH ----- */
    function buildNeut() {
      const out = { cups: [], drops: [], plumes: [], added: 0, busy: null };
      const defs = [
        { x: -1.05, n: 'البيشر الأوّل', f: 'NaOH', name: 'محلول هدروكسيد الصّوديوم', mL: 10 },
        { x: 0, n: 'البيشر الثّاني', f: 'HCl', name: 'محلول حمض كلور الماء', mL: 10 },
        { x: 1.05, n: 'البيشر الثّالث', f: 'HCl', name: 'محلول حمض كلور الماء', mL: 5 },
      ];
      defs.forEach((d, i) => {
        const b = makeBeaker({ r: .3, h: .62 }); named(b, d.n); b.position.x = d.x; b.setLevel(.55 * d.mL / 10); b.setColor(LIQ.water); root.add(b);
        named(b.liquid, `${d.mL} mL من ${d.name}`);
        b.traverse(o => { o.userData.tapIx = i; });
        const tag = makeCard([d.n, d.f], { w: 320, h: 170, height: .13, size: 50 }); named(tag, d.n); tag.position.set(d.x, 0, .5); root.add(tag);
        const plume = new THREE.Mesh(new THREE.SphereGeometry(.1, 20, 14), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .4, transparent: true, opacity: 0, depthWrite: false })); plume.position.set(d.x, .2, 0); plume.visible = false; root.add(plume);
        out.cups.push({ b, tag, d, lit: false, mix: 0, col: WATER.clone(), plume, pt: -1 });
      });
      // litmus solution bottle with its dropper
      const bottle = named(new THREE.Group(), 'محلول عبّاد الشّمس'); bottle.position.set(-.45, 0, .75); root.add(bottle);
      const pts = []; for (let k = 0; k <= 12; k++) { const y = k / 12 * .32; pts.push(new THREE.Vector2(y < .22 ? .1 : .1 - (y - .22) * .55, y)); }
      bottle.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 28), glassMat()));
      const bl = new THREE.Mesh(new THREE.CylinderGeometry(.092, .092, .17, 28), liquidMat(LIQ.neutralLitmus)); bl.position.y = .09; bottle.add(bl);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .04, 20), mat(0x2b2d2f, { roughness: .6 })); neck.position.y = .33; bottle.add(neck);
      const pip = named(new THREE.Group(), 'قطّارة'); root.add(pip);
      const ptube = new THREE.Mesh(new THREE.CylinderGeometry(.012, .006, .3, 12), glassMat()); ptube.position.y = .15; pip.add(ptube);
      const pliq = new THREE.Mesh(new THREE.CylinderGeometry(.009, .005, .12, 10), liquidMat(LIQ.neutralLitmus)); pliq.position.y = .07; pip.add(pliq);
      const bulb = new THREE.Mesh(new THREE.CapsuleGeometry(.03, .06, 6, 12), mat(0x3a3f44, { roughness: .7 })); bulb.position.y = .34; pip.add(bulb);
      const pipHome = V(-.45, .2, .75); pip.position.copy(pipHome);
      bottle.traverse(o => { o.userData.tapLit = true; }); pip.traverse(o => { o.userData.tapLit = true; });
      // graduated dropper of NaOH on a stand above beaker 3
      const steel = mat(0x9aa2a8, { metalness: .8, roughness: .3 });
      const stand = named(new THREE.Group(), 'حامل'); root.add(stand);
      const sb = new THREE.Mesh(new RoundedBoxGeometry(.5, .04, .4, 2, .015), mat(0x3a3f44, { roughness: .5 })); sb.position.set(1.65, .02, -.25); stand.add(sb);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, 2.2, 12), steel); rod.position.set(1.75, 1.1, -.3); stand.add(rod);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .72, 10), steel); arm.rotation.z = Math.PI / 2; arm.position.set(1.4, 1.55, -.3); stand.add(arm);
      const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .3, 10), steel); arm2.rotation.x = Math.PI / 2; arm2.position.set(1.05, 1.55, -.15); stand.add(arm2);
      const bur = named(new THREE.Group(), 'قطّارة مدرّجة فيها محلول هدروكسيد الصّوديوم'); bur.position.set(1.05, 0, 0); root.add(bur);
      const bt = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 1.0, 20, 1, true), glassMat()); bt.position.y = 1.5; bur.add(bt);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(.035, .006, .14, 16, 1, true), glassMat()); tip.position.y = .93; bur.add(tip);
      const cock = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, .12, 10), mat(0x2b5f9e, { roughness: .4 })); cock.rotation.z = Math.PI / 2; cock.position.y = 1.03; bur.add(cock);
      for (let k = 1; k < 10; k++) { const m = new THREE.Mesh(new THREE.BoxGeometry(.03, .003, .003), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .7 })); m.position.set(0, 1.05 + k * .09, .036); bur.add(m); }
      const bliq = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 1, 16), liquidMat(LIQ.water)); bur.add(bliq);
      const hit = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, 1.3, 10), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })); hit.position.y = 1.4; bur.add(hit);
      bur.traverse(o => { o.userData.tapBur = true; });
      out.setBur = () => { const h = .85 * (1 - out.added / 10); bliq.scale.y = Math.max(.001, h); bliq.position.y = 1.07 + h / 2; };
      out.setBur();
      out.pip = pip; out.pipHome = pipHome; out.bulb = bulb;
      // falling drops (reused)
      for (let k = 0; k < 4; k++) { const d = new THREE.Mesh(new THREE.SphereGeometry(.014, 10, 8), liquidMat(LIQ.water)); d.visible = false; root.add(d); out.drops.push({ m: d, on: false }); }
      return out;
    }

    const mount = moveCam => {
      clear(); root = new THREE.Group(); g.add(root); sceneKey = st.scene;
      S = st.scene === 'home' ? buildHome() : st.scene === 'neut' ? buildNeut() : buildDip(st.scene);
      shadows(root);
      if (moveCam) { const v = view(st.scene); cam.go(v.cam, v.target); ctx.setCaption?.(CAP[st.scene]); }
    };
    mount(false);

    /* ----- actions ----- */
    const dip = i => { if ((st.scene === 'acid' || st.scene === 'base') && S.cups[i] && !S.cups[i].strip.dip) { S.cups[i].strip.dip = true; S.cups[i].strip.t = 0; } };
    const dissolve = i => { if (st.scene !== 'home') return; const T = S.tubes[i]; if (!T || T.done || T.anim >= 0 || T.strip.dip) return; T.anim = 0; };
    const dipHome = () => { if (st.scene !== 'home') return; S.tubes.forEach(T => { if (!T.strip.dip && T.anim < 0) { T.strip.dip = true; T.strip.t = 0; } }); };
    const fall = (x, y0, y1, col, cb) => { const d = S.drops.find(q => !q.on); if (!d) return false; d.on = true; d.m.visible = true; d.m.material.color.set(col); d.m.position.set(x, y0, 0); d.y1 = y1; d.v = 0; d.cb = cb; return true; };
    const litmus = i => {
      if (st.scene !== 'neut' || S.busy) return; const C = S.cups[i]; if (!C || C.lit) return;
      S.busy = { kind: 'pip', i, t: 0, dropped: false };
    };
    const addNaOH = () => {
      if (st.scene !== 'neut' || S.busy || S.added >= 5) return;
      S.busy = { kind: 'bur', t: 0, n: 0 };
    };
    const go = k => { if (st.scene === k) return; st.scene = k; mount(true); };

    const neutTarget = C => (C.d.f === 'NaOH' ? BLUE : C.d.x > .5 ? (S.added >= 5 ? WETV : RED) : RED);

    const v0 = view(st.scene);
    return {
      floor: 0, cam: v0.cam, target: v0.target,
      dipAcid1() { if (st.scene === 'acid') dip(0); }, dipAcid2() { if (st.scene === 'acid') dip(1); },
      dipBase1() { if (st.scene === 'base') dip(0); }, dipBase2() { if (st.scene === 'base') dip(1); },
      dissolve1() { dissolve(0); }, dissolve2() { dissolve(1); }, dissolve3() { dissolve(2); }, dipHome,
      litmus1() { litmus(0); }, litmus2() { litmus(1); }, litmus3() { litmus(2); }, addNaOH,
      again() { mount(false); },
      goAcid() { go('acid'); }, goBase() { go('base'); }, goHome() { go('home'); }, goNeut() { go('neut'); },
      onTap(hit) {
        let o = hit.object; const u = o.userData;
        if (st.scene === 'neut') {
          if (u.tapBur) { addNaOH(); return true; }
          if (u.tapLit) { const i = S.cups.findIndex(C => !C.lit && (C.d.x < .5 || S.added >= 5)); if (i >= 0) litmus(i); return true; }
          if (u.tapIx !== undefined) { litmus(u.tapIx); return true; }
          return false;
        }
        if (u.tapIx === undefined) return false;
        if (st.scene === 'home') { const T = S.tubes[u.tapIx]; if (T.done) dipHome(); else dissolve(u.tapIx); return true; }
        dip(u.tapIx); return true;
      },
      readout() {
        if (st.scene === 'acid' || st.scene === 'base') {
          const A = st.scene === 'acid', sol = SOLS[st.scene], c = S.cups;
          const n = c.filter(q => q.strip.dip).length, d0 = c[0].strip.done, d1 = c[1].strip.done;
          let note;
          const colour = A ? 'الأحمر' : 'الأزرق';
          if (!c[0].strip.dip && !c[1].strip.dip) note = `آخذ 5 mL من ${sol[0].name} وأغمس بها ورقة عبّاد الشّمس. ماذا ألاحظ؟`;
          else if (d0 && d1) note = A ? 'أستنتج: تلوّن المحاليل الحمضيّة ورقة عبّاد الشّمس باللّون الأحمر.' : 'أستنتج: تلوّن المحاليل الأساسيّة ورقة عبّاد الشّمس باللّون الأزرق.';
          else if ((d0 && c[1].strip.dip) || (d1 && c[0].strip.dip)) note = 'أراقب لون الجزء المغموس من الورقة...';
          else if (d0 || d1) note = `تلوّن الجزء المبلّل من الورقة باللّون ${colour}. أكرّر التّجربة مع ${(d0 ? sol[1] : sol[0]).name}. ماذا ألاحظ؟`;
          else note = 'أراقب لون الجزء المغموس من الورقة...';
          return { cap: 'عدد أوراق عبّاد الشّمس المغموسة', value: n, unit: '', formula: '', note, meter: n / 2 };
        }
        if (st.scene === 'home') {
          const T = S.tubes, nd = T.filter(q => q.done).length, dipped = T.some(q => q.strip.dip), all = T.every(q => q.strip.done);
          let note;
          if (dipped && all) note = 'أقارن لون كلّ ورقة بلونها البنفسجيّ قبل وضعها في المحلول. ماذا ألاحظ؟ وماذا أستنتج؟';
          else if (dipped) note = 'أراقب لون كلّ ورقة...';
          else { const i = T.findIndex(q => !q.done); note = i === 0 ? 'أذيب قليلاً من معجون الأسنان في الأنبوب الأوّل.' : i === 1 ? 'أذيب قليلاً من الصّابون في الأنبوب الثّاني.' : i === 2 ? 'أذيب حبّة الدواء في الأنبوب الثّالث.' : 'أضع ورقة عبّاد الشّمس البنفسجيّة في كلٍّ من المحاليل السّابقة.'; }
          return { cap: 'عدد المحاليل الّتي حضّرتها', value: nd, unit: '', formula: '', note, meter: nd / 3 };
        }
        // neut
        const [c1, c2, c3] = S.cups;
        const obs = [];
        if (c1.lit && c1.mix > .5) obs.push('تلوّن محلول هدروكسيد الصّوديوم في البيشر الأوّل باللّون الأزرق.');
        if (c2.lit && c2.mix > .5) obs.push('تلوّن محلول حمض كلور الماء في البيشر الثّاني باللّون الأحمر.');
        let next;
        if (!c1.lit) next = 'أضع 10 mL من محلول هدروكسيد الصّوديوم في البيشر الأوّل، ثمّ أضيف قطرة من محلول عبّاد الشّمس. ماذا ألاحظ؟';
        else if (!c2.lit) next = 'أضع 10 mL من محلول حمض كلور الماء في البيشر الثّاني، ثمّ أضيف قطرة من محلول عبّاد الشّمس. ماذا ألاحظ؟';
        else if (S.added < 5) next = 'أضيف 5 mL من محلول هدروكسيد الصّوديوم إلى 5 mL من محلول حمض كلور الماء في البيشر الثّالث: أضغط على القطّارة المدرّجة، كلّ ضغطة تضيف 0.5 mL.';
        else if (!c3.lit || c3.mix < .5) next = 'أضيف قطرة من محلول عبّاد الشّمس إلى البيشر الثّالث. ماذا ألاحظ؟';
        else next = `أستنتج: يُلوّن محلول ملح كلوريد الصّوديوم عبّاد الشّمس (أو ورقة عبّاد الشّمس) باللّون البنفسجيّ. والمعادلة المعبّرة عن التّفاعل: ${eq('NaOH(aq) + HCl(aq) → NaCl(aq) + H₂O(l)')}. يتشكّل الملح من تفاعل تعديل أساس مع حمض.`;
        return { cap: 'حجم محلول هدروكسيد الصّوديوم المضاف إلى البيشر الثّالث', value: S.added, unit: 'mL', formula: '', note: [...obs, next].join(' '), meter: S.added / 5 };
      },
      update(dt, time) {
        if (sceneKey !== st.scene) mount(true);
        cam.update(dt);
        if (st.scene === 'acid' || st.scene === 'base') {
          const tgt = st.scene === 'acid' ? RED : BLUE;
          S.cups.forEach(C => stepStrip(C.strip, dt, 1.1, .64, C.b.top(), tgt));
          return;
        }
        if (st.scene === 'home') {
          S.tubes.forEach((T, i) => {
            if (T.anim >= 0) {            // a little of the product goes into the tube, then dissolves
              T.anim += dt; const k = Math.min(1, T.anim / .9);
              const p0 = T.prop.position, top = V(T.x, .95, 0);
              T.blob.visible = k < 1;
              if (k < .6) T.blob.position.lerpVectors(V(p0.x, p0.y + .06, p0.z), top, easeIO(k / .6)).y += Math.sin(k / .6 * Math.PI) * .25;
              else T.blob.position.set(T.x, .95 - (k - .6) / .4 * .55, 0);
              if (i === 2) T.prop.visible = k < .3;
              if (k >= 1) { T.anim = -1; T.done = true; named(T.t, `${HOME[i].tube}: ${HOME[i].prop} مذاب في ماء مقطّر`); T.tag.set([HOME[i].tube, HOME[i].prop]); }
            }
            if (T.done && T.mix < 1) { T.mix = Math.min(1, T.mix + dt * .7); T.t.setColor(WATER.clone().lerp(T.col, T.mix)); T.t.setOpacity(.78 + .14 * T.mix); }
            stepStrip(T.strip, dt, 1.3, .86, .05 + T.t.top(), T.done ? BLUE : WETV);
          });
          return;
        }
        // neut: dropper of litmus, graduated dropper, drops, colours
        const B = S.busy;
        if (B && B.kind === 'pip') {
          B.t += dt; const C = S.cups[B.i], over = V(C.d.x, (B.i === 2 ? .8 : .78), .05);
          if (B.t < .7) { const e = easeIO(B.t / .7); S.pip.position.lerpVectors(S.pipHome, over, e); S.pip.position.y += Math.sin(e * Math.PI) * .35; }
          else if (B.t < 1.2) { S.pip.position.copy(over); S.bulb.scale.set(1, 1 - .3 * Math.sin((B.t - .7) / .5 * Math.PI), 1); if (!B.dropped && B.t > .9) { B.dropped = fall(C.d.x, over.y - .02, C.b.top() + .01, LIQ.neutralLitmus, () => { C.lit = true; C.pt = 0; C.plume.material.color.copy(neutTarget(C)); }); } }
          else if (B.t < 1.9) { const e = easeIO((B.t - 1.2) / .7); S.pip.position.lerpVectors(over, S.pipHome, e); S.pip.position.y += Math.sin(e * Math.PI) * .35; }
          else { S.pip.position.copy(S.pipHome); S.busy = null; }
        } else if (B && B.kind === 'bur') {
          B.t += dt; const C = S.cups[2];
          if (B.n < 3 && B.t > B.n * .16) { B.n++; const last = B.n === 3; fall(C.d.x, .84, C.b.top() + .01, LIQ.water, () => {
            if (!last) return;
            S.added = Math.min(5, +(S.added + .5).toFixed(1)); S.setBur(); C.b.setLevel(.55 * (5 + S.added) / 10);
            named(C.b.liquid, S.added >= 5 ? 'محلول ملح كلوريد الصّوديوم' : `5 mL من محلول حمض كلور الماء + ${S.added} mL من محلول هدروكسيد الصّوديوم`);
            if (S.added >= 5) C.tag.set([C.d.n, 'NaCl']);
            if (C.lit && S.added < 5) { C.pt = 0; C.plume.material.color.copy(BLUE); }   // the drop is blue where it falls, then mixes back
          }); }
          if (B.t > .8) S.busy = null;
        }
        S.drops.forEach(d => { if (!d.on) return; d.v += 9.8 * dt * .5; d.m.position.y -= d.v * dt; if (d.m.position.y <= d.y1) { d.on = false; d.m.visible = false; d.cb?.(); } });
        S.cups.forEach(C => {
          if (C.lit) C.mix = Math.min(1, C.mix + dt * .8);
          const want = WATER.clone().lerp(neutTarget(C), .8 * C.mix);
          C.col.lerp(want, Math.min(1, dt * 3)); C.b.setColor(C.col);
          if (C.pt >= 0) {
            C.pt += dt; const k = C.pt / 1.3;
            C.plume.visible = k < 1; C.plume.position.y = C.b.top() - .08 - k * .08;
            C.plume.scale.setScalar(.35 + k * 1.9); C.plume.material.opacity = .75 * (1 - k);
            if (k >= 1) C.pt = -1;
          }
        });
        S.pip.rotation.z = 0;
        void time;
      },
    };
  },
};

export default LAB;
