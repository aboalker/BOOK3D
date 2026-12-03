// Lab `generator` (Unit 1, p 28): the electric generator (coil turning in a magnet's field).
import { THREE, RoundedBoxGeometry, COL, V, mat, copperMat, basic, wrapPi, clamp, named, shadows, cable, textSprite, createAssembly } from '../core.js';
import { makeGalvanometer, setMeter } from './induction.js';

/*
 * Electric generator (book p28): a coil («ملف») turning between a north pole («قطب شمالي») and a south pole
 * («قطب جنوبي»). The book gives no formula here, only the idea: turning the coil changes the magnetic flux through it,
 * so an induced current flows (it lights the lamp and changes direction every half turn, as the centre-zero
 * ammeter of p25 shows), and the generator turns kinetic energy into electrical energy.
 * The axle runs along z, the field runs from the N block (+x) to the S block (−x).
 * The rectangular coil lies in the rotor's local y–z plane, so its normal is the rotor's local x axis.
 * With r the rotor angle (r = 0: coil faces the poles, flux is maximal),
 *   Φ ∝ cos r   →   induced current ∝ ω·sin r (model only; nothing of this is shown to the student).
 * 1 scene unit = 7 cm (only used to size the coil drawing).
 */
const AXY = 1.45;                 // axle height
const GAP = 1.25;                 // pole faces at x = ±GAP
const ZR1 = 1.95, ZR2 = 2.3;      // slip rings
const ZB1 = -1.85, ZB2 = 2.75;    // bearings
const ZC = 3.12;                  // crank hub
const RR = .3;                    // slip ring radius
const V_BULB = 6;                 // bulb rating (V)
const KE = .64;                   // emf per angular speed (V·s): the lamp is fully lit near 1.5 turns per second
const R_TOT = 12;                 // lamp + ammeter resistance (Ω)
const I_FS = 1;                   // ammeter full scale (A)
const A_COIL = 100;               // coil area (cm²), fixed

function coilDims(Acm2) { const au = Acm2 / 49, b = Math.sqrt(au / 1.28); return { a: 1.28 * b, b }; }
function coilPath(a, b) {
  const hz = a / 2, hy = b / 2, rc = .14, gp = .11, P = new THREE.CurvePath();
  const L = (p, q) => P.add(new THREE.LineCurve3(p, q));
  const Q = (p, c, q) => P.add(new THREE.QuadraticBezierCurve3(p, c, q));
  L(V(0, gp, hz), V(0, hy - rc, hz)); Q(V(0, hy - rc, hz), V(0, hy, hz), V(0, hy, hz - rc));
  L(V(0, hy, hz - rc), V(0, hy, -hz + rc)); Q(V(0, hy, -hz + rc), V(0, hy, -hz), V(0, hy - rc, -hz));
  L(V(0, hy - rc, -hz), V(0, -hy + rc, -hz)); Q(V(0, -hy + rc, -hz), V(0, -hy, -hz), V(0, -hy, -hz + rc));
  L(V(0, -hy, -hz + rc), V(0, -hy, hz - rc)); Q(V(0, -hy, hz - rc), V(0, -hy, hz), V(0, -hy + rc, hz));
  L(V(0, -hy + rc, hz), V(0, -gp, hz));
  return P;
}
function makeBulb() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new RoundedBoxGeometry(1.0, .22, .8, 4, .07), mat(0x2b2f33, { roughness: .5 })); base.position.y = .11; g.add(base);
  const holder = new THREE.Mesh(new THREE.CylinderGeometry(.17, .2, .32, 32), mat(0x1e1e1e, { roughness: .45 })); holder.position.y = .38; g.add(holder);
  const screw = new THREE.Mesh(new THREE.CylinderGeometry(.15, .15, .16, 32), mat(0xb9a06a, { metalness: 1, roughness: .3 })); screw.position.y = .6; g.add(screw);
  const glassM = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .22, roughness: .05, metalness: 0, clearcoat: 1, emissive: 0xffc27a, emissiveIntensity: 0, depthWrite: false });
  const glass = new THREE.Mesh(new THREE.SphereGeometry(.34, 40, 28), glassM); glass.position.y = .98; g.add(glass);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.14, .15, .16, 32, 1, true), glassM); neck.position.y = .7; g.add(neck);
  const filM = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: .5, emissive: 0xff7a2a, emissiveIntensity: 0 });
  class Fil extends THREE.Curve { getPoint(u, o = new THREE.Vector3()) { const p = u * Math.PI * 2 * 7; return o.set(-.11 + .22 * u, .98 + .025 * Math.cos(p), .025 * Math.sin(p)); } }
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new Fil(), 140, .007, 5, false), filM));
  const sup = mat(0x8a8a8a, { metalness: .8, roughness: .4 });
  [-.11, .11].forEach(x => { const w = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .3, 6), sup); w.position.set(x, .83, 0); g.add(w); });
  const term = {};
  [['a', -.33], ['b', .33]].forEach(([k, x]) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(.045, .05, .18, 16), mat(0xc9a14a, { metalness: 1, roughness: .3 })); p.position.set(x, .31, .2); g.add(p);
    const n = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .07, 20), mat(0x1e1e1e, { roughness: .45 })); n.position.set(x, .36, .2); g.add(n);
    term[k] = V(x, .4, .2);
  });
  const light = new THREE.PointLight(0xffc98a, 0, 6, 2); light.position.y = .98; g.add(light);
  g.userData = { glassM, filM, light, terminals: term };
  return g;
}

export default {
  id: 'generator', tab: 'المولّد',
  title: 'المولّد الكهربائي',
  lead: 'يتكوّن المولّد الكهربائي من مغناطيس (قطب شمالي وقطب جنوبي) وملف. عندما يدور الملف ضمن الحقل المغناطيسي يتغيّر التدفق المغناطيسي الذي يجتازه، فيتولّد تيار كهربائي متحرّض في المولّد. المولّد يعمل على تحويل الطاقة الحركية إلى طاقة كهربائية.',
  caption: 'أدر الذراع بإصبعك أو غيّر سرعة دوران الملف، وراقب المصباح وإبرة المقياس. انزع المغناطيسين ولاحظ.',
  state: { n: 1.5 },
  ctl: [
    { k: 'n', l: 'سرعة دوران الملف', min: 0, max: 3, step: .1, u: 'دورة في الثانية' },
  ],
  sw: [],
  goal: null,

  build(g, st, ctx) {
    /* ---- magnets (removable) and the field between them ---- */
    const mkMagnet = (txt, col, x) => {
      const m = named(new THREE.Group(), txt === 'N' ? 'قطب شمالي' : 'قطب جنوبي'); m.position.set(x, 0, 0);
      const blk = new THREE.Mesh(new RoundedBoxGeometry(1.3, 2.9, 3.0, 5, .12), mat(col, { roughness: .42 })); blk.position.y = 1.45; m.add(blk);
      const lb = textSprite(txt, { size: 84, color: '#fff', bg: null }); lb.position.set(0, 3.15, 0); lb.scale.setScalar(.55); m.add(lb);
      g.add(m); return m;
    };
    const magN = mkMagnet('N', COL.north, GAP + .65), magS = mkMagnet('S', COL.south, -GAP - .65);

    const field = named(new THREE.Group(), 'خطوط الحقل المغناطيسي'); g.add(field);
    const fm = basic(COL.field, { opacity: .5 }), fam = basic(COL.arrow, { opacity: .7 });
    const fGeo = new THREE.CylinderGeometry(.013, .013, 2 * GAP, 6), cg = new THREE.ConeGeometry(.06, .2, 12);
    const fArrows = [];
    [-.75, 0, .75].forEach(dy => [-1.05, 0, 1.05].forEach(z => {
      const l = new THREE.Mesh(fGeo, fm); l.rotation.z = Math.PI / 2; l.position.set(0, AXY + dy, z); field.add(l);
      const a = new THREE.Mesh(cg, fam); a.rotation.z = Math.PI / 2; a.userData.x0 = Math.random() * 2 * GAP; a.position.set(0, AXY + dy, z); field.add(a); fArrows.push(a);
    }));

    /* ---- bearings ---- */
    const steel = mat(0x8d949b, { metalness: .85, roughness: .32 });
    [ZB1, ZB2].forEach(z => {
      const bg = named(new THREE.Group(), 'حامل محور الدوران'); g.add(bg);
      const post = new THREE.Mesh(new RoundedBoxGeometry(.5, AXY, .36, 3, .06), mat(0x4a5058, { roughness: .45, metalness: .3 })); post.position.set(0, AXY / 2, z); bg.add(post);
      const foot = new THREE.Mesh(new RoundedBoxGeometry(.9, .1, .6, 3, .04), mat(0x4a5058, { roughness: .45, metalness: .3 })); foot.position.set(0, .05, z); bg.add(foot);
      const hs = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .38, 32), steel); hs.rotation.x = Math.PI / 2; hs.position.set(0, AXY, z); bg.add(hs);
    });

    /* ---- rotor: axle, coil, slip rings, crank ---- */
    const rotor = new THREE.Group(); rotor.position.set(0, AXY, 0); g.add(rotor);
    const zAx = (geo) => { geo.rotateX(Math.PI / 2); return geo; };
    const axle = named(new THREE.Mesh(zAx(new THREE.CylinderGeometry(.07, .07, ZC + .1 - (ZB1 - .25), 24)), steel), 'محور دوران الملف'); axle.position.z = (ZC + .1 + ZB1 - .25) / 2; rotor.add(axle);
    // two rings carry the coil's ends out to the circuit (the book's figure shows them without a name)
    const rings = named(new THREE.Group(), 'حلقتان يتّصل بهما طرفا الملف'); rotor.add(rings);
    const sleeve = new THREE.Mesh(zAx(new THREE.CylinderGeometry(.22, .22, .78, 32)), mat(0x3a2a1e, { roughness: .6 })); sleeve.position.z = (ZR1 + ZR2) / 2; rings.add(sleeve);
    const brass = mat(0xc8a25a, { metalness: 1, roughness: .28 });
    [ZR1, ZR2].forEach(z => { const r = new THREE.Mesh(zAx(new THREE.CylinderGeometry(RR, RR, .14, 40)), brass); r.position.z = z; rings.add(r); });
    const crank = named(new THREE.Group(), 'ذراع تدوير الملف'); crank.position.z = ZC; rotor.add(crank);
    const crM = mat(0x2f3439, { roughness: .4, metalness: .5 });
    const chub = new THREE.Mesh(zAx(new THREE.CylinderGeometry(.2, .2, .14, 32)), crM); crank.add(chub);
    const arm = new THREE.Mesh(new RoundedBoxGeometry(.18, 1.05, .1, 3, .04), crM); arm.position.set(0, .45, .04); crank.add(arm);
    const pin = new THREE.Mesh(zAx(new THREE.CylinderGeometry(.04, .04, .2, 12)), steel); pin.position.set(0, .9, .14); crank.add(pin);
    const handle = new THREE.Mesh(zAx(new THREE.CapsuleGeometry(.09, .34, 8, 20)), mat(0x6b3f22, { roughness: .55 })); handle.position.set(0, .9, .42); crank.add(handle);

    const coilG = named(new THREE.Group(), 'ملف'); rotor.add(coilG);
    const cu = copperMat();
    let coilMesh = null, hubs = [], leads = [], path = null, areaNow = 0;
    const hubGeo = zAx(new THREE.CylinderGeometry(.12, .12, .16, 20)), hubM = mat(0x2b2f33, { roughness: .5 });
    const setArea = A => {
      if (A === areaNow) return; areaNow = A;
      [coilMesh, ...hubs, ...leads].forEach(o => { if (o) { coilG.remove(o); if (o.geometry !== hubGeo) o.geometry.dispose(); } });
      const { a, b } = coilDims(A); path = coilPath(a, b);
      coilMesh = new THREE.Mesh(new THREE.TubeGeometry(path, 160, .065, 8, false), cu); coilMesh.castShadow = true; coilG.add(coilMesh);
      hubs = [-a / 2, a / 2].map(z => { const h = new THREE.Mesh(hubGeo, hubM); h.position.z = z; h.castShadow = true; coilG.add(h); return h; });
      leads = [[.11, ZR1], [-.11, ZR2]].map(([y, z]) => {
        const len = z - a / 2, l = new THREE.Mesh(zAx(new THREE.CylinderGeometry(.03, .03, len, 8)), cu); l.position.set(0, y, a / 2 + len / 2); coilG.add(l); return l;
      });
    };
    setArea(A_COIL);

    // moving charges around the coil (positive emf → along the path direction)
    const dm = new THREE.MeshBasicMaterial({ color: COL.current, transparent: true, opacity: 0, depthWrite: false }), dg = new THREE.SphereGeometry(.045, 10, 10);
    const dots = []; for (let i = 0; i < 22; i++) { const d = new THREE.Mesh(dg, dm); d.userData.u = i / 22; coilG.add(d); dots.push(d); }

    /* ---- two sliding contacts on the rings ---- */
    const contacts = named(new THREE.Group(), 'قطعتا تماس تنقلان التيار من الملف إلى الدارة'); g.add(contacts);
    const bp = new THREE.Mesh(new RoundedBoxGeometry(.32, AXY + .3, .9, 3, .06), mat(0x3b2f26, { roughness: .6 })); bp.position.set(.98, (AXY + .3) / 2, (ZR1 + ZR2) / 2); contacts.add(bp);
    const bTerm = [];
    [ZR1, ZR2].forEach((z, i) => {
      const armB = new THREE.Mesh(new RoundedBoxGeometry(.46, .06, .1, 2, .02), brass); armB.position.set(.64, AXY + .02, z); contacts.add(armB);
      const carbon = new THREE.Mesh(new RoundedBoxGeometry(.13, .15, .12, 2, .02), mat(0x2a2a2a, { roughness: .85 })); carbon.position.set(RR + .065, AXY, z); contacts.add(carbon);
      const tz = i ? ZR2 + .14 : ZR1 - .14;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(.045, .05, .2, 16), mat(0xc9a14a, { metalness: 1, roughness: .3 })); p.position.set(.98, AXY + .4, tz); contacts.add(p);
      const n = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .07, 20), mat(i ? 0x1e1e1e : 0xb8322a, { roughness: .45 })); n.position.set(.98, AXY + .46, tz); contacts.add(n);
      bTerm.push(V(.98, AXY + .5, tz));
    });

    /* ---- lamp and the sensitive centre-zero ammeter in series, cables ---- */
    const bulb = makeBulb(); bulb.position.set(3.0, 0, 3.0); bulb.scale.setScalar(1.3); bulb.userData.name = 'مصباح كهربائي'; g.add(bulb);
    const galv = makeGalvanometer(); galv.position.set(4.5, 0, -.4); galv.rotation.y = -.2; g.add(galv);
    g.updateMatrixWorld(true);
    const ba = bulb.localToWorld(bulb.userData.terminals.a.clone()), bb = bulb.localToWorld(bulb.userData.terminals.b.clone());
    const ga = galv.localToWorld(galv.userData.terminals.a.clone()), gb = galv.localToWorld(galv.userData.terminals.b.clone());
    // ring 1 -> lamp -> ammeter -> ring 2
    cable(g, [bTerm[0], V(1.3, AXY + .8, ZR1 - .3), V(1.6, .05, 2.6), V(ba.x - .4, .05, ba.z + .3), V(ba.x, ba.y + .35, ba.z + .1), ba], 0xb8322a);
    cable(g, [bb, V(bb.x + .05, bb.y + .3, bb.z - .1), V(bb.x + .6, .04, bb.z - .8), V(gb.x + .2, .04, gb.z + 1.0), V(gb.x + .1, gb.y + .4, gb.z + .3), gb]);
    cable(g, [bTerm[1], V(1.35, AXY + .85, ZR2 + .3), V(2.2, .05, 1.9), V(ga.x - .6, .05, ga.z + 1.0), V(ga.x - .1, ga.y + .4, ga.z + .3), ga], 0xb8322a);
    const { glassM, filM, light } = bulb.userData;
    const filCold = new THREE.Color(0xff5a1a), filHot = new THREE.Color(0xffe2b0);

    shadows(g);

    /* ---- crank drag (registered before the assembly so it wins when the crank is in front) ---- */
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -(ZC + .3)), hitP = V();
    const crankMeshes = [], magMeshes = [];
    crank.traverse(o => { if (o.isMesh) crankMeshes.push(o); });
    [magN, magS].forEach(m => m.traverse(o => { if (o.isMesh) magMeshes.push(o); }));
    const pickList = [...crankMeshes, ...magMeshes];
    let drag = null, rT = 0;
    const onCrank = e => { ctx.raycast(e, ray); const h = ray.intersectObjects(pickList, false)[0]; return !!h && crankMeshes.includes(h.object); };
    const angAt = e => { ctx.raycast(e, ray); return ray.ray.intersectPlane(plane, hitP) ? Math.atan2(hitP.y - AXY, hitP.x) : null; };

    /* ---- rotor state ---- */
    let r = 0, w = 0, temp = 0, emfNow = 0;

    const down = e => {
      if (drag || !onCrank(e)) return;
      const a = angAt(e); if (a === null) return;
      e.stopImmediatePropagation(); e.stopPropagation(); ctx.controls.enabled = false; ctx.consumeClick();
      try { ctx.canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      drag = { id: e.pointerId, last: a }; rT = r; ctx.canvas.style.cursor = 'grabbing';
    };
    const move = e => {
      if (!drag) { if (!e.buttons) ctx.canvas.style.cursor = onCrank(e) ? 'grab' : ''; return; }
      if (e.pointerId !== drag.id) return;
      const a = angAt(e); if (a === null) return;
      rT += wrapPi(a - drag.last); drag.last = a;
    };
    const up = e => { if (!drag || (e && e.pointerId !== drag.id)) return; drag = null; ctx.controls.enabled = true; ctx.canvas.style.cursor = ''; };
    ctx.canvas.addEventListener('pointerdown', down, true);
    ctx.onDispose(() => {
      ctx.canvas.removeEventListener('pointerdown', down, true); ctx.canvas.removeEventListener('pointermove', move);
      ctx.canvas.removeEventListener('pointerup', up); ctx.canvas.removeEventListener('pointercancel', up);
      ctx.controls.enabled = true; ctx.canvas.style.cursor = '';
    });

    const assembly = createAssembly(ctx, g, [
      { obj: magN, scatter: V(5.6, 0, 3.6) },
      { obj: magS, scatter: V(-3.8, 0, 3.4) },
    ]);
    // after the assembly's own listeners, so the crank hover cursor is not overwritten
    ctx.canvas.addEventListener('pointermove', move);
    ctx.canvas.addEventListener('pointerup', up);
    ctx.canvas.addEventListener('pointercancel', up);
    const Beff = () => assembly.parts.filter(p => p.placed).length / 2;   // 1 with both magnets in place

    const probePos = V(0, AXY + 1.75, 0);
    return {
      floor: 0, cam: [3.6, 6.4, 12.2], target: [1.2, 1.3, .6],
      assembly,
      readout() {
        const B = Beff(), f = Math.abs(w) / (2 * Math.PI), I = emfNow / R_TOT;
        let note;
        if (B === 0) note = 'لا يوجد حقل مغناطيسي، فلا يتغيّر التدفق المغناطيسي ولا يتولّد تيار متحرّض. أعد القطبين إلى مكانيهما.';
        else if (f < .02) note = 'الملف ساكن: لا يتغيّر التدفق المغناطيسي الذي يجتازه، فلا يتولّد تيار متحرّض. أدر الملف.';
        else note = 'عندما يدور الملف ضمن الحقل المغناطيسي يتغيّر التدفق المغناطيسي الذي يجتازه، فيتولّد تيار كهربائي متحرّض في المولّد يضيء المصباح، وتتغيّر جهته كل نصف دورة (راقب إبرة المقياس). المولّد يحوّل الطاقة الحركية إلى طاقة كهربائية.';
        return {
          cap: 'شدة التيار الكهربائي المتحرّض', value: Math.abs(I) < 1e-4 ? 0 : I, unit: 'A',
          formula: 'دلالة المقياس I',
          note,
        };
      },
      probe: () => ({ pos: probePos, show: Beff() > 0 && Math.abs(w) > .05, text: 'تيار متحرّض' }),
      update(dt) {
        assembly.update(dt);
        dt = Math.max(dt, 1e-4);
        const rPrev = r;
        if (drag) {
          r += (rT - r) * Math.min(1, dt * 22);
          w += ((r - rPrev) / dt - w) * Math.min(1, dt * 8);
        } else {
          w += (st.n * 2 * Math.PI - w) * Math.min(1, dt / .9);
          r += w * dt;
        }
        rotor.rotation.z = r;

        emfNow = KE * Beff() * w * Math.sin(r);
        setMeter(galv, emfNow / R_TOT / I_FS, dt);

        // bulb: filament temperature lags the electrical power, so slow AC flickers and fast AC looks steady
        const P = (emfNow / V_BULB) ** 2;
        temp += (P - temp) * Math.min(1, dt * 14);
        const br = clamp(temp, 0, 1.6);
        filM.emissiveIntensity = br * 3.2; filM.emissive.copy(filCold).lerp(filHot, clamp(br, 0, 1));
        glassM.emissiveIntensity = br * .22; light.intensity = br * 4;

        // field lines and charges
        const B = Beff(), op = B ? .15 + .3 * B : 0;
        fm.opacity += (op - fm.opacity) * Math.min(1, dt * 8); fam.opacity = Math.min(1, fm.opacity * 1.4);
        field.visible = fm.opacity > .02;
        fArrows.forEach(a => { a.userData.x0 = (a.userData.x0 + dt * .5) % (2 * GAP); a.position.x = GAP - .1 - a.userData.x0 * (2 * GAP - .2) / (2 * GAP); });
        const aE = Math.abs(emfNow);
        dm.opacity += (clamp(aE / 1.5, 0, 1) * .95 - dm.opacity) * Math.min(1, dt * 10);
        const sp = clamp(emfNow / V_BULB, -1.5, 1.5) * .25;
        dots.forEach(d => { let u = d.userData.u + sp * dt; u -= Math.floor(u); d.userData.u = u; path.getPointAt(u, d.position); d.position.x += .07; d.visible = dm.opacity > .03; });
      },
    };
  },
};
