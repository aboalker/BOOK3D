import { THREE, RoundedBoxGeometry, COL, UP, V, mat, basic, clamp, easeIO, named, shadows, makeArrow } from '../core.js';

/*
 * عزم القوة (book pp 36-43). Three of the book's set-ups share one scene origin; only one is shown at a time:
 *  - pulley  p38 «أجرّب وأستنتج»: a pulley (بكرة), a thread over its groove and a weight W = F hanging from it.
 *            The thread's line is the force's line, so d is the pulley radius. Heavier weight -> larger torque.
 *  - door    p39 (points a, b on one horizontal line, force perpendicular to the door) and p40-41 «حالات انعدام
 *            عزم القوة» (line of the force meets the axis / is parallel to it). The force can be moved along the
 *            door (drag the door or the slider), turned (drag the arrow or the slider) or set parallel to the axis.
 *  - wrench  p40 «تطبيق محلول»: a wheel nut, a wrench whose arm is d (20 cm or 40 cm), F = 60 N at its end.
 * The body turns with an angular speed proportional to the torque (heavy axle friction, first-order lag),
 * so a small torque turns it slowly («يدور بصعوبة») and a large one quickly («يدور بسهولة»).
 * Sign (اصطلاح p39): positive when the force can turn the body opposite to the clock hands, as seen
 * from the viewer (pulley, wrench) or from above (door).
 */
const DEG = Math.PI / 180;
const n3 = (a, d = 3) => String(+(+a).toFixed(d));
const RBG = (w, h, d, s = 3, r = .04) => new RoundedBoxGeometry(w, h, d, s, r);

/* door (scene units per metre, sizes in metres) */
const SD = 2.6, WD = .9, HD = 2.0, YF = 1.0, HX = -1.2, A_M = .7, B_M = .2;
/* wrench */
const SW = 6;
/* pulley */
const SP = 8, YP = 5.4;
const RANGE = { door: [0, WD], wrench: [.1, .5], pulley: [.05, .2] };
const SCALE = { door: SD, wrench: SW, pulley: SP };
const KSPEED = { door: .045, wrench: .03, pulley: .7 };   // rad/s per m.N (terminal speed ∝ torque)
const VIEWS = {
  door: { cam: [4.6, 5.6, 10.4], t: [.1, 2.5, 0] },
  pulley: { cam: [3.2, 5.2, 11.2], t: [.4, 3.9, 0] },
  wrench: { cam: [2.6, 3.8, 10.4], t: [-.4, 2.3, 0] },
};
const PRESET = {
  pulley: { scene: 'pulley', F: 10, d: .1, ang: 90, par: false },
  door: { scene: 'door', F: 30, d: A_M, ang: 90, par: false },
  wrench: { scene: 'wrench', F: 60, d: .2, ang: 90, par: false },
};

/** Letter label (camera-facing). vec: arrow over the letter, as the book writes F⃗. */
function vlabel(txt, { vec = false, sub = '', color = '#23272b', s = .55, italic = true } = {}) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d');
  c.font = `${italic ? 'italic ' : ''}700 74px "Times New Roman", serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const w = c.measureText(txt).width, x = sub ? 52 : 64;
  c.lineJoin = 'round'; c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 10; c.strokeText(txt, x, 76);
  c.fillStyle = color; c.fillText(txt, x, 76);
  if (sub) { c.font = '700 40px "Times New Roman", serif'; c.strokeText(sub, x + w / 2 + 13, 96); c.fillText(sub, x + w / 2 + 13, 96); }
  if (vec) {
    const y = 26, x0 = x - w / 2 + 2, x1 = x + w / 2 + 8;
    c.lineCap = 'round'; c.strokeStyle = color; c.lineWidth = 5;
    c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.moveTo(x1, y); c.lineTo(x1 - 11, y - 8); c.moveTo(x1, y); c.lineTo(x1 - 11, y + 8); c.stroke();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  sp.scale.setScalar(s); sp.renderOrder = 5; return sp;
}

/** Dashed measured line (as the book draws d). set(a, b) in the parent's frame. */
function makeDim(color = 0x23272b) {
  const g = new THREE.Group(); const m = mat(color, { roughness: .6 });
  const geo = new THREE.CylinderGeometry(.024, .024, 1, 8), dashes = [];
  for (let i = 0; i < 24; i++) { const d = new THREE.Mesh(geo, m); g.add(d); dashes.push(d); }
  const capG = new THREE.SphereGeometry(.055, 12, 10); const c1 = new THREE.Mesh(capG, m), c2 = new THREE.Mesh(capG, m); g.add(c1, c2);
  const dir = V(), q = new THREE.Quaternion();
  g.set = (a, b) => {
    dir.subVectors(b, a); const L = dir.length(); g.visible = L > .03; if (!g.visible) return;
    dir.multiplyScalar(1 / L); q.setFromUnitVectors(UP, dir);
    let i = 0;
    for (let s = 0; s < L && i < dashes.length; s += .21, i++) {
      const l = Math.min(.13, L - s), d = dashes[i]; d.visible = true; d.scale.y = Math.max(l, .001);
      d.position.copy(a).addScaledVector(dir, s + l / 2); d.quaternion.copy(q);
    }
    for (; i < dashes.length; i++) dashes[i].visible = false;
    c1.position.copy(a); c2.position.copy(b);
  };
  return g;
}

const VARIANTS = {
  pulley: { state: PRESET.pulley, caption: 'أعلّق ثقلاً ⁦F₁ = W₁⁩ بطرف الخيط المارّ على محزّ البكرة: ماذا ألاحظ؟ ثم أعلّق ثقلاً ⁦W₂ > W₁⁩ وأكرّر التجربة.' },
  door: { state: PRESET.door, caption: 'أطبّق قوة F عمودية على سطح الباب عند النقطة a، ثم أطبّق القوة F نفسها عند النقطة b، وأقارن الفعل التدويري للقوة F في الحالتين.' },
  wrench: { state: PRESET.wrench, caption: 'تطبيق محلول: مفتاح طول ذراعه 20 cm ثم مفتاح طول ذراعه 40 cm، والقوة 60 N عمودية على نهاية المفتاح. أيّ المفتاحين أسهل لفكّ العزقة؟' },
  axis: { state: { ...PRESET.door, ang: 180 }, caption: 'حامل القوة يمرّ بمحور الدوران: ماذا ألاحظ؟ ثم أدير اتجاه القوة أو أجعل حاملها يوازي محور الدوران.' },
  parallel: { state: { ...PRESET.door, par: true }, caption: 'أطبّق قوة على الباب حاملها يوازي محور الدوران: ماذا ألاحظ؟' },
};

export default {
  id: 'torque', tab: 'عزم القوة',
  title: 'عزم القوة: الفعل التدويري للقوة حول محور دوران ثابت',
  lead: 'أطبّق قوة على جسم يستطيع الدوران حول محور ثابت Δ، وأغيّر شدّتها وبُعد حاملها عن محور الدوران واتجاهها. عزم القوة يتناسب طرداً مع ذراع القوة d ومع شدّة القوة F، ويُعطى بالعلاقة Γ = d.F، ويُقدّر بالمتر × نيوتن (m.N).',
  caption: 'اسحب نقطة تأثير القوة على الباب، أو اسحب رأس السهم لتدير اتجاه القوة، وراقب ذراع القوة d.',
  state: { ...PRESET.door },
  variants: VARIANTS,
  ctl: [
    { k: 'F', l: 'أغيّر شدّة القوة F', min: 0, max: 100, step: 1, u: 'N' },
    { k: 'd', l: 'أغيّر بُعد نقطة تأثير القوة عن محور الدوران', min: 0, max: .9, step: .01, u: 'm' },
    { k: 'ang', l: 'أدير اتجاه القوة F', min: -180, max: 180, step: 5, u: '°', show: st => st.scene !== 'pulley' },
  ],
  sw: [{ k: 'par', l: 'حامل القوة يوازي محور الدوران', show: st => st.scene === 'door' }],
  act: [
    { l: 'البكرة والأثقال', fn: 'showPulley' },
    { l: 'الباب', fn: 'showDoor' },
    { l: 'مفتاح الصامولة', fn: 'showWrench' },
    { l: 'أطبّق القوة عند النقطة a', fn: 'atA', show: st => st.scene === 'door' },
    { l: 'أطبّق القوة عند النقطة b', fn: 'atB', show: st => st.scene === 'door' },
    { l: 'أعيد التجربة', fn: 'reset' },
  ],
  goal: null,

  build(g, st, ctx) {
    if (st.variant) { const v = VARIANTS[st.variant]; if (v) Object.assign(st, structuredClone(v.state)); delete st.variant; }
    if (!RANGE[st.scene]) st.scene = 'door';

    const steel = mat(0x9aa1a8, { metalness: .85, roughness: .32 });
    const darkSteel = mat(0x3a3f45, { metalness: .7, roughness: .4 });
    const wood = mat(0x8a6446, { roughness: .8 });
    const axisM = mat(0xc62828, { roughness: .5 });

    /* =============== door (p39-41) =============== */
    const doorScene = new THREE.Group(); g.add(doorScene);
    const W = WD * SD, H = HD * SD;
    const sill = named(new THREE.Mesh(RBG(W + 1.2, .14, 1.4, 3, .05), wood), 'عتبة الباب'); sill.position.set(HX + W / 2, .07, 0); doorScene.add(sill);
    const frameM = mat(0xe8e2d6, { roughness: .7 });
    [HX - .18, HX + W + .18].forEach(x => { const p = named(new THREE.Mesh(RBG(.26, H + .5, .36, 3, .05), frameM), 'إطار الباب'); p.position.set(x, .14 + (H + .5) / 2, 0); doorScene.add(p); });
    const lintel = named(new THREE.Mesh(RBG(W + .62, .26, .36, 3, .05), frameM), 'إطار الباب'); lintel.position.set(HX + W / 2, .14 + H + .5 + .1, 0); doorScene.add(lintel);

    const doorG = named(new THREE.Group(), 'الباب'); doorG.position.set(HX, 0, 0); doorScene.add(doorG);
    const doorM = mat(0x8f5534, { roughness: .6 }), insetM = mat(0x7b4528, { roughness: .6 });
    const panel = new THREE.Mesh(RBG(W - .04, H - .04, .12, 3, .03), doorM); panel.position.set(W / 2, .16 + H / 2, 0); doorG.add(panel);
    [[.72, .34], [.3, .38]].forEach(([fy, fh]) => [1, -1].forEach(sz => {
      const ins = new THREE.Mesh(RBG(W - .62, H * fh, .03, 2, .012), insetM); ins.position.set(W / 2, .16 + H * fy, sz * .068); doorG.add(ins);
    }));
    [.5, 2.6, 4.7].forEach(y => { const h = named(new THREE.Mesh(new THREE.CylinderGeometry(.065, .065, .42, 16), steel), 'مفاصل الباب'); h.position.set(0, y, 0); doorG.add(h); });
    const handleG = named(new THREE.Group(), 'قبضة الباب'); doorG.add(handleG);
    const brass = mat(0xc9a14a, { metalness: 1, roughness: .3 });
    [1, -1].forEach(sz => {
      const rose = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .04, 20), brass); rose.rotation.x = Math.PI / 2; rose.position.set(W - .2, YF * SD + .28, sz * .08); handleG.add(rose);
      const lever = new THREE.Mesh(RBG(.42, .07, .07, 2, .03), brass); lever.position.set(W - .37, YF * SD + .28, sz * .15); handleG.add(lever);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .08, 10), brass); neck.rotation.x = Math.PI / 2; neck.position.set(W - .2, YF * SD + .28, sz * .11); handleG.add(neck);
    });
    // points a and b on one horizontal line (p39 step 1)
    const dotM = mat(0x23272b, { roughness: .5 }), dotG = new THREE.SphereGeometry(.05, 12, 10);
    [['a', A_M], ['b', B_M]].forEach(([k, x]) => {
      [1, -1].forEach(sz => { const d = named(new THREE.Mesh(dotG, dotM), 'النقطة ' + k); d.position.set(x * SD, YF * SD, sz * .065); doorG.add(d); });
      const l = vlabel(k, { s: .5 }); l.position.set(x * SD, YF * SD - .32, .2); doorG.add(l);
    });
    const axisD = named(new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, H + 1.4, 10), axisM), 'محور الدوران Δ'); axisD.position.set(HX, (H + 1.4) / 2 - .1, 0); doorScene.add(axisD);
    const deltaD = vlabel('Δ', { italic: false, color: '#b3261e', s: .5 }); deltaD.position.set(HX + .3, H + 1.1, 0); doorScene.add(deltaD);

    /* =============== wrench on a wheel nut (p40) =============== */
    const wrScene = new THREE.Group(); g.add(wrScene);
    const C = V(.9, 2.35, 0);
    const tyre = named(new THREE.Mesh(new THREE.TorusGeometry(1.72, .46, 20, 56), mat(0x232323, { roughness: .85 })), 'دولاب السيارة'); tyre.position.copy(C); wrScene.add(tyre);
    const rimM = mat(0xb9bec4, { metalness: .7, roughness: .35 });
    const rim = named(new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.32, .5, 48), rimM), 'دولاب السيارة'); rim.rotation.x = Math.PI / 2; rim.position.copy(C); wrScene.add(rim);
    for (let i = 0; i < 5; i++) {
      const a = i * 2 * Math.PI / 5 + Math.PI / 2;
      const sp = named(new THREE.Mesh(RBG(.26, 1.0, .12, 2, .05), mat(0x8e959c, { metalness: .7, roughness: .35 })), 'دولاب السيارة');
      sp.position.set(C.x + Math.cos(a) * .82, C.y + Math.sin(a) * .82, .28); sp.rotation.z = a - Math.PI / 2; wrScene.add(sp);
    }
    const hub = named(new THREE.Mesh(new THREE.CylinderGeometry(.42, .46, .22, 32), mat(0x6b7178, { metalness: .7, roughness: .35 })), 'دولاب السيارة'); hub.rotation.x = Math.PI / 2; hub.position.set(C.x, C.y, .34); wrScene.add(hub);
    const nutG = named(new THREE.Group(), 'عزقة دولاب السيارة'); nutG.position.set(C.x, C.y, .5); wrScene.add(nutG);
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(.17, .17, .2, 6), steel); nut.rotation.x = Math.PI / 2; nutG.add(nut);
    const stud = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .34, 12), darkSteel); stud.rotation.x = Math.PI / 2; stud.position.z = .02; nutG.add(stud);
    const wrenchG = named(new THREE.Group(), 'مفتاح الصامولة'); wrenchG.position.set(C.x, C.y, .52); wrScene.add(wrenchG);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.22, .065, 12, 30), steel); wrenchG.add(ring);
    const handle = new THREE.Mesh(RBG(1, .14, .07, 2, .03), steel); wrenchG.add(handle);
    const grip = new THREE.Mesh(RBG(.5, .2, .13, 3, .05), mat(0x8e2b25, { roughness: .6 })); wrenchG.add(grip);
    const axisW = named(new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, 1.6, 10), axisM), 'محور الدوران Δ'); axisW.rotation.x = Math.PI / 2; axisW.position.set(C.x, C.y, .5); wrScene.add(axisW);

    /* =============== pulley and weights (p38) =============== */
    const puScene = new THREE.Group(); g.add(puScene);
    const base = named(new THREE.Mesh(RBG(3.6, .22, 2.2, 3, .06), wood), 'الحامل'); base.position.set(1.0, .11, 0); puScene.add(base);
    const upright = named(new THREE.Mesh(RBG(.32, 7.5, .32, 3, .06), wood), 'الحامل'); upright.position.set(2.55, .22 + 3.75, 0); puScene.add(upright);
    const arm = named(new THREE.Mesh(RBG(3.1, .32, .36, 3, .06), wood), 'الحامل'); arm.position.set(1.15, 7.6, 0); puScene.add(arm);
    [.25, -.25].forEach(z => { const pl = named(new THREE.Mesh(RBG(.3, 2.2, .05, 2, .02), darkSteel), 'الحامل'); pl.position.set(0, YP + 1.1, z); puScene.add(pl); });
    const axle = named(new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .62, 16), brass), 'محور الدوران'); axle.rotation.x = Math.PI / 2; axle.position.set(0, YP, 0); puScene.add(axle);
    const pulleyO = named(new THREE.Group(), 'البكرة'); pulleyO.position.set(0, YP, 0); puScene.add(pulleyO);
    const pulleyI = new THREE.Group(); pulleyO.add(pulleyI);
    [.13, -.13].forEach(z => { const f = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, .05, 48), darkSteel); f.rotation.x = Math.PI / 2; f.position.z = z; pulleyI.add(f); });
    const core = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .22, 48), steel); core.rotation.x = Math.PI / 2; pulleyI.add(core);
    const stripe = new THREE.Mesh(RBG(.85, .1, .02, 1, .008), mat(0xe9e2cf, { roughness: .6 })); stripe.position.set(.5, 0, .165); pulleyI.add(stripe);
    const threadM = mat(0xe9e2cf, { roughness: .7 });
    const thread = named(new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, 1, 8), threadM), 'خيط مهمل الكتلة لا يمتطّ'); puScene.add(thread);
    const weightG = named(new THREE.Group(), 'الثقل'); puScene.add(weightG);
    const block = new THREE.Mesh(new THREE.CylinderGeometry(.3, .5, .5, 4, 1), mat(0x6d7378, { metalness: .5, roughness: .45 })); block.rotation.y = Math.PI / 4; block.position.y = -.25; weightG.add(block);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(.09, .025, 8, 18), steel); hook.position.y = .08; weightG.add(hook);
    const oLab = vlabel('O', { italic: false, s: .42 }); puScene.add(oLab);

    /* =============== shared: force, line of action, d =============== */
    const force = named(makeArrow(COL.force, 1.2), 'القوة F'); g.add(force);
    const loa = named(new THREE.Mesh(new THREE.CylinderGeometry(.013, .013, 1, 8), basic(0x23272b, { opacity: .35 })), 'حامل القوة'); loa.scale.y = 9; g.add(loa);
    const dim = named(makeDim(), 'ذراع القوة d'); g.add(dim);
    const fLab = vlabel('F', { vec: true, s: .62 }); g.add(fLab);
    const dLab = vlabel('d', { s: .5 }); g.add(dLab);

    shadows(g);

    /* =============== state =============== */
    const sc = { door: doorScene, wrench: wrScene, pulley: puScene };
    let phi = 0, psi = 0, rot = 0, w = 0, fall = 0, homing = 0, G = 0, dNow = 0, stopped = false, camTw = null;
    const tried = { a: false, b: false, w20: false, w40: false }, weights = new Set();
    const A = V(), N = V(), P = V(), D = V(), E1 = V(), E2 = V(), R = V(), Q = V(), A2 = V(), T = V(), tip = V();

    const resetBody = () => { homing = .6; w = 0; stopped = false; fall = 0; rot = 0; };
    const goView = s => { camTw = { p0: ctx.camera.position.clone(), t0: ctx.controls.target.clone(), p1: V(...VIEWS[s].cam), t1: V(...VIEWS[s].t), k: 0 }; };
    const show = s => { Object.assign(st, structuredClone(PRESET[s])); phi = 0; psi = 0; resetBody(); homing = 0; weights.clear(); goView(s); };

    /* ---- pointer: drag the point of application along the door, drag the arrow head to turn the force ---- */
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(), hitP = V();
    let drag = null;
    const pick = e => {
      ctx.raycast(e, ray);
      const fl = force.visible ? [force] : [];
      const list = st.scene === 'door' ? [...fl, doorG] : st.scene === 'wrench' ? fl : [];
      const h = ray.intersectObjects(list, true)[0]; if (!h) return null;
      let o = h.object; while (o && o !== force && o !== doorG) o = o.parent;
      return o === force ? (st.par ? null : 'ang') : o === doorG ? 'point' : null;
    };
    const down = e => {
      const k = pick(e); if (!k) return;
      e.stopImmediatePropagation(); e.stopPropagation(); ctx.controls.enabled = false; ctx.consumeClick();
      try { ctx.canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      drag = { k, id: e.pointerId }; ctx.canvas.style.cursor = 'grabbing'; move(e);
    };
    const move = e => {
      if (!drag) { if (!e.buttons) ctx.canvas.style.cursor = pick(e) ? 'grab' : ''; return; }
      if (e.pointerId !== drag.id) return;
      ctx.raycast(e, ray);
      if (drag.k === 'point') {
        // the door's own plane through the hinge
        plane.setFromNormalAndCoplanarPoint(E2, A);
        if (!ray.ray.intersectPlane(plane, hitP)) return;
        const x = hitP.sub(A).dot(E1) / SD;
        st.d = +clamp(x, 0, WD).toFixed(2); homing = 0;
      } else {
        plane.setFromNormalAndCoplanarPoint(N, P);
        if (!ray.ray.intersectPlane(plane, hitP)) return;
        hitP.sub(P); if (hitP.lengthSq() < .01) return;
        st.ang = Math.round(Math.atan2(hitP.dot(E2), hitP.dot(E1)) / DEG);
      }
      ctx.repaint();
    };
    const up = e => { if (!drag || (e && e.pointerId !== drag.id)) return; drag = null; ctx.controls.enabled = true; ctx.canvas.style.cursor = ''; };
    ctx.canvas.addEventListener('pointerdown', down, true);
    ctx.canvas.addEventListener('pointermove', move);
    ctx.canvas.addEventListener('pointerup', up);
    ctx.canvas.addEventListener('pointercancel', up);
    ctx.onDispose(() => {
      ctx.canvas.removeEventListener('pointerdown', down, true); ctx.canvas.removeEventListener('pointermove', move);
      ctx.canvas.removeEventListener('pointerup', up); ctx.canvas.removeEventListener('pointercancel', up);
      ctx.controls.enabled = true; ctx.canvas.style.cursor = '';
    });

    /** Geometry of the current set-up: axis A,N; point P; force direction D; basis E1,E2 with D = cos·E1 + sin·E2 (sin > 0 -> positive torque). */
    function frame() {
      const s = st.scene, S = SCALE[s];
      if (s === 'door') {
        const c = Math.cos(phi), sn = Math.sin(phi);
        E1.set(c, 0, -sn);                 // along the door, away from the hinge
        E2.set(-sn, 0, -c);                // minus the door's normal
        A.set(HX, YF * SD, 0); N.set(0, 1, 0);
        P.copy(A).addScaledVector(E1, dNow * S);
      } else if (s === 'wrench') {
        const c = Math.cos(psi), sn = Math.sin(psi);
        E1.set(-c, -sn, 0);                // along the handle, from the nut to its end
        E2.set(sn, -c, 0);                 // E1 turned a quarter turn opposite to the clock hands
        A.set(C.x, C.y, .52); N.set(0, 0, 1);
        P.copy(A).addScaledVector(E1, dNow * S);
      } else {
        E1.set(-1, 0, 0); E2.set(0, -1, 0);
        A.set(0, YP, .24); N.set(0, 0, 1);
        P.set(-dNow * S, YP, .24);
      }
      if (s === 'pulley') D.set(0, -1, 0);
      else if (st.par) D.copy(N);
      else { const a = st.ang * DEG; D.copy(E1).multiplyScalar(Math.cos(a)).addScaledVector(E2, Math.sin(a)); }
      // signed torque (m.N), the foot of the perpendicular from the axis to the line of action
      R.subVectors(P, A);
      G = T.crossVectors(R, D).dot(N) / S * st.F;
      if (Math.abs(G) < 1e-9) G = 0;
      Q.copy(P).addScaledVector(D, -R.dot(D));
      A2.copy(A).addScaledVector(N, Q.clone().sub(A).dot(N));
    }

    const sim = {
      floor: 0, cam: VIEWS[st.scene].cam, target: VIEWS[st.scene].t,
      showPulley() { show('pulley'); },
      showDoor() { show('door'); },
      showWrench() { show('wrench'); },
      atA() { if (st.scene !== 'door') show('door'); st.d = A_M; st.ang = 90; st.par = false; resetBody(); },
      atB() { if (st.scene !== 'door') show('door'); st.d = B_M; st.ang = 90; st.par = false; resetBody(); },
      reset() { resetBody(); },
      readout() {
        const s = st.scene, F = st.F, Gr = +G.toFixed(4);
        const sign = Gr < 0 ? (s === 'door' ? ' عزم القوة سالب: تستطيع القوة تدوير الباب مع اتجاه دوران عقارب الساعة (إذا نظرنا إليه من الأعلى).' : ' عزم القوة سالب: تستطيع القوة تدوير الجسم مع اتجاه دوران عقارب الساعة.') : '';
        let note = '', formula = Gr < 0 ? `Γ = −d.F = −${n3(Math.abs(Gr / (F || 1)))} × ${n3(F, 2)}` : `Γ = d.F = ${n3(F ? Gr / F : dPerp(), 3)} × ${n3(F, 2)}`;
        if (s === 'pulley') {
          if (!F) note = 'أعلّق ثقلاً بطرف الخيط المارّ على محزّ البكرة.';
          else if (stopped) note = 'وصل الثقل إلى الأسفل. اضغط «أعيد التجربة» لأكرّر التجربة من أجل ثقل آخر.';
          else if (weights.size >= 2) note = 'أستنتج: يزداد عزم القوة بازدياد شدّة القوة المؤثّرة.';
          else note = `ماذا ألاحظ؟ تدور البكرة بتأثير الثقل ⁦F₁ = W₁ = ${n3(F, 2)} N⁩. أعلّق ثقلاً آخر ⁦W₂ > W₁⁩ وأكرّر التجربة.`;
        } else if (s === 'door') {
          if (!F) note = 'أطبّق قوة F على الباب.';
          else if (st.par) { note = 'ينعدم عزم القوة إذا كان حامل القوة يوازي محور الدوران: الباب لا يدور.'; formula = null; }
          else if (Gr === 0) note = 'ينعدم عزم القوة إذا كان حامل القوة يلاقي محور الدوران: الباب لا يدور.';
          else if (stopped) note = 'انفتح الباب. اضغط «أعيد التجربة» لأكرّر التجربة عند نقطة أخرى.';
          else if (tried.a && tried.b) note = 'أستنتج: عزم القوة يزداد بازدياد بُعد حامل القوة عن محور الدوران (والذي يُسمّى ذراع القوة).';
          else if (Math.abs(dNow - A_M) < .02 && Math.abs(st.ang) === 90) note = 'الباب يدور بسهولة. أطبّق القوة نفسها عند النقطة b وأقارن.';
          else if (Math.abs(dNow - B_M) < .02 && Math.abs(st.ang) === 90) note = 'الباب يدور بصعوبة. أطبّق القوة نفسها عند النقطة a وأقارن.';
          else note = 'ذراع القوة d: البعد العمودي بين حامل القوة ومحور الدوران.';
        } else {
          if (!F) note = 'أطبّق قوة على نهاية المفتاح.';
          else if (st.par) { note = 'ينعدم عزم القوة إذا كان حامل القوة يوازي محور الدوران: العزقة لا تدور.'; formula = null; }
          else if (Gr === 0) note = 'ينعدم عزم القوة إذا كان حامل القوة يلاقي محور الدوران: العزقة لا تدور.';
          else if (stopped) note = 'دار المفتاح ربع دورة تقريباً. اضغط «أعيد التجربة» لأكرّر التجربة بمفتاح آخر.';
          else if (tried.w20 && tried.w40) note = 'المفتاح الثاني أسهل لفكّ العزقة من الأول، لأنّ ذراع المفتاح الثاني أكبر من ذراع المفتاح الأول، وبالتالي عزم المفتاح الثاني أكبر من عزم المفتاح الأول.';
          else note = 'أطبّق القوة 60 N عمودية على نهاية المفتاح الأول (طول ذراعه 20 cm)، ثم على نهاية مفتاح طول ذراعه 40 cm، وأقارن.';
        }
        return { cap: 'عزم القوة Γ', value: Gr, unit: 'm.N', formula, note: note + sign };
      },
      update(dt) {
        dt = Math.min(dt, .05);
        const s = st.scene;
        doorScene.visible = s === 'door'; wrScene.visible = s === 'wrench'; puScene.visible = s === 'pulley';
        if (camTw) {
          camTw.k = Math.min(1, camTw.k + dt / 1.1); const e = easeIO(camTw.k);
          ctx.camera.position.lerpVectors(camTw.p0, camTw.p1, e); ctx.controls.target.lerpVectors(camTw.t0, camTw.t1, e);
          if (camTw.k >= 1) camTw = null;
        }
        // keep d inside what this set-up allows (the door's width, the wrenches, the pulleys)
        const [d0, d1] = RANGE[s];
        if (st.d < d0 - 1e-9 || st.d > d1 + 1e-9) { st.d = clamp(st.d, d0, d1); ctx.repaint(); }
        dNow = st.d;
        frame();

        // turning: first-order lag toward a speed proportional to the torque (heavy axle friction)
        if (homing > 0) {
          homing = Math.max(0, homing - dt); const k = Math.min(1, dt * 7);
          phi += (0 - phi) * k; psi += (0 - psi) * k; fall += (0 - fall) * k; w = 0;
          if (homing === 0) { phi = psi = fall = 0; }
        } else {
          const wT = drag?.k === 'point' ? 0 : KSPEED[s] * G;
          w += (wT - w) * Math.min(1, dt * 4);
          if (s === 'door') {
            phi += w * dt; const lim = 95 * DEG;
            stopped = Math.abs(phi) >= lim - 1e-3 && Math.sign(w) === Math.sign(phi);
            if (Math.abs(phi) > lim) { phi = Math.sign(phi) * lim; w = 0; }
            if (Math.abs(phi) > 20 * DEG && Math.abs(st.ang) === 90 && !st.par) { if (Math.abs(dNow - A_M) < .02) tried.a = true; if (Math.abs(dNow - B_M) < .02) tried.b = true; }
          } else if (s === 'wrench') {
            psi += w * dt; const lim = 80 * DEG;
            stopped = Math.abs(psi) >= lim - 1e-3 && Math.sign(w) === Math.sign(psi);
            if (Math.abs(psi) > lim) { psi = Math.sign(psi) * lim; w = 0; }
            if (Math.abs(psi) > 15 * DEG && Math.abs(st.F - 60) < .5 && Math.abs(st.ang) === 90 && !st.par) { if (Math.abs(dNow - .2) < .005) tried.w20 = true; if (Math.abs(dNow - .4) < .005) tried.w40 = true; }
          } else {
            const k = Math.cbrt(Math.max(st.F, 1) / 10), y0 = YP - dNow * SP - .9, room = y0 - .5 * k - .26;
            fall += Math.max(0, w) * dNow * SP * dt; rot += Math.max(0, w) * dt;
            stopped = fall >= room - 1e-3 && st.F > 0;
            if (fall > room) { fall = Math.max(0, room); w = 0; }
            if (w > .05 && !stopped) weights.add(Math.round(st.F));
          }
        }

        /* ---- bodies ---- */
        doorG.rotation.y = phi;
        wrenchG.rotation.z = psi; nutG.rotation.z = psi;
        const L = dNow * SW;
        handle.scale.x = Math.max(.05, L - .2); handle.position.x = -(L + .2) / 2;
        grip.scale.x = Math.min(1, L / .5 * .5); grip.position.x = -L + grip.scale.x * .25;
        const rS = dNow * SP, k = Math.cbrt(Math.max(st.F, 1) / 10);
        pulleyO.scale.set(rS, rS, 1); pulleyI.rotation.z = rot;
        const yTop = YP - rS - .9 - fall;
        weightG.position.set(-rS, yTop, 0); weightG.scale.setScalar(k); weightG.visible = st.F > 0;
        const tLen = YP - (yTop + .17 * k);
        thread.position.set(-rS, YP - tLen / 2, 0); thread.scale.y = Math.max(.01, tLen); thread.visible = st.F > 0;
        oLab.position.set(.28, YP + .3, .3);

        /* ---- force, line of action, d ---- */
        frame();
        const on = st.F > 0;
        force.visible = on; loa.visible = on; fLab.visible = on;
        if (on) {
          const len = .45 + st.F / 100 * 2.3;
          force.position.copy(P); force.quaternion.setFromUnitVectors(UP, D); force.setLen(len);
          loa.position.copy(P); loa.quaternion.copy(force.quaternion);
          tip.copy(P).addScaledVector(D, len + .55); fLab.position.copy(tip);
        }
        const showDim = on && !(st.par && s !== 'pulley');
        dim.set(A2, Q); dim.visible = dim.visible && showDim;
        dLab.visible = dim.visible; if (dim.visible) dLab.position.addVectors(A2, Q).multiplyScalar(.5).add(T.set(0, .3, 0).addScaledVector(N, .05));
      },
    };
    function dPerp() { return A2.distanceTo(Q) / SCALE[st.scene]; }
    if (st.scene !== 'door') { phi = 0; }
    return sim;
  },
};
