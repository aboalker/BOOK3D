// Shared 3D lab toolkit. Every lab module imports from here so all scenes share one look.
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
export { THREE, RoundedBoxGeometry };

export const COL = { copper: 0xc9783f, field: 0x7cc4ff, arrow: 0xd4ecff, current: 0xffcf6b, force: 0xff8a3d, north: 0xd8352a, south: 0x2f6fb5 };
export const UP = new THREE.Vector3(0, 1, 0);
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
export const easeIO = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
/** 0.00002 -> "2.00×10⁻⁵" */
export function sci(v, digits = 2) {
  if (!v) return '0';
  const e = Math.floor(Math.log10(Math.abs(v))); const m = v / 10 ** e;
  if (e === 0) return m.toFixed(digits);
  return `${m.toFixed(digits)}×10${String(e).split('').map(c => SUP[c]).join('')}`;
}

/** Name shown on hover: walk up from a hit object to the first ancestor with userData.name. */
export function partName(o, stop) { while (o && o !== stop) { if (o.userData?.name) return o.userData.name; o = o.parent; } return null; }
export const named = (obj, name) => { obj.userData.name = name; return obj; };

export const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .55, ...o });
export const copperMat = () => new THREE.MeshPhysicalMaterial({ color: COL.copper, metalness: 1, roughness: .26, clearcoat: .3 });
export const basic = (color, o = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, ...o });

/** Cast/receive shadows on every lit, opaque mesh under g. Call once at the end of build(). */
export function shadows(g) {
  g.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.material.transparent && !(o.material instanceof THREE.MeshBasicMaterial)) { o.castShadow = true; o.receiveShadow = true; } });
}

/* ---------------- hardware ---------------- */
export function makeCompass(s = 1) {
  const c = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.32, .35, .09, 48), mat(0x2b2f33, { metalness: .7, roughness: .3 }));
  const face = new THREE.Mesh(new THREE.CylinderGeometry(.285, .285, .094, 48), mat(0xf4f0e8, { roughness: .6 }));
  const ticks = new THREE.Mesh(new THREE.RingGeometry(.22, .25, 48, 1), new THREE.MeshBasicMaterial({ color: 0x9aa1a7 })); ticks.rotation.x = -Math.PI / 2; ticks.position.y = .048;
  const needle = new THREE.Group();
  const g = new THREE.ConeGeometry(.055, .25, 4);
  const n = new THREE.Mesh(g, mat(COL.north, { roughness: .35 })); n.rotation.z = -Math.PI / 2; n.position.x = .125; n.scale.set(.3, 1, 1);
  const so = new THREE.Mesh(g, mat(0x9aa2a9, { roughness: .35 })); so.rotation.z = Math.PI / 2; so.position.x = -.125; so.scale.set(.3, 1, 1);
  const pin = new THREE.Mesh(new THREE.SphereGeometry(.025, 12, 12), mat(0xc9a14a, { metalness: 1, roughness: .3 })); pin.position.y = .01;
  needle.add(n, so, pin); needle.position.y = .075;
  c.add(base, face, ticks, needle); c.scale.setScalar(s);
  c.userData.compass = { needle, yaw: Math.PI / 2, w: 0 }; c.userData.name = 'إبرة مغناطيسية';
  return c;
}
/** Spring the needle toward the horizontal field (bx, bz) in the compass's parent frame. Needle north = +x local. */
export function stepCompass(c, bx, bz, dt) {
  const u = c.userData.compass, diff = wrapPi(Math.atan2(-bz, bx) - c.rotation.y - u.yaw);
  u.w += (diff * 36 - u.w * 5) * dt; u.yaw += u.w * dt; u.needle.rotation.y = u.yaw;
}
export function makeBattery() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(1.2, .78, .64, 5, .1), mat(0x24282d, { roughness: .4, metalness: .2 })); body.position.y = .39;
  const band = new THREE.Mesh(new RoundedBoxGeometry(1.22, .22, .66, 5, .06), mat(0xd9894b, { roughness: .35, metalness: .3 })); band.position.y = .52;
  const tp = new THREE.Mesh(new THREE.CylinderGeometry(.08, .09, .16, 24), mat(0xc8342b, { roughness: .35 })); tp.position.set(-.3, .85, 0);
  const tn = new THREE.Mesh(new THREE.CylinderGeometry(.08, .09, .16, 24), mat(0x1b1b1b, { roughness: .35 })); tn.position.set(.3, .85, 0);
  const plus = textSprite('+', { size: 64, color: '#fff', bg: null }); plus.position.set(-.3, 1.12, 0); plus.scale.setScalar(.22);
  g.add(body, band, tp, tn, plus);
  g.userData.terminals = { p: V(-.3, .92, 0), n: V(.3, .92, 0) }; g.userData.name = 'وحدة تغذية كهربائية';
  return g;
}
/** Knife switch. userData.toggle = true makes a click on it toggle the circuit (handled by the runtime). */
export function makeSwitch() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new RoundedBoxGeometry(1.6, .16, .7, 4, .07), mat(0xefe8dc, { roughness: .65 })); base.position.y = .08;
  const pm = copperMat();
  const p1 = new THREE.Mesh(new RoundedBoxGeometry(.16, .32, .26, 3, .04), pm); p1.position.set(-.6, .31, 0);
  const p2 = new THREE.Mesh(new RoundedBoxGeometry(.16, .32, .26, 3, .04), pm); p2.position.set(.6, .31, 0);
  const pivot = new THREE.Group(); pivot.position.set(-.6, .44, 0);
  const blade = new THREE.Mesh(new RoundedBoxGeometry(1.26, .05, .1, 2, .02), pm); blade.position.x = .63;
  const handle = new THREE.Mesh(new THREE.CapsuleGeometry(.075, .3, 8, 16), mat(0x1f1f1f, { roughness: .45 })); handle.position.set(1.2, .22, 0);
  pivot.add(blade, handle);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.2, .9), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = .5;
  g.add(base, p1, p2, pivot, hit);
  g.userData.toggle = true; g.userData.name = 'القاطعة'; g.userData.pivot = pivot; g.userData.terminals = { a: V(-.6, .3, 0), b: V(.6, .3, 0) };
  return g;
}
export function stepSwitch(sw, on, dt) { const p = sw.userData.pivot; p.rotation.z += ((on ? 0 : .95) - p.rotation.z) * Math.min(1, dt * 9); }
/** Bar magnet along +x (north half red at +x). */
export function makeBarMagnet(len = 2, w = .45) {
  const g = new THREE.Group();
  const n = new THREE.Mesh(new RoundedBoxGeometry(len / 2, w, w, 4, .05), mat(COL.north, { roughness: .4 })); n.position.x = len / 4;
  const s = new THREE.Mesh(new RoundedBoxGeometry(len / 2, w, w, 4, .05), mat(COL.south, { roughness: .4 })); s.position.x = -len / 4;
  const ln = textSprite('N', { size: 80 }); ln.position.set(len / 4, w / 2 + .02, 0); ln.scale.setScalar(.32);
  const ls = textSprite('S', { size: 80 }); ls.position.set(-len / 4, w / 2 + .02, 0); ls.scale.setScalar(.32);
  g.add(n, s, ln, ls); g.userData.name = 'مغناطيس مستقيم'; return g;
}
/** Horseshoe (U) magnet opening toward +z; the gap between the poles is centred at (0, h, 0), poles at x = ±gap/2. North pole is the +x arm. */
export function makeHorseshoe({ gap = 1.6, h = 1.1, depth = .9, arm = .45 } = {}) {
  const g = new THREE.Group();
  const r = gap / 2 + arm / 2;
  const bend = new THREE.Mesh(new THREE.TorusGeometry(r, arm / 2, 20, 48, Math.PI), mat(0x8a929a, { metalness: .8, roughness: .3 }));
  bend.rotation.z = Math.PI; bend.position.y = h - .6; bend.scale.z = depth / arm;
  const legN = new THREE.Mesh(new RoundedBoxGeometry(arm, 1.2, depth, 4, .06), mat(COL.north, { roughness: .4 })); legN.position.set(r, h, 0);
  const legS = new THREE.Mesh(new RoundedBoxGeometry(arm, 1.2, depth, 4, .06), mat(COL.south, { roughness: .4 })); legS.position.set(-r, h, 0);
  const ln = textSprite('N', { size: 80 }); ln.position.set(r, h + .75, 0); ln.scale.setScalar(.34);
  const ls = textSprite('S', { size: 80 }); ls.position.set(-r, h + .75, 0); ls.scale.setScalar(.34);
  g.add(bend, legN, legS, ln, ls); g.userData.name = 'مغناطيس'; g.userData.gapCenter = V(0, h, 0); return g;
}
/** Rubber-coated wire through points (world/group coords). */
export function cable(g, points, color = 0x1e1e1e, radius = .04) {
  const c = new THREE.CatmullRomCurve3(points.map(p => p.clone()), false, 'centripetal');
  const m = new THREE.Mesh(new THREE.TubeGeometry(c, 90, radius, 10, false), mat(color, { roughness: .5 }));
  m.castShadow = true; m.userData.name = 'سلك توصيل'; g.add(m); return m;
}
/** Round badge or plain text as a camera-facing sprite. */
export function textSprite(txt, { size = 70, color = '#fff', bg = null, w = 128, h = 128 } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d');
  if (bg) { g.fillStyle = bg; g.beginPath(); g.arc(w / 2, h / 2, Math.min(w, h) / 2 - 8, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.arc(w / 2, h / 2 - 12, Math.min(w, h) / 2 - 22, Math.PI, 0); g.fill(); }
  g.fillStyle = color; g.font = `700 ${size}px "IBM Plex Sans Arabic", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
}
export const poleBadge = (txt) => { const s = textSprite(txt, { bg: txt === 'N' ? '#d8352a' : '#2f6fb5' }); s.scale.setScalar(.55); return s; };
/** Arrow made of a shaft + head; call arrow.setLen(l). Points along +y; orient with quaternion. */
export function makeArrow(color = COL.force, thick = 1) {
  const g = new THREE.Group(); const m = mat(color, { roughness: .35, emissive: color, emissiveIntensity: .3 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.04 * thick, .04 * thick, 1, 16), m);
  const head = new THREE.Mesh(new THREE.ConeGeometry(.11 * thick, .28 * thick, 24), m);
  g.add(shaft, head);
  g.setLen = l => { shaft.scale.y = Math.max(.001, l); shaft.position.y = l / 2; head.position.y = l + .14 * thick; };
  g.setLen(1); return g;
}
export function pointArrow(arrow, dir) { arrow.quaternion.setFromUnitVectors(UP, dir.clone().normalize()); }

/**
 * Field lines from shapes described in (axial a, radial r) around the x axis, swept to several planes phi.
 * Returns { update(dt, speed, sign, opacity) } which animates flowing arrowheads.
 */
export function fieldLines(g, shapes, phis, thick = .016) {
  const lines = [];
  const am = basic(COL.arrow);
  const cg = new THREE.ConeGeometry(.075, .24, 14);
  shapes.forEach(sh => phis.forEach(phi => {
    const pts = sh.pts.map(([a, r]) => V(a, r * Math.cos(phi), r * Math.sin(phi)));
    const curve = new THREE.CatmullRomCurve3(pts, !!sh.closed, 'centripetal');
    const m = basic(COL.field, { opacity: .6 });
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, sh.closed ? 200 : 50, thick, 8, !!sh.closed), m));
    const arrows = []; const n = sh.arrows ?? 2;
    for (let k = 0; k < n; k++) { const a = new THREE.Mesh(cg, am); a.userData.t = k / n + phi * .05; g.add(a); arrows.push(a); }
    lines.push({ curve, m, arrows, closed: !!sh.closed, len: curve.getLength() });
  }));
  const tmp = V();
  return {
    update(dt, speed, sgn, op) {
      am.opacity = Math.min(1, op + .2);
      lines.forEach(l => {
        l.m.opacity = op;
        l.arrows.forEach(a => {
          let t = a.userData.t + sgn * speed * dt / l.len * 6;
          t = ((t % 1) + 1) % 1; if (!l.closed && (t < .04 || t > .96)) t = sgn > 0 ? .04 : .96;
          a.userData.t = t;
          a.position.copy(l.curve.getPointAt(t));
          tmp.copy(l.curve.getTangentAt(t)).multiplyScalar(sgn >= 0 ? 1 : -1);
          a.quaternion.setFromUnitVectors(UP, tmp);
          a.visible = op > .05;
        });
      });
    },
  };
}

/* ---------------- assembly: drag parts apart and back into place ----------------
 * parts: [{ obj, home?: Vector3, homeRotY?, scatter?: Vector3, free?: bool, label? }]
 *   obj must be a direct child of the sim root group (which sits at the world origin).
 *   home defaults to obj.position at creation. free parts never snap (e.g. a compass you can move around).
 * returns { parts, allPlaced(), scatter(), reset(), update(dt), isDragging() }
 */
const ghostMat = new THREE.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: .16, depthWrite: false });
export function createAssembly(ctx, root, parts, { snap = .85, onChange = () => {} } = {}) {
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(), hitP = V(), off = V();
  parts.forEach(p => {
    p.home = (p.home || p.obj.position).clone(); p.homeRotY = p.homeRotY ?? p.obj.rotation.y; p.placed = true; p.tw = null;
    if (!p.free) {
      p.ghost = p.obj.clone(true);
      p.ghost.traverse(o => { if (o.isMesh) { o.material = ghostMat; o.castShadow = false; } if (o.isSprite) o.visible = false; });
      p.ghost.position.copy(p.home); p.ghost.rotation.y = p.homeRotY; p.ghost.visible = false; root.add(p.ghost);
    }
    p.obj.traverse(o => o.userData.part = p);
  });
  let drag = null;
  const partAt = e => {
    ctx.raycast(e, ray);
    for (const h of ray.intersectObjects(parts.map(p => p.obj), true)) { if (h.object.userData.part && h.object.visible !== false) return h.object.userData.part; }
    return null;
  };
  const down = e => {
    const p = partAt(e); if (!p) return;
    e.stopPropagation(); ctx.controls.enabled = false; ctx.canvas.setPointerCapture(e.pointerId);
    plane.set(UP, -p.home.y);
    ctx.raycast(e, ray); ray.ray.intersectPlane(plane, hitP);
    off.copy(p.obj.position).sub(hitP); off.y = 0;
    drag = { p, id: e.pointerId }; p.tw = null; ctx.consumeClick();
    ctx.canvas.style.cursor = 'grabbing';
  };
  const move = e => {
    if (!drag) { ctx.canvas.style.cursor = partAt(e) ? 'grab' : ''; return; }
    ctx.raycast(e, ray); if (!ray.ray.intersectPlane(plane, hitP)) return;
    const p = drag.p; p.obj.position.set(hitP.x + off.x, p.home.y + .25, hitP.z + off.z);
    if (!p.free) p.ghost.visible = true;
    if (p.placed) { p.placed = false; onChange(p); }
  };
  const up = () => {
    if (!drag) return;
    const p = drag.p; drag = null; ctx.controls.enabled = true; ctx.canvas.style.cursor = '';
    const d = Math.hypot(p.obj.position.x - p.home.x, p.obj.position.z - p.home.z);
    if (p.free) { p.tw = { to: V(p.obj.position.x, p.home.y, p.obj.position.z), rot: p.obj.rotation.y, k: 0 }; onChange(p); return; }
    if (d < snap) { p.tw = { to: p.home.clone(), rot: p.homeRotY, k: 0, place: true }; }
    else { p.tw = { to: V(p.obj.position.x, p.home.y, p.obj.position.z), rot: p.obj.rotation.y, k: 0 }; }
  };
  ctx.canvas.addEventListener('pointerdown', down, true);
  ctx.canvas.addEventListener('pointermove', move);
  ctx.canvas.addEventListener('pointerup', up);
  ctx.onDispose(() => { ctx.canvas.removeEventListener('pointerdown', down, true); ctx.canvas.removeEventListener('pointermove', move); ctx.canvas.removeEventListener('pointerup', up); });
  const api = {
    parts,
    isDragging: () => !!drag,
    allPlaced: () => parts.every(p => p.free || p.placed),
    scatter() {
      parts.forEach((p, i) => {
        if (p.free) return;
        const to = p.scatter ? p.scatter.clone() : p.home.clone().add(V(Math.cos(i * 2.4) * 2.6, 0, 2.2 + Math.sin(i * 2.4) * 1.2));
        p.tw = { to, rot: p.homeRotY + (i % 2 ? .5 : -.4), k: 0 }; p.placed = false; p.ghost.visible = true;
      });
      onChange();
    },
    reset() { parts.forEach(p => { p.tw = { to: p.home.clone(), rot: p.homeRotY, k: 0, place: true }; }); },
    update(dt) {
      parts.forEach(p => {
        if (p.tw) {
          const w = p.tw; if (w.k === 0) { w.from = p.obj.position.clone(); w.fromRot = p.obj.rotation.y; }
          w.k = Math.min(1, w.k + dt / .55); const e = easeIO(w.k);
          p.obj.position.lerpVectors(w.from, w.to, e); p.obj.position.y += Math.sin(Math.PI * e) * .35;
          p.obj.rotation.y = w.fromRot + (w.rot - w.fromRot) * e;
          if (w.k >= 1) { p.tw = null; if (w.place && !p.placed) { p.placed = true; onChange(p); } }
        }
        if (p.ghost) { p.ghost.visible = !p.placed; }
      });
      ghostMat.opacity = .12 + .08 * Math.sin(performance.now() / 300);
    },
  };
  return api;
}
