// Lab `sol` (Unit 1, pp 13-15): magnetic field inside a solenoid (length l, turns N, current I).
import { THREE, RoundedBoxGeometry, COL, UP, V, mat, copperMat, shadows, makeCompass, stepCompass, makeBattery, makeSwitch, stepSwitch, cable, makeArrow, fieldLines, poleBadge, createAssembly, named } from '../core.js';

const S = 5, BE = 2e-5;

export default {
  id: 'sol', tab: 'وشيعة',
  title: 'الحقل داخل الوشيعة',
  lead: 'داخل الوشيعة الخطوط مستقيمة ومتوازية، فالحقل منتظم. وخارجها يشبه حقل مغناطيس مستقيم.',
  caption: 'غيّر الطول وعدد اللفات، واسحب البوصلتين حول الوشيعة.',
  state: { I: 2, N: 200, L: 20, dir: true, on: true },
  rebuild: ['N', 'L'],
  ctl: [{ k: 'I', l: 'شدة التيار I', min: 0, max: 10, step: .5, u: 'A' }, { k: 'N', l: 'عدد اللفات N', min: 20, max: 1000, step: 10, u: '' }, { k: 'L', l: 'طول الوشيعة l', min: 5, max: 45, step: 1, u: 'cm' }],
  sw: [{ k: 'dir', on: 'عكس جهة التيار', off: 'عكس جهة التيار', flip: true }],
  goal: { v: 5e-3, t: 'اجعل الحقل داخل الوشيعة <span class="ltr">5.00×10⁻³ T</span>. جرّب مضاعفة N، ثم مضاعفة l.' },

  build(g, st, ctx) {
    const Lu = Math.min(9, st.L / S), Rr = 1.05, lift = 2.1;
    const holder = new THREE.Group(); holder.position.y = lift; g.add(holder);
    const turns = Math.max(5, Math.min(60, Math.round(st.N / 12)));
    class Helix extends THREE.Curve { getPoint(t, o = V()) { const a = t * turns * Math.PI * 2; return o.set(-Lu / 2 + t * Lu, Rr * Math.cos(a), Rr * Math.sin(a)); } }
    const helix = new Helix();
    holder.add(named(new THREE.Mesh(new THREE.TubeGeometry(helix, turns * 32, Math.min(.045, Lu / turns * .38), 10, false), copperMat()), 'وشيعة'));
    const core = new THREE.Mesh(new THREE.CylinderGeometry(Rr * .95, Rr * .95, Lu + .1, 64, 1, true), new THREE.MeshStandardMaterial({ color: 0xe8dcc4, transparent: true, opacity: .18, side: THREE.DoubleSide, depthWrite: false }));
    named(core, 'وشيعة'); core.rotation.z = Math.PI / 2; holder.add(core);
    [-1, 1].forEach(k => {
      const p = new THREE.Mesh(new RoundedBoxGeometry(.32, lift - Rr + .05, .5, 3, .08), mat(0x343a41, { metalness: .3, roughness: .45 })); named(p, 'حامل الوشيعة'); p.position.set(k * (Lu / 2 - .35), (lift - Rr) / 2, 0); g.add(p);
      const cradle = new THREE.Mesh(new THREE.TorusGeometry(Rr + .02, .06, 10, 40, Math.PI), mat(0x343a41)); named(cradle, 'حامل الوشيعة'); cradle.rotation.set(0, Math.PI / 2, Math.PI); cradle.position.set(k * (Lu / 2 - .35), lift, 0); g.add(cradle);
    });
    const bat = named(makeBattery(), 'مولّد تيار كهربائي'); bat.position.set(-1.7, 0, 3.4); bat.rotation.y = .2; g.add(bat);
    const sw = makeSwitch(); sw.position.set(1.8, 0, 3.4); sw.rotation.y = -.15; g.add(sw);
    sw.traverse(o => { if (o.material && o.material.visible === false) named(o, sw.userData.name); });   // the invisible click box carries the switch's name
    g.updateMatrixWorld(true);
    const bp = bat.localToWorld(bat.userData.terminals.p.clone()), bn = bat.localToWorld(bat.userData.terminals.n.clone());
    const sa = sw.localToWorld(sw.userData.terminals.a.clone()), sb = sw.localToWorld(sw.userData.terminals.b.clone());
    const e0 = V(-Lu / 2, lift + Rr, 0), e1 = V(Lu / 2, lift + Rr, 0);
    cable(g, [e0, V(-Lu / 2 - .6, lift + Rr + .3, .4), V(-Lu / 2 - .9, .7, 2.1), V(bp.x, bp.y + .6, bp.z - .2), bp], 0xb8322a);
    cable(g, [bn, V(bn.x + .3, bn.y + .4, bn.z + .5), V(0, .1, 4.2), V(sa.x - .3, sa.y + .3, sa.z + .3), sa]);
    cable(g, [sb, V(sb.x + .4, sb.y + .3, sb.z - .3), V(Lu / 2 + .9, .7, 2.1), V(Lu / 2 + .6, lift + Rr + .3, .4), e1]);

    const dm = new THREE.MeshBasicMaterial({ color: COL.current }); const dg = new THREE.SphereGeometry(.055, 10, 10);
    const dots = []; for (let i = 0; i < 44; i++) { const m = named(new THREE.Mesh(dg, dm), 'جهة التيار I'); m.userData.t = i / 44; holder.add(m); dots.push(m); }
    const shapes = [.45, .8].map(f => {
      const ri = Rr * f, ro = Rr + .55 + (Rr - ri) * 1.4 + Lu * .07, e = Lu / 2;
      return { closed: true, arrows: 3, pts: [[-e - .2, ri], [0, ri], [e + .2, ri], [e + .9 + ro * .35, (ri + ro) / 2], [e * .45, ro], [0, ro * 1.02], [-e * .45, ro], [-e - .9 - ro * .35, (ri + ro) / 2]] };
    });
    const nF = holder.children.length;
    const axis = fieldLines(holder, [{ closed: false, arrows: 4, pts: [[-Lu / 2 - 1.2, 0], [0, 0], [Lu / 2 + 1.2, 0]] }], [0], .022);
    const fl = fieldLines(holder, shapes, [Math.PI / 2, Math.PI / 2 + Math.PI / 3, Math.PI / 2 + 2 * Math.PI / 3, -Math.PI / 2, -Math.PI / 2 + Math.PI / 3, -Math.PI / 2 - Math.PI / 3]);
    holder.children.slice(nF).forEach(o => named(o, 'خطوط الحقل المغناطيسي'));
    // compasses sit on the table (children of g) so they can be dragged around
    const cA = makeCompass(1.3), cB = makeCompass(1.3); cA.position.set(Lu / 2 + 1.9, 0, 0); cB.position.set(-Lu / 2 - 1.9, 0, 0); g.add(cA, cB);
    const nL = named(poleBadge('N'), 'الوجه الشمالي'), sL = named(poleBadge('S'), 'الوجه الجنوبي'); holder.add(nL, sL);
    const probe = named(makeArrow(COL.force), 'شعاع الحقل المغناطيسي B'); holder.add(probe);
    shadows(g);

    const assembly = createAssembly(ctx, g, [{ obj: bat, scatter: V(-4.6, 0, 5) }, { obj: sw, scatter: V(4.6, 0, 5.2) }, { obj: cA, free: true }, { obj: cB, free: true }]);
    const current = () => (st.on && assembly.allPlaced()) ? st.I : 0;
    const B = () => 4 * Math.PI * 1e-7 * st.N * current() / (st.L / 100);
    // rough dipole-like field on the table plane for the compasses: along the axis outside the ends, reversed beside the coil
    const fieldAt = (x, z, b, s) => {
      const e = Lu / 2; const ax = Math.abs(x) > e ? 1 : -.35; const fall = 1 / (1 + ((Math.abs(x) - e) ** 2 + z * z) * .6);
      return [s * Math.max(BE * 3, b * .3) * ax * fall, 0];
    };
    const probePos = V(0, lift + Rr + 1.1, 0);
    return {
      floor: 0, cam: [Lu * .55 + 4, lift + 3.6, Lu * .9 + 7.5], target: [0, lift - .2, .8],
      assembly,
      readout: () => ({ cap: 'شدة الحقل داخل الوشيعة', value: B(), unit: 'T', formula: `B = 4π×10⁻⁷ × ${st.N} × ${current()} ÷ ${(st.L / 100).toFixed(2)}`, earth: true,
        note: !assembly.allPlaced() ? 'الدارة غير مكتملة: أعد البطارية والقاطعة إلى مكانيهما.' : null }),
      probe: () => ({ pos: probePos, show: B() > 0 }),
      update(dt) {
        const I = current(), s = st.dir ? 1 : -1, b = B();
        stepSwitch(sw, st.on, dt); assembly.update(dt);
        dots.forEach(d => { d.userData.t = (((d.userData.t + s * dt * (.01 + I * .006)) % 1) + 1) % 1; d.position.copy(helix.getPoint(d.userData.t)); d.visible = I > 0; });
        const op = I > 0 ? Math.min(.9, Math.max(.18, Math.log10(b / 1e-5) / 3)) : 0;
        axis.update(dt, .5 + I * .3, s, op); fl.update(dt, .5 + I * .3, s, op);
        [cA, cB].forEach(c => { const [bx] = I > 0 ? fieldAt(c.position.x, c.position.z, b, s) : [0]; stepCompass(c, bx, -BE, dt); });
        nL.position.set(s * (Lu / 2 + .75), Rr + .6, 0); sL.position.set(-s * (Lu / 2 + .75), Rr + .6, 0); nL.visible = sL.visible = b > 0;
        probe.visible = b > 0; probe.setLen(Math.max(.3, Math.min(Lu * .4, .5 + .5 * Math.log10(b / 1e-4))));
        probe.quaternion.setFromUnitVectors(UP, V(s, 0, 0)); probe.position.set(0, 0, 0);
      },
    };
  },
};
