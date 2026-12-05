import { THREE, RoundedBoxGeometry, V, mat, wrapPi, easeIO, named, shadows, textSprite } from '../core.js';

/*
 * «مركز ثقل الجسم الصلب» (book pp 53-54).
 * scene 'plate'  (p53 «أجرّب وأستنتج»): an irregular wooden plate with holes on its edge hangs on a nail of a vertical
 *   metal stand. It swings about the nail as a real damped physical pendulum (time based) and settles with C under the nail.
 *   The plumb line hangs from the same point; «أرسم الخطّ» draws the vertical on the plate. Two lines meet at C; a third
 *   passes through C; the plate drilled at C and hung there stays in any position (book steps 1-6, one button each).
 * scene 'shapes' (p54 «نشاط» 1 and 2): homogeneous symmetric bodies; centre of symmetry, centre of gravity, hanging on an
 *   axis through C (neutral: stays where it stops). Set 2: ruler, cylinder, ring (C outside the material), ball.
 * Plate coordinates: body frame with the centre of gravity at the origin, 1 scene unit = 10 cm.
 */
const G = 10, UNIT = .1, DEG = 180 / Math.PI;
let S = null;   // live state of the last build (drives the per-scene getters below)

const VARIANTS = {
  plate: { state: { scene: 'plate', plumb: false }, caption: 'أتّبع خطوات العمل بالترتيب: الخطوة المظلّلة هي التالية. يمكنني أيضاً النقر على ثقب لأعلّق القطعة منه، وسحبها لأزيحها.' },
  shapes: { state: { scene: 'shapes', set: 1 }, caption: 'ألاحظ أشكال الأجسام المتجانسة والمتناظرة، ثم أتّبع الخطوات بالترتيب. انقر على جسم معلّق ليدور حول محوره.' },
  bodies: { state: { scene: 'shapes', set: 2 }, caption: 'أين يقع مركز ثقل كلّ من الأجسام الآتية؟ انقر على جسم لتختاره.' },
};

const TXT = {
  plate: {
    title: 'مركز ثقل الجسم الصلب',
    lead: 'أعلّق قطعة الخشب من أحد ثقوبها بمحور أفقيّ ثابت فتتأرجح ثم تستقرّ، وأرسم على سطحها خطاً مستقيماً منطبقاً على خيط المطمار، ثم أكرّر ذلك من ثقب آخر. نقطة تلاقي المستقيمات تسمّى مركز ثقل الجسم الصلب.',
    caption: VARIANTS.plate.caption,
    // the book's «خطوات العمل» 1-6, in its words (step 7 «أقترح اسماً...» is answered by the readout note)
    sw: [],
    act: [
      { l: '1. أعلّق قطعة الخشب من أحد الثقوب بمحور أفقيّ ثابت', fn: 'hangNext' },
      { l: '2. أعلّق خيط المطمار بنقطة التعليق ذاتها', fn: 'plumbOn' },
      { l: '3. أرسم على سطح قطعة الخشب خطاً مستقيماً منطبقاً على خيط المطمار', fn: 'drawLine' },
      { l: '4. أزيح قطعة الخشب وأتركها', fn: 'nudge' },
      { l: '5. أكرّر الخطوات السابقة بتغيير ثقب تعليق قطعة الخشب', fn: 'hangOther' },
      { l: '6. أثقب قطعة الخشب في نقطة تلاقي المستقيمات، وأعلّقها من تلك النقطة', fn: 'hangC' },
      { l: 'أعيد التجربة', fn: 'restart' },
    ],
  },
  shapes1: {
    title: 'مركز ثقل الأجسام المتجانسة والمتناظرة',
    lead: 'ألاحظ أشكال الأجسام المتجانسة والمتناظرة: الدائرة والمربّع والمستطيل والسلك. أحدّد مركز التناظر لكلّ منها، ثم أدلّ على مركز ثقله، ثم أعلّق الأجسام بمحور يمرّ من مراكز ثقلها.',
    caption: VARIANTS.shapes.caption,
    sw: [],
    act: [
      { l: 'أحدّد مركز التناظر', fn: 'showAxes' },
      { l: 'أدلّ على مركز الثقل', fn: 'showC' },
      { l: 'أعلّق الأجسام بمحور يمرّ من مراكز ثقلها', fn: 'mount' },
      { l: 'أعيد الأجسام إلى الطاولة', fn: 'unmount' },
    ],
  },
  shapes2: {
    title: 'أين يقع مركز الثقل؟',
    lead: 'مركز ثقل الجسم المتجانس والمتناظر ينطبق على مركز تناظره. أين يقع مركز ثقل كلّ من المسطرة والأسطوانة والحلقة والكرة؟',
    caption: VARIANTS.bodies.caption,
    sw: [],
    act: [
      { l: 'أحدّد مركز التناظر', fn: 'showAxes' },
      { l: 'أدلّ على مركز الثقل', fn: 'showC' },
    ],
  },
};
const txt = () => { const s = S || { scene: 'plate', set: 1 }; return s.scene === 'shapes' ? (s.set === 2 ? TXT.shapes2 : TXT.shapes1) : TXT.plate; };

/* ---------------- small helpers ---------------- */
const badge = (t, bg = '#2d2a6e') => { const s = textSprite(t, { size: 72, bg }); s.scale.setScalar(.34); return s; };
function woodTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d');
  c.fillStyle = '#c98642'; c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 46; i++) {
    c.strokeStyle = `rgba(112,62,24,${(.07 + Math.random() * .12).toFixed(2)})`; c.lineWidth = 1 + Math.random() * 2.4;
    const y = Math.random() * 256; c.beginPath(); c.moveTo(0, y);
    for (let x = 16; x <= 256; x += 16) c.lineTo(x, y + Math.sin(x * .03 + i) * 4);
    c.stroke();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(.45, .45);
  return t;
}
const cross = (ax, ay, bx, by) => ax * by - ay * bx;
/** area, centroid and polar second moment (about the centroid, per unit area) of a simple polygon */
function polyProps(P) {
  let A = 0, cx = 0, cy = 0, J = 0; const n = P.length;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = P[i], [x1, y1] = P[(i + 1) % n], c = x0 * y1 - x1 * y0;
    A += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c; J += c * (x0 * x0 + x0 * x1 + x1 * x1 + y0 * y0 + y0 * y1 + y1 * y1);
  }
  A /= 2; cx /= 6 * A; cy /= 6 * A; J /= 12;
  return { cx, cy, k2: J / A - (cx * cx + cy * cy) };
}
function inside(P, x, y) {
  let r = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, yi] = P[i], [xj, yj] = P[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) r = !r;
  }
  return r;
}
/** parts of the infinite line p + t d that lie on the plate: [[t0, t1], ...] */
function chords(P, px, py, dx, dy) {
  const ts = [];
  for (let i = 0; i < P.length; i++) {
    const [ax, ay] = P[i], [bx, by] = P[(i + 1) % P.length], ex = bx - ax, ey = by - ay;
    const den = cross(dx, dy, ex, ey); if (Math.abs(den) < 1e-9) continue;
    const t = cross(ax - px, ay - py, ex, ey) / den, s = cross(ax - px, ay - py, dx, dy) / den;
    if (s >= 0 && s < 1) ts.push(t);
  }
  ts.sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i + 1 < ts.length; i++) { const m = (ts[i] + ts[i + 1]) / 2; if (inside(P, px + m * dx, py + m * dy)) out.push([ts[i], ts[i + 1]]); }
  return out;
}
/** pointer drag on the canvas (capture phase, so OrbitControls does not rotate the view) */
function dragger(ctx, { start, move, end }) {
  const ray = new THREE.Raycaster(); let on = false;
  const down = e => { ctx.raycast(e, ray); if (!start(ray, e)) return; on = true; e.stopPropagation(); ctx.controls.enabled = false; ctx.canvas.setPointerCapture?.(e.pointerId); ctx.consumeClick(); };
  const mv = e => { if (!on) return; ctx.raycast(e, ray); move(ray, e); };
  const up = () => { if (!on) return; on = false; ctx.controls.enabled = true; end(); };
  ctx.canvas.addEventListener('pointerdown', down, true); ctx.canvas.addEventListener('pointermove', mv); ctx.canvas.addEventListener('pointerup', up);
  ctx.onDispose(() => { ctx.canvas.removeEventListener('pointerdown', down, true); ctx.canvas.removeEventListener('pointermove', mv); ctx.canvas.removeEventListener('pointerup', up); });
  return { active: () => on };
}

/* ======================= scene 1: the irregular plate (p53) ======================= */
const RAW = [[-.2, 1.8], [.55, 1.1], [.3, .85], [.75, .45], [1.45, 1.05], [1.75, .55], [.9, -.7], [.25, -1.35], [-.6, -1.1], [-1.6, -.55], [-1.25, .25], [-.7, .6], [-.95, .95]];
const HOLE_AT = { A: 0, B: 9, D: 5 };   // the book names A and B; the third hole (step 5) is labelled D here

function buildPlate(g, st, ctx) {
  const PIN = V(0, 4.9, 0), ZP = .1, T = .1, HR = .07;
  const props = polyProps(RAW);
  const P = RAW.map(([x, y]) => [x - props.cx, y - props.cy]);
  const K2 = props.k2 * UNIT * UNIT;
  const holes = {};
  for (const [k, i] of Object.entries(HOLE_AT)) { const [x, y] = P[i], r = Math.hypot(x, y); holes[k] = V(x * (1 - .27 / r), y * (1 - .27 / r), 0); }

  /* ---- stand («حامل شاقوليّ معدنيّ») with the nail («مسمار») as the fixed horizontal axis ---- */
  const steel = mat(0x8d949b, { metalness: .75, roughness: .35 });
  const STAND = 'حامل شاقوليّ معدنيّ';
  const base = named(new THREE.Mesh(new RoundedBoxGeometry(2.4, .24, 1.5, 4, .08), mat(0x6c737a, { metalness: .5, roughness: .45 })), STAND); base.position.set(0, .12, -.45); g.add(base);
  const rod = named(new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 5.2, 20), steel), STAND); rod.position.set(0, 2.84, -.6); g.add(rod);
  const knob = named(new THREE.Mesh(new THREE.SphereGeometry(.1, 16, 12), steel), STAND); knob.position.set(0, 5.44, -.6); g.add(knob);
  const arm = named(new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .58, 16), steel), STAND); arm.rotation.x = Math.PI / 2; arm.position.set(0, PIN.y, -.33); g.add(arm);
  const nailM = mat(0xc0c5ca, { metalness: .9, roughness: .25 });
  const nail = named(new THREE.Mesh(new THREE.CylinderGeometry(.032, .032, .56, 12), nailM), 'مسمار (محور أفقيّ ثابت)'); nail.rotation.x = Math.PI / 2; nail.position.set(0, PIN.y, .2); g.add(nail);
  const nailHead = named(new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, .03, 20), nailM), 'مسمار (محور أفقيّ ثابت)'); nailHead.rotation.x = Math.PI / 2; nailHead.position.set(0, PIN.y, .48); g.add(nailHead);

  /* ---- plumb line («خيط المطمار») ---- */
  const PL = 3.95, ZT = .3;
  const plumb = new THREE.Group(); plumb.position.set(PIN.x, PIN.y, ZT); g.add(plumb);
  const thread = named(new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, PL, 6), mat(0xf2efe6, { roughness: .9 })), 'خيط المطمار'); thread.position.y = -PL / 2; plumb.add(thread);
  const loop = named(new THREE.Mesh(new THREE.TorusGeometry(.05, .012, 8, 20), mat(0xf2efe6)), 'خيط المطمار'); loop.position.y = -.02; plumb.add(loop);
  const bob = named(new THREE.Mesh(new THREE.ConeGeometry(.12, .3, 24), mat(0xb08a3e, { metalness: .9, roughness: .3 })), 'ثقل خيط المطمار'); bob.rotation.x = Math.PI; bob.position.y = -PL - .12; plumb.add(bob);
  const bobCap = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, .06, 24), bob.material); bobCap.position.y = -PL + .06; named(bobCap, 'ثقل خيط المطمار'); plumb.add(bobCap);

  /* ---- the plate («قطعة خشب مستوية غير منتظمة الشكل مثقّبة بعدّة ثقوب على محيطها») ---- */
  const plate = new THREE.Group(); g.add(plate);
  const woodM = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: .7, color: 0xffffff });
  let drilledC = null;
  const plateGeo = () => {
    const shape = new THREE.Shape(P.map(([x, y]) => new THREE.Vector2(x, y)));
    const all = { ...holes }; if (drilledC) all.C = drilledC;
    for (const h of Object.values(all)) { const p = new THREE.Path(); p.absarc(h.x, h.y, HR, 0, Math.PI * 2, true); shape.holes.push(p); }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: true, bevelThickness: .015, bevelSize: .015, bevelSegments: 2, curveSegments: 14 });
    geo.translate(0, 0, -T / 2); return geo;
  };
  const plateMesh = named(new THREE.Mesh(plateGeo(), woodM), 'قطعة خشب مستوية غير منتظمة الشكل'); plateMesh.castShadow = plateMesh.receiveShadow = true; plate.add(plateMesh);
  const eyeM = mat(0x8a6a2c, { metalness: .8, roughness: .35 });
  const eyeGeo = new THREE.TorusGeometry(HR + .012, .014, 8, 24);
  const hitM = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
  const holeHits = [];
  const addHole = (k, h) => {
    const nm = k === 'C' ? 'ثقب في مركز الثقل C' : `الثقب ${k}`;
    [1, -1].forEach(s => { const e = named(new THREE.Mesh(eyeGeo, eyeM), nm); e.position.set(h.x, h.y, s * (T / 2 + .012)); plate.add(e); });
    const hit = named(new THREE.Mesh(new THREE.CircleGeometry(.24, 20), hitM), nm); hit.position.set(h.x, h.y, T / 2 + .03); hit.userData.hole = k; plate.add(hit); holeHits.push(hit);
    if (k !== 'C') {
      const r = Math.hypot(h.x, h.y), lb = badge(k); lb.position.set(h.x * (1 + .42 / r), h.y * (1 + .42 / r), .12); named(lb, nm); plate.add(lb);
    }
  };
  for (const [k, h] of Object.entries(holes)) addHole(k, h);
  // the drawn lines sit on the front face. That face is at T/2 + bevel (.015), so ZL must clear it, or the wood hides them
  const ZL = T / 2 + .026;
  const lineM = mat(0x4f4fc8, { roughness: .7 });   // the book's blue-violet line
  const lineGeo = new THREE.BoxGeometry(1, .05, .008);
  const linesG = new THREE.Group(); plate.add(linesG);
  const cMark = new THREE.Group(); cMark.visible = false; plate.add(cMark);
  const cDot = named(new THREE.Mesh(new THREE.SphereGeometry(.055, 18, 14), mat(0x22264f, { roughness: .4 })), 'مركز الثقل C'); cMark.add(cDot);
  const cLab = badge('C', '#b8432a'); cLab.position.set(.24, .24, .1); named(cLab, 'مركز الثقل C'); cMark.add(cLab);

  /* ---- state ---- */
  const TABLE = { pos: V(-3.4, T / 2 + .016, 1.5), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, .35)) };
  let mode = 'table', hole = null, th = 0, w = 0, tw = null, msg = null, lastTh = 0, nudged = false;
  st.plumb = false;
  const lines = []; let cPt = null, third = null;
  const hp = () => hole === 'C' ? drilledC : holes[hole];
  const th0 = h => -Math.PI / 2 - Math.atan2(-h.y, -h.x);
  const qz = new THREE.Quaternion(), zAx = V(0, 0, 1), tmp = V();
  const hangPose = (h, a) => { qz.setFromAxisAngle(zAx, a); tmp.set(h.x, h.y, 0).applyQuaternion(qz); return { pos: V(PIN.x - tmp.x, PIN.y - tmp.y, ZP), q: qz.clone() }; };
  const setPose = p => { plate.position.copy(p.pos); plate.quaternion.copy(p.q); };
  setPose(TABLE);
  const say = t => { msg = { t, k: 3.2 }; };
  const atRest = () => mode === 'hang' && !drag.active() && Math.abs(w) < .05 && (hole === 'C' || Math.abs(wrapPi(th - th0(hp()))) < .01);
  const goTo = (to, done) => { tw = { from: { pos: plate.position.clone(), q: plate.quaternion.clone() }, to, k: 0, done }; mode = 'tween'; };

  function hangFrom(k) {
    if (mode === 'tween' || (mode === 'hang' && hole === k)) return;
    const h = k === 'C' ? drilledC : holes[k];
    const a = mode === 'hang' ? th : th0(h) + .75; msg = null;
    st.plumb = false; nudged = false;   // a new hanging point: the book repeats steps 1-4 (hang, plumb line, line, nudge)
    goTo(hangPose(h, a), () => { mode = 'hang'; hole = k; th = a; w = 0; });
  }
  /** the first edge hole without a line that is not the current one (A, B, then D), else the one after the current */
  const ORDER = Object.keys(HOLE_AT);
  const nextHole = () => ORDER.find(k => k !== hole && !lines.some(l => l.key === k)) || ORDER[(ORDER.indexOf(hole) + 1) % ORDER.length];

  /* drag the hanging plate about the nail */
  const plane = new THREE.Plane(zAx.clone(), -ZP), hitP = V(); let grab = 0;
  const drag = dragger(ctx, {
    start(ray) {
      if (mode !== 'hang') return false;
      if (ray.intersectObjects(holeHits, false).length) return false;   // a tap on a hole re-hangs the plate (onTap)
      if (!ray.intersectObject(plateMesh, false).length || !ray.ray.intersectPlane(plane, hitP)) return false;
      grab = Math.atan2(hitP.y - PIN.y, hitP.x - PIN.x) - th; w = 0; return true;
    },
    move(ray) { if (!ray.ray.intersectPlane(plane, hitP)) return; const a = Math.atan2(hitP.y - PIN.y, hitP.x - PIN.x) - grab; th += wrapPi(a - th); },
    end() { w = Math.max(-6, Math.min(6, w)); },
  });

  shadows(g);

  const sim = {
    floor: 0, cam: [4.6, 6.4, 11.2], target: [0, 3.3, 0],
    onTap(hit) { let o = hit.object; while (o && o.userData.hole === undefined && o !== g) o = o.parent; if (o?.userData.hole === undefined) return false; hangFrom(o.userData.hole); return true; },
    drawLine() {
      if (mode !== 'hang') return say('علّق قطعة الخشب أولاً من أحد ثقوبها.');
      if (hole === 'C') return say('القطعة معلّقة من مركز ثقلها: علّقها من ثقب على محيطها لترسم مستقيماً.');
      if (!st.plumb) return say('علّق خيط المطمار أولاً بنقطة التعليق ذاتها.');
      if (!atRest()) return say('انتظر حتى تستقرّ قطعة الخشب.');
      if (lines.some(l => l.key === hole)) return say('رسمت المستقيم المارّ بهذا الثقب. علّق القطعة من ثقب آخر.');
      const h = hp(), dx = -Math.sin(th), dy = -Math.cos(th);   // the world vertical, written in the plate's frame
      const segs = chords(P, h.x, h.y, dx, dy), L = { key: hole, p: h.clone(), dx, dy, meshes: [], k: 0 };
      segs.forEach(([t0, t1]) => { const m = named(new THREE.Mesh(lineGeo, lineM), 'خطّ مستقيم منطبق على خيط المطمار'); m.rotation.z = Math.atan2(dy, dx); m.userData.seg = [t0, t1]; linesG.add(m); L.meshes.push(m); });
      // the book labels the far end of each line with the hole's letter and index 1 (A₁, B₁)
      const tEnd = Math.max(...segs.map(s => s[1]));
      L.end = badge(`${hole}₁`, '#4f4fc8'); L.end.scale.setScalar(.27); L.end.visible = false;
      L.end.position.set(h.x + (tEnd + .28) * dx, h.y + (tEnd + .28) * dy, ZL + .02); named(L.end, `النقطة ${hole}₁`); linesG.add(L.end);
      lines.push(L); msg = null; nudged = false;
      if (lines.length === 2) {
        const [a, b] = lines, den = cross(a.dx, a.dy, b.dx, b.dy);
        const t = cross(b.p.x - a.p.x, b.p.y - a.p.y, b.dx, b.dy) / den;
        cPt = V(a.p.x + t * a.dx, a.p.y + t * a.dy, 0);
        cMark.position.set(cPt.x, cPt.y, ZL + .01); cMark.userData.k = 0;
      }
      if (lines.length === 3) third = Math.abs(cross(cPt.x - h.x, cPt.y - h.y, dx, dy)) < .06;
    },
    nudge() {
      if (mode !== 'hang') return say('علّق قطعة الخشب أولاً من أحد ثقوبها.');
      th += .5; w = 0; nudged = true;
    },
    hangNext() { hangFrom(nextHole()); },
    hangOther() {
      if (!lines.length) return say('ارسم المستقيم الأول قبل أن تغيّر ثقب التعليق.');
      hangFrom(nextHole());
    },
    plumbOn() {
      if (mode !== 'hang' || hole === 'C') return say('علّق قطعة الخشب أولاً من أحد ثقوبها.');
      st.plumb = true;
    },
    /** the book step the student should do now (filled button in the panel) */
    next() {
      if (mode === 'tween') return null;
      if (mode === 'table') return 'hangNext';
      if (hole === 'C') return 'nudge';
      if (!atRest() && !lines.some(l => l.key === hole)) return null;   // wait while it swings
      if (!st.plumb) return 'plumbOn';
      if (!lines.some(l => l.key === hole)) return 'drawLine';
      if (!nudged) return 'nudge';
      if (lines.length < 2) return 'hangOther';
      return 'hangC';
    },
    hangC() {
      if (!cPt) return say('حدّد النقطة C أولاً: ارسم مستقيمين من ثقبين مختلفين.');
      if (!drilledC) { drilledC = cPt.clone(); plateMesh.geometry.dispose(); plateMesh.geometry = plateGeo(); addHole('C', drilledC); }
      hangFrom('C');
    },
    restart() {
      lines.forEach(l => { l.meshes.forEach(m => linesG.remove(m)); linesG.remove(l.end); }); lines.length = 0; cPt = null; third = null; cMark.visible = false;
      st.plumb = false; nudged = false;
      if (drilledC) { drilledC = null; plateMesh.geometry.dispose(); plateMesh.geometry = plateGeo(); const i = holeHits.findIndex(h => h.userData.hole === 'C'); if (i >= 0) { const hh = holeHits[i]; holeHits.splice(i, 1); plate.children.filter(o => o.userData.name === 'ثقب في مركز الثقل C').forEach(o => plate.remove(o)); hh.removeFromParent(); } }
      tw = null; goTo({ pos: TABLE.pos.clone(), q: TABLE.q.clone() }, () => { mode = 'table'; hole = null; });
    },
    readout() {
      let v = 0;
      if (mode === 'hang' && hole !== 'C') v = Math.abs(wrapPi(th - th0(hp()))) * DEG;
      if (v < .05 || atRest()) v = 0;
      let note;
      if (msg) note = msg.t;
      else if (mode === 'table') note = 'ابدأ بالخطوة 1، أو انقر على أحد ثقوب قطعة الخشب (A أو B) لتعلّقها بمحور أفقيّ ثابت بحيث تكون حرّة الحركة.';
      else if (mode === 'tween') note = '';
      else if (hole === 'C') note = 'علّقت القطعة من نقطة تلاقي المستقيمات: تبقى متوازنة في أيّ وضع أتركها فيه. مركز ثقل جسم صلب هو مركز توازن هذا الجسم.';
      else if (!atRest()) note = 'تتأرجح قطعة الخشب حول نقطة التعليق ثم تستقرّ.';
      else if (!st.plumb) note = 'استقرّت قطعة الخشب. أعلّق خيط المطمار بنقطة التعليق ذاتها.';
      else if (!lines.some(l => l.key === hole)) note = 'خيط المطمار شاقوليّ ويمرّ بنقطة التعليق. اضغط «أرسم الخطّ» لترسم على سطح القطعة خطاً مستقيماً منطبقاً عليه.';
      else if (lines.length === 1) note = 'رسمت المستقيم الأول. أكرّر الخطوات السابقة بتغيير ثقب تعليق قطعة الخشب.';
      else if (lines.length === 2) note = 'تلاقى المستقيمان في النقطة C. نقطة تلاقي المستقيمات تسمّى مركز ثقل الجسم الصلب. جرّب ثقباً ثالثاً.';
      else note = third ? 'المستقيم الثالث يمرّ أيضاً بالنقطة C: تتلاقى المستقيمات كلّها في مركز ثقل قطعة الخشب.' : 'رسمت ثلاثة مستقيمات.';
      return { cap: 'زاوية انحراف قطعة الخشب عن وضع توازنها', value: v, unit: '°', formula: '', note };
    },
    update(dt) {
      dt = Math.min(dt, .05);
      if (msg && (msg.k -= dt) <= 0) msg = null;
      plumb.visible = !!st.plumb;
      if (tw) {
        tw.k = Math.min(1, tw.k + dt / .9); const e = easeIO(tw.k);
        plate.position.lerpVectors(tw.from.pos, tw.to.pos, e); plate.position.z += Math.sin(Math.PI * e) * .7;
        plate.quaternion.slerpQuaternions(tw.from.q, tw.to.q, e);
        if (tw.k >= 1) { const d = tw.done; tw = null; d(); }
      } else if (mode === 'hang') {
        const h = hp();
        if (drag.active()) { w = w * .6 + .4 * wrapPi(th - lastTh) / Math.max(dt, 1e-3); }
        else {
          // physical pendulum about the nail: θ'' = -(g ℓ / (k² + ℓ²)) sin φ - c θ'
          const l = Math.hypot(h.x, h.y) * UNIT, a0 = th0(h), n = 4, h2 = dt / n, kk = G * l / (K2 + l * l);
          for (let i = 0; i < n; i++) { w += (-kk * Math.sin(th - a0) - 2.2 * w) * h2; th += w * h2; }
          if (l < 1e-3 && Math.abs(w) < .02) w = 0;
        }
        lastTh = th;
        setPose(hangPose(h, th));
      }
      lines.forEach(L => {
        L.k = Math.min(1, L.k + dt / .8);
        L.meshes.forEach(m => { const [t0, t1] = m.userData.seg, len = (t1 - t0) * L.k, tm = t0 + len / 2; m.scale.x = Math.max(.001, len); m.position.set(L.p.x + tm * L.dx, L.p.y + tm * L.dy, ZL); });
        if (L.end) L.end.visible = L.k >= 1;
      });
      if (cPt) { cMark.visible = true; cMark.userData.k = Math.min(1, cMark.userData.k + dt / .5); cMark.scale.setScalar(easeIO(cMark.userData.k)); }
    },
  };
  return sim;
}

/* ======================= scene 2: symmetric bodies (p54) ======================= */
function buildShapes(g, st, ctx) {
  const set = st.set === 2 ? 2 : 1, MY = 2.35, TH = .08;
  const axisM = mat(0x2b2f6b, { roughness: .8 }), markM = mat(0x22264f, { roughness: .4 });
  const lineAt = (parent, x0, y0, x1, y1, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0), .024, .006), axisM); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); m.rotation.z = Math.atan2(y1 - y0, x1 - x0); parent.add(m); return m; };
  const steel = mat(0x8d949b, { metalness: .75, roughness: .35 });
  const bodies = [];
  const make = (key, name, mesh, axes, cm, x, extra = {}) => {
    const b = new THREE.Group(); named(b, name); b.add(mesh); g.add(b);
    const ax = new THREE.Group(); ax.visible = false; named(ax, 'مركز التناظر'); b.add(ax); axes(ax);
    const c = new THREE.Group(); c.visible = false; b.add(c);
    c.add(named(new THREE.Mesh(new THREE.SphereGeometry(.07, 16, 12), markM), 'مركز الثقل C'));
    const lb = badge('C', '#b8432a'); lb.position.set(.26, .26, .12); named(lb, 'مركز الثقل C'); c.add(lb);
    const o = { key, name, b, mesh, ax, c, x, a: 0, w: 0, cm, ...extra }; bodies.push(o); return o;
  };
  if (set === 1) {
    const xs = [-4.5, -1.5, 1.5, 4.5];
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, TH, 64), mat(0x0b98b8, { roughness: .5 })); disc.rotation.x = Math.PI / 2;
    make('disc', 'الدائرة', disc, a => { lineAt(a, -1.05, 0, 1.05, 0, TH / 2 + .004); lineAt(a, 0, -1.05, 0, 1.05, TH / 2 + .004); lineAt(a, -.74, -.74, .74, .74, TH / 2 + .004); }, 0, xs[0]);
    make('square', 'المربّع', new THREE.Mesh(new RoundedBoxGeometry(1.7, 1.7, TH, 2, .02), mat(0x8dc63f, { roughness: .55 })), a => { lineAt(a, -.85, -.85, .85, .85, TH / 2 + .004); lineAt(a, -.85, .85, .85, -.85, TH / 2 + .004); }, 0, xs[1]);
    make('rect', 'المستطيل', new THREE.Mesh(new RoundedBoxGeometry(2.3, 1.15, TH, 2, .02), mat(0xe2262d, { roughness: .55 })), a => { lineAt(a, -1.15, -.575, 1.15, .575, TH / 2 + .004); lineAt(a, -1.15, .575, 1.15, -.575, TH / 2 + .004); }, 0, xs[2]);
    const wire = new THREE.Group();
    const wm = mat(0x3a3d42, { metalness: .6, roughness: .35 });
    const wr = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 2.4, 12), wm); wr.rotation.z = Math.PI / 2; wire.add(wr);
    [-1.2, 1.2].forEach(x => { const e = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .3, 8), wm); e.position.x = x; wire.add(e); });
    make('wire', 'السلك', wire, a => { lineAt(a, 0, -.28, 0, .28, .06); lineAt(a, -1.2, -.2, -.02, -.2, .06).scale.y = .6; lineAt(a, .02, -.2, 1.2, -.2, .06).scale.y = .6; }, 0, xs[3]);
    // stands: base + post behind, pin through C
    bodies.forEach(o => {
      const sg = named(new THREE.Group(), 'حامل'); g.add(sg); sg.position.x = o.x;
      const base = new THREE.Mesh(new RoundedBoxGeometry(1.1, .18, .9, 3, .06), mat(0x6c737a, { metalness: .5, roughness: .45 })); base.position.set(0, .09, -.55); sg.add(base);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, MY), steel); post.position.set(0, MY / 2 + .1, -.55); sg.add(post);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .5), steel); arm.rotation.x = Math.PI / 2; arm.position.set(0, MY, -.32); sg.add(arm);
      o.pin = named(new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .34, 12), mat(0xc0c5ca, { metalness: .9, roughness: .25 })), 'محور يمرّ من مركز الثقل'); o.pin.rotation.x = Math.PI / 2; o.pin.position.set(o.x, MY, .02); o.pin.visible = false; g.add(o.pin);
      o.flat = { pos: V(o.x, TH / 2 + .02, 2.1), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)) };
      if (o.key === 'wire') o.flat.pos.y = .04;
      o.b.position.copy(o.flat.pos); o.b.quaternion.copy(o.flat.q);
    });
  } else {
    const xs = [-4.2, -1.5, 1.4, 4.2];
    // ruler standing in a slot base
    const rt = (() => { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64; const c = cv.getContext('2d'); c.fillStyle = '#f2c94c'; c.fillRect(0, 0, 512, 64); c.fillStyle = '#5a4a1a'; for (let i = 0; i <= 60; i++) { const x = 6 + i * 500 / 60; c.fillRect(x, 0, 2, i % 10 === 0 ? 26 : i % 5 === 0 ? 18 : 11); } const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const rulerM = [mat(0xe8bd3e), mat(0xe8bd3e), mat(0xe8bd3e), mat(0xe8bd3e), new THREE.MeshStandardMaterial({ map: rt, roughness: .5 }), mat(0xe8bd3e)];
    const ruler = new THREE.Mesh(new THREE.BoxGeometry(3, .38, .05), rulerM); ruler.rotation.z = Math.PI / 2;
    const R = make('ruler', 'المسطرة', ruler, a => { lineAt(a, -.19, -1.5, .19, 1.5, .03); lineAt(a, .19, -1.5, -.19, 1.5, .03); }, 0, xs[0], { y: 1.75, note: 'ألاحظ موضع النقطة C: أين يقع مركز ثقل المسطرة؟ وهل ينطبق على مركز تناظرها؟' });
    const rb = named(new THREE.Mesh(new RoundedBoxGeometry(.9, .2, .6, 3, .05), mat(0x6e4a30, { roughness: .75 })), 'قاعدة'); rb.position.set(R.x, .1, 0); g.add(rb);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, 1.7, 48), mat(0xf07a2a, { roughness: .45 }));
    make('cyl', 'الأسطوانة', cyl, a => { const l = lineAt(a, 0, -.85, 0, .85, 0); l.scale.y = .8; lineAt(a, -.55, 0, .55, 0, 0); }, 0, xs[1], { y: .85, see: true, note: 'ألاحظ موضع النقطة C: أين يقع مركز ثقل الأسطوانة؟ وهل ينطبق على مركز تناظرها؟' });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.78, .2, 24, 64), mat(0x6cc070, { roughness: .45 }));
    make('ring', 'الحلقة', ring, a => { lineAt(a, -.98, 0, .98, 0, 0); lineAt(a, 0, -.98, 0, .98, 0); }, 5.8, xs[2], { y: 1.22, note: 'ألاحظ موضع النقطة C: أين يقع مركز ثقل الحلقة؟ وهل يقع على مادة الحلقة؟' });
    const rh = named(new THREE.Mesh(new RoundedBoxGeometry(.7, .26, .5, 3, .06), mat(0x6e4a30, { roughness: .75 })), 'قاعدة'); rh.position.set(xs[2], .13, 0); g.add(rh);
    const ballT = (() => { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const c = cv.getContext('2d'); c.fillStyle = '#f4f4f2'; c.fillRect(0, 0, 256, 128); c.fillStyle = '#1d1d1f'; for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const x = (i + (j % 2) * .5) * 256 / 6, y = 14 + j * 33; c.beginPath(); for (let k = 0; k < 5; k++) { const an = k * 1.2566 - 1.5708; c.lineTo(x + 11 * Math.cos(an), y + 11 * Math.sin(an)); } c.fill(); } const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.75, 48, 32), new THREE.MeshStandardMaterial({ map: ballT, roughness: .45 }));
    make('ball', 'الكرة', ball, a => { lineAt(a, -.75, 0, .75, 0, 0); lineAt(a, 0, -.75, 0, .75, 0); }, 0, xs[3], { y: .95, see: true, note: 'ألاحظ موضع النقطة C: أين يقع مركز ثقل الكرة؟ وهل ينطبق على مركز تناظرها؟' });
    const bs = named(new THREE.Mesh(new THREE.TorusGeometry(.32, .07, 12, 32), mat(0x6e4a30, { roughness: .75 })), 'قاعدة'); bs.rotation.x = Math.PI / 2; bs.position.set(xs[3], .07, 0); g.add(bs);
    bodies.forEach(o => { o.b.position.set(o.x, o.y, 0); });
  }
  bodies.forEach(o => o.mesh.traverse(m => { if (m.isMesh) m.userData.body = o; }));
  shadows(g);

  let axes = false, cs = false, mounted = false, sel = null, msg = null;
  const tws = [];
  const say = t => { msg = { t, k: 3 }; };
  const see = on => bodies.forEach(o => { if (!o.see) return; o.mesh.material.transparent = on; o.mesh.material.opacity = on ? .42 : 1; o.mesh.material.depthWrite = !on; o.mesh.material.needsUpdate = true; o.mesh.castShadow = !on; });
  const qz = new THREE.Quaternion(), zAx = V(0, 0, 1);
  const mountPose = o => ({ pos: V(o.x, MY, .1), q: qz.setFromAxisAngle(zAx, o.a).clone() });

  return {
    floor: 0, cam: set === 1 ? [0, 6.6, 10.8] : [0, 3.8, 8.6], target: set === 1 ? [0, 1.5, .6] : [0, 1, 0],
    onTap(hit) {
      let o = hit.object; while (o && !o.userData.body && o !== g) o = o.parent;
      const b = o?.userData.body; if (!b) return false;
      sel = b;
      if (set === 1 && mounted && !tws.length) b.w += (Math.random() < .5 ? -1 : 1) * (4 + Math.random() * 3);
      return true;
    },
    showAxes() { axes = true; if (set === 2) see(true); },
    showC() { if (!axes) return say('أحدّد مركز التناظر أولاً.'); cs = true; if (set === 2) see(true); },
    mount() {
      if (mounted || tws.length) return;
      if (!cs) return say('أدلّ على مركز ثقل كلّ جسم أولاً.');
      mounted = true; bodies.forEach(o => { o.a = 0; o.w = 0; tws.push({ o, from: { pos: o.b.position.clone(), q: o.b.quaternion.clone() }, to: mountPose(o), k: 0 }); });
    },
    unmount() {
      if (!mounted || tws.length) return;
      mounted = false; bodies.forEach(o => { o.w = 0; o.pin.visible = false; tws.push({ o, from: { pos: o.b.position.clone(), q: o.b.quaternion.clone() }, to: o.flat, k: 0 }); });
    },
    readout() {
      let note = msg?.t;
      if (set === 1) {
        const v = mounted && sel ? ((sel.a * DEG) % 360 + 360) % 360 : 0;
        if (!note) {
          if (!axes) note = 'أحدّد مركز التناظر لكلّ من الأشكال السابقة.';
          else if (!cs) note = 'رُسمت أقطار الدائرة والمربّع والمستطيل، وحُدّد منتصف السلك. أدلّ الآن على مركز ثقل كلّ منها.';
          else if (!mounted) note = 'مركز ثقل السلك يقع في منتصفه، بينما مركز ثقل المستطيل والمربّع والدائرة يقع في نقطة تلاقي أقطارها: ينطبق مركز الثقل على مركز تناظر الجسم.';
          else if (!sel) note = 'انقر على أحد الأجسام المعلّقة ليدور حول المحور، وراقب الوضع الذي يتوقّف فيه.';
          else note = Math.abs(sel.w) > .01 ? `${sel.name}: يدور حول المحور...` : `${sel.name}: توقّف في وضع جديد وبقي متوازناً، لأن المحور يمرّ من مركز ثقله.`;
        }
        return { cap: 'زاوية دوران الجسم حول المحور المارّ من مركز ثقله', value: +v.toFixed(1), unit: '°', formula: '', note };
      }
      if (!note) {
        if (!sel) note = 'انقر على أحد الأجسام لتختاره.';
        else if (!cs) note = `${sel.name}: أحدّد مركز التناظر، ثم أدلّ على مركز الثقل.`;
        else note = `${sel.name}: ${sel.note}`;
      }
      return { cap: 'بُعد مركز الثقل C عن مادة الجسم', value: sel && cs ? sel.cm : 0, unit: 'cm', formula: '', note };
    },
    update(dt) {
      dt = Math.min(dt, .05);
      if (msg && (msg.k -= dt) <= 0) msg = null;
      for (let i = tws.length - 1; i >= 0; i--) {
        const t = tws[i]; t.k = Math.min(1, t.k + dt / 1); const e = easeIO(t.k);
        t.o.b.position.lerpVectors(t.from.pos, t.to.pos, e); t.o.b.position.y += Math.sin(Math.PI * e) * .5;
        t.o.b.quaternion.slerpQuaternions(t.from.q, t.to.q, e);
        if (t.k >= 1) { tws.splice(i, 1); if (mounted) t.o.pin.visible = true; }
      }
      bodies.forEach(o => {
        o.ax.visible = axes; o.c.visible = cs;
        if (set === 1 && mounted && !tws.length) {
          // axis through C: the weight has no torque about it, only the friction of the axis slows the turning
          const f = 1.4 * dt; o.w = Math.abs(o.w) <= f ? 0 : o.w - Math.sign(o.w) * f; o.a += o.w * dt;
          o.b.quaternion.setFromAxisAngle(zAx, o.a);
        }
        if (sel === o && !o.see) o.b.scale.setScalar(1);
      });
    },
  };
}

export default {
  id: 'gravity', tab: 'مركز الثقل',
  get title() { return txt().title; },
  get lead() { return txt().lead; },
  get caption() { return txt().caption; },
  get sw() { return txt().sw; },
  get act() { return txt().act; },
  ctl: [],
  state: { scene: 'plate', set: 1, plumb: false },
  variants: VARIANTS,
  goal: null,
  build(g, st, ctx) {
    if (st.variant && VARIANTS[st.variant]) { Object.assign(st, VARIANTS[st.variant].state); delete st.variant; }
    S = st;
    return st.scene === 'shapes' ? buildShapes(g, st, ctx) : buildPlate(g, st, ctx);
  },
};
