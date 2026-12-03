// Pop-up models for Unit 3 «الأمواج والاهتزازات» (pages 86-105): vibrating motion (88-91), waves and their properties
// (92-103) and the unit questions (104-105). Contract: README.md in this folder. Models are built in "unit" space
// (figure width = 1, origin on the page at the figure centre, +y up out of the paper, +z towards the page bottom).
// Waves travel while every point of the medium only oscillates in place; ropes, springs and water are single deforming meshes.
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
function rod(parent, a, b, r, material, seg = 8) {
  const d = V().subVectors(b, a), m = cyl(r, r, d.length(), material, seg);
  m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); parent.add(m); return m;
}
function arrow(color, len, thick) { const a = makeArrow(color, thick); a.setLen(len); return a; }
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
const mod = (a, b) => ((a % b) + b) % b;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

/**
 * A tube through n points that can be moved every frame (rope, string, slinky) - one mesh, no per-frame allocation.
 * Fill tube.pts[i] then call tube.update(). ref: a direction never parallel to the tube (frames are built from it).
 */
function dynTube(n, r, material, radial = 8, ref = V(0, 0, 1)) {
  const pts = Array.from({ length: n }, () => V());
  const pos = new Float32Array(n * (radial + 1) * 3), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const idx = [];
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, material); mesh.frustumCulled = false;
  const T = V(), N = V(), B = V(), alt = V(1, 0, 0);
  const cs = Array.from({ length: radial + 1 }, (_, j) => [Math.cos(j / radial * TAU), Math.sin(j / radial * TAU)]);
  function update() {
    for (let i = 0; i < n; i++) {
      T.subVectors(pts[Math.min(i + 1, n - 1)], pts[Math.max(i - 1, 0)]).normalize();
      N.crossVectors(T, ref); if (N.lengthSq() < 1e-6) N.crossVectors(T, alt); N.normalize(); B.crossVectors(N, T);
      const p = pts[i];
      for (let j = 0; j <= radial; j++) {
        const k = (i * (radial + 1) + j) * 3, [c, s] = cs[j];
        pos[k] = p.x + r * (c * N.x + s * B.x); pos[k + 1] = p.y + r * (c * N.y + s * B.y); pos[k + 2] = p.z + r * (c * N.z + s * B.z);
      }
    }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
  }
  return { mesh, pts, update };
}
/** Static helix along +x, centred, length len. */
function helixGeo(R, len, turns, r) {
  const pts = [], n = Math.round(turns * 16);
  for (let i = 0; i <= n; i++) { const k = i / n, a = TAU * turns * k; pts.push(V(-len / 2 + len * k, R * Math.cos(a), R * Math.sin(a))); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, r, 6, false);
}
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
  const head = put(g, ball(.085 * H, sm, 18), 0, leg + .42 * H, 0);
  put(head, ball(.089 * H, mat(hair, { roughness: .8 }), 16), 0, .025 * H, -.014 * H).scale.set(1, .8, 1);
  g.armL = mk(-.14 * H, leg + .29 * H, .033 * H, .36 * H, tm); g.armR = mk(.14 * H, leg + .29 * H, .033 * H, .36 * H, tm);
  return g;
}
/** A hand at the end of a forearm coming from -x. */
function hand(skin = 0xe8b48e) {
  const h = named(new THREE.Group(), 'اليد'), sk = mat(skin, { roughness: .6 });
  put(h, capsule(.035, .14, sk), -.12, 0, 0).rotation.z = PI / 2;
  put(h, rbox(.07, .065, .065, .025, sk), -.02, 0, 0);
  put(h, capsule(.013, .03, sk), .02, .03, .02).rotation.z = PI / 2;
  return h;
}
const steel = () => mat(0xb8bec4, { metalness: .85, roughness: .28 });

/* ======================================================================== */
/* p88: a body hanging from a spring (photo)                                 */
/* ======================================================================== */
function buildSpringStand(g, s) {
  const m = unit(g, s);
  const met = mat(0x8e959b, { metalness: .7, roughness: .3 });
  named(put(m, rbox(.5, .02, .3, .008, mat(0x6c6f72, { roughness: .5 })), -.08, .01, 0), 'الحامل');
  named(put(m, cyl(.012, .012, .82, met, 10), -.16, .41, 0), 'الحامل');
  named(rod(m, V(-.16, .8, 0), V(.12, .8, 0), .009, met), 'الحامل');
  const TOP = .78, L0 = .25;
  const spr = named(put(m, new THREE.Mesh(helixGeo(.035, L0, 12, .004), steel()), .12, 0, 0), 'النّابض'); spr.rotation.z = PI / 2;
  const body = named(new THREE.Group(), 'الجسم المهتزّ'); put(m, body, .12, 0, 0);
  put(body, cyl(.05, .05, .1, mat(0x3b3f44, { metalness: .6, roughness: .35 }), 20), 0, -.05, 0);
  put(body, new THREE.Mesh(new THREE.TorusGeometry(.02, .004, 6, 16), met), 0, .012, 0);
  const Y0 = .4, A = .07, T = 1.3;
  return {
    update(dt, t) {
      const yb = Y0 + A * Math.cos(TAU * t / T), L = TOP - yb;   // oscillates up and down about the equilibrium position
      spr.scale.x = L / L0; spr.position.y = (TOP + yb) / 2; body.position.y = yb - .02;
    },
  };
}

/* ======================================================================== */
/* p88: wall clock with its pendulum (photo)                                 */
/* ======================================================================== */
function buildClock(g, s) {
  const m = unit(g, s);
  const wood = mat(0x5a1f16, { roughness: .45 }), brass = mat(0xd8b25a, { metalness: .9, roughness: .25 });
  const clk = named(new THREE.Group(), 'السّاعة'); m.add(clk);
  put(clk, rbox(.44, 1.0, .1, .03, wood), 0, .5, -.04);
  put(clk, rbox(.5, .08, .14, .03, wood), 0, 1.02, -.04);
  put(clk, rbox(.5, .06, .14, .03, wood), 0, .03, -.04);
  put(clk, cylZ(.17, .03, brass, 32), 0, .8, .02);
  put(clk, cylZ(.15, .035, mat(0xf6f1e4, { roughness: .6 }), 32), 0, .8, .025);
  const hands = [[.1, .012], [.13, .008]].map(([l, w]) => { const h = put(clk, new THREE.Group(), 0, .8, .048); put(h, new THREE.Mesh(new THREE.BoxGeometry(w, l, .004), mat(0x1b1b1b)), 0, l / 2, 0); return h; });
  for (let k = 0; k < 12; k++) put(clk, new THREE.Mesh(new THREE.BoxGeometry(.008, .02, .004), mat(0x1b1b1b)), Math.sin(k * TAU / 12) * .125, .8 + Math.cos(k * TAU / 12) * .125, .045);
  put(clk, rbox(.32, .5, .02, .02, mat(0x2a120d, { roughness: .4 })), 0, .36, .005);
  const pend = named(new THREE.Group(), 'رقّاص السّاعة'); put(clk, pend, 0, .62, .03);
  put(pend, new THREE.Mesh(new THREE.BoxGeometry(.012, .42, .006), brass), 0, -.21, 0);
  put(pend, cylZ(.06, .015, brass, 28), 0, -.44, 0);
  const T = 1.2;
  return {
    update(dt, t) {
      pend.rotation.z = .22 * Math.cos(TAU * t / T);
      hands[1].rotation.z = -t * .5; hands[0].rotation.z = -t * .5 / 12;
    },
  };
}

/* ======================================================================== */
/* p88: a child on a swing (photo)                                           */
/* ======================================================================== */
function buildChildSwing(g, s) {
  const m = unit(g, s);
  const wood = mat(0x8a5a32, { roughness: .7 });
  named(put(m, cylX(.02, .7, wood, 12), 0, .98, -.05), 'الأرجوحة');
  const sw = named(new THREE.Group(), 'الأرجوحة'); put(m, sw, 0, .98, -.05);
  const L = .68, rope = mat(0xcbb48a, { roughness: .8 });
  [-.17, .17].forEach(x => put(sw, cyl(.006, .006, L, rope, 6), x, -L / 2, 0));
  put(sw, rbox(.38, .025, .14, .006, mat(0xb07a48, { roughness: .6 })), 0, -L, 0);
  const kid = named(person(.42, { shirt: 0xc23b3b, pants: 0x3d5f8f, hair: 0x6a4a2a }), 'الطّفل'); put(sw, kid, 0, -L - .2, -.01);
  kid.legL.rotation.x = kid.legR.rotation.x = -1.3; kid.armL.rotation.x = kid.armR.rotation.x = -2.9;
  kid.armL.rotation.z = -.35; kid.armR.rotation.z = .35;
  const T = 2.2;
  return { update(dt, t) { sw.rotation.x = .38 * Math.cos(TAU * t / T); } };
}

/* ======================================================================== */
/* p89: the pendulum experiment: B - O - A                                   */
/* ======================================================================== */
function buildPendulum(g, s) {
  const m = unit(g, s);
  const dk = mat(0x4a4d52, { roughness: .4, metalness: .4 });
  named(put(m, cyl(.1, .11, .015, dk, 24), -.28, .008, 0), 'حامل شاقولي');
  named(put(m, cyl(.008, .008, .6, dk, 10), -.28, .3, 0), 'حامل شاقولي');
  named(rod(m, V(-.28, .6, 0), V(.12, .6, 0), .007, dk), 'محور تعليق أفقي');
  const PX = .09, PY = .6, L = .3;
  named(put(m, ball(.009, mat(0x222222)), PX, PY - .005, 0), 'نقطة التّعليق');
  const pend = put(m, new THREE.Group(), PX, PY, 0);
  named(put(pend, cyl(.0025, .0025, L, mat(0x333333), 5), 0, -L / 2, 0), 'خيط لا يمتطّ');
  const blue = mat(0x2a8ad8, { roughness: .35 });
  named(put(pend, ball(.028, blue, 20), 0, -L, 0), 'كرة صغيرة وثقيلة نسبيّاً');
  const TH = .78, T = 1.6, ghost = basic(0x2a8ad8, { opacity: .25 });
  [['A', TH], ['O', 0], ['B', -TH]].forEach(([l, a]) => {
    const x = PX + L * Math.sin(a), y = PY - L * Math.cos(a);
    named(put(m, ball(.028, ghost, 14), x, y, 0), l === 'O' ? 'موضع التّوازن O' : `الموضع ${l}`);
    put(m, txt(l, .055, { italic: true }), x + (l === 'O' ? 0 : Math.sign(a) * .06), y - (l === 'O' ? .07 : 0), 0);
  });
  named(put(m, cyl(.002, .002, PY - L - .02, basic(0xd8352a, { opacity: .6 }), 5), PX, (PY - L - .02) / 2 + .01, 0), 'موضع التّوازن O');
  return { update(dt, t) { pend.rotation.z = TH * Math.cos(TAU * t / T); } };   // released from A, fastest at O, stops at A and B
}

/* ======================================================================== */
/* p90: tuning fork on its box                                               */
/* ======================================================================== */
function buildFork(g, s) {
  const m = unit(g, s);
  named(put(m, rbox(.8, .22, .4, .02, mat(0xd9853f, { roughness: .6 })), 0, .11, 0), 'صندوق خشبي');
  named(put(m, cyl(.03, .03, .12, mat(0xc62828, { roughness: .4 }), 14), 0, .28, 0), 'الشّوكة الرّنّانة');
  const fork = named(new THREE.Group(), 'الشّوكة الرّنّانة'); put(m, fork, 0, .34, 0);
  const st = steel();
  put(fork, rbox(.17, .04, .04, .012, st), 0, .02, 0);
  const prongs = [-1, 1].map(sg => { const p = put(fork, new THREE.Group(), sg * .065, .03, 0); put(p, rbox(.035, .55, .035, .01, st), 0, .275, 0); p.sg = sg; return p; });
  const rings = [0, 1, 2].map(i => { const r = put(m, new THREE.Mesh(new THREE.RingGeometry(.96, 1, 40), basic(0x7a8aa0, { opacity: 0, side: THREE.DoubleSide })), 0, .62, 0); return r; });
  return {
    update(dt, t) {
      const a = .025 * Math.sin(t * 55);
      prongs.forEach(p => { p.rotation.z = -p.sg * a; });   // the two prongs vibrate in opposite directions
      rings.forEach((r, i) => { const k = mod(t * .6 + i / 3, 1); r.scale.setScalar(.12 + .4 * k); r.material.opacity = .45 * (1 - k); });
    },
  };
}

/* ======================================================================== */
/* p90: the oud, one string vibrating                                        */
/* ======================================================================== */
function buildOud(g, s) {
  const m = unit(g, s);
  const oud = named(new THREE.Group(), 'العود'); m.add(oud);
  const bowl = put(oud, new THREE.Mesh(new THREE.SphereGeometry(.4, 32, 18, 0, TAU, 0, PI / 2), mat(0x7a3e1c, { roughness: .45 })), 0, .4, 0);
  bowl.rotation.x = -PI / 2; bowl.scale.set(1, .45, 1.15);
  const face = put(oud, new THREE.Mesh(new THREE.CircleGeometry(.4, 40), mat(0xe7cf9f, { roughness: .6 })), 0, .4, .001); face.scale.set(1, 1.15, 1);
  [[0, .58, .08], [-.17, .34, .055], [.17, .34, .055]].forEach(([x, y, r]) => put(oud, new THREE.Mesh(new THREE.CircleGeometry(r, 24), mat(0x4a2c18, { roughness: .7 })), x, y, .003));
  put(oud, rbox(.2, .03, .03, .008, mat(0x3a2010)), 0, .16, .015);
  put(oud, rbox(.13, .42, .05, .015, mat(0x3a2010, { roughness: .5 })), 0, 1.03, -.005);
  const box = put(oud, rbox(.1, .22, .06, .015, mat(0x3a2010, { roughness: .5 })), 0, 1.32, -.06); box.rotation.x = -.9;
  const Y0 = .16, Y1 = 1.22, xs = [-.05, -.03, -.01, .01, .03, .05];
  const sm = mat(0xf0e6d0, { roughness: .4 });
  xs.forEach((x, i) => { if (i !== 2) named(put(oud, cyl(.0025, .0025, Y1 - Y0, sm, 5), x, (Y0 + Y1) / 2, .035), 'الأوتار'); });
  const str = dynTube(50, .004, mat(0xf6d77a, { roughness: .35 }), 6, V(1, 0, 0));
  named(oud.add(str.mesh) && str.mesh, 'الوتر المهتزّ');
  return {
    update(dt, t) {
      const a = .018 * Math.sin(t * 38) * (.6 + .4 * Math.cos(t * .9));
      str.pts.forEach((p, i) => { const k = i / (str.pts.length - 1); p.set(xs[2] + a * Math.sin(PI * k), Y0 + (Y1 - Y0) * k, .035); });
      str.update();
    },
  };
}

/* ======================================================================== */
/* p92: ripples on the lake (photo): a pebble falls, circular waves spread   */
/* ======================================================================== */
function buildRipples(g, s) {
  const m = unit(g, s);
  const R = .5, rg = new THREE.RingGeometry(.0001, R, 96, 40); rg.rotateX(-PI / 2);
  const water = named(new THREE.Mesh(rg, mat(0x3b86c6, { roughness: .12, metalness: .1 })), 'سطح الماء');
  const wrap = put(m, new THREE.Group(), 0, .03, 0); wrap.scale.z = .3;   // the photo shows the lake in perspective wrap.add(water);
  const pos = rg.attributes.position, base = Float32Array.from(pos.array);
  const stone = named(put(m, ball(.03, mat(0x7d7a75, { roughness: .8 }), 12), 0, .5, 0), 'حجر صغير');
  stone.scale.set(1.2, .8, 1);
  const k = TAU / .09, w = TAU / .9;
  return {
    update(dt, t) {
      const C = 5, u = mod(t, C), tf = .45;
      stone.visible = u < tf; stone.position.y = .5 - .47 * Math.min(1, (u / tf) * (u / tf));
      const ts = u - tf, front = ts > 0 ? .16 * ts : 0, fade = ts > 0 ? Math.exp(-ts * .55) : 0;
      for (let i = 0; i < pos.count; i++) {
        const x = base[i * 3], z = base[i * 3 + 2], r = Math.hypot(x, z);
        let y = 0;
        if (ts > 0 && r < front) y = .018 * fade * Math.exp(-r * 2.2) * Math.sin(k * r - w * ts) * smooth(front, front - .05, r) * smooth(R, R - .06, r);
        pos.array[i * 3 + 1] = y;
      }
      pos.needsUpdate = true; rg.computeVertexNormals();
    },
  };
}

/* ======================================================================== */
/* p93 / p95: a wave on a rope (transverse)                                  */
/* ======================================================================== */
function buildRope(g, s, o) {
  const m = unit(g, s);
  const { X0, X1, Y0, A, lam, T } = o;
  const k = TAU / lam, w = TAU / T;
  const rope = dynTube(110, o.r, mat(o.color, { roughness: .55 }), 8, V(0, 0, 1));
  named(m.add(rope.mesh) && rope.mesh, o.ropeName);
  // the fixed end
  if (o.wall === 'peg') {
    named(put(m, rbox(.012, .62, .12, .004, mat(0x333333)), X1 + .07, .31, 0), 'الجدار');
    named(put(m, cylX(.02, .06, mat(0x4a4a4a, { metalness: .5 }), 14), X1 + .035, Y0, 0), 'الجدار');
  } else named(put(m, rbox(.03, .5, .1, .006, mat(o.wallColor)), X1 + .02, Y0, 0), 'الجدار');
  const hd = put(m, hand(), X0 - .03, Y0, 0);
  // a point of the rope: it moves only up and down
  const red = mat(0xd8352a, { roughness: .4 });
  const XM = X0 + lam * 1.25;
  const bead = named(put(m, ball(o.r * 2.4, red, 14), XM, Y0, 0), o.beadName);
  const up = named(put(m, arrow(0xd8352a, .05, .22), XM + .035, Y0 + A * .2, 0), o.beadName);
  const dn = named(put(m, arrow(0xd8352a, .05, .22), XM + .035, Y0 - A * .2, 0), o.beadName); dn.rotation.z = PI;
  const dir = named(put(m, arrow(0xd8352a, .12, .3), .02, Y0 + A + .11, 0), o.dirName); dir.rotation.z = -PI / 2;
  put(m, txt(o.dirName, .045), .08, Y0 + A + .17, 0);
  let crest, trough;
  if (o.crestLabels) { crest = put(m, txt('قمّة', .05), 0, Y0 + A + .05, 0); trough = put(m, txt('قاع', .05), 0, Y0 - A - .05, 0); }
  return {
    update(dt, t) {
      const ph = w * t;
      rope.pts.forEach((p, i) => {
        const x = X0 + (X1 - X0) * i / (rope.pts.length - 1);
        p.set(x, Y0 + A * Math.sin(ph - k * (x - X0)) * smooth(X1, X1 - .12, x), 0);   // travels towards the wall
      });
      rope.update();
      hd.position.y = Y0 + A * Math.sin(ph);
      bead.position.y = Y0 + A * Math.sin(ph - k * (XM - X0));
      if (crest) {
        crest.position.x = X0 + lam * .3 + mod((ph - PI / 2) / k - lam * .3, lam);
        trough.position.x = X0 + lam * .8 + mod((ph - 1.5 * PI) / k - lam * .8, lam);
      }
    },
  };
}

/* ======================================================================== */
/* p94: water tank: the leaf goes up and down, it does not travel           */
/* ======================================================================== */
function buildTank(g, s) {
  const m = unit(g, s);
  const X = .44, D = .12, WL = .1, A = .022, lam = .3, T = 1.3, XN = .34, XL = -.12;
  const blk = mat(0x1d1d1d, { roughness: .5 });
  const tank = named(new THREE.Group(), 'حوض ماء'); m.add(tank);
  put(tank, new THREE.Mesh(new THREE.BoxGeometry(2 * X + .03, .015, 2 * D), blk), 0, .0075, 0);
  [-1, 1].forEach(sg => put(tank, new THREE.Mesh(new THREE.BoxGeometry(.015, .2, 2 * D), blk), sg * (X + .008), .1, 0));
  put(tank, new THREE.Mesh(new THREE.BoxGeometry(2 * X, .2, .004), basic(0xcfe8f5, { opacity: .18 })), 0, .1, -D);
  const top = new THREE.PlaneGeometry(2 * X, 2 * D, 70, 1); top.rotateX(-PI / 2);
  const front = new THREE.PlaneGeometry(2 * X, 1, 70, 1);
  const wm = mat(0x8fcbef, { roughness: .2, side: THREE.DoubleSide });
  const wTop = named(put(m, new THREE.Mesh(top, wm), 0, 0, 0), 'الماء'), wFront = named(put(m, new THREE.Mesh(front, wm), 0, 0, D), 'الماء');
  const k = TAU / lam, w = TAU / T;
  const h = (x, ph) => WL + A * Math.sin(ph - k * Math.abs(XN - x)) * smooth(-X, -X + .1, x) * smooth(X, X - .04, x);
  const leaf = named(new THREE.Group(), 'الورقة'); m.add(leaf);
  const lf = put(leaf, ball(.06, mat(0x3f9a3a, { roughness: .6 }), 16), 0, .006, 0); lf.scale.set(1, .12, .45);
  put(leaf, new THREE.Mesh(new THREE.BoxGeometry(.11, .004, .004), mat(0x2a6a28)), 0, .014, 0);
  named(put(m, cyl(.0018, .0018, .24, mat(0x333333), 5), XL, .14, -.02), 'الورقة لا تنتقل من مكانها');
  const needle = named(new THREE.Group(), 'الإبرة'); m.add(needle);
  put(needle, cyl(.004, .0015, .22, steel(), 8), XN, .11, 0);
  const tp = top.attributes.position, fp = front.attributes.position;
  return {
    update(dt, t) {
      const ph = w * t;
      for (let i = 0; i < tp.count; i++) tp.array[i * 3 + 1] = h(tp.array[i * 3], ph);
      for (let i = 0; i < fp.count; i++) fp.array[i * 3 + 1] = i < fp.count / 2 ? h(fp.array[i * 3], ph) : 0;
      tp.needsUpdate = fp.needsUpdate = true; top.computeVertexNormals(); front.computeVertexNormals();
      leaf.position.set(XL, h(XL, ph), 0);
      leaf.rotation.z = Math.atan((h(XL + .01, ph) - h(XL - .01, ph)) / .02);
      needle.position.y = A * Math.sin(ph);
    },
  };
}

/* ======================================================================== */
/* p95: a wave on a light spring (longitudinal)                              */
/* ======================================================================== */
function buildSlinky(g, s) {
  const m = unit(g, s);
  const X0 = -.3, X1 = .36, Y0 = .16, R = .05, COILS = 18, PER = 14, A = .022, lam = .3, T = 1.4;
  const n = COILS * PER + 1, k = TAU / lam, w = TAU / T;
  const spr = dynTube(n, .0045, steel(), 5, V(1, 0, 0));
  named(m.add(spr.mesh) && spr.mesh, 'نابض خفيف');
  named(put(m, rbox(.03, .45, .12, .006, mat(0x7a4a26, { roughness: .7 })), X1 + .03, Y0, 0), 'الجدار');
  const hd = put(m, hand(), X0 - .03, Y0, 0);
  const dir = named(put(m, arrow(0x1d1d1d, .14, .3), .0, Y0 + .16, 0), 'منحى انتشار الموجة'); dir.rotation.z = -PI / 2;
  put(m, txt('منحى انتشار الموجة', .045), .06, Y0 + .22, 0);
  const lc = put(m, txt('انضغاط', .045, { color: '#c62828' }), 0, Y0 - .1, 0), lr = put(m, txt('تخلخل', .045, { color: '#2f6fb5' }), 0, Y0 - .1, 0);
  const xi = (x0, ph) => A * Math.sin(ph - k * (x0 - X0)) * smooth(X1, X1 - .1, x0);
  return {
    update(dt, t) {
      const ph = w * t;
      for (let i = 0; i < n; i++) {
        const q = i / (n - 1), x0 = X0 + (X1 - X0) * q, a = TAU * COILS * q;
        spr.pts[i].set(x0 + xi(x0, ph), Y0 + R * Math.cos(a), R * Math.sin(a));   // each coil moves back and forth along the spring
      }
      spr.update();
      hd.position.x = X0 - .03 + A * Math.sin(ph);
      lc.position.x = X0 + lam * .4 + mod(ph / k - lam * .4, lam);
      lr.position.x = X0 + lam * .9 + mod((ph - PI) / k - lam * .9, lam);
    },
  };
}

/* ======================================================================== */
/* p96: bell jar: the bell and the lamp while the air is pumped out          */
/* ======================================================================== */
function buildBellJar(g, s) {
  const m = unit(g, s);
  const JX0 = -.28, JX1 = .14, JR = .11, JY = .115;
  const glass = new THREE.MeshStandardMaterial({ color: 0xcfe8f5, transparent: true, opacity: .22, roughness: .05, depthWrite: false, side: THREE.DoubleSide });
  const jar = named(new THREE.Group(), 'ناقوس زجاجي'); m.add(jar);
  put(jar, cyl(JR, JR, JX1 - JX0, glass, 32, true), (JX0 + JX1) / 2, JY, 0).rotation.z = PI / 2;
  put(jar, new THREE.Mesh(new THREE.SphereGeometry(JR, 28, 10, 0, TAU, 0, PI / 2), glass), JX1, JY, 0).rotation.z = -PI / 2;
  named(put(m, cylX(JR + .01, .015, mat(0xd8d2c4, { roughness: .6 }), 32), JX0, JY, 0), 'القاعدة');
  named(put(m, rbox(JX1 - JX0, .012, .14, .004, mat(0xd8d2c4, { roughness: .6 })), (JX0 + JX1) / 2, JY - JR + .014, 0), 'القاعدة');
  const FLOOR = JY - JR + .02;
  // electric bell
  const bell = named(new THREE.Group(), 'جرس كهربائي'); put(m, bell, -.13, FLOOR, 0);
  put(bell, rbox(.04, .08, .04, .006, mat(0x555a60)), 0, .04, 0);
  put(bell, cylZ(.045, .02, mat(0xf2f2f2, { metalness: .6, roughness: .25 }), 24), 0, .12, .0);
  put(bell, cylZ(.016, .024, mat(0x2a8ad8), 16), 0, .12, .0);
  const ham = put(bell, new THREE.Group(), .0, .06, .025);
  put(ham, cyl(.003, .003, .05, mat(0x333333), 5), 0, .025, 0); put(ham, ball(.009, mat(0x333333), 10), 0, .05, 0);
  // lamp
  const lamp = named(new THREE.Group(), 'مصباح كهربائي'); put(m, lamp, .03, FLOOR, 0);
  put(lamp, cyl(.03, .035, .025, mat(0x8a4f2a, { roughness: .6 }), 16), 0, .012, 0);
  put(lamp, cyl(.012, .014, .025, mat(0x9aa0a6, { metalness: .7 }), 12), 0, .036, 0);
  const bulbM = mat(0xffe27a, { roughness: .2, emissive: 0xffc93a, emissiveIntensity: .9 });
  put(lamp, ball(.028, bulbM, 16), 0, .07, 0);
  // wires to the power source
  const wm = mat(0x3a3a3a);
  [-.01, .01].forEach(z => named(rod(m, V(-.5, FLOOR + .01, z), V(-.15, FLOOR + .01, z), .003, wm, 5), 'مصدر الكهرباء'));
  named(rod(m, V(-.11, FLOOR + .01, 0), V(.03, FLOOR + .01, 0), .003, mat(0xc62828), 5), 'أسلاك توصيل كهربائيّة');
  // vacuum pump with its gauge
  named(put(m, cylX(.025, .09, mat(0x9aa0a6, { metalness: .6 }), 14), JX1 + JR + .03, JY, 0), 'مخلّية هواء');
  const pump = named(new THREE.Group(), 'مخلّية هواء'); put(m, pump, .38, 0, 0);
  put(pump, rbox(.17, .2, .16, .02, mat(0xe8cfa6, { roughness: .6 })), 0, .1, 0);
  put(pump, cyl(.006, .006, .06, mat(0x555555), 6), 0, .23, 0);
  const gauge = put(pump, new THREE.Group(), 0, .3, 0);
  put(gauge, cylZ(.045, .015, mat(0x444444, { metalness: .5 }), 24), 0, 0, 0);
  put(gauge, new THREE.Mesh(new THREE.CircleGeometry(.04, 24), mat(0xf6f1e4)), 0, 0, .008);
  const ndl = put(gauge, new THREE.Group(), 0, 0, .01);
  put(ndl, new THREE.Mesh(new THREE.BoxGeometry(.004, .034, .002), mat(0xc62828)), 0, .017, 0);
  // sound rings from the bell
  const rings = [0, 1, 2, 3].map(() => named(put(m, new THREE.Mesh(new THREE.RingGeometry(.94, 1, 40), basic(0x6a7a96, { opacity: 0, side: THREE.DoubleSide })), -.13, FLOOR + .12, .01), 'صوت الجرس'));
  return {
    update(dt, t) {
      const C = 12, u = mod(t, C);
      const air = u < 3 ? 1 : u < 8 ? 1 - smooth(3, 8, u) : u < 10 ? 0 : smooth(10, 12, u);   // the air is pumped out, then let back in
      ham.rotation.z = .25 + .25 * Math.sin(t * 60);                                          // the hammer keeps striking
      rings.forEach((r, i) => { const k = mod(t * .7 + i / 4, 1); r.scale.setScalar(.03 + .5 * k); r.material.opacity = .6 * air * (1 - k); });
      ndl.rotation.z = 1.1 - 2.2 * (1 - air);
      pump.position.y = (u > 3 && u < 8) ? .002 * Math.sin(t * 50) : 0;
      bulbM.emissiveIntensity = .9;                                                           // light still crosses the vacuum
    },
  };
}

/* ======================================================================== */
/* p97: sound wave from the loudspeaker to the ear                           */
/* ======================================================================== */
function buildSpeakerEar(g, s) {
  const m = unit(g, s);
  const Y = .075;
  const spk = named(new THREE.Group(), 'مكبّر الصّوت'); put(m, spk, -.42, Y, 0);
  put(spk, rbox(.05, .07, .07, .01, mat(0x5a4a3a, { roughness: .5 })), -.035, 0, 0);
  const cone = put(spk, new THREE.Mesh(new THREE.CylinderGeometry(.075, .02, .05, 24, 1, true), mat(0xd6b98a, { roughness: .6, side: THREE.DoubleSide })), .01, 0, 0); cone.rotation.z = -PI / 2;
  put(spk, new THREE.Mesh(new THREE.TorusGeometry(.075, .006, 8, 28), mat(0x3a2e22)), .035, 0, 0).rotation.y = PI / 2;
  const ear = named(new THREE.Group(), 'الأذن'); put(m, ear, .44, Y, 0);
  const sk = mat(0xe8b48e, { roughness: .6 });
  const outer = put(ear, new THREE.Mesh(new THREE.TorusGeometry(.055, .014, 10, 28, PI * 1.5), sk), 0, .01, 0); outer.rotation.set(0, -PI / 2, PI * .25); outer.scale.set(1, 1.35, 1);
  put(ear, ball(.035, sk, 14), .01, -.01, 0).scale.set(.6, 1.2, 1);
  put(ear, ball(.012, mat(0x7a4a36), 10), -.012, .0, 0);
  // air particles: one Points object, compressions travel, each particle oscillates in place
  const X0 = -.37, X1 = .4, NX = 110, NY = 9, NZ = 3, lam = .124, A = .02, T = 1.1, k = TAU / lam, w = TAU / T;
  const n = NX * NY * NZ, pos = new Float32Array(n * 3), base = new Float32Array(n);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    base[i] = X0 + (X1 - X0) * rnd();
    pos[i * 3 + 1] = Y + (rnd() - .5) * .14; pos[i * 3 + 2] = (rnd() - .5) * .1;
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = named(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x1f1f1f, size: .007 * s, sizeAttenuation: true })), 'جزيئات الهواء');
  pts.frustumCulled = false; m.add(pts);
  return {
    update(dt, t) {
      const ph = w * t;
      for (let i = 0; i < n; i++) pos[i * 3] = base[i] + A * Math.sin(ph - k * (base[i] - X0));
      geo.attributes.position.needsUpdate = true;
      cone.position.x = .01 + .012 * Math.sin(ph);
    },
  };
}

/* ======================================================================== */
/* p99: wavelength: a vibrating ruler and a string, snapshots T/4 .. T       */
/* ======================================================================== */
function buildRulerWave(g, s, frac) {
  const m = unit(g, s);
  const XP = -.5, LR = .2, XS = XP + LR, X1 = .5, Y0 = .06, A = .045, lam = .29, Tv = 2.4;
  named(put(m, rbox(.05, .06, .08, .01, mat(0x3c3f44)), XP - .01, Y0, 0), 'مثبّت المسطرة');
  const rul = named(new THREE.Group(), 'المسطرة المهتزّة'); put(m, rul, XP, Y0, 0);
  put(rul, rbox(LR, .012, .05, .004, mat(0xe9b86a, { roughness: .6 })), LR / 2, 0, 0);
  for (let i = 1; i < 8; i++) put(rul, new THREE.Mesh(new THREE.BoxGeometry(.003, .013, .02), mat(0x6a4a22)), i * LR / 8, .001, .015);
  const str = dynTube(90, .006, mat(0x1d1d1d, { roughness: .5 }), 6, V(0, 0, 1));
  named(m.add(str.mesh) && str.mesh, 'الوتر');
  let lamBar = null;
  if (frac === 1) {
    lamBar = named(new THREE.Group(), 'طول الموجة λ'); m.add(lamBar);
    put(lamBar, new THREE.Mesh(new THREE.BoxGeometry(lam, .004, .004), mat(0x2f6fb5)), XS + lam / 2, Y0 - A - .04, 0);
    [0, lam].forEach(x => put(lamBar, new THREE.Mesh(new THREE.BoxGeometry(.004, .03, .004), mat(0x2f6fb5)), XS + x, Y0 - A - .04, 0));
    put(lamBar, txt('λ', .06, { italic: true, color: '#2f6fb5' }), XS + lam / 2, Y0 - A - .08, 0);
  }
  return {
    update(dt, t) {
      const C = Tv + 1.6, u = mod(t, C), tt = Math.min(u, frac * Tv) / Tv;   // time in periods, frozen at this snapshot's t
      const ys = A * Math.sin(TAU * tt), front = tt * lam;                   // in one period T the wave advances one wavelength
      rul.rotation.z = Math.asin(ys / LR);
      const xs = XP + Math.sqrt(LR * LR - ys * ys);
      str.pts.forEach((p, i) => {
        const x = XS + (X1 - XS) * i / (str.pts.length - 1), d = x - XS;
        p.set(i === 0 ? xs : x, Y0 + (d < front ? A * Math.sin(TAU * (tt - d / lam)) : 0), 0);
      });
      str.pts[0].y = Y0 + ys; str.update();
      if (lamBar) lamBar.visible = u >= frac * Tv;
    },
  };
}

/* ======================================================================== */
/* p102 / p104: the wave graph: the curve travels along x                    */
/* ======================================================================== */
function buildGraph(g, s, o) {
  const m = unit(g, s);
  const { xs, sx, sy, Y0, A, lam, xmax, gx, gy, phase } = o;
  const x1 = xs + xmax * sx, ytop = Y0 + gy * sy * o.ny, ybot = Y0 - gy * sy * o.ny;
  named(put(m, new THREE.Mesh(new THREE.PlaneGeometry(x1 - xs + .04, ytop - ybot + .04), basic(0xfff6d6, { opacity: .55, side: THREE.DoubleSide })), (xs + x1) / 2, (ytop + ybot) / 2, -.006), 'الرّسم البيانيّ');
  const lp = [];
  for (let x = 0; x <= xmax + 1e-6; x += gx) lp.push(xs + x * sx, ybot, 0, xs + x * sx, ytop, 0);
  for (let j = -o.ny; j <= o.ny; j++) lp.push(xs, Y0 + j * gy * sy, 0, x1, Y0 + j * gy * sy, 0);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  put(m, new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x9a9a9a, transparent: true, opacity: .7 })), 0, 0, -.004);
  named(put(m, new THREE.Mesh(new THREE.BoxGeometry(x1 - xs + .03, .006, .006), mat(0x1d1d1d)), (xs + x1) / 2 + .015, Y0, 0), o.xName);
  named(put(m, new THREE.Mesh(new THREE.BoxGeometry(.006, ytop - ybot + .03, .006), mat(0x1d1d1d)), xs, (ytop + ybot) / 2, 0), o.yName);
  const curve = dynTube(120, .007, mat(o.color, { roughness: .4 }), 6, V(0, 0, 1));
  named(m.add(curve.mesh) && curve.mesh, 'الموجة');
  const XB = xs + o.xBead * sx;
  const bead = named(put(m, ball(.018, mat(0xd8352a, { roughness: .4 }), 14), XB, Y0, .01), 'نقطة من الوسط تهتزّ في مكانها');
  const v = lam / 2.4, k = TAU / lam;   // one wavelength every 2.4 s
  return {
    update(dt, t) {
      curve.pts.forEach((p, i) => { const x = xmax * i / (curve.pts.length - 1); p.set(xs + x * sx, Y0 + A * sy * Math.sin(k * (x - v * t) + phase), .006); });
      curve.update();
      bead.position.y = Y0 + A * sy * Math.sin(k * (o.xBead - v * t) + phase);
    },
  };
}

/* ======================================================================== */
const rows = [[.25, .609, 'الموجة عند t = T/4'], [.5, .669, 'الموجة عند t = T/2'], [.75, .741, 'الموجة عند t = 3T/4'], [1, .807, 'الموجة عند t = T: طول الموجة λ']];
export default {
  88: [
    { u: .231, v: .574, w: .252, lab: 'pendulum', label: 'جسم معلّق في طرف نابض', build: buildSpringStand },
    { u: .472, v: .569, w: .185, lab: 'pendulum', label: 'رقّاص السّاعة', build: buildClock },
    { u: .778, v: .573, w: .252, lab: 'pendulum', label: 'الأرجوحة', build: buildChildSwing },
  ],
  89: [{ u: .275, v: .313, w: .311, lab: 'pendulum', label: 'حركة الكرة بين A و B', build: buildPendulum }],
  90: [
    { u: .257, v: .226, w: .160, lab: 'pendulum', label: 'شوكة رنّانة تهتزّ', build: buildFork },
    { u: .402, v: .543, w: .134, lab: 'pendulum', label: 'وتر عود يهتزّ', build: buildOud },
  ],
  92: [{ u: .484, v: .722, w: .50, lab: 'waves', label: 'أمواج على سطح الماء', build: buildRipples }],
  93: [{
    u: .298, v: .340, w: .416, lab: 'waves', label: 'توليد موجة في حبل مرن',
    build: (g, s) => buildRope(g, s, { X0: -.31, X1: .37, Y0: .33, A: .12, lam: .31, T: 1.5, r: .012, color: 0x1d1d1d, wall: 'peg', ropeName: 'حبل مرن', beadName: 'اتّجاه حركة الحبل', dirName: 'اتّجاه حركة الموجة', crestLabels: true }),
  }],
  94: [{ u: .309, v: .230, w: .310, lab: 'waves', label: 'توليد موجة على سطح الماء', build: buildTank }],
  95: [
    {
      u: .300, v: .240, w: .421, lab: 'waves', label: 'الأمواج العرضيّة',
      build: (g, s) => buildRope(g, s, { X0: -.31, X1: .36, Y0: .26, A: .09, lam: .25, T: 1.4, r: .011, color: 0xf2a33a, wall: 'bar', wallColor: 0x1d1d1d, ropeName: 'وتر مرن طويل', beadName: 'منحى الاهتزاز (الإزاحة)', dirName: 'منحى انتشار الموجة', crestLabels: false }),
    },
    { u: .299, v: .650, w: .418, lab: 'waves', label: 'الأمواج الطّوليّة', build: buildSlinky },
  ],
  96: [{ u: .309, v: .748, w: .404, lab: 'sound', label: 'الجرس والمصباح داخل النّاقوس', build: buildBellJar }],
  97: [{ u: .504, v: .488, w: .750, lab: 'sound', label: 'انتشار الأمواج الصّوتيّة في الهواء', build: buildSpeakerEar }],
  99: rows.map(([f, v, label]) => ({ u: .330, v, w: .287, lab: 'waves', label, build: (g, s) => buildRulerWave(g, s, f) })),
  102: [{
    u: .297, v: .723, w: .348, lab: 'waves', label: 'موجة تنتشر في وسط ما',
    build: (g, s) => buildGraph(g, s, { xs: -.286, sx: .01796, sy: .0141, Y0: .32, A: 10, lam: 20, xmax: 40, gx: 5, gy: 5, ny: 4, phase: PI / 2, xBead: 10, color: 0x4f7fb0, xName: 'المسافة x(m)', yName: 'سعة الموجة (m)' }),
  }],
  104: [{
    u: .299, v: .461, w: .371, lab: 'waves', label: 'الإزاحة بدلالة المسافة',
    build: (g, s) => buildGraph(g, s, { xs: -.38, sx: .01725, sy: .054, Y0: .16, A: 2, lam: 20, xmax: 30, gx: 5, gy: 1, ny: 2, phase: 0, xBead: 10, color: 0xb0302a, xName: 'المسافة (cm)', yName: 'الإزاحة (cm)' }),
  }],
};
