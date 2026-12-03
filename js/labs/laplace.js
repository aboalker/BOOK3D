// Lab `laplace` (Unit 1, pp 19, 23): the two-rails experiment, electromagnetic force F = I L B.
import { THREE, RoundedBoxGeometry, COL, UP, V, mat, copperMat, basic, clamp, sci, named, shadows, makeBattery, makeSwitch, stepSwitch, cable, makeArrow, poleBadge, createAssembly } from '../core.js';

/*
 * Rails experiment (book p19): two horizontal copper rails, a light copper rod rolling across them,
 * and a magnet whose poles sit above and below the rod, so the field is vertical through the rod.
 * The horseshoe magnet («المغناطيس النضوي») is a C-shaped yoke around the rails' axis (x). As in the book
 * there are only two cases: field lines perpendicular to the rod (F = I L B) or parallel to it (F = 0,
 * «إضاءة» p20); the yoke turns a quarter turn about x between them. Rails along x, rod along z, field along y.
 * The circuit follows the p19 diagram: generator (battery), switch, rheostat («المعدّلة»), rails.
 */
const S = 3;            // centimetres per scene unit
const YC = 4.1;         // height of the rod axis (= the magnet's turning axis)
const RR = .07, RD = .09;            // rail and rod radii
const Y0 = YC - RR - RD;             // rail axis height
const ZR = 2;           // rails at z = ±2 (12 cm apart)
const XE = 4.45;        // rail ends (binding posts) at x = ±XE
const XS = 3.68;        // rod stops
const GAP = 2.6;        // half gap between the pole faces
const R1 = 2.98, R2 = 3.56, LX = 5.8;   // yoke ring radii and length along x
const SHOE_W = 10 / S;  // pole face width along z at L = 10 cm
const FX = 2.95;        // field region |x| < FX (pole length)
const X0 = 0;           // rod start
const K = 60;           // scene acceleration per newton (units/s² per N), so a ∝ F
const DEG = Math.PI / 180;
const B1 = .1, B2 = .2;  // the two horseshoe magnets (T): 0.1 T as in the solved example p20, 0.2 T as in p23/p31
const IMAX = 20;         // rheostat range (A)

/** Annular sector in the yz plane, extruded along x. α measured from +z toward +y. */
function ringSegment(a0, a1, m) {
  const pts = [], n = 36;
  for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * DEG; pts.push(new THREE.Vector2(-R2 * Math.cos(a), R2 * Math.sin(a))); }
  for (let i = n; i >= 0; i--) { const a = (a0 + (a1 - a0) * i / n) * DEG; pts.push(new THREE.Vector2(-R1 * Math.cos(a), R1 * Math.sin(a))); }
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: LX, bevelEnabled: true, bevelThickness: .08, bevelSize: .06, bevelSegments: 3, curveSegments: 8 });
  geo.rotateY(Math.PI / 2); geo.translate(-LX / 2, 0, 0);   // shape x -> world -z, extrusion -> world x
  return new THREE.Mesh(geo, m);
}

/** Rheostat («المعدّلة»): winding on a ceramic tube, sliding contact on a bar. Along x, length 3. */
function makeRheostat() {
  const g = new THREE.Group();
  const endM = mat(0x2d3136, { roughness: .5, metalness: .3 });
  [-1.5, 1.5].forEach(x => { const e = new THREE.Mesh(new RoundedBoxGeometry(.36, 1.15, .7, 3, .06), endM); e.position.set(x, .575, 0); g.add(e); });
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(.27, .27, 2.66, 32), mat(0xe8e1d2, { roughness: .7 })); tube.rotation.z = Math.PI / 2; tube.position.y = .52; g.add(tube);
  class Coil extends THREE.Curve { getPoint(u, o = new THREE.Vector3()) { const a = u * Math.PI * 2 * 70; return o.set(-1.25 + 2.5 * u, .52 + .29 * Math.cos(a), .29 * Math.sin(a)); } }
  const wind = new THREE.Mesh(new THREE.TubeGeometry(new Coil(), 1400, .018, 5, false), mat(0xb07a45, { metalness: .9, roughness: .35 })); g.add(wind);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(3.0, .08, .08), mat(0x9aa1a8, { metalness: .9, roughness: .3 })); bar.position.set(0, 1.08, 0); g.add(bar);
  const slider = new THREE.Group(); slider.position.y = 1.08; g.add(slider);
  const sb = new THREE.Mesh(new RoundedBoxGeometry(.3, .22, .26, 3, .05), mat(0x1f1f1f, { roughness: .45 })); slider.add(sb);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .16, 16), mat(0xb3261e, { roughness: .4 })); knob.position.y = .18; slider.add(knob);
  const spring = new THREE.Mesh(new THREE.BoxGeometry(.05, .3, .03), mat(0xc9a14a, { metalness: 1, roughness: .3 })); spring.position.y = -.25; slider.add(spring);
  const brass = mat(0xc9a14a, { metalness: 1, roughness: .3 });
  const term = {};
  [['a', -1.5, .2], ['b', 1.5, -.2]].forEach(([k, x, z]) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(.06, .07, .2, 16), brass); p.position.set(x, 1.25, z); g.add(p);
    term[k] = V(x, 1.33, z);
  });
  g.userData = { slider, terminals: term, name: 'المعدّلة' };
  return g;
}

export default {
  id: 'laplace', tab: 'القوة الكهرطيسية',
  title: 'القوة الكهرطيسية: تجربة السكّتين الكهرطيسية',
  lead: 'أغلق القاطعة: يؤثّر الحقل المغناطيسي على التيار الكهربائي المارّ في الساق بقوة نسمّيها القوة الكهرطيسية، فتتدحرج الساق على السكّتين. تكون شدّتها عظمى عندما تعامد خطوط الحقل المغناطيسي الساق وتُعطى بالعلاقة F = I L B، وتنعدم عندما توازيها.',
  caption: 'أغلق القاطعة، ثم غيّر شدة التيار بواسطة المعدّلة، واستبدل المغناطيس النضوي، وغيّر طول الجزء الخاضع للحقل، وبدّل توصيل أقطاب المولّد.',
  state: { on: false, I: 10, L: .05, mag2: false, par: false, rev: false, flip: false },
  ctl: [
    { k: 'I', l: 'أغيّر قيمة شدة التيار I بواسطة المعدّلة', min: 0, max: IMAX, step: .5, u: 'A' },
    { k: 'L', l: 'أغيّر طول الجزء الناقل المتحرّك الخاضع للحقل L', min: .02, max: .1, step: .01, u: 'm' },
  ],
  sw: [
    { k: 'rev', l: 'أبدّل توصيل أقطاب المولّد' },
    { k: 'flip', l: 'أبدّل قطبي المغناطيس' },
    { k: 'par', on: 'خطوط الحقل توازي الساق', off: 'خطوط الحقل تعامد الساق', flip: true },
  ],
  act: [{ l: 'أستبدل المغناطيس النضوي بمغناطيس نضوي آخر', fn: 'swapMagnet' }, { l: 'أعد الساق', fn: 'resetRod' }],
  goal: { v: .064, t: 'اضبط التجربة على معطيات المسألة الثالثة (ص 31) ثم أغلق القاطعة: <span class="ltr">I = 8 A</span>، <span class="ltr">L = 0.04 m</span>، <span class="ltr">B = 0.2 T</span>، واقرأ شدة القوة الكهرطيسية.' },

  build(g, st, ctx) {
    /* ---- base, rail supports, rails, stops, rod ---- */
    const board = named(new THREE.Mesh(new RoundedBoxGeometry(11, .14, 6.4, 5, .07), mat(0x8a6446, { roughness: .8 })), 'قاعدة خشبية'); board.position.y = -.07; g.add(board);
    [[-5, -2.8], [5, -2.8], [-5, 2.8], [5, 2.8]].forEach(([x, z]) => { const f = new THREE.Mesh(new THREE.CylinderGeometry(.18, .22, .48, 24), mat(0x5a3d2a)); f.position.set(x, -.38, z); g.add(f); });

    const insul = mat(0xefe8dc, { roughness: .65 });
    const colH = Y0 - RR - .2;
    [-4.1, 4.1].forEach(x => {
      const bar = named(new THREE.Mesh(new RoundedBoxGeometry(.46, .2, 4.8, 4, .07), insul), 'حامل عازل للسكّتين'); bar.position.set(x, Y0 - RR - .1, 0); g.add(bar);
      [-ZR, ZR].forEach(z => { const c = named(new THREE.Mesh(new RoundedBoxGeometry(.34, colH, .34, 4, .08), insul), 'حامل عازل للسكّتين'); c.position.set(x, colH / 2, z); g.add(c); });
    });
    const cu = copperMat();
    const railGeo = new THREE.CylinderGeometry(RR, RR, 2 * XE + .1, 24); railGeo.rotateZ(Math.PI / 2);
    [-ZR, ZR].forEach(z => {
      const r = named(new THREE.Mesh(railGeo, cu), 'إحدى السكّتين الأفقيتين'); r.position.set(0, Y0, z); g.add(r);
      [-1, 1].forEach(sx => { const stop = named(new THREE.Mesh(new RoundedBoxGeometry(.14, .22, .24, 3, .05), mat(0x2a2a2a, { roughness: .8 })), 'مصدّ نهاية السكّة'); stop.position.set(sx * (XS + RD + .07), Y0 + .1, z); g.add(stop); });
    });
    const brass = mat(0xc9a14a, { metalness: 1, roughness: .3 });
    const postA = V(XE, Y0 + .26, ZR), postB = V(XE, Y0 + .26, -ZR);
    [postA, postB].forEach(p => { const b = named(new THREE.Mesh(new THREE.CylinderGeometry(.1, .12, .3, 20), brass), 'مربط توصيل'); b.position.set(p.x, Y0 + .12, p.z); g.add(b); });

    const rodG = named(new THREE.Group(), 'الساق المتدحرجة (ناقل)'); rodG.position.set(X0, YC, 0); g.add(rodG);
    const rodGeo = new THREE.CylinderGeometry(RD, RD, 2 * ZR + .8, 32); rodGeo.rotateX(Math.PI / 2);
    rodG.add(new THREE.Mesh(rodGeo, cu));
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(.03, .025, 2 * ZR + .7), mat(0x7a4523, { metalness: .6, roughness: .5 })); stripe.position.y = RD - .006; rodG.add(stripe);   // shows the rolling

    /* ---- magnet: C yoke turning about the x axis, sitting in a wooden cradle ---- */
    const crPts = [V(2.6, 0), V(-2.6, 0)];
    const yArc = z => YC - Math.sqrt(3.72 * 3.72 - z * z);
    for (let i = 0; i <= 24; i++) { const z = -2.6 + 5.2 * i / 24; crPts.push(V(z, yArc(z))); }
    const crShape = new THREE.Shape(crPts.map(p => new THREE.Vector2(-p.x, p.y)));
    const crGeo = new THREE.ExtrudeGeometry(crShape, { depth: 4, bevelEnabled: true, bevelThickness: .05, bevelSize: .05, bevelSegments: 2 });
    crGeo.rotateY(Math.PI / 2); crGeo.translate(-2, 0, 0);
    g.add(named(new THREE.Mesh(crGeo, mat(0x6e4a30, { roughness: .75 })), 'حامل المغناطيس'));

    const mag = named(new THREE.Group(), 'المغناطيس النضوي'); mag.position.set(0, YC, 0); g.add(mag);
    const topM = mat(COL.south, { roughness: .4 }), botM = mat(COL.north, { roughness: .4 }), steel = mat(0x8a929a, { metalness: .8, roughness: .3 });
    mag.add(ringSegment(60, 150, topM), ringSegment(150, 210, steel), ringSegment(210, 300, botM));
    const shoeGeo = new RoundedBoxGeometry(5.6, .42, SHOE_W, 4, .06);
    const shoeT = new THREE.Mesh(shoeGeo, topM); shoeT.position.y = GAP + .21;
    const shoeB = new THREE.Mesh(shoeGeo, botM); shoeB.position.y = -GAP - .21;
    mag.add(shoeT, shoeB);
    const badgeN = poleBadge('N'), badgeS = poleBadge('S');
    badgeN.position.set(3.05, -GAP - .21, .4); badgeS.position.set(3.05, GAP + .21, .4);
    mag.add(badgeN, badgeS);

    // field lines live in their own group that follows the magnet (kept out of the assembly ghost)
    const fieldG = named(new THREE.Group(), 'خطوط الحقل المغناطيسي'); g.add(fieldG);
    const flm = basic(COL.field, { opacity: .5 }), fam = basic(COL.arrow, { opacity: .8 });
    const flGeo = new THREE.CylinderGeometry(.014, .014, 2 * GAP, 8), faGeo = new THREE.ConeGeometry(.07, .2, 14);
    const fLines = [];
    [-2.2, -1.1, 0, 1.1, 2.2].forEach(x => [-1, 0, 1].forEach(k => {
      const ln = new THREE.Mesh(flGeo, flm); ln.position.x = x; fieldG.add(ln);
      const arrows = [0, .5].map(t => { const a = new THREE.Mesh(faGeo, fam); a.userData.t = t + x * .07 + k * .13; a.position.x = x; fieldG.add(a); return a; });
      fLines.push({ k, ln, arrows });
    }));

    /* ---- battery, switch, cables ---- */
    const bat = makeBattery(); bat.scale.setScalar(1.4); bat.position.set(8.2, -.62, -2.5); bat.rotation.y = -.3; g.add(bat);
    bat.userData.name = 'المولّد (وحدة التغذية)';   // p19 step 7: «أبدّل توصيل أقطاب المولّد»
    const sw = makeSwitch(); sw.scale.setScalar(1.4); sw.position.set(8.4, -.62, 2.4); sw.rotation.y = .2; g.add(sw);
    const rh = makeRheostat(); rh.position.set(4.6, -.62, 5.4); g.add(rh);
    g.updateMatrixWorld(true);
    const bp = bat.localToWorld(bat.userData.terminals.p.clone()), bn = bat.localToWorld(bat.userData.terminals.n.clone());
    const sa = sw.localToWorld(sw.userData.terminals.a.clone()), sb = sw.localToWorld(sw.userData.terminals.b.clone());
    const ra = rh.localToWorld(rh.userData.terminals.a.clone()), rb = rh.localToWorld(rh.userData.terminals.b.clone());
    // generator + -> rail at z = -ZR -> rod (+z) -> rail at z = +ZR -> rheostat -> switch -> generator -
    cable(g, [postB, V(XE + .5, Y0 + .4, -ZR - .1), V(6.4, 2.2, -2.5), V(bp.x - .2, bp.y + .9, bp.z), bp], 0xb8322a);
    cable(g, [bn, V(bn.x + .4, bn.y + .6, bn.z + .3), V(9.9, .1, 0), V(sb.x + .6, sb.y + .3, sb.z - .3), sb]);
    cable(g, [postA, V(XE + .5, Y0 + .4, ZR + .2), V(3.6, 1.6, 4.0), V(ra.x - .2, ra.y + .6, ra.z - .2), ra]);
    cable(g, [rb, V(rb.x + .3, rb.y + .5, rb.z), V(7.4, -.5, 4.6), V(sa.x - .5, sa.y + .4, sa.z + .3), sa]);

    /* ---- current dots, current head, force arrow ---- */
    const dm = new THREE.MeshBasicMaterial({ color: COL.current }), dg = new THREE.SphereGeometry(.045, 12, 12);
    const NDOT = 36, dots = [];
    for (let i = 0; i < NDOT; i++) { const d = new THREE.Mesh(dg, dm); d.userData.u = i / NDOT; g.add(d); dots.push(d); }
    const head = new THREE.Mesh(new THREE.ConeGeometry(.15, .36, 24), dm); g.add(head);
    const force = named(makeArrow(COL.force, 1.3), 'القوة الكهرطيسية F'); g.add(force);

    shadows(g);

    const assembly = createAssembly(ctx, g, [
      { obj: mag, scatter: V(-8.4, YC, 3.6) },
      { obj: bat, scatter: V(5.6, -.62, 6.4) },
      { obj: sw, scatter: V(10.2, -.62, 5.2) },
    ]);
    const pMag = assembly.parts[0], pBat = assembly.parts[1], pSw = assembly.parts[2];

    let x = X0, v = 0, dxField = 0, thA = st.par ? 0 : 90, swap = null, magNow = null;
    const tmpI = V(), tmpB = V(), tmpF = V(), dir = V(), tip = V();
    const circuitOK = () => pBat.placed && pSw.placed;
    const current = () => (st.on && circuitOK()) ? st.I : 0;
    const Bmag = () => st.mag2 ? B2 : B1;
    const field = () => (pMag.placed && !swap) ? Bmag() : 0;
    /** the book's two cases: F = I L B with the field perpendicular to the rod, 0 when parallel (the yoke turns in between) */
    const Fbook = () => current() * st.L * field() * Math.sin(thA * DEG);
    const paintMagnet = () => { magNow = st.mag2; steel.color.setHex(st.mag2 ? 0x4d555e : 0x8a929a); };
    paintMagnet();
    const inField = () => clamp((FX - Math.abs(x)) / .35, 0, 1);
    const n3 = (a, d = 3) => String(+a.toFixed(d));

    const sim = {
      floor: -.62, cam: [9.5, 10, 14], target: [1.6, 2.6, 0],
      assembly,
      resetRod() { x = X0; v = 0; dxField = 0; },
      swapMagnet() { if (!swap && pMag.placed) swap = { k: 0, done: false }; },
      readout() {
        const F = Fbook(), turning = Math.abs(thA - (st.par ? 0 : 90)) > .5;
        let note = null;
        if (!circuitOK()) note = 'الدارة غير مكتملة: أعد المولّد والقاطعة إلى مكانيهما.';
        else if (swap) note = 'نستبدل المغناطيس النضوي بمغناطيس نضوي آخر...';
        else if (!pMag.placed) note = 'المغناطيس النضوي بعيد: لا يخضع الناقل لحقل مغناطيسي فلا تؤثّر فيه قوة كهرطيسية.';
        else if (!st.on) note = 'أغلق القاطعة ليمرّ التيار الكهربائي في الساق.';
        else if (st.par && !turning) note = 'تنعدم شدة القوة الكهرطيسية عندما تكون خطوط الحقل المغناطيسي توازي الساق التي يمرّ فيها التيار الكهربائي.';
        else if (dxField > .005) {
          const dx = dxField * S / 100;
          note = `${inField() < .01 ? 'خرجت الساق من بين القطبين. ' : ''}تحرّكت الساق في الحقل مسافة ⁦Δx = ${dx.toFixed(3)} m⁩، فالعمل المنجز ⁦W = F.Δx = ${n3(F, 4)} × ${dx.toFixed(3)} = ${sci(F * dx)} J⁩`;
        } else if (inField() < .01) note = 'الساق خارج الحقل. اضغط «أعد الساق».';
        else if (F > 0) note = 'تتحرّك الساق لأن الحقل المغناطيسي يؤثّر على التيار الكهربائي المارّ فيها بقوة كهرطيسية.';
        return { cap: 'شدة القوة الكهرطيسية', value: F, unit: 'N',
          formula: turning ? 'يدور المغناطيس النضوي: F' : st.par ? 'خطوط الحقل توازي الساق: F'
            : `F = I L B = ${n3(current(), 2)} × ${n3(st.L, 3)} × ${n3(field())}`, note };
      },
      probe: () => ({ pos: tip, show: force.visible, text: 'F' }),
      update(dt) {
        dt = Math.min(dt, .05);
        stepSwitch(sw, st.on, dt); assembly.update(dt);
        // perpendicular <-> parallel: the yoke turns a quarter turn
        const thT = st.par ? 0 : 90; thA += clamp(thT - thA, -dt * 120, dt * 120);
        // rheostat contact: more current, less winding in the circuit
        rh.userData.slider.position.x = -1.25 + 2.5 * (1 - st.I / IMAX);
        // replacing the magnet: it shrinks away and the other one grows in its place
        if (swap) {
          swap.k = Math.min(1, swap.k + dt / 1.2);
          if (swap.k >= .5 && !swap.done) { st.mag2 = !st.mag2; swap.done = true; }
          mag.scale.setScalar(Math.max(.02, Math.abs(Math.cos(Math.PI * swap.k))));
          if (swap.k >= 1) { swap = null; mag.scale.setScalar(1); }
        }
        if (magNow !== st.mag2) paintMagnet();
        const I = current(), s = st.rev ? -1 : 1, m = st.flip ? -1 : 1, th = thA * DEG, Lu = st.L * 100 / S;

        // magnet: turn about the rails' axis, pole face width = L, colours follow the flip
        const rx = -(Math.PI / 2 - th);
        mag.rotation.x = rx; if (pMag.ghost) pMag.ghost.rotation.x = rx;
        shoeT.scale.z = shoeB.scale.z = Lu / SHOE_W;
        topM.color.setHex(m > 0 ? COL.south : COL.north); botM.color.setHex(m > 0 ? COL.north : COL.south);
        badgeN.position.y = m > 0 ? -GAP - .21 : GAP + .21; badgeS.position.y = -badgeN.position.y;
        if (!pMag.placed && !pMag.tw && !assembly.isDragging()) mag.position.y += (3.05 - mag.position.y) * Math.min(1, dt * 8);   // rest on the table
        fieldG.position.copy(mag.position); fieldG.quaternion.copy(mag.quaternion); fieldG.scale.copy(mag.scale);

        // field lines: N (bottom when m > 0) to S, the stronger magnet draws them denser
        const Bf = Bmag() * 2.5, op = .2 + .55 * Bf;
        flm.opacity = op; fam.opacity = Math.min(1, op + .25);
        fLines.forEach(fl => {
          const z = fl.k * Lu * .34; fl.ln.position.z = z;
          fl.arrows.forEach(a => {
            let t = a.userData.t + m * dt * (.15 + .35 * Bf); t -= Math.floor(t); a.userData.t = t;
            a.position.set(fl.ln.position.x, -GAP + .15 + t * (2 * GAP - .3), z); a.rotation.x = m > 0 ? 0 : Math.PI;
          });
        });

        // F = I L × B, current along +z·s in the rod, field along m·(0, sinθ, -cosθ) in the world
        tmpI.set(0, 0, s); tmpB.set(0, m * Math.sin(th), -m * Math.cos(th));
        tmpF.crossVectors(tmpI, tmpB);
        const F = Fbook(), fx = inField(), Fx = F * fx * Math.sign(tmpF.x || 0);
        let a = K * Fx;
        v -= Math.sign(v) * Math.min(Math.abs(v), .8 * dt);   // rolling friction
        v = clamp(v + a * dt, -10, 10);
        const xOld = x; x += v * dt;
        if (x > XS) { x = XS; v = v > 0 ? -v * .12 : v; } else if (x < -XS) { x = -XS; v = v < 0 ? -v * .12 : v; }
        if (Math.abs(v) < .02 && Math.abs(Fx) < 1e-9) v = 0;
        dxField += Math.abs(x - xOld) * Math.max(fx, inField());
        rodG.position.x = x; rodG.rotation.z = -x / RD;

        // current dots: rail at -ZR from the post to the rod, across the rod, back along the rail at +ZR
        const l1 = XE - x, total = 2 * l1 + 2 * ZR, spd = (.5 + I * .15) / total;
        dots.forEach(d => {
          d.visible = I > 0; if (!d.visible) return;
          let u = d.userData.u + s * spd * dt; u -= Math.floor(u); d.userData.u = u;
          const p = u * total;
          if (p < l1) d.position.set(XE - p, Y0 + RR - .01, -ZR);
          else if (p < l1 + 2 * ZR) d.position.set(x, YC + RD - .01, -ZR + (p - l1));
          else d.position.set(x + (p - l1 - 2 * ZR), Y0 + RR - .01, ZR);
        });
        head.visible = I > 0; head.position.set(x, YC, 1.3 * s); head.rotation.x = s * Math.PI / 2;

        // force arrow on the rod
        const fa = F * fx;
        force.visible = fa > 1e-6;
        if (force.visible) {
          dir.set(Math.sign(tmpF.x) || 1, 0, 0);
          force.quaternion.setFromUnitVectors(UP, dir);
          const len = clamp(1.1 + .6 * Math.log10(fa / .05), .35, 2.4);
          force.setLen(len); force.position.set(x, YC + .3, -.5);
          tip.set(x + dir.x * (len + .5), YC + .75, -.5);
        }
      },
    };
    return sim;
  },
};
