// Pop-up models for Unit 1, lessons 2 and 3 (pages 18-33): magnetic force on currents, motors, Barlow's wheel,
// electromagnetic induction (flux, Faraday, Lenz) and the generator. See README.md in this folder for the contract.
// Every model is designed in "unit" space (footprint about 1 x 1, origin on the page at the figure centre)
// inside a child group scaled by s, so the numbers below are fractions of the printed figure's width.
import { THREE, RoundedBoxGeometry, V, mat, copperMat, basic, COL, makeArrow, makeHorseshoe, makeBarMagnet, textSprite, poleBadge, easeIO, clamp, named } from '../core.js';

const PI = Math.PI, TAU = Math.PI * 2;

/* ---------------- small builders ---------------- */
function unit(g, s) { const m = new THREE.Group(); m.scale.setScalar(s); g.add(m); return m; }
function put(parent, o, x = 0, y = 0, z = 0) { o.position.set(x, y, z); parent.add(o); return o; }
function rbox(w, h, d, r, material) {
  const rr = Math.max(.001, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001));
  return new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, rr), material);
}
function cyl(rt, rb, h, material, seg = 20, open = false) { return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), material); }
function ball(r, material, seg = 16) { return new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg * 3 >> 2)), material); }
/** Cylinder along x. */
function cylX(r, len, material, seg = 20) { const m = cyl(r, r, len, material, seg); m.rotation.z = PI / 2; return m; }
/** Cylinder along z. */
function cylZ(r, len, material, seg = 20) { const m = cyl(r, r, len, material, seg); m.rotation.x = PI / 2; return m; }
/** Straight-segment wire through points (rounded joints come from the tube itself). */
function wire(parent, pts, r, material) {
  const path = new THREE.CurvePath();
  for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
  const m = new THREE.Mesh(new THREE.TubeGeometry(path, pts.length * 14, r, 6, false), material); parent.add(m); return m;
}
/** Smooth wire through points. */
function smoothWire(parent, pts, r, material, seg = 48) {
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), seg, r, 6, false), material);
  parent.add(m); return m;
}
/** Helical coil along x. */
function helix(R, x0, x1, turns, r, material) {
  const pts = [], n = Math.round(turns * 20);
  for (let i = 0; i <= n; i++) { const t = i / n, a = TAU * turns * t; pts.push(V(x0 + (x1 - x0) * t, R * Math.cos(a), R * Math.sin(a))); }
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, r, 6, false), material);
}
function arrow(color, len, thick) { const a = makeArrow(color, thick); a.setLen(len); return a; }
/** Point a makeArrow (built along +y) along an axis: '+x', '-x', '+y', '-y', '+z', '-z'. */
function aim(a, dir) {
  a.rotation.set(0, 0, 0);
  if (dir === '+x') a.rotation.z = -PI / 2; else if (dir === '-x') a.rotation.z = PI / 2;
  else if (dir === '-y') a.rotation.z = PI; else if (dir === '+z') a.rotation.x = PI / 2; else if (dir === '-z') a.rotation.x = -PI / 2;
}
function label(txt, size, color = '#1d2a4d') { const sp = textSprite(txt, { size: 84, color }); sp.scale.setScalar(size); return sp; }
/** Fade every material under an object (materials must be transparent). */
function fadeMats(o) { const list = []; o.traverse(c => { if (c.material) { c.material = c.material.clone(); c.material.transparent = true; list.push(c.material); } }); return op => list.forEach(m => { m.opacity = op; }); }
/** Piecewise eased track: segs = [[duration, from, to], ...], looping. */
function track(segs) {
  const T = segs.reduce((a, s) => a + s[0], 0);
  return t => {
    let u = ((t % T) + T) % T;
    for (const [d, a, b] of segs) { if (u <= d) return a + (b - a) * easeIO(d ? u / d : 1); u -= d; }
    return segs[segs.length - 1][2];
  };
}
/** Bar magnet with explicit colours (some book drawings colour N blue). N half at +x. */
function barMagnet(len, w, nCol, sCol, letters = true) {
  const g = new THREE.Group();
  const n = put(g, rbox(len / 2, w, w, w * .14, mat(nCol, { roughness: .4 })), len / 4, 0, 0);
  const s = put(g, rbox(len / 2, w, w, w * .14, mat(sCol, { roughness: .4 })), -len / 4, 0, 0);
  if (letters) { put(g, label('N', w * .95, '#fff'), len / 4, w / 2 + w * .05, 0); put(g, label('S', w * .95, '#fff'), -len / 4, w / 2 + w * .05, 0); }
  g.userData.halves = { n, s }; return g;
}
/** Galvanometer dial facing +z (tilt the returned group to face the reader). Needle: rotation.z = -angle (angle > 0 swings right). */
function meter(R = .1) {
  const g = new THREE.Group();
  put(g, cylZ(R, R * .5, mat(0x26292d, { roughness: .45 }), 28), 0, 0, 0);
  put(g, new THREE.Mesh(new THREE.TorusGeometry(R * .97, R * .08, 8, 32), mat(0x3b3f44, { roughness: .35, metalness: .4 })), 0, 0, R * .26);
  const face = put(g, new THREE.Mesh(new THREE.CircleGeometry(R * .84, 32), mat(0xf6f1e4, { roughness: .7 })), 0, 0, R * .26);
  face.renderOrder = 1;
  const low = put(g, new THREE.Mesh(new THREE.CircleGeometry(R * .84, 24, PI, PI), mat(0x2b2b2b, { roughness: .6 })), 0, 0, R * .265);
  low.renderOrder = 2;
  const scale = put(g, new THREE.Mesh(new THREE.RingGeometry(R * .55, R * .62, 24, 1, PI * .2, PI * .6), basic(0x4f7fb0, { opacity: .9 })), 0, 0, R * .268);
  scale.renderOrder = 3;
  const needle = new THREE.Group(); put(g, needle, 0, -R * .1, R * .28);
  put(needle, new THREE.Mesh(new THREE.BoxGeometry(R * .05, R * .7, R * .02), mat(COL.north, { roughness: .4 })), 0, R * .35, 0);
  put(needle, ball(R * .07, mat(0x222222)), 0, 0, 0);
  g.userData.needle = needle; return g;
}
const springTo = (st, target, dt, k = 60, c = 9) => { st.w += ((target - st.a) * k - st.w * c) * dt; st.a += st.w * dt; return st.a; };

/* ======================================================================== */
/* p18: electric crane unloading the ship (lesson opener)                    */
/* ======================================================================== */
function buildCrane(g, s) {
  const m = unit(g, s);
  const blue = mat(0x2d3f8e, { roughness: .5 }), rust = mat(0xa0543d, { roughness: .7 }), red = mat(0xc0362c, { roughness: .45 }), dark = mat(0x2a2d31, { roughness: .5 });
  // hull and deck
  const ship = named(new THREE.Group(), 'الباخرة'); m.add(ship);
  put(ship, rbox(1.0, .07, .3, .03, rust), 0, .035, 0);
  put(ship, rbox(1.0, .07, .3, .03, blue), 0, .105, 0);
  put(ship, rbox(.96, .015, .26, .006, mat(0xd8d2c8)), 0, .145, 0);
  // stacked containers like the photo (green and red)
  const cg = [0x2f8d5b, 0xb9433a, 0x2f8d5b, 0xb9433a, 0x8a4b3c];
  [[.36, .15, -.04, 0], [.36, .21, -.04, 1], [.36, .27, -.04, 0], [-.04, .15, .04, 1], [-.42, .15, .02, 2]].forEach(([x, y, z, c]) => named(put(m, rbox(.22, .058, .2, .01, mat(cg[c], { roughness: .6 })), x, y + .03, z), 'حاويات'));
  // crane post + slewing top
  named(put(m, cyl(.035, .045, .36, red, 20), .14, .33, -.02), 'الرافعة الكهربائية');
  const drum = named(put(m, cylZ(.03, .07, mat(0x7d8389, { metalness: .6, roughness: .35 }), 16), .2, .22, -.02), 'بكرة الرفع');
  const drumMark = put(drum, new THREE.Mesh(new THREE.BoxGeometry(.012, .062, .073), red), 0, .02, 0); drumMark.rotation.x = -PI / 2;
  const slew = new THREE.Group(); put(m, slew, .14, .51, -.02);
  named(put(slew, rbox(.1, .07, .08, .015, red), .02, .02, 0), 'الرافعة الكهربائية');
  named(put(slew, rbox(.05, .04, .062, .01, mat(0xdfe7ee, { roughness: .2, metalness: .3 })), .055, .03, 0), 'الرافعة الكهربائية');
  const jib = named(new THREE.Group(), 'ذراع الرافعة'); slew.add(jib); jib.rotation.z = PI - .62; // points up-left
  put(jib, rbox(.5, .03, .04, .01, red), .25, 0, 0);
  const tipX = .5 * Math.cos(PI - .62), tipY = .5 * Math.sin(PI - .62);
  named(put(slew, ball(.022, red), tipX, tipY, 0), 'ذراع الرافعة');
  // stays from the post top to the jib tip
  named(wire(slew, [V(.02, .1, 0), V(tipX * .55, tipY * .55 + .03, 0), V(tipX, tipY, 0)], .004, dark), 'حبال الذراع');
  const cable = named(put(slew, cyl(.004, .004, 1, dark, 6), tipX, 0, 0), 'حبل الرفع');
  const load = named(new THREE.Group(), 'الحمولة الثقيلة'); put(slew, load, tipX, 0, 0);
  put(load, rbox(.15, .07, .1, .01, mat(0x8f8f95, { roughness: .5 })), 0, -.06, 0);
  put(load, rbox(.13, .012, .085, .004, mat(0xffd451)), 0, -.018, 0);
  put(load, ball(.012, mat(0xf2c230)), 0, 0, 0);
  return {
    update(dt, t) {
      const h = .28 + .06 * Math.sin(t * .8);                // hook height above the deck
      const yHook = h + .145 - .51;                         // in slew frame
      load.position.y = yHook;
      const L = tipY - yHook; cable.scale.y = L; cable.position.y = yHook + L / 2;
      slew.rotation.y = .28 * Math.sin(t * .35);
      drum.rotation.z = -.8 * Math.sin(t * .8) * 4;          // winch drum winds with the hoist
    },
  };
}

/* ======================================================================== */
/* p19: rails experiment (horseshoe magnet, rod on two rails, circuit)       */
/* ======================================================================== */
function buildRails(g, s) {
  const m = unit(g, s);
  const red = mat(0xc22a22, { roughness: .42 }), cap = mat(0x4b4fa6, { roughness: .4 }), railM = mat(0x5b5f64, { metalness: .6, roughness: .35 });
  const blk = mat(0x1d1d1d, { roughness: .5 }), cream = mat(0xefe6d2, { roughness: .7 });
  const YB = .05, YT = .27, YC = (YB + YT) / 2;           // magnet arms (N below, S above), gap centre
  // horseshoe on its side, opening to +x, like the drawing
  const mag = named(new THREE.Group(), 'المغناطيس النّضوي'); m.add(mag);
  const bend = put(mag, new THREE.Mesh(new THREE.TorusGeometry((YT - YB) / 2, .045, 14, 28, PI), red), -.13, YC, 0);
  bend.rotation.z = PI / 2; bend.scale.z = 1.1;
  put(mag, rbox(.16, .09, .1, .025, red), -.06, YT, 0);
  put(mag, rbox(.16, .09, .1, .025, red), -.06, YB, 0);
  named(put(mag, rbox(.13, .092, .102, .02, cap), .08, YT, 0), 'القطب الجنوبي S');
  named(put(mag, rbox(.13, .092, .102, .02, cap), .08, YB, 0), 'القطب الشمالي N');
  put(m, label('S', .075, '#fff'), .08, YT + .06, 0);
  put(m, label('N', .075, '#fff'), .08, YB + .005, .07);
  // rails, their stands, the circuit on the page
  const YR = .16, ZR = .12;
  [-ZR, ZR].forEach(z => {
    named(put(m, cylX(.011, .6, railM, 10), .15, YR, z), 'السّكّتان');
    [-.12, .42].forEach(x => named(put(m, cyl(.012, .016, YR, cream, 10), x, YR / 2, z), 'حامل السّكّتين'));
  });
  const cu = copperMat();
  named(wire(m, [V(.45, YR, -ZR), V(.5, YR, -ZR), V(.5, .012, -ZR), V(.5, .012, -.28), V(-.5, .012, -.28), V(-.5, .012, .28), V(.5, .012, .28), V(.5, .012, ZR), V(.5, YR, ZR), V(.45, YR, ZR)], .008, blk), 'أسلاك التوصيل');
  // battery, switch, rheostat as drawn
  const gen = named(new THREE.Group(), 'المولّد'); m.add(gen);
  put(gen, cylX(.032, .1, mat(0x2a2e33, { roughness: .4 }), 18), -.36, .034, -.28);
  put(gen, cylX(.033, .025, mat(0xd9894b, { metalness: .3, roughness: .35 }), 18), -.33, .034, -.28);
  const sw = named(new THREE.Group(), 'القاطعة'); m.add(sw);
  put(sw, rbox(.12, .016, .05, .006, cream), -.145, .01, -.28);
  const lever = put(sw, rbox(.1, .008, .014, .003, cu), -.15, .03, -.28); lever.rotation.z = .12;
  const rh = named(new THREE.Group(), 'المعدّلة'); m.add(rh);
  put(rh, rbox(.15, .04, .06, .01, cream), -.285, .02, .28);
  put(rh, cylX(.02, .13, cu, 14), -.285, .055, .28);
  put(rh, rbox(.018, .03, .07, .005, blk), -.26, .075, .28);
  // field between the poles (B up, from N to S)
  const fm = basic(COL.field, { opacity: .55 });
  [[-.02, -.03], [-.02, .03], [.1, -.03], [.1, .03]].forEach(([x, z]) => named(put(m, cyl(.004, .004, YT - YB - .09, fm, 6), x, YC, z), 'خطوط الحقل المغناطيسي'));
  named(put(m, arrow(0x2f6fb5, .05, .2), .14, YC - .05, .065), 'B: الحقل المغناطيسي');
  put(m, label('B', .06), .19, YC + .02, .07);
  // the rod (moves), its current dots and force arrow
  const rod = new THREE.Group(); put(m, rod, 0, YR + .011 + .018, 0);
  named(put(rod, cylZ(.018, .34, mat(0xd7dadd, { metalness: .9, roughness: .22 }), 18), 0, 0, 0), 'السّاق');
  const dotM = mat(COL.current, { roughness: .3, emissive: COL.current, emissiveIntensity: .25 });
  const dots = [0, 1, 2, 3].map(() => named(put(rod, ball(.011, dotM, 10), 0, .021, 0), 'I: التيّار الكهربائي'));
  const fA = named(put(rod, arrow(COL.force, .1, .22), 0, .0, .115), 'F: القوّة الكهرطيسيّة');
  const fL = put(rod, label('F', .06), .13, .05, .115);
  const iL = put(rod, label('I', .06), 0, .06, .2);
  const xr = track([[1.7, -.05, .11], [.6, .11, .11], [1.7, .11, -.05], [.6, -.05, -.05]]);
  return {
    update(dt, t) {
      const ph = ((t % 4.6) + 4.6) % 4.6, sgn = ph < 2.3 ? 1 : -1;  // current along -z then +z
      rod.position.x = xr(t);
      aim(fA, sgn > 0 ? '+x' : '-x'); fA.position.x = 0;               // F = I L x B: (-z) x (+y) = +x
      fL.position.x = sgn * .14;
      const off = (t * .45) % 1;
      dots.forEach((d, k) => { const u = (k / dots.length + off) % 1; d.position.z = sgn * (.15 - .3 * u); });
      iL.position.z = sgn * -.2;
    },
  };
}

/* ======================================================================== */
/* p20: desk fan (activity)                                                  */
/* ======================================================================== */
function buildFan(g, s) {
  const m = unit(g, s);
  const wick = mat(0xc49a6c, { roughness: .8 }), bronze = mat(0x6e5a48, { metalness: .5, roughness: .45 }), guardM = mat(0x8a6a52, { metalness: .6, roughness: .35 });
  // wicker base
  const base = named(new THREE.Group(), 'قاعدة المروحة'); m.add(base);
  put(base, cyl(.26, .29, .1, wick, 28), 0, .05, 0);
  put(base, new THREE.Mesh(new THREE.TorusGeometry(.265, .016, 8, 32), mat(0xb08657, { roughness: .8 })), 0, .1, 0).rotation.x = PI / 2;
  put(base, new THREE.Mesh(new THREE.TorusGeometry(.29, .014, 8, 32), mat(0xb08657, { roughness: .8 })), 0, .012, 0).rotation.x = PI / 2;
  put(base, ball(.13, bronze, 20), 0, .12, 0).scale.set(1, .45, 1);
  named(put(m, cyl(.035, .05, .22, bronze, 14), 0, .26, -.02), 'حامل المروحة');
  // head: oscillates slowly; faces +z and a little up
  const yaw = new THREE.Group(); put(m, yaw, 0, .52, -.04);
  const head = new THREE.Group(); yaw.add(head); head.rotation.x = -.22;
  named(put(head, ball(.1, bronze, 20), 0, 0, -.08), 'محرّك المروحة الكهربائيّة').scale.set(1, 1, 1.2);
  named(put(head, rbox(.05, .12, .05, .015, bronze), 0, -.1, -.08), 'حامل المروحة');
  const rotor = named(new THREE.Group(), 'شفرات المروحة'); put(head, rotor, 0, 0, .03);
  const teal = mat(0x5e9f95, { roughness: .45, metalness: .15 });
  const bladeG = new THREE.SphereGeometry(1, 18, 10);
  for (let k = 0; k < 4; k++) {
    const p = new THREE.Group(); p.rotation.z = k * PI / 2 + PI / 4; rotor.add(p);
    const b = put(p, new THREE.Mesh(bladeG, teal), 0, .15, 0); b.scale.set(.1, .13, .012); b.rotation.y = .45;
  }
  named(put(rotor, ball(.045, mat(0xb4602c, { roughness: .35, metalness: .3 }), 16), 0, 0, .02), 'محور دوران الشفرات');
  // guard: rings and spokes (front), rim at the back
  const gu = named(new THREE.Group(), 'شبكة حماية المروحة'); put(head, gu, 0, 0, .03);
  [[.33, .012, .03], [.26, .006, .07], [.18, .006, .09], [.1, .006, .1]].forEach(([r, tr, z]) => put(gu, new THREE.Mesh(new THREE.TorusGeometry(r, tr, 6, 40), guardM), 0, 0, z));
  put(gu, new THREE.Mesh(new THREE.TorusGeometry(.33, .008, 6, 40), guardM), 0, 0, -.05);
  for (let k = 0; k < 8; k++) {
    const a = k * PI / 4, sp = put(gu, cyl(.004, .004, .25, guardM, 5), Math.cos(a) * .2, Math.sin(a) * .2, .085);
    sp.rotation.z = a - PI / 2; sp.rotation.x = 0;
  }
  return {
    update(dt, t) {
      rotor.rotation.z -= dt * 9;
      yaw.rotation.y = .38 * Math.sin(t * .45);
    },
  };
}

/* ======================================================================== */
/* p21: Barlow's wheel (photo)                                               */
/* ======================================================================== */
function starGeo(n, ro, ri, depth) {
  const sh = new THREE.Shape(), half = PI / n;
  for (let i = 0; i < n; i++) {
    const c = -PI / 2 + i * 2 * half;
    [[ri, c - half], [ro, c - .045], [ro, c + .045]].forEach(([r, a], k) => (i === 0 && k === 0 ? sh.moveTo : sh.lineTo).call(sh, r * Math.cos(a), r * Math.sin(a)));
  }
  sh.closePath();
  const hole = new THREE.Path(); hole.absarc(0, 0, .02, 0, TAU, true); sh.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: .004, bevelSize: .004, bevelSegments: 1, curveSegments: 8 });
  geo.translate(0, 0, -depth / 2); return geo;
}
function buildBarlow(g, s) {
  const m = unit(g, s);
  const frameM = mat(0x24262a, { roughness: .45, metalness: .3 }), brass = mat(0xc9a14a, { metalness: 1, roughness: .3 });
  const HC = .37, RO = .3;
  named(put(m, rbox(.92, .03, .4, .012, frameM), -.02, .015, 0), 'القاعدة');
  // U magnet lying flat, poles either side of the trough (N behind, S in front -> B along +z)
  const hsW = new THREE.Group(); put(m, hsW, .23, .072, 0); hsW.rotation.y = PI / 2;
  const hs = makeHorseshoe({ gap: .62, h: .6, depth: .36, arm: .3 }); hs.rotation.x = -PI / 2; hs.scale.setScalar(.22); hsW.add(hs);
  named(hs, 'مغناطيس نضوي');
  hs.traverse(o => { if (o.isSprite) o.visible = false; });
  // trough with mercury
  named(put(m, cyl(.05, .04, .04, mat(0x3a3f45, { roughness: .4 }), 20), 0, .052, 0), 'حوض الزئبق');
  named(put(m, cyl(.043, .043, .006, mat(0xd3d9de, { metalness: 1, roughness: .12 }), 20), 0, .072, 0), 'الزئبق');
  // stand: post on the left, arm carrying the axle behind the wheel
  const stand = named(new THREE.Group(), 'الحامل'); m.add(stand);
  put(stand, rbox(.05, HC + .04, .06, .015, frameM), -.38, (HC + .04) / 2 + .03, -.06);
  put(stand, rbox(.4, .04, .03, .012, frameM), -.19, HC, -.06);
  put(stand, rbox(.1, .05, .05, .02, frameM), -.45, HC - .02, -.06); // clamp knob like the photo
  named(put(m, cylZ(.012, .14, mat(0xb8bec4, { metalness: .9, roughness: .25 }), 12), 0, HC, -.01), 'المحور الأفقي');
  named(put(m, cylZ(.022, .03, brass, 16), 0, HC, .045), 'المحور الأفقي');
  // terminals and leads
  named(put(m, cyl(.018, .02, .05, brass, 12), -.14, .055, .12), 'مربط التوصيل');
  named(smoothWire(m, [V(-.14, .08, .12), V(-.2, .2, .2), V(-.3, .16, .24), V(-.48, .05, .2)], .006, mat(0xc23b2f)), 'أسلاك توصيل');
  named(smoothWire(m, [V(-.38, .42, -.06), V(-.36, .52, -.1), V(-.44, .5, -.16), V(-.5, .3, -.18)], .006, mat(0x2f6fd0)), 'أسلاك توصيل');
  // the star wheel
  const wheel = named(new THREE.Group(), 'قرص معدني من النّحاس (الدولاب)'); put(m, wheel, 0, HC, .015);
  wheel.add(new THREE.Mesh(starGeo(16, RO, .23, .012), copperMat()));
  put(wheel, cylZ(.04, .03, brass, 18), 0, 0, 0);
  put(wheel, new THREE.Mesh(new THREE.CircleGeometry(.018, 14), mat(0xf2efe8)), 0, .18, .012);
  // current dots: axle -> lowest tooth -> mercury; force on the tooth: (-y) x (+z) = -x
  const dotM = mat(COL.current, { roughness: .3, emissive: COL.current, emissiveIntensity: .25 });
  const dots = [0, 1, 2].map(() => named(put(m, ball(.012, dotM, 10), 0, 0, .035), 'التيّار الكهربائي'));
  const fA = named(put(m, arrow(COL.force, .09, .22), -.05, .1, .05), 'القوّة الكهرطيسيّة'); aim(fA, '-x');
  return {
    update(dt, t) {
      wheel.rotation.z -= dt * 1.6;                     // bottom moves toward -x
      const off = (t * .55) % 1;
      dots.forEach((d, k) => { const u = (k / 3 + off) % 1; d.position.y = HC - u * (HC - .085); });
      fA.setLen(.08 + .015 * Math.sin(t * 3));
    },
  };
}

/* ======================================================================== */
/* p24: portable generator and wind turbines (lesson 3 opener photos)        */
/* ======================================================================== */
function buildPortableGen(g, s) {
  const m = unit(g, s);
  const body = new THREE.Group(); m.add(body); body.rotation.y = .38;
  const red = mat(0xd3352d, { roughness: .4 }), blk = mat(0x202225, { roughness: .5 }), tube = mat(0x15171a, { roughness: .35, metalness: .3 });
  named(put(body, rbox(.56, .22, .36, .04, blk), 0, .19, 0), 'المولّد الكهربائي');
  named(put(body, rbox(.58, .12, .38, .05, red), 0, .36, 0), 'خزّان الوقود');
  named(put(body, cyl(.06, .065, .03, mat(0xc9ccd0, { metalness: .8, roughness: .3 }), 20), .02, .435, -.02), 'غطاء خزّان الوقود');
  named(put(body, rbox(.2, .05, .01, .01, mat(0xf1f1f1)), -.12, .37, .19), 'خزّان الوقود');
  // front panel: voltmeter + socket
  const vm = named(put(body, rbox(.1, .09, .02, .012, mat(0xf3f1e8)), -.18, .22, .185), 'مقياس الجهد (فولط متر)');
  const ndl = put(vm, new THREE.Mesh(new THREE.BoxGeometry(.004, .05, .004), mat(COL.north)), 0, -.02, .012);
  ndl.geometry.translate(0, .025, 0);
  named(put(body, rbox(.07, .08, .02, .02, mat(0x2f6fd0, { roughness: .4 })), -.18, .11, .185), 'مقبس كهربائي');
  // starter cover on the side, slowly turning fan behind the grille
  const fanO = named(new THREE.Group(), 'مروحة التبريد'); put(body, fanO, .29, .2, .03); fanO.rotation.z = PI / 2;
  const fan = new THREE.Group(); fanO.add(fan);
  put(fan, cyl(.1, .1, .02, mat(0x2a2c30), 28), 0, 0, 0);
  put(fan, cyl(.045, .045, .03, red, 20), 0, 0, 0);
  for (let k = 0; k < 5; k++) { const sp = put(fan, new THREE.Mesh(new THREE.BoxGeometry(.012, .016, .09), mat(0x55595f)), 0, .006, 0); sp.rotation.y = k * TAU / 5; sp.geometry.translate(0, 0, .055); }
  // tubular frame: two loops
  [-.32, .32].forEach(x => named(wire(body, [V(x, .02, -.22), V(x, .5, -.22), V(x, .5, .22), V(x, .02, .22)], .02, tube), 'الإطار المعدني'));
  [-.22, .22].forEach(z => named(put(body, cylX(.02, .64, tube, 10), 0, .02, z), 'الإطار المعدني'));
  return {
    update(dt, t) {
      body.position.set(.003 * Math.sin(t * 47), .002 * Math.abs(Math.sin(t * 31)), .002 * Math.sin(t * 53));
      fan.rotation.y += dt * 7;
      ndl.rotation.z = -.25 + .03 * Math.sin(t * 9);
    },
  };
}
function buildTurbines(g, s) {
  const m = unit(g, s);
  const white = mat(0xf4f5f6, { roughness: .45 });
  const bladeG = new THREE.CylinderGeometry(.005, .018, .22, 6); bladeG.translate(0, .11, 0);
  const rotors = [];
  [[-.33, .12, 1], [-.17, .04, .78], [-.05, -.04, .64], [.05, -.12, .53], [.15, -.2, .45]].forEach(([x, z, k], i) => {
    const tw = new THREE.Group(); put(m, tw, x, 0, z); tw.scale.setScalar(k); tw.rotation.y = -.35;
    named(put(tw, cyl(.01, .02, .55, white, 12), 0, .275, 0), 'برج العنفة');
    named(put(tw, new THREE.Mesh(new THREE.CapsuleGeometry(.018, .05, 4, 10), white), 0, .56, -.01), 'حجرة المولّد').rotation.x = PI / 2;
    const rot = named(new THREE.Group(), 'شفرات العنفة'); put(tw, rot, 0, .56, .035);
    put(rot, ball(.018, white, 12), 0, 0, 0);
    for (let b = 0; b < 3; b++) { const p = new THREE.Group(); p.rotation.z = b * TAU / 3; rot.add(p); const bl = new THREE.Mesh(bladeG, white); bl.scale.z = .35; p.add(bl); bl.rotation.y = .3; }
    rotors.push({ rot, w: 1.3 + .12 * i, a: i * .9 });
  });
  return { update(dt) { rotors.forEach(r => { r.rot.rotation.z -= r.w * dt; }); } };
}

/* ======================================================================== */
/* p25: magnetic flux, figures (1) far magnet and (2) near magnet           */
/* ======================================================================== */
function buildFlux(g, s, o) {
  const m = unit(g, s);
  const R = .075, Y = .092;
  const wood = mat(0xb9793d, { roughness: .75 }), woodEnd = mat(0xd9a56b, { roughness: .8 });
  named(put(m, cylX(R, o.core[1] - o.core[0], wood, 24), (o.core[0] + o.core[1]) / 2, Y, 0), 'أسطوانة خشبيّة');
  named(put(m, new THREE.Mesh(new THREE.CircleGeometry(R, 24), woodEnd), o.core[1] + .001, Y, 0), 'سطح الوشيعة').rotation.y = PI / 2;
  const blk = mat(0x1d1d1d, { roughness: .45 });
  named(put(m, helix(R + .01, o.coil[0], o.coil[1], 6, .006, blk), 0, Y, 0), 'حلقات الوشيعة');
  named(smoothWire(m, [V(o.coil[0], Y - R, R * .4), V(o.coil[0] - .01, .03, .09), V(o.coil[0] - .02, .006, .12)], .005, blk, 12), 'طرف الوشيعة');
  named(smoothWire(m, [V(o.coil[1], Y - R, R * .4), V(o.coil[1] + .01, .03, .09), V(o.coil[1] + .02, .006, .12)], .005, blk, 12), 'طرف الوشيعة');
  // magnet: N faces the coil (red N, blue S as in the drawing)
  const len = o.mag[1] - o.mag[0], k = len / 2;
  const mg = makeBarMagnet(2, .5); mg.rotation.y = PI; mg.scale.setScalar(k);
  put(m, mg, (o.mag[0] + o.mag[1]) / 2, Y, 0);
  named(put(m, rbox(len * .5, Y - .25 * k, .07, .01, mat(0xe9dfc8, { roughness: .8 })), (o.mag[0] + o.mag[1]) / 2, (Y - .25 * k) / 2, 0), 'حامل المغناطيس');
  // field lines from the N face: the ones that end inside the coil radius are the flux through it
  const xN = o.mag[0], navy = 0x2c3a8c;
  const lines = [], coneG = new THREE.ConeGeometry(.012, .035, 8);
  const inside = basic(navy, { opacity: .8 }), outside = basic(0x6c7fc4, { opacity: .45 }), headM = basic(navy, { opacity: .95 });
  const squash = Math.min(1, (Y - .012) / Math.max(...o.radii));
  const mk = (xEnd, rEnd, phi, through) => {
    const c = Math.cos(phi) * (through ? 1 : squash), sn = Math.sin(phi);
    const p = (x, r) => V(x, Y + r * c, r * sn);
    const curve = new THREE.QuadraticBezierCurve3(p(xN, 0), p((xN + xEnd) / 2, rEnd * .95), p(xEnd, rEnd));
    const nm = through ? 'خطوط الحقل المغناطيسي التي تجتاز الوشيعة (التدفّق المغناطيسي)' : 'خطوط الحقل المغناطيسي';
    m.add(named(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, .0035, 5, false), through ? inside : outside), nm));
    const h = named(new THREE.Mesh(coneG, headM), nm); m.add(h); lines.push({ curve, h, t: Math.random() });
  };
  mk(o.core[1], 0, 0, true);
  o.radii.forEach(r => { const through = r < R; [0, PI / 2, PI, 3 * PI / 2].forEach(phi => mk(through ? o.core[1] : o.core[1] - .04, r, phi + .3, through)); });
  const tan = V(), up = V(0, 1, 0);
  return {
    update(dt) {
      lines.forEach(l => {
        l.t = (l.t + dt * .35) % 1;
        l.h.position.copy(l.curve.getPointAt(l.t));
        tan.copy(l.curve.getTangentAt(l.t));
        l.h.quaternion.setFromUnitVectors(up, tan);
      });
    },
  };
}

/* ======================================================================== */
/* p25: Faraday experiment panels (coil + galvanometer + bar magnet)         */
/* ======================================================================== */
function buildFaraday(g, s, mode) {
  const m = unit(g, s);
  const ZC = -.2, YC = .085, X0 = -.44, X1 = .1, R = .07;
  const blk = mat(0x1d1d1d, { roughness: .45 }), cu = copperMat();
  named(put(m, helix(R, X0, X1, 9, .008, cu), 0, YC, ZC), 'وشيعة');
  [X0 + .06, X1 - .06].forEach(x => named(put(m, rbox(.03, YC - R + .02, .06, .008, mat(0xe9dfc8)), x, (YC - R + .02) / 2, ZC), 'حامل الوشيعة'));
  const mt = named(meter(.1), 'مقياس أمبير حسّاس (غلفاني) صفره في الوسط'); put(m, mt, -.17, .1, .2); mt.rotation.x = -.55;
  named(mt.userData.needle, 'إبرة المقياس');
  // loop: coil ends down to the page and round to the meter
  named(wire(m, [V(X0, YC, ZC + R), V(X0 - .03, .01, ZC + R), V(X0 - .03, .01, .2), V(-.27, .01, .2)], .006, blk), 'أسلاك توصيل');
  named(wire(m, [V(X1, YC, ZC + R), V(X1 + .03, .01, ZC + R), V(X1 + .03, .01, .2), V(-.07, .01, .2)], .006, blk), 'أسلاك توصيل');
  // bar magnet: S faces the coil, N to the right (as drawn)
  const mg = makeBarMagnet(2, .45); mg.scale.setScalar(.13); put(m, mg, .3, YC, ZC);
  const HL = .13;                                            // half length
  const near = X1 + HL - .03, far = .4;
  const xm = mode === 'recede' ? track([[.9, near, far], [.7, far, far], [2.6, far, near], [.8, near, near]])
    : mode === 'approach' ? track([[.9, far, near], [.7, near, near], [2.6, near, far], [.8, far, far]])
      : track([[1.1, far, near], [2.2, near, near], [1.1, near, far], [2.2, far, far]]);
  const phi = x => 1 / (1 + ((x - HL - X1) / .12) ** 2);
  const nd = { a: 0, w: 0 };
  const vA = named(put(m, arrow(0x333333, .1, .18), .3, .02, ZC + .12), 'جهة حركة المغناطيس');
  return {
    update(dt, t) {
      const x = xm(t), rate = (phi(x) - phi(xm(t - .02))) / .02;   // dPhi/dt > 0 when approaching
      mg.position.x = x;
      const ang = springTo(nd, clamp(-rate / 2.7, -1, 1) * .8, Math.min(dt, .05));   // S approaching: needle left
      mt.userData.needle.rotation.z = -ang;
      const v = (x - xm(t - .02)) / .02;
      vA.visible = Math.abs(v) > .05; aim(vA, v > 0 ? '+x' : '-x'); vA.position.x = x - Math.sign(v) * .05;
    },
  };
}

/* ======================================================================== */
/* p26: Lenz: hanging coil, bar magnet moving in and out                     */
/* ======================================================================== */
function buildLenzHanging(g, s) {
  const m = unit(g, s);
  const frameM = mat(0x2a2c30, { roughness: .45, metalness: .3 }), cu = copperMat(), thread = mat(0x3a3a3a);
  const PX = -.29, PY = .56, CY = .19, CR = .12;
  // stand: base, post behind, top bar along z (the drawing's top bar)
  const stand = named(new THREE.Group(), 'حامل التعليق'); m.add(stand);
  put(stand, rbox(.26, .025, .2, .01, frameM), PX, .012, -.3);
  put(stand, cyl(.012, .014, PY, frameM, 10), PX, PY / 2, -.3);
  put(stand, cylZ(.012, .36, frameM, 10), PX, PY, -.12);
  // pendulum: threads + coil
  const pend = new THREE.Group(); put(m, pend, PX, PY, 0);
  named(put(pend, helix(CR, -.16, .16, 6, .008, cu), 0, CY - PY, 0), 'وشيعة');
  named(wire(pend, [V(-.15, CY - PY + CR, 0), V(0, 0, 0), V(.15, CY - PY + CR, 0)], .003, thread), 'خيط تعليق');
  named(put(pend, ball(.012, frameM), 0, 0, 0), 'خيط تعليق');
  // magnet: blue N facing the coil, red S (colours of the book's drawing)
  const mg = named(barMagnet(.24, .07, 0x4a54a8, 0xc9302b), 'مغناطيس مستقيم'); mg.rotation.y = PI; put(m, mg, .3, CY, 0);
  const lines = named(new THREE.Group(), 'خطوط الحقل المغناطيسي'); mg.add(lines); lines.position.x = .125;
  const lm = basic(0x222222, { opacity: .55 }), cg = new THREE.ConeGeometry(.012, .03, 8), hm = basic(0x222222, { opacity: .85 });
  const fl = [];
  [[0, 0], [.07, 0], [.07, PI], [.12, PI / 2], [.12, -PI / 2]].forEach(([r, a]) => {
    // in magnet-local coords the N face is at +x (rotated by PI so it faces the coil)
    const p = (x, rr) => V(x, rr * Math.cos(a), rr * Math.sin(a));
    const c = new THREE.QuadraticBezierCurve3(p(0, 0), p(.08, r * .8), p(.175, r));
    lines.add(new THREE.Mesh(new THREE.TubeGeometry(c, 16, .003, 5, false), lm));
    const h = new THREE.Mesh(cg, hm); lines.add(h); fl.push({ c, h, t: Math.random() });
  });
  const vA = named(put(m, arrow(0x5d6066, .12, .25), .3, CY + .09, 0), 'جهة حركة المغناطيس');
  const st = { th: 0, w: 0 }, tan = V(), up = V(0, 1, 0);
  const X0 = .3, A = .14, W = TAU / 4.5;
  return {
    update(dt, t) {
      const x = X0 + A * Math.sin(W * t), v = A * W * Math.cos(W * t);
      mg.position.x = x;
      // line length shrinks as the magnet gets close to the coil
      lines.scale.x = clamp(((x - .12) - (PX + .16) - .02) / .175, .2, 1.4);
      // Lenz: approaching (v < 0) pushes the coil away (-x); receding pulls it along (+x)
      const prox = 1 / (1 + ((x - .12 - (PX + .16)) / .2) ** 2);
      const h = Math.min(dt, .05) / 2;
      for (let i = 0; i < 2; i++) { st.w += (-9 * st.th - 1.6 * st.w + 10 * v * prox) * h; st.th += st.w * h; }
      pend.rotation.z = st.th;
      vA.visible = Math.abs(v) > .03; aim(vA, v > 0 ? '+x' : '-x'); vA.position.x = x - Math.sign(v) * .06; vA.setLen(.06 + .4 * Math.abs(v));
      fl.forEach(l => { l.t = (l.t + dt * .4) % 1; l.h.position.copy(l.c.getPointAt(l.t)); tan.copy(l.c.getTangentAt(l.t)); l.h.quaternion.setFromUnitVectors(up, tan); });
    },
  };
}

/* ======================================================================== */
/* p27: four coils: approaching / receding N and S, induced near-face pole   */
/* ======================================================================== */
function buildLenzFour(g, s, pole, dir) {
  const m = unit(g, s);
  const R = .1, Y = .124, XC0 = -.37, XC1 = -.07;
  const iron = mat(0x9aa0a6, { metalness: .7, roughness: .3 }), blk = mat(0x1a1a1a, { roughness: .45 });
  named(put(m, cylX(R, XC1 - XC0, iron, 26), (XC0 + XC1) / 2, Y, 0), 'الوشيعة');
  named(put(m, new THREE.Mesh(new THREE.CircleGeometry(R, 26), mat(0xd9dde1, { metalness: .4, roughness: .4 })), XC1 + .001, Y, 0), 'وجه الوشيعة المقابل للمغناطيس').rotation.y = PI / 2;
  named(put(m, helix(R + .012, XC0 + .04, XC1 - .04, 5, .008, blk), 0, Y, 0), 'حلقات الوشيعة');
  // loop with a small meter in front of the coil, like the drawing
  named(wire(m, [V(XC0 + .04, Y - R, .02), V(XC0 + .04, .01, .12), V(-.3, .01, .2)], .006, blk), 'أسلاك توصيل');
  named(wire(m, [V(XC1 - .04, Y - R, .02), V(XC1 - .04, .01, .12), V(-.15, .01, .2)], .006, blk), 'أسلاك توصيل');
  const ring = named(put(m, new THREE.Mesh(new THREE.TorusGeometry(.05, .012, 8, 24), blk), -.225, .066, .2), 'مقياس أمبير'); ring.rotation.x = -.5;
  put(ring, new THREE.Mesh(new THREE.CircleGeometry(.045, 20), mat(0xf6f1e4)), 0, 0, 0);
  // induced current arrow on the front of the coil (red), induced pole badge on the near face
  const iA = named(put(m, arrow(0xd8352a, .08, .3), (XC0 + XC1) / 2 - .05, Y, R + .03), 'جهة التيّار الكهربائي المتحرّض');
  const iFade = fadeMats(iA);
  const badge = poleBadge('N'), badgeS = poleBadge('S');
  [badge, badgeS].forEach(b => { b.scale.setScalar(.11); put(m, b, XC1 + .04, Y + .16, 0); });
  // magnet: facing pole toward the coil; a cream pole label as in the drawing
  const mg = named(new THREE.Group(), 'مغناطيس مستقيم'); put(m, mg, .25, Y, 0);
  const face = pole === 'N' ? COL.north : COL.south, back = pole === 'N' ? COL.south : COL.north;
  const poleName = p => p === 'N' ? 'القطب الشماليّ للمغناطيس' : 'القطب الجنوبيّ للمغناطيس';
  named(put(mg, rbox(.1, .11, .11, .016, mat(face, { roughness: .4 })), -.05, 0, 0), poleName(pole));
  named(put(mg, rbox(.1, .11, .11, .016, mat(back, { roughness: .4 })), .05, 0, 0), poleName(pole === 'N' ? 'S' : 'N'));
  put(mg, label(pole, .09, '#fff'), -.05, .07, 0);
  const stand = named(put(m, rbox(.2, Y - .055, .08, .01, mat(0xe9dfc8, { roughness: .8 })), .25, (Y - .055) / 2, 0), 'حامل المغناطيس');
  // field lines attached to the magnet; N: out of the face toward the coil, S: into the face
  const lm = basic(0x4f56a8, { opacity: .6 }), hm = basic(0x3d4496, { opacity: .95 }), cg = new THREE.ConeGeometry(.013, .035, 8);
  const fl = [];
  [[0, 0], [.07, 0], [.07, PI], [.07, PI / 2], [.07, -PI / 2]].forEach(([r, a]) => {
    const p = (x, rr) => V(x, rr * Math.cos(a), rr * Math.sin(a));
    const c = new THREE.QuadraticBezierCurve3(p(-.1, 0), p(-.18, r * .7), p(-.27, r));
    mg.add(named(new THREE.Mesh(new THREE.TubeGeometry(c, 14, .0035, 5, false), lm), 'خطوط الحقل المغناطيسي'));
    const h = named(new THREE.Mesh(cg, hm), 'خطوط الحقل المغناطيسي'); mg.add(h); fl.push({ c, h, t: Math.random() });
  });
  const lineSign = pole === 'N' ? 1 : -1;
  const vA = named(put(m, arrow(0x4a4a4a, .1, .2), .25, .026, .12), 'V: جهة حركة المغناطيس (تقريب / تبعيد)');
  const near = XC1 + .14, far = .42;
  const xm = dir === 'approach' ? track([[1.1, far, near], [.7, near, near], [3.4, near, far], [.6, far, far]])
    : track([[1.1, near, far], [.7, far, far], [3.4, far, near], [.6, near, near]]);
  const phi = x => 1 / (1 + ((x - .1 - XC1) / .1) ** 2);
  const tan = V(), up = V(0, 1, 0);
  return {
    update(dt, t) {
      const x = xm(t), rate = (phi(x) - phi(xm(t - .02))) / .02;
      mg.position.x = x; stand.position.x = x;
      const op = clamp((Math.abs(rate) - 1.0) / .7, 0, 1);
      // Lenz: approaching -> near face has the same pole as the magnet's face (repels); receding -> opposite (attracts)
      const nearN = rate > 0 ? pole === 'N' : pole !== 'N';
      badge.visible = nearN && op > .02; badgeS.visible = !nearN && op > .02;
      badge.material.opacity = badgeS.material.opacity = op;
      // near face N <=> current goes down on the front (+z) side of a coil whose axis is +x
      aim(iA, nearN ? '-y' : '+y'); iA.position.y = nearN ? Y + .065 : Y - .065; iFade(op); iA.visible = op > .02;
      const v = (x - xm(t - .02)) / .02;
      vA.visible = Math.abs(v) > .05; aim(vA, v > 0 ? '+x' : '-x'); vA.position.x = x - Math.sign(v) * .05;
      fl.forEach(l => {
        l.t = (l.t + dt * .35) % 1; const u = lineSign > 0 ? l.t : 1 - l.t;
        l.h.position.copy(l.c.getPointAt(u)); tan.copy(l.c.getTangentAt(u)).multiplyScalar(lineSign); l.h.quaternion.setFromUnitVectors(up, tan);
      });
    },
  };
}

/* ======================================================================== */
/* p28: generator: blue S block, red N block, rotating loop with slip rings  */
/* ======================================================================== */
function buildGenerator(g, s) {
  const m = unit(g, s);
  const L = new THREE.Group(); m.add(L); L.rotation.y = -PI / 4;   // N front-right, S back-left, slip rings front-left (as drawn)
  const AY = .17, steel = mat(0xc4c9ce, { metalness: .85, roughness: .28 });
  named(put(L, rbox(.22, .27, .26, .03, mat(0x1593c4, { roughness: .45 })), -.3, .135, 0), 'قطب جنوبي');
  named(put(L, rbox(.22, .27, .26, .03, mat(0xc8202a, { roughness: .45 })), .3, .135, 0), 'قطب شمالي');
  put(L, label('S', .1, '#fff'), -.3, .32, 0);
  put(L, label('N', .1, '#fff'), .3, .32, 0);
  // field between the faces: N (+x) to S (-x)
  const fm = basic(COL.field, { opacity: .45 });
  [[-.07, -.08], [.07, -.08], [0, .02], [-.07, .1], [.07, .1]].forEach(([y, z]) => named(put(L, cylX(.003, .38, fm, 5), 0, AY + y, z), 'خطوط الحقل المغناطيسي'));
  // rotor
  const rot = new THREE.Group(); put(L, rot, 0, AY, 0);
  named(put(rot, cylZ(.01, .58, steel, 10), 0, 0, .1), 'محور الدوران');
  const r = .13, wm = mat(0xe8ebee, { metalness: .5, roughness: .3 });
  named(wire(rot, [V(-r, 0, .22), V(-r, 0, -.13), V(r, 0, -.13), V(r, 0, .22), V(r, 0, .27), V(.04, 0, .27)], .008, wm), 'ملف');
  named(wire(rot, [V(-r, 0, .22), V(-r, 0, .33), V(-.04, 0, .33)], .008, wm), 'ملف');
  named(put(rot, cylZ(.042, .03, steel, 22), 0, 0, .27), 'حلقة معدنيّة');
  named(put(rot, cylZ(.042, .03, steel, 22), 0, 0, .33), 'حلقة معدنيّة');
  const vel = [1, -1].map(k => { const a = named(put(rot, arrow(0x6cc070, .08, .25), k * r, 0, .06), 'جهة حركة الملف'); aim(a, k > 0 ? '+y' : '-y'); return a; });
  const cur = [1, -1].map(k => named(put(rot, arrow(0xd8352a, .1, .25), k * r, 0, -.06), 'جهة التيّار الكهربائي المتحرّض'));
  // brushes and leads (grey cables down to the page, as drawn)
  const dark = mat(0x55585d, { roughness: .45 });
  [.27, .33].forEach((z, i) => {
    named(put(L, rbox(.03, .04, .025, .006, dark), 0, AY - .062, z), 'مِسفرة (فحمة)');
    named(smoothWire(L, [V(0, AY - .08, z), V(.03 * (i ? 1 : -1), .07, z + .05), V(.06 * (i ? 1 : -1), .006, z + .16)], .006, mat(0x7a7d82), 20), 'أسلاك توصيل');
  });
  let ph = 0;
  return {
    update(dt) {
      ph += dt * 1.5; rot.rotation.z = ph;
      // emf on the side at +r: (v x B).z  with v = w r(-sin, cos), B = -x  ->  proportional to +cos(ph)
      const c = Math.cos(ph);
      cur.forEach((a, k) => {
        const sg = (k === 0 ? 1 : -1) * Math.sign(c);
        a.visible = Math.abs(c) > .15; aim(a, sg > 0 ? '+z' : '-z'); a.position.z = -.02 - sg * .05;
        a.scale.setScalar(.4 + .6 * Math.abs(c));
      });
    },
  };
}

/* ======================================================================== */
/* p32: jet engines and an electric motor (project photos)                   */
/* ======================================================================== */
function buildJets(g, s) {
  const m = unit(g, s);
  const shell = mat(0x3b3e44, { roughness: .4, metalness: .5, side: THREE.DoubleSide }), coreM = mat(0x55595f, { metalness: .6, roughness: .35 });
  const bladeM = mat(0x8a9096, { metalness: .8, roughness: .3 }), white = mat(0xf2f3f4, { roughness: .3 });
  const bladeG = new THREE.BoxGeometry(.012, .085, .004); bladeG.translate(0, .052, 0);
  const fans = [];
  [[-.16, .13, .16, 1], [.22, .11, -.16, .85]].forEach(([x, y, z, k]) => {
    const e = named(new THREE.Group(), 'محرّك نفّاث'); put(m, e, x, y, z); e.scale.setScalar(k); e.rotation.y = -.55;
    named(put(e, cyl(.11, .1, .26, shell, 30, true), 0, 0, 0), 'غلاف المحرّك').rotation.x = PI / 2;
    named(put(e, new THREE.Mesh(new THREE.TorusGeometry(.108, .012, 8, 30), shell), 0, 0, .13), 'غلاف المحرّك');
    put(e, cylZ(.085, .14, coreM, 24), 0, 0, -.18);
    named(put(e, cylZ(.055, .08, mat(0x2b2d31), 20), 0, 0, -.28), 'فتحة خروج الغازات');
    named(put(e, new THREE.Mesh(new THREE.TorusGeometry(.088, .007, 6, 26), mat(0xc0392b)), 0, 0, -.15), 'أسلاك وأنابيب المحرّك');
    named(put(e, new THREE.Mesh(new THREE.TorusGeometry(.088, .005, 6, 26), mat(0xd9b630)), 0, 0, -.2), 'أسلاك وأنابيب المحرّك');
    put(e, cylZ(.1, .02, mat(0x2a2c30), 26), 0, 0, -.02);
    const fan = named(new THREE.Group(), 'شفرات المروحة'); put(e, fan, 0, 0, .07);
    for (let b = 0; b < 14; b++) { const bl = new THREE.Mesh(bladeG, bladeM); bl.rotation.z = b * TAU / 14; bl.rotation.y = .5; fan.add(bl); }
    named(put(fan, ball(.03, white, 16), 0, 0, .01), 'مخروط المقدّمة').scale.set(1, 1, 1.5);
    const hs = y / k - .085; named(put(e, rbox(.04, hs, .05, .01, coreM), 0, -.085 - hs / 2, -.1), 'حامل المحرّك');
    fans.push(fan);
  });
  return { update(dt) { fans.forEach((f, i) => { f.rotation.z -= dt * (5 + i); }); } };
}
function buildElectricMotor(g, s) {
  const m = unit(g, s);
  const mot = new THREE.Group(); m.add(mot); mot.rotation.y = -.4;
  const al = mat(0xaeb3b8, { metalness: .85, roughness: .32 }), alD = mat(0x7f858b, { metalness: .8, roughness: .35 }), brass = mat(0xd2b46c, { metalness: 1, roughness: .28 });
  const AY = .2;
  named(put(mot, cylX(.15, .46, al, 30), .05, AY, 0), 'جسم المحرّك');
  for (let k = 0; k < 12; k++) { const a = k * TAU / 12; const f = named(put(mot, new THREE.Mesh(new THREE.BoxGeometry(.4, .012, .03), alD), .05, AY + Math.sin(a) * .155, Math.cos(a) * .155), 'زعانف التبريد'); f.rotation.x = -a; }
  named(put(mot, cylX(.16, .04, alD, 30), -.2, AY, 0), 'الغطاء الأمامي');
  named(put(mot, cylX(.15, .1, mat(0xd5d8db, { metalness: .7, roughness: .3 }), 30), .33, AY, 0), 'غطاء المروحة الخلفي');
  named(put(mot, rbox(.15, .1, .14, .02, al), 0, AY + .19, 0), 'علبة التوصيل الكهربائي');
  named(put(mot, rbox(.1, .04, .1, .015, alD), 0, AY + .26, 0), 'علبة التوصيل الكهربائي');
  [-.12, .22].forEach(x => named(put(mot, rbox(.08, .07, .32, .015, alD), x, .035, 0), 'قاعدة المحرّك'));
  const shaft = named(new THREE.Group(), 'محور المحرّك'); put(mot, shaft, -.22, AY, 0);
  put(shaft, cylX(.035, .2, brass, 18), -.1, 0, 0);
  put(shaft, new THREE.Mesh(new THREE.BoxGeometry(.1, .012, .02), mat(0x8a6d2e, { metalness: .8, roughness: .3 })), -.14, .033, 0);
  named(put(shaft, cylX(.07, .025, mat(0x2a2c30, { roughness: .45 }), 24), -.18, 0, 0), 'بكرة على المحور');
  named(put(shaft, new THREE.Mesh(new THREE.BoxGeometry(.03, .06, .014), mat(COL.north)), -.195, .03, 0), 'بكرة على المحور');
  return { update(dt) { shaft.rotation.x -= dt * 6; } };
}

/* ======================================================================== */
export default {
  18: [{
    u: .47, v: .63, w: .34, lab: 'motor', label: 'رافعة كهربائية',
    build: buildCrane,
  }],
  19: [{
    u: .312, v: .378, w: .37, lab: 'laplace', label: 'تجربة السكّتين',
    build: buildRails,
  }],
  20: [{
    u: .32, v: .772, w: .17, lab: 'motor', label: 'المروحة الكهربائية',
    build: buildFan,
  }],
  21: [{
    u: .27, v: .655, w: .27, lab: 'barlow', label: 'دولاب بارلو',
    build: buildBarlow,
  }],
  24: [{
    u: .257, v: .535, w: .2, lab: 'generator', label: 'مولّد كهربائي محمول',
    build: buildPortableGen,
  }, {
    u: .71, v: .54, w: .36, lab: 'generator', label: 'عنفات الرياح',
    build: buildTurbines,
  }],
  25: [{
    u: .3, v: .177, w: .4, lab: 'induction', label: 'تدفّق قليل: المغناطيس بعيد',
    build: (g, s) => buildFlux(g, s, { core: [-.46, -.05], coil: [-.37, -.2], mag: [.22, .5], radii: [.05, .13, .22] }),
  }, {
    u: .725, v: .177, w: .37, lab: 'induction', label: 'تدفّق أكبر: المغناطيس قريب',
    build: (g, s) => buildFlux(g, s, { core: [-.49, .04], coil: [-.35, -.15], mag: [.11, .49], radii: [.03, .06, .15] }),
  }, {
    u: .418, v: .789, w: .17, lab: 'induction', label: 'إبعاد المغناطيس',
    build: (g, s) => buildFaraday(g, s, 'recede'),
  }, {
    u: .6, v: .789, w: .17, lab: 'induction', label: 'تقريب المغناطيس',
    build: (g, s) => buildFaraday(g, s, 'approach'),
  }, {
    u: .79, v: .789, w: .18, lab: 'induction', label: 'تقريب ثم تثبيت: الإبرة تعود إلى الصفر',
    build: (g, s) => buildFaraday(g, s, 'still'),
  }],
  26: [{
    u: .475, v: .858, w: .42, lab: 'induction', label: 'قانون لنز: وشيعة معلّقة',
    build: buildLenzHanging,
  }],
  27: [{
    u: .3, v: .33, w: .2, lab: 'induction', label: 'تقريب القطب الشمالي',
    build: (g, s) => buildLenzFour(g, s, 'N', 'approach'),
  }, {
    u: .3, v: .425, w: .2, lab: 'induction', label: 'إبعاد القطب الشمالي',
    build: (g, s) => buildLenzFour(g, s, 'N', 'recede'),
  }, {
    u: .66, v: .33, w: .2, lab: 'induction', label: 'إبعاد القطب الجنوبي',
    build: (g, s) => buildLenzFour(g, s, 'S', 'recede'),
  }, {
    u: .655, v: .425, w: .2, lab: 'induction', label: 'تقريب القطب الجنوبي',
    build: (g, s) => buildLenzFour(g, s, 'S', 'approach'),
  }],
  28: [{
    u: .31, v: .29, w: .37, lab: 'generator', label: 'المولّد الكهربائي',
    build: buildGenerator,
  }],
  32: [{
    u: .22, v: .345, w: .24, lab: 'motor', label: 'محرّك نفّاث',
    build: buildJets,
  }, {
    u: .49, v: .35, w: .24, lab: 'motor', label: 'محرّك كهربائي',
    build: buildElectricMotor,
  }],
};
