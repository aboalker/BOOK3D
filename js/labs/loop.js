// Lab `loop` (Unit 1, p 12): magnetic field at the centre of a circular coil.
import { THREE, RoundedBoxGeometry, COL, UP, V, mat, copperMat, shadows, makeBattery, makeSwitch, stepSwitch, cable, makeArrow, fieldLines, poleBadge, textSprite, createAssembly, named } from '../core.js';

const S = 2; // cm per scene unit

export default {
  id: 'loop', tab: 'ملف دائري',
  title: 'الحقل في مركز ملف دائري',
  lead: 'تعبر خطوط الحقل الملف من وجه وتعود من الوجه الآخر، فيصير للملف وجهان: شمالي وجنوبي.',
  caption: 'لاحظ أن الحقل في المركز عمودي على مستوي الملف. زِد عدد اللفات وراقب سماكة الملف.',
  state: { I: 3, N: 20, r: 4, dir: true, on: true },
  rebuild: ['N', 'r'],
  ctl: [{ k: 'I', l: 'شدة التيار I', min: 0, max: 10, step: .5, u: 'A' }, { k: 'N', l: 'عدد اللفات N', min: 1, max: 100, step: 1, u: '' }, { k: 'r', l: 'نصف قطر الملف r', min: 2, max: 8, step: .5, u: 'cm' }],
  sw: [{ k: 'dir', on: 'عكس جهة التيار', off: 'عكس جهة التيار', flip: true }],
  goal: { v: 1e-3, t: 'اجعل شدة الحقل في المركز <span class="ltr">1.00×10⁻³ T</span>.' },

  build(g, st, ctx) {
    const Rr = st.r / S, lift = Rr + .9;
    const holder = new THREE.Group(); holder.position.y = lift; g.add(holder);
    // the winding: each visible ring stands for several turns, and the bundle gets wider and thicker as N grows
    const nv = Math.min(st.N, 28);
    const width = .06 + .9 * Math.sqrt(st.N / 100);
    const tube = .03 + .03 * Math.sqrt(st.N / 100);
    for (let k = 0; k < nv; k++) {
      const t = named(new THREE.Mesh(new THREE.TorusGeometry(Rr, tube, 12, 140), copperMat()), 'ملف دائري'); t.rotation.y = Math.PI / 2;
      t.position.x = nv === 1 ? 0 : (k / (nv - 1) - .5) * width; holder.add(t);
    }
    const tag = textSprite(`N = ${st.N}`, { size: 46, w: 256, h: 96, color: '#f4e3cf' }); named(tag, 'عدد لفّات الملف N'); tag.scale.set(1.1, .42, 1); tag.position.set(0, Rr + .55, 0); holder.add(tag);
    const stand = new THREE.Mesh(new RoundedBoxGeometry(1.8, .26, 2.2, 5, .1), mat(0x343a41, { roughness: .45, metalness: .3 })); named(stand, 'حامل الملف'); stand.position.y = .13; g.add(stand);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, lift - Rr - .26), mat(0x9aa3ab, { metalness: .9, roughness: .25 })); named(post, 'حامل الملف'); post.position.y = .26 + (lift - Rr - .26) / 2; g.add(post);
    const clampM = new THREE.Mesh(new RoundedBoxGeometry(Math.max(.5, width + .2), .22, .3, 3, .06), mat(0x343a41)); named(clampM, 'حامل الملف'); clampM.position.y = lift - Rr - .02; g.add(clampM);

    const bat = named(makeBattery(), 'مولّد تيار كهربائي'); bat.position.set(-1.9, 0, 3.1); bat.rotation.y = .25; g.add(bat);
    const sw = makeSwitch(); sw.position.set(1.9, 0, 3.1); sw.rotation.y = -.2; g.add(sw);
    sw.traverse(o => { if (o.material && o.material.visible === false) named(o, sw.userData.name); });   // the invisible click box carries the switch's name
    g.updateMatrixWorld(true);
    const bp = bat.localToWorld(bat.userData.terminals.p.clone()), bn = bat.localToWorld(bat.userData.terminals.n.clone());
    const sa = sw.localToWorld(sw.userData.terminals.a.clone()), sb = sw.localToWorld(sw.userData.terminals.b.clone());
    const lead = lift - Rr - .05;
    cable(g, [V(-.1, lead, .12), V(-.25, .45, .9), V(-1.2, .5, 2.0), V(bp.x, bp.y + .6, bp.z - .2), bp], 0xb8322a);
    cable(g, [bn, V(bn.x + .3, bn.y + .4, bn.z + .5), V(0, .1, 3.9), V(sa.x - .3, sa.y + .3, sa.z + .3), sa]);
    cable(g, [sb, V(sb.x + .4, sb.y + .3, sb.z - .3), V(1.4, .5, 1.6), V(.3, .45, .9), V(.1, lead, .12)]);

    const dm = new THREE.MeshBasicMaterial({ color: COL.current }); const dg = new THREE.SphereGeometry(.065, 12, 12);
    const dots = []; for (let i = 0; i < 14; i++) { const m = named(new THREE.Mesh(dg, dm), 'جهة التيار I'); m.userData.a = i * Math.PI / 7; holder.add(m); dots.push(m); }
    const shapes = [.25, .62].map(f => {
      const ri = Rr * f, ro = Rr + (Rr - ri) * 1.5 + .35, h = .5 + (Rr - ri) * 1.4;
      return { closed: true, pts: [[0, ri], [h, ri * 1.05 + .05], [h * 1.5, (ri + ro) / 2], [h, ro * .96], [0, ro], [-h, ro * .96], [-h * 1.5, (ri + ro) / 2], [-h, ri * 1.05 + .05]] };
    });
    const nF = holder.children.length;
    const fl = fieldLines(holder, shapes, [0, Math.PI / 3, 2 * Math.PI / 3, Math.PI, 4 * Math.PI / 3, 5 * Math.PI / 3]);
    const ax = fieldLines(holder, [{ closed: false, arrows: 3, pts: [[-Rr * 2.6, 0], [0, 0], [Rr * 2.6, 0]] }], [0], .022);
    holder.children.slice(nF).forEach(o => named(o, 'خطوط الحقل المغناطيسي'));
    const probe = named(makeArrow(COL.force), 'شعاع الحقل المغناطيسي B'); holder.add(probe);
    const nL = named(poleBadge('N'), 'الوجه الشمالي'), sL = named(poleBadge('S'), 'الوجه الجنوبي'); holder.add(nL, sL);
    shadows(g);

    const assembly = createAssembly(ctx, g, [{ obj: bat, scatter: V(-4.2, 0, 4.6) }, { obj: sw, scatter: V(4.4, 0, 4.8) }]);
    const current = () => (st.on && assembly.allPlaced()) ? st.I : 0;
    const B = () => 2 * Math.PI * 1e-7 * st.N * current() / (st.r / 100);
    const probePos = V(0, lift + .4, 0);
    return {
      floor: 0, cam: [Rr * 2.4 + 5.5, lift + Rr * .9 + 2.4, Rr * 2.2 + 6], target: [0, lift * .8, .8],
      assembly,
      readout: () => ({ cap: 'شدة الحقل في مركز الملف', value: B(), unit: 'T', formula: `B = 2π×10⁻⁷ × ${st.N} × ${current()} ÷ ${(st.r / 100).toFixed(3)}`, earth: true,
        note: !assembly.allPlaced() ? 'الدارة غير مكتملة: أعد البطارية والقاطعة إلى مكانيهما.' : null }),
      probe: () => ({ pos: probePos, show: B() > 0 }),
      update(dt) {
        const I = current(), s = st.dir ? 1 : -1, b = B();
        stepSwitch(sw, st.on, dt); assembly.update(dt);
        dots.forEach(d => { d.userData.a += s * dt * (.3 + I * .35); d.position.set(0, Rr * Math.cos(d.userData.a), Rr * Math.sin(d.userData.a)); d.visible = I > 0; });
        const op = I > 0 ? Math.min(.9, Math.max(.18, Math.log10(b / 1e-6) / 3.2)) : 0;
        fl.update(dt, .4 + I * .25, s, op); ax.update(dt, .4 + I * .25, s, op);
        probe.visible = b > 0; probe.setLen(Math.max(.3, Math.min(2.4, .4 + .5 * Math.log10(b / 1e-5))));
        probe.quaternion.setFromUnitVectors(UP, V(s, 0, 0));
        const e = Rr * 1.9 + width / 2; nL.position.set(s * e, 0, 0); sL.position.set(-s * e, 0, 0); nL.visible = sL.visible = b > 0;
      },
    };
  },
};
