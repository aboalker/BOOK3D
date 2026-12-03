// Lab `barlow` (Unit 1, p 21): Barlow's wheel.
import { THREE, RoundedBoxGeometry, COL, UP, V, mat, copperMat, named, shadows, makeBattery, makeSwitch, stepSwitch, cable, makeArrow, makeHorseshoe, fieldLines, createAssembly } from '../core.js';
import { makeGalvanometer, setMeter } from './induction.js';

/*
 * Barlow's wheel (book p21). Tools as in the book: دولاب بارلو – وحدة تغذية مناسبة – أسلاك توصيل – قاطعة – مقياس أمبير.
 * A copper star wheel turns about a horizontal axle through its centre; its lowest tooth touches the mercury in a trough
 * under the wheel, and its lower half is in a uniform magnetic field. The book varies only the current's strength and
 * direction and the field's direction, so the field strength is fixed.
 */

const HC = 1.88;          // wheel centre height
const RT = 1.3, RV = 1.0; // tooth tip / valley radius
const NT = 12;            // teeth: 30° apart, so one tooth is always in the mercury
const YM = .665;          // mercury surface height
const YG = .72;           // centre of the magnet gap
const L_M = .02;          // length of the tooth inside the field (m)
const R_M = .04;          // lever arm of the force about the axle (m)
const BT = .5;            // uniform field between the poles (T, fixed)
const IMAX = 5;           // ammeter full scale (A)
const KR = 40;            // steady speed (turns per minute) = KR · I · B
const DAMP = L_M * R_M / (KR * 2 * Math.PI / 60); // drag of the liquid and the bearings
const INERT = DAMP * .9;

function starShape() {
  const s = new THREE.Shape(), half = Math.PI / NT, tipW = .05;
  for (let i = 0; i < NT; i++) {
    const c = -Math.PI / 2 + i * 2 * half;
    const pts = [[RV, c - half], [RT, c - tipW], [RT, c + tipW]];
    pts.forEach(([r, t], k) => (i === 0 && k === 0 ? s.moveTo : s.lineTo).call(s, r * Math.cos(t), r * Math.sin(t)));
  }
  s.closePath();
  const hole = new THREE.Path(); hole.absarc(0, 0, .05, 0, Math.PI * 2, true); s.holes.push(hole);
  return s;
}

export default {
  id: 'barlow', tab: 'دولاب بارلو',
  title: 'دولاب بارلو',
  lead: 'صمّم العالم بارلو أبسط المحرّكات الكهربائية. يتألّف دولاب بارلو من قرص معدني مصنوع من النحاس قابل للدوران حول محور أفقي مارّ من مركزه، يلامس القرص سطح الزئبق الموجود في حوض أسفل الدولاب، ويخضع نصفه السفلي لحقل مغناطيسي منتظم. عندما يمرّ فيه تيار كهربائي متواصل تنشأ قوة كهرطيسية تجعل الدولاب يدور.',
  caption: 'أتعرّف أقسام دولاب بارلو بتمرير المؤشّر عليها، ثم أركّب الدولاب وأغلق الدارة الكهربائية. ماذا ألاحظ؟',
  state: { on: false, I: 3, rev: false, flip: false },
  ctl: [
    { k: 'I', l: 'شدة التيار I', min: 0, max: IMAX, step: .1, u: 'A' },
  ],
  sw: [{ k: 'rev', l: 'أغيّر جهة التيار' }, { k: 'flip', l: 'أغيّر جهة الحقل المغناطيسي (أبدّل قطبي المغناطيس)' }],
  goal: null,

  build(g, st, ctx) {
    const board = named(new THREE.Mesh(new RoundedBoxGeometry(6.2, .14, 5, 5, .07), mat(0xd9c7a8, { roughness: .85 })), 'قاعدة دولاب بارلو'); board.position.set(.2, -.07, .8); g.add(board);
    [[-2.6, -1.4], [3, -1.4], [-2.6, 3], [3, 3]].forEach(([x, z]) => { const f = new THREE.Mesh(new THREE.CylinderGeometry(.18, .22, .48, 20), mat(0x6b4a33)); f.position.set(x, -.38, z); g.add(f); });
    const frameMat = mat(0x3a3f45, { metalness: .5, roughness: .4 }), brass = mat(0xc9a14a, { metalness: 1, roughness: .3 });

    /* ---------- frame: posts on the left, arms carrying the axle ---------- */
    const frame = named(new THREE.Group(), 'حامل الدولاب'); g.add(frame);
    const fb = new THREE.Mesh(new RoundedBoxGeometry(.9, .1, 1.2, 3, .04), frameMat); fb.position.set(-1.6, .05, 0); frame.add(fb);
    [-.4, .4].forEach(z => {
      const p = new THREE.Mesh(new RoundedBoxGeometry(.18, HC + .08, .14, 3, .04), frameMat); p.position.set(-1.75, (HC + .08) / 2, z); frame.add(p);
      const armF = new THREE.Mesh(new RoundedBoxGeometry(1.9, .12, .1, 3, .04), frameMat); armF.position.set(-.83, HC, z); frame.add(armF);
      const bush = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .14, 20), brass); bush.rotation.x = Math.PI / 2; bush.position.set(0, HC, z); frame.add(bush);
    });
    const term = named(new THREE.Mesh(new THREE.CylinderGeometry(.07, .08, .16, 16), brass), 'مربط توصيل'); term.position.set(-1.3, .18, 0); g.add(term);

    /* ---------- the wheel ---------- */
    const wheel = named(new THREE.Group(), 'قرص معدني من النحاس (دولاب بارلو)'); wheel.position.y = HC; g.add(wheel);
    const wg = new THREE.ExtrudeGeometry(starShape(), { depth: .03, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 2, curveSegments: 16 });
    wg.translate(0, 0, -.015);
    wheel.add(new THREE.Mesh(wg, copperMat()));
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, .2, 24), brass); hub.rotation.x = Math.PI / 2; named(hub, 'محور أفقي مارّ من مركز القرص'); wheel.add(hub);
    const axle = named(new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, 1.0, 14), mat(0xb8bec4, { metalness: .9, roughness: .25 })), 'محور أفقي مارّ من مركز القرص'); axle.rotation.x = Math.PI / 2; wheel.add(axle);
    const mark = new THREE.Mesh(new THREE.CircleGeometry(.07, 20), mat(0xf2efe8)); mark.position.set(0, .55, .04); wheel.add(mark);

    /* ---------- mercury trough ---------- */
    const ped = named(new THREE.Mesh(new RoundedBoxGeometry(.7, .48, .7, 3, .06), mat(0x3b4148, { roughness: .6 })), 'حامل حوض الزئبق'); ped.position.y = .24; g.add(ped);
    const prof = [[0, 0], [.42, 0], [.47, .03], [.49, .24], [.5, .26], [.47, .27], [.45, .24], [.43, .06], [0, .05]].map(([x, y]) => new THREE.Vector2(x, y));
    const dish = named(new THREE.Mesh(new THREE.LatheGeometry(prof, 40), mat(0xe9e5dc, { roughness: .35, side: THREE.DoubleSide })), 'حوض أسفل الدولاب'); dish.position.y = .48; g.add(dish);
    const hg = named(new THREE.Mesh(new THREE.CylinderGeometry(.44, .43, YM - .53, 40), mat(0xc9cdd2, { metalness: 1, roughness: .12 })), 'الزئبق'); hg.position.y = (YM + .53) / 2; g.add(hg);
    const clip = named(new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .5, 10), copperMat()), 'سلك توصيل مغموس في الزئبق'); clip.position.set(0, .78, .4); clip.rotation.x = .5; g.add(clip);

    /* ---------- horseshoe magnet lying on its side: poles straddle the dipping tooth, B along ∓z ---------- */
    const mag = named(new THREE.Group(), 'مغناطيس نضوي'); mag.position.set(1.2, 0, 0); g.add(mag);
    const magC = new THREE.Group(); magC.position.set(-1.2, YG, 0); mag.add(magC);
    const hgap = 1.2, hh = 1.1;
    const hs = makeHorseshoe({ gap: hgap, h: hh, depth: .45, arm: .38 }); hs.userData.name = 'مغناطيس نضوي';
    hs.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(-1, 0, 0), V(0, -1, 0))); // local +x (N arm) -> +z, legs point to -x
    hs.position.set(hh, 0, 0); magC.add(hs);
    const block = named(new THREE.Mesh(new RoundedBoxGeometry(.85, YG - .22, 1.9, 3, .06), mat(0x8b6a4c, { roughness: .8 })), 'حامل المغناطيس'); block.position.set(.17, (YG - .22) / 2, 0); mag.add(block);

    // field lines between the poles (subgroup turned so its x axis runs along world −z: from the +z pole to the −z pole)
    const flG = named(new THREE.Group(), 'خطوط الحقل المغناطيسي المنتظم'); flG.position.y = YG; flG.rotation.y = Math.PI / 2; g.add(flG);
    const flines = [];
    [-.32, 0, .32].forEach(x => [-.14, .14].forEach(y => {
      flines.push(fieldLines(flG, [{ pts: [[-.56, Math.hypot(x, y)], [0, Math.hypot(x, y)], [.56, Math.hypot(x, y)]], arrows: 2 }], [Math.atan2(x, y)], .012));
    }));

    /* ---------- circuit ---------- */
    const bat = makeBattery(); bat.position.set(-.7, 0, 2.3); bat.rotation.y = .15; g.add(bat);
    bat.userData.name = 'وحدة تغذية مناسبة';
    const sw = makeSwitch(); sw.position.set(2.0, 0, 2.3); sw.rotation.y = -.15; sw.userData.name = 'قاطعة'; g.add(sw);
    const amm = makeGalvanometer({ centre: false, max: IMAX, letter: 'A', unit: 'A', name: 'مقياس أمبير' });
    amm.scale.setScalar(.62); amm.position.set(2.6, 0, .1); amm.rotation.y = .25; g.add(amm);
    g.updateMatrixWorld(true);
    const bp = bat.localToWorld(bat.userData.terminals.p.clone()), bn = bat.localToWorld(bat.userData.terminals.n.clone());
    const sa = sw.localToWorld(sw.userData.terminals.a.clone()), sb = sw.localToWorld(sw.userData.terminals.b.clone());
    const ma = amm.localToWorld(amm.userData.terminals.a.clone()), mb = amm.localToWorld(amm.userData.terminals.b.clone());
    cable(g, [V(-1.3, .26, 0), V(-1.45, .35, .6), V(-1.6, .3, 1.6), V(bp.x - .2, bp.y + .5, bp.z - .2), bp], 0xb8322a);
    cable(g, [bn, V(bn.x + .3, bn.y + .4, bn.z + .2), V(.7, .15, 2.6), V(sa.x - .4, sa.y + .05, sa.z + .1), sa]);
    cable(g, [sb, V(sb.x + .4, sb.y + .2, sb.z - .3), V(3.0, .06, 1.6), V(ma.x + .1, ma.y + .4, ma.z + .3), ma], 0xb8322a);
    cable(g, [mb, V(mb.x - .1, mb.y + .35, mb.z + .2), V(1.9, .06, 1.3), V(.9, .06, 1.15), V(.25, .5, .9), V(0, .98, .6), V(0, .99, .52)]);

    shadows(g);

    // current dots: down the lowest tooth into the mercury
    const dm = new THREE.MeshBasicMaterial({ color: COL.current }), dg = new THREE.SphereGeometry(.04, 10, 8);
    const dots = []; for (let i = 0; i < 9; i++) { const d = new THREE.Mesh(dg, dm); d.userData.u = i / 9; d.visible = false; g.add(d); dots.push(d); }
    const fArrow = named(makeArrow(COL.force), 'القوة الكهرطيسية'); fArrow.traverse(o => { if (o.material) o.material.depthTest = false; o.renderOrder = 3; }); fArrow.visible = false; g.add(fArrow);

    const assembly = createAssembly(ctx, g, [
      { obj: mag, scatter: V(2.5, 0, -.7) },
      { obj: bat, scatter: V(-2.0, 0, 2.6) },
      { obj: sw, scatter: V(.7, 0, 3.0) },
    ]);
    const magPart = assembly.parts[0];

    let phi = 0, w = 0, opF = 0, flipA = 0;
    const tmp = V(), tipDir = V(), probePos = V();
    const current = () => (st.on && assembly.allPlaced()) ? st.I : 0;
    const force = () => current() * L_M * BT;

    return {
      floor: -.62, cam: [4.4, 3.6, 7.4], target: [.1, 1.05, .4],
      assembly,
      readout() {
        const I = current();
        let note;
        if (!assembly.allPlaced()) note = 'الدارة غير مكتملة: أعد المغناطيس ووحدة التغذية والقاطعة إلى أماكنها.';
        else if (!st.on) note = 'أركّب دولاب بارلو، ثم أغلق الدارة الكهربائية بالضغط على القاطعة.';
        else if (I === 0) note = 'لا يمرّ تيار كهربائي، فلا تنشأ قوة كهرطيسية ولا يدور الدولاب.';
        else note = 'يمرّ التيار في القرص إلى الزئبق وهو في الحقل المغناطيسي، فتنشأ قوة كهرطيسية تجعل الدولاب يدور: تتحوّل الطاقة الكهربائية في دولاب بارلو إلى طاقة حركية. تزداد سرعة دورانه بزيادة شدة التيار، وتتغيّر جهة دورانه بتغيّر جهة التيار أو جهة الحقل المغناطيسي.';
        return { cap: 'دلالة مقياس الأمبير', value: I, unit: 'A', formula: 'شدة التيار I', note };
      },
      probe: () => ({ pos: probePos, show: current() > 0, text: 'F' }),
      update(dt) {
        stepSwitch(sw, st.on, dt); assembly.update(dt);
        setMeter(amm, current() / IMAX, Math.max(dt, 1e-4));
        flipA += ((st.flip ? Math.PI : 0) - flipA) * Math.min(1, dt * 6); magC.rotation.x = flipA;

        const I = current(), s = st.rev ? -1 : 1, bz = st.flip ? 1 : -1;
        // current down the tooth (−ŷ·s) in B = bz·ẑ:  F = I L (−s ŷ) × (bz ẑ) = −s·bz·I·L·B x̂ ;  τz = R·Fx
        const Bf = magPart.placed ? BT : 0;
        const Fx = -s * bz * I * L_M * Bf;
        const h = Math.min(dt, .05) / 3;
        for (let k = 0; k < 3; k++) { w += (Fx * R_M - DAMP * w) / INERT * h; phi += w * h; }
        phi %= 2 * Math.PI;
        wheel.rotation.z = phi;

        // the tooth nearest the bottom carries the current
        const step = 2 * Math.PI / NT;
        const off = ((phi % step) + step * 1.5) % step - step / 2; // angle of that tooth from straight down
        tipDir.set(Math.sin(off), -Math.cos(off), 0);
        const len = Math.min(RT, (HC - .58) / Math.cos(off));
        const spd = (.25 + .12 * I) / len;
        dots.forEach(d => {
          d.visible = I > 0; if (!d.visible) return;
          let u = d.userData.u + s * spd * dt; u = ((u % 1) + 1) % 1; d.userData.u = u;
          d.position.set(0, HC, 0).addScaledVector(tipDir, .16 + u * (len - .16)).z = .045;
        });

        const F = Math.abs(Fx), flen = .3 + 1.2 * Math.sqrt(F / .1);
        fArrow.visible = F > 0;
        fArrow.position.set(0, HC, 0).addScaledVector(tipDir, RT * .82); fArrow.position.z = .06;
        fArrow.setLen(flen);
        fArrow.quaternion.setFromUnitVectors(UP, tmp.set(Math.sign(Fx) || 1, 0, 0));
        probePos.copy(fArrow.position).add(tmp.set((Math.sign(Fx) || 1) * (flen + .5), .1, 0));

        const opT = magPart.placed ? .25 + .45 * BT : 0;
        opF += (opT - opF) * Math.min(1, dt * 5);
        flines.forEach(f => f.update(dt, .5, -bz, opF));
      },
    };
  },
};
