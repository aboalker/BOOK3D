// Pop-up models for Unit 5 «الكيمياء العضويّة» (pages 160-189) and Unit 6 «الكيمياء النّوويّة» (pages 190-202).
// Contract: README.md in this folder. Models are built in "unit" space (figure width = 1, origin on the page at the
// figure centre, +x towards the page's right edge, +z towards the page bottom, +y up out of the paper).
// Side-view drawings (burner, conductivity rig, deflection, penetration) stand upright: the drawing's "up" is +y.
// Molecules use the shared ball-and-stick kit with the book's atom colours (C black, H white) and turn slowly.
// The nuclear figures stay calm: slow particles, soft colours, no flashes.
import { THREE, RoundedBoxGeometry, V, mat, basic, named, cable, makeBeaker, makeBurner, makeMolecule, LIQ } from '../chem.js';

const PI = Math.PI, TAU = Math.PI * 2;

/* ---------------- small builders ---------------- */
function unit(g, s) { const m = new THREE.Group(); m.scale.setScalar(s); g.add(m); return m; }
function put(parent, o, x = 0, y = 0, z = 0) { o.position.set(x, y, z); parent.add(o); return o; }
function rbox(w, h, d, r, material) {
  const rr = Math.max(.001, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001));
  return new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, rr), material);
}
function cyl(rt, rb, h, material, seg = 24, open = false) { return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), material); }
function ball(r, material, seg = 18) { return new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg * 3 >> 2)), material); }
function rod(parent, a, b, r, material, seg = 10) {
  const d = V().subVectors(b, a), m = cyl(r, r, d.length(), material, seg);
  m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); parent.add(m); return m;
}
/** Thin arrow from a to b (shaft + cone head). */
function arrowAB(parent, a, b, r, material) {
  const d = V().subVectors(b, a), L = d.length(), hl = Math.min(L * .35, r * 7), dir = d.clone().normalize();
  const end = a.clone().addScaledVector(dir, L - hl);
  rod(parent, a, end, r, material);
  const h = new THREE.Mesh(new THREE.ConeGeometry(r * 2.6, hl, 16), material);
  h.position.copy(end).addScaledVector(dir, hl / 2); h.quaternion.setFromUnitVectors(V(0, 1, 0), dir); parent.add(h);
  return h;
}
function tube(parent, pts, r, material, name) {
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), Math.max(16, pts.length * 12), r, 8, false), material);
  if (name) named(m, name); parent.add(m); return m;
}
function txt(str, h, { color = '#1d2a4d', italic = false } = {}) {
  const H = 112, size = 70, font = italic ? `italic 600 ${size}px "Times New Roman", serif` : `700 ${size}px "IBM Plex Sans Arabic", sans-serif`;
  const cv = document.createElement('canvas'), c = cv.getContext('2d');
  c.font = font; const W = Math.max(64, Math.ceil(c.measureText(str).width + 28)); cv.width = W; cv.height = H;
  c.font = font; c.fillStyle = color; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillText(str, W / 2, H / 2);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  sp.scale.set(h * W / H, h, 1); sp.renderOrder = 5; return sp;
}
/** A wavy line (gamma rays) that scrolls along a direction: one THREE.Line, positions updated in place. */
function waveLine(parent, n, color, opacity = 1) {
  const pos = new Float32Array(n * 3), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity })); line.frustumCulled = false;
  parent.add(line);
  /** a, b: ends; side: unit vector of the wiggle; amp, lam: wave; ph: phase; damp(k 0..1) -> amplitude factor. */
  line.set = (a, b, side, amp, lam, ph, damp) => {
    const L = a.distanceTo(b);
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1), w = amp * (damp ? damp(k) : 1) * Math.sin(TAU * (k * L / lam) - ph);
      pos[i * 3] = a.x + (b.x - a.x) * k + side.x * w; pos[i * 3 + 1] = a.y + (b.y - a.y) * k + side.y * w; pos[i * 3 + 2] = a.z + (b.z - a.z) * k + side.z * w;
    }
    geo.attributes.position.needsUpdate = true;
  };
  return line;
}
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const steel = () => mat(0xb8bec4, { metalness: .8, roughness: .3 });
const skinMat = () => mat(0xf0b98f, { roughness: .6 });

/** A soft smoke puff set: n translucent grey spheres rising from p; .update(dt, amount 0..1). */
function makeSmoke(parent, p, n = 4, size = .035) {
  const puffs = [];
  for (let i = 0; i < n; i++) { const m = ball(size, basic(0x8d8d8d, { opacity: 0 }), 12); put(parent, m, p.x, p.y, p.z); m.userData.k = i / n; puffs.push(m); }
  return {
    update(dt, amount) {
      for (const m of puffs) {
        m.userData.k = (m.userData.k + dt * .28) % 1; const k = m.userData.k;
        m.position.set(p.x + Math.sin(k * 5 + m.id) * .03 * k, p.y + k * .3, p.z);
        m.scale.setScalar(.6 + k * 1.8); m.material.opacity = amount * .32 * Math.sin(k * PI);
      }
    },
  };
}
/** Hand holding something at its finger tips (palm at the origin, forearm towards +x). */
function hand(sk) {
  const h = named(new THREE.Group(), 'اليد');
  put(h, new THREE.Mesh(new THREE.CapsuleGeometry(.035, .16, 4, 10), sk), .12, .02, 0).rotation.z = PI / 2 - .25;
  put(h, rbox(.08, .055, .07, .025, sk), 0, 0, 0);
  put(h, new THREE.Mesh(new THREE.CapsuleGeometry(.014, .045, 4, 8), sk), -.05, .005, .022).rotation.z = PI / 2;
  return h;
}
/** The book's bench: a warm wooden table top. */
function bench(m, w, d, color = 0xc77b3a) { return named(put(m, rbox(w, .035, d, .012, mat(color, { roughness: .7 })), 0, .0175, 0), 'الطّاولة'); }

/* ======================================================================== */
/* p163: a small piece of bread held with tongs over the burner turns black  */
/* ======================================================================== */
function buildBread(g, s) {
  const m = unit(g, s);
  bench(m, .9, .34, 0xb86a2c);
  const burner = makeBurner(); burner.scale.setScalar(.55); put(m, burner, -.02, .035, 0);
  const crumbM = mat(0xf2d7a0, { roughness: .8 }), crustM = mat(0xc98a3e, { roughness: .7 });
  const bread = named(new THREE.Group(), 'قطعة صغيرة من الخبز'); put(m, bread, -.1, .62, 0); bread.rotation.z = .15;
  put(bread, rbox(.2, .03, .15, .012, crumbM), 0, .005, 0);
  put(bread, rbox(.215, .026, .165, .012, crustM), 0, -.004, 0);
  const tongs = named(new THREE.Group(), 'ملقط'); m.add(tongs); const tm = steel();
  rod(tongs, V(-.06, .64, .012), V(.27, .74, .01), .006, tm); rod(tongs, V(-.06, .62, -.012), V(.27, .73, -.01), .006, tm);
  put(m, hand(skinMat()), .3, .75, 0).rotation.z = .2;
  const smoke = makeSmoke(m, V(-.1, .66, 0));
  const c0 = new THREE.Color(0xf2d7a0), c1 = new THREE.Color(0xc98a3e), cb = new THREE.Color(0x2a211c), T = 12;
  return {
    update(dt, t) {
      burner.update(dt);
      const k = (t % T) / T, burn = smooth(.08, .6, k) * (1 - smooth(.92, 1, k));   // turns black slowly, then starts again
      crumbM.color.copy(c0).lerp(cb, burn); crustM.color.copy(c1).lerp(cb, Math.min(1, burn * 1.15));
      smoke.update(dt, smooth(.35, .6, k) * (1 - smooth(.9, 1, k)));
    },
  };
}

/* ======================================================================== */
/* p163: a little sugar in a metal spoon over the burner turns black         */
/* ======================================================================== */
function buildSugar(g, s) {
  const m = unit(g, s);
  bench(m, .9, .34, 0xd38c3c);
  const burner = makeBurner(); burner.scale.setScalar(.6); put(m, burner, -.08, .035, 0);
  const spoon = named(new THREE.Group(), 'ملعقة معدنيّة'); m.add(spoon); const sm = steel();
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(.055, 20, 10, 0, TAU, PI / 2, PI / 2), sm); bowl.scale.set(1.3, .5, 1); put(spoon, bowl, -.08, .63, 0);
  rod(spoon, V(-.01, .63, 0), V(.27, .72, 0), .008, sm);
  const sugarM = mat(0xfafafa, { roughness: .9 });
  const sugar = named(ball(.05, sugarM, 16), 'السّكّر'); sugar.scale.set(1.25, .45, .95); put(m, sugar, -.08, .633, 0);
  put(m, hand(skinMat()), .3, .73, 0).rotation.z = .25;
  const sleeve = named(put(m, cyl(.045, .05, .12, mat(0x5aa9de, { roughness: .6 }), 16), .45, .79, 0), 'اليد'); sleeve.rotation.z = PI / 2 - .25;
  const smoke = makeSmoke(m, V(-.08, .67, 0));
  const cw = new THREE.Color(0xfafafa), cbr = new THREE.Color(0x8a5a2b), cb = new THREE.Color(0x231d1a), T = 12;
  return {
    update(dt, t) {
      burner.update(dt);
      const k = (t % T) / T, a = smooth(.08, .35, k), b = smooth(.35, .62, k), off = 1 - smooth(.92, 1, k);
      sugarM.color.copy(cw).lerp(cbr, a * off).lerp(cb, b * off);
      smoke.update(dt, smooth(.3, .6, k) * off);
    },
  };
}

/* ======================================================================== */
/* p164: the electron model of the carbon atom (2 and 4 electrons)           */
/* ======================================================================== */
function buildCarbonAtom(g, s) {
  const m = unit(g, s), Y = .16;
  named(put(m, ball(.075, mat(0x7cc242, { roughness: .35 }), 24), 0, Y, 0), 'نواة ذرّة الكربون');
  const ringM = mat(0x1d1d1d, { roughness: .5 }), eM = mat(0x2c7bb6, { roughness: .35 });
  const shells = [[.24, 2, .55, 'السّويّة الرّئيسيّة الأولى', 'إلكترون'], [.45, 4, -.35, 'السّويّة الرّئيسيّة الثّانية', 'الإلكترونات السّطحيّة (4)']];
  const spin = [];
  for (const [r, n, w, ringName, eName] of shells) {
    const ring = named(new THREE.Mesh(new THREE.TorusGeometry(r, .006, 8, 96), ringM), ringName); ring.rotation.x = PI / 2; put(m, ring, 0, Y, 0);
    const piv = put(m, new THREE.Group(), 0, Y, 0);
    for (let i = 0; i < n; i++) { const a = i / n * TAU + PI / 2; named(put(piv, ball(.03, eM, 16), Math.cos(a) * r, 0, Math.sin(a) * r), eName); }
    spin.push([piv, w]);
  }
  return { update(dt) { for (const [p, w] of spin) p.rotation.y += w * dt * .6; } };
}

/* ======================================================================== */
/* Ball-and-stick molecules (pp 165, 173, 179, 180, 181)                     */
/* ======================================================================== */
const D_CH = .46, D_CC = { 1: .62, 2: .56, 3: .5 };
const TET = Math.acos(-1 / 3);
/** Directions of the hydrogens of an sp3 carbon with the given neighbour directions. */
function sp3(nbrs, nH, phi0 = 0) {
  if (!nbrs.length) return [V(1, 1, 1), V(1, -1, -1), V(-1, 1, -1), V(-1, -1, 1)].map(v => v.normalize());
  if (nbrs.length === 1) {
    const a = nbrs[0].clone().normalize(), e1 = V().crossVectors(a, Math.abs(a.z) < .9 ? V(0, 0, 1) : V(1, 0, 0)).normalize(), e2 = V().crossVectors(a, e1);
    return Array.from({ length: nH }, (_, k) => { const f = phi0 + k * TAU / 3; return a.clone().multiplyScalar(-1 / 3).addScaledVector(e1, Math.sqrt(8) / 3 * Math.cos(f)).addScaledVector(e2, Math.sqrt(8) / 3 * Math.sin(f)); });
  }
  const n1 = nbrs[0].clone().normalize(), n2 = nbrs[1].clone().normalize();
  const b = V().addVectors(n1, n2).multiplyScalar(-1).normalize(), p = V().crossVectors(n1, n2).normalize(), h = TET / 2;
  return [b.clone().multiplyScalar(Math.cos(h)).addScaledVector(p, Math.sin(h)), b.clone().multiplyScalar(Math.cos(h)).addScaledVector(p, -Math.sin(h))];
}
/** sp2 carbon in the xy plane: hydrogens at 120 degrees. */
function sp2(nbrs) {
  if (nbrs.length === 2) return [V().addVectors(nbrs[0].clone().normalize(), nbrs[1].clone().normalize()).multiplyScalar(-1).normalize()];
  const a = nbrs[0].clone().normalize(), z = V(0, 0, 1);
  return [a.clone().applyAxisAngle(z, TAU / 3), a.clone().applyAxisAngle(z, -TAU / 3)];
}
/**
 * carbons: [{ p:[x,y,z], kind:'sp3'|'sp2'|'sp', phi }], cc: [[i, j, order]]. Hydrogens fill each carbon to four bonds.
 */
function moleculeSpec(carbons, cc) {
  const atoms = carbons.map(c => ({ el: 'C', p: c.p })), bonds = cc.map(b => [...b]);
  carbons.forEach((c, i) => {
    const P = V(...c.p), nb = [], used = cc.reduce((s, [a, b, o]) => s + (a === i || b === i ? o : 0), 0);
    cc.forEach(([a, b]) => { if (a === i) nb.push(V(...carbons[b].p).sub(P)); if (b === i) nb.push(V(...carbons[a].p).sub(P)); });
    const nH = 4 - used; if (!nH) return;
    const dirs = c.kind === 'sp' ? [nb[0].clone().normalize().multiplyScalar(-1)] : c.kind === 'sp2' ? sp2(nb) : sp3(nb, nH, c.phi || 0);
    dirs.slice(0, nH).forEach(d => { atoms.push({ el: 'H', p: P.clone().addScaledVector(d, D_CH).toArray() }); bonds.push([i, atoms.length - 1, 1]); });
  });
  return { atoms, bonds };
}
const MOL = {
  methane: () => moleculeSpec([{ p: [0, 0, 0], kind: 'sp3' }], []),
  ethane: () => moleculeSpec([{ p: [-.31, 0, 0], kind: 'sp3', phi: PI / 2 }, { p: [.31, 0, 0], kind: 'sp3', phi: PI / 2 + PI / 3 }], [[0, 1, 1]]),
  propane: () => { const a = .62 * Math.sin(TET / 2), b = .62 * Math.cos(TET / 2); return moleculeSpec([{ p: [-a, -b / 2, 0], kind: 'sp3', phi: 0 }, { p: [0, b / 2, 0], kind: 'sp3' }, { p: [a, -b / 2, 0], kind: 'sp3', phi: PI }], [[0, 1, 1], [1, 2, 1]]); },
  ethene: () => moleculeSpec([{ p: [-.28, 0, 0], kind: 'sp2' }, { p: [.28, 0, 0], kind: 'sp2' }], [[0, 1, 2]]),
  propene: () => { const c1 = [0, -.1, 0], c0 = [.56 * Math.cos(PI * 5 / 6), -.1 + .56 * Math.sin(PI * 5 / 6), 0], c2 = [.62 * Math.cos(PI / 6), -.1 + .62 * Math.sin(PI / 6), 0];
    return moleculeSpec([{ p: c0, kind: 'sp2' }, { p: c1, kind: 'sp2' }, { p: c2, kind: 'sp3', phi: PI / 2 }], [[0, 1, 2], [1, 2, 1]]); },
  ethyne: () => moleculeSpec([{ p: [-.25, 0, 0], kind: 'sp' }, { p: [.25, 0, 0], kind: 'sp' }], [[0, 1, 3]]),
  propyne: () => moleculeSpec([{ p: [-.87, 0, 0], kind: 'sp3', phi: PI / 2 }, { p: [-.25, 0, 0], kind: 'sp' }, { p: [.25, 0, 0], kind: 'sp' }], [[0, 1, 1], [1, 2, 3]]),
};
/** Molecule names as the book writes them in its tables. */
const MOL_NAME = { methane: 'جزيء الميتان CH₄', ethane: 'جزيء الإيتان C₂H₆', propane: 'جزيء البروبان C₃H₈', ethene: 'جزيء الإيتن (الإيتيلن) C₂H₄', propene: 'جزيء البروبن (البروبلن) C₃H₆', ethyne: 'جزيء الإيتين (الأستيلين) C₂H₂', propyne: 'جزيء البروبين C₃H₄' };

function buildMolecule(g, s, key, { tilt = .25, fill = .9 } = {}) {
  const m = unit(g, s), { atoms, bonds } = MOL[key]();
  const mol = makeMolecule(atoms, bonds); named(mol, MOL_NAME[key]);
  // the book's sticks: carbon-carbon single and triple bonds dark, the double bond and the C-H bonds light
  const dark = mat(0x3a3c3f, { roughness: .4 }), light = mat(0xd9dcde, { roughness: .4 });
  let k = atoms.length;
  for (const [i, j, n = 1] of bonds) { const cc = atoms[i].el === 'C' && atoms[j].el === 'C'; for (let q = 0; q < n; q++) mol.children[k++].material = cc && n !== 2 ? dark : light; }
  const box = new THREE.Box3().setFromObject(mol), c = box.getCenter(V());
  mol.children.forEach(o => o.position.sub(c));
  const R = box.getSize(V()).length() / 2, sc = fill / 2 / R;
  const spin = put(m, new THREE.Group(), 0, R * sc + .03, 0); spin.scale.setScalar(sc); spin.rotation.x = tilt; spin.add(mol);
  return { update(dt) { mol.rotation.y += dt * .35; } };
}
const molPop = (key, opts) => (g, s) => buildMolecule(g, s, key, opts);

/* ======================================================================== */
/* p167: conductivity of acetic acid (few ions) and sodium chloride (many)   */
/* ======================================================================== */
function buildConductivity(g, s, strong) {
  const m = unit(g, s);
  bench(m, .98, .3, 0xe0a050);
  // DC supply (مولّد تيّار متواصل) with its V display
  const sup = named(new THREE.Group(), 'مولّد تيّار متواصل'); put(m, sup, -.36, .035, 0);
  put(sup, rbox(.2, .17, .13, .02, mat(0xd7dbde, { roughness: .45 })), 0, .085, 0);
  put(sup, rbox(.12, .06, .01, .006, mat(0x1d2a25, { roughness: .4 })), 0, .12, .066);
  put(sup, txt('V', .045, { color: '#9be15d' }), 0, .12, .075);
  put(sup, cyl(.025, .025, .015, mat(0x4a4f54), 20), -.04, .05, .07).rotation.x = PI / 2;
  const tR = put(sup, cyl(.012, .012, .025, mat(0xc8342b), 12), .05, .18, 0), tB = put(sup, cyl(.012, .012, .025, mat(0x1b1b1b), 12), .02, .18, 0);
  // electrolysis vessel with the solution and two electrodes
  const bk = makeBeaker({ r: .42, h: 1, name: 'وعاء تحليل' }); bk.scale.setScalar(.27); put(m, bk, 0, .035, 0);
  bk.setLevel(.75); bk.setColor(LIQ.water); named(bk.liquid, strong ? 'محلول كلوريد الصّوديوم' : 'محلول حمض الخلّ');
  const elM = mat(0x6d7378, { metalness: .5, roughness: .45 });
  const eL = named(put(m, rbox(.03, .3, .03, .008, elM), -.05, .2, 0), 'مسرى'), eR = named(put(m, rbox(.03, .3, .03, .008, elM), .05, .2, 0), 'مسرى');
  put(m, txt('+', .05, { color: '#c8342b' }), .05, .37, .02);
  // lamp
  const lamp = named(new THREE.Group(), 'مصباح'); put(m, lamp, .36, .035, 0);
  put(lamp, rbox(.12, .035, .1, .01, mat(0xd7dbde)), 0, .0175, 0);
  put(lamp, cyl(.03, .035, .05, mat(0x9aa1a7, { metalness: .6, roughness: .3 }), 16), 0, .06, 0);
  const bulbM = new THREE.MeshStandardMaterial({ color: 0xfff1c4, roughness: .2, transparent: true, opacity: .85, emissive: 0xffc94a, emissiveIntensity: 0 });
  put(lamp, ball(.06, bulbM, 24), 0, .14, 0);
  // connecting wires: black supply -> left electrode, red right electrode -> lamp, red lamp -> supply
  cable(m, [V(-.34, .23, 0), V(-.24, .42, 0), V(-.05, .42, 0), V(-.05, .35, 0)], 0x1e1e1e, .006);
  cable(m, [V(.05, .35, 0), V(.07, .45, 0), V(.2, .42, 0), V(.33, .12, 0)], 0xb5332b, .006);
  cable(m, [V(-.31, .23, 0), V(-.25, .48, -.02), V(.25, .5, -.04), V(.43, .2, 0), V(.39, .09, 0)], 0xb5332b, .006);
  put(m, txt(strong ? 'NaCl' : 'CH₃COOH', .05, { color: '#1d2a4d', italic: false }), 0, .03, .19);
  // ions free to move: + ions drift to the left electrode, - ions to the right (+) electrode
  const ionM = { p: mat(0xd8352a, { roughness: .35 }), n: mat(0x55595d, { roughness: .35 }) };
  const ions = [], nI = strong ? 4 : 1;
  for (let sgn = -1; sgn <= 1; sgn += 2) for (let i = 0; i < nI; i++) {
    const io = named(ball(.018, sgn > 0 ? ionM.p : ionM.n, 14), 'أيونات حرّة الحركة'); put(m, io, 0, 0, 0);
    const sign = txt(sgn > 0 ? '+' : '−', .03, { color: '#ffffff' }); sign.position.z = .02; io.add(sign);
    io.userData = { ...io.userData, sgn, x: (i / nI) * .08 - .04 + sgn * .01, y: .07 + ((i * 37 + (sgn > 0 ? 11 : 0)) % 9) * .016, z: ((i * 23) % 7 - 3) * .012 };
    ions.push(io);
  }
  const mols = [];
  if (!strong) for (let i = 0; i < 2; i++) {
    const mg = named(new THREE.Group(), 'جزيء حمض الخلّ'); put(m, mg, i ? .015 : -.02, .1 + i * .07, i ? .02 : -.02);
    put(mg, ball(.017, ionM.n, 12), 0, .017, 0); put(mg, ball(.017, ionM.p, 12), 0, -.017, 0); mols.push(mg);
  }
  const target = strong ? 2.2 : .45, span = .085;
  return {
    update(dt, t) {
      bulbM.emissiveIntensity += (target - bulbM.emissiveIntensity) * Math.min(1, dt * 3);
      for (const io of ions) {
        const u = io.userData; u.x -= u.sgn * dt * .018;           // + to the left, - to the right
        if (u.x < -span + .03 && u.sgn > 0) u.x = span - .03; if (u.x > span - .03 && u.sgn < 0) u.x = -span + .03;
        io.position.set(u.x, u.y + Math.sin(t * 1.3 + u.z * 40) * .004, u.z);
      }
      mols.forEach((mg, i) => { mg.rotation.z = Math.sin(t * .7 + i) * .6; mg.rotation.y = t * .3 + i; });
    },
  };
}

/* ======================================================================== */
/* p175: methane (biogas) from waste - the plant drawing                     */
/* ======================================================================== */
function truck(cabColor, bodyColor, tanker) {
  const g = new THREE.Group(), wheelM = mat(0x1f1f1f, { roughness: .6 });
  put(g, rbox(.05, .05, .065, .01, mat(cabColor, { roughness: .45 })), tanker ? .055 : -.06, .04, 0);
  if (tanker) { const tk = put(g, cyl(.035, .035, .1, mat(bodyColor, { roughness: .4, metalness: .2 }), 20), -.02, .05, 0); tk.rotation.z = PI / 2; }
  else { put(g, rbox(.1, .05, .07, .008, mat(bodyColor, { roughness: .6 })), .025, .045, 0); put(g, rbox(.09, .015, .06, .006, mat(0x5b3e27, { roughness: .9 })), .025, .075, 0); }
  for (const x of [-.06, .04]) { const w = put(g, cyl(.016, .016, .075, wheelM, 14), x, .016, 0); w.rotation.x = PI / 2; }
  return g;
}
function tank(r, h, color, name, dome = .5) {
  const g = named(new THREE.Group(), name), M = mat(color, { roughness: .45 });
  put(g, cyl(r, r, h, M, 28), 0, h / 2, 0);
  const d = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 10, 0, TAU, 0, PI / 2), M); d.scale.y = dome; put(g, d, 0, h, 0);
  return g;
}
function buildBiogas(g, s) {
  const m = unit(g, s), Z = .03;
  named(put(m, rbox(1, .02, .17, .008, mat(0x5d6166, { roughness: .8 })), 0, .01, Z), 'الطّريق');
  named(put(m, truck(0xf2a51c, 0x2e3033, false), -.35, .02, Z), 'المواد الخام');
  const blue = put(m, tank(.05, .1, 0x5b9bd5, 'عمليّة التّسخين الشّديد تحت الضّغط', .6), -.175, .02, Z);
  const green = put(m, tank(.035, .1, 0x3fa65a, 'إعادة التّدوير', .5), -.055, .02, Z);
  put(m, tank(.075, .06, 0xd6dc3e, 'عمليّة التّخمير', .3), .09, .02, Z + .01);
  const dist = named(new THREE.Group(), 'عمليّة التّقطير'); put(m, dist, .25, .02, Z);
  const pm = mat(0xb9a8e3, { roughness: .45 });
  for (let i = 0; i < 3; i++) put(dist, cyl(.008, .008, .16, pm, 10), -.045 + i * .014, .08, -.02 + i * .008);
  for (const [x, z] of [[-.025, -.025], [.025, -.025], [-.025, .025], [.025, .025]]) put(dist, cyl(.004, .004, .07, pm, 8), x, .035, z);
  put(dist, tank(.04, .045, 0x7d5bc4, 'عمليّة التّقطير', .6), 0, .07, 0);
  named(put(m, truck(0x8fa9c4, 0xf08a24, true), .4, .02, Z), 'عمليّة النّقل');
  const pipeM = mat(0xd5d8dc, { roughness: .4 });
  const path = [V(-.33, .1, Z), V(-.27, .17, Z), V(-.2, .17, Z), V(-.175, .15, Z), V(-.12, .16, Z), V(-.055, .15, Z), V(-.03, .11, Z), V(.03, .12, Z), V(.09, .1, Z), V(.17, .1, Z), V(.2, .13, Z), V(.27, .14, Z), V(.36, .09, Z)];
  tube(m, path, .006, pipeM, 'أنابيب');
  named(put(m, new THREE.Mesh(new THREE.TorusGeometry(.012, .003, 6, 20), mat(0x333333)), -.115, .16, Z), 'إعادة التّدوير');
  const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal'), dots = [];
  for (let i = 0; i < 5; i++) dots.push(named(put(m, ball(.01, mat(0xf2f2f2, { roughness: .3 }), 10)), 'غاز الميتان'));
  void blue; void green;
  return { update(dt, t) { dots.forEach((d, i) => { curve.getPointAt(((t * .06) + i / dots.length) % 1, d.position); }); } };
}

/* ======================================================================== */
/* p181: oxyacetylene welding: acetylene and oxygen cylinders and the torch  */
/* ======================================================================== */
function buildTorch(g, s) {
  const m = unit(g, s);
  const gas = (x, h, color, name) => {
    const c = named(new THREE.Group(), name); put(m, c, x, 0, -.02); const M = mat(color, { roughness: .35, metalness: .15 });
    put(c, cyl(.058, .058, h, M, 32), 0, h / 2, 0);
    const d = new THREE.Mesh(new THREE.SphereGeometry(.058, 28, 10, 0, TAU, 0, PI / 2), M); d.scale.y = .45; put(c, d, 0, h, 0);
    const silver = mat(0xb3b8bd, { metalness: .7, roughness: .3 });
    put(c, cyl(.06, .06, .012, silver, 32), 0, .03, 0); put(c, cyl(.06, .06, .012, silver, 32), 0, h - .03, 0);
    put(c, cyl(.014, .018, .04, silver, 14), 0, h + .04, 0);
    return V(x, h + .06, -.02);
  };
  const pA = gas(-.165, .42, 0xe1b21b, 'غاز أستيلين'), pO = gas(-.02, .47, 0x1f8d4b, 'غاز أكسجين');
  // the torch: valve handle (brown) and brass tube; the flame at its tip
  const torch = new THREE.Group(); put(m, torch, .14, .12, .06); torch.rotation.z = -.95;
  named(put(torch, cyl(.018, .02, .12, mat(0x8a4b2a, { roughness: .55 }), 16), 0, .06, 0), 'صمام للتحكم بتدفق الغاز');
  named(put(torch, cyl(.022, .022, .02, mat(0xc9a23a, { metalness: .8, roughness: .3 }), 16), 0, .125, 0), 'صمام للتحكم بتدفق الغاز');
  put(torch, cyl(.007, .007, .2, mat(0xc9a23a, { metalness: .8, roughness: .3 }), 10), 0, .23, 0);
  const tip = put(torch, new THREE.Group(), 0, .33, 0);
  const core = put(tip, new THREE.Mesh(new THREE.ConeGeometry(.009, .04, 14, 1, true), basic(0xcfe8ff, { opacity: .75 })), 0, .02, 0);
  const outer = put(tip, new THREE.Mesh(new THREE.ConeGeometry(.017, .09, 14, 1, true), basic(0xffb15a, { opacity: .32 })), 0, .045, 0);
  const hose = mat(0x1d1d1d, { roughness: .6 });
  const tail = V(.14, .12, .06);
  tube(m, [pA, V(-.12, .55, .02), V(-.04, .25, .08), tail.clone().add(V(-.01, -.01, 0))], .004, hose, 'خرطوم');
  tube(m, [pO, V(.03, .5, .04), V(.06, .2, .08), tail], .004, hose, 'خرطوم');
  return {
    update(dt, t) {
      const f = 1 + .06 * Math.sin(t * 19) + .04 * Math.sin(t * 31);
      outer.scale.set(1, f, 1); core.scale.set(1, 2 - f, 1);
    },
  };
}

/* ======================================================================== */
/* p188: crude oil refining - the distillation tower and its fractions       */
/* ======================================================================== */
function buildRefinery(g, s) {
  const m = unit(g, s), X = -.238, R = .08, H = .95;
  const tower = named(new THREE.Group(), 'برج التّقطير'); put(m, tower, X, 0, 0);
  const bands = [[0, .382, 0xf4b51f], [.382, .521, 0xf7cb45], [.521, .677, 0xf9d96a], [.677, .816, 0xfbe796], [.816, H - R, 0xfdf3c6]];
  for (const [a, b, c] of bands) put(tower, cyl(R, R, b - a - (a === 0 ? R : 0), mat(c, { roughness: .5 }), 32), 0, (a === 0 ? R : a) + (b - (a === 0 ? R : a)) / 2, 0);
  const bot = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 10, 0, TAU, PI / 2, PI / 2), mat(0xf4b51f, { roughness: .5 })); put(tower, bot, 0, R, 0);
  const top = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 10, 0, TAU, 0, PI / 2), mat(0xfdf3c6, { roughness: .5 })); put(tower, top, 0, H - R, 0);
  // fractions at their temperatures (the book's own labels)
  const red = mat(0xe0262b, { roughness: .4 });
  const fr = [[.868, 'غاز', '36C°'], [.729, 'غازولين', '35~180 C°'], [.59, 'كيروسين', '170~250 C°'], [.451, 'ديزل', '240~360 C°'], [.309, 'زيت الوقود', '360 C° أعلى'], [.17, 'إسفلت', '360 C° أعلى']];
  const flows = [];
  for (const [y, name, temp] of fr) {
    const a = V(X + R, y, 0), b = V(X + R + .085, y, 0);
    const head = arrowAB(m, a, b, .007, red); named(head, `${name}: ${temp}`); named(head.parent.children[head.parent.children.length - 2], `${name}: ${temp}`);
    put(m, txt(name, .042), X + R + .17, y, 0);
    const d = named(put(m, ball(.009, mat(0xffffff, { roughness: .3 }), 10), a.x, y, .014), name); flows.push([d, a.x, b.x]);
  }
  // heating furnace with crude oil, and the oil vapour pipe into the tower
  const fur = named(new THREE.Group(), 'فرن التدفئة'); put(m, fur, -.39, 0, 0);
  put(fur, rbox(.1, .19, .09, .012, mat(0xd9dcdf, { roughness: .5 })), 0, .095, 0);
  put(fur, rbox(.08, .11, .01, .008, mat(0xf08a5d, { roughness: .5 })), 0, .11, .046);
  for (let i = 0; i < 4; i++) put(fur, new THREE.Mesh(new THREE.ConeGeometry(.007, .02, 10), basic(0x5aa9e6, { opacity: .8 })), -.024 + i * .016, .035, .05);
  const pipeM = mat(0x55595d, { roughness: .45 });
  tube(m, [V(-.39, .19, .02), V(-.39, .3, .02), V(-.39, .38, .02), V(-.35, .38, .02), V(X - R, .38, 0)], .009, pipeM, 'بخار الزيت');
  const ship = named(new THREE.Group(), 'ناقلة بترول'); put(m, ship, -.37, 0, .22);
  put(ship, rbox(.14, .025, .045, .01, mat(0x1d3557, { roughness: .5 })), 0, .0125, 0);
  put(ship, rbox(.04, .025, .035, .006, mat(0xeeeeee)), -.04, .035, 0);
  tube(m, [V(-.33, .03, .22), V(-.33, .06, .12), V(-.44, .07, .03), V(-.44, .1, 0)], .004, mat(0xe8d22e, { roughness: .5 }), 'زيت خام');
  const vap = named(put(m, ball(.011, mat(0x9aa0a6, { roughness: .4 }), 10)), 'بخار الزيت');
  const vc = new THREE.CatmullRomCurve3([V(-.39, .19, .02), V(-.39, .38, .02), V(X - R, .38, 0)]);
  return {
    update(dt, t) {
      flows.forEach(([d, a, b], i) => { const k = ((t * .25) + i * .17) % 1; d.position.x = a + (b - a) * k; });
      vc.getPointAt((t * .2) % 1, vap.position);
    },
  };
}

/* ======================================================================== */
/* Nuclear pages: nuclei made of protons and neutrons                        */
/* ======================================================================== */
/** First n points of a close-packed (fcc) cluster, nearest neighbours 2r apart, deterministic order. */
function packed(n, r) {
  const a = 2 * r / Math.SQRT2, pts = [];
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) for (let k = -4; k <= 4; k++) if (((i + j + k) & 1) === 0) pts.push(V(i, j, k).multiplyScalar(a));
  pts.sort((p, q) => p.lengthSq() - q.lengthSq() || p.x - q.x || p.y - q.y || p.z - q.z);
  const out = pts.slice(0, n), c = out.reduce((s, p) => s.add(p), V()).multiplyScalar(1 / n);
  return out.map(p => p.sub(c));
}
/** Nucleus group with nP protons and nN neutrons mixed evenly. */
function nucleus(nP, nN, r, { pCol, nCol, pName = 'البروتون', nName = 'النيوترون' }) {
  const g = new THREE.Group(), pts = packed(nP + nN, r), pM = mat(pCol, { roughness: .4 }), nM = mat(nCol, { roughness: .4 }), geo = new THREE.SphereGeometry(r, 18, 12);
  let p = 0, q = 0;
  pts.forEach((pt, i) => {
    const isP = p < nP && (q >= nN || p * nN <= q * nP);   // interleave so both kinds show on every side
    const b = named(new THREE.Mesh(geo, isP ? pM : nM), isP ? pName : nName); b.position.copy(pt).applyAxisAngle(V(1, 1, 0).normalize(), .6); g.add(b); if (isP) p++; else q++;
  });
  return g;
}
const P193 = { pCol: 0x8a8d90, nCol: 0xd8261e };   // the book's legend on p193: proton grey, neutron red
const P192 = { pCol: 0xa7b7c9, nCol: 0xc8201e };

/* p192: nucleus of a radioactive element emitting alpha, beta and gamma (flat drawing) */
function buildEmission(g, s) {
  const m = unit(g, s), Y = .15, C = V(.05, Y, -.066);
  const nuc = named(nucleus(27, 30, .034, P192), 'نواة ذرّة عنصر مشعّ'); nuc.position.copy(C); m.add(nuc);
  const blk = mat(0x1d1d1d, { roughness: .5 });
  // alpha particle: 2 protons + 2 neutrons, leaving to the left
  const alpha = named(nucleus(2, 2, .03, P192), 'جسيمات ألفا'); m.add(alpha);
  arrowAB(m, V(-.08, Y, -.066), V(-.23, Y, -.066), .005, blk);
  // beta particle: small, leaving to the upper right
  const bM = mat(0x8fc3ea, { roughness: .35 });
  const beta = named(ball(.014, bM, 14), 'جسيمات بيتا'); m.add(beta);
  const bA = V(.16, Y, -.13), bB = V(.29, Y, -.22); arrowAB(m, V(.19, Y, -.12), V(.27, Y, -.18), .005, blk);
  // gamma rays: wavy lines to the lower right
  const gDir = V(.186, 0, .217).normalize(), side = V(-gDir.z, 0, gDir.x), waves = [];
  for (let i = 0; i < 3; i++) waves.push(named(waveLine(m, 90, 0x6ea7d8), 'أشعّة غاما'));
  arrowAB(m, V(.17, Y, .09), V(.22, Y, .17), .005, blk);
  const w0 = V(.2, Y, .04), w1 = V(.36, Y, .25), a = V(), b = V();
  const aA = V(-.1, Y, -.066), aB = V(-.36, Y, -.066);
  return {
    update(dt, t) {
      nuc.rotation.y += dt * .12;
      const k = (t / 4) % 1;                                     // calm: one particle every few seconds
      alpha.position.lerpVectors(aA, aB, smooth(0, .8, k)); alpha.rotation.y = t * .6; alpha.visible = k < .9;
      const kb = ((t + 1.3) / 3) % 1; beta.position.lerpVectors(bA, bB, smooth(0, .8, kb)); beta.visible = kb < .9;
      waves.forEach((w, i) => { const o = (i - 1) * .02; a.copy(w0).addScaledVector(side, o); b.copy(w1).addScaledVector(side, o); w.set(a, b, side, .009, .035, t * 3); });
    },
  };
}

/* p193: the carbon nucleus (6 protons, 6 neutrons) */
function buildCarbonNucleus(g, s) {
  const m = unit(g, s), n = named(nucleus(6, 6, .09, P193), 'نواة الكربون'); put(m, n, 0, .26, 0);
  return { update(dt) { n.rotation.y += dt * .3; } };
}
/* p193: the carbon isotopes 12C, 13C, 14C */
function buildIsotopes(g, s) {
  const m = unit(g, s), list = [];
  [[-.406, 6, 'نواة 12C'], [-.025, 7, 'نواة 13C'], [.382, 8, 'نواة 14C']].forEach(([x, nN, name]) => {
    const n = named(nucleus(6, nN, .03, P193), name); put(m, n, x, .1, -.035); list.push(n);
  });
  return { update(dt) { list.forEach((n, i) => { n.rotation.y += dt * (.25 + i * .03); }); } };
}

/* p194: deflection of alpha, beta and gamma between charged plates (side view, upright) */
function buildDeflection(g, s) {
  const m = unit(g, s), YB = .24, XC = .275, R = .2;
  named(put(m, rbox(.14, .16, .14, .012, mat(0x9ea3a8, { roughness: .45, metalness: .2 })), -.405, .16, 0), 'صندوق واقي من الرّصاص');
  named(put(m, ball(.022, mat(0xf3d23a, { roughness: .3, emissive: 0xf3d23a, emissiveIntensity: .35 }), 16), -.405, YB, .07), 'راديوم');
  const beamM = mat(0xf3d23a, { roughness: .4 });
  rod(m, V(-.405, YB, .07), V(-.36, YB, .07), .006, beamM); rod(m, V(-.335, YB, 0), V(-.13, YB, 0), .006, beamM);
  const plM = mat(0xb4b9be, { roughness: .4, metalness: .3 }), hole = mat(0x3a3d40);
  for (const x of [-.27, -.19]) { named(put(m, rbox(.014, .16, .12, .004, plM), x, YB, 0), 'ألواح مثقوبة'); put(m, cyl(.012, .012, .016, hole, 14), x, YB, 0).rotation.z = PI / 2; }
  named(put(m, rbox(.13, .016, .08, .005, mat(0x4ea8de, { roughness: .4 })), -.07, YB + .07, 0), 'ألواح مشحونة');
  named(put(m, rbox(.13, .016, .08, .005, mat(0xd8392f, { roughness: .4 })), -.07, YB - .07, 0), 'ألواح مشحونة');
  put(m, txt('+', .05), -.07, YB + .12, 0); put(m, txt('−', .05), -.07, YB - .12, 0);
  const gap = .55, screen = new THREE.Mesh(new THREE.CylinderGeometry(R, R, .12, 64, 1, true, 3 * PI / 2 + gap, TAU - 2 * gap), mat(0xd3d6d9, { roughness: .5, side: THREE.DoubleSide }));
  screen.rotation.x = PI / 2; named(put(m, screen, XC, YB, 0), 'ورقة تصوير أو شاشة فوسفوريّة');
  // the three paths: beta bends towards +, alpha towards -, gamma goes straight
  const xp = -.135, xe = .005;
  const path = k => { const pts = []; for (let x = xp; x < .6; x += .01) { const d = x < xe ? (x - xp) ** 2 : (xe - xp) ** 2 + 2 * (xe - xp) * (x - xe); const y = YB + k * d; pts.push(V(x, y, 0)); if (x > XC && (x - XC) ** 2 + (y - YB) ** 2 >= (R - .004) ** 2) break; } return pts; };
  const beams = [[1.3, 0x7b3fa0, 'جسيمات β', 'β'], [0, 0x2e9e3e, 'أشعّة γ', 'γ'], [-.75, 0xf08c1e, 'جسيمات α', 'α']].map(([k, c, name, sym]) => {
    const pts = path(k), M = mat(c, { roughness: .4 });
    tube(m, pts, .005, M, name);
    const lp = pts[Math.floor(pts.length * .78)]; put(m, txt(sym, .05, { italic: true }), lp.x, lp.y + .03, .02);
    const dots = [0, .5].map(o => { const d = named(put(m, ball(.011, M, 12)), name); d.userData.o = o; return d; });
    return { pts, dots };
  });
  return {
    update(dt, t) {
      for (const { pts, dots } of beams) for (const d of dots) {
        const f = ((t * .22 + d.userData.o) % 1) * (pts.length - 1), i = Math.floor(f);
        d.position.lerpVectors(pts[i], pts[Math.min(i + 1, pts.length - 1)], f - i);
      }
    },
  };
}

/* p195: penetrating power - paper, aluminium, lead (side view, upright) */
function buildPenetration(g, s) {
  const m = unit(g, s), YA = .42, YBt = .3, YG = .15, X0 = -.37;
  named(put(m, rbox(.006, .44, .26, .002, mat(0xf2f3f1, { roughness: .8, side: THREE.DoubleSide })), -.104, .25, 0), 'ورقة');
  named(put(m, rbox(.008, .44, .26, .002, mat(0xcfd3d7, { roughness: .3, metalness: .6 })), .094, .25, 0), 'ألمنيوم');
  named(put(m, rbox(.12, .46, .28, .01, mat(0x4a4d50, { roughness: .5, metalness: .3 })), .354, .25, 0), 'رصاص');
  put(m, txt('α', .07, { italic: true }), -.45, YA, 0); put(m, txt('β', .07, { italic: true }), -.45, YBt, 0); put(m, txt('γ', .07, { italic: true }), -.45, YG, 0);
  const blk = mat(0x333333, { roughness: .5 });
  arrowAB(m, V(-.33, YA, 0), V(-.03, YA, 0), .003, blk);
  arrowAB(m, V(-.35, YBt, 0), V(.06, YBt, 0), .003, blk);
  const alpha = named(nucleus(2, 2, .022, { pCol: 0xc9ced3, nCol: 0xd8392f }), 'جسيمات ألفا'); m.add(alpha);
  const beta = named(ball(.012, mat(0x9cc7e8, { roughness: .35 }), 14), 'جسيمات بيتا'); m.add(beta);
  const waves = [0, 1, 2].map(() => named(waveLine(m, 160, 0x4a90d0), 'أشعّة غاما'));
  const a = V(), b = V(), up = V(0, 1, 0);
  return {
    update(dt, t) {
      const k = (t / 4) % 1;                                      // alpha stops at the paper
      alpha.position.set(X0 + (-.135 - X0) * smooth(0, .6, k), YA, 0); alpha.visible = k < .85; alpha.rotation.x = t * .5;
      const kb = ((t + 1) / 4) % 1;                               // beta passes the paper and stops at the aluminium
      beta.position.set(X0 + (.08 - X0) * smooth(0, .6, kb), YBt, 0); beta.visible = kb < .85;
      waves.forEach((w, i) => { const y = YG + (i - 1) * .03; a.set(-.36, y, 0); b.set(.33, y, 0); w.set(a, b, up, .009, .045, t * 3, x => (x < .86 ? 1 : 1 - (x - .86) / .14 * .7)); });
    },
  };
}

/* p197: the Geiger counter (flat drawing on the page) */
function buildGeiger(g, s) {
  const m = unit(g, s), dev = named(new THREE.Group(), 'عدّاد غايغر'); m.add(dev);
  const TY = .08, TZ = -.23, TX = .077, L = .42;
  const shell = put(dev, cyl(.075, .075, L, new THREE.MeshStandardMaterial({ color: 0xb9c0c6, metalness: .6, roughness: .3, transparent: true, opacity: .42, side: THREE.DoubleSide, depthWrite: false }), 40, true), TX, TY, TZ); shell.rotation.z = PI / 2;
  put(dev, cyl(.076, .076, .03, mat(0x8e959b, { metalness: .7, roughness: .3 }), 40), TX - L / 2, TY, TZ).rotation.z = PI / 2;
  put(dev, new THREE.Mesh(new THREE.TorusGeometry(.072, .006, 8, 40), mat(0x6d7378, { metalness: .6 })), TX + L / 2, TY, TZ).rotation.y = PI / 2;
  put(dev, cyl(.004, .004, L * .9, mat(0xc9783f, { metalness: .9, roughness: .3 }), 8), TX, TY, TZ).rotation.z = PI / 2;
  put(dev, cyl(.01, .01, .04, mat(0xc8342b), 10), TX - L / 2 - .02, TY + .02, TZ).rotation.z = PI / 2;
  put(dev, cyl(.01, .01, .04, mat(0xc9a23a), 10), TX - L / 2 - .02, TY - .02, TZ).rotation.z = PI / 2;
  put(m, txt('+', .045), TX - L / 2 - .06, TY + .03, TZ); put(m, txt('−', .045), TX - L / 2 - .06, TY - .03, TZ);
  const ionM = mat(0x4a8fd6, { roughness: .35 }), ions = [];
  for (let i = 0; i < 6; i++) { const io = put(dev, ball(.011, ionM, 12), TX - .15 + i * .06, TY + ((i % 2) ? .035 : -.035), TZ + ((i % 3) - 1) * .02); io.userData.home = io.position.clone(); ions.push(io); }
  // counter box with its display
  const box = put(dev, rbox(.22, .12, .14, .015, mat(0xd7dbde, { roughness: .45 })), .21, .06, .19);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const c2 = cv.getContext('2d'); const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const disp = put(dev, new THREE.Mesh(new THREE.PlaneGeometry(.12, .045), new THREE.MeshBasicMaterial({ map: tex })), .21, .09, .19 + .0705);
  for (let i = 0; i < 3; i++) put(dev, cyl(.012, .012, .02, mat(0xc9a23a, { metalness: .8, roughness: .3 }), 14), .14 + i * .05, .03, .27).rotation.x = PI / 2;
  const spk = put(dev, cyl(.06, .06, .02, mat(0x2a2c2e, { roughness: .5 }), 32), -.25, .01, .33);
  put(dev, cyl(.025, .025, .022, mat(0x55595d, { roughness: .5 }), 20), -.25, .012, .33);
  cable(dev, [V(TX - L / 2 - .04, TY + .02, TZ), V(-.2, .05, -.05), V(.0, .03, .17), V(.1, .06, .19)], 0xb5332b, .004);
  cable(dev, [V(TX - L / 2 - .04, TY - .02, TZ), V(-.22, .03, -.02), V(-.05, .02, .2), V(.1, .05, .21)], 0x1e1e1e, .004);
  cable(dev, [V(.1, .04, .23), V(-.05, .02, .3), V(-.2, .02, .33)], 0x1e1e1e, .004);
  void box; void spk; void disp;
  // incoming radiation through the window (wavy line)
  const ray = waveLine(dev, 80, 0xd98a2b); named(ray, 'الإشعاع النّوويّ');
  const r0 = V(.45, TY + .06, TZ - .02), r1 = V(TX + .06, TY + .01, TZ), side = V(0, 1, 0);
  let count = 9650, next = 1.5, hit = -1, ht = 0;
  const draw = () => { c2.fillStyle = '#1a1c1e'; c2.fillRect(0, 0, 256, 96); c2.font = '700 64px monospace'; c2.textAlign = 'right'; c2.fillStyle = '#5a2020'; c2.fillText('88', 110, 70); c2.fillStyle = '#e0473c'; c2.fillText(String(count), 245, 70); tex.needsUpdate = true; };
  draw();
  return {
    update(dt, t) {
      ray.set(r0, r1, side, .008, .03, t * 4);
      next -= dt;
      if (next <= 0) { next = 1.6; hit = (hit + 1) % ions.length; ht = 0; count++; draw(); }   // each ionisation is counted
      ions.forEach((io, i) => {
        if (i === hit && ht < 1) { ht += dt * 1.2; io.position.lerpVectors(io.userData.home, V(io.userData.home.x, TY, TZ), smooth(0, 1, ht)); }
        else io.position.copy(io.userData.home).setY(io.userData.home.y + Math.sin(t * 1.5 + i) * .004);
      });
    },
  };
}

/* ======================================================================== */
export default {
  163: [
    { u: .489, v: .270, w: .196, label: 'احتراق قطعة الخبز', build: buildBread },
    { u: .492, v: .685, w: .226, label: 'تسخين السّكّر في الملعقة', build: buildSugar },
  ],
  164: [{ u: .461, v: .573, w: .099, lab: 'molecules', label: 'التّوزّع الإلكتروني لذرّة الكربون', build: buildCarbonAtom }],
  165: [
    { u: .779, v: .383, w: .195, lab: 'molecules', label: 'نموذج جزيء غاز الإيتان', build: molPop('ethane') },
    { u: .764, v: .543, w: .184, lab: 'molecules', label: 'نموذج جزيء غاز الإيتلن', build: molPop('ethene') },
    { u: .747, v: .710, w: .242, lab: 'molecules', label: 'نموذج جزيء غاز الإستيلين', build: molPop('ethyne', { tilt: .15 }) },
  ],
  167: [
    { u: .294, v: .294, w: .412, lab: 'conductivity', label: 'ناقليّة محلول حمض الخلّ CH₃COOH', build: (g, s) => buildConductivity(g, s, false) },
    { u: .687, v: .294, w: .402, lab: 'conductivity', label: 'ناقليّة محلول كلوريد الصّوديوم NaCl', build: (g, s) => buildConductivity(g, s, true) },
  ],
  173: [
    { u: .570, v: .265, w: .116, lab: 'molecules', label: 'الميتان CH₄', build: molPop('methane') },
    { u: .548, v: .489, w: .152, lab: 'molecules', label: 'الإيتان C₂H₆', build: molPop('ethane') },
    { u: .558, v: .703, w: .173, lab: 'molecules', label: 'البروبان C₃H₈', build: molPop('propane') },
  ],
  175: [{ u: .491, v: .276, w: .568, lab: 'refinery', label: 'الحصول على غاز الميتان من النّفايات', build: buildBiogas }],
  179: [
    { u: .390, v: .275, w: .179, lab: 'molecules', label: 'الإيتن (الإيتيلن) C₂H₄', build: molPop('ethene') },
    { u: .382, v: .487, w: .195, lab: 'molecules', label: 'البروبن (البروبلن) C₃H₆', build: molPop('propene') },
  ],
  180: [{ u: .366, v: .857, w: .200, lab: 'molecules', label: 'الإيتين (الأستيلين) C₂H₂', build: molPop('ethyne', { tilt: .15 }) }],
  181: [
    { u: .361, v: .276, w: .189, lab: 'molecules', label: 'البروبين C₃H₄', build: molPop('propyne', { tilt: .2 }) },
    { u: .299, v: .636, w: .392, lab: 'molecules', label: 'غاز الأستيلين وغاز الأكسجين', build: buildTorch },
  ],
  188: [{ u: .706, v: .379, w: .379, lab: 'refinery', label: 'مصفاة النّفط', build: buildRefinery }],
  192: [{ u: .494, v: .664, w: .678, lab: 'radiation', label: 'نواة ذرّة عنصر مشعّ', build: buildEmission }],
  193: [
    { u: .216, v: .371, w: .179, lab: 'radiation', label: 'نواة الكربون', build: buildCarbonNucleus },
    { u: .495, v: .761, w: .447, lab: 'radiation', label: 'نظائر الكربون', build: buildIsotopes },
  ],
  194: [{ u: .503, v: .786, w: .584, lab: 'radiation', label: 'انحراف الإشعاعات النّوويّة', build: buildDeflection }],
  195: [{ u: .505, v: .684, w: .505, lab: 'radiation', label: 'نفوذيّة الإشعاعات النّوويّة', build: buildPenetration }],
  197: [{ u: .290, v: .216, w: .273, lab: 'radiation', label: 'عدّاد غايغر', build: buildGeiger }],
};
