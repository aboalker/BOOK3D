import { THREE, RoundedBoxGeometry, V, UP, mat, named, shadows, clamp, easeIO } from '../core.js';

/*
 * Lesson «الطاقة وتحولاتها» (book pp 71-73): «الطاقة الميكانيكية» and «أمثلة عن تحولات الطاقة».
 * Three scenes from the book, switched in place (no rebuild):
 *   fall    - p71 figure: a ball falls without initial speed (Eₚ 1000 J at the top ... Eₖ 1000 J at the ground)
 *   coaster - p72 «تطبيق محلول»: a 500 kg car starts from rest at (أ) 30 m on a smooth winding track,
 *             (ب) 10 m, (ج) 20 m; g = 10 m.s⁻²
 *   swing   - p73 «أتفكّر»: Hind on the swing, points (أ) (ب) (ج)
 * The motion conserves E = Eₚ + Eₖ exactly (smooth track, no air resistance, as the book states).
 *
 * This file also exports the small helpers the three energy labs share (kinetic.js, potential.js):
 * calm energy colours, canvas tags with the book's subscripts (E_P -> E with a lowered P), energy bars, a camera tween.
 */

/* ---------------- shared helpers (used by kinetic.js and potential.js) ---------------- */
export const ECOL = { P: 0x4f7fae, K: 0xd39b3e, E: 0x6b8b7d };       // Eₚ calm blue, Eₖ ochre, E sage frame
const CSS = { P: '#3f6f9e', K: '#a8741f', E: '#3f5f52' };
const g0 = 10;   // g = 10 m.s⁻² as in the book

/** number in the book's style: 150000, 14.14, 0.25 */
export const fmtN = v => { const a = Math.abs(v); return a >= 100 ? String(Math.round(v)) : a >= 10 ? String(+v.toFixed(1)) : String(+v.toFixed(2)); };

function segs(s) {
  const out = []; let buf = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '_' && i + 1 < s.length) { if (buf) out.push({ t: buf }); buf = ''; out.push({ t: s[++i], sub: true }); }
    else buf += s[i];
  }
  if (buf) out.push({ t: buf });
  return out;
}
function drawLine(c, s, cx, cy, size, color) {
  const font = sub => `600 ${sub ? Math.round(size * .64) : size}px "IBM Plex Sans Arabic", "Segoe UI", sans-serif`;
  c.fillStyle = color; c.textBaseline = 'middle';
  if (/[؀-ۿ]/.test(s)) { c.font = font(false); c.direction = 'rtl'; c.textAlign = 'center'; c.fillText(s.replace(/_/g, ''), cx, cy); c.direction = 'ltr'; return; }
  const parts = segs(s); let W = 0;
  parts.forEach(p => { c.font = font(p.sub); p.w = c.measureText(p.t).width || 0; W += p.w; });
  let x = cx - W / 2; c.textAlign = 'left';
  parts.forEach(p => { c.font = font(p.sub); c.fillText(p.t, x, p.sub ? cy + size * .3 : cy); x += p.w; });
}
function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

/** Camera-facing text tag. tag.set(lines | string, colors?) redraws only when the text changes. `_X` makes X a subscript. */
export function makeTag({ w = 256, h = 96, height = .5, size = 40, color = '#14231E', bg = 'rgba(245,246,244,.93)' } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(height * w / h, height, 1); s.renderOrder = 5;
  let last = null;
  s.set = (lines, colors) => {
    lines = [].concat(lines); const key = lines.join('|') + (colors || []).join('');
    if (key === last) return; last = key;
    c.clearRect(0, 0, w, h);
    if (bg) { c.fillStyle = bg; rrect(c, 4, 4, w - 8, h - 8, Math.min(22, h / 3)); c.fill(); }
    const lh = (h - 16) / lines.length;
    lines.forEach((ln, i) => drawLine(c, ln, w / 2, 8 + lh * (i + .5) + 2, Math.min(size, lh * .78), colors?.[i] || color));
    tex.needsUpdate = true;
  };
  return s;
}

/**
 * Energy bars on a small stand. spec: [{ k: 'P'|'K'|'E', sym, name, col? }]; 'E' is drawn stacked (Eₚ + Eₖ) so the sum is visible.
 * bars.set({ P, K }, max, showNumbers)
 */
export function makeEnergyBars(spec, { H = 2.6, w = .4, gap = .3, numbers = true } = {}) {
  const g = named(new THREE.Group(), 'مخطّط الطاقة');
  const n = spec.length, W = n * w + (n - 1) * gap + .5;
  const base = new THREE.Mesh(new RoundedBoxGeometry(W, .14, .7, 4, .05), mat(0x3b4744, { roughness: .6 })); base.position.y = .07; g.add(base);
  const back = new THREE.Mesh(new RoundedBoxGeometry(W, H + .5, .06, 3, .025), mat(0xf1ede4, { roughness: .9 })); back.position.set(0, .14 + (H + .5) / 2, -.3); g.add(back);
  // faint grid lines on the back board
  const lm = new THREE.MeshBasicMaterial({ color: 0xd9d3c6 });
  for (let i = 1; i <= 4; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(W - .16, .012, .01), lm); l.position.set(0, .14 + H * i / 4, -.265); g.add(l); }
  const y0 = .14, cols = [];
  const geo = new RoundedBoxGeometry(w, 1, w * .8, 2, .03);
  spec.forEach((s, i) => {
    const x = -W / 2 + .25 + w / 2 + i * (w + gap);
    const col = { s, x, fills: [] };
    const keys = s.k === 'E' ? ['P', 'K'] : [s.k];
    keys.forEach(k => { const f = named(new THREE.Mesh(geo, mat(s.col?.[k] ?? ECOL[k], { roughness: .5 })), s.name); f.position.set(x, y0, 0); g.add(f); col.fills.push({ k, f }); });
    if (s.k === 'E') {   // a thin frame around the stacked column
      const fr = named(new THREE.Mesh(new THREE.BoxGeometry(w + .08, 1, .02), mat(ECOL.E, { roughness: .6 })), s.name); fr.position.set(x, y0, -.2); g.add(fr); col.frame = fr;
    }
    const lab = makeTag({ w: 160, h: 96, height: .42, size: 56, color: CSS[s.k], bg: null }); lab.set(s.sym); lab.position.set(x, -.12, .45); g.add(lab);
    const val = makeTag({ w: 300, h: 80, height: .3, size: 44, color: '#14231E' }); val.position.set(x, y0 + .3, .1); g.add(val); col.val = val;
    cols.push(col);
  });
  g.userData.H = H;
  g.set = (vals, max, showNum = numbers) => {
    cols.forEach(c => {
      let y = y0;
      c.fills.forEach(({ k, f }) => {
        const hh = clamp((vals[k] || 0) / (max || 1), 0, 1.2) * H;
        f.scale.y = Math.max(.001, hh); f.position.y = y + hh / 2; f.visible = hh > .002; y += hh;
      });
      if (c.frame) { const hh = y - y0; c.frame.scale.y = Math.max(.001, hh + .06); c.frame.position.y = y0 + hh / 2; }
      c.val.position.y = y + .26;
      const v = c.s.k === 'E' ? (vals.P || 0) + (vals.K || 0) : (vals[c.s.k] || 0);
      c.val.visible = showNum; if (showNum) c.val.set(`${fmtN(v)} J`);
    });
  };
  return g;
}

/** Short camera move done by the lab itself (used when a lab switches scenes in place). */
export function camTween(ctx) {
  let tw = null;
  return {
    go(p, t, d = 1.1) { tw = { p0: ctx.camera.position.clone(), t0: ctx.controls.target.clone(), p1: V(...p), t1: V(...t), k: 0, d }; },
    update(dt) {
      if (!tw) return;
      tw.k = Math.min(1, tw.k + dt / tw.d); const e = easeIO(tw.k);
      ctx.camera.position.lerpVectors(tw.p0, tw.p1, e); ctx.controls.target.lerpVectors(tw.t0, tw.t1, e);
      if (tw.k >= 1) tw = null;
    },
  };
}

/** Pointer drag helper: hits(obj) -> bool, onMove(point on plane), onEnd(). Plane through `plane` (THREE.Plane). */
export function dragOn(ctx, getTargets, plane, { start, move, end }) {
  const ray = new THREE.Raycaster(), p = V();
  let on = false;
  const hit = e => { ctx.raycast(e, ray); const t = getTargets(); return t.length && ray.intersectObjects(t, true).length > 0; };
  const down = e => {
    if (!hit(e)) return;
    e.stopPropagation(); on = true; ctx.controls.enabled = false; ctx.consumeClick();
    ctx.canvas.setPointerCapture?.(e.pointerId); ctx.canvas.style.cursor = 'grabbing';
    start?.(); if (ray.ray.intersectPlane(plane, p)) move(p);
  };
  const mv = e => {
    if (!on) { ctx.canvas.style.cursor = hit(e) ? 'grab' : ''; return; }
    ctx.raycast(e, ray); if (ray.ray.intersectPlane(plane, p)) move(p);
  };
  const up = () => { if (!on) return; on = false; ctx.controls.enabled = true; ctx.canvas.style.cursor = ''; end?.(); };
  ctx.canvas.addEventListener('pointerdown', down, true);
  ctx.canvas.addEventListener('pointermove', mv);
  ctx.canvas.addEventListener('pointerup', up);
  ctx.onDispose(() => { ctx.canvas.removeEventListener('pointerdown', down, true); ctx.canvas.removeEventListener('pointermove', mv); ctx.canvas.removeEventListener('pointerup', up); });
  return { active: () => on };
}

/** Vertical double-headed arrow (the book's height marks) from y0 to y1 at (x, z). */
function heightArrow(g, x, y0, y1, z, color = 0x23282b) {
  const m = mat(color, { roughness: .5 });
  const grp = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, 1, 10), m); grp.add(shaft);
  const hg = new THREE.ConeGeometry(.07, .2, 16);
  const top = new THREE.Mesh(hg, m), bot = new THREE.Mesh(hg, m); bot.rotation.x = Math.PI; grp.add(top, bot);
  grp.position.set(x, 0, z); g.add(grp);
  grp.setY = (a, b) => { shaft.scale.y = Math.max(.01, b - a - .36); shaft.position.y = (a + b) / 2; top.position.y = b - .1; bot.position.y = a + .1; grp.visible = b - a > .3; };
  grp.setY(y0, y1);
  return grp;
}

/* ---------------- coaster track (p72 figure: (ج) 20 m, (ب) 10 m, (أ) 30 m) ---------------- */
// key points (x in m, height in m). Cosine segments: every key point is a flat crest or trough, like the drawing.
const KP = [[-14, 36], [-4, 12], [8, 20], [22, 10], [38, 30], [52, 14], [64, 36]];
const PT = { A: 38, B: 22, C: 8 };
const XMIN = -12.6, XMAX = 62.6;
function seg(x) { let i = 0; while (i < KP.length - 2 && x > KP[i + 1][0]) i++; return i; }
function hAt(x) { const i = seg(x), [x0, h0] = KP[i], [x1, h1] = KP[i + 1]; const u = clamp((x - x0) / (x1 - x0), 0, 1); return h0 + (h1 - h0) * (1 - Math.cos(Math.PI * u)) / 2; }
function slope(x) { const i = seg(x), [x0, h0] = KP[i], [x1, h1] = KP[i + 1]; const u = clamp((x - x0) / (x1 - x0), 0, 1); return (h1 - h0) * Math.PI / 2 * Math.sin(Math.PI * u) / (x1 - x0); }

const S = .16, XC = 25, YB = .25;               // coaster: scene units per metre, centre, ground height
const sx = x => (x - XC) * S, sy = h => YB + h * S;

/* ---------------- the lab ---------------- */
const SCENES = {
  fall: { cam: [6.5, 4.2, 9.5], target: [1.4, 2.2, 0], m: 5 },
  coaster: { cam: [1.6, 5.2, 15.5], target: [.8, 2.9, 0], m: 500 },
  swing: { cam: [3.2, 3.4, 9.6], target: [1.4, 1.8, 0], m: 30 },
};
const FALL_H = 20, FS = .2;     // fall: release height (m), scene units per metre
const SW_L = 2.5;               // swing: rope length (m) = scene units
const variants = {
  fall: { state: { scene: 'fall', m: 5 }, caption: 'كرة تسقط دون سرعة ابتدائية (ص 71). اضغط على الكرة لتسقط، وراقب الطاقتين الكامنة الثقالية والحركية ومجموعهما.' },
  coaster: { state: { scene: 'coaster', m: 500, cx: PT.A }, caption: 'تطبيق محلول (ص 72): عربة كتلتها 500 kg تبدأ الحركة من السكون عند النقطة (أ) على سكّة متعرّجة ملساء. اسحب العربة لتبدأ من نقطة أخرى.' },
  swing: { state: { scene: 'swing', m: 30 }, caption: 'الأرجوحة (ص 73): اسحب المقعد إلى النقطة التي تريدها ثم أفلته، وراقب الطاقتين عند النقاط (أ) و(ب) و(ج).' },
};

export default {
  id: 'energy', tab: 'الطاقة الميكانيكية',
  title: 'الطاقة الميكانيكية وتحوّلات الطاقة',
  lead: 'تتحوّل الطاقة الكامنة الثقالية إلى طاقة حركية ويبقى مجموع الطاقتين ثابتاً، ويسمّى الطاقة الكلّيّة (الطاقة الميكانيكية): <span class="ltr">E = E<sub>P</sub> + E<sub>K</sub> = const</span>.',
  caption: 'اختر إحدى تجارب الكتاب، واسحب العربة أو مقعد الأرجوحة إلى نقطة البداية ثم أفلته. الطاقة لا تفنى ولا تُستحدث من العدم، بل تتحوّل من شكل لآخر.',
  state: { scene: 'coaster', m: 500, cx: PT.A },
  variants,
  ctl: [{ k: 'm', l: 'كتلة الجسم m', min: 1, max: 1000, step: 1, u: 'kg' }],
  act: [
    { l: 'كرة تسقط سقوطاً حرّاً', fn: 'goFall', on: st => st.scene === 'fall' },
    { l: 'العربة على السكّة المتعرّجة', fn: 'goCoaster', on: st => st.scene === 'coaster' },
    { l: 'الأرجوحة', fn: 'goSwing', on: st => st.scene === 'swing' },
    { l: 'أبدأ من جديد', fn: 'restart' },
  ],

  build(g, st, ctx) {
    if (st.variant && variants[st.variant]) { Object.assign(st, structuredClone(variants[st.variant].state)); delete st.variant; }
    const cam = camTween(ctx);
    const vals = { P: 0, K: 0 };
    const wood = mat(0x8a6446, { roughness: .8 });

    /* ===== fall (p71) ===== */
    const F = new THREE.Group();
    {
      const ground = named(new THREE.Mesh(new RoundedBoxGeometry(7.4, .16, 3.6, 4, .06), mat(0x86b46a, { roughness: .9 })), 'سطح الأرض'); ground.position.set(1.4, .08, 0); F.add(ground);
      const stump = named(new THREE.Group(), 'جذع الشجرة'); F.add(stump);
      const bark = new THREE.Mesh(new THREE.CylinderGeometry(.5, .66, 3.6, 28, 1), mat(0x7a5232, { roughness: .95 })); bark.position.y = .16 + 1.8; stump.add(bark);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .04, 28), mat(0xc49a66, { roughness: .8 })); top.position.y = .16 + 3.6 + .02; stump.add(top);
      for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.CapsuleGeometry(.12, .5, 4, 8), mat(0x6c4529, { roughness: .95 })); const a = i * Math.PI / 2 + .4; r.position.set(Math.cos(a) * .62, .24, Math.sin(a) * .62); r.rotation.set(Math.sin(a) * .9, 0, -Math.cos(a) * .9); stump.add(r); }
    }
    const FX = .95, FR = .2;
    const fBall = named(new THREE.Group(), 'الكرة'); F.add(fBall);
    fBall.add(new THREE.Mesh(new THREE.SphereGeometry(FR, 32, 24), mat(0xe58a2e, { roughness: .55 })));
    [0, Math.PI / 2].forEach(r => { const t = new THREE.Mesh(new THREE.TorusGeometry(FR * 1.002, .008, 6, 48), mat(0x9a4e14)); t.rotation.y = r; fBall.add(t); });
    const fHit = named(new THREE.Mesh(new THREE.SphereGeometry(FR * 1.8, 12, 8), new THREE.MeshBasicMaterial({ visible: false })), 'الكرة'); fBall.add(fHit);
    const dash = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(FX, .16, 0), V(FX, .16 + FALL_H * FS, 0)]), new THREE.LineDashedMaterial({ color: 0xc23b2b, dashSize: .1, gapSize: .07 }));
    dash.computeLineDistances(); F.add(dash);
    const fRings = [];
    const fTags = [20, 15, 10, 5, 0].map(h => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(FR, .01, 6, 32), new THREE.MeshBasicMaterial({ color: 0x9aa1a7 })); ring.position.set(FX, .16 + FR + h * FS, 0); F.add(ring); fRings.push(ring);
      const t = makeTag({ w: 300, h: 128, height: .62, size: 40 }); t.position.set(FX + 1.35, .16 + FR + h * FS, 0); F.add(t); t.userData.h = h; return t;
    });
    const fBars = makeEnergyBars([
      { k: 'P', sym: 'E_P', name: 'الطاقة الكامنة الثقالية' }, { k: 'K', sym: 'E_K', name: 'الطاقة الحركية' }, { k: 'E', sym: 'E', name: 'الطاقة الميكانيكية' },
    ], { H: 2.4 });
    fBars.position.set(4.1, .16, -.4); F.add(fBars);
    let fh = FALL_H, fT = 0, fPhase = 'hold', fWait = -2, fImpact = null;

    /* ===== coaster (p72) ===== */
    const C = new THREE.Group();
    {
      const ground = named(new THREE.Mesh(new RoundedBoxGeometry(13.2, YB, 3.2, 4, .08), mat(0x86b46a, { roughness: .9 })), 'سطح الأرض'); ground.position.set(.05, YB / 2, 0); C.add(ground);
      const pts = []; for (let x = XMIN - .9; x <= XMAX + .9; x += .4) pts.push(V(sx(x), sy(hAt(x)), 0));
      const curve = new THREE.CatmullRomCurve3(pts);
      const railM = mat(0x5b6066, { metalness: .7, roughness: .35 });
      const track = named(new THREE.Group(), 'السكّة المتعرّجة الملساء'); C.add(track);
      [-.16, .16].forEach(z => { const r = new THREE.Mesh(new THREE.TubeGeometry(curve, 360, .035, 8, false), railM); r.position.z = z; track.add(r); });
      // sleepers and supports (instanced)
      const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = V(), Sc = V(1, 1, 1), EZ = V(0, 0, 1);
      const xs = []; for (let x = XMIN; x <= XMAX; x += 1.2) xs.push(x);
      const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(.09, .035, .46), mat(0x4a3a2c, { roughness: .8 }), xs.length);
      xs.forEach((x, i) => { Q.setFromAxisAngle(EZ, Math.atan(slope(x))); P.set(sx(x), sy(hAt(x)) - .04, 0); M4.compose(P, Q, Sc); ties.setMatrixAt(i, M4); });
      track.add(ties);
      const sup = named(new THREE.Group(), 'دعامات السكّة'); C.add(sup);
      const px = []; for (let x = XMIN + .6; x <= XMAX; x += 2.4) px.push(x);
      const postM = mat(0xd8cdb4, { roughness: .7 });
      const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(.03, .03, 1, 8), postM, px.length * 2);
      const braces = new THREE.InstancedMesh(new THREE.CylinderGeometry(.018, .018, 1, 6), postM, (px.length - 1) * 2);
      let n = 0, b = 0;
      const D = V(), A = V(), Bv = V();
      px.forEach((x, i) => [-.16, .16].forEach(z => {
        const top = sy(hAt(x)) - .05, hgt = top - YB;
        P.set(sx(x), YB + hgt / 2, z); Q.identity(); Sc.set(1, hgt, 1); M4.compose(P, Q, Sc); posts.setMatrixAt(n++, M4);
        if (i < px.length - 1) {
          const x2 = px[i + 1]; A.set(sx(x), YB + .05, z); Bv.set(sx(x2), Math.min(sy(hAt(x2)) - .1, YB + .05 + (sy(hAt(x2)) - YB) * .8), z);
          D.subVectors(Bv, A); const L = D.length(); Q.setFromUnitVectors(UP, D.normalize()); P.addVectors(A, Bv).multiplyScalar(.5); Sc.set(1, L, 1); M4.compose(P, Q, Sc); braces.setMatrixAt(b++, M4);
        }
      }));
      Sc.set(1, 1, 1); sup.add(posts, braces);
      // the book's height marks and point letters
      [['A', '(أ)', '30 m'], ['B', '(ب)', '10 m'], ['C', '(ج)', '20 m']].forEach(([k, l, hm]) => {
        const x = PT[k], h = hAt(x);
        const arr = named(heightArrow(C, sx(x), YB, sy(h) - .12, .62), 'الارتفاع h عن سطح الأرض');
        const t = makeTag({ w: 200, h: 80, height: .34, size: 46, bg: 'rgba(245,246,244,.85)' }); t.set(hm); t.position.set(sx(x) + .45, (YB + sy(h)) / 2, .62); C.add(t);
        const lt = makeTag({ w: 128, h: 96, height: .42, size: 58, bg: null }); lt.set(l); lt.position.set(sx(x), sy(h) + .78, 0); C.add(lt);
        arr.userData.k = k;
      });
    }
    const car = named(new THREE.Group(), 'العربة'); C.add(car);
    {
      const body = new THREE.Mesh(new RoundedBoxGeometry(.66, .22, .44, 4, .07), mat(0xe2793a, { roughness: .45 })); body.position.y = .2; car.add(body);
      const trim = new THREE.Mesh(new RoundedBoxGeometry(.6, .08, .46, 3, .03), mat(0xd9667a, { roughness: .5 })); trim.position.y = .33; car.add(trim);
      const seat = new THREE.Mesh(new RoundedBoxGeometry(.12, .2, .4, 3, .04), mat(0xd9667a, { roughness: .5 })); seat.position.set(-.2, .38, 0); car.add(seat);
      const wg = new THREE.CylinderGeometry(.065, .065, .05, 18); wg.rotateX(Math.PI / 2);
      const wm = mat(0x2a2d30, { roughness: .5 });
      [[-.2, -.16], [.2, -.16], [-.2, .16], [.2, .16]].forEach(([x, z]) => { const w = new THREE.Mesh(wg, wm); w.position.set(x, .1, z); car.add(w); });
      const hit = new THREE.Mesh(new THREE.BoxGeometry(1.1, .8, .9), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = .25; car.add(hit);
    }
    const cBars = makeEnergyBars([
      { k: 'P', sym: 'E_P', name: 'الطاقة الكامنة الثقالية' }, { k: 'K', sym: 'E_K', name: 'الطاقة الحركية' }, { k: 'E', sym: 'E', name: 'الطاقة الميكانيكية' },
    ], { H: 3.2 });
    cBars.position.set(7.7, 0, -.2); C.add(cBars);
    let cx = st.cx ?? PT.A, ch0 = hAt(cx), cv = 0, cdir = -1, cDrag = false;

    /* ===== swing (p73) ===== */
    const SWG = new THREE.Group();
    const PIV = 3.25;
    {
      const ground = named(new THREE.Mesh(new RoundedBoxGeometry(7.6, .16, 3.4, 4, .06), mat(0x86b46a, { roughness: .9 })), 'سطح الأرض'); ground.position.set(1.2, .08, 0); SWG.add(ground);
      const frame = named(new THREE.Group(), 'الأرجوحة'); SWG.add(frame);
      const legM = mat(0x41464b, { metalness: .5, roughness: .4 }), red = mat(0xd8352a, { roughness: .45 });
      const leg = (a, b) => { const d = V().subVectors(b, a); const m = new THREE.Mesh(new THREE.CylinderGeometry(.06, .07, d.length(), 16), legM); m.position.addVectors(a, b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(UP, d.normalize()); frame.add(m); };
      [-1.05, 1.05].forEach(z => {
        const apex = V(0, PIV + .1, z);
        leg(apex, V(-1.75, .16, z)); leg(apex, V(1.75, .16, z));
        const cap = new THREE.Mesh(new THREE.ConeGeometry(.16, .26, 20), red); cap.position.set(0, PIV + .2, z); frame.add(cap);
        const bar = new THREE.Mesh(new RoundedBoxGeometry(1.5, .14, .12, 3, .04), red); bar.position.set(0, 1.85, z); frame.add(bar);
      });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 2.3, 16), legM); beam.rotation.x = Math.PI / 2; beam.position.y = PIV; frame.add(beam);
    }
    const pend = new THREE.Group(); pend.position.set(0, PIV, 0); SWG.add(pend);
    const ropes = named(new THREE.Group(), 'حبلا الأرجوحة'); pend.add(ropes);
    [-.34, .34].forEach(z => { const r = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, SW_L, 8), mat(0xc8b48a, { roughness: .9 })); r.position.set(0, -SW_L / 2, z); ropes.add(r); });
    const seat = named(new THREE.Group(), 'مقعد الأرجوحة'); seat.position.y = -SW_L; pend.add(seat);
    { const s = new THREE.Mesh(new RoundedBoxGeometry(.62, .08, .86, 3, .03), mat(0x9a6a3e, { roughness: .7 })); seat.add(s);
      const hit = new THREE.Mesh(new THREE.BoxGeometry(1, .7, 1.1), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = .15; seat.add(hit); }
    const baseY = PIV - SW_L - .04;
    const ref = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(-2.6, baseY, .6), V(2.6, baseY, .6)]), new THREE.LineDashedMaterial({ color: 0x4a5250, dashSize: .1, gapSize: .07 }));
    ref.computeLineDistances(); SWG.add(ref);
    const sTags = ['(أ)', '(ب)', '(ج)'].map(l => { const t = makeTag({ w: 128, h: 96, height: .4, size: 58, bg: null }); t.set(l); SWG.add(t); return t; });
    const sArrow = named(heightArrow(SWG, 0, baseY, baseY + 1, .6, 0xc23b2b), 'الارتفاع h');
    const hTag = makeTag({ w: 96, h: 96, height: .34, size: 60, color: '#c23b2b', bg: null }); hTag.set('h'); SWG.add(hTag);
    const sBars = makeEnergyBars([
      { k: 'P', sym: 'E_P', name: 'الطاقة الكامنة الثقالية' }, { k: 'K', sym: 'E_K', name: 'الطاقة الحركية' }, { k: 'E', sym: 'E', name: 'الطاقة الميكانيكية' },
    ], { H: 2.4 });
    sBars.position.set(3.9, .16, -.4); SWG.add(sBars);
    let th0 = 40 * Math.PI / 180, th = th0, om = 0, sDrag = false;
    const placeSwingTags = () => {
      const a = Math.max(th0, .12), y = PIV - SW_L * Math.cos(a), x = SW_L * Math.sin(a);
      sTags[0].position.set(x + .45, y + .35, .6); sTags[1].position.set(.35, baseY - .25, .6); sTags[2].position.set(-x - .45, y + .35, .6);
      sArrow.position.x = x + .75; sArrow.setY(baseY, y - .04); hTag.position.set(x + 1.0, (baseY + y) / 2, .6); hTag.visible = y - baseY > .3;
    };

    shadows(F); shadows(C); shadows(SWG);
    const scenes = { fall: F, coaster: C, swing: SWG };
    let cur = null;
    const show = (name, move) => {
      if (cur) g.remove(scenes[cur]);
      cur = name; g.add(scenes[name]);
      if (move) cam.go(SCENES[name].cam, SCENES[name].target);
    };
    show(st.scene in scenes ? st.scene : 'coaster', false);

    /* ----- dragging: the car along the track, the swing seat on its arc, the ball along its line ----- */
    const plane = new THREE.Plane(V(0, 0, 1), 0);
    const near = (cur_, obj) => () => cur === cur_ ? [obj] : [];
    dragOn(ctx, near('coaster', car), plane, {
      start() { cDrag = true; cv = 0; },
      move(p) { cx = clamp(p.x / S + XC, XMIN, XMAX); ch0 = hAt(cx); },
      end() { cDrag = false; ch0 = hAt(cx); cv = 0; const s = slope(cx); cdir = Math.abs(s) > .01 ? -Math.sign(s) : (cx > PT.B ? -1 : 1); st.cx = cx; },
    });
    dragOn(ctx, near('swing', seat), plane, {
      start() { sDrag = true; om = 0; },
      move(p) { th = clamp(Math.atan2(p.x, PIV - p.y), -1.15, 1.15); th0 = Math.abs(th); },
      end() { sDrag = false; th0 = Math.max(Math.abs(th), .02); om = 0; },
    });
    dragOn(ctx, near('fall', fBall), plane, {
      start() { fPhase = 'drag'; fImpact = null; },
      move(p) { fh = clamp((p.y - .16 - FR) / FS, 1, FALL_H); },
      end() { fPhase = 'fall'; fT = 0; fh0 = fh; },
    });
    let fh0 = FALL_H;

    const restartFall = () => { fh = fh0 = FALL_H; fPhase = 'hold'; fWait = .7; fT = 0; fImpact = null; };
    const restartCoaster = () => { cPoint = null; cx = st.cx = PT.A; ch0 = hAt(cx); cv = 0; cdir = -1; };
    const restartSwing = () => { th0 = 40 * Math.PI / 180; th = th0; om = 0; };
    const goto = name => { st.scene = name; st.m = SCENES[name].m; ctx.repaint?.(); show(name, true); };

    let lastM = null, clock = 0, cPoint = null;
    const fallTags = () => {
      if (lastM === st.m) return; lastM = st.m;
      const E = st.m * g0 * FALL_H;
      fTags.forEach(t => { const ep = st.m * g0 * t.userData.h; t.set([`E_P = ${fmtN(ep)} J`, `E_K = ${fmtN(E - ep)} J`], [CSS.P, CSS.K]); });
    };

    return {
      floor: 0, cam: SCENES[cur].cam, target: SCENES[cur].target,
      goFall() { goto('fall'); restartFall(); },
      goCoaster() { goto('coaster'); restartCoaster(); },
      goSwing() { goto('swing'); restartSwing(); },
      restart() { ({ fall: restartFall, coaster: restartCoaster, swing: restartSwing })[cur](); },
      onTap(hit) {
        let o = hit.object; while (o && o !== fBall) o = o.parent;
        if (o === fBall && cur === 'fall' && fPhase === 'hold') { fPhase = 'fall'; fT = 0; fh0 = fh; return true; }
        return false;
      },
      readout() {
        const m = st.m;
        let h, h0, note;
        if (cur === 'fall') { h0 = fh0; h = fImpact ? 0 : fh; }
        else if (cur === 'coaster') { h0 = ch0; h = Math.min(hAt(cx), ch0); }
        else { h0 = SW_L * (1 - Math.cos(th0)); h = Math.min(SW_L * (1 - Math.cos(th)), h0); }
        const E = m * g0 * h0, Ep = m * g0 * h, Ek = Math.max(0, E - Ep);
        const fE = v => E >= 100 ? String(Math.round(v)) : fmtN(v);
        const line = (hh, Epp, Ekk) => `⁦Eₚ = m.g.h = ${fmtN(m)} × 10 × ${fmtN(hh)} = ${fE(Epp)} J⁩، ⁦Eₖ = E − Eₚ = ${fE(E)} − ${fE(Epp)} = ${fE(Ekk)} J⁩، ⁦v = ${String(+Math.sqrt(2 * Ekk / m).toFixed(2))} m.s⁻¹⁩`;
        vals.P = Ep; vals.K = Ek;
        note = line(h, Ep, Ek);
        if (cur === 'coaster') {
          if (cDrag) note = 'اسحب العربة على السكّة إلى نقطة البداية، ثم أفلتها لتبدأ الحركة من السكون.';
          else {
            const at = Object.entries(PT).find(([, x]) => Math.abs(cx - x) < .7);
            if (at) cPoint = { k: at[0], t: clock };
            if (cPoint && clock - cPoint.t < 1.6 && hAt(PT[cPoint.k]) <= ch0 + 1e-9) {
              const hp = hAt(PT[cPoint.k]), Epp = m * g0 * hp;
              note = `عند النقطة ${({ A: '(أ)', B: '(ب)', C: '(ج)' })[cPoint.k]}: ${line(hp, Epp, Math.max(0, E - Epp))}`;
            }
          }
        } else if (cur === 'fall') {
          if (fPhase === 'hold') note = 'اضغط على الكرة لتسقط دون سرعة ابتدائية، أو اسحبها إلى ارتفاع آخر.';
          else if (fPhase === 'drag') note = 'اسحب الكرة إلى الارتفاع الذي تريده ثم أفلتها.';
          else if (fImpact) note = `لحظة وصول الكرة إلى سطح الأرض: ${note}`;
        } else if (sDrag) note = 'اسحب المقعد إلى النقطة التي تريدها، ثم أفلته.';
        return { cap: 'الطاقة الميكانيكية E', value: E, unit: 'J', formula: `E = Eₚ + Eₖ = ${fE(Ep)} + ${fE(Ek)}`, note };
      },
      update(dt) {
        dt = Math.min(dt, .05); clock += dt;
        cam.update(dt);
        if (cur === 'fall') {
          fallTags();
          const atTop = fPhase !== 'drag' && fh0 === FALL_H; fTags.forEach(t => t.visible = atTop); fRings.forEach(r => r.visible = atTop);
          if (fPhase === 'hold') { fWait -= dt; if (fWait <= 0 && fWait > -1) { fWait = -2; fPhase = 'fall'; fT = 0; fh0 = fh; } }
          else if (fPhase === 'fall') { fT += dt; fh = fh0 - .5 * g0 * fT * fT; if (fh <= 0) { fh = 0; fPhase = 'done'; fImpact = true; } }
          fBall.position.set(FX, .16 + FR + fh * FS, 0);
          fBall.rotation.z -= fPhase === 'fall' ? dt * 2 : 0;
          this.readout(); fBars.set(vals, st.m * g0 * fh0 * 1.05);
        } else if (cur === 'coaster') {
          if (!cDrag) {
            const n = 10, h = dt / n;
            for (let i = 0; i < n; i++) {
              const sl = slope(cx), sn = sl / Math.sqrt(1 + sl * sl), cs = 1 / Math.sqrt(1 + sl * sl);
              cv += -g0 * sn * h;
              if (Math.abs(cv) < .05 && Math.abs(sn) < .01) cv = cdir * .3;   // nudge off a crest where it started at rest
              const xo = cx; cx = clamp(cx + cv * cs * h, XMIN, XMAX);
              const dh = ch0 - hAt(cx);
              if (dh < 0) { cx = xo; cv = -g0 * sn * h; }
              else if (cv !== 0) { cv = Math.sign(cv) * Math.sqrt(2 * g0 * dh); cdir = Math.sign(cv); }
            }
          }
          const sl = slope(cx), a = Math.atan(sl);
          car.position.set(sx(cx) - Math.sin(a) * .04, sy(hAt(cx)) + Math.cos(a) * .04, 0); car.rotation.z = a;
          this.readout(); cBars.set(vals, st.m * g0 * 36);
        } else {
          if (!sDrag) {
            const n = 10, h = dt / n;
            for (let i = 0; i < n; i++) {
              om += -(g0 / SW_L) * Math.sin(th) * h;
              const tho = th; th += om * h;
              const d = Math.cos(th) - Math.cos(th0);
              if (d < 0) { th = tho; om = -(g0 / SW_L) * Math.sin(th) * h; }
              else if (om !== 0) om = Math.sign(om) * Math.sqrt(2 * g0 * d / SW_L);
              else if (th0 > .03) om = -Math.sign(th) * .01;
            }
          }
          pend.rotation.z = th; placeSwingTags();
          this.readout(); sBars.set(vals, Math.max(st.m * g0 * SW_L * (1 - Math.cos(th0)) * 1.05, 1));
        }
      },
    };
  },
};
