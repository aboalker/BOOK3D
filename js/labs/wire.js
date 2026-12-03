// Lab `wire` (Unit 1, pp 9-11): Oersted's experiment and the field of a straight wire (compasses, iron filings, B = 2e-7 I/d).
// Variants 'oersted' and 'filings' are applied in app.js openLab (older labs predate the `variants` field).
import { THREE, RoundedBoxGeometry, COL, UP, V, mat, copperMat, basic, wrapPi, shadows, makeCompass, stepCompass, makeBattery, makeSwitch, stepSwitch, cable, makeArrow, createAssembly, named } from '../core.js';

const S = 6;      // centimetres per scene unit
const BE = 2e-5;  // Earth's horizontal field, so compasses point north when no current flows

export default {
  id: 'wire', tab: 'سلك مستقيم',
  title: 'الحقل حول سلك مستقيم',
  lead: 'خطوط الحقل دوائر متّحدة المركز مركزها السلك. كلما ابتعدت عن السلك ضعف الحقل، وإذا عكست التيار انعكست جهة الحلقات.',
  caption: 'اسحب لتدور حول التجربة. انقر على الورقة نفسها لتترتّب البرادة دوائر متّحدة المركز، واسحب البوصلات إلى أي مكان.',
  state: { I: 6, d: 6, up: true, on: true, filings: true, compass: true },
  ctl: [{ k: 'I', l: 'شدة التيار I', min: 0, max: 20, step: .5, u: 'A' }, { k: 'd', l: 'بعد النقطة عن السلك d', min: 1, max: 24, step: .5, u: 'cm' }],
  sw: [{ k: 'up', on: 'التيار نحو الأعلى', off: 'التيار نحو الأسفل', flip: true }, { k: 'filings', l: 'برادة الحديد' }, { k: 'compass', l: 'البوصلات' }],
  goal: { v: 4e-5, t: 'اجعل شدة الحقل عند النقطة <span class="ltr">4.00×10⁻⁵ T</span>. هل توجد أكثر من طريقة؟' },

  build(g, st, ctx) {
    const board = new THREE.Mesh(new RoundedBoxGeometry(10, .14, 10, 5, .07), mat(0xece5d6, { roughness: .92 })); board.position.y = -.07; board.userData.paper = true; named(board, 'قطعة ورق مقوّى'); g.add(board);
    [[-4.4, -4.4], [4.4, -4.4], [-4.4, 4.4], [4.4, 4.4]].forEach(([x, z]) => { const f = named(new THREE.Mesh(new THREE.CylinderGeometry(.18, .22, .48, 24), mat(0x6b4a33)), 'قوائم الحامل'); f.position.set(x, -.38, z); g.add(f); });
    const wire = named(new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 4.85, 32), copperMat()), 'سلك نحاسي ثخين مستقيم'); wire.position.y = 1.975; g.add(wire);
    const collar = named(new THREE.Mesh(new THREE.TorusGeometry(.12, .035, 12, 32), mat(0x2b2f33)), 'حلقة تثبيت السلك'); collar.rotation.x = Math.PI / 2; collar.position.y = .02; g.add(collar);

    // circuit parts: the cables stay where they are, the battery and the switch can be lifted out and put back
    const bat = makeBattery(); bat.position.set(6.4, -.62, -2.4); bat.rotation.y = -.3; g.add(bat);
    const sw = makeSwitch(); sw.position.set(6.4, -.62, 1.9); sw.rotation.y = -.2; g.add(sw);
    sw.traverse(o => { if (o.material && o.material.visible === false) named(o, sw.userData.name); });   // the invisible click box carries the switch's name
    g.updateMatrixWorld(true);
    const bp = bat.localToWorld(bat.userData.terminals.p.clone()), bn = bat.localToWorld(bat.userData.terminals.n.clone());
    const sa = sw.localToWorld(sw.userData.terminals.a.clone()), sb = sw.localToWorld(sw.userData.terminals.b.clone());
    cable(g, [V(0, 4.35, 0), V(.6, 4.9, -.4), V(3.4, 4.2, -1.8), V(6.2, 2.2, -2.6), V(bp.x - .2, bp.y + .7, bp.z), bp], 0xb8322a);
    cable(g, [bn, V(bn.x + .5, bn.y + .5, bn.z + .5), V(7.6, .0, -.4), V(sb.x + .6, sb.y + .25, sb.z - .4), sb]);
    cable(g, [sa, V(sa.x - .5, sa.y + .1, sa.z - .3), V(4.6, -.36, 1.0), V(2.2, -.34, .4), V(.2, -.34, 0), V(0, -.42, 0)]);

    const dm = new THREE.MeshBasicMaterial({ color: COL.current }); const dg = new THREE.SphereGeometry(.05, 12, 12);
    const dots = []; for (let i = 0; i < 18; i++) { const m = named(new THREE.Mesh(dg, dm), 'جهة التيار I'); m.userData.y = -.4 + i * .27; g.add(m); dots.push(m); }
    const head = named(new THREE.Mesh(new THREE.ConeGeometry(.17, .42, 24), dm), 'جهة التيار I'); g.add(head);

    const rings = []; const cg = new THREE.ConeGeometry(.065, .2, 14);
    [[.03, 3], [1.5, 2], [3, 2]].forEach(([h, n], hi) => [.45, .8, 1.25, 1.8, 2.5, 3.3, 4.2].forEach(r => {
      const m = basic(COL.field);
      const t = named(new THREE.Mesh(new THREE.TorusGeometry(r, hi ? .01 : .014, 8, 200), m), 'خطوط الحقل المغناطيسي'); t.rotation.x = Math.PI / 2; t.position.y = h; g.add(t);
      const am = basic(COL.arrow);
      const arrows = []; for (let k = 0; k < n; k++) { const a = named(new THREE.Mesh(cg, am), 'خطوط الحقل المغناطيسي'); a.userData.phi = k * 2 * Math.PI / n + r * 1.7; g.add(a); arrows.push(a); }
      rings.push({ r, h, hi, m, am, arrows });
    }));

    // iron filings
    const NF = 1900;
    const fil = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.007, .085, 2, 5), mat(0x5b5f64, { metalness: .8, roughness: .35 }), NF);
    const Fl = []; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 2), P = V(), Sc = V(1, 1, 1);
    for (let i = 0; i < NF; i++) { const r = .2 + 4.5 * Math.pow(Math.random(), 1.45), ph = Math.random() * Math.PI * 2; Fl.push({ x: r * Math.cos(ph), z: r * Math.sin(ph), r, ph, yaw: Math.random() * Math.PI * 2, j: 0 }); }
    g.add(named(fil, 'برادة الحديد'));
    let tap = 0;
    // ripple where the paper was tapped
    const ripple = new THREE.Mesh(new THREE.RingGeometry(.2, .26, 48), basic(0x8a6a4a, { opacity: 0 })); named(ripple, 'قطعة ورق مقوّى'); ripple.rotation.x = -Math.PI / 2; ripple.position.y = .02; g.add(ripple);
    let rip = 1;

    const compasses = [];
    for (let k = 0; k < 6; k++) { const c = makeCompass(1); const ph = k * Math.PI / 3 + .3; c.position.set(2.1 * Math.cos(ph), 0, 2.1 * Math.sin(ph)); g.add(c); compasses.push(c); }

    const probe = named(makeArrow(COL.force), 'شعاع الحقل المغناطيسي B'); g.add(probe);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.08, 20, 20), mat(COL.force, { emissive: COL.force, emissiveIntensity: .3 })); named(ball, 'النقطة المدروسة'); g.add(ball);
    const dash = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, .06, 0), V(1, .06, 0)]), new THREE.LineDashedMaterial({ color: 0xffb27a, dashSize: .12, gapSize: .08 })); named(dash, 'بُعد النقطة المدروسة عن السلك d'); g.add(dash);
    shadows(g);

    const assembly = createAssembly(ctx, g, [
      { obj: bat, scatter: V(4.2, -.62, 6.4) },
      { obj: sw, scatter: V(8.4, -.62, 4.6) },
      ...compasses.map(c => ({ obj: c, free: true })),
    ]);

    const Bat = (x, z, I, s) => { const r = Math.hypot(x, z) || 1e-3; const B = 2e-7 * I / (r * S / 100); return [s * B * z / r, s * B * -x / r]; };
    const current = () => (st.on && assembly.allPlaced()) ? st.I : 0;
    const B = () => 2e-7 * current() / (st.d / 100);
    const probePos = V();
    return {
      floor: -.62, cam: [11.5, 8, 13], target: [2.6, .5, 0],
      assembly,
      onTap(hit) {
        if (!hit.object.userData.paper || !st.filings) return false;
        tap = 1.3; rip = 0; ripple.position.set(hit.point.x, .02, hit.point.z);
        Fl.forEach(f => { const d = Math.hypot(f.x - hit.point.x, f.z - hit.point.z); f.j = (Math.random() - .5) * 1.6 * Math.max(.25, 1 - d / 5); });
        return true;
      },
      readout() {
        const b = B();
        return { cap: 'شدة الحقل المغناطيسي', value: b, unit: 'T', formula: `B = 2×10⁻⁷ × ${current()} ÷ ${(st.d / 100).toFixed(3)}`,
          note: !assembly.allPlaced() ? 'الدارة غير مكتملة: أعد البطارية والقاطعة إلى مكانيهما.' : null, earth: true };
      },
      probe: () => ({ pos: probePos, show: B() > 0 }),
      update(dt, time) {
        const I = current(), s = st.up ? 1 : -1;
        stepSwitch(sw, st.on, dt); assembly.update(dt);
        dots.forEach(d => { d.userData.y += s * dt * (.4 + I * .18); if (d.userData.y > 4.4) d.userData.y -= 4.85; if (d.userData.y < -.45) d.userData.y += 4.85; d.position.y = d.userData.y; d.visible = I > 0; });
        head.visible = I > 0; head.position.y = s > 0 ? 3.9 : .5; head.rotation.x = s > 0 ? 0 : Math.PI;
        rings.forEach(Rg => {
          const op = Math.min(.9, I * .11 / Rg.r) * (Rg.hi ? .5 : 1);
          Rg.m.opacity += (op - Rg.m.opacity) * Math.min(1, dt * 6); Rg.am.opacity = Math.min(1, Rg.m.opacity * 1.4);
          Rg.arrows.forEach(a => {
            a.userData.phi -= s * dt * (I * .22 / Rg.r);
            const ph = a.userData.phi; a.position.set(Rg.r * Math.cos(ph), Rg.h, Rg.r * Math.sin(ph));
            a.quaternion.setFromUnitVectors(UP, V(s * Math.sin(ph), 0, -s * Math.cos(ph)));
            a.visible = Rg.m.opacity > .04;
          });
        });
        rip = Math.min(1, rip + dt * 1.2); ripple.scale.setScalar(1 + rip * 9); ripple.material.opacity = (1 - rip) * .5;
        fil.visible = st.filings;
        if (st.filings) {
          tap = Math.max(0, tap - dt);
          const rate = I > 0 ? (tap > 0 ? 7 : .25) * Math.min(1, I / 6) : 0;
          for (let i = 0; i < NF; i++) {
            const f = Fl[i];
            if (rate) { let d = wrapPi(-(f.ph + Math.PI / 2) - f.yaw); if (d > Math.PI / 2) d -= Math.PI; if (d < -Math.PI / 2) d += Math.PI; f.yaw += d * Math.min(1, rate * dt * Math.min(3, 1.6 / f.r + .3)); }
            else if (tap > 0) f.yaw += f.j * dt * 2;
            f.j *= .92; const jy = tap > 0 ? Math.abs(f.j * .05 * Math.sin(time * 38 + i)) : 0;
            P.set(f.x, .02 + jy, f.z); Q.setFromAxisAngle(UP, f.yaw + (tap > 0 ? f.j * .3 : 0)).multiply(Q2); M.compose(P, Q, Sc); fil.setMatrixAt(i, M);
          }
          fil.instanceMatrix.needsUpdate = true;
        }
        compasses.forEach(c => { c.visible = st.compass; const [bx, bz] = Bat(c.position.x, c.position.z, I, s); stepCompass(c, bx, bz - BE, dt); });
        const dU = st.d / S, b = B();
        ball.position.set(dU, .08, 0); dash.scale.x = dU; dash.computeLineDistances();
        probe.visible = b > 0; probe.position.set(dU, .12, 0);
        probe.setLen(Math.max(.25, Math.min(2.2, .9 + .45 * Math.log10(b / 1e-5))));
        probe.quaternion.setFromUnitVectors(UP, V(0, 0, -s));
        probePos.set(dU, .3, 0);
      },
    };
  },
};
