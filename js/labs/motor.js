// Lab `motor` (Unit 1, pp 20, 32-33): the DC electric motor, can be taken apart and reassembled.
import { THREE, RoundedBoxGeometry, COL, UP, V, mat, copperMat, named, shadows, makeBattery, makeSwitch, stepSwitch, cable, makeArrow, fieldLines, textSprite, poleBadge, createAssembly } from '../core.js';

const H = 1.6;            // axle height above the board (scene units)
const A_M = .002;         // coil area: 5 cm × 4 cm (m²)
const L_M = .05;          // length of one coil side inside the field (m)
const NT = 20;            // turns in the coil (fixed: the book does not vary it for the motor)
const BT = .5;            // field between the magnets (T, fixed: the book only varies the current here)
const KR = 6;             // steady speed (turns per minute) = KR · N · B · I
// viscous friction chosen so that the time-averaged torque (2/π)·N·B·I·A balances it at KR·N·B·I rpm
const DAMP = (2 / Math.PI) * A_M / (KR * 2 * Math.PI / 60);
const INERT = DAMP * 1.1; // about one second to settle
const W0 = 2 * Math.PI * 1.5, WM = 2 * Math.PI * 4; // on-screen spin is compressed above 90 rpm so it never strobes
const visW = w => { const a = Math.abs(w); return Math.sign(w) * (a < W0 ? a : W0 + (WM - W0) * Math.tanh((a - W0) / (WM - W0))); };

/** Thick arc (annular sector) in the xy plane, extruded along z and centred on z = 0. */
function arcShell(r1, r2, a0, a1, len, bev = .03) {
  const s = new THREE.Shape();
  s.moveTo(r2 * Math.cos(a0), r2 * Math.sin(a0));
  s.absarc(0, 0, r2, a0, a1, false);
  s.lineTo(r1 * Math.cos(a1), r1 * Math.sin(a1));
  s.absarc(0, 0, r1, a1, a0, true);
  const d = len - 2 * bev;
  const geo = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 28 });
  geo.translate(0, 0, -d / 2);
  return geo;
}

export default {
  id: 'motor', tab: 'المحرك الكهربائي',
  title: 'المحرّك الكهربائي',
  lead: 'أغلق دارة المحرّك: يمرّ التيار الكهربائي في ملف موضوع في الحقل المغناطيسي بين قطبي مغناطيس، فتؤثّر القوة الكهرطيسية في ضلعي الملف فيدور، كما تدور شفرات المروحة الكهربائية. المحرّك الكهربائي يحوّل الطاقة الكهربائية إلى طاقة حركية.',
  caption: 'أغلق القاطعة وراقب دوران الملف، ثم زد شدة التيار. فكّ القطع ثم ركّبها من جديد.',
  state: { on: true, I: 2, rev: false, field: true, slow: false },
  ctl: [
    { k: 'I', l: 'شدة التيار الكهربائي I', min: 0, max: 5, step: .1, u: 'A' },
  ],
  sw: [{ k: 'rev', l: 'أغيّر جهة التيار' }, { k: 'field', l: 'خطوط الحقل المغناطيسي' }, { k: 'slow', l: 'حركة بطيئة' }],
  goal: null,

  build(g, st, ctx) {
    /* ---------- base ---------- */
    const board = named(new THREE.Mesh(new RoundedBoxGeometry(8.4, .14, 6.6, 5, .07), mat(0xd9c7a8, { roughness: .85 })), 'قاعدة المحرّك'); board.position.set(.8, -.07, .7); g.add(board);
    [[-3, -2.2], [4.6, -2.2], [-3, 3.6], [4.6, 3.6]].forEach(([x, z]) => { const f = new THREE.Mesh(new THREE.CylinderGeometry(.18, .22, .48, 20), mat(0x6b4a33)); f.position.set(x, -.38, z); g.add(f); });
    const postMat = mat(0x5a5f66, { metalness: .6, roughness: .4 }), brass = mat(0xc9a14a, { metalness: 1, roughness: .3 });
    [-1.25, 1.85].forEach(z => {
      const p = named(new THREE.Mesh(new RoundedBoxGeometry(.3, H + .2, .2, 3, .05), postMat), 'حامل محور الدوران'); p.position.set(0, (H + .2) / 2, z); g.add(p);
      const b = named(new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .24, 24), brass), 'حامل محور الدوران'); b.rotation.x = Math.PI / 2; b.position.set(0, H, z); g.add(b);
    });

    /* ---------- magnets (two curved permanent magnets, N on -x, S on +x: B points along +x) ---------- */
    const R1 = 1, R2 = 1.45, ML = 1.7;
    const makeMagnet = (north) => {
      const m = named(new THREE.Group(), north ? 'مغناطيس: قطب شمالي' : 'مغناطيس: قطب جنوبي'); const sx = north ? -1 : 1; m.position.set(sx * 1.25, 0, 0);
      const a0 = north ? Math.PI * .75 : -Math.PI * .25;
      const arc = new THREE.Mesh(arcShell(R1, R2, a0, a0 + Math.PI / 2, ML, .04), mat(north ? COL.north : COL.south, { roughness: .4 }));
      arc.position.set(-sx * 1.25, H, 0); m.add(arc);
      const foot = new THREE.Mesh(new RoundedBoxGeometry(.75, .78, 1.5, 3, .06), mat(0x3d4247, { metalness: .5, roughness: .45 }));
      foot.position.set(-sx * .13, .39, 0); m.add(foot);
      const badge = poleBadge(north ? 'N' : 'S'); badge.position.set(-sx * 1.25 + sx * 1.15, H + 1.3, 0); m.add(badge);
      g.add(m); return m;
    };
    const magN = makeMagnet(true), magS = makeMagnet(false);

    /* ---------- armature: axle + coil (rotor spins about z) ---------- */
    const arm = named(new THREE.Group(), 'الملف ومحور الدوران'); g.add(arm);
    const armLift = new THREE.Group(); arm.add(armLift);
    const rotor = new THREE.Group(); rotor.position.y = H; armLift.add(rotor);
    const axle = named(new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 3.75, 16), mat(0xb8bec4, { metalness: .9, roughness: .25 })), 'محور الدوران'); axle.rotation.x = Math.PI / 2; axle.position.z = .42; rotor.add(axle);
    const pulley = named(new THREE.Mesh(new THREE.CylinderGeometry(.28, .28, .1, 32), mat(0x2e3236, { roughness: .5 })), 'بكرة على محور الدوران'); pulley.rotation.x = Math.PI / 2; pulley.position.z = 2.15; rotor.add(pulley);
    const mark = new THREE.Mesh(new RoundedBoxGeometry(.06, .2, .03, 2, .01), mat(0xf2efe8)); mark.position.set(0, .16, 2.21); rotor.add(mark);
    const cu = copperMat();
    const coilG = named(new THREE.Group(), 'الملف'); rotor.add(coilG);
    const segGeo = new THREE.CylinderGeometry(1, 1, 1, 14), jointGeo = new THREE.SphereGeometry(1, 14, 10);
    const a = .7, zf = .8, zb = -.8, li = .15, zc = 1.27;
    const c1 = V(a, 0, zf), c2 = V(a, 0, zb), c3 = V(-a, 0, zb), c4 = V(-a, 0, zf), e1 = V(li, 0, zf), e2 = V(-li, 0, zf), kA = V(.155, 0, zc), kB = V(-.155, 0, zc);
    const bars = [], joints = [];
    const bar = (p, q, fixed) => {
      const m = new THREE.Mesh(segGeo, cu); m.position.copy(p).add(q).multiplyScalar(.5);
      m.quaternion.setFromUnitVectors(UP, q.clone().sub(p).normalize()); m.userData.len = p.distanceTo(q);
      if (fixed) m.scale.set(fixed, m.userData.len, fixed); else bars.push(m);
      coilG.add(m);
    };
    [[e1, c1], [c1, c2], [c2, c3], [c3, c4], [c4, e2]].forEach(([p, q]) => bar(p, q));
    bar(kA, e1, .022); bar(kB, e2, .022);
    [c1, c2, c3, c4, e1, e2].forEach(p => { const j = new THREE.Mesh(jointGeo, cu); j.position.copy(p); coilG.add(j); joints.push(j); });
    const setThickness = t => { bars.forEach(m => m.scale.set(t, m.userData.len, t)); joints.forEach(j => j.scale.setScalar(t)); };

    // current dots travel A -> B along the winding (offset onto the outside of the bundle)
    const path = [[kA, e1, V()], [e1, c1, V(0, 0, 1)], [c1, c2, V(1, 0, 0)], [c2, c3, V(0, 0, -1)], [c3, c4, V(-1, 0, 0)], [c4, e2, V(0, 0, 1)], [e2, kB, V()]]
      .map(([p, q, o]) => ({ p, q, o, len: p.distanceTo(q) }));
    const pathLen = path.reduce((s, x) => s + x.len, 0);
    const dm = new THREE.MeshBasicMaterial({ color: COL.current }), dg = new THREE.SphereGeometry(.045, 10, 8);
    const dots = []; for (let i = 0; i < 22; i++) { const d = new THREE.Mesh(dg, dm); d.userData.u = i / 22; d.visible = false; rotor.add(d); dots.push(d); }

    /* ---------- two half rings on an insulating sleeve (the book does not name this part) ---------- */
    const com = named(new THREE.Group(), 'نصفا حلقة يعكسان جهة التيار في الملف كل نصف دورة'); com.position.set(0, 0, 1.4); g.add(com);
    const comLift = new THREE.Group(); com.add(comLift);
    const comSpin = new THREE.Group(); comSpin.position.y = H; comLift.add(comSpin);
    const gap = .14;
    const halfA = new THREE.Mesh(arcShell(.13, .17, -Math.PI / 2 + gap, Math.PI / 2 - gap, .3, .012), copperMat());
    const halfB = new THREE.Mesh(arcShell(.13, .17, Math.PI / 2 + gap, Math.PI * 1.5 - gap, .3, .012), mat(0xc4a062, { metalness: 1, roughness: .3 }));
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(.128, .128, .36, 24), mat(0x2a2624, { roughness: .6 })); sleeve.rotation.x = Math.PI / 2;
    comSpin.add(halfA, halfB, sleeve);

    /* ---------- two carbon contacts on sprung brass holders (not named in the book) ---------- */
    const brushes = named(new THREE.Group(), 'قطعتا تماس توصلان التيار إلى الملف'); brushes.position.set(0, 0, 1.4); g.add(brushes);
    const plate = new THREE.Mesh(new RoundedBoxGeometry(2, .12, .5, 3, .05), mat(0x3a3430, { roughness: .6 })); plate.position.y = .06; brushes.add(plate);
    const carbon = mat(0x2b2b2d, { roughness: .85 });
    [-1, 1].forEach(sx => {
      const c = new THREE.Mesh(new RoundedBoxGeometry(.2, .14, .16, 2, .03), carbon); c.position.set(sx * .27, H, 0); brushes.add(c);
      const armB = new THREE.Mesh(new RoundedBoxGeometry(.28, .05, .1, 2, .02), brass); armB.position.set(sx * .5, H, 0); brushes.add(armB);
      const post = new THREE.Mesh(new RoundedBoxGeometry(.07, H - .08, .12, 2, .02), brass); post.position.set(sx * .63, (H + .12) / 2 + .02, 0); brushes.add(post);
      const term = new THREE.Mesh(new THREE.CylinderGeometry(.07, .08, .16, 16), brass); term.position.set(sx * .85, .2, 0); brushes.add(term);
    });
    const plus = textSprite('+', { size: 80, bg: '#c8342b' }); plus.scale.setScalar(.3); brushes.add(plus);
    const minus = textSprite('−', { size: 80, bg: '#2b2f33' }); minus.scale.setScalar(.3); brushes.add(minus);

    /* ---------- circuit ---------- */
    const bat = makeBattery(); bat.position.set(3.6, 0, -1); bat.rotation.y = -.25; g.add(bat);
    const sw = makeSwitch(); sw.position.set(3.4, 0, 2.4); sw.rotation.y = -.2; g.add(sw);
    g.updateMatrixWorld(true);
    const bp = bat.localToWorld(bat.userData.terminals.p.clone()), bn = bat.localToWorld(bat.userData.terminals.n.clone());
    const sa = sw.localToWorld(sw.userData.terminals.a.clone()), sb = sw.localToWorld(sw.userData.terminals.b.clone());
    const tP = V(.85, .28, 1.4), tN = V(-.85, .28, 1.4);
    cable(g, [tP, V(1.2, .2, 1.75), V(2.1, .06, 2.45), V(sa.x - .4, sa.y + .05, sa.z + .1), sa]);
    cable(g, [sb, V(sb.x + .5, sb.y + .1, sb.z - .3), V(4.5, .2, .8), V(bp.x + .2, bp.y + .5, bp.z + .6), bp], 0xb8322a);
    cable(g, [bn, V(bn.x + .3, bn.y + .4, bn.z + .5), V(3.3, .06, .5), V(1.8, .05, 1.0), V(-1.4, .05, 1.0), V(-1.25, .2, 1.4), tN]);

    /* ---------- field lines between the poles ---------- */
    const flG = named(new THREE.Group(), 'خطوط الحقل المغناطيسي'); flG.position.y = H; g.add(flG);
    const flines = [];
    [-.5, -.17, .17, .5].forEach(y => [-.5, 0, .5].forEach(z => {
      const xe = Math.sqrt(R1 * R1 - y * y) - .04, r = Math.hypot(y, z), phi = Math.atan2(z, y);
      flines.push(fieldLines(flG, [{ pts: [[-xe, r], [0, r], [xe, r]], arrows: 2 }], [phi], .012));
    }));

    shadows(g);

    // forces on the two coil sides (drawn on top so the magnets never hide them)
    const fArrows = [makeArrow(COL.force), makeArrow(COL.force)];
    fArrows.forEach(ar => { named(ar, 'القوة الكهرطيسية F'); ar.traverse(o => { if (o.material) o.material.depthTest = false; o.renderOrder = 3; }); ar.visible = false; g.add(ar); });

    const parts = [
      { obj: magN, scatter: V(-1.2, 0, 3.1), drop: 0 },
      { obj: magS, scatter: V(1.3, 0, 3.2), drop: 0 },
      { obj: arm, scatter: V(-2.25, 0, -.2), drop: H - .86, lift: armLift },
      { obj: com, scatter: V(2.1, 0, 1.0), drop: H - .17, lift: comLift },
      { obj: brushes, scatter: V(-.2, 0, 3.4), drop: 0 },
      { obj: bat, scatter: V(1.8, 0, -1.9), drop: 0 },
    ];
    const assembly = createAssembly(ctx, g, parts);
    const armPart = assembly.parts[2];

    let th = 0, w = 0, rpmS = 0, opF = 0;
    const tmp = V(), probePos = V();
    const current = () => (st.on && assembly.allPlaced()) ? st.I : 0;

    return {
      floor: -.62, cam: [6.4, 5.6, 9.4], target: [.8, 1.1, .6],
      assembly,
      readout() {
        const I = current(), Lw = NT * L_M;   // L: length of wire in the field on one side of the coil (NT turns × 5 cm)
        const placed = assembly.allPlaced();
        return {
          cap: 'شدة القوة الكهرطيسية على كل ضلع من الملف', value: I * Lw * BT, unit: 'N',
          formula: `F = I L B = ${+I.toFixed(2)} × ${+Lw.toFixed(2)} × ${BT}`,
          note: !placed ? 'المحرّك غير مكتمل: أعد كل قطعة إلى مكانها.' : !st.on ? 'الدارة مفتوحة: أغلق القاطعة.'
            : I === 0 ? 'لا يمرّ تيار كهربائي في الملف، فلا تؤثّر فيه قوة كهرطيسية.'
            : 'تسبّب القوة الكهرطيسية دوران الملف، فيحوّل المحرّك الكهربائي الطاقة الكهربائية إلى طاقة حركية. تزداد سرعة الدوران بزيادة شدة التيار الكهربائي.',
        };
      },
      probe: () => ({ pos: probePos, show: current() > 0, text: 'F' }),
      update(dt) {
        stepSwitch(sw, st.on, dt); assembly.update(dt);
        // parts lying on the table drop down to rest instead of floating at axle height
        parts.forEach(p => { if (!p.lift) return; const to = (p.placed || (p.tw && p.tw.place)) ? 0 : -p.drop; p.lift.position.y += (to - p.lift.position.y) * Math.min(1, dt * 7); });

        const I = current(), s = st.rev ? -1 : 1;
        if (!armPart.placed) w = 0;
        const h = Math.min(dt, .05) / 3;
        for (let k = 0; k < 3; k++) {
          const c = Math.cos(th);
          // F on side 1 = N·I·L(−dirLoop ẑ) × B x̂  →  τz = −s·N·B·I·A·|cos θ|  (the half rings keep the sign fixed)
          const tq = -s * NT * BT * I * A_M * Math.abs(c);
          w += (tq - DAMP * w) / INERT * h;
          if (I > 0 && Math.abs(w) < .3 && Math.abs(c) < .05) w -= s * 3 * h; // nudge off the dead point
          th += visW(w) * (st.slow ? .2 : 1) * h;
        }
        th = ((th % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        rpmS += (Math.abs(w) * 60 / (2 * Math.PI) - rpmS) * Math.min(1, dt * 2.5);
        if (rpmS < .05 && Math.abs(w) < .005) rpmS = 0;
        rotor.rotation.z = th; comSpin.rotation.z = th;

        // coil thickness: a bundle of NT turns
        const t = .03 + .06 * Math.sqrt(NT / 100); setThickness(t);

        // which half ring touches the + contact decides the current direction in the coil
        const cth = Math.cos(th), cSide = cth >= 0 ? 1 : -1, dirLoop = s * cSide;
        plus.position.set(s * .63, H + .5, 0); minus.position.set(-s * .63, H + .5, 0);
        const spd = (.35 + .25 * I) / pathLen;
        dots.forEach(d => {
          d.visible = I > 0; if (!d.visible) return;
          let u = d.userData.u + dirLoop * spd * dt; u = ((u % 1) + 1) % 1; d.userData.u = u;
          let r = u * pathLen;
          for (const sg of path) {
            if (r <= sg.len) { d.position.lerpVectors(sg.p, sg.q, r / sg.len).addScaledVector(sg.o, t + .015); break; }
            r -= sg.len;
          }
        });

        // forces: side 1 sits at (a cos θ, a sin θ); its force is −dirLoop·ŷ, side 2 the opposite
        const F = NT * I * L_M * BT, flen = .35 + 1.1 * Math.sqrt(F / 25);
        const sth = Math.sin(th);
        fArrows.forEach((ar, i) => {
          ar.visible = I > 0 && armPart.placed;
          const sg = i ? -1 : 1;
          ar.position.set(sg * a * cth, H + sg * a * sth, 0);
          ar.setLen(flen);
          ar.quaternion.setFromUnitVectors(UP, tmp.set(0, -dirLoop * sg, 0));
        });
        probePos.set(a * cth, H + a * sth - dirLoop * (flen + .55), 0);

        const magOn = assembly.parts[0].placed && assembly.parts[1].placed;
        const opT = magOn && st.field ? .22 + .45 * BT : 0;
        opF += (opT - opF) * Math.min(1, dt * 5);
        flines.forEach(f => f.update(dt, .5, 1, opF));
      },
    };
  },
};
