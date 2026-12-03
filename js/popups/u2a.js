// Pop-up models for Unit 2, lessons 1-3 (pages 34-61): moment of a force (عزم القوّة), moment of a couple (عزم المزدوجة)
// and the equilibrium of a rigid body (توازن جسم صلب). See README.md in this folder for the contract.
// Every model is designed in "unit" space (origin on the page at the figure centre) inside a child group scaled by s.
// Conventions: upright figures stand in the x-y plane facing the reader (+z), so a counter-clockwise turn in the drawing
// is +rotation.z; figures that lie on the page use -z for "up" in the drawing, so counter-clockwise is +rotation.y.
import { THREE, RoundedBoxGeometry, V, mat, basic, makeArrow, textSprite, easeIO, named } from '../core.js';

const PI = Math.PI, TAU = Math.PI * 2, UPV = V(0, 1, 0);

/* ---------------- small builders ---------------- */
function unit(g, s) { const m = new THREE.Group(); m.scale.setScalar(s); g.add(m); return m; }
function put(parent, o, x = 0, y = 0, z = 0) { o.position.set(x, y, z); parent.add(o); return o; }
function rbox(w, h, d, r, material) {
  const rr = Math.max(.001, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001));
  return new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, rr), material);
}
function cyl(rt, rb, h, material, seg = 20) { return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material); }
function ball(r, material, seg = 16) { return new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg * 3 >> 2)), material); }
function cylX(r, len, material, seg = 20) { const m = cyl(r, r, len, material, seg); m.rotation.z = PI / 2; return m; }
function cylZ(r, len, material, seg = 20) { const m = cyl(r, r, len, material, seg); m.rotation.x = PI / 2; return m; }
function torus(R, r, material, arc = TAU, seg = 40) { return new THREE.Mesh(new THREE.TorusGeometry(R, r, 8, seg, arc), material); }
/** Cylinder from point a to point b. */
function tube(parent, a, b, r, material, seg = 10) {
  const d = b.clone().sub(a), L = d.length(); const c = cyl(r, r, L, material, seg);
  c.position.copy(a).addScaledVector(d, .5); c.quaternion.setFromUnitVectors(UPV, d.normalize()); parent.add(c); return c;
}
/** Text sprite; size = height in unit space. Wide strings get a wide canvas. */
function label(txt, size, color = '#1d2a4d') {
  const wide = txt.length > 2;
  const sp = textSprite(txt, { size: wide ? 66 : 84, color, w: wide ? 256 : 128 });
  sp.scale.set(size * (wide ? 2 : 1), size, 1); return sp;
}
/** Arrow of total length len from point `from` along `dir` (a makeArrow). */
function arr(parent, color, len, thick, from, dir) {
  const a = makeArrow(color, thick); a.userData.thick = thick; setArr(a, len);
  a.position.copy(from); a.quaternion.setFromUnitVectors(UPV, dir.clone().normalize()); parent.add(a); return a;
}
function setArr(a, len) { a.setLen(Math.max(.004, len - .28 * a.userData.thick)); }
const DM = new THREE.Object3D();
/** Dashed straight line from a to b (one instanced mesh). */
function dashes(parent, a, b, n, r, material) {
  const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(r, r, 1, 6), material, n);
  const d = b.clone().sub(a), L = d.length(); d.normalize(); const seg = L / n;
  for (let i = 0; i < n; i++) {
    DM.position.copy(a).addScaledVector(d, seg * (i + .5)); DM.quaternion.setFromUnitVectors(UPV, d); DM.scale.set(1, seg * .55, 1);
    DM.updateMatrix(); im.setMatrixAt(i, DM.matrix);
  }
  parent.add(im); return im;
}
/** n bars from radius r0 to r1 in the x-y plane (wheel spokes). */
function radial(parent, n, r0, r1, thick, material, z = 0, a0 = 0) {
  const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(thick, thick, 1, 5), material, n);
  for (let i = 0; i < n; i++) {
    const a = a0 + i * TAU / n;
    DM.position.set((r0 + r1) / 2 * Math.cos(a), (r0 + r1) / 2 * Math.sin(a), z); DM.rotation.set(0, 0, a - PI / 2); DM.scale.set(1, r1 - r0, 1);
    DM.updateMatrix(); im.setMatrixAt(i, DM.matrix);
  }
  parent.add(im); return im;
}
/** Curved arrow in the x-y plane from angle a0 to a1 (head at a1). */
function arcArrow(parent, R, a0, a1, tb, material) {
  const g = new THREE.Group(); const sw = a1 - a0;
  const t = put(g, torus(R, tb, material, Math.abs(sw), 28)); t.rotation.z = Math.min(a0, a1);
  const head = put(g, new THREE.Mesh(new THREE.ConeGeometry(tb * 3, tb * 8, 12), material), R * Math.cos(a1), R * Math.sin(a1), 0);
  head.rotation.z = a1 + (sw > 0 ? 0 : PI);
  parent.add(g); return g;
}
/** Window/door frame of 4 bars centred at (x, y, z). */
function frame(parent, w, h, t, d, material, x = 0, y = 0, z = 0) {
  put(parent, rbox(w, t, d, t * .3, material), x, y + h / 2 - t / 2, z);
  put(parent, rbox(w, t, d, t * .3, material), x, y - h / 2 + t / 2, z);
  put(parent, rbox(t, h, d, t * .3, material), x - w / 2 + t / 2, y, z);
  put(parent, rbox(t, h, d, t * .3, material), x + w / 2 - t / 2, y, z);
}
/** Integrate a 1-dof motion: st = { a, w }, acc(a, w) -> angular acceleration. */
function step(st, dt, acc) { const n = 6, h = Math.min(dt, .05) / n; for (let i = 0; i < n; i++) { st.w += acc(st.a, st.w) * h; st.a += st.w * h; } }
const ph = (t, T) => ((t % T) + T) % T;
const RED = 0xd8352a, GREEN = 0x3e9b3c, BLACK = 0x1f2326, NAVY = 0x1d2a4d;
const metalM = () => mat(0xa9b0b6, { metalness: .75, roughness: .32 });
const blackM = () => mat(0x22262a, { roughness: .5 });

/* ======================================================================== */
/* p34: unit cover, the tightrope walker                                     */
/* ======================================================================== */
function buildWalker(g, s) {
  const m = unit(g, s);
  const rock = mat(0x8a4f2c, { roughness: .95 }), rock2 = mat(0xa8673a, { roughness: .95 }), sil = mat(0x2b2421, { roughness: .7 });
  named(put(m, rbox(.16, .26, .2, .04, rock), -.5, .13, 0), 'الجرف الصّخري');
  named(put(m, rbox(.12, .2, .16, .04, rock2), -.43, .1, .08), 'الجرف الصّخري');
  named(put(m, rbox(.14, .34, .2, .04, rock), .5, .17, 0), 'الجرف الصّخري');
  const y0 = .26, y1 = .33;
  named(tube(m, V(-.48, y0, 0), V(.48, y1, 0), .005, mat(0x3a2e26)), 'الحبل المشدود');
  const yr = (x) => y0 + (y1 - y0) * (x + .48) / .96;
  const man = named(new THREE.Group(), 'لاعب السّيرك'); put(m, man, 0, yr(0), 0);
  tube(man, V(-.012, 0, 0), V(-.004, .08, 0), .008, sil); tube(man, V(.014, 0, 0), V(.004, .08, 0), .008, sil);
  put(man, new THREE.Mesh(new THREE.CapsuleGeometry(.018, .06, 4, 10), sil), 0, .12, 0);
  put(man, ball(.016, sil, 12), 0, .175, 0);
  const arms = new THREE.Group(); put(man, arms, 0, .145, 0);
  tube(arms, V(-.09, -.02, 0), V(.09, .02, 0), .006, sil);
  return {
    update(dt, t) {
      man.rotation.z = .07 * Math.sin(t * 1.3) + .03 * Math.sin(t * 2.9);  // he leans and corrects
      arms.rotation.z = -1.6 * man.rotation.z;                              // arms move against the lean
    },
  };
}

/* ======================================================================== */
/* p36: the water wheels (norias) of Hama turning slowly                     */
/* ======================================================================== */
function noria(R, wood, dark) {
  const w = new THREE.Group();
  [-.028, .028].forEach(z => put(w, torus(R, .007, wood, TAU, 48), 0, 0, z));
  put(w, torus(R * .55, .005, wood, TAU, 32), 0, 0, 0);
  radial(w, 16, 0, R, .005, wood, .028); radial(w, 16, 0, R, .005, wood, -.028, PI / 16);
  const pad = new THREE.InstancedMesh(new THREE.BoxGeometry(.05, .01, .075), dark, 32);
  for (let i = 0; i < 32; i++) {
    const a = i * TAU / 32; DM.position.set((R + .01) * Math.cos(a), (R + .01) * Math.sin(a), 0); DM.rotation.set(0, 0, a); DM.scale.set(1, 1, 1);
    DM.updateMatrix(); pad.setMatrixAt(i, DM.matrix);
  }
  w.add(pad);
  put(w, cylZ(.026, .1, dark, 14));
  return w;
}
function buildNorias(g, s) {
  const m = unit(g, s);
  const stone = mat(0xbcae94, { roughness: .92 }), stoneD = mat(0x6e6456, { roughness: .9 }), wood = mat(0x5b3e2b, { roughness: .85 }), dark = mat(0x3f2b1e, { roughness: .85 });
  named(put(m, rbox(1, .012, .4, .005, mat(0x6f8a86, { roughness: .2, metalness: .1 })), 0, .006, .05), 'الماء');
  const aq = named(new THREE.Group(), 'القناطر الحجريّة'); m.add(aq);
  put(aq, rbox(.34, .42, .1, .01, stone), .32, .21, -.17);
  [.19, .27, .35, .43].forEach(x => put(aq, rbox(.05, .17, .012, .004, stoneD), x, .12, -.116));
  named(put(m, rbox(.09, .3, .1, .01, stone), -.42, .15, .13), 'دعامة حجريّة');
  const wheels = [];
  [[-.14, .26, .06, .22, .55], [.1, .29, -.1, .24, .5]].forEach(([x, y, z, R, yaw]) => {
    const holder = new THREE.Group(); put(m, holder, x, y, z); holder.rotation.y = yaw;
    [-.08, .08].forEach(dz => named(put(holder, rbox(.06, y, .05, .01, stone), 0, -y / 2, dz), 'دعامة حجريّة'));
    const w = named(noria(R, wood, dark), 'النّاعورة'); holder.add(w); wheels.push(w);
  });
  return {
    update(dt) { wheels[0].rotation.z -= dt * .22; wheels[1].rotation.z -= dt * .19; },
  };
}

/* ======================================================================== */
/* p37: window A slides (translation), window B turns about its axis Δ       */
/* ======================================================================== */
function buildWindowSlide(g, s) {
  const m = unit(g, s);
  const white = mat(0xf4f4f2, { roughness: .45 }), glass = mat(0xa9b4bd, { roughness: .1, metalness: .2, transparent: true, opacity: .55 });
  named(put(m, rbox(1.08, 1.02, .03, .02, mat(0xf3c27a, { roughness: .9 })), 0, .51, -.05), 'الجدار');
  named(put(m, rbox(.92, .86, .01, .004, mat(0xd2a35f, { roughness: .9 })), 0, .5, -.033), 'فتحة النّافذة');
  const fr = named(new THREE.Group(), 'إطار النّافذة'); m.add(fr);
  frame(fr, 1, .96, .05, .05, white, 0, .5, 0);
  const sash = (x, z) => {
    const sg = named(new THREE.Group(), 'درفة النّافذة المنزلقة'); put(m, sg, x, .5, z);
    frame(sg, .34, .86, .03, .025, white); put(sg, new THREE.Mesh(new THREE.PlaneGeometry(.29, .81), glass));
    return sg;
  };
  sash(-.29, -.01);
  const mv = sash(-.0, .016);
  return { update(dt, t) { const u = ph(t, 6); mv.position.x = u < 2.5 ? .3 * easeIO(u / 2.5) : u < 3.5 ? .3 : u < 6 ? .3 * (1 - easeIO((u - 3.5) / 2.5)) : 0; } };
}
function paneSash(parent, w, h, cols, rows, white, glass) {
  frame(parent, w, h, .035, .03, white);
  put(parent, new THREE.Mesh(new THREE.PlaneGeometry(w - .05, h - .05), glass));
  for (let i = 1; i < cols; i++) put(parent, rbox(.014, h - .05, .02, .004, white), -w / 2 + w * i / cols, 0, 0);
  for (let j = 1; j < rows; j++) put(parent, rbox(w - .05, .014, .02, .004, white), 0, -h / 2 + h * j / rows, 0);
}
function buildWindowHinge(g, s) {
  const m = unit(g, s);
  const white = mat(0xf1f3ee, { roughness: .45 }), glass = mat(0xf3d9c8, { roughness: .15, transparent: true, opacity: .55 });
  named(put(m, rbox(1.04, 1.0, .03, .02, mat(0xf3c27a, { roughness: .9 })), -.02, .5, -.05), 'الجدار');
  const fr = named(new THREE.Group(), 'إطار النّافذة'); m.add(fr);
  frame(fr, .92, .92, .045, .05, white, -.04, .5, 0);
  const left = named(new THREE.Group(), 'النّافذة'); put(m, left, -.255, .5, 0);
  paneSash(left, .4, .82, 2, 4, white, glass);
  const hinge = new THREE.Group(); put(m, hinge, .4, .5, .0);
  const sashG = named(new THREE.Group(), 'درفة النّافذة'); put(hinge, sashG, -.2, 0, 0);
  paneSash(sashG, .4, .82, 2, 4, white, glass);
  [-.3, .3].forEach(y => named(put(m, cyl(.012, .012, .07, mat(0xc9a14a, { metalness: .8, roughness: .3 }), 10), .405, .5 + y, .005), 'مفصل النّافذة'));
  named(put(m, cyl(.007, .007, 1.12, mat(RED, { roughness: .4 }), 8), .415, .52, .01), 'محور الدّوران Δ');
  put(m, label('Δ', .09), .46, 1.06, .01);
  return { update(dt, t) { hinge.rotation.y = .6 + .55 * Math.sin(t * .8); } }; // +y turns the free edge towards the reader
}

/* ======================================================================== */
/* p38: axes of rotation (Earth, wheel, wrench) and the pulley experiment    */
/* ======================================================================== */
function buildEarth(g, s) {
  const m = unit(g, s);
  const R = .34;
  named(put(m, cyl(.13, .16, .04, mat(0x6b5a47, { roughness: .6 }), 24), 0, .02, 0), 'حامل');
  const tilt = new THREE.Group(); put(m, tilt, 0, .5, 0); tilt.rotation.z = -.42;   // North Pole leans to the right as drawn
  named(put(tilt, cyl(.008, .008, R * 2.5, mat(0x555b60, { metalness: .6, roughness: .35 }), 8)), 'محور الدّوران');
  tube(m, V(0, .04, 0), V(Math.sin(.42) * -R * 1.2, .5 - Math.cos(.42) * R * 1.2, 0), .01, mat(0x6b5a47, { roughness: .6 }));
  const globe = named(new THREE.Group(), 'الأرض'); tilt.add(globe);
  globe.add(ball(R, mat(0x3d8ed6, { roughness: .55 }), 32));
  const land = mat(0x8cc54a, { roughness: .7 });
  [[0, 1.1, .45, .9], [1.2, .9, .35, 1.1], [2.5, .7, .55, .6], [3.6, 1.2, .8, .7], [4.9, .5, .6, .8], [5.6, 1.0, 1.0, .5]].forEach(([p0, pl, t0, tl]) =>
    globe.add(new THREE.Mesh(new THREE.SphereGeometry(R * 1.006, 10, 8, p0, pl, t0 + .2, tl), land)));
  const red = mat(RED, { roughness: .4 });
  const ring = new THREE.Group(); tilt.add(ring); ring.rotation.x = -PI / 2;
  arcArrow(ring, R * 1.25, PI * .15, PI * 1.6, .008, red);
  const np = arcArrow(tilt, .06, 0, PI * 1.4, .006, red); np.position.y = R + .07; np.rotation.x = -PI / 2;
  const sp = arcArrow(tilt, .06, 0, PI * 1.4, .006, red); sp.position.y = -R - .07; sp.rotation.x = -PI / 2;
  return { update(dt) { globe.rotation.y += dt * .6; } };   // west to east: counter-clockwise seen from above the North Pole
}
function bikeWheel(R, spokes = 32) {
  const w = new THREE.Group();
  named(put(w, torus(R, R * .07, mat(0x2a2c2f, { roughness: .8 }), TAU, 48)), 'الإطار المطّاطي');
  named(put(w, torus(R * .93, R * .025, mat(0xbfc5ca, { metalness: .8, roughness: .3 }), TAU, 48)), 'الطّوق');
  named(radial(w, spokes, R * .06, R * .93, R * .006, mat(0x8d9399, { metalness: .7, roughness: .35 })), 'الأسلاك');
  named(put(w, cylZ(R * .07, R * .18, mat(0xc6ccd1, { metalness: .8, roughness: .3 }), 16)), 'المحور');
  return w;
}
function buildWheel(g, s) {
  const m = unit(g, s);
  named(put(m, rbox(.12, .5, .05, .015, mat(0x6d747a, { metalness: .4, roughness: .45 })), 0, .25, -.07), 'حامل');
  named(put(m, cylZ(.02, .16, mat(0x9aa1a7, { metalness: .8, roughness: .3 }), 12), 0, .52, -.02), 'محور الدّوران');
  const w = bikeWheel(.45); put(m, w, 0, .52, 0);
  return { update(dt) { w.rotation.z -= dt * 1.4; } };
}
function buildWrench(g, s) {
  const m = unit(g, s);
  const steel = metalM(), nutM = mat(0x6e757b, { metalness: .7, roughness: .35 });
  const NX = .37, NZ = -.12;
  named(put(m, cyl(.04, .04, .36, nutM, 12), NX, .18, NZ), 'البرغي');
  const nuts = named(new THREE.Group(), 'العزقة'); put(m, nuts, NX, 0, NZ);
  put(nuts, cyl(.1, .1, .07, nutM, 6), 0, .06, 0); put(nuts, cyl(.1, .1, .07, nutM, 6), 0, .24, 0);
  const wr = named(new THREE.Group(), 'المفتاح'); put(m, wr, NX, .15, NZ); m.add(wr);
  put(wr, rbox(.66, .035, .07, .015, steel), -.45, 0, 0);
  put(wr, rbox(.58, .038, .025, .01, mat(0xd8dde1, { metalness: .5, roughness: .3 })), -.47, .004, 0);
  [-.11, .11].forEach(z => put(wr, rbox(.16, .04, .05, .015, steel), -.02, 0, z));
  put(wr, rbox(.06, .04, .27, .015, steel), -.12, 0, 0);
  const tip = V(-.76, 0, 0);
  const F = named(arr(wr, BLACK, .26, .22, tip, V(0, 0, 1)), 'F: القوّة');
  const fl = put(wr, label('F', .07), -.7, .06, .2);
  return {
    update(dt, t) {
      const u = ph(t, 5);
      if (u < 2.6) { wr.rotation.y = .7 * easeIO(u / 2.6); F.visible = fl.visible = true; }   // F along +z at the free end: torque +y
      else { wr.rotation.y = .7 * (1 - easeIO(Math.min(1, (u - 2.6) / 2))); F.visible = fl.visible = false; }
      nuts.rotation.y = wr.rotation.y;
    },
  };
}
function buildPulley(g, s) {
  const m = unit(g, s);
  const dark = mat(0x2f3236, { roughness: .45 }), yel = mat(0xe3b43a, { roughness: .4, metalness: .3 });
  named(put(m, rbox(1, .06, .14, .02, dark), 0, 1.0, 0), 'السّقف');
  [-.47, .47].forEach(x => named(put(m, cyl(.015, .015, 1, mat(0x7b8186, { metalness: .5 }), 8), x, .5, -.04), 'حامل'));
  named(put(m, rbox(.03, .1, .02, .008, yel), 0, .93, .0), 'حامل البكرة');
  const pul = named(new THREE.Group(), 'البكرة'); put(m, pul, 0, .86, 0);
  put(pul, cylZ(.07, .03, mat(0x5b6066, { metalness: .6, roughness: .35 }), 28));
  put(pul, cylZ(.04, .034, mat(0xb9bec3, { metalness: .7, roughness: .3 }), 20));
  put(pul, rbox(.012, .1, .036, .004, mat(0x9aa0a6)), 0, 0, 0);
  const R = .06, X = -R;
  const thread = named(put(m, cyl(.003, .003, 1, mat(0x333333), 6), X, .6, 0), 'خيط مهمل الكتلة');
  const load = named(new THREE.Group(), 'الثّقل m₁'); m.add(load);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.06, .1, .09, 4), mat(0x8a8f94, { metalness: .4, roughness: .45 })); body.rotation.y = PI / 4; put(load, body, 0, -.045, 0);
  put(load, label('m₁', .06, '#222'), 0, -.045, .09);
  const T = named(arr(load, RED, .14, .2, V(0, .005, 0), UPV), 'T₁: توتّر الخيط');
  put(load, label('T₁', .06, '#c0392b'), -.06, .1, .02);
  const W = named(arr(load, 0x1f9a8f, .14, .2, V(0, -.09, 0), V(0, -1, 0)), 'W₁: ثقل الجسم');
  put(load, label('W₁', .06, '#1f9a8f'), -.06, -.18, .02);
  const yTop = .6, drop = .35;
  return {
    update(dt, t) {
      const u = ph(t, 6); let y;
      if (u < 2.4) y = yTop - drop * (u / 2.4) ** 2;                 // released: falls with constant acceleration
      else if (u < 3.2) y = yTop - drop;
      else y = yTop - drop + drop * easeIO(Math.min(1, (u - 3.2) / 2.4));
      load.position.set(X, y, 0);
      const L = .86 - y; thread.scale.y = L; thread.position.y = y + L / 2;
      pul.rotation.z = (yTop - y) / R;                               // left side moves down: counter-clockwise
      T.visible = W.visible = u < 3.2;
    },
  };
}

/* ======================================================================== */
/* p39: the door experiment and the sign convention                          */
/* ======================================================================== */
function buildDoorPush(g, s, far) {
  const m = unit(g, s);
  const brown = mat(0xb4532c, { roughness: .6 }), panel = mat(0xc96a3e, { roughness: .6 }), metal = metalM(), pink = mat(0xe39a85, { roughness: .5 }), blk = mat(0x1d1d1d);
  const HX = -.4;
  const ax = named(new THREE.Group(), 'محور الدّوران'); put(m, ax, HX, 0, 0);
  put(ax, cyl(.016, .016, .92, metal, 10), 0, .48, 0);
  [.3, .66].forEach(y => put(ax, cyl(.02, .02, .12, pink, 10), 0, y, 0));
  const door = named(new THREE.Group(), 'الباب'); put(m, door, HX, 0, 0); door.rotation.y = .5;
  put(door, rbox(.55, .86, .04, .01, brown), .3, .48, 0);
  put(door, rbox(.42, .7, .012, .006, panel), .3, .48, .022);
  const px = far ? .38 : .13, P = V(px, .46, .035);
  named(put(door, ball(.014, blk, 10), P.x, P.y, P.z), far ? 'النّقطة a' : 'النّقطة b');
  named(dashes(door, V(0, .43, .035), P, 6, .005, blk), far ? 'd₂: ذراع القوّة' : 'd₁: ذراع القوّة');
  put(door, label(far ? 'd₂' : 'd₁', .07), px / 2, .53, .05);
  put(door, label(far ? 'a' : 'b', .07), px, .38, .06);
  const F = named(arr(door, BLACK, .34, .22, P, V(0, 0, 1)), 'F: القوّة');
  const fl = put(door, label('F', .08), px, .55, .3);
  return {
    update(dt, t) {
      const u = ph(t, 4.6); let d;
      if (u < 2.4) d = Math.min(1.1, .5 * px * 1.05 * u * u); else { const dm = Math.min(1.1, .5 * px * 1.05 * 5.76); d = dm * (1 - easeIO(Math.min(1, (u - 2.4) / 2))); }
      door.rotation.y = .5 - d; F.visible = fl.visible = u < 2.4;    // same F: the far point turns the door more
    },
  };
}
function buildSignDisc(g, s, side) {   // side -1: force on the left (positive), +1: on the right (negative)
  const m = unit(g, s);
  const C = V(0, .58, 0);
  named(put(m, rbox(.05, .58, .04, .012, mat(0x8a9096, { metalness: .4 })), 0, .29, -.05), 'حامل');
  const disc = named(new THREE.Group(), 'الجسم (قرص)'); put(m, disc, C.x, C.y, 0);
  put(disc, cylZ(.5, .02, mat(0xfbf3d6, { roughness: .7 }), 48));
  put(disc, torus(.5, .018, mat(0x1b1b1b, { roughness: .5 }), TAU, 56));
  put(disc, ball(.025, mat(0x8a6a3a), 10), .34, .2, .015);
  named(put(m, ball(.02, mat(0x1b1b1b), 10), 0, C.y, .03), 'O: محور الدّوران');
  put(m, label('O', .09), .06, C.y - .08, .04);
  named(dashes(m, V(0, C.y, .03), V(side * .5, C.y, .03), 6, .009, mat(0x1b1b1b)), 'ذراع القوّة');
  const F = named(arr(m, GREEN, .45, .26, V(side * .5, C.y, .03), V(0, -1, 0)), 'F: القوّة');
  const fl = put(m, label('F', .1, '#2f8a2f'), side * .6, C.y - .35, .03);
  const plus = named(arcArrow(m, .56, PI * .1, PI * .42, .012, mat(RED, { roughness: .4 })), 'الاتّجاه الموجب (+)'); plus.position.y = C.y;
  put(m, label('+', .1, '#c0392b'), 0, C.y + .6, 0);
  return {
    update(dt, t) {
      const u = ph(t, 4.4);
      if (u < 2.2) disc.rotation.z = -side * .9 * easeIO(u / 2.2); else disc.rotation.z = -side * .9 * (1 - easeIO(Math.min(1, (u - 2.2) / 1.8)));
      F.visible = fl.visible = u < 2.2;
    },
  };
}

/* ======================================================================== */
/* p40: solved example (two wrenches) and the zero-moment doors              */
/* ======================================================================== */
function buildTwoWrenches(g, s) {
  const m = unit(g, s);
  const steel = metalM(), nutM = mat(0x6e757b, { metalness: .7, roughness: .35 }), skin = mat(0xf2c4a6, { roughness: .75 });
  const sets = [[-.52, .32, 'المفتاح الأوّل (d₁ = 20 cm)'], [.24, .64, 'المفتاح الثّاني (d₂ = 40 cm)']].map(([z, d, name]) => {
    const NX = .36;
    named(put(m, cyl(.035, .035, .1, nutM, 6), NX, .05, z), 'العزقة');
    const wr = named(new THREE.Group(), name); put(m, wr, NX, .07, z);
    put(wr, rbox(d + .14, .025, .055, .01, steel), -(d + .14) / 2 + .04, 0, 0);
    [-.05, .05].forEach(dz => put(wr, rbox(.08, .028, .03, .01, steel), .03, 0, dz));
    named(put(wr, rbox(.1, .07, .12, .03, skin), -d, .045, 0), 'اليد');
    const F = named(arr(wr, RED, .3, .22, V(-d, .02, .04), V(0, 0, 1)), 'F = 60 N');
    named(dashes(wr, V(-d, .02, 0), V(0, .02, 0), 7, .006, mat(0x1b1b1b)), 'ذراع القوّة');
    return { wr, d, F };
  });
  return {
    update(dt, t) {
      const u = ph(t, 5);
      sets.forEach(({ wr, d, F }) => {
        const a = .9 * d / .64;   // same force: the turn follows the moment d.F
        wr.rotation.y = u < 2.6 ? a * easeIO(u / 2.6) : a * (1 - easeIO(Math.min(1, (u - 2.6) / 2)));
        F.visible = u < 2.6;
      });
    },
  };
}
function buildDoorZero(g, s, kind) {
  const m = unit(g, s);
  const blue = mat(0x2c4ea6, { roughness: .5 }), blueD = mat(0x24418c, { roughness: .5 }), white = mat(0xf7f7f5, { roughness: .8 });
  const fr = named(new THREE.Group(), 'إطار الباب'); m.add(fr);
  frame(fr, .62, 1.1, .05, .06, blue, 0, .55, 0);
  put(fr, rbox(.52, 1.02, .01, .004, white), 0, .52, -.03);
  const HX = .265;
  named(put(m, cyl(.006, .006, 1.2, mat(RED, { roughness: .4 }), 8), HX + .02, .6, .0), 'محور الدّوران');
  const door = named(new THREE.Group(), 'الباب'); put(m, door, HX, 0, 0); door.rotation.y = .55;
  put(door, rbox(.5, 1.0, .035, .01, blue), -.25, .53, 0);
  [.85, .55, .25].forEach(y => put(door, rbox(.36, .2, .008, .004, blueD), -.25, y, .02));
  named(put(door, ball(.018, mat(0xc9a14a, { metalness: .8, roughness: .3 }), 10), -.45, .5, .03), 'مقبض الباب');
  const dir = kind === 'par' ? V(0, 1, 0) : V(1, 0, 0);
  const from = kind === 'par' ? V(-.34, .38, .03) : V(-.42, .5, .02);
  const F = named(arr(door, GREEN, .38, .24, from, dir), kind === 'par' ? 'حامل القوّة يوازي محور الدّوران' : 'حامل القوّة مارّ من محور الدّوران');
  put(door, label('F', .09, '#2f8a2f'), kind === 'par' ? -.28 : -.26, kind === 'par' ? .62 : .58, .05);
  return { update(dt, t) { setArr(F, .34 + .05 * Math.sin(t * 3)); } };   // pushed again and again: the door does not turn
}

/* ======================================================================== */
/* p41: three discs (activity) and the tools                                 */
/* ======================================================================== */
function buildThreeDiscs(g, s) {
  const m = unit(g, s);
  const teal = mat(0x79c9cc, { roughness: .6 }), rim = mat(0x1b1b1b, { roughness: .5 }), red = mat(RED, { roughness: .4 }), wt = mat(0x7a8086, { metalness: .5, roughness: .4 });
  const R = .147, CY = .45, L = .26;
  const defs = [[-.356, -.079, .047, 'b', 'C'], [0, 0, 0, 'c', 'B'], [.356, .064, .078, 'a', 'A']];
  const items = defs.map(([x, ax, ay, pt, name]) => {
    named(put(m, rbox(.03, CY, .03, .01, mat(0x9aa0a6, { metalness: .4 })), x, CY / 2, -.04), 'حامل');
    const disc = named(new THREE.Group(), 'القرص ' + name); put(m, disc, x, CY, 0);
    put(disc, cylZ(R, .02, teal, 40)); put(disc, torus(R, .007, rim, TAU, 48));
    put(disc, ball(.012, rim, 10), ax, ay, .014);
    put(disc, label(pt, .06, '#3b5bb5'), ax + .025, ay + .03, .02);
    named(put(m, ball(.01, mat(0xffffff), 8), x, CY, .02), 'O: محور الدّوران');
    put(m, label('O', .06), x + .04, CY - .02, .03);
    const thread = named(put(m, cyl(.004, .004, 1, red, 6), x, 0, .014), 'الخيط');
    const w = named(new THREE.Group(), 'الثّقل'); m.add(w);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(.022, .036, .05, 4), wt); b.rotation.y = PI / 4; put(w, b, 0, -.025, 0);
    const W = named(arr(w, GREEN, .1, .18, V(-.05, 0, 0), V(0, -1, 0)), 'W: الثّقل');
    put(w, label('W', .055, '#2f8a2f'), -.08, -.02, 0);
    put(m, label(name, .06), x, .02, .06);
    return { x, ax, ay, disc, thread, w, st: { a: 0, w: 0 } };
  });
  return {
    update(dt, t) {
      const u = ph(t, 8);
      items.forEach(it => {
        if (u < .5) { it.st.a = 0; it.st.w = 0; }
        else step(it.st, dt, (a, w) => -40 * (it.ax * Math.cos(a) - it.ay * Math.sin(a)) - 2.2 * w);  // W at the thread point
        it.disc.rotation.z = it.st.a;
        const c = Math.cos(it.st.a), sn = Math.sin(it.st.a);
        const px = it.x + it.ax * c - it.ay * sn, py = CY + it.ax * sn + it.ay * c;
        it.w.position.set(px, py - L, .014);
        it.thread.position.set(px, py - L / 2, .014); it.thread.scale.y = L;
      });
    },
  };
}
function buildPliers(g, s) {
  const m = unit(g, s);
  const steel = mat(0x9da4aa, { metalness: .85, roughness: .3 }), orange = mat(0xf07a22, { roughness: .45 }), blk = blackM();
  const P = V(0, .04, -.05);
  named(put(m, cyl(.035, .035, .05, steel, 16), P.x, P.y, P.z), 'محور دوران الزّرديّة');
  const half = (sgn) => {
    const h = named(new THREE.Group(), 'ذراع الزّرديّة'); put(m, h, P.x, P.y, P.z);
    const jaw = put(h, rbox(.05, .025, .36, .012, steel), sgn * .02, 0, -.2); jaw.rotation.y = sgn * .06;
    const hd = put(h, rbox(.06, .03, .46, .02, orange), sgn * .06, -.004, .24); hd.rotation.y = -sgn * .14;
    const hb = put(h, rbox(.04, .032, .2, .015, blk), sgn * .09, -.002, .36); hb.rotation.y = -sgn * .14;
    return h;
  };
  const a = half(1), b = half(-1);
  return { update(dt, t) { const o = .12 + .1 * Math.sin(t * 1.6); a.rotation.y = -o; b.rotation.y = o; } };   // handles squeeze, jaws close
}
function buildWheelWrench(g, s) {
  const m = unit(g, s);
  const C = V(0, .5, 0);
  named(put(m, torus(.36, .1, mat(0x24262a, { roughness: .85 }), TAU, 48), C.x, C.y, 0), 'الدّولاب');
  named(put(m, cylZ(.28, .05, mat(0xc5ccd2, { metalness: .85, roughness: .28 }), 40), C.x, C.y, -.01), 'جنط الدّولاب');
  const spk = radial(new THREE.Group(), 10, .06, .27, .016, mat(0x8f979e, { metalness: .8, roughness: .3 })); put(m, spk.parent, C.x, C.y, .02);
  const wr = named(new THREE.Group(), 'مفتاح جنط'); put(m, wr, C.x, C.y, .07);
  const steel = metalM();
  put(wr, cylZ(.03, .08, steel, 6), 0, 0, -.03);
  put(wr, cylX(.016, .6, steel, 10)); put(wr, cyl(.016, .016, .6, steel, 10));
  return {
    update(dt, t) { const u = ph(t, 4.5); wr.rotation.z = u < 2.5 ? 1.2 * easeIO(u / 2.5) : 1.2 * (1 - easeIO(Math.min(1, (u - 2.5) / 2))); },
  };
}

/* ======================================================================== */
/* p45-51: couples (tap, bicycle, steering wheel, nut and rod, screwdrivers) */
/* ======================================================================== */
function buildTap(g, s, arrowsCol = BLACK) {
  const m = unit(g, s);
  const steel = mat(0xb4babf, { metalness: .85, roughness: .28 });
  const body = named(new THREE.Group(), 'صنبور الماء'); m.add(body);
  put(body, cyl(.08, .09, .22, steel, 24), 0, .3, 0);
  put(body, cylX(.07, .3, steel, 20), -.12, .3, 0);
  tube(body, V(-.26, .3, 0), V(-.3, .12, 0), .055, steel, 18);
  put(body, cylX(.11, .3, steel, 24), .27, .3, 0);
  put(body, cylX(.13, .05, steel, 24), .13, .3, 0);
  put(body, cyl(.03, .03, .2, steel, 12), 0, .5, 0);
  const h = named(new THREE.Group(), 'مقبض الصّنبور'); put(m, h, 0, .6, 0);
  put(h, cylX(.04, .26, steel, 16)); [-.17, .17].forEach(x => put(h, cylX(.06, .1, steel, 16), x, 0, 0));
  put(h, cyl(.05, .05, .08, steel, 16), 0, 0, 0);
  const F1 = arr(h, arrowsCol, .24, .2, V(.22, 0, 0), V(0, 0, -1)); named(F1, 'F₁');
  const F2 = arr(h, arrowsCol, .24, .2, V(-.22, 0, 0), V(0, 0, 1)); named(F2, 'F₂');
  put(h, label('F₁', .08), .3, .08, -.2); put(h, label('F₂', .08), -.3, .08, .2);
  const ell = put(m, torus(.24, .005, basic(0x333333, { opacity: .45 }), TAU, 48), 0, .6, 0); ell.rotation.x = PI / 2;
  return { update(dt) { h.rotation.y += dt * .7; } };   // F₁ backwards on the right, F₂ forwards on the left: counter-clockwise from above
}
function buildBike(g, s) {
  const m = unit(g, s);
  const red = mat(0xb3262b, { roughness: .4, metalness: .2 }), blk = blackM(), steel = metalM();
  const rear = bikeWheel(.2, 20); put(m, rear, -.32, .21, 0);
  const fr = named(new THREE.Group(), 'إطار الدّرّاجة'); m.add(fr);
  const RH = V(-.32, .21, 0), BB = V(-.02, .2, 0), ST = V(-.1, .5, 0), HT = V(.23, .5, 0), HL = V(.25, .42, 0);
  [[RH, BB], [RH, ST], [BB, ST], [ST, HT], [BB, HL]].forEach(([a, b]) => tube(fr, a, b, .014, red));
  named(put(m, rbox(.1, .025, .05, .012, blk), -.11, .53, 0), 'المقعد');
  named(put(m, cylZ(.03, .07, steel, 12), -.02, .2, 0), 'الدّوّاسة');
  const steer = named(new THREE.Group(), 'مقود الدّرّاجة'); put(m, steer, .27, 0, 0);
  tube(steer, V(.05, .21, 0), V(-.03, .55, 0), .012, red);
  const fw = bikeWheel(.2, 20); put(steer, fw, .05, .21, 0);
  put(steer, cylZ(.012, .36, blk, 10), -.03, .58, 0);
  [-.17, .17].forEach(z => put(steer, cylZ(.018, .06, blk, 10), -.03, .58, z));
  const F1 = named(arr(steer, NAVY, .2, .2, V(-.03, .58, -.17), V(1, 0, 0)), 'F₁');
  const F2 = named(arr(steer, NAVY, .2, .2, V(-.03, .58, .17), V(-1, 0, 0)), 'F₂');
  const l1 = put(steer, label('F₁', .07), .17, .65, -.17), l2 = put(steer, label('F₂', .07), -.23, .65, .17);
  return {
    update(dt, t) {
      const u = ph(t, 4.4);
      steer.rotation.y = u < 2 ? -.45 * easeIO(u / 2) : -.45 * (1 - easeIO(Math.min(1, (u - 2) / 2)));
      F1.visible = F2.visible = l1.visible = l2.visible = u < 2;
      rear.rotation.z -= dt * 2; fw.rotation.z -= dt * 2;
    },
  };
}
function buildSteering(g, s) {
  const m = unit(g, s);
  const gm = mat(0x4b5a61, { roughness: .45 }), dk = mat(0x2a3236, { roughness: .45 });
  named(tube(m, V(0, .52, -.04), V(0, .02, -.36), .04, dk, 14), 'عمود المقود');
  const w = named(new THREE.Group(), 'مقود السّيّارة'); put(m, w, 0, .52, 0);
  put(w, torus(.45, .055, gm, TAU, 48));
  put(w, cylZ(.13, .08, dk, 28));
  [PI / 2 + PI, PI * .05, PI * .95].forEach(a => { const b = put(w, rbox(.34, .07, .04, .02, gm), .2 * Math.cos(a), .2 * Math.sin(a), 0); b.rotation.z = a; });
  const F1 = named(arr(w, 0xe05a5a, .42, .3, V(.45, -.1, .07), UPV), 'F₁');
  const F2 = named(arr(w, 0xe05a5a, .42, .3, V(-.45, .1, .07), V(0, -1, 0)), 'F₂');
  const l1 = put(w, label('F₁', .1), .56, .3, .08), l2 = put(w, label('F₂', .1), -.56, -.3, .08);
  return {
    update(dt, t) {
      const u = ph(t, 4.6);
      w.rotation.z = u < 2.4 ? .9 * easeIO(u / 2.4) : .9 * (1 - easeIO(Math.min(1, (u - 2.4) / 2)));   // F₁ up on the right: counter-clockwise
      F1.visible = F2.visible = l1.visible = l2.visible = u < 2.4;
    },
  };
}
/** Nut fixed in a board with a metal rod (p46-48). rod = rod length / board width, f = arrow length, lab = force label. */
function buildNutRod(g, s, rod, f, lab, speed) {
  const m = unit(g, s);
  named(put(m, rbox(1, .07, .6, .02, mat(0xc4692d, { roughness: .75 })), 0, .035, 0), 'قطعة خشبيّة تُثبَّت فيها العزقة');
  put(m, rbox(.7, .004, .4, .002, mat(0xd98d4c, { roughness: .8 })), 0, .072, 0);
  const steel = mat(0x9ea6ad, { metalness: .8, roughness: .3 });
  const turn = named(new THREE.Group(), 'العزقة'); put(m, turn, 0, .07, 0);
  put(turn, cyl(.08, .12, .12, steel, 24), 0, .06, 0);
  put(turn, cyl(.045, .045, .5, steel, 16), 0, .35, 0);
  const r = named(put(turn, cylX(.022, rod, mat(GREEN, { roughness: .45 }), 12), 0, .45, 0), 'قضيب معدنيّ');
  const F1 = arr(turn, RED, f, .2, V(rod / 2, .45, 0), V(0, .25, -1)); named(F1, lab);
  const F2 = arr(turn, RED, f, .2, V(-rod / 2, .45, 0), V(0, -.25, 1)); named(F2, lab);
  put(turn, label(lab, .08), rod / 2 + .08, .58, -f * .9); put(turn, label(lab, .08), -rod / 2 - .08, .42, f * .9);
  void r;
  return { update(dt) { turn.rotation.y += dt * speed; } };   // turns faster when d.F is bigger
}
function buildScrewdriver(g, s, fat) {
  const m = unit(g, s);
  const steel = mat(0xc9ced3, { metalness: .9, roughness: .22 }), blk = mat(0x2a2d31, { roughness: .5 }), red = mat(0xd3232b, { roughness: .4 });
  const HR = fat ? .13 : .085, sh0 = -.45, h0 = fat ? -.06 : .04;
  const screw = named(new THREE.Group(), 'البرغي'); put(m, screw, -.5, HR, 0);
  put(screw, ball(.03, mat(0x8a9096, { metalness: .8, roughness: .3 }), 14)); put(screw, rbox(.004, .065, .012, .002, blk), -.026, 0, 0);
  const sd = named(new THREE.Group(), fat ? 'المفكّ (b)' : 'المفكّ (a)'); put(m, sd, 0, HR, 0);
  put(sd, cylX(.012, h0 - sh0, steel, 10), (sh0 + h0) / 2, 0, 0);
  put(sd, rbox(.04, .03, .008, .004, steel), sh0, 0, 0);
  put(sd, cylX(HR, .5 - h0 - .04, blk, 24), (h0 + .46) / 2, 0, 0);
  put(sd, cylX(HR * .8, .06, blk, 24), .47, 0, 0);
  [0, PI].forEach(a => { const st = put(sd, rbox(.26, .02, .03, .01, red), (h0 + .46) / 2 + .02, HR * Math.cos(a), HR * Math.sin(a)); st.rotation.x = a; });
  const spd = fat ? 1.5 : .85;   // the same muscular force: bigger handle diameter, bigger couple arm
  return { update(dt) { sd.rotation.x += dt * spd; screw.rotation.x += dt * spd; } };
}
function buildSink(g, s) {
  const m = unit(g, s);
  const white = mat(0xf0f2f3, { roughness: .4 }), steel = mat(0xb7bdc2, { metalness: .85, roughness: .25 });
  named(put(m, rbox(1, .06, .7, .03, white), 0, .03, 0), 'المغسلة');
  put(m, rbox(.78, .01, .45, .02, mat(0xdfe3e6, { roughness: .3 })), 0, .062, .06);
  const spout = named(new THREE.Group(), 'صنبور الماء'); m.add(spout);
  put(spout, cyl(.04, .04, .1, steel, 16), 0, .11, -.22);
  tube(spout, V(0, .16, -.22), V(0, .17, .12), .03, steel, 14);
  put(spout, cylX(.025, .5, steel, 12), 0, .14, -.22);
  const handle = (x, cap) => {
    const h = named(new THREE.Group(), 'مقبض الصّنبور'); put(m, h, x, .2, -.22);
    put(h, cylX(.012, .16, steel, 8)); put(h, cylZ(.012, .16, steel, 8));
    put(h, ball(.028, mat(cap, { roughness: .35 }), 12), 0, .01, 0);
    put(m, cyl(.02, .02, .05, steel, 10), x, .17, -.22);
    return h;
  };
  handle(-.16, 0x4a74c9); const hot = handle(.155, 0xe0453a);
  const arc = arcArrow(new THREE.Group(), .12, PI * .1, PI * 1.7, .006, mat(RED, { roughness: .4 })); put(m, arc.parent, .155, .22, -.22); arc.parent.rotation.x = -PI / 2;
  return { update(dt) { hot.rotation.y += dt * .9; } };
}
function buildCompass(g, s) {
  const m = unit(g, s);
  const steel = mat(0xb9bfc5, { metalness: .85, roughness: .25 }), blk = blackM();
  const c = named(new THREE.Group(), 'الفرجار'); m.add(c);
  const top = V(0, .85, 0);
  tube(c, top, V(0, .0, 0), .018, steel);                 // needle leg (the pivot)
  tube(c, top, V(.34, .02, 0), .018, steel);              // pencil leg
  put(c, rbox(.08, .1, .05, .015, mat(0x2a2d31)), 0, .86, 0);
  put(c, cyl(.025, .025, .12, blk, 12), 0, .97, 0);
  put(c, cyl(.008, .008, .3, steel, 6), .07, .45, 0).rotation.z = PI / 2;
  put(c, cyl(.012, .003, .06, mat(0x3a3a3a), 8), .34, .02, 0);
  named(put(m, torus(.34, .004, mat(0x555555, { roughness: .8 }), TAU, 56), 0, .003, 0), 'دائرة يرسمها الفرجار').rotation.x = PI / 2;
  const red = mat(RED, { roughness: .4 });
  const a1 = arcArrow(new THREE.Group(), .1, PI * .2, PI * .8, .008, red); put(m, a1.parent, 0, .92, 0); a1.parent.rotation.x = -PI / 2;
  const a2 = arcArrow(new THREE.Group(), .1, PI * 1.2, PI * 1.8, .008, red); put(m, a2.parent, 0, .92, 0); a2.parent.rotation.x = -PI / 2;
  return { update(dt) { c.rotation.y += dt * 1.1; } };   // turns about the needle leg
}
function buildCoupleDisc(g, s) {
  const m = unit(g, s);
  named(put(m, rbox(.05, .6, .04, .012, mat(0x8a9096, { metalness: .4 })), 0, .3, -.05), 'حامل');
  const d = named(new THREE.Group(), 'القرص'); put(m, d, 0, .62, 0);
  put(d, cylZ(.5, .04, mat(0xbcbcbc, { roughness: .45, metalness: .2 }), 48));
  named(dashes(d, V(-.5, 0, .025), V(.5, 0, .025), 10, .009, mat(0x1b1b1b)), 'ذراع المزدوجة: 2r');
  put(d, label('2r', .09), .25, .08, .03);
  const F1 = arr(d, RED, .45, .26, V(-.5, 0, .03), UPV); named(F1, 'F₁');
  const F2 = arr(d, RED, .45, .26, V(.5, 0, .03), V(0, -1, 0)); named(F2, 'F₂ = F₁');
  put(d, label('F₁', .1), -.62, .3, .03); put(d, label('F₁', .1), .62, -.3, .03);
  named(put(m, ball(.02, mat(0x1b1b1b), 10), 0, .62, .03), 'O: محور الدّوران');
  put(m, label('O', .09), .02, .52, .04);
  return { update(dt) { d.rotation.z -= dt * .5; } };   // F₁ up on the left, down on the right: clockwise
}
function buildRulerCouple(g, s) {
  const m = unit(g, s);
  named(put(m, rbox(.04, .4, .03, .01, mat(0x8a9096, { metalness: .4 })), 0, .2, -.04), 'حامل');
  const r = named(new THREE.Group(), 'المسطرة'); put(m, r, 0, .42, 0);
  put(r, rbox(1, .17, .02, .01, mat(0xf2c56b, { roughness: .6 })));
  const ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(.004, 1, .004), mat(0x6b5020), 31);
  for (let i = 0; i <= 30; i++) { DM.position.set(-.47 + .94 * i / 30, .06, .011); DM.rotation.set(0, 0, 0); DM.scale.set(1, i % 2 ? .025 : .045, 1); DM.updateMatrix(); ticks.setMatrixAt(i, DM.matrix); }
  r.add(ticks);
  put(r, ball(.012, mat(0x1b1b1b), 8), 0, 0, .012);
  const F1 = arr(r, RED, .32, .24, V(-.48, 0, .02), UPV); named(F1, 'F₁');
  const F2 = arr(r, RED, .32, .24, V(.48, 0, .02), V(0, -1, 0)); named(F2, 'F₁');
  put(r, label('F₁', .09), -.58, .24, .02); put(r, label('F₁', .09), .58, -.24, .02);
  return { update(dt) { r.rotation.z -= dt * .45; } };
}

/* ======================================================================== */
/* p53: centre of gravity of an irregular plate (plumb line)                 */
/* ======================================================================== */
const PLATE = [[397, 898], [488, 966], [446, 1010], [500, 1072], [494, 1150], [397, 1200], [258, 1078], [300, 1015], [327, 1038], [352, 1008], [338, 990]]
  .map(([x, y]) => [(x - 397) / 330, -(y - 1060) / 330]);
function centroid(P) {
  let A = 0, cx = 0, cy = 0;
  for (let i = 0; i < P.length; i++) { const [x0, y0] = P[i], [x1, y1] = P[(i + 1) % P.length], c = x0 * y1 - x1 * y0; A += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c; }
  return [cx / (3 * A), cy / (3 * A)];
}
/** Farthest point where the ray from p through q leaves the polygon. */
function exitPoint(P, p, q) {
  const dx = q[0] - p[0], dy = q[1] - p[1]; let best = 1;
  for (let i = 0; i < P.length; i++) {
    const [ax, ay] = P[i], [bx, by] = P[(i + 1) % P.length], ex = bx - ax, ey = by - ay, den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((ax - p[0]) * ey - (ay - p[1]) * ex) / den, u = ((ax - p[0]) * dy - (ay - p[1]) * dx) / den;
    if (u >= 0 && u <= 1 && t > best) best = t;
  }
  return [p[0] + dx * best, p[1] + dy * best];
}
function buildPlate(g, s, hang) {   // hang: 0 = from B (two lines drawn), 6 = from A
  const m = unit(g, s);
  const C = centroid(PLATE), A = PLATE[6], B = PLATE[0];
  const pv = hang === 0 ? B : A, PY = 1.05;
  named(put(m, rbox(.06, .03, .2, .01, mat(0x6e757b, { metalness: .5 })), 0, .015, -.08), 'حامل شاقوليّ معدنيّ');
  named(put(m, cyl(.012, .012, PY + .05, mat(0x8d949a, { metalness: .6, roughness: .35 }), 8), 0, (PY + .05) / 2, -.15), 'حامل شاقوليّ معدنيّ');
  tube(m, V(0, PY + .04, -.15), V(0, PY, 0), .01, mat(0x8d949a, { metalness: .6, roughness: .35 }));
  named(put(m, cylZ(.012, .07, mat(0x7a2a3a, { metalness: .5, roughness: .35 }), 10), 0, PY, .0), 'مسمار (محور أفقي ثابت)');
  const sw = new THREE.Group(); put(m, sw, 0, PY, 0);
  const plate = named(new THREE.Group(), 'قطعة الخشب'); put(sw, plate, -pv[0], -pv[1], .012);
  const sh = new THREE.Shape(); PLATE.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y))); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: .025, bevelEnabled: false }); geo.translate(0, 0, -.0125);
  plate.add(new THREE.Mesh(geo, mat(0xd8822e, { roughness: .7 })));
  const purple = mat(0x5a57a8, { roughness: .5 });
  const lineOn = (p, nm) => { const e = exitPoint(PLATE, p, C); named(tube(plate, V(p[0], p[1], .015), V(e[0], e[1], .015), .007, purple, 6), nm); return e; };
  const e1 = lineOn(pv, hang === 0 ? 'المستقيم BB₁' : 'المستقيم AA₁');
  if (hang === 0) lineOn(A, 'المستقيم AA₁');
  named(put(plate, ball(.02, mat(0x8a2a48, { roughness: .4 }), 10), A[0], A[1], .015), 'الثّقب A');
  named(put(plate, ball(.02, mat(0x8a2a48, { roughness: .4 }), 10), B[0], B[1], .015), 'الثّقب B');
  put(plate, label('A', .08), A[0] - .07, A[1] - .05, .03);
  put(plate, label('B', .08), B[0] - .07, B[1] + .02, .03);
  put(plate, label(hang === 0 ? 'B₁' : 'A₁', .08), e1[0] + .08, e1[1] - .02, .03);
  if (hang === 0) { named(put(plate, ball(.018, mat(0x2f3133), 10), C[0], C[1], .02), 'C: مركز الثّقل'); put(plate, label('C', .08), C[0] + .07, C[1] + .06, .03); }
  // plumb line: thread from the nail, bob near the base
  named(put(m, cyl(.003, .003, PY - .12, mat(0x7a4a5a), 6), 0, .12 + (PY - .12) / 2, .03), 'خيط المطمار');
  const bob = new THREE.Mesh(new THREE.CylinderGeometry(.04, .07, .08, 4), mat(0x8f959a, { metalness: .5, roughness: .4 })); bob.rotation.y = PI / 4;
  named(put(m, bob, 0, .08, .03), 'ثقل المطمار');
  const eq = -PI / 2 - Math.atan2(C[1] - pv[1], C[0] - pv[0]);
  const st = { a: eq + .7, w: 0 };
  return {
    update(dt, t) {
      if (ph(t, 9) < dt * 1.5) { st.a = eq + .7; st.w = 0; }
      step(st, dt, (a, w) => -14 * Math.sin(a - eq) - .9 * w);   // the weight brings C under the nail
      sw.rotation.z = st.a;
    },
  };
}

/* ======================================================================== */
/* p54: symmetric bodies hung by their centres; where is the centre?         */
/* ======================================================================== */
function buildShapes(g, s) {
  const m = unit(g, s);
  const Y = .22, post = mat(0x8d949a, { metalness: .6, roughness: .35 });
  const defs = [
    [-.42, 'الدّائرة', new THREE.CylinderGeometry(.079, .079, .015, 40), 0x0f96c0, true],
    [-.186, 'المربّع', new THREE.BoxGeometry(.159, .159, .015), 0x8dc63f],
    [.099, 'المستطيل', new THREE.BoxGeometry(.264, .117, .015), 0xe8262c],
    [.396, 'السّلك', new THREE.CylinderGeometry(.004, .004, .207, 8), 0x222222, false, true],
  ];
  const items = defs.map(([x, nm, geo, col, disc, wire]) => {
    put(m, cyl(.006, .006, Y, post, 8), x, Y / 2, -.03);
    put(m, cylZ(.006, .04, post, 8), x, Y, -.012);
    const hold = new THREE.Group(); put(m, hold, x, Y, 0);
    const mesh = named(new THREE.Mesh(geo, mat(col, { roughness: .55 })), nm); hold.add(mesh);
    if (disc) mesh.rotation.x = PI / 2;
    if (wire) { mesh.rotation.z = PI / 2; [-.1035, .1035].forEach(dx => put(hold, cyl(.002, .002, .02, mat(0x222222), 6), dx, 0, 0)); }
    return { hold, st: { a: 0, w: 0 }, k: defs.length };
  });
  return {
    update(dt, t) {
      items.forEach((it, i) => {
        if (ph(t + i * 1.3, 6) < dt * 1.5) it.st.w = (i % 2 ? -1 : 1) * (2 + i * .4);   // a small push
        step(it.st, dt, (a, w) => -1.1 * w);                                             // friction only: it stays wherever it stops
        it.hold.rotation.z = it.st.a;
      });
    },
  };
}
function buildBodies(g, s) {
  const m = unit(g, s);
  const items = [];
  const ruler = named(new THREE.Group(), 'المسطرة'); put(m, ruler, -.485, 0, 0);
  put(ruler, rbox(.03, .22, .006, .003, mat(0xf2c56b, { roughness: .6 })), 0, .11, 0);
  put(ruler, rbox(.01, .2, .002, .001, mat(0x7a5a20)), -.008, .11, .004);
  items.push(ruler);
  const cy = named(new THREE.Group(), 'الأسطوانة'); put(m, cy, -.22, 0, 0);
  put(cy, new THREE.Mesh(new THREE.CylinderGeometry(.068, .068, .21, 32, 1, true), mat(0xf07f2c, { roughness: .45, side: THREE.DoubleSide })), 0, .105, 0);
  items.push(cy);
  const ring = named(new THREE.Group(), 'الحلقة'); put(m, ring, .075, 0, 0);
  put(ring, torus(.085, .022, mat(0x6db04a, { roughness: .45 }), TAU, 40), 0, .108, 0);
  items.push(ring);
  const ballG = named(new THREE.Group(), 'الكرة'); put(m, ballG, .39, .11, 0);
  put(ballG, ball(.11, mat(0xf6f6f4, { roughness: .45 }), 28));
  const pat = new THREE.InstancedMesh(new THREE.SphereGeometry(.035, 10, 8), mat(0x1c1c1c, { roughness: .5 }), 12);
  const ico = new THREE.IcosahedronGeometry(.1, 0).getAttribute('position'), seen = [];
  for (let i = 0; i < ico.count && seen.length < 12; i++) { const p = V(ico.getX(i), ico.getY(i), ico.getZ(i)); if (seen.some(q => q.distanceTo(p) < .01)) continue; seen.push(p); }
  seen.forEach((p, i) => { DM.position.copy(p).setLength(.1); DM.quaternion.setFromUnitVectors(UPV, p.clone().normalize()); DM.scale.set(1, .35, 1); DM.updateMatrix(); pat.setMatrixAt(i, DM.matrix); });
  pat.count = seen.length; ballG.add(pat);
  items.push(ballG);
  return { update(dt) { items.forEach((o, i) => { o.rotation.y += dt * (.35 + i * .05); }); } };
}

/* ======================================================================== */
/* p55: book on the table (R and W), disc with two balanced moments          */
/* ======================================================================== */
function buildTable(g, s) {
  const m = unit(g, s);
  const wood = mat(0xd27c3f, { roughness: .6 }), woodD = mat(0x9b4f22, { roughness: .65 });
  const tb = named(new THREE.Group(), 'الطّاولة'); m.add(tb);
  put(tb, rbox(1, .06, .46, .015, wood), 0, .5, 0);
  put(tb, rbox(.92, .08, .4, .01, woodD), 0, .43, 0);
  put(tb, rbox(.4, .04, .006, .004, mat(0xb8642e)), 0, .43, .2);
  [[-.43, -.17], [.43, -.17], [-.43, .17], [.43, .17]].forEach(([x, z]) => put(tb, rbox(.06, .45, .06, .01, woodD), x, .225, z));
  const book = named(new THREE.Group(), 'الكتاب'); put(m, book, -.03, .53, .02); book.rotation.y = .25;
  put(book, rbox(.2, .05, .14, .01, mat(0x2b7fd0, { roughness: .45 })), 0, .025, 0);
  put(book, rbox(.19, .036, .13, .004, mat(0xf6f3ea)), .008, .025, 0);
  const R = named(arr(m, BLACK, .24, .22, V(-.03, .58, .02), UPV), 'R: ردّ فعل الطّاولة');
  const W = named(arr(m, BLACK, .24, .22, V(-.03, .39, .02), V(0, -1, 0)), 'W: ثقل الكتاب');
  put(m, label('R', .08), -.03, .9, .02); put(m, label('W', .08), -.03, .06, .25);
  return { update(dt, t) { const l = .24 + .015 * Math.sin(t * 2.4); setArr(R, l); setArr(W, l); } };   // always equal and opposite
}
function buildBalancedDisc(g, s) {
  const m = unit(g, s);
  const C = V(0, .6, 0), grn = GREEN, blk = mat(0x1b1b1b);
  named(put(m, rbox(.05, .6, .04, .012, mat(0x8a9096, { metalness: .4 })), 0, .3, -.05), 'حامل');
  named(put(m, cylZ(.5, .03, mat(0xfec10f, { roughness: .5 }), 56), C.x, C.y, 0), 'القرص');
  named(put(m, ball(.016, mat(RED), 10), C.x, C.y, .02), 'Δ: محور الدّوران');
  put(m, label('Δ', .08), -.02, C.y + .08, .03);
  const a1 = 50 * PI / 180, d1 = .3, d2 = .15;
  const P1 = V(d1 * Math.cos(a1), C.y + d1 * Math.sin(a1), .02), dir1 = V(Math.cos(a1 - PI / 2), Math.sin(a1 - PI / 2), 0);
  tube(m, V(0, C.y, .02), P1, .004, blk, 6); put(m, label('d₁', .08), P1.x * .5 - .05, (C.y + P1.y) / 2 + .04, .03);
  tube(m, P1.clone().addScaledVector(dir1, -.03), P1.clone().addScaledVector(dir1, .5), .003, blk, 6);
  named(arr(m, grn, .22, .26, P1, dir1), 'F₁ = 15 N'); put(m, label('F₁', .09, '#2f8a2f'), P1.x + .2, P1.y - .25, .03);
  const P2 = V(-d2, C.y, .02);
  tube(m, V(0, C.y, .02), P2, .004, blk, 6); put(m, label('d₂', .08), -.08, C.y - .07, .03);
  tube(m, V(-d2, C.y + .06, .02), V(-d2, C.y - .52, .02), .003, blk, 6);
  named(arr(m, grn, .44, .26, P2, V(0, -1, 0)), 'F₂ = 30 N'); put(m, label('F₂', .09, '#2f8a2f'), -d2 - .1, C.y - .45, .03);
  return { update() {} };   // the two moments cancel: the disc does not turn
}

/* ======================================================================== */
/* p56: tug of war, p57: disc with three weights                             */
/* ======================================================================== */
function buildTug(g, s) {
  const m = unit(g, s);
  const Y = .12;
  named(put(m, cylX(.008, .9, mat(0xb08a5a, { roughness: .9 }), 10), 0, Y, 0), 'الحبل');
  [-.47, .47].forEach(x => named(put(m, rbox(.03, Y + .05, .1, .01, mat(0x7a8086, { metalness: .4 })), x, (Y + .05) / 2, -.06), 'حامل'));
  const ring = named(put(m, torus(.03, .008, mat(0xf4f4f4, { roughness: .4 }), TAU, 24), 0, Y, 0), 'الحلقة');
  const A = named(arr(m, BLACK, .4, .2, V(-.04, Y, .03), V(-1, 0, 0)), "F′: محصّلة قوى الفريق الأوّل = 445 N");
  const B = named(arr(m, BLACK, .4, .2, V(.04, Y, .03), V(1, 0, 0)), "F″: محصّلة قوى الفريق الثّاني = 445 N");
  put(m, label('F′', .08), -.48, Y + .08, .03); put(m, label('F″', .08), .48, Y + .08, .03);
  return { update(dt, t) { const l = .38 + .04 * Math.sin(t * 2.2); setArr(A, l); setArr(B, l); ring.position.x = 0; } };   // equal and opposite: the ring stays
}
function buildDiscWeights(g, s) {
  const m = unit(g, s);
  const CX = -.12, CY = .76, R = .15, cm = .032;
  named(put(m, rbox(.03, CY, .03, .01, mat(0x8a9096, { metalness: .4 })), CX, CY / 2, -.06), 'حامل');
  named(put(m, cylZ(R, .025, mat(0x9fd67a, { roughness: .5 }), 40), CX, CY, 0), 'قرص متجانس');
  put(m, ball(.008, mat(0x1b1b1b), 8), CX, CY, .015);
  const ruler = named(new THREE.Group(), 'المسطرة'); put(m, ruler, 0, .44, -.035);
  put(ruler, rbox(1, .08, .012, .006, mat(0xe2492f, { roughness: .55 })));
  const ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(.003, 1, .004), mat(0xf6e0c0), 31);
  for (let i = 0; i <= 30; i++) { DM.position.set(-.47 + .94 * i / 30, .025, .007); DM.rotation.set(0, 0, 0); DM.scale.set(1, i % 5 ? .015 : .03, 1); DM.updateMatrix(); ticks.setMatrixAt(i, DM.matrix); }
  ruler.add(ticks);
  [[-3.5, 'c', 100, .1, .065, 'F₃'], [2.5, 'b', 50, .085, .05, 'F₂'], [5, 'a', 45, .055, .035, 'F₁']].forEach(([dcm, pt, N, h, r, fl]) => {
    const x = CX + dcm * cm, yA = CY + Math.sqrt(Math.max(0, R * R - (dcm * cm) ** 2)) * .6;
    put(m, ball(.008, mat(0x1b1b1b), 8), x, yA, .016); put(m, label(pt, .05), x + .025, yA + .03, .02);
    const yW = .2;
    named(put(m, cyl(.0025, .0025, yA - yW, mat(0x333333), 6), x, (yA + yW) / 2, .016), 'خيط');
    const wb = new THREE.Mesh(new THREE.CapsuleGeometry(r, h * .6, 4, 12), mat(0x7e858b, { metalness: .4, roughness: .45 }));
    named(put(m, wb, x, yW - h * .5 - r * .5, .016), `ثقل ${N} N`);
    put(m, label(`${N} N`, .045, '#f4f4f4'), x, yW - h * .5 - r * .5, .016 + r + .005);
    named(arr(m, BLACK, .1, .14, V(x, yW - h - r * 1.2, .016), V(0, -1, 0)), fl);
    put(m, label(fl, .05), x - .035, yW - h - r * 1.2 - .07, .02);
  });
  named(arcArrow(m, .16, PI * .05, PI * .45, .008, mat(0xe2492f, { roughness: .4 })), 'الاتّجاه الموجب (+)').position.set(CX + .22, CY - .06, 0);
  put(m, label('+', .08, '#e2492f'), CX + .25, CY + .13, 0);
  return { update() {} };   // Γ₁ + Γ₂ + Γ₃ = 0: the disc stays at rest
}

/* ======================================================================== */
/* p58: kinds of equilibrium with the perforated ruler                       */
/* ======================================================================== */
function buildRulerEq(g, s, kind) {
  const m = unit(g, s);
  const PY = kind === 'A' ? 1.02 : kind === 'B' ? .12 : .56, HOLE = .45;
  const off = kind === 'A' ? -HOLE : kind === 'B' ? HOLE : 0;   // ruler centre (C) relative to the pivot O, in the ruler's frame
  named(put(m, rbox(.03, PY + .04, .03, .01, mat(0x8a9096, { metalness: .4 })), 0, (PY + .04) / 2, -.06), 'حامل');
  named(put(m, cylZ(.012, .1, mat(0x50555a, { metalness: .6 }), 10), 0, PY, -.02), 'O: محور الدّوران');
  const mk = (material) => {
    const r = new THREE.Group();
    put(r, rbox(.15, 1, .02, .01, material), 0, off, 0);
    const ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .004, .004), mat(0xf6e0c0), 21);
    for (let i = 0; i <= 20; i++) { DM.position.set(.05, off - .47 + .94 * i / 20, .011); DM.rotation.set(0, 0, 0); DM.scale.set(i % 5 ? .02 : .04, 1, 1); DM.updateMatrix(); ticks.setMatrixAt(i, DM.matrix); }
    r.add(ticks);
    [off - HOLE, off, off + HOLE].forEach(y => put(r, cylZ(.014, .024, mat(0xf4f4f4), 10), 0, y, 0));
    return r;
  };
  if (kind === 'C') { const gh = put(m, mk(mat(0xe8503a, { roughness: .6, transparent: true, opacity: .35 })), 0, PY, -.012); named(gh, 'وضع التّوازن السّابق'); }
  const ruler = named(mk(mat(0xe8503a, { roughness: .55 })), 'المسطرة المثقّبة'); put(m, ruler, 0, PY, 0);
  const Wc = 0x9bb83a;
  const W = named(arr(m, Wc, .2, .2, V(), V(0, -1, 0)), 'W: الثّقل');
  const Cdot = named(put(m, ball(.018, mat(0xc9dd6a), 10), 0, 0, .02), 'C: مركز الثّقل');
  const Cl = put(m, label('C', .07), 0, 0, .03), Wl = put(m, label('W', .07, '#7a9a20'), 0, 0, .03);
  named(arr(m, BLACK, .16, .2, V(0, PY, .025), UPV), 'R: ردّ فعل المحور');
  put(m, label('R', .07), .07, PY + .15, .03); put(m, label('O', .07), -.08, PY, .03);
  const st = { a: 0, w: 0 }; let mode = 0;
  return {
    update(dt, t) {
      const u = ph(t, kind === 'B' ? 7 : 6);
      if (kind === 'A') {                     // stable: back to the vertical after a push
        if (u < dt * 1.5) { st.a = .55; st.w = 0; }
        step(st, dt, (a, w) => -16 * Math.sin(a) - .8 * w);
      } else if (kind === 'B') {              // unstable: a tiny push and it turns away until it leans on the page
        if (u < 1) { st.a = .04 * easeIO(u); st.w = 0; mode = 0; }
        else if (mode === 0) { step(st, dt, (a, w) => 16 * Math.sin(a) - .3 * w); if (st.a > 1.69) { st.a = 1.69; st.w = 0; mode = 1; } }
        else if (u > 5.2) st.a = 1.69 * (1 - easeIO(Math.min(1, (u - 5.2) / 1.6)));
      } else {                                // neutral: it stays in any new position
        const target = u < 3 ? -1.05 : 0, from = u < 3 ? 0 : -1.05, k = easeIO(Math.min(1, ph(u, 3) / 1.4));
        st.a = from + (target - from) * k;
      }
      ruler.rotation.z = st.a;
      const cx = -off * Math.sin(st.a), cy = PY + off * Math.cos(st.a);
      Cdot.position.set(cx, cy, .02); W.position.set(cx, cy, .025);
      Cl.position.set(cx + .08, cy + .05, .03); Wl.position.set(cx - .08, cy - .14, .03);
    },
  };
}

/* ======================================================================== */
/* p59: spinning top, chandelier, Ferris wheel                               */
/* ======================================================================== */
function buildTop(g, s) {
  const m = unit(g, s);
  const prec = new THREE.Group(); m.add(prec);
  const tilt = new THREE.Group(); prec.add(tilt); tilt.rotation.z = -.32;
  const top = named(new THREE.Group(), 'الخذروف (البلبل)'); tilt.add(top);
  put(top, cyl(.02, .2, .28, mat(0x5b8fd6, { roughness: .45 }), 28), 0, .14, 0);
  put(top, cyl(.46, .44, .05, mat(0x9a5a2c, { roughness: .55 }), 40), 0, .3, 0);
  [[.38, 0xe9c9a0], [.33, 0xe04a3c], [.3, 0x6a9be0], [.26, 0xe04a3c], [.22, 0xe9c9a0]].forEach(([r, c], i) => put(top, cyl(r - .03, r, .055, mat(c, { roughness: .5 }), 36), 0, .35 + i * .05, 0));
  put(top, ball(.17, mat(0xe9c9a0, { roughness: .5 }), 20), 0, .58, 0).scale.y = .5;
  put(top, cyl(.015, .015, .22, mat(0xa9b0b6, { metalness: .8 }), 8), 0, .72, 0);
  put(top, ball(.05, mat(0xd8352a, { roughness: .35 }), 14), 0, .84, 0);
  return { update(dt) { top.rotation.y += dt * 14; prec.rotation.y += dt * .6; } };   // fast spin, slow precession
}
function buildChandelier(g, s) {
  const m = unit(g, s);
  const gold = mat(0xc9a14a, { metalness: .9, roughness: .3 });
  named(put(m, cyl(.012, .012, 1.0, gold, 8), -.42, .5, -.06), 'حامل');
  tube(m, V(-.42, 1.0, -.06), V(0, 1.0, 0), .012, gold);
  const sw = new THREE.Group(); put(m, sw, 0, 1.0, 0);
  const ch = named(new THREE.Group(), 'الثّريّا (المصباح المعلّق)'); sw.add(ch);
  put(ch, cyl(.006, .006, .15, gold, 6), 0, -.075, 0);
  put(ch, ball(.025, gold, 10), 0, -.16, 0);
  const prof = [[0, -.86], [.05, -.8], [.15, -.66], [.24, -.5], [.27, -.38], [.22, -.27], [.12, -.2], [.03, -.17]].map(([x, y]) => new THREE.Vector2(x, y));
  put(ch, new THREE.Mesh(new THREE.LatheGeometry(prof, 24), mat(0x52b2bc, { roughness: .15, metalness: .2, transparent: true, opacity: .8 })));
  put(ch, torus(.3, .01, gold, TAU, 40), 0, -.4, 0).rotation.x = PI / 2;
  const cand = new THREE.InstancedMesh(new THREE.CylinderGeometry(.008, .008, .07, 6), mat(0xf6f1e4), 8);
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8; DM.position.set(.3 * Math.cos(a), -.36, .3 * Math.sin(a)); DM.rotation.set(0, 0, 0); DM.scale.set(1, 1, 1); DM.updateMatrix(); cand.setMatrixAt(i, DM.matrix); }
  ch.add(cand);
  const st = { a: .18, w: 0 };
  return {
    update(dt, t) {
      if (ph(t, 10) < dt * 1.5) { st.a = .18; st.w = 0; }
      step(st, dt, (a, w) => -9 * Math.sin(a) - .35 * w);   // hanging below its axis: stable, it settles back
      sw.rotation.z = st.a;
    },
  };
}
function buildFerris(g, s) {
  const m = unit(g, s);
  const teal = mat(0x4fa3b5, { roughness: .45, metalness: .2 }), C = V(0, .58, 0), R = .42;
  [-.08, .08].forEach(z => { tube(m, V(-.3, 0, z), C.clone().setZ(z), .016, teal); tube(m, V(.3, 0, z), C.clone().setZ(z), .016, teal); });
  named(put(m, cylZ(.035, .22, teal, 14), C.x, C.y, 0), 'محور الدّوران');
  const wh = named(new THREE.Group(), 'الدّولاب'); put(m, wh, C.x, C.y, 0);
  [-.05, .05].forEach(z => put(wh, torus(R, .009, mat(0xe0533f, { roughness: .45 }), TAU, 56), 0, 0, z));
  put(wh, torus(R * .97, .005, mat(0xf3f3f3), TAU, 56), 0, 0, .0);
  radial(wh, 16, .04, R, .004, mat(0x9fd4e0, { roughness: .4 }), .05); radial(wh, 16, .04, R, .004, mat(0x9fd4e0, { roughness: .4 }), -.05);
  put(wh, cylZ(.05, .12, mat(0xe0533f), 16));
  const N = 12, gond = new THREE.InstancedMesh(new RoundedBoxGeometry(.07, .06, .07, 2, .015), mat(0xf2b13d, { roughness: .5 }), N);
  m.add(gond); named(gond, 'العربات');
  let a0 = 0;
  return {
    update(dt) {
      a0 += dt * .25; wh.rotation.z = a0;   // the axis passes through its centre of gravity
      for (let i = 0; i < N; i++) { const a = a0 + i * TAU / N; DM.position.set(C.x + R * Math.cos(a), C.y + R * Math.sin(a) - .05, 0); DM.rotation.set(0, 0, 0); DM.scale.set(1, 1, 1); DM.updateMatrix(); gond.setMatrixAt(i, DM.matrix); }
      gond.instanceMatrix.needsUpdate = true;
    },
  };
}

/* ======================================================================== */
/* p60: seesaw                                                               */
/* ======================================================================== */
function buildSeesaw(g, s) {
  const m = unit(g, s);
  const blue = mat(0x2a63b8, { roughness: .45 }), red = mat(0xe0413a, { roughness: .45 }), yel = mat(0xf5b52e, { roughness: .5 });
  const P = V(0, .2, 0);
  const fr = named(new THREE.Group(), 'حامل الأرجوحة'); m.add(fr);
  [-.07, .07].forEach(z => { tube(fr, V(-.14, 0, z), P.clone().setZ(z), .014, blue); tube(fr, V(.14, 0, z), P.clone().setZ(z), .014, blue); });
  named(put(m, cylZ(.022, .2, blue, 12), P.x, P.y, 0), 'محور الدّوران');
  const b = named(new THREE.Group(), 'لوح الأرجوحة'); put(m, b, P.x, P.y + .02, 0);
  put(b, rbox(1, .025, .13, .01, red));
  [-1, 1].forEach(sd => {
    named(put(b, rbox(.04, .14, .12, .015, yel), sd * .47, .08, 0), 'المقعد');
    const h = put(b, torus(.05, .007, blue, PI, 16), sd * .33, .02, 0); h.rotation.y = PI / 2;
  });
  return {
    update(dt, t) { const u = ph(t, 6); b.rotation.z = u < 3 ? -.2 + .4 * easeIO(Math.min(1, u / 2)) : .2 - .4 * easeIO(Math.min(1, (u - 3) / 2)); },
  };
}

/* ======================================================================== */
export default {
  34: [{ u: .691, v: .18, w: .6, lab: 'equilibrium', label: 'لاعب السّيرك على الحبل المشدود', build: buildWalker }],
  36: [{ u: .492, v: .668, w: .7, lab: 'torque', label: 'النّواعير تدور', build: buildNorias }],
  37: [
    { u: .293, v: .358, w: .205, lab: 'torque', label: 'الشّكل A: حركة انسحابيّة', build: buildWindowSlide },
    { u: .694, v: .355, w: .241, lab: 'torque', label: 'الشّكل B: حركة دورانيّة حول المحور Δ', build: buildWindowHinge },
  ],
  38: [
    { u: .258, v: .256, w: .18, lab: 'torque', label: 'دوران الأرض حول محورها', build: buildEarth },
    { u: .505, v: .254, w: .137, lab: 'torque', label: 'دوران الدّولاب حول محوره', build: buildWheel },
    { u: .743, v: .278, w: .213, lab: 'torque', label: 'المفتاح يدور حول محور العزقة', build: buildWrench },
    { u: .236, v: .59, w: .252, lab: 'torque', label: 'البكرة والثّقل', build: buildPulley },
  ],
  39: [
    { u: .202, v: .236, w: .15, lab: 'torque', label: 'الباب يدور بسهولة', build: (g, s) => buildDoorPush(g, s, true) },
    { u: .406, v: .236, w: .15, lab: 'torque', label: 'الباب يدور بصعوبة', build: (g, s) => buildDoorPush(g, s, false) },
    { u: .193, v: .828, w: .123, lab: 'torque', label: 'قوّة عزمها موجب', build: (g, s) => buildSignDisc(g, s, -1) },
    { u: .395, v: .828, w: .123, lab: 'torque', label: 'قوّة عزمها سالب', build: (g, s) => buildSignDisc(g, s, 1) },
  ],
  40: [
    { u: .264, v: .311, w: .129, lab: 'torque', label: 'تطبيق محلول: مفتاحا الصّامولة', build: buildTwoWrenches },
    { u: .228, v: .729, w: .2, lab: 'torque', label: 'حامل القوّة يوازي محور الدّوران', build: (g, s) => buildDoorZero(g, s, 'par') },
    { u: .477, v: .729, w: .2, lab: 'torque', label: 'حامل القوّة مارّ من محور الدّوران', build: (g, s) => buildDoorZero(g, s, 'thru') },
  ],
  41: [
    { u: .318, v: .436, w: .312, lab: 'torque', label: 'نشاط: الأقراص A وB وC', build: buildThreeDiscs },
    { u: .228, v: .756, w: .247, lab: 'torque', label: 'زرديّة', build: buildPliers },
    { u: .782, v: .756, w: .249, lab: 'torque', label: 'مفتاح جنط', build: buildWheelWrench },
  ],
  45: [
    { u: .241, v: .227, w: .144, lab: 'couple', label: 'فتح صنبور الماء', build: (g, s) => buildTap(g, s) },
    { u: .503, v: .24, w: .165, lab: 'couple', label: 'تدوير مقود الدّرّاجة', build: buildBike },
    { u: .77, v: .222, w: .14, lab: 'couple', label: 'تدوير مقود السّيّارة', build: buildSteering },
  ],
  46: [
    { u: .217, v: .746, w: .146, lab: 'couple', label: 'مزدوجة شدّة كلّ من قوّتيها F₂', build: (g, s) => buildNutRod(g, s, .67, .3, 'F₂', 1.5) },
    { u: .42, v: .746, w: .146, lab: 'couple', label: 'مزدوجة شدّة كلّ من قوّتيها F₁', build: (g, s) => buildNutRod(g, s, .67, .18, 'F₁', .9) },
  ],
  47: [
    { u: .228, v: .197, w: .146, lab: 'couple', label: 'ذراع المزدوجة d₂', build: (g, s) => buildNutRod(g, s, 1.02, .18, 'F₁', 1.37) },
    { u: .43, v: .197, w: .146, lab: 'couple', label: 'ذراع المزدوجة d₁', build: (g, s) => buildNutRod(g, s, .67, .18, 'F₁', .9) },
  ],
  48: [
    { u: .35, v: .237, w: .2, lab: 'couple', label: 'المفكّ (b)', build: (g, s) => buildScrewdriver(g, s, true) },
    { u: .611, v: .237, w: .26, lab: 'couple', label: 'المفكّ (a)', build: (g, s) => buildScrewdriver(g, s, false) },
    { u: .493, v: .635, w: .146, lab: 'couple', label: 'قوّة ثابتة شدّتها 20 N', build: (g, s) => buildNutRod(g, s, .67, .2, 'F', 1) },
  ],
  49: [
    { u: .231, v: .539, w: .22, lab: 'couple', label: 'صنبور الماء', build: buildSink },
    { u: .783, v: .564, w: .1, lab: 'couple', label: 'الفرجار', build: buildCompass },
  ],
  50: [
    { u: .24, v: .48, w: .09, lab: 'couple', label: 'مزدوجة على الفرجار', build: buildCompass },
    { u: .226, v: .733, w: .121, lab: 'couple', label: 'قرص تؤثّر فيه مزدوجة', build: buildCoupleDisc },
  ],
  51: [
    { u: .242, v: .168, w: .1735, lab: 'couple', label: 'مسطرة تدور بتأثير مزدوجة', build: buildRulerCouple },
    { u: .242, v: .355, w: .13, lab: 'couple', label: 'فتح صنبور ماء', build: (g, s) => buildTap(g, s, 0xe05a5a) },
    { u: .242, v: .526, w: .12, lab: 'couple', label: 'مقود السّيّارة', build: buildSteering },
  ],
  53: [
    { u: .209, v: .46, w: .174, lab: 'gravity', label: 'التّعليق من الثّقب B', build: (g, s) => buildPlate(g, s, 0) },
    { u: .358, v: .46, w: .174, lab: 'gravity', label: 'التّعليق من الثّقب A', build: (g, s) => buildPlate(g, s, 6) },
  ],
  54: [
    { u: .492, v: .225, w: .716, lab: 'gravity', label: 'أجسام متجانسة ومتناظرة معلّقة من مراكزها', build: buildShapes },
    { u: .507, v: .828, w: .7, lab: 'gravity', label: 'أين يقع مركز ثقل كلّ منها؟', build: buildBodies },
  ],
  55: [
    { u: .281, v: .308, w: .281, lab: 'equilibrium', label: 'كتاب على سطح الطّاولة', build: buildTable },
    { u: .28, v: .785, w: .192, lab: 'equilibrium', label: 'قرص متوازن', build: buildBalancedDisc },
  ],
  56: [{ u: .471, v: .811, w: .417, lab: 'equilibrium', label: 'لعبة شدّ الحبل', build: buildTug }],
  57: [{ u: .305, v: .373, w: .263, lab: 'equilibrium', label: 'قرص متجانس تؤثّر فيه ثلاث قوى', build: buildDiscWeights }],
  58: [
    { u: .186, v: .326, w: .1535, lab: 'equilibrium', label: 'C: التّوازن المطلق', build: (g, s) => buildRulerEq(g, s, 'C') },
    { u: .326, v: .326, w: .1535, lab: 'equilibrium', label: 'B: التّوازن القلق', build: (g, s) => buildRulerEq(g, s, 'B') },
    { u: .436, v: .326, w: .1535, lab: 'equilibrium', label: 'A: التّوازن المستقرّ', build: (g, s) => buildRulerEq(g, s, 'A') },
  ],
  59: [
    { u: .239, v: .252, w: .163, lab: 'equilibrium', label: 'الخذروف (البلبل)', build: buildTop },
    { u: .489, v: .244, w: .179, lab: 'equilibrium', label: 'الثّريّا', build: buildChandelier },
    { u: .747, v: .252, w: .184, lab: 'equilibrium', label: 'دولاب الملاهي', build: buildFerris },
  ],
  60: [{ u: .31, v: .79, w: .305, lab: 'equilibrium', label: 'أرجوحة التّوازن', build: buildSeesaw }],
};
