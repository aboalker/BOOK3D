// Lab `induction` (Unit 1, pp 25-27): Faraday's experiment (magnet and coil, galvanometer), Lenz's law. Exports makeGalvanometer.
import { THREE, RoundedBoxGeometry, COL, UP, V, mat, copperMat, basic, clamp, named, shadows, makeBarMagnet, cable, makeArrow, poleBadge } from '../core.js';

/*
 * Faraday's experiment + Lenz's law (book p25-p27): coil («وشيعة»), sensitive centre-zero ammeter
 * («مقياس أمبير حسّاس (غلفاني) صفره في الوسط»), bar magnet, connecting wires. The step buttons follow p25-p27:
 * bring the magnet near one face, take it away, hold it still inside the coil, turn the other pole toward the coil.
 * Coil axis = world x, near face at x ≈ 0, magnet on a carriage at x = xm (it can slide into the coil).
 * 1 scene unit = 5 cm. The magnet is modelled as two point poles (±q) on its axis; the flux of a
 * pole through a loop of radius R at axial distance D is q·(1 − D/√(D²+R²))/2 (solid-angle fraction).
 * Sign convention: Φ > 0 points along +x (out of the near face). Induced current I > 0 means its own
 * field points +x inside the coil, i.e. the near face becomes N. I = −N·(dΦ/dt) / R  (Lenz).
 */
const AX = 1.0;                 // coil axis height
const RC = .64;                 // winding radius
const X0 = -2.3, X1 = -.1;      // winding spans x0..x1 (near face at x1)
const PHI0 = 2 * Math.PI / 3;   // winding starts and ends at the front-lower side (where the leads leave)
const PH = .88;                 // pole distance from the magnet centre
const XMIN = -.6, XMAX = 6.6;   // magnet centre travel (at XMIN the magnet is well inside the coil)
const XIN = .9;                 // xm below this: the magnet's front end is inside the coil
const NEAR = 1.35, FAR = 5.4;   // step buttons: near one face / taken away
const SX = .85;                 // the carriage holds the magnet by its back end (offset along +x)
const RAIL0 = .05, RAIL1 = XMAX + 1.15;
const NT = 400, MS = 3;         // turns and magnet strength: fixed, the book varies neither
const K_WB = 3e-4;              // pole flux scale per strength step (Wb)
const R_OHM = 10;               // coil + galvanometer resistance (Ω)
const I_FS = 10;                // galvanometer full scale (mA)
const DIAL = 50 * Math.PI / 180;

const solid = D => 1 - D / Math.sqrt(D * D + RC * RC);
/** Flux through one turn (Wb, +x), per unit strength, averaged over the winding. c = +1 when N faces the coil. */
function fluxPerTurn(xm, c) {
  let s = 0; const n = 9;
  for (let i = 0; i < n; i++) { const a = X0 + (X1 - X0) * (i + .5) / n; s += solid(xm - PH - a) - solid(xm + PH - a); }
  return -c * K_WB * .5 * s / n;
}

/** Field lines of a bar magnet in its own (axial a, radial r) frame: N pole at +PH, S pole at −PH. */
function traceShapes() {
  const shapes = [];
  [11, 22, 34, 48, 64, 84, 112].forEach(deg => {
    const th = deg * Math.PI / 180; let a = PH + .06 * Math.cos(th), r = .06 * Math.sin(th);
    const pts = [[a, r]];
    for (let k = 0; k < 1400; k++) {
      const a1 = a - PH, a2 = a + PH, d1 = Math.pow(a1 * a1 + r * r, 1.5), d2 = Math.pow(a2 * a2 + r * r, 1.5);
      const ea = a1 / d1 - a2 / d2, er = r / d1 - r / d2, m = Math.hypot(ea, er) || 1;
      const h = .02 * clamp(Math.hypot(a, r) * .7, 1, 5);
      a += ea / m * h; r += er / m * h;
      if (k % 5 === 4) pts.push([a, r]);
      if (Math.hypot(a + PH, r) < .07 || Math.hypot(a, r) > 6.2 || r < 0) break;
    }
    pts.push([a, Math.max(0, r)]);
    shapes.push(pts);
  });
  return shapes;
}

class Helix extends THREE.Curve {
  constructor(T) { super(); this.T = T; }
  getPoint(u, out = new THREE.Vector3()) { const p = PHI0 + 2 * Math.PI * this.T * u; return out.set(X1 + (X0 - X1) * u, AX + RC * Math.cos(p), RC * Math.sin(p)); }
}

/** Meter dial. centre: zero in the middle, ticks −10..10 (no unit, as on a classroom galvanometer); otherwise 0..max with unit. */
function dialTexture({ centre = true, max = 10, letter = 'G', unit = '' } = {}) {
  const W = 512, H = 310, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  const grd = c.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#f6f2e8'); grd.addColorStop(1, '#e9e2d2'); c.fillStyle = grd; c.fillRect(0, 0, W, H);
  const cx = W / 2, cy = 290, R = 230;
  c.strokeStyle = '#26282b'; c.fillStyle = '#26282b'; c.lineWidth = 3;
  c.beginPath(); c.arc(cx, cy, R, -Math.PI / 2 - DIAL, -Math.PI / 2 + DIAL); c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let i = 0; i <= 20; i++) {
    const t = -Math.PI / 2 + (i / 10 - 1) * DIAL, big = centre ? i % 5 === 0 : i % 4 === 0, l = big ? 28 : 15;
    c.lineWidth = big ? 3.5 : 2;
    c.beginPath(); c.moveTo(cx + R * Math.cos(t), cy + R * Math.sin(t)); c.lineTo(cx + (R - l) * Math.cos(t), cy + (R - l) * Math.sin(t)); c.stroke();
    if (big) {
      const v = centre ? i - 10 : +(i * max / 20).toFixed(2);
      c.font = '600 27px sans-serif'; c.fillText(v < 0 ? '−' + -v : String(v), cx + (R - 52) * Math.cos(t), cy + (R - 52) * Math.sin(t));
    }
  }
  c.font = '700 46px serif'; c.fillText(letter, cx, cy - 105);
  if (unit) { c.font = '500 22px sans-serif'; c.fillStyle = '#5a5d61'; c.fillText(unit, cx, cy - 66); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/**
 * Analog meter. Face toward +z. userData: needle (rotate z), terminals {a, b}, name.
 * Default: the book's «مقياس أمبير حسّاس (غلفاني) صفره في الوسط» (p25). With { centre: false, max, letter: 'A', unit: 'A' }
 * it is a plain ammeter (zero on the left). setMeter(meter, x) springs the needle; x in −1..1 (centre) or 0..1.
 */
export function makeGalvanometer(opt = {}) {
  const g = new THREE.Group();
  const caseM = mat(0x2a2e33, { roughness: .45, metalness: .15 });
  const body = new THREE.Mesh(new RoundedBoxGeometry(2.3, 1.75, 1.0, 5, .14), caseM); body.position.y = .875 + .06; g.add(body);
  [[-.9, -.3], [.9, -.3], [-.9, .3], [.9, .3]].forEach(([x, z]) => { const f = new THREE.Mesh(new THREE.CylinderGeometry(.09, .1, .06, 16), mat(0x151515, { roughness: .8 })); f.position.set(x, .03, z); g.add(f); });
  const dial = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.15), new THREE.MeshStandardMaterial({ map: dialTexture(opt), roughness: .8 }));
  dial.position.set(0, 1.0, .505); g.add(dial);
  const bm = mat(0x16181b, { roughness: .35, metalness: .4 });
  [[0, 1.6, 2.04, .1], [0, .4, 2.04, .1], [-.98, 1.0, .1, 1.3], [.98, 1.0, .1, 1.3]].forEach(([x, y, w, h]) => {
    const b = new THREE.Mesh(new RoundedBoxGeometry(w, h, .08, 2, .03), bm); b.position.set(x, y, .52); g.add(b);
  });
  const needle = new THREE.Group(); needle.position.set(0, .5, .52);
  const nm = mat(0x1b1b1b, { roughness: .4 });
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(.018, .84, .008), nm); shaft.position.y = .42; needle.add(shaft);
  const tip = new THREE.Mesh(new THREE.BoxGeometry(.008, .18, .009), mat(0xb3261e, { roughness: .4 })); tip.position.y = .78; needle.add(tip);
  const cw = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .02, 20), nm); cw.rotation.x = Math.PI / 2; cw.position.y = -.05; needle.add(cw);
  g.add(needle);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .05, 24), mat(0xb08d4a, { metalness: .9, roughness: .3 })); hub.rotation.x = Math.PI / 2; hub.position.set(0, .5, .535); g.add(hub);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 1.12), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .1, roughness: .04, metalness: 0, clearcoat: 1, depthWrite: false }));
  glass.position.set(0, 1.0, .56); g.add(glass);
  const term = {};
  [['a', -.55, 0xb8322a], ['b', .55, 0x1e1e1e]].forEach(([k, x, col]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .2, 16), mat(0xc9a14a, { metalness: 1, roughness: .3 })); post.position.set(x, 1.91, .15); g.add(post);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(.11, .12, .14, 24), mat(col, { roughness: .4 })); knob.position.set(x, 1.95, .15); g.add(knob);
    term[k] = V(x, 2.02, .15);
  });
  g.userData = { needle, terminals: term, centre: opt.centre !== false, ang: opt.centre === false ? -DIAL : 0, w: 0, name: opt.name || 'مقياس أمبير حسّاس (غلفاني) صفره في الوسط' };
  needle.rotation.z = g.userData.centre ? 0 : DIAL;
  return g;
}
/** Damped needle: x = reading / full scale (−1..1 for a centre-zero meter, 0..1 otherwise). */
export function setMeter(meter, x, dt) {
  const u = meter.userData, target = u.centre ? clamp(x, -1.1, 1.1) * DIAL : (clamp(x, -.05, 1.1) * 2 - 1) * DIAL;
  u.w += ((target - u.ang) * 70 - u.w * 9) * dt; u.ang += u.w * dt;
  if (Math.abs(u.ang) > DIAL * 1.12) { u.ang = Math.sign(u.ang) * DIAL * 1.12; u.w *= -.3; }
  u.needle.rotation.z = -u.ang;
}

export default {
  id: 'induction', tab: 'التحريض',
  title: 'قانون فاراداي في التحريض الكهرطيسي وقانون لنز',
  lead: 'أغلقنا دارة الوشيعة بوصلها بمقياس الأمبير الحسّاس. قرّب المغناطيس من أحد وجهي الوشيعة ثم أبعده، ثم أثبته داخلها، وراقب إبرة المقياس. يتولّد تيار كهربائي متحرّض في دارة مغلقة إذا تغيّر التدفق المغناطيسي الذي يجتازها، ويدوم ما دام تغيّر التدفق مستمراً (قانون فاراداي)، وتكون جهته بحيث يولّد أفعالاً مغناطيسية تعاكس السبب الذي أدّى إلى حدوثه (قانون لنز).',
  caption: 'اتبع خطوات العمل، أو اسحب المغناطيس على السكّة. المغناطيس هو المحرِّض، والوشيعة هي المتحرِّض.',
  state: { x: 4.6, nFace: true },
  ctl: [],
  sw: [],
  act: [
    { l: 'أقرّب المغناطيس من أحد وجهي الوشيعة', fn: 'approach' },
    { l: 'أُبعد المغناطيس عن أحد وجهي الوشيعة', fn: 'away' },
    { l: 'أثبّت المغناطيس داخل الوشيعة', fn: 'inside' },
    { l: 'أوجّه القطب الآخر للمغناطيس نحو الوشيعة', fn: 'flip' },
  ],
  goal: null,

  build(g, st, ctx) {
    st.x = clamp(st.x, XMIN, XMAX);

    /* ---- coil on its bobbin ---- */
    const board = named(new THREE.Mesh(new RoundedBoxGeometry(2.8, .15, 1.9, 4, .06), mat(0x8a5a3a, { roughness: .75 })), 'قاعدة الوشيعة'); board.position.set(-1.4, .075, 0); g.add(board);
    const bob = named(new THREE.Group(), 'الوشيعة'); bob.position.set(-1.2, AX, 0); bob.rotation.z = -Math.PI / 2; g.add(bob);
    const card = mat(0xc8a165, { roughness: .85, side: THREE.DoubleSide });
    const lathe = pts => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 48);
    bob.add(new THREE.Mesh(lathe([[.52, -1.2], [.58, -1.2], [.58, 1.2], [.52, 1.2], [.52, -1.2]]), card));
    [-1.18, 1.18].forEach(y => {
      const f = new THREE.Mesh(lathe([[.52, -.045], [.82, -.045], [.85, -.015], [.85, .015], [.82, .045], [.52, .045], [.52, -.045]]), card); f.position.y = y; bob.add(f);
    });
    const under = new THREE.Mesh(new THREE.CylinderGeometry(.615, .615, X1 - X0, 48, 1, true), mat(0x9a5a2c, { metalness: .7, roughness: .45 })); under.position.y = (X0 + X1) / 2 + 1.2; bob.add(under);

    const wireMat = copperMat();
    let helix = null, curve = null, turns = 0;
    const setTurns = N => {
      const T = clamp(Math.round(6 + N / 28), 8, 40); if (T === turns) return; turns = T;
      if (helix) { g.remove(helix); helix.geometry.dispose(); }
      curve = new Helix(T);
      helix = new THREE.Mesh(new THREE.TubeGeometry(curve, T * 28, Math.min(.045, (X1 - X0) / T * .42), 6, false), wireMat);
      helix.castShadow = true; helix.userData.name = 'الوشيعة (لفّات من سلك نحاسي)'; g.add(helix);
    };
    setTurns(NT);

    // terminals on the board and copper leads from the winding ends
    const termM = mat(0xc9a14a, { metalness: 1, roughness: .3 });
    const posts = [X1 - .35, X0 + .35].map(x => {
      const p = named(new THREE.Mesh(new THREE.CylinderGeometry(.06, .07, .26, 20), termM), 'مربط توصيل'); p.position.set(x, .28, .74); g.add(p);
      const n = named(new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .08, 20), mat(0x1e1e1e, { roughness: .45 })), 'مربط توصيل'); n.position.set(x, .38, .74); g.add(n);
      return V(x, .44, .74);
    });
    const e1 = new Helix(1).getPoint(0), e2 = V(X0, e1.y, e1.z);
    named(cable(g, [e1, V(e1.x - .05, .6, .72), V(posts[0].x + .05, .5, .74), posts[0]], COL.copper, .022), 'طرف الوشيعة');
    named(cable(g, [e2, V(e2.x + .05, .6, .72), V(posts[1].x - .05, .5, .74), posts[1]], COL.copper, .022), 'طرف الوشيعة');

    /* ---- galvanometer + cables ---- */
    const galv = makeGalvanometer(); galv.position.set(-4.9, 0, .9); galv.rotation.y = .55; g.add(galv);
    g.updateMatrixWorld(true);
    const ga = galv.localToWorld(galv.userData.terminals.a.clone()), gb = galv.localToWorld(galv.userData.terminals.b.clone());
    cable(g, [posts[0], V(posts[0].x, .7, 1.1), V(-.9, .05, 1.7), V(-3.4, .05, 1.9), V(ga.x + .3, ga.y + .4, ga.z + .5), ga], 0xb8322a);
    cable(g, [posts[1], V(posts[1].x - .1, .65, 1.05), V(-2.6, .05, 1.35), V(gb.x + .5, .05, gb.z + .9), V(gb.x + .2, gb.y + .45, gb.z + .4), gb]);

    /* ---- rail + carriage + magnet ---- */
    const railG = named(new THREE.Group(), 'سكّة المغناطيس'); g.add(railG);
    const rail = new THREE.Mesh(new RoundedBoxGeometry(RAIL1 - RAIL0, .12, .5, 3, .04), mat(0xaeb4ba, { metalness: .85, roughness: .35 }));
    rail.position.set((RAIL0 + RAIL1) / 2, .06, 0); railG.add(rail);
    const groove = new THREE.Mesh(new THREE.BoxGeometry(RAIL1 - RAIL0 - .1, .02, .1), mat(0x4a4f55, { metalness: .6, roughness: .5 })); groove.position.set(rail.position.x, .121, 0); railG.add(groove);
    for (let i = 0; RAIL0 + .3 + i * .5 < RAIL1 - .2; i++) { const t = new THREE.Mesh(new THREE.BoxGeometry(.015, .005, i % 2 ? .08 : .14), basic(0x2b2f33, { opacity: .8 })); t.position.set(RAIL0 + .3 + i * .5, .123, .19); railG.add(t); }

    // the carriage holds the magnet by its back end, so the front end can go into the coil
    const sled = named(new THREE.Group(), 'حامل المغناطيس'); g.add(sled);
    const sledM = mat(0x3a4048, { roughness: .4, metalness: .3 });
    const s1 = new THREE.Mesh(new RoundedBoxGeometry(.5, .16, .62, 3, .05), sledM); s1.position.set(SX, .2, 0); sled.add(s1);
    const s2 = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .5, 16), mat(0xb7bdc3, { metalness: .9, roughness: .25 })); s2.position.set(SX, .53, 0); sled.add(s2);
    const s3 = new THREE.Mesh(new RoundedBoxGeometry(.5, .1, .5, 3, .04), sledM); s3.position.set(SX, AX - .225 - .05, 0); sled.add(s3);

    const magRoot = new THREE.Group(); g.add(magRoot);
    const magnet = makeBarMagnet(2, .45); magRoot.add(magnet);

    // field lines (in the magnet's frame, so they travel and turn with it)
    const lines = named(new THREE.Group(), 'خطوط الحقل المغناطيسي'); magRoot.add(lines);
    const shapes = traceShapes().map(p => ({ pts: p }));
    shapes.push({ pts: [[PH + .05, 0], [3, 0], [6.2, 0]], axis: true }, { pts: [[-6.2, 0], [-3, 0], [-PH - .05, 0]], axis: true });
    const phis = [0, .9, -.9, 1.75, -1.75];
    const cg = new THREE.ConeGeometry(.06, .2, 12), tmpT = V();
    shapes.forEach(sh => {
      sh.m = basic(COL.field, { opacity: .3 }); sh.am = basic(COL.arrow, { opacity: .5 }); sh.k = 0;
      (sh.axis ? [0] : phis).forEach(phi => {
        const c = new THREE.CatmullRomCurve3(sh.pts.map(([a, r]) => V(a, r * Math.cos(phi), r * Math.sin(phi))), false, 'centripetal');
        lines.add(new THREE.Mesh(new THREE.TubeGeometry(c, sh.axis ? 8 : 70, .014, 6, false), sh.m));
        const ar = new THREE.Mesh(cg, sh.am); const t = sh.axis ? .55 : .42;
        ar.position.copy(c.getPointAt(t)); tmpT.copy(c.getTangentAt(t)); ar.quaternion.setFromUnitVectors(UP, tmpT); lines.add(ar);
      });
    });
    const fieldCol = new THREE.Color(COL.field), hiCol = new THREE.Color(0xe2f2ff);

    /* ---- Lenz cues: induced poles on the coil faces, force on the magnet, moving charges ---- */
    const badges = { nN: poleBadge('N'), nS: poleBadge('S'), fN: poleBadge('N'), fS: poleBadge('S') };
    badges.nN.position.set(.05, AX + 1.2, 0); badges.nS.position.copy(badges.nN.position);
    badges.fN.position.set(-2.4, AX + 1.2, 0); badges.fS.position.copy(badges.fN.position);
    Object.values(badges).forEach(b => { b.material.opacity = 0; b.visible = false; g.add(b); });
    badges.fN.scale.setScalar(.4); badges.fS.scale.setScalar(.4);
    const force = named(makeArrow(COL.force, .7), 'فعل مغناطيسي يعاكس حركة المغناطيس (قانون لنز)'); force.visible = false; g.add(force);
    const dm = new THREE.MeshBasicMaterial({ color: COL.current, transparent: true, opacity: 0, depthWrite: false }), dg = new THREE.SphereGeometry(.035, 10, 10);
    const dots = []; for (let i = 0; i < 36; i++) { const d = new THREE.Mesh(dg, dm); d.userData.u = i / 36; g.add(d); dots.push(d); }

    shadows(g);

    /* ---- physics state ---- */
    let xm = st.x, tx = st.x, rotY = st.nFace ? Math.PI : 0, flip = null, lift = 0;
    let phi = 0, phiPrev = null, rate = 0, vs = 0, mv = null, pendFlip = false;
    const curI = () => -NT * MS * rate / R_OHM * 1000;   // mA, > 0: near face is N
    const moveTo = (to, dur) => { mv = { from: tx, to: clamp(to, XMIN, XMAX), t: 0, dur }; };
    const startFlip = () => { st.nFace = !st.nFace; flip = { from: rotY, to: rotY + Math.PI, k: 0 }; };

    /* ---- axis-constrained drag of the magnet ---- */
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(), hitP = V(), nrm = V(), pt = V();
    const grab = []; magnet.traverse(o => { if (o.isMesh) grab.push(o); }); sled.traverse(o => { if (o.isMesh) grab.push(o); });
    let drag = null, off = 0;
    const over = e => { ctx.raycast(e, ray); return ray.intersectObjects(grab, false).length > 0; };
    const down = e => {
      if (drag !== null || !over(e)) return;
      e.stopPropagation(); ctx.controls.enabled = false; ctx.consumeClick();
      try { ctx.canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      nrm.set(0, ray.ray.direction.y, ray.ray.direction.z);
      if (nrm.lengthSq() < 1e-4) nrm.copy(UP); nrm.normalize();
      plane.setFromNormalAndCoplanarPoint(nrm, pt.set(xm, AX, 0));
      off = ray.ray.intersectPlane(plane, hitP) ? tx - hitP.x : 0;
      drag = e.pointerId; mv = null; pendFlip = false; ctx.canvas.style.cursor = 'grabbing';
    };
    const move = e => {
      if (drag === null) { ctx.canvas.style.cursor = over(e) ? 'grab' : ''; return; }
      if (e.pointerId !== drag) return;
      ctx.raycast(e, ray); if (!ray.ray.intersectPlane(plane, hitP)) return;
      tx = clamp(hitP.x + off, XMIN, XMAX);
    };
    const up = e => {
      if (drag === null || (e && e.pointerId !== drag)) return;
      drag = null; ctx.controls.enabled = true; ctx.canvas.style.cursor = '';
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

    const probePos = V(-1.2, AX + 1.5, 0);
    // qualitative flux trend (the book states Faraday's law in words, without a formula)
    const fluxTrend = () => Math.abs(curI()) < .05 ? 'التدفق المغناطيسي ثابت' : (phi * rate > 0 ? 'التدفق المغناطيسي يزداد' : 'التدفق المغناطيسي يتناقص');
    const pole = () => st.nFace ? 'الشمالي' : 'الجنوبي';
    const sim = {
      floor: 0, cam: [1.2, 6.4, 12.6], target: [.2, .9, .2],
      approach() { if (!flip) { pendFlip = false; moveTo(NEAR, 1.1); } },
      away() { if (!flip) { pendFlip = false; moveTo(FAR, 1.1); } },
      inside() { if (!flip) { pendFlip = false; moveTo(XMIN + .05, 1.6); } },
      // turning the magnet round needs room: take it away from the coil first
      flip() { if (flip || pendFlip) return; if (xm < 2.4) { moveTo(Math.max(3.2, tx), 1.1); pendFlip = true; } else startFlip(); },
      readout() {
        const I = curI();
        let note;
        if (flip) note = 'نوجّه القطب الآخر للمغناطيس نحو الوشيعة: يتغيّر التدفق المغناطيسي فتنحرف إبرة المقياس لحظياً.';
        else if (Math.abs(vs) < .08 && Math.abs(I) < .05) note = xm < XIN
          ? 'عند تثبيت المغناطيس داخل الوشيعة لا تنحرف إبرة المقياس، أي لا يمرّ تيار كهربائي: التدفق المغناطيسي لا يتغيّر.'
          : 'المغناطيس ساكن: التدفق المغناطيسي الذي يجتاز الوشيعة لا يتغيّر، فلا تنحرف إبرة المقياس.';
        else {
          const p = I > 0 ? 'شمالياً' : 'جنوبياً';
          note = vs < 0 ? `عند تقريب القطب ${pole()} للمغناطيس من أحد وجهي الوشيعة تنحرف إبرة المقياس، مما يدلّ على مرور تيار كهربائي متحرّض. يصبح وجه الوشيعة المقابل للمغناطيس ${p} فيعاكس التقريب (قانون لنز).`
            : `عند تبعيد القطب ${pole()} للمغناطيس عن أحد وجهي الوشيعة تنحرف إبرة المقياس في الاتجاه المعاكس، فجهة التيار المتحرّض تعاكس جهته السابقة. يصبح وجه الوشيعة المقابل للمغناطيس ${p} فيعاكس التبعيد (قانون لنز).`;
        }
        return {
          cap: 'شدة التيار الكهربائي المتحرّض', value: Math.abs(I) < 1e-3 ? 0 : I / 1000, unit: 'A',
          formula: `${fluxTrend()}، ودلالة المقياس I`,
          note,
        };
      },
      probe: () => ({ pos: probePos, show: true, text: fluxTrend() }),
      update(dt, time) {
        dt = Math.max(dt, 1e-4);
        // motion of the magnet: the step buttons move it smoothly (speeding up, then slowing down)
        if (mv && drag === null) {
          mv.t = Math.min(1, mv.t + dt / mv.dur); const e = (1 - Math.cos(Math.PI * mv.t)) / 2;
          tx = mv.from + (mv.to - mv.from) * e;
          if (mv.t >= 1) { mv = null; if (pendFlip && !flip) { pendFlip = false; startFlip(); } }
        }
        const xPrev = xm;
        xm += (tx - xm) * Math.min(1, dt * 16);
        if (Math.abs(tx - xm) < 1e-5) xm = tx;
        st.x = xm;
        vs += ((xm - xPrev) / dt - vs) * Math.min(1, dt * 10);
        if (flip) {
          flip.k = Math.min(1, flip.k + dt / .8); const e = flip.k * flip.k * (3 - 2 * flip.k);
          rotY = flip.from + (flip.to - flip.from) * e; lift = Math.sin(Math.PI * flip.k) * .55;
          if (flip.k >= 1) { flip = null; lift = 0; }
        }
        magRoot.position.set(xm, AX + lift, 0); magRoot.rotation.y = rotY; sled.position.x = xm;
        const c = -Math.cos(rotY);   // +1: N faces the coil

        // flux and its rate of change (per turn, per unit strength)
        phi = fluxPerTurn(xm, c);
        if (phiPrev === null) phiPrev = phi;
        rate += ((phi - phiPrev) / dt - rate) * Math.min(1, dt * 14);
        phiPrev = phi;
        if (Math.abs(rate) < 1e-12) rate = 0;
        const I = curI(), aI = Math.abs(I);

        // galvanometer: damped spring towards the deflection, with end stops
        setMeter(galv, I / I_FS, dt);

        // which field lines pass through the near face of the coil
        const cr = Math.cos(rotY), aF = Math.abs(cr) > .25 ? (X1 - xm) / cr : null;
        const base = .14 + .05 * MS, hi = Math.min(.95, .5 + .09 * MS);
        shapes.forEach(sh => {
          let thr = false;
          if (aF !== null && !lift) {
            const p = sh.pts;
            for (let i = 1; i < p.length; i++) {
              const a0 = p[i - 1][0], a1 = p[i][0];
              if ((a0 - aF) * (a1 - aF) <= 0 && a0 !== a1) { const r = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * (aF - a0) / (a1 - a0); if (r < RC) { thr = true; break; } }
            }
          }
          sh.k += ((thr ? 1 : 0) - sh.k) * Math.min(1, dt * 8);
          sh.m.opacity = base + (hi - base) * sh.k; sh.m.color.copy(fieldCol).lerp(hiCol, sh.k * .6);
          sh.am.opacity = Math.min(1, sh.m.opacity + .2);
        });

        // induced poles on the coil faces (Lenz)
        const vis = clamp((aI - .08) / 1.2, 0, 1), nearN = I > 0;
        const setB = (b, on) => { const o = on ? vis : 0; b.material.opacity += (o - b.material.opacity) * Math.min(1, dt * 12); b.visible = b.material.opacity > .02; };
        setB(badges.nN, nearN); setB(badges.nS, !nearN); setB(badges.fN, !nearN); setB(badges.fS, nearN);
        badges.nN.scale.setScalar(.5 + .06 * vis); badges.nS.scale.setScalar(.5 + .06 * vis);

        // reaction force on the magnet: repulsion if the near face matches the facing pole, attraction otherwise
        force.visible = aI > .25 && !flip;
        if (force.visible) {
          const repel = nearN === (c > 0);
          force.position.set(xm + (repel ? .2 : -.2), AX + .55 + lift, 0);
          force.rotation.set(0, 0, repel ? -Math.PI / 2 : Math.PI / 2);
          force.setLen(clamp(.25 + aI / I_FS * 1.1, .25, 1.5));
        }

        // moving charges in the winding (I > 0 → positive circulation about +x)
        dm.opacity += (clamp(aI / 1.5, 0, 1) * .95 - dm.opacity) * Math.min(1, dt * 8);
        const sp = clamp(I / I_FS, -1.5, 1.5) * .05;
        dots.forEach(d => { let u = d.userData.u + sp * dt; u -= Math.floor(u); d.userData.u = u; curve.getPoint(u, d.position); d.position.y += (d.position.y - AX) * .07; d.position.z *= 1.07; d.visible = dm.opacity > .03; });
      },
      dispose() { if (helix) helix.geometry.dispose(); },
    };
    return sim;
  },
};
