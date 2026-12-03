// Pop-up models for Unit 2, lesson 4 «الطّاقة وتحوّلاتها» (pages 62-80) and the unit questions (81-85).
// Contract: README.md in this folder. Every model is built in "unit" space (figure width = 1, origin on the page at
// the figure centre, +y up out of the paper, +z towards the page bottom) inside a child group scaled by s.
import { THREE, RoundedBoxGeometry, V, mat, basic, makeArrow, easeIO, clamp, named } from '../core.js';

const PI = Math.PI, TAU = Math.PI * 2;

/* ---------------- small builders ---------------- */
function unit(g, s) { const m = new THREE.Group(); m.scale.setScalar(s); g.add(m); return m; }
function put(parent, o, x = 0, y = 0, z = 0) { o.position.set(x, y, z); parent.add(o); return o; }
function rbox(w, h, d, r, material) {
  const rr = Math.max(.001, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001));
  return new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, rr), material);
}
function cyl(rt, rb, h, material, seg = 20, open = false) { return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), material); }
function ball(r, material, seg = 18) { return new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg * 3 >> 2)), material); }
function cylX(r, len, material, seg = 20) { const m = cyl(r, r, len, material, seg); m.rotation.z = PI / 2; return m; }
function cylZ(r, len, material, seg = 20) { const m = cyl(r, r, len, material, seg); m.rotation.x = PI / 2; return m; }
function capsule(r, len, material) { return new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), material); }
/** Thin rod between two points. */
function rod(parent, a, b, r, material, seg = 8) {
  const d = V().subVectors(b, a), m = cyl(r, r, d.length(), material, seg);
  m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); parent.add(m); return m;
}
function smoothWire(parent, pts, r, material, seg = 48, radial = 8) {
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), seg, r, radial, false), material);
  parent.add(m); return m;
}
function arrow(color, len, thick) { const a = makeArrow(color, thick); a.setLen(len); return a; }
/** Camera-facing text. sub = smaller lowered suffix (E + P -> E_P). italic for Latin physics letters. */
function txt(str, h, { color = '#1d2a4d', sub = '', italic = false } = {}) {
  const H = 112, size = 70, font = italic ? `italic 600 ${size}px "Times New Roman", serif` : `700 ${size}px "IBM Plex Sans Arabic", sans-serif`;
  const sfont = italic ? `italic 600 ${size * .62}px "Times New Roman", serif` : `700 ${size * .62}px "IBM Plex Sans Arabic", sans-serif`;
  const cv = document.createElement('canvas'), c = cv.getContext('2d');
  c.font = font; const mw = c.measureText(str).width; c.font = sfont; const sw = sub ? c.measureText(sub).width : 0;
  const W = Math.max(64, Math.ceil(mw + sw + 28)); cv.width = W; cv.height = H;
  c.fillStyle = color; c.textBaseline = 'middle'; c.textAlign = 'left';
  c.font = font; c.fillText(str, 14, H / 2);
  if (sub) { c.font = sfont; c.fillText(sub, 14 + mw + 2, H / 2 + 20); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  sp.scale.set(h * W / H, h, 1); sp.renderOrder = 5; return sp;
}
/** Piecewise eased track: segs = [[duration, from, to], ...], looping. */
function track(segs) {
  const T = segs.reduce((a, s) => a + s[0], 0);
  return t => {
    let u = ((t % T) + T) % T;
    for (const [d, a, b] of segs) { if (u <= d) return a + (b - a) * easeIO(d ? u / d : 1); u -= d; }
    return segs[segs.length - 1][2];
  };
}
const mod = (a, b) => ((a % b) + b) % b;
/** Vertical energy bar standing on the page; set(k) with k in 0..1. */
function bar(parent, x, z, w, hMax, color, name) {
  const g = named(new THREE.Group(), name); put(parent, g, x, 0, z);
  put(g, rbox(w * 1.3, hMax + .02, w * 1.3, w * .3, basic(0xffffff, { opacity: .35 })), 0, hMax / 2 + .01, 0);
  const b = put(g, new THREE.Mesh(new THREE.BoxGeometry(w, 1, w), mat(color, { roughness: .45 })), 0, .5, 0);
  g.set = k => { const h = Math.max(.002, k * hMax); b.scale.y = h; b.position.y = h / 2; };
  g.set(0); return g;
}

/** Simple person facing +z, feet at y = 0. Limb pivots: armL/armR at the shoulders, legL/legR at the hips (rotation.x < 0 swings forward). */
function person(H, { shirt = 0xa5344f, pants = 0x2a4f7a, skin = 0xe2a982, hair = 0x3b2618, shoes = 0x222222 } = {}) {
  const g = new THREE.Group();
  const sm = mat(skin, { roughness: .6 }), pm = mat(pants, { roughness: .7 }), tm = mat(shirt, { roughness: .65 });
  const leg = .47 * H, lr = .045 * H;
  const mk = (x, y, r, len, m2, shoeM) => {
    const p = new THREE.Group(); put(g, p, x, y, 0);
    put(p, capsule(r, len - 2 * r, m2), 0, -len / 2, 0);
    if (shoeM) put(p, rbox(r * 2.1, r * 1.4, r * 3.4, r * .5, shoeM), 0, -len + r * .3, r * .7);
    else put(p, ball(r * 1.25, sm, 12), 0, -len, 0);
    return p;
  };
  g.legL = mk(-.055 * H, leg, lr, leg, pm, mat(shoes)); g.legR = mk(.055 * H, leg, lr, leg, pm, mat(shoes));
  put(g, rbox(.22 * H, .33 * H, .13 * H, .04 * H, tm), 0, leg + .15 * H, 0);
  put(g, cyl(.03 * H, .03 * H, .06 * H, sm, 10), 0, leg + .33 * H, 0);
  const head = put(g, ball(.075 * H, sm, 18), 0, leg + .42 * H, 0);
  put(head, ball(.079 * H, mat(hair, { roughness: .8 }), 16), 0, .022 * H, -.012 * H).scale.set(1, .8, 1);
  g.armL = mk(-.14 * H, leg + .29 * H, .033 * H, .36 * H, tm); g.armR = mk(.14 * H, leg + .29 * H, .033 * H, .36 * H, tm);
  return g;
}
const grassM = () => mat(0x7dbb4a, { roughness: .85 });

/* ======================================================================== */
/* p62: lesson opener, floating island with wind turbines and solar panels   */
/* ======================================================================== */
function turbine(H, R, white) {
  const t = named(new THREE.Group(), 'عنفة رياح');
  put(t, cyl(H * .018, H * .032, H, white, 14), 0, H / 2, 0);
  put(t, capsule(H * .03, H * .07, white), 0, H, -H * .01).rotation.x = PI / 2;
  const rot = put(t, new THREE.Group(), 0, H, H * .06);
  put(rot, ball(H * .035, white, 12), 0, 0, 0);
  for (let k = 0; k < 3; k++) {
    const b = put(rot, new THREE.Mesh(new THREE.BoxGeometry(R * .09, R, R * .02), white), 0, 0, 0);
    b.geometry.translate(0, R / 2, 0); b.rotation.z = k * TAU / 3;
  }
  t.rot = rot; return t;
}
function buildIsland(g, s) {
  const m = unit(g, s);
  const isl = new THREE.Group(); m.add(isl);
  named(put(isl, cyl(.42, .44, .05, grassM(), 40), 0, .3, 0), 'جزيرة خضراء');
  named(put(isl, cyl(.44, .05, .26, mat(0x9a6b3f, { roughness: .9 }), 40), 0, .145, 0), 'جزيرة خضراء');
  named(put(isl, cyl(.12, .12, .012, mat(0x5aa9e0, { roughness: .2 }), 28), -.2, .327, .2), 'بركة ماء');
  const white = mat(0xf4f6f7, { roughness: .4 });
  const tb = [put(isl, turbine(.55, .2, white), -.2, .32, -.12), put(isl, turbine(.38, .14, white), -.33, .32, -.25)];
  const panel = named(new THREE.Group(), 'لوح شمسي'); put(isl, panel, .08, .32, -.18);
  put(panel, cyl(.01, .01, .34, mat(0x8a9096, { metalness: .6 }), 8), 0, .17, 0);
  const pl = put(panel, rbox(.24, .012, .16, .004, mat(0x1f3f8a, { roughness: .25, metalness: .3 })), 0, .36, 0); pl.rotation.x = .6;
  const red = mat(0xc4472f, { roughness: .6 }), wall = mat(0xfbf3e4, { roughness: .7 });
  [[.02, .1], [.16, .14], [.26, .02]].forEach(([x, z]) => {
    const h = named(new THREE.Group(), 'منزل'); put(isl, h, x, .32, z);
    put(h, rbox(.1, .06, .08, .006, wall), 0, .03, 0);
    const roof = put(h, cyl(.055, .055, .1, red, 3), 0, .08, 0); roof.rotation.z = PI / 2; roof.scale.set(1, 1, .75);
  });
  const tree = mat(0x2f7a3a, { roughness: .8 });
  [[-.36, .05], [-.3, .14], [.33, -.15], [.36, .12], [.2, -.3], [-.05, -.3]].forEach(([x, z]) => named(put(isl, new THREE.Mesh(new THREE.ConeGeometry(.035, .12, 10), tree), x, .38, z), 'شجرة'));
  return {
    update(dt, t) {
      isl.position.y = .015 * Math.sin(t * 1.1);
      tb[0].rot.rotation.z -= dt * 2.2; tb[1].rot.rotation.z -= dt * 2.8;
    },
  };
}

/* ======================================================================== */
/* p63: bowling ball and pins                                                */
/* ======================================================================== */
function buildBowling(g, s) {
  const m = unit(g, s);
  named(put(m, rbox(.5, .02, .98, .01, mat(0xc98d4f, { roughness: .35 })), 0, .01, 0), 'أرضيّة الملعب');
  [-.27, .27].forEach(x => named(put(m, rbox(.04, .03, .98, .01, mat(0x5a4636, { roughness: .6 })), x, .015, 0), 'أرضيّة الملعب'));
  const prof = [[0, 0], [.28, 0], [.34, .12], [.38, .25], [.3, .45], [.17, .6], [.15, .66], [.2, .78], [.21, .86], [.16, .95], [.05, .995], [0, 1]]
    .map(([r, y]) => new THREE.Vector2(r * .085, y * .17));
  const pinG = new THREE.LatheGeometry(prof, 18), stripeG = new THREE.TorusGeometry(.0153, .0042, 6, 18);
  const pinM = mat(0xf7f5f0, { roughness: .3 }), redM = mat(0xd23a3a, { roughness: .4 });
  const pins = [];
  const base = [];
  [[0, -.2], [-.04, -.27], [.04, -.27], [-.08, -.34], [0, -.34], [.08, -.34], [-.12, -.41], [-.04, -.41], [.04, -.41], [.12, -.41]].forEach(([x, z]) => {
    const p = named(new THREE.Group(), 'الأهداف'); put(m, p, x, .02, z);
    p.add(new THREE.Mesh(pinG, pinM));
    const st = put(p, new THREE.Mesh(stripeG, redM), 0, .118, 0); st.rotation.x = PI / 2;
    pins.push(p); base.push(V(x, .02, z));
  });
  const bl = named(put(m, ball(.055, mat(0x3a1f5e, { roughness: .15, metalness: .2 }), 24), 0, .075, .4), 'الكرة');
  put(bl, ball(.01, mat(0x111111), 8), 0, .045, .03);
  const fall = pins.map((p, i) => ({ delay: 0, dir: 0, dist: 0 }));
  return {
    update(dt, t) {
      const T = 5, u = mod(t, T), zHit = -.2;
      // ball rolls up the lane (towards the page top), then drops into the pit
      const zb = .4 - (u / 1.5) * (.4 - zHit + .05);
      if (u < 4) {
        bl.position.z = Math.max(-.47, zb); bl.rotation.x -= dt * 9;
        bl.position.y = Math.max(-.03, .075 - (zb < -.47 ? (-.47 - zb) * 1.5 : 0));
        bl.scale.setScalar(zb < -.56 ? .001 : 1);
      } else { bl.position.set(0, .075, .4); bl.scale.setScalar(Math.min(1, (u - 4) * 2 + .001)); }
      const th = u - 1.42;   // time since impact
      pins.forEach((p, i) => {
        const b = base[i], dx = b.x - 0, dz = b.z - zHit, d = Math.hypot(dx, dz);
        const k = clamp((th - d * 2.2) / .35, 0, 1);
        if (u < 4.2) {
          const ang = Math.atan2(dx * 1.6 + (i % 2 ? .2 : -.2), -.6 - Math.abs(dz));
          p.rotation.set(0, 0, 0);
          p.rotation.y = ang; p.rotateX(easeIO(k) * PI / 2);
          p.position.set(b.x + Math.sin(ang) * .05 * k, b.y + .025 * k, b.z + Math.cos(ang) * .05 * k);
        } else { p.rotation.set(0, 0, 0); p.position.set(b.x, b.y + .25 * (1 - easeIO(clamp((u - 4.2) / .7, 0, 1))), b.z); }
      });
    },
  };
}

/* ======================================================================== */
/* p64: ball down the slide (inclined plane) pushes the carton box          */
/* ======================================================================== */
/** U-shaped chute along a path in the x-y plane. */
function chute(path, w, wall, material, n = 80) {
  const prof = [[-w / 2, wall], [-w / 2, 0], [w / 2, 0], [w / 2, wall]];
  const pos = [], idx = [], P = V(), T = V(), N = V();
  for (let i = 0; i <= n; i++) {
    path.getPointAt(i / n, P); path.getTangentAt(i / n, T); N.set(T.y, -T.x, 0).normalize();
    prof.forEach(([z, o]) => pos.push(P.x + N.x * o, P.y + N.y * o, z));
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j, b = a + 4; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  material.side = THREE.DoubleSide; return new THREE.Mesh(geo, material);
}
function buildSlide(g, s) {
  const m = unit(g, s);
  named(put(m, rbox(1, .03, .5, .01, grassM()), 0, .015, 0), 'الأرض');
  const path = new THREE.CatmullRomCurve3([V(.27, .7, 0), V(.18, .6, 0), V(.02, .4, 0), V(-.14, .2, 0), V(-.24, .1, 0), V(-.3, .075, 0)], false, 'centripetal');
  named(put(m, chute(path, .12, .035, mat(0xd2352b, { roughness: .4 })), 0, 0, 0), 'المستوي المائل');
  const gm = mat(0x3d8a4a, { roughness: .5 });
  // platform, legs and ladder like the drawing
  put(m, rbox(.1, .02, .14, .005, gm), .31, .69, 0);
  [-.065, .065].forEach(z => { rod(m, V(.3, .02, z), V(.3, .69, z), .01, gm); rod(m, V(.42, .02, z), V(.34, .69, z), .01, gm); });
  for (let k = 1; k < 7; k++) { const y = k * .095; rod(m, V(.42 - y * .118, y, -.065), V(.42 - y * .118, y, .065), .007, gm); }
  [[-.18, .16], [-.24, .09]].forEach(([x, y]) => rod(m, V(x, .02, 0), V(x, y, 0), .008, gm));
  const box = named(put(m, rbox(.07, .06, .07, .006, mat(0xc79a62, { roughness: .8 })), -.37, .06, 0), 'صندوق الكرتون');
  put(box, rbox(.072, .008, .02, .002, mat(0x9b7443, { roughness: .8 })), 0, .03, 0);
  const light = mat(0xeef0f2, { roughness: .25, metalness: .5 }), heavy = mat(0x6b7178, { roughness: .25, metalness: .8 });
  const bl = named(put(m, ball(.03, light, 18), 0, 0, 0), 'الكرة الخفيفة');
  const marks = [mat(0xf2c230), mat(0x3a5fb0)].map((mm, i) => named(put(m, new THREE.Mesh(new THREE.BoxGeometry(.006, .004, .1), mm), -.4, .032, 0), i ? 'المسافة المقطوعة: الكرة الثقيلة' : 'المسافة المقطوعة: الكرة الخفيفة'));
  marks.forEach(k => { k.visible = false; });
  const L = path.getLength(), P = V(), T = V(), N = V();
  let run = 0, prev = -1;
  return {
    update(dt, t) {
      const C = 4.5, u = mod(t, C), r = Math.floor(t / C) % 2;
      if (r !== run || u < prev) { run = r; if (r === 0) marks.forEach(k => { k.visible = false; }); }
      prev = u;
      bl.material = r ? heavy : light; bl.userData.name = r ? 'الكرة الثقيلة' : 'الكرة الخفيفة';
      const slide = r ? .12 : .055;   // the heavier ball pushes the box further
      if (u < .5) { path.getPointAt(0, P); bl.position.set(P.x - .01, P.y + .03, 0); box.position.x = -.37; return; }
      const tt = u - .5, a = 1.3, sl = clamp(.5 * a * tt * tt, 0, L);   // accelerates down the slide (no initial speed)
      if (sl < L) {
        path.getPointAt(sl / L, P); path.getTangentAt(sl / L, T); N.set(T.y, -T.x, 0);
        bl.position.set(P.x + N.x * .03, P.y + N.y * .03, 0); bl.rotation.z += dt * 12; box.position.x = -.37;
      } else {
        const t2 = tt - Math.sqrt(2 * L / a), k = clamp(t2 / .8, 0, 1), d = slide * (1 - (1 - k) * (1 - k));
        box.position.x = -.37 - d; bl.position.x = Math.max(-.3 - .03, -.37 + .035 + .03 - d) ; bl.position.y = .075;
        if (k >= 1) { const mk = marks[r]; mk.visible = true; mk.position.x = -.37 - slide - .035; }
      }
    },
  };
}

/* ======================================================================== */
/* p67: a student raises a body from position 1 to position 2 (height h)   */
/* ======================================================================== */
function rock(r) {
  const geo = new THREE.IcosahedronGeometry(r, 1); const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 1 + .12 * Math.sin(i * 7.3) ; p.setXYZ(i, p.getX(i) * k * 1.25, p.getY(i) * k * .75, p.getZ(i) * k); }
  geo.computeVertexNormals(); return new THREE.Mesh(geo, mat(0x3c3c40, { roughness: .8, flatShading: true }));
}
function buildLift(g, s) {
  const m = unit(g, s);
  named(put(m, rbox(1, .02, .4, .008, mat(0x6f9e93, { roughness: .8 })), 0, .01, 0), 'سطح الأرض');
  const wood = mat(0xa8683a, { roughness: .7 });
  const stool = named(new THREE.Group(), 'كرسي'); put(m, stool, .14, 0, 0);
  put(stool, rbox(.22, .025, .16, .006, wood), 0, .255, 0);
  [[-.09, -.06], [.09, -.06], [-.09, .06], [.09, .06]].forEach(([x, z]) => put(stool, rbox(.022, .25, .022, .005, wood), x, .13, z));
  put(stool, rbox(.2, .015, .015, .004, wood), 0, .08, .06);
  const man = named(person(.74, { shirt: 0xa5344f, pants: 0x2a4f7a }), 'الطالب'); put(m, man, .15, .268, 0); man.rotation.y = -PI / 2;
  const rk = named(put(m, rock(.05), -.11, .06, 0), 'الجسم');
  const hT = .93, hB = .06;
  const pos1 = put(m, txt('الموضع الأول', .05), -.3, .05, .1), pos2 = put(m, txt('الموضع الثاني', .05), -.3, hT, .1);
  named(pos1, 'الموضع الأول'); named(pos2, 'الموضع الثاني');
  named(put(m, cyl(.003, .003, hT - hB, mat(0x222222), 6), -.11, (hT + hB) / 2, -.02), 'h: الارتفاع');
  put(m, txt('h', .06, { italic: true }), -.15, .5, 0);
  return {
    update(dt, t) {
      const C = 6, u = mod(t, C); let y, reach;
      if (u < 2.2) { const k = easeIO(u / 2.2); y = hB + (hT - hB) * k; reach = k; }        // lifting: the force does work
      else if (u < 3.2) { y = hT; reach = 1; }                                                 // held at position 2
      else { const tf = u - 3.2, ff = .5 * 3.6 * tf * tf; y = Math.max(hB, hT - ff); reach = Math.max(0, 1 - tf * 2); } // released: falls
      rk.position.y = y;
      const a = -1.4 - 1.3 * reach;
      man.armL.rotation.x = a; man.armR.rotation.x = a;
    },
  };
}

/* ======================================================================== */
/* p68 / p69: metal balls dropped on thin paper barriers                     */
/* ======================================================================== */
function paperTable(parent, x, { r, h, tear, lab, hLab }) {
  const tb = new THREE.Group(); put(parent, tb, x, 0, 0);
  const leg = mat(0x9aa3a6, { metalness: .5, roughness: .35 }), TOP = .26, W = .36, D = .26;
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => named(put(tb, cyl(.014, .014, TOP, leg, 10), a * (W / 2 - .02), TOP / 2, b * (D / 2 - .02)), 'الطاولة'));
  [[0, -D / 2, W, .012], [0, D / 2, W, .012]].forEach(([xx, z, w, d]) => named(put(tb, new THREE.Mesh(new THREE.BoxGeometry(w, .012, d), leg), xx, TOP, z), 'الطاولة'));
  [-W / 2, W / 2].forEach(xx => named(put(tb, new THREE.Mesh(new THREE.BoxGeometry(.012, .012, D), leg), xx, TOP, 0), 'الطاولة'));
  const pm = mat(0xfbfbf7, { roughness: .9, side: THREE.DoubleSide });
  const flaps = [-1, 1].map(sg => {
    const f = named(new THREE.Group(), 'الحاجز الورقي'); put(tb, f, 0, TOP + .004, sg * D / 2);
    put(f, new THREE.Mesh(new THREE.BoxGeometry(W, .003, D / 2), pm), 0, 0, -sg * D / 4); f.sg = sg; return f;
  });
  const bm = mat(0xc9ced3, { metalness: .9, roughness: .2 });
  const b = named(put(tb, ball(r, bm, 20), 0, TOP + h + r, 0), lab);
  put(tb, cyl(.002, .002, h, mat(0x555555), 5), -.0, TOP + h / 2 + .003, -.03);
  return { b, flaps, TOP, r, h, tear };
}
function buildPaper(g, s, cfg) {
  const m = unit(g, s);
  named(put(m, rbox(1, .02, .4, .008, mat(0x5e8f4e, { roughness: .85 })), 0, .01, 0), 'الأرض');
  named(put(m, rbox(1, .03, .02, .006, mat(0x6b4a33, { roughness: .8 })), 0, .17, -.17), 'الأرض');
  const sides = cfg.map(c => {
    const T = paperTable(m, c.x, c);
    put(m, txt(c.mTxt[0], .06, { italic: true, sub: c.mTxt[1] }), c.x + .06, T.TOP + c.h + c.r + .03, 0);
    put(m, txt(c.hTxt[0], .055, { italic: true, sub: c.hTxt[1] }), c.x - .07, T.TOP + c.h / 2, 0);
    return T;
  });
  const g2 = 3.6;
  return {
    update(dt, t) {
      const C = 4.6, u = mod(t, C);
      sides.forEach(S => {
        const top = S.TOP + .004 + S.r, y0 = S.TOP + S.h + S.r;
        const tf = u - .8, fall = tf > 0 ? .5 * g2 * tf * tf : 0, tHit = Math.sqrt(2 * S.h / g2);
        let y = y0 - fall, flap = 0;
        if (u > 4.1) { y = y0; flap = 0; S.b.scale.setScalar(Math.min(1, (u - 4.1) * 3 + .02)); }
        else {
          S.b.scale.setScalar(1);
          if (tf > tHit) {
            const ta = tf - tHit;
            if (S.tear) { flap = Math.min(1.35, ta * 9); y = Math.max(S.r + .02, top - .5 * g2 * ta * ta - Math.sqrt(2 * g2 * S.h) * .5 * ta); }
            else { flap = .14 * Math.exp(-ta * 5) * Math.cos(ta * 22) ; y = top - flap * .06; }
          }
        }
        S.b.position.y = y;
        S.flaps.forEach(f => { f.rotation.x = f.sg * -flap; });
      });
    },
  };
}

/* ======================================================================== */
/* p70: three balls on the steps (أفكّر)                                    */
/* ======================================================================== */
function buildSteps(g, s) {
  const m = unit(g, s);
  const gm = mat(0xc4e3a0, { roughness: .7 }), h = .22;
  named(put(m, rbox(.67, h, .3, .01, gm), -.115, h / 2, 0), 'درجة');
  named(put(m, rbox(.37, h, .3, .01, gm), -.265, h * 1.5, 0), 'درجة');
  const b1 = named(put(m, ball(.042, mat(0xe2522e, { roughness: .35 })), -.28, 2 * h + .042, 0), 'الجسم m');
  const b2 = named(put(m, ball(.055, mat(0x7b2b9a, { roughness: .35 })), -.03, h + .055, 0), 'الجسم 2m');
  const b3 = named(put(m, ball(.042, mat(0x2a8ad8, { roughness: .35 })), .1, h + .042, 0), 'الجسم m');
  put(m, txt('m', .06, { italic: true }), -.36, 2 * h + .07, 0);
  put(m, txt('2m', .06, { italic: true }), -.03, h + .14, 0);
  put(m, txt('m', .06, { italic: true }), .1, h + .12, 0);
  const dk = mat(0x222222);
  [[0, h], [h, 2 * h]].forEach(([a, b]) => {
    named(put(m, cyl(.003, .003, b - a - .01, dk, 5), .32, (a + b) / 2, 0), 'h: الارتفاع');
    put(m, txt('h', .06, { italic: true }), .36, (a + b) / 2, 0);
  });
  [0, h, 2 * h].forEach(y => put(m, new THREE.Mesh(new THREE.BoxGeometry(.06, .003, .003), dk), .32, y + .002, 0));
  const balls = [b1, b2, b3];
  return { update(dt, t) { balls.forEach((b, i) => { b.rotation.y += dt * (.6 + i * .2); }); } };
}

/* ======================================================================== */
/* p70: the bow and the arrow (النشّاب)                                     */
/* ======================================================================== */
function buildBow(g, s) {
  const m = unit(g, s);
  const bowM = mat(0x2b2b2e, { roughness: .4 }), wood = mat(0x8c5a32, { roughness: .6 });
  const GX = .26, GY = .3, LIMB = .27;
  const bow = named(new THREE.Group(), 'القوس'); put(m, bow, GX, GY, 0);
  put(bow, cyl(.016, .016, .07, wood, 10), 0, 0, 0);
  const limbs = [1, -1].map(sg => {
    const l = put(bow, new THREE.Group(), 0, sg * .035, 0);
    smoothWire(l, [V(0, 0, 0), V(-.02, sg * .1, 0), V(-.06, sg * .19, 0), V(-.11, sg * LIMB, 0)], .009, bowM, 20, 6);
    l.sg = sg; return l;
  });
  const strM = mat(0xeeeeee, { roughness: .5 });
  const strA = named(put(m, cyl(.003, .003, 1, strM, 5), 0, 0, 0), 'الوتر'), strB = named(put(m, cyl(.003, .003, 1, strM, 5), 0, 0, 0), 'الوتر');
  const arr = named(new THREE.Group(), 'النشّاب'); m.add(arr);
  put(arr, cylX(.006, .46, mat(0xc9a46a, { roughness: .6 }), 8), .23, 0, 0);
  put(arr, new THREE.Mesh(new THREE.ConeGeometry(.014, .045, 10), mat(0x777c82, { metalness: .8, roughness: .3 })), .475, 0, 0).rotation.z = -PI / 2;
  [0, 1].forEach(k => { const f = put(arr, new THREE.Mesh(new THREE.BoxGeometry(.05, .025, .002), mat(0xd23a3a)), .035, 0, 0); f.rotation.x = k * PI / 2; });
  const hand = named(put(m, ball(.028, mat(0xe2a982, { roughness: .6 }), 12), 0, GY, 0), 'اليد');
  const tipA = V(), tipB = V(), nock = V(), tmp = V(), dir = V();
  const setStr = (mesh, a, b) => { dir.subVectors(b, a); mesh.scale.y = dir.length(); mesh.position.copy(a).addScaledVector(dir, .5); mesh.quaternion.setFromUnitVectors(tmp.set(0, 1, 0), dir.normalize()); };
  return {
    update(dt, t) {
      const C = 3.2, u = mod(t, C);
      let pull, flyX = null;
      if (u < 1.3) pull = easeIO(u / 1.3);
      else if (u < 1.8) pull = 1;
      else { const tr = u - 1.8; pull = Math.exp(-tr * 14) * Math.cos(tr * 40); flyX = tr * 2.6; }
      pull = Math.max(-.08, pull);
      limbs.forEach(l => { l.rotation.z = -l.sg * .28 * Math.max(0, pull); });   // the limbs bend: elastic potential energy stored
      limbs.forEach(l => { const a = l.rotation.z; tipA.set(-.11, l.sg * LIMB, 0).applyAxisAngle(tmp.set(0, 0, 1), a); tipA.y += l.sg * .035; l.tip = l.tip || V(); l.tip.set(GX + tipA.x, GY + tipA.y, 0); });
      tipB.copy(limbs[1].tip); tipA.copy(limbs[0].tip);
      nock.set(GX - .11 - .26 * pull, GY, 0);
      setStr(strA, tipA, nock); setStr(strB, nock, tipB);
      hand.position.copy(nock).x -= .02; hand.visible = flyX === null;
      if (flyX === null) { arr.position.set(nock.x, GY, 0); arr.scale.setScalar(u < .25 ? Math.max(.01, u * 4) : 1); }
      else { arr.position.set(GX - .11 + flyX, GY, 0); arr.scale.setScalar(flyX > .5 ? .001 : 1); }
    },
  };
}

/* ======================================================================== */
/* p70: a spring pressed between two fingers                                 */
/* ======================================================================== */
function helixGeo(R, len, turns, r) {
  const pts = [], n = turns * 16;
  for (let i = 0; i <= n; i++) { const k = i / n, a = TAU * turns * k; pts.push(V(-len / 2 + len * k, R * Math.cos(a), R * Math.sin(a))); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, r, 6, false);
}
function buildSpringHands(g, s) {
  const m = unit(g, s);
  const sk = mat(0xe8b48e, { roughness: .6 });
  const L0 = .2;
  const spr = named(put(m, new THREE.Mesh(helixGeo(.03, L0, 9, .004), mat(0xb8bec4, { metalness: .9, roughness: .25 })), 0, .1, 0), 'النابض');
  const hands = [-1, 1].map(sg => {
    const h = named(new THREE.Group(), 'اليد'); m.add(h);
    put(h, capsule(.04, .16, sk), sg * .17, 0, 0).rotation.z = PI / 2;
    put(h, rbox(.08, .07, .07, .025, sk), sg * .07, 0, 0);
    put(h, capsule(.014, .04, sk), sg * .015, .01, 0).rotation.z = PI / 2;
    h.position.y = .1; h.sg = sg; return h;
  });
  return {
    update(dt, t) {
      const k = .5 - .5 * Math.cos(t * 2.4), L = L0 * (1 - .4 * k);   // pressing shortens the spring, releasing restores it
      spr.scale.x = L / L0;
      hands.forEach(h => { h.position.x = h.sg * (L / 2 + .01); });
    },
  };
}

/* ======================================================================== */
/* p71: a ball falls from the trunk: Ep turns into Ek, the sum stays        */
/* ======================================================================== */
function buildTrunkFall(g, s) {
  const m = unit(g, s);
  named(put(m, rbox(1, .03, .35, .01, grassM()), 0, .015, 0), 'سطح الأرض');
  const bark = mat(0x8a5530, { roughness: .9 });
  const trunk = named(new THREE.Group(), 'جذع الشجرة'); put(m, trunk, -.28, 0, 0);
  put(trunk, cyl(.1, .115, .62, bark, 18), 0, .34, 0);
  put(trunk, cyl(.1, .1, .012, mat(0xc79a62, { roughness: .8 }), 18), 0, .655, 0);
  for (let k = 0; k < 5; k++) { const r = put(trunk, new THREE.Mesh(new THREE.ConeGeometry(.035, .12, 6), bark), Math.cos(k * 1.3) * .11, .05, Math.sin(k * 1.3) * .11); r.rotation.z = -Math.cos(k * 1.3) * .6; r.rotation.x = Math.sin(k * 1.3) * .6; }
  const man = named(person(.46), 'الطالب'); put(m, man, -.3, .66, 0); man.rotation.y = PI / 2;
  man.armL.rotation.x = man.armR.rotation.x = -1.45;
  const BX = -.1, Y0 = 1.02, Y1 = .1;
  const b = named(put(m, ball(.038, mat(0xe8892e, { roughness: .5 }), 18), BX, Y0, 0), 'الكرة');
  put(b, new THREE.Mesh(new THREE.TorusGeometry(.038, .003, 4, 24), mat(0x9a4f12)), 0, 0, 0).rotation.y = PI / 2;
  const ep = bar(m, .24, .05, .05, .5, 0x2f6fb5, 'الطاقة الكامنة الثقالية EP');
  const ek = bar(m, .34, .05, .05, .5, 0xd8352a, 'الطاقة الحركية EK');
  put(m, txt('E', .06, { italic: true, sub: 'P' }), .24, -.0, .13);
  put(m, txt('E', .06, { italic: true, sub: 'K' }), .34, -.0, .13);
  const gg = 2.3;
  return {
    update(dt, t) {
      const C = 4.4, u = mod(t, C); let y;
      if (u < 1) y = Y0;
      else { const tf = u - 1; y = Math.max(Y1, Y0 - .5 * gg * tf * tf); }
      if (u > 3.6) y = Y1 + (Y0 - Y1) * easeIO((u - 3.6) / .8);
      b.position.y = y; if (u > 1 && u < 3.6) b.rotation.z -= dt * 3;
      const k = clamp((y - Y1) / (Y0 - Y1), 0, 1);
      ep.set(k); ek.set(u > 3.6 ? 0 : 1 - k);           // E = EP + EK = const
    },
  };
}

/* ======================================================================== */
/* p72: roller coaster: the car runs from (أ) through (ب) to (ج)            */
/* ======================================================================== */
function buildCoaster(g, s) {
  const m = unit(g, s);
  const K = .0161;   // unit per metre (30 m drawn as 0.48 of the figure width)
  named(put(m, rbox(1, .025, .3, .01, grassM()), 0, .0125, 0), 'سطح الأرض');
  const H = [[-.5, 18], [-.44, 19.6], [-.376, 20], [-.31, 18], [-.24, 14], [-.17, 11], [-.1, 10], [-.03, 12], [.05, 18], [.13, 26.5], [.2, 30], [.27, 27.5], [.35, 22], [.43, 17.5], [.5, 15]];
  const curve = new THREE.CatmullRomCurve3(H.map(([x, h]) => V(x, h * K + .025, 0)), false, 'centripetal');
  named(put(m, new THREE.Mesh(new THREE.TubeGeometry(curve, 160, .011, 8, false), mat(0x55585d, { roughness: .45, metalness: .3 })), 0, 0, 0), 'السّكّة المتعرّجة الملساء');
  const wm = mat(0xf2efe8, { roughness: .6 }), P = V(), Tg = V();
  for (let k = 0; k <= 12; k++) {
    const x = -.46 + k * .077; let best = 0, bd = 9;
    for (let i = 0; i <= 200; i++) { curve.getPointAt(i / 200, P); const d = Math.abs(P.x - x); if (d < bd) { bd = d; best = P.y; } }
    named(rod(m, V(x, .025, -.03), V(x, best - .012, -.03), .006, wm, 6), 'الدّعامات');
    if (k % 2 === 0 && k < 12) named(rod(m, V(x, .025, -.03), V(x + .077, best * .7, -.03), .004, wm, 6), 'الدّعامات');
  }
  // find point (أ): the highest point
  let uA = 0, yA = -1;
  for (let i = 0; i <= 400; i++) { curve.getPointAt(i / 400, P); if (P.y > yA) { yA = P.y; uA = i / 400; } }
  const car = named(new THREE.Group(), 'العربة'); m.add(car);
  const red = mat(0xe0582e, { roughness: .4 });
  put(car, rbox(.075, .026, .045, .008, red), 0, .03, 0);
  put(car, rbox(.02, .02, .04, .006, mat(0xf2c230, { roughness: .4 })), -.02, .046, 0);
  put(car, rbox(.02, .02, .04, .006, mat(0xf2c230, { roughness: .4 })), .015, .046, 0);
  [-.025, .025].forEach(x => [-.02, .02].forEach(z => put(car, cylZ(.008, .006, mat(0x222222), 10), x, .016, z)));
  [['أ', .2], ['ب', -.1], ['ج', -.376]].forEach(([l, x]) => {
    let y = 0; for (let i = 0; i <= 200; i++) { curve.getPointAt(i / 200, P); if (Math.abs(P.x - x) < .006) y = P.y; }
    named(put(m, txt(`(${l})`, .06), x, y + .1, 0), `النقطة (${l})`);
  });
  const ep = bar(m, .4, .12, .035, .22, 0x2f6fb5, 'الطاقة الكامنة الثقالية EP');
  const ek = bar(m, .46, .12, .035, .22, 0xd8352a, 'الطاقة الحركية EK');
  put(m, txt('E', .045, { italic: true, sub: 'P' }), .4, -.01, .19); put(m, txt('E', .045, { italic: true, sub: 'K' }), .46, -.01, .19);
  const L = curve.getLength();
  let uu = uA - .002, hold = 0;
  return {
    update(dt, t) {
      if (hold > 0) { hold -= dt; if (hold <= 0) uu = uA - .002; car.scale.setScalar(hold > .6 ? .001 : clamp(1 - hold / .6, .001, 1)); }
      else {
        curve.getPointAt(uu, P); const hm = (P.y - .025) / K;
        const v = Math.sqrt(Math.max(.8, 2 * 10 * (30 - hm)));          // E = EP + EK conserved on the smooth track
        uu -= v * K * .55 * dt / L;
        if (uu <= .002) { uu = .002; hold = 1.4; }
        car.scale.setScalar(1);
      }
      curve.getPointAt(uu, P); curve.getTangentAt(uu, Tg);
      car.position.copy(P); car.rotation.z = Math.atan2(Tg.y, Tg.x);
      const hm = (P.y - .025) / K;
      ep.set(hm / 30); ek.set(1 - hm / 30);
    },
  };
}

/* ======================================================================== */
/* p73: Hind on the swing between (أ), (ب) and (ج)                           */
/* ======================================================================== */
function buildSwing(g, s) {
  const m = unit(g, s);
  named(put(m, rbox(1, .02, .4, .008, grassM()), 0, .01, 0), 'سطح الأرض');
  const steel = mat(0x4a4d52, { roughness: .45, metalness: .4 }), red = mat(0xd8352a, { roughness: .45 });
  const PX = -.05, PY = .66, LEN = .41;
  [-.13, .13].forEach(z => {
    named(rod(m, V(PX, PY, z), V(-.36, .02, z), .012, steel), 'هيكل الأرجوحة');
    named(rod(m, V(PX, PY, z), V(.26, .02, z), .012, steel), 'هيكل الأرجوحة');
    named(rod(m, V(-.24, .3, z), V(.15, .3, z), .01, red), 'هيكل الأرجوحة');
  });
  named(put(m, cylZ(.016, .32, red, 12), PX, PY, 0), 'هيكل الأرجوحة');
  const sw = named(new THREE.Group(), 'الأرجوحة'); put(m, sw, PX, PY, 0);
  const rope = mat(0x9a9690, { roughness: .6 });
  [-.045, .045].forEach(z => put(sw, cyl(.003, .003, LEN, rope, 5), 0, -LEN / 2, z));
  put(sw, rbox(.09, .012, .11, .004, mat(0x8a5530)), 0, -LEN, 0);
  const girl = named(person(.26, { shirt: 0xf08fa8, pants: 0x3e6fb0, hair: 0x7a4a24 }), 'هند'); put(sw, girl, 0, -LEN - .125, 0);
  girl.rotation.y = -PI / 2; girl.legL.rotation.x = girl.legR.rotation.x = -1.4; girl.armL.rotation.x = girl.armR.rotation.x = -2.6;
  const A0 = 1.0, T = 2.6;
  [['أ', A0], ['ب', 0], ['ج', -A0]].forEach(([l, a]) => named(put(m, txt(`(${l})`, .055), PX + Math.sin(a) * (LEN + .07), PY - Math.cos(a) * (LEN + .07) - .04, .08), `النقطة (${l})`));
  const yb = PY - LEN, ya = PY - LEN * Math.cos(A0);
  named(put(m, cyl(.003, .003, ya - yb, red, 5), .42, (ya + yb) / 2, 0), 'h: الارتفاع');
  put(m, txt('h', .06, { italic: true, color: '#c62828' }), .46, (ya + yb) / 2, 0);
  return { update(dt, t) { sw.rotation.z = A0 * Math.cos(TAU * t / T); } };
}

/* ======================================================================== */
/* p75: energy conversion: input energy -> machine -> useful + wasted heat  */
/* ======================================================================== */
function flatArrow(len, w, color) {
  const sh = new THREE.Shape();
  sh.moveTo(0, -w / 2); sh.lineTo(len * .55, -w / 2); sh.lineTo(len * .55, -w); sh.lineTo(len, 0); sh.lineTo(len * .55, w); sh.lineTo(len * .55, w / 2); sh.lineTo(0, w / 2); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: .012, bevelEnabled: false }); geo.rotateX(-PI / 2);
  return new THREE.Mesh(geo, mat(color, { roughness: .5 }));
}
function buildConversion(g, s) {
  const m = unit(g, s);
  const MZ = -.07;
  const mac = named(new THREE.Group(), 'الآلة تحوّل الطّاقة'); put(m, mac, -.01, 0, MZ);
  const yel = mat(0xf4c242, { roughness: .55 }), yel2 = mat(0xe0a92c, { roughness: .55 });
  put(mac, rbox(.19, .08, .13, .01, yel), 0, .04, 0);
  for (let k = 0; k < 3; k++) { const r = put(mac, cyl(.04, .04, .13, yel2, 3), -.06 + k * .06, .095, 0); r.rotation.x = PI / 2; r.rotation.y = PI / 2; }
  for (let k = 0; k < 3; k++) {
    put(mac, rbox(.05, .05, .05, .008, mat(0xcfd6e6, { roughness: .5 })), -.065 + k * .065, .03, .085);
    put(mac, new THREE.Mesh(new THREE.BoxGeometry(.03, .022, .004), mat(0x5b5fa8, { roughness: .3 })), -.065 + k * .065, .04, .112);
  }
  const teal = 0x2bb3a5;
  named(put(m, flatArrow(.08, .025, teal), .24, .01, MZ), 'الطّاقة الدّاخلة').rotation.y = PI;
  named(put(m, flatArrow(.08, .025, teal), -.13, .01, MZ), 'الطّاقة الخارجة المفيدة').rotation.y = PI;
  named(put(m, flatArrow(.06, .025, teal), 0, .01, .0), 'طاقة حراريّة غير مفيدة').rotation.y = -PI / 2;
  const gold = mat(0xf2b53a, { roughness: .35, emissive: 0xf2b53a, emissiveIntensity: .25 }), hot = mat(0xe8503a, { roughness: .4, emissive: 0xe8503a, emissiveIntensity: .25 });
  const pIn = [], pOut = [], pHeat = [];
  for (let k = 0; k < 8; k++) pIn.push(named(put(m, ball(.014, gold, 10), 0, .05, MZ), 'الطّاقة الدّاخلة'));
  for (let k = 0; k < 6; k++) pOut.push(named(put(m, ball(.014, gold, 10), 0, .05, MZ), 'الطّاقة الخارجة المفيدة'));
  for (let k = 0; k < 3; k++) pHeat.push(named(put(m, ball(.013, hot, 10), 0, .05, 0), 'طاقة حراريّة غير مفيدة'));
  return {
    update(dt, t) {
      pIn.forEach((p, i) => { const k = mod(t * .35 + i / pIn.length, 1); p.position.x = .4 - .3 * k; p.position.y = .05 + .01 * Math.sin(k * 12); });
      pOut.forEach((p, i) => { const k = mod(t * .35 + i / pOut.length, 1); p.position.x = -.11 - .25 * k; p.position.y = .05 + .01 * Math.sin(k * 12); });
      pHeat.forEach((p, i) => { const k = mod(t * .3 + i / pHeat.length, 1); p.position.set(Math.sin(k * 9 + i) * .015, .05 + .07 * k, .0 + .15 * k); p.scale.setScalar(1 - k * .7); });
      mac.position.y = .0015 * Math.sin(t * 40);
    },
  };
}

/* ======================================================================== */
/* p76: wind turbines (photo)                                                */
/* ======================================================================== */
function buildWind(g, s) {
  const m = unit(g, s);
  named(put(m, rbox(1, .02, .5, .008, mat(0xb9b45a, { roughness: .9 })), 0, .01, 0), 'حقل');
  const white = mat(0xf4f6f7, { roughness: .4 });
  const ts = [[-.18, 0, .66, .28], [.14, -.12, .4, .16], [.32, -.18, .28, .11]].map(([x, z, H, R]) => put(m, turbine(H, R, white), x, .02, z));
  return { update(dt) { ts.forEach((t, i) => { t.rot.rotation.z -= dt * (1.6 + i * .5); }); } };
}

/* ======================================================================== */
/* p83: wooden cube floating in a water basin, forces w and B               */
/* ======================================================================== */
function buildFloat(g, s) {
  const m = unit(g, s);
  const blue = mat(0x6cc0e8, { roughness: .4 });
  named(put(m, rbox(.82, .02, .3, .008, blue), 0, .01, 0), 'الحوض');
  [-1, 1].forEach(sg => { const w = named(put(m, rbox(.02, .3, .3, .008, blue), sg * .41, .15, 0), 'الحوض'); w.rotation.z = -sg * .1; });
  named(put(m, rbox(.8, .03, .02, .008, blue), 0, .03, -.14), 'الحوض');
  named(put(m, new THREE.Mesh(new THREE.BoxGeometry(.8, .21, .28), basic(0x9fd8d0, { opacity: .5 })), 0, .125, 0), 'الماء');
  const cube = named(new THREE.Group(), 'مكعّب من الخشب'); put(m, cube, -.12, .2, 0);
  put(cube, rbox(.14, .14, .14, .01, mat(0xa0683e, { roughness: .8 })), 0, 0, 0);
  put(cube, ball(.01, mat(0xd8352a)), 0, .01, .072); put(cube, ball(.01, mat(0x2f9a4a)), 0, -.03, .072);
  const B = named(put(cube, arrow(0x222222, .1, .18), 0, .01, .075), 'B: قوّة دافعة أرخميدس');
  const w = named(put(cube, arrow(0x222222, .1, .18), 0, -.03, .075), 'w: قوّة الثّقل'); w.rotation.z = PI;
  put(cube, txt('B', .05, { italic: true }), .04, .15, .08); put(cube, txt('w', .05, { italic: true }), .04, -.15, .08);
  return { update(dt, t) { cube.position.y = .2 + .006 * Math.sin(t * 1.8); cube.rotation.z = .02 * Math.sin(t * 1.3); } };
}

/* ======================================================================== */
export default {
  62: [{ u: .304, v: .796, w: .415, lab: 'energy', label: 'مصادر الطّاقة', build: buildIsland }],
  63: [{ u: .491, v: .271, w: .559, lab: 'kinetic', label: 'لعبة البولينغ: الكرة تصطدم بالأهداف', build: buildBowling }],
  64: [{ u: .264, v: .679, w: .310, lab: 'kinetic', label: 'الكرة على المستوي المائل وصندوق الكرتون', build: buildSlide }],
  67: [{ u: .278, v: .775, w: .365, lab: 'potential', label: 'رفع جسم إلى ارتفاع h', build: buildLift }],
  68: [{
    u: .323, v: .708, w: .428, lab: 'potential', label: 'كرتان مختلفتان بالكتلة تسقطان من الارتفاع نفسه',
    build: (g, s) => buildPaper(g, s, [
      { x: -.27, r: .03, h: .27, tear: false, lab: 'الكرة المعدنيّة m1', mTxt: ['m', '1'], hTxt: ['h', ''] },
      { x: .25, r: .042, h: .27, tear: true, lab: 'الكرة المعدنيّة m2', mTxt: ['m', '2'], hTxt: ['h', ''] },
    ]),
  }],
  69: [{
    u: .323, v: .435, w: .428, lab: 'potential', label: 'كرة واحدة تسقط من ارتفاعين مختلفين',
    build: (g, s) => buildPaper(g, s, [
      { x: -.27, r: .03, h: .19, tear: false, lab: 'الكرة المعدنيّة m1', mTxt: ['m', '1'], hTxt: ['h', '1'] },
      { x: .25, r: .03, h: .33, tear: true, lab: 'الكرة المعدنيّة m1', mTxt: ['m', '1'], hTxt: ['h', '2'] },
    ]),
  }],
  70: [
    { u: .310, v: .537, w: .356, lab: 'potential', label: 'ثلاثة أجسام على الدّرج', build: buildSteps },
    { u: .224, v: .728, w: .257, lab: 'potential', label: 'القوس والنّشّاب', build: buildBow },
    { u: .225, v: .865, w: .254, lab: 'potential', label: 'النّابض', build: buildSpringHands },
  ],
  71: [{ u: .290, v: .532, w: .391, lab: 'energy', label: 'تحوّل الطّاقة الكامنة إلى طاقة حركيّة', build: buildTrunkFall }],
  72: [{ u: .300, v: .590, w: .382, lab: 'energy', label: 'عربة على سكّة متعرّجة ملساء', build: buildCoaster }],
  73: [{ u: .310, v: .495, w: .380, lab: 'energy', label: 'هند على الأرجوحة', build: buildSwing }],
  75: [{ u: .487, v: .580, w: .775, lab: 'energy', label: 'كفاءة تحويل الطّاقة', build: buildConversion }],
  76: [{ u: .774, v: .215, w: .260, lab: 'energy', label: 'طاقة الرّياح', build: buildWind }],
  83: [{ u: .250, v: .864, w: .309, label: 'مكعّب من الخشب يطفو على الماء', build: buildFloat }],
};
