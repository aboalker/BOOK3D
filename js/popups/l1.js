// Pop-up models for lesson 1 (magnetic field of currents), pages 8-17.
// Each build() works in "figure units" inside a group scaled by s (1 unit = the printed figure's width),
// and diagram field lines are drawn with the lab helpers inside a sub-group at lab scale.
import { THREE, RoundedBoxGeometry, V, UP, mat, copperMat, COL, easeIO, wrapPi, makeArrow, fieldLines, makeBarMagnet, makeCompass, stepCompass, makeSwitch, stepSwitch, cable, textSprite, poleBadge, named } from '../core.js';

const TAU = Math.PI * 2;
const BLUE = 0x1a8fcf, BLUE_D = 0x137bb8, RED = 0xcf1d1f, INK = '#1d1d1d';

/* Part names shown on hover / tap, in the book's own words (pages 9-15). */
const N_FIELD = 'خطوط الحقل المغناطيسي', N_B = 'شعاع الحقل المغناطيسي B', N_I = 'جهة التيار I';
const N_NFACE = 'الوجه الشمالي', N_SFACE = 'الوجه الجنوبي';
const N_FILINGS = 'برادة الحديد', N_CARD = 'قطعة ورق مقوّى';
const N_WIRE = 'سلك نحاسي ثخين مستقيم', N_LOOP = 'ملف دائري', N_SOL = 'وشيعة';
/** Name every object in the list (each mesh of a multi-mesh part gets the same name). */
const nameAll = (objs, name) => objs.forEach(o => named(o, name));

/** Group in figure units: 1 unit = the printed figure's width. */
function figGroup(g, s) { const k = new THREE.Group(); k.scale.setScalar(s); g.add(k); return k; }

/** fieldLines from core, recoloured to the book's blue ink and named as field lines. */
function blueLines(g, shapes, phis, thick) {
  const n0 = g.children.length;
  const fl = fieldLines(g, shapes, phis, thick);
  for (let i = n0; i < g.children.length; i++) {
    const m = g.children[i]; m.material.color.setHex(m.geometry.type === 'ConeGeometry' ? BLUE_D : BLUE);
    named(m, N_FIELD);
  }
  return fl;
}

function label(g, txt, color, x, y, z, sc, name) {
  const sp = textSprite(txt, { size: 86, color }); sp.position.set(x, y, z); sp.scale.setScalar(sc); g.add(sp);
  if (name) named(sp, name);
  return sp;
}

/** Ring / loop field-line shapes in (axial, radial) lab units around a ring of radius R. */
const ringShapes = (R, fs = [.3, .65]) => fs.map(f => {
  const ri = R * f, ro = R + (R - ri) * .9 + .2, h = .35 + (R - ri) * .9;
  return { closed: true, pts: [[0, ri], [h, ri * 1.05 + .05], [h * 1.5, (ri + ro) / 2], [h, ro * .96], [0, ro], [-h, ro * .96], [-h * 1.5, (ri + ro) / 2], [-h, ri * 1.05 + .05]] };
});

/**
 * Iron filings lying on the page that line up with a horizontal field, get tapped every `period` seconds
 * (they hop and scatter a little) and settle back into the pattern.
 * field(x, z, out) writes the field direction [bx, bz] at a point of the page (figure units).
 */
function makeFilings(g, { n, hx, hz, field, skip, len = .03, rad = .0045, y = .006, period = 8, phase = 0, color = 0xb4b9be }) {
  const im = new THREE.InstancedMesh(new THREE.CapsuleGeometry(rad, len, 2, 6), mat(color, { metalness: .55, roughness: .4 }), n);
  let seed = 12345; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const F = [], b = [0, 0];
  let guard = 0;
  while (F.length < n && guard++ < n * 20) {
    const x = (rand() * 2 - 1) * hx, z = (rand() * 2 - 1) * hz;
    if (skip && skip(x, z)) continue;
    field(x, z, b); const tg = Math.atan2(-b[1], b[0]);
    F.push({ x, z, tg, yaw: tg + (rand() - .5) * .4, j: 0, r: rand() });
  }
  im.count = F.length;
  g.add(named(im, N_FILINGS));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 2), P = V(), Sc = V(1, 1, 1);
  let clock = phase, tap = 0;
  const write = () => {
    for (let i = 0; i < F.length; i++) {
      const f = F[i];
      const hop = tap > 0 ? Math.abs(Math.sin(clock * 26 + i * 1.7)) * tap * .018 * (.4 + f.r) : 0;
      P.set(f.x, y + hop, f.z); Q.setFromAxisAngle(UP, f.yaw).multiply(Q2); M.compose(P, Q, Sc); im.setMatrixAt(i, M);
    }
    im.instanceMatrix.needsUpdate = true;
  };
  write();
  return {
    update(dt) {
      clock += dt;
      if (clock > period) { clock -= period; tap = 1; for (const f of F) f.j = (Math.random() - .5) * 3; }
      tap = Math.max(0, tap - dt * 1.3);
      for (const f of F) {
        if (tap > .45) f.yaw += f.j * dt * 2.5;
        else {
          let d = wrapPi(f.tg - f.yaw); if (d > Math.PI / 2) d -= Math.PI; if (d < -Math.PI / 2) d += Math.PI;
          f.yaw += d * Math.min(1, dt * 2.4 * (.5 + f.r));
        }
      }
      write();
    },
  };
}

/* ---------- field of straight vertical currents, in the page plane ---------- */
/** Adds the field of a vertical current through (wx, wz); I > 0 means the current flows up (out of the page). */
function addWire(x, z, wx, wz, I, out) {
  const rx = x - wx, rz = z - wz, r2 = rx * rx + rz * rz + 1e-4;
  out[0] += I * rz / r2; out[1] += -I * rx / r2;
}

/* ================= p9: Oersted's experiment ================= */
function oersted(closed) {
  return (g, s) => {
    const k = figGroup(g, s);
    const Z = .03; // depth of the stands' line on the base
    // wooden base
    const base = named(new THREE.Mesh(new RoundedBoxGeometry(.8, .055, .2, 3, .02), mat(0xc8743a, { roughness: .7 })), 'قاعدة خشبية'); base.position.set(-.055, .0275, .07); k.add(base);
    const steel = mat(0xb9bec4, { metalness: .6, roughness: .35 }), post = mat(0x9aa3ab, { metalness: .8, roughness: .3 });
    const footG = new THREE.CylinderGeometry(.045, .05, .014, 28);
    // the outer two feet carry the rod's posts, the middle one the needle's vertical stand
    [-.32, -.05, .21].forEach(x => { const f = named(new THREE.Mesh(footG, steel), x === -.05 ? 'حامل شاقولي' : 'حامل الساق النحاسية'); f.position.set(x, .062, Z); k.add(f); });
    [-.32, .21].forEach(x => {
      const p = named(new THREE.Mesh(new THREE.CylinderGeometry(.007, .007, .39, 12), post), 'حامل الساق النحاسية'); p.position.set(x, .26, Z); k.add(p);
      const c = named(new THREE.Mesh(new THREE.SphereGeometry(.016, 16, 12), mat(0x3a3f45, { metalness: .5, roughness: .4 })), 'حامل الساق النحاسية'); c.position.set(x, .445, Z); k.add(c);
    });
    // thick copper rod
    const rod = named(new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .57, 20), copperMat()), 'ساق نحاسية ثخينة'); rod.rotation.z = Math.PI / 2; rod.position.set(-.055, .445, Z); k.add(rod);
    // needle on its vertical stand
    const mp = named(new THREE.Mesh(new THREE.CylinderGeometry(.007, .007, .18, 12), post), 'حامل شاقولي'); mp.position.set(-.05, .15, Z); k.add(mp);
    const tip = named(new THREE.Mesh(new THREE.ConeGeometry(.012, .025, 12), post), 'حامل شاقولي'); tip.position.set(-.05, .252, Z); k.add(tip);
    const comp = makeCompass(1);
    const cu = comp.userData.compass;
    comp.children.slice(0, 3).forEach(m => comp.remove(m));          // keep only the needle
    cu.needle.children[1].material.color.setHex(0x3d8fd6);             // south half light blue, as drawn
    comp.scale.setScalar(.38); comp.position.set(-.05, .238, Z); k.add(comp);
    cu.yaw = Math.PI; cu.needle.rotation.y = Math.PI;                  // north end points along the rod (towards -x)

    // battery (upright cell: dark top, orange bottom)
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .07, 24), mat(0xe07b22, { roughness: .45 })); b1.position.set(-.49, .035, Z);
    const b2 = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .075, 24), mat(0x24282d, { roughness: .4 })); b2.position.set(-.49, .1075, Z);
    const b3 = new THREE.Mesh(new THREE.CylinderGeometry(.012, .014, .02, 16), mat(0xc8342b, { roughness: .35 })); b3.position.set(-.49, .155, Z);
    k.add(b1, b2, b3); nameAll([b1, b2, b3], 'وحدة تغذية كهربائية');
    // rheostat: a wound cylinder on two brackets
    const RHEO = 'المعدّلة';
    const rh = named(new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .13, 24), mat(0xd9dcdf, { metalness: .6, roughness: .35 })), RHEO); rh.rotation.z = Math.PI / 2; rh.position.set(.42, .3, Z); k.add(rh);
    const ringG = new THREE.TorusGeometry(.041, .0045, 6, 28), ringM = mat(0x6b7178, { metalness: .6, roughness: .4 });
    for (let i = 0; i < 6; i++) { const r = named(new THREE.Mesh(ringG, ringM), RHEO); r.rotation.y = Math.PI / 2; r.position.set(.365 + i * .022, .3, Z); k.add(r); }
    const bar = named(new THREE.Mesh(new RoundedBoxGeometry(.15, .01, .012, 2, .004), ringM), RHEO); bar.position.set(.42, .352, Z); k.add(bar);
    [.345, .495].forEach(x => { const br = named(new THREE.Mesh(new RoundedBoxGeometry(.014, .32, .05, 2, .006), mat(0x8e959c, { metalness: .5, roughness: .4 })), RHEO); br.position.set(x, .16, Z); k.add(br); });
    // ammeter, standing, facing the reader
    const AX = .27, AZ = .27;
    const am = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .03, 32), mat(0x2a2e33, { roughness: .4 })); am.rotation.x = Math.PI / 2; am.position.set(AX, .062, AZ);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(.044, .044, .032, 32), mat(0xf6f3ea, { roughness: .6 })); face.rotation.x = Math.PI / 2; face.position.set(AX, .062, AZ);
    const foot = new THREE.Mesh(new RoundedBoxGeometry(.08, .012, .045, 2, .005), mat(0x2a2e33)); foot.position.set(AX, .006, AZ);
    const gaugeP = new THREE.Group(); gaugeP.position.set(AX, .042, AZ + .018);
    const gn = new THREE.Mesh(new THREE.BoxGeometry(.004, .042, .003), mat(RED)); gn.position.y = .021; gaugeP.add(gn);
    k.add(am, face, foot, gaugeP); nameAll([am, face, foot, gaugeP], 'مقياس أمبير');
    // knife switch from the lab kit, scaled down (its invisible click box is not needed here)
    const sw = makeSwitch(); sw.children.filter(c => c.material && c.material.visible === false).forEach(c => sw.remove(c)); delete sw.userData.toggle;
    sw.scale.setScalar(.1); sw.position.set(-.17, 0, .27); k.add(sw);
    if (!closed) sw.userData.pivot.rotation.z = .95;

    // connecting wires
    const brown = 0x7a3b22, teal = 0x2d6f8f, R = .006;
    const W1 = [V(-.49, .165, Z), V(-.49, .3, Z), V(-.45, .43, Z), V(-.39, .447, Z), V(-.34, .445, Z)];
    const W2 = [V(.23, .445, Z), V(.3, .445, Z), V(.34, .4, Z), V(.345, .33, Z)];
    const W3 = [V(.495, .31, Z), V(.535, .25, .06), V(.535, .08, .15), V(.48, .012, .25), V(.38, .012, .28), V(.325, .03, .27)];
    const W4 = [V(.215, .03, .27), V(.15, .012, .29), V(0, .012, .29), V(-.11, .03, .27)];
    const W5 = [V(-.23, .03, .27), V(-.34, .012, .27), V(-.48, .012, .18), V(-.535, .02, .07), V(-.53, .03, Z)];
    cable(k, W1, brown, R); cable(k, W2, brown, R); cable(k, W3, teal, R); cable(k, W4, teal, R); cable(k, W5, teal, R);

    // the moving charges follow the whole loop
    const path = new THREE.CatmullRomCurve3([
      ...W1, V(-.1, .445, Z), V(.1, .445, Z), ...W2, V(.36, .3, Z), V(.48, .3, Z), ...W3, V(AX, .03, AZ + .03), ...W4,
      V(-.17, .045, .27), ...W5, V(-.49, .06, Z), V(-.49, .12, Z)], true, 'centripetal');
    const plen = path.getLength();
    const dm = new THREE.MeshBasicMaterial({ color: COL.current }), dg = new THREE.SphereGeometry(.011, 10, 8);
    const dots = []; for (let i = 0; i < 18; i++) { const d = named(new THREE.Mesh(dg, dm), N_I); d.userData.t = i / 18; d.visible = false; k.add(d); dots.push(d); }
    // I arrow over the rod (drawn on the closed figure only)
    let arr = null, iLab = null;
    if (closed) {
      arr = named(makeArrow(0xd8261f, 1.1), N_I); arr.scale.setScalar(.1); arr.setLen(1.4); arr.quaternion.setFromUnitVectors(UP, V(1, 0, 0)); arr.position.set(-.24, .51, Z); k.add(arr);
      iLab = label(k, 'I', '#d8261f', -.2, .57, Z, .07, N_I);
    }

    let I = 0, clock = 0;
    return {
      update(dt, t) {
        dt = Math.min(dt, .05); clock += dt;
        let on = false;
        if (closed) { const p = clock % 10; on = p > .6 && p < 7.2; }
        stepSwitch(sw, on, dt);
        I += ((on ? 1 : 0) - I) * Math.min(1, dt * 5);
        // earth's field along -x, the rod's field under it along -z (current along +x above the needle)
        stepCompass(comp, -1, closed ? -2.4 * I : .05 * Math.sin(t * .8), dt);
        gaugeP.rotation.z = .85 - 1.5 * I;
        dots.forEach(d => { d.userData.t = (d.userData.t + dt * .09 / plen * 6 * I) % 1; path.getPointAt(d.userData.t, d.position); d.visible = I > .3; });
        if (arr) { arr.visible = iLab.visible = I > .3; arr.scale.setScalar(.1 * (.8 + .2 * I)); }
      },
    };
  };
}

/* ================= p10: straight-wire field (conclusion figure) ================= */
function wireCard(g, s) {
  const k = figGroup(g, s);
  const wire = named(new THREE.Mesh(new THREE.CylinderGeometry(.034, .034, .86, 32), mat(0xb3141c, { roughness: .38 })), N_WIRE); wire.position.y = .43; k.add(wire);
  const cap = named(new THREE.Mesh(new THREE.SphereGeometry(.034, 20, 10, 0, TAU, 0, Math.PI / 2), wire.material), N_WIRE); cap.position.y = .86; k.add(cap);
  const H = .4;
  const card = named(new THREE.Mesh(new RoundedBoxGeometry(.5, .012, .5, 2, .005), mat(0xffffff, { roughness: .8 })), N_CARD); card.rotation.y = Math.PI / 4; card.position.y = H; k.add(card);
  const ink = mat(BLUE, { roughness: .5 }), cg = new THREE.ConeGeometry(.02, .05, 14);
  const rings = [.085, .14, .2].map((r, i) => {
    const t = named(new THREE.Mesh(new THREE.TorusGeometry(r, .0075, 8, 96), ink), N_FIELD); t.rotation.x = Math.PI / 2; t.position.y = H + .009; k.add(t);
    const arrows = [0, 1].map(j => { const a = named(new THREE.Mesh(cg, ink), N_FIELD); a.userData.phi = j * Math.PI + i * .9 - .4; k.add(a); return a; });
    return { r, arrows };
  });
  const white = mat(0xffffff, { roughness: .4 }), chG = new THREE.ConeGeometry(.05, .075, 20);
  const chev = []; for (let i = 0; i < 4; i++) { const c = named(new THREE.Mesh(chG, white), N_I); c.userData.y = .05 + i * .2; k.add(c); chev.push(c); }
  label(k, 'I', INK, .1, .16, .02, .1, N_I);
  const tan = V();
  return {
    update(dt) {
      dt = Math.min(dt, .05);
      rings.forEach(R => R.arrows.forEach(a => {
        a.userData.phi -= dt * .08 / R.r;                 // current up: counter-clockwise seen from above
        const ph = a.userData.phi; a.position.set(R.r * Math.cos(ph), H + .012, R.r * Math.sin(ph));
        a.quaternion.setFromUnitVectors(UP, tan.set(Math.sin(ph), 0, -Math.cos(ph)));
      }));
      chev.forEach(c => { c.userData.y += dt * .12; if (c.userData.y > .82) c.userData.y -= .8; c.position.y = c.userData.y; c.visible = Math.abs(c.userData.y - H) > .04; });
    },
  };
}

/* ================= p10: filings photo around a straight wire, points A B C ================= */
function wirePhoto(g, s) {
  const k = figGroup(g, s);
  const WX = -.018, WZ = .052;
  const wire = named(new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .9, 24), copperMat()), N_WIRE); wire.position.set(WX, .45, WZ); k.add(wire);
  const collar = named(new THREE.Mesh(new THREE.TorusGeometry(.026, .006, 8, 24), mat(0x2b2f33)), 'حلقة تثبيت السلك'); collar.rotation.x = Math.PI / 2; collar.position.set(WX, .005, WZ); k.add(collar);
  const fil = makeFilings(k, {
    n: 700, hx: .47, hz: .36, period: 8,
    field: (x, z, o) => { o[0] = o[1] = 0; addWire(x, z, WX, WZ, 1, o); },
    skip: (x, z) => Math.hypot(x - WX, z - WZ) < .04 || (Math.abs(x) > .41 && Math.abs(z) > .3),
  });
  const white = mat(0xffffff, { roughness: .4 }), chG = new THREE.ConeGeometry(.03, .05, 16);
  const chev = []; for (let i = 0; i < 3; i++) { const c = named(new THREE.Mesh(chG, white), N_I); c.userData.y = .1 + i * .28; c.position.set(WX, 0, WZ); k.add(c); chev.push(c); }
  // points A, B, C with the field vector there: tangent to the circle, shorter further away (B = 2×10⁻⁷ I / d)
  const bead = new THREE.SphereGeometry(.012, 14, 10), beadM = mat(0xffffff, { roughness: .4 });
  const pts = [['A', .103], ['B', .273], ['C', .436]].map(([n, d]) => {
    const x = WX + d, z = WZ - .028;
    const m = named(new THREE.Mesh(bead, beadM), `النقطة ${n}`); m.position.set(x, .012, z); k.add(m);
    label(k, n, '#ffffff', x + .015, .1, z, .09, `النقطة ${n}`);
    const a = named(makeArrow(0xd8261f, 1.3), N_B); a.scale.setScalar(.075); a.quaternion.setFromUnitVectors(UP, V(0, 0, -1)); a.position.set(x, .02, z); k.add(a);
    const L = .015 / d / .075; a.setLen(L);
    return { a, L };
  });
  return {
    update(dt, t) {
      dt = Math.min(dt, .05);
      fil.update(dt);
      chev.forEach(c => { c.userData.y += dt * .13; if (c.userData.y > .86) c.userData.y -= .8; c.position.y = c.userData.y; });
      pts.forEach((p, i) => p.a.setLen(p.L * (.9 + .1 * Math.sin(t * 2.2 - i * .7))));
    },
  };
}

/* ================= p11: one circular turn through the card, with filings ================= */
function loopPhoto(g, s) {
  const k = figGroup(g, s);
  const CX = -.03, CZ = -.05, R = .2;
  const arch = named(new THREE.Mesh(new THREE.TorusGeometry(R, .017, 14, 56, Math.PI), copperMat()), N_LOOP); arch.rotation.y = Math.PI / 2; arch.position.set(CX, 0, CZ); k.add(arch);
  // field lines in planes through the axis that stand above the card
  const lab = new THREE.Group(); lab.scale.setScalar(R / 1.5); lab.position.set(CX, 0, CZ); k.add(lab);
  const fl = blueLines(lab, ringShapes(1.5), [0], .05);
  const ax = blueLines(lab, [{ closed: false, arrows: 3, pts: [[-2.6, .06], [0, .06], [2.6, .06]] }], [0], .05);
  const fil = makeFilings(k, {
    n: 650, hx: .47, hz: .37, period: 8, phase: 3,
    field: (x, z, o) => { o[0] = o[1] = 0; addWire(x, z, CX, CZ + R, 1, o); addWire(x, z, CX, CZ - R, -1, o); },
    skip: (x, z) => Math.hypot(x - CX, Math.abs(z - CZ) - R) < .035 || (Math.abs(x) > .41 && Math.abs(z) > .31),
  });
  const dm = new THREE.MeshBasicMaterial({ color: COL.current }), dg = new THREE.SphereGeometry(.012, 12, 10);
  const beads = [0, 1, 2].map(i => { const b = named(new THREE.Mesh(dg, dm), N_I); b.userData.a = Math.PI / 2 - i * Math.PI / 3; k.add(b); return b; });
  return {
    update(dt) {
      dt = Math.min(dt, .05);
      fil.update(dt); fl.update(dt, .22, -1, .85); ax.update(dt, .22, -1, .85);
      // front leg carries the current up, over the top to the back
      beads.forEach(b => { let a = b.userData.a - dt * .9; if (a < -Math.PI / 2) a += Math.PI; b.userData.a = a; b.position.set(CX, R * Math.cos(a), CZ + R * Math.sin(a)); });
    },
  };
}

/* ================= p12: field of a circular coil (diagram) ================= */
function loopDiagram(g, s) {
  const k = figGroup(g, s);
  const RL = 1.5, sc = .18, YC = .48, Z0 = .025;
  const lab = new THREE.Group(); lab.scale.setScalar(sc); lab.position.set(0, YC, Z0); lab.rotation.y = .35; k.add(lab);   // turned a little, as in the drawing's perspective, so the ring's face shows
  const ring = named(new THREE.Mesh(new THREE.TorusGeometry(RL, .13, 18, 72), mat(RED, { roughness: .42 })), N_LOOP); ring.rotation.y = Math.PI / 2; lab.add(ring);
  // small stand under the ring
  const grey = mat(0x9aa3ab, { metalness: .7, roughness: .3 });
  const stem = named(new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, YC - (RL + .13) * sc + .01, 12), grey), 'حامل الملف'); stem.position.set(0, (YC - (RL + .13) * sc) / 2, Z0); k.add(stem);
  const foot = named(new THREE.Mesh(new THREE.CylinderGeometry(.06, .07, .02, 28), mat(0x3a3f45, { roughness: .45 })), 'حامل الملف'); foot.position.set(0, .01, Z0); k.add(foot);
  const fl = blueLines(lab, ringShapes(RL, [.5, .78]), [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2], .045);
  const ax = blueLines(lab, [{ closed: false, arrows: 3, pts: [[-2.9, 0], [0, 0], [2.9, 0]] }], [0], .05);
  // B at the centre, towards the north face (-x)
  const B = named(makeArrow(0xd8261f, 1), N_B); B.quaternion.setFromUnitVectors(UP, V(-1, 0, 0)); B.setLen(1.1); B.position.set(.05, 0, 0); lab.add(B);
  label(lab, 'N', INK, -3.25, .35, 0, .55, N_NFACE); label(lab, 'S', INK, 3.25, .35, 0, .55, N_SFACE);
  label(lab, 'B', '#d8261f', -.75, .55, 0, .5, N_B); label(lab, 'I', '#d8261f', 0, -.35, RL + .45, .5, N_I);
  // white arrows riding the ring: the front of the ring carries the current upwards
  const white = mat(0xffffff, { roughness: .4 }), chG = new THREE.ConeGeometry(.17, .34, 16);
  const chev = []; for (let i = 0; i < 6; i++) { const c = named(new THREE.Mesh(chG, white), N_I); c.userData.a = i * TAU / 6; lab.add(c); chev.push(c); }
  const tan = V();
  return {
    update(dt, t) {
      dt = Math.min(dt, .05);
      fl.update(dt, .2, -1, .85); ax.update(dt, .2, -1, .85);
      B.setLen(1.05 + .08 * Math.sin(t * 2));
      chev.forEach(c => {
        const a = (c.userData.a -= dt * .55);
        c.position.set(0, RL * Math.cos(a), RL * Math.sin(a));
        c.quaternion.setFromUnitVectors(UP, tan.set(0, Math.sin(a), -Math.cos(a)));
      });
    },
  };
}

/* ================= p13: solenoid through the card, with filings ================= */
function solPhoto(g, s) {
  const k = figGroup(g, s);
  const CX = .037, R = .14, NT = 6, P = .075;
  const xs = []; for (let i = 0; i < NT; i++) xs.push(CX + (i - (NT - 1) / 2) * P);
  const cm = copperMat(), archG = new THREE.TorusGeometry(R, .013, 12, 48, Math.PI);
  xs.forEach(x => { const a = named(new THREE.Mesh(archG, cm), N_SOL); a.rotation.y = Math.PI / 2 + .12; a.position.set(x, 0, 0); k.add(a); });
  const fil = makeFilings(k, {
    n: 760, hx: .48, hz: .29, period: 8, phase: 5,
    field: (x, z, o) => { o[0] = o[1] = 0; for (const xi of xs) { addWire(x, z, xi, R, 1, o); addWire(x, z, xi, -R, -1, o); } },
    skip: (x, z) => xs.some(xi => Math.hypot(x - xi, Math.abs(z) - R) < .028) || (Math.abs(x) > .43 && Math.abs(z) > .24),
  });
  const lab = new THREE.Group(); lab.scale.setScalar(.13); lab.position.set(CX, 0, 0); k.add(lab);
  const ax = blueLines(lab, [{ closed: false, arrows: 4, pts: [[-2.3, .07], [0, .07], [2.3, .07]] }], [0], .05);
  [['N', -.3], ['S', .31]].forEach(([n, x]) => { const b = named(poleBadge(n), n === 'N' ? N_NFACE : N_SFACE); b.scale.setScalar(.085); b.position.set(x, .07, 0); k.add(b); });
  const dm = new THREE.MeshBasicMaterial({ color: COL.current }), dg = new THREE.SphereGeometry(.011, 12, 10);
  const beads = xs.map((x, i) => { const b = named(new THREE.Mesh(dg, dm), N_I); b.userData.a = Math.PI / 2 - i * .5; b.userData.x = x; k.add(b); return b; });
  return {
    update(dt) {
      dt = Math.min(dt, .05);
      fil.update(dt); ax.update(dt, .2, -1, .85);            // inside: from the S face to the N face
      beads.forEach(b => { let a = b.userData.a - dt * 1.1; if (a < -Math.PI / 2) a += Math.PI; b.userData.a = a; b.position.set(b.userData.x, R * Math.cos(a), R * Math.sin(a)); });
    },
  };
}

/* ================= p14: field of a solenoid (diagram) ================= */
function solDiagram(g, s) {
  const k = figGroup(g, s);
  const RL = 1.05, sc = .105, e = 2.9, T = 9, YC = 2.86;
  const lab = new THREE.Group(); lab.scale.setScalar(sc); lab.position.set(.003, YC * sc, 0); k.add(lab);
  // helix from the right end (t = 0) to the left end (t = 1); the angle decreases so B inside points to -x (N on the left)
  const hp = (t, o) => { const a = Math.PI - TAU * T * t; return o.set(e - 2 * e * t, RL * Math.cos(a), RL * Math.sin(a)); };
  class Helix extends THREE.Curve { getPoint(t, o = V()) { return hp(t, o); } }
  const red = mat(RED, { roughness: .42 });
  lab.add(named(new THREE.Mesh(new THREE.TubeGeometry(new Helix(), T * 40, .075, 8, false), red), N_SOL));
  const leadL = YC - RL;
  [-e, e].forEach(x => { const l = named(new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, leadL, 12), red), 'سلك توصيل'); l.position.set(x, -RL - leadL / 2, 0); lab.add(l); });
  const shapes = [.45, .8].map(f => {
    const ri = RL * f, ro = RL + .55 + (RL - ri) * 1.4 + .29;
    return { closed: true, arrows: 2, pts: [[-e - .2, ri], [0, ri], [e + .2, ri], [e + .45 + ro * .2, (ri + ro) / 2], [e * .45, ro], [0, ro * 1.02], [-e * .45, ro], [-e - .45 - ro * .2, (ri + ro) / 2]] };
  });
  const fl = blueLines(lab, shapes, [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2], .06);
  const ax = blueLines(lab, [{ closed: false, arrows: 4, pts: [[-e - 1, 0], [0, 0], [e + 1, 0]] }], [0], .07);
  label(lab, 'N', INK, -e - .45, RL + .55, 0, .7, N_NFACE); label(lab, 'S', INK, e + .45, RL + .55, 0, .7, N_SFACE);
  // white current arrows: up the right lead, along the helix, down the left lead
  const white = mat(0xffffff, { roughness: .4 }), chG = new THREE.ConeGeometry(.12, .24, 14);
  const onHelix = []; for (let i = 0; i < 12; i++) { const c = named(new THREE.Mesh(chG, white), N_I); c.userData.t = i / 12; lab.add(c); onHelix.push(c); }
  const onLeads = []; for (let i = 0; i < 4; i++) { const c = named(new THREE.Mesh(chG, white), N_I); c.userData.u = (i % 2) * .5; c.userData.right = i < 2; lab.add(c); onLeads.push(c); }
  const tan = V(), DOWN = V(0, -1, 0);
  return {
    update(dt) {
      dt = Math.min(dt, .05);
      fl.update(dt, .25, -1, .85); ax.update(dt, .25, -1, .85);
      onHelix.forEach(c => {
        const t = (c.userData.t = (c.userData.t + dt * .012) % 1); hp(t, c.position);
        const a = Math.PI - TAU * T * t, w = TAU * T * RL;
        c.quaternion.setFromUnitVectors(UP, tan.set(-2 * e, w * Math.sin(a), -w * Math.cos(a)).normalize());
      });
      onLeads.forEach(c => {
        const u = (c.userData.u = (c.userData.u + dt * .35) % 1);
        if (c.userData.right) { c.position.set(e, -YC + .15 + u * (leadL - .3), 0); c.quaternion.identity(); }
        else { c.position.set(-e, -RL - .15 - u * (leadL - .3), 0); c.quaternion.setFromUnitVectors(UP, DOWN); }
      });
    },
  };
}

/* ================= p15: activity: bar magnet next to a solenoid ================= */
function magnetSol(g, s) {
  const k = figGroup(g, s);
  const MX = -.266;
  const mag = named(makeBarMagnet(2, .45), 'مغناطيس محدّد الأقطاب'); mag.scale.setScalar(.175); mag.position.set(MX, .0395, 0); k.add(mag);
  const R = .07, YA = .076, e = .16, CX = .33, T = 11;
  const hp = (t, o) => { const a = Math.PI - TAU * T * t; return o.set(CX + e - 2 * e * t, YA + R * Math.cos(a), R * Math.sin(a)); };
  class Helix extends THREE.Curve { getPoint(t, o = V()) { return hp(t, o); } }
  k.add(named(new THREE.Mesh(new THREE.TubeGeometry(new Helix(), T * 36, .009, 8, false), mat(0xc3c7cc, { metalness: .85, roughness: .28 })), N_SOL));
  // red current beads; the angle decreases along the travel, so the field inside points to -x: the face looking at the magnet is N
  const dm = mat(0xd6201c, { roughness: .4 }), dg = new THREE.SphereGeometry(.011, 12, 10);
  const beads = []; for (let i = 0; i < 16; i++) { const b = named(new THREE.Mesh(dg, dm), N_I); b.userData.t = i / 16; k.add(b); beads.push(b); }
  const B = named(makeArrow(0x8cbf26, 2.2), N_B); B.scale.setScalar(.1); B.quaternion.setFromUnitVectors(UP, V(-1, 0, 0)); B.position.set(.56, YA, 0); B.setLen(4); k.add(B);
  label(k, 'B', '#7aa823', .14, .03, .12, .07, N_B); label(k, 'I', '#d6201c', .17, .2, 0, .07, N_I);
  let clock = 0;
  return {
    update(dt) {
      dt = Math.min(dt, .05); clock += dt;
      beads.forEach(b => { b.userData.t = (b.userData.t + dt * .02) % 1; hp(b.userData.t, b.position); });
      // the student pushes the magnet's N towards the coil's N face, and it is pushed back
      const p = (clock % 5) / 5;
      let off, wob = 0;
      if (p < .55) off = .075 * easeIO(p / .55);
      else { const q = (p - .55) / .45; off = .075 * Math.pow(1 - q, 2.2); wob = .05 * Math.sin(q * Math.PI * 4) * (1 - q); }
      mag.position.x = MX + off; mag.rotation.y = wob;
    },
  };
}

export default {
  9: [
    { u: .305, v: .57, w: .35, lab: 'wire', label: 'تجربة أورستد: الدارة مغلقة', build: oersted(true) },
    { u: .707, v: .57, w: .35, lab: 'wire', label: 'تجربة أورستد: الدارة مفتوحة', build: oersted(false) },
  ],
  10: [
    { u: .254, v: .512, w: .282, lab: 'wire', label: 'برادة الحديد حول سلك مستقيم', build: wirePhoto },
    { u: .251, v: .803, w: .265, lab: 'wire', label: 'خطوط حقل سلك مستقيم', build: wireCard },
  ],
  11: [{ u: .278, v: .846, w: .28, lab: 'loop', label: 'برادة الحديد حول ملف دائري', build: loopPhoto }],
  12: [{ u: .247, v: .528, w: .262, lab: 'loop', label: 'خطوط حقل ملف دائري', build: loopDiagram }],
  13: [{ u: .277, v: .837, w: .355, lab: 'sol', label: 'برادة الحديد حول وشيعة', build: solPhoto }],
  14: [{ u: .30, v: .465, w: .357, lab: 'sol', label: 'خطوط حقل وشيعة', build: solDiagram }],
  15: [{ u: .50, v: .265, w: .67, lab: 'sol', label: 'تحديد وجهي الوشيعة بمغناطيس', build: magnetSol }],
};
