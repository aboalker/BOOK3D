// Shared chemistry toolkit (Units 4-6). Glassware, liquids, particles, atoms and bonds, burner, conductivity circuit.
// Every chemistry lab and pop-up imports from here so the bench looks the same everywhere. Scale: 1 unit = 10 cm
// (a 250 mL beaker is about 0.7 x 0.95 units). Colours of atoms follow the book's model kits; liquids are calm, real.
import { THREE, RoundedBoxGeometry, V, mat, basic, named, cable, makeBattery, makeSwitch, stepSwitch, textSprite } from './core.js';
export { THREE, RoundedBoxGeometry, V, mat, basic, named, cable, makeBattery, makeSwitch, stepSwitch, textSprite };

/** Atom colours as the book's model kits draw them (C black, H white, O red, N blue, Cl green, Na purple...). */
export const ATOM = {
  H: { c: 0xf4f4f1, r: .16, name: 'ذرة هيدروجين' }, C: { c: 0x2b2d2f, r: .24, name: 'ذرة كربون' },
  O: { c: 0xd8352a, r: .22, name: 'ذرة أكسجين' }, N: { c: 0x2f6fb5, r: .22, name: 'ذرة نتروجين' },
  Cl: { c: 0x3fa34d, r: .27, name: 'ذرة كلور' }, Na: { c: 0x8e5bb5, r: .3, name: 'ذرة صوديوم' },
  S: { c: 0xe8c547, r: .27, name: 'ذرة كبريت' }, Ca: { c: 0x9aa3a8, r: .3, name: 'ذرة كالسيوم' },
};
/** Liquid colours: water, and the book's indicator colours (litmus red in acids, blue in bases). */
export const LIQ = { water: 0xcfe6f2, acidLitmus: 0xd9474a, baseLitmus: 0x3f74c9, neutralLitmus: 0x8a6bb8, cuso4: 0x3b8fd1, kmno4: 0x8e2a8a, oil: 0xe3c35a, milky: 0xf1efe9 };

export const glassMat = () => new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .05, metalness: 0, transmission: .92, thickness: .05, transparent: true, opacity: .32, side: THREE.DoubleSide, depthWrite: false });
export const liquidMat = c => new THREE.MeshPhysicalMaterial({ color: c, roughness: .15, transmission: .35, transparent: true, opacity: .78, depthWrite: false });

/** Open cylinder of glass with a rim; returns group with .setLevel(0..1) and .setColor(hex). */
function vessel({ r = .34, h = .95, name, spout = false, graduated = true }) {
  const g = new THREE.Group(); named(g, name);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r * .97, h, 40, 1, true), glassMat()); wall.position.y = h / 2;
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(r * .97, 40), glassMat()); bottom.rotation.x = -Math.PI / 2; bottom.position.y = .005;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r, .012, 8, 40), glassMat()); rim.rotation.x = Math.PI / 2; rim.position.y = h;
  g.add(wall, bottom, rim);
  if (spout) { const sp = new THREE.Mesh(new THREE.ConeGeometry(.05, .08, 12, 1, true), glassMat()); sp.rotation.z = Math.PI / 2.4; sp.position.set(r + .02, h - .02, 0); g.add(sp); }
  if (graduated) for (let i = 1; i <= 4; i++) { const t = new THREE.Mesh(new THREE.BoxGeometry(.004, .004, .09), basic(0xffffff, { opacity: .55 })); t.position.set(0, h * i / 5, r + .002); t.rotation.y = Math.PI / 2; g.add(t); }
  const liq = new THREE.Mesh(new THREE.CylinderGeometry(r * .95, r * .93, 1, 40), liquidMat(LIQ.water)); named(liq, 'المحلول');
  const surf = liq; g.add(liq);
  g.userData.level = 0;
  g.setLevel = k => { k = Math.max(0, Math.min(1, k)); g.userData.level = k; liq.visible = k > .003; liq.scale.y = Math.max(.001, k * h * .92); liq.position.y = liq.scale.y / 2 + .01; };
  g.setColor = c => liq.material.color.set(c);
  g.setOpacity = o => { liq.material.opacity = o; };
  g.liquid = surf; g.top = () => liq.scale.y + .01; g.radius = r; g.height = h;
  g.setLevel(.5);
  return g;
}
export const makeBeaker = (o = {}) => vessel({ name: 'بيشر (كأس زجاجية)', spout: true, ...o });
export const makeTestTube = (o = {}) => { const g = vessel({ r: .085, h: .75, name: 'أنبوب اختبار', graduated: false, ...o }); const b = new THREE.Mesh(new THREE.SphereGeometry(.083, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), glassMat()); b.position.y = .01; g.add(b); return g; };

/** Volumetric flask (دورق عياري / حوجلة): bulb + neck with the calibration mark. */
export function makeFlask({ name = 'دورق عياري' } = {}) {
  const g = new THREE.Group(); named(g, name);
  const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24, y = t * 1.25; const r = y < .55 ? .34 * Math.sin(Math.min(1, (y + .08) / .6) * Math.PI * .5 + .3) : .055; pts.push(new THREE.Vector2(Math.max(.05, y < .62 ? r : .055), y)); }
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), glassMat()); g.add(body);
  const mark = new THREE.Mesh(new THREE.TorusGeometry(.058, .004, 6, 24), basic(0xffffff, { opacity: .9 })); mark.rotation.x = Math.PI / 2; mark.position.y = 1.02; named(mark, 'خط العيار'); g.add(mark);
  const liq = new THREE.Mesh(new THREE.SphereGeometry(.3, 32, 16, 0, Math.PI * 2, Math.PI * .35, Math.PI * .65), liquidMat(LIQ.water)); liq.position.y = .3; g.add(liq);
  g.setColor = c => liq.material.color.set(c); g.setLevel = k => { liq.visible = k > .01; liq.scale.setScalar(.6 + .4 * Math.min(1, k)); };
  return g;
}

/** Laboratory balance with a digital display; .setReading(grams). */
export function makeBalance() {
  const g = new THREE.Group(); named(g, 'ميزان حسّاس');
  const base = new THREE.Mesh(new RoundedBoxGeometry(1.1, .22, .9, 4, .06), mat(0xe9ece9, { roughness: .4 })); base.position.y = .11; g.add(base);
  const pan = new THREE.Mesh(new THREE.CylinderGeometry(.36, .36, .03, 40), mat(0xc9ced2, { metalness: .8, roughness: .25 })); pan.position.set(0, .26, -.05); named(pan, 'كفّة الميزان'); g.add(pan);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 72; const c2 = cv.getContext('2d'); const tex = new THREE.CanvasTexture(cv);
  const disp = new THREE.Mesh(new THREE.PlaneGeometry(.42, .12), new THREE.MeshBasicMaterial({ map: tex })); disp.position.set(0, .14, .452); g.add(disp);
  g.setReading = v => { c2.fillStyle = '#1d2a25'; c2.fillRect(0, 0, 256, 72); c2.fillStyle = '#d4f0c8'; c2.font = '700 46px monospace'; c2.textAlign = 'right'; c2.fillText(`${Number(v).toFixed(1)} g`, 240, 52); tex.needsUpdate = true; };
  g.setReading(0); g.pan = pan; return g;
}

/** Bunsen-style burner (موقد) with a soft time-animated flame; .setOn(bool), .update(dt). */
export function makeBurner() {
  const g = new THREE.Group(); named(g, 'موقد');
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.22, .26, .06, 32), mat(0x3a3f44, { metalness: .6, roughness: .4 })); base.position.y = .03;
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .5, 20), mat(0x9aa1a7, { metalness: .8, roughness: .3 })); tube.position.y = .31;
  const flame = new THREE.Mesh(new THREE.ConeGeometry(.06, .26, 20, 1, true), basic(0x6fa8ff, { opacity: .55 })); flame.position.y = .7;
  const core = new THREE.Mesh(new THREE.ConeGeometry(.03, .14, 16, 1, true), basic(0xffd27a, { opacity: .7 })); core.position.y = .64;
  g.add(base, tube, flame, core); let on = true, t = 0;
  g.setOn = v => { on = v; flame.visible = core.visible = v; };
  g.update = dt => { if (!on) return; t += dt; const s = 1 + .08 * Math.sin(t * 23) + .05 * Math.sin(t * 37); flame.scale.set(1, s, 1); core.scale.set(1, 2 - s, 1); };
  g.tip = () => V(0, .82, 0); return g;
}

/** Ball-and-stick molecule from atoms [{ el, p:[x,y,z] }] and bonds [[i, j, order]]. Returns group with .setMode('ball'|'space'). */
export function makeMolecule(atoms, bonds, { scale = 1 } = {}) {
  const g = new THREE.Group(); const balls = [];
  atoms.forEach(a => {
    const A = ATOM[a.el]; const m = new THREE.Mesh(new THREE.SphereGeometry(A.r, 28, 18), mat(A.c, { roughness: .35 }));
    m.position.set(...a.p).multiplyScalar(scale); named(m, A.name); m.userData.el = a.el; m.userData.r = A.r; g.add(m); balls.push(m);
  });
  const stickM = mat(0xbfc4c7, { roughness: .4 }), sticks = [];
  bonds.forEach(([i, j, n = 1]) => {
    const a = balls[i].position, b = balls[j].position, d = b.clone().sub(a), L = d.length();
    const side = new THREE.Vector3().crossVectors(d, Math.abs(d.y) < .9 * L ? V(0, 1, 0) : V(1, 0, 0)).normalize();
    for (let k = 0; k < n; k++) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, L, 12), stickM);
      s.position.copy(a).add(b).multiplyScalar(.5).addScaledVector(side, (k - (n - 1) / 2) * .1);
      s.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
      named(s, n === 1 ? 'رابطة مشتركة أحادية' : n === 2 ? 'رابطة مشتركة ثنائية' : 'رابطة مشتركة ثلاثية'); g.add(s); sticks.push(s);
    }
  });
  g.setMode = mode => { const sp = mode === 'space'; balls.forEach(b => b.scale.setScalar(sp ? 2.1 : 1)); sticks.forEach(s => (s.visible = !sp)); };
  g.balls = balls; return g;
}

/** Small charged particles (ions) as instanced spheres moving inside a box; .update(dt, drift) with optional drift per sign. */
export function makeIons(n, { color = 0xd8352a, r = .035, box = [.5, .6, .5], name = 'أيونات' } = {}) {
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), mat(color, { roughness: .4 }), n); named(im, name);
  const P = [], Vv = [], m4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { P.push(V((Math.random() - .5) * box[0], Math.random() * box[1], (Math.random() - .5) * box[2])); Vv.push(V().randomDirection().multiplyScalar(.08)); }
  im.update = (dt, drift = 0) => {
    for (let i = 0; i < n; i++) {
      const p = P[i], v = Vv[i]; v.x += (Math.random() - .5) * dt * .6 + drift * dt; v.y += (Math.random() - .5) * dt * .6; v.z += (Math.random() - .5) * dt * .6; v.multiplyScalar(.985);
      p.addScaledVector(v, dt);
      for (const [k, lim] of [['x', box[0] / 2], ['z', box[2] / 2]]) if (Math.abs(p[k]) > lim) { p[k] = Math.sign(p[k]) * lim; v[k] *= -1; }
      if (p.y < 0) { p.y = 0; v.y *= -1; } if (p.y > box[1]) { p.y = box[1]; v.y *= -1; }
      m4.makeTranslation(p.x, p.y, p.z); im.setMatrixAt(i, m4);
    }
    im.instanceMatrix.needsUpdate = true;
  };
  im.update(0); return im;
}

/** Rising gas bubbles inside a vessel of radius r; .update(dt, rate 0..1). */
export function makeBubbles(r = .3, top = .8, n = 40) {
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(.018, 8, 6), basic(0xffffff, { opacity: .7 }), n); named(im, 'فقاعات غاز');
  const P = Array.from({ length: n }, () => V((Math.random() - .5) * r * 1.4, Math.random() * top, (Math.random() - .5) * r * 1.4)), m4 = new THREE.Matrix4();
  im.update = (dt, rate = 1) => {
    for (let i = 0; i < n; i++) { const p = P[i]; p.y += dt * (.25 + (i % 5) * .05); if (p.y > top) { p.y = 0; p.x = (Math.random() - .5) * r * 1.4; p.z = (Math.random() - .5) * r * 1.4; }
      const s = i / n < rate ? 1 : 0; m4.makeScale(s, s, s).setPosition(p); im.setMatrixAt(i, m4); }
    im.instanceMatrix.needsUpdate = true;
  };
  im.update(0, 0); return im;
}

/** Conductivity circuit (book figures pp 118, 126, 154, 167): battery, switch, lamp and two electrodes dipping into a
 *  beaker. Returns group with .setConduct(0..1) (lamp brightness), .beaker, .update(dt, on). */
export function makeConductivityRig() {
  const g = new THREE.Group();
  const bk = makeBeaker({ r: .42, h: 1 }); bk.position.set(0, 0, 0); g.add(bk);
  const elM = mat(0x6d7378, { metalness: .5, roughness: .45 });
  const e1 = named(new THREE.Mesh(new RoundedBoxGeometry(.06, 1.05, .16, 3, .02), elM), 'مسرى'); e1.position.set(-.18, .75, 0);
  const e2 = e1.clone(); named(e2, 'مسرى'); e2.position.x = .18; g.add(e1, e2);
  const bat = makeBattery(); bat.scale.setScalar(.55); bat.position.set(-1.3, 0, .3); named(bat, 'مولّد (بطارية)'); g.add(bat);
  const sw = makeSwitch(); sw.scale.setScalar(.6); sw.position.set(-1.1, 0, -.6); g.add(sw);
  const lampG = new THREE.Group(); lampG.position.set(1.2, 0, 0); named(lampG, 'مصباح');
  const sock = new THREE.Mesh(new THREE.CylinderGeometry(.12, .14, .22, 20), mat(0x3a3f44, { metalness: .5 })); sock.position.y = .11;
  const bulbM = new THREE.MeshPhysicalMaterial({ color: 0xfff6dc, roughness: .1, transmission: .6, transparent: true, opacity: .7, emissive: 0xffc861, emissiveIntensity: 0 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.2, 24, 16), bulbM); bulb.position.y = .38;
  const light = new THREE.PointLight(0xffd27a, 0, 3); light.position.y = .4; lampG.add(sock, bulb, light); g.add(lampG);
  cable(g, [V(-1.05, .45, .3), V(-.6, 1.2, .2), e1.position.clone().add(V(0, .52, 0))], 0xb5332b, .025);
  cable(g, [e2.position.clone().add(V(0, .52, 0)), V(.7, 1.1, 0), V(1.2, .2, 0)], 0x1e1e1e, .025);
  cable(g, [V(1.2, .1, .1), V(.2, .05, -.9), V(-1.1, .1, -.6)], 0x1e1e1e, .025);
  let k = 0;
  g.setConduct = v => { k = v; };
  g.update = (dt, on) => { const target = on ? k : 0; bulbM.emissiveIntensity += (target * 2.4 - bulbM.emissiveIntensity) * Math.min(1, dt * 6); light.intensity = bulbM.emissiveIntensity * .6; stepSwitch(sw, on, dt); };
  g.beaker = bk; g.electrodes = [e1, e2]; g.switch = sw; return g;
}
