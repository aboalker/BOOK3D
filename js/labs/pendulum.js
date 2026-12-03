import { THREE, RoundedBoxGeometry, V, mat, basic, clamp, named, shadows, textSprite, makeArrow } from '../core.js';

/*
 * «الحركة الاهتزازية» (book pp 88-91). Experiment p89: a small, relatively heavy ball on a long thread
 * that does not stretch, hung from a horizontal suspension axis on a vertical stand, and a stopwatch.
 * The student drags the ball from O to A and lets it go (no initial speed), starts the stopwatch at A,
 * and measures the time t of ten complete oscillations (A -> B -> A, same direction), then
 * T = t / n and f = n / t (p89 «أستنتج»).
 * Physics: the full pendulum equation θ'' = -(g/l) sin θ - c θ' (no small-angle shortcut, so the 60° case
 * of p91 is right too), integrated with fixed sub-steps; very light damping, so the amplitude fades slowly.
 * The book does not teach how T depends on l, so no formula for it is ever shown.
 */
const S = .2;           // metres per scene unit
const G = 9.8;
const DAMP = .008;      // 1/s, light air resistance (amplitude e-folds in about two minutes)
const PIV = V(0, 8.6, 0);   // suspension point
const RB = .22;         // ball radius (about 9 cm diameter at this scale)
const MAXA = 60 * Math.PI / 180;
const DEG = 180 / Math.PI;
const LRI = '⁦', PDI = '⁩';

/** Rounded label (Arabic or math) as a camera-facing sprite. setText() redraws only when the text changes. */
function pill(text, { w = 512, h = 112, size = 52, bg = 'rgba(10,53,43,.9)', color = '#F5F6F4', scale = 1 } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.renderOrder = 5; let cur = null;
  sp.setText = t => {
    if (t === cur) return; cur = t;
    c.clearRect(0, 0, w, h);
    c.font = `600 ${size}px "IBM Plex Sans Arabic", sans-serif`;
    const tw = Math.min(w - 8, (c.measureText(t).width || t.length * size * .5) + size * .9);
    if (bg) { c.fillStyle = bg; const x = (w - tw) / 2, r = h / 2 - 6; c.beginPath(); c.roundRect ? c.roundRect(x, 6, tw, h - 12, r) : c.rect(x, 6, tw, h - 12); c.fill(); }
    c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, w / 2, h / 2 + 3);
    tex.needsUpdate = true;
  };
  sp.setText(text); sp.scale.set(scale * w / h * .42, scale * .42, 1);
  return sp;
}
const badge = t => { const s = textSprite(t, { size: 74, bg: '#0F4A3C', color: '#F5F6F4' }); s.scale.setScalar(.5); s.renderOrder = 5; return s; };

function applyVariant(L, st) { const v = st.variant && L.variants?.[st.variant]; if (v) Object.assign(st, structuredClone(v.state)); delete st.variant; }

/** Stopwatch with an LCD; returns { group, draw(t, n, running) }. */
function makeStopwatch() {
  const g = named(new THREE.Group(), 'ساعة إيقاف');
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.95, .95, .34, 48), mat(0x2f3a40, { roughness: .45, metalness: .2 }));
  body.rotation.x = Math.PI / 2; g.add(body);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.95, .07, 12, 48), mat(0xb9bec2, { metalness: .9, roughness: .3 })); rim.position.z = .17; g.add(rim);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, .28, 20), mat(0xb9bec2, { metalness: .9, roughness: .3 })); crown.position.y = 1.08; g.add(crown);
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, .12, 20), mat(0xc0392b, { roughness: .4 })); btn.position.y = 1.25; g.add(btn);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.2, .05, 10, 24), mat(0xb9bec2, { metalness: .9, roughness: .3 })); ring.position.set(-.55, .9, 0); ring.rotation.z = .6; g.add(ring);
  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 256; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.CircleGeometry(.8, 48), new THREE.MeshStandardMaterial({ map: tex, roughness: .35 })); face.position.z = .172; g.add(face);
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, .6, 16), new THREE.MeshBasicMaterial({ visible: false })); hit.rotation.x = Math.PI / 2; hit.position.y = .2; named(hit, 'ساعة إيقاف'); g.add(hit);
  let last = '';
  return {
    group: g, hit, btn,
    draw(t, n, run) {
      const s = `${t.toFixed(2)}|${n}|${run}`; if (s === last) return; last = s;
      c.fillStyle = '#eef0ec'; c.fillRect(0, 0, 320, 256);
      c.fillStyle = '#c9d3bd'; c.beginPath(); c.roundRect ? c.roundRect(40, 70, 240, 104, 18) : c.rect(40, 70, 240, 104); c.fill();
      c.fillStyle = '#1b2a22'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '700 64px "IBM Plex Sans Arabic", monospace'; c.fillText(t.toFixed(2), 150, 124);
      c.font = '600 28px "IBM Plex Sans Arabic", sans-serif'; c.fillText('s', 258, 140);
      c.font = '600 30px "IBM Plex Sans Arabic", sans-serif'; c.fillText(`n = ${n}`, 160, 206);
      c.fillStyle = run ? '#2e7d4f' : '#9aa39a'; c.beginPath(); c.arc(160, 44, 10, 0, 7); c.fill();
      tex.needsUpdate = true;
    },
  };
}

const LAB = {
  id: 'pendulum', tab: 'الحركة الاهتزازية',
  title: 'الحركة الاهتزازية: قياس الدور والتواتر',
  lead: 'أزيح الكرة عن موضع توازنها O إلى الموضع A وأتركها بدون سرعة ابتدائية، فتهتزّ إلى جانبي موضع التوازن. أقيس زمن عشر هزّات كاملة t بساعة الإيقاف، ثم أحسب دور الاهتزاز T وتواتر الاهتزاز f.',
  caption: 'اسحب الكرة إلى الموضع A ثم اتركها. انقر على ساعة الإيقاف لتشغيلها أو إيقافها عند الموضع A.',
  state: { l: 1, start: 0, vel: true },
  ctl: [{ k: 'l', l: 'طول الخيط (للاستكشاف الحرّ)', min: .25, max: 1.5, step: .05, u: 'm' }],
  sw: [{ k: 'vel', l: 'سرعة الكرة' }],
  act: [
    { l: 'أشغّل ساعة الإيقاف أو أوقفها', fn: 'watch' },
    { l: 'أصفّر ساعة الإيقاف', fn: 'zero' },
    { l: 'أقيس زمن عشر هزّات كاملة', fn: 'ten' },
    { l: 'أزيح الكرة إلى A وأتركها', fn: 'release' },
    { l: 'أعيد الكرة إلى موضع التوازن', fn: 'rest' },
  ],
  goal: null,
  variants: {
    observe: { state: { start: 18, vel: true }, caption: 'تهتزّ الكرة إلى جانبي موضع التوازن O. راقب اتّجاه حركتها، وأقصى إزاحة تبلغها عن موضع التوازن.' },
    experiment: { state: { start: 0, l: 1, vel: true }, caption: 'الخطوات 2 إلى 4: اسحب الكرة عن موضع توازنها O إلى الموضع A واتركها. ثم شغّل ساعة الإيقاف عند الموضع A، وأوقفها بعد عشر هزّات كاملة.' },
  },

  build(g, st, ctx) {
    applyVariant(LAB, st);
    /* ---- stand: base, vertical rod behind the swing plane, horizontal suspension axis toward the front ---- */
    const steel = mat(0x9aa2a8, { metalness: .85, roughness: .3 });
    const base = named(new THREE.Mesh(new RoundedBoxGeometry(3.4, .26, 2.2, 4, .1), mat(0x2d3338, { roughness: .5, metalness: .3 })), 'حامل شاقولي'); base.position.set(0, .13, -1.9); g.add(base);
    const rod = named(new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 9.1, 24), steel), 'حامل شاقولي'); rod.position.set(0, 4.7, -1.9); g.add(rod);
    const clamp1 = named(new THREE.Mesh(new RoundedBoxGeometry(.4, .4, .4, 3, .08), mat(0x3a4046, { roughness: .4, metalness: .4 })), 'حامل شاقولي'); clamp1.position.set(0, PIV.y, -1.9); g.add(clamp1);
    const axis = named(new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 2.4, 20), steel), 'محور تعليق أفقي'); axis.rotation.x = Math.PI / 2; axis.position.set(0, PIV.y, -.75); g.add(axis);
    const knot = named(new THREE.Mesh(new THREE.TorusGeometry(.09, .035, 10, 24), mat(0xc9a14a, { metalness: 1, roughness: .3 })), 'نقطة التعليق'); knot.position.copy(PIV); g.add(knot);

    /* ---- thread + ball ---- */
    const thread = named(new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, 1, 8), mat(0xf1ece1, { roughness: .8 })), 'خيط طويل لا يمتطّ'); g.add(thread);
    const ball = named(new THREE.Mesh(new THREE.SphereGeometry(RB, 40, 28), mat(0x2f5fa8, { roughness: .25, metalness: .35 })), 'كرة صغيرة وثقيلة نسبيّاً'); g.add(ball);
    const grab = named(new THREE.Mesh(new THREE.SphereGeometry(RB * 2.6, 12, 10), new THREE.MeshBasicMaterial({ visible: false })), 'كرة صغيرة وثقيلة نسبيّاً'); g.add(grab);

    /* ---- equilibrium line, positions A O B, amplitude arc ---- */
    const dash = named(new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, -1, 0)]), new THREE.LineDashedMaterial({ color: 0xd04a3a, dashSize: .18, gapSize: .12 })), 'موضع التوازن O');
    dash.position.copy(PIV); g.add(dash);
    const bA = badge('A'), bO = badge('O'), bB = badge('B'); g.add(bA, bO, bB);
    const arcG = new THREE.BufferGeometry(); const arcPts = new Float32Array(41 * 3); arcG.setAttribute('position', new THREE.BufferAttribute(arcPts, 3));
    const arc = named(new THREE.Line(arcG, new THREE.LineBasicMaterial({ color: 0x0F4A3C })), 'سعة الاهتزاز'); g.add(arc);
    const ampLbl = pill('سعة الاهتزاز', { scale: .9 }); g.add(ampLbl);
    const ghostA = named(new THREE.Mesh(new THREE.SphereGeometry(RB, 24, 16), basic(0x2f5fa8, { opacity: .22 })), 'الموضع A'); g.add(ghostA);
    const ghostB = named(new THREE.Mesh(new THREE.SphereGeometry(RB, 24, 16), basic(0x2f5fa8, { opacity: .22 })), 'الموضع B'); g.add(ghostB);
    const velArrow = named(makeArrow(0x3d8f6a, .8), 'سرعة الكرة'); g.add(velArrow);

    /* ---- stopwatch on the table ---- */
    const sw = makeStopwatch(); sw.group.position.set(4.2, 1.05, 1.6); sw.group.rotation.set(-.35, -.45, 0); g.add(sw.group);
    const swStand = named(new THREE.Mesh(new RoundedBoxGeometry(1.4, .3, 1, 3, .1), mat(0x3a3f44, { roughness: .6 })), 'ساعة إيقاف'); swStand.position.set(4.2, .15, 1.3); g.add(swStand);
    shadows(g);

    /* ---- state ---- */
    let th = clamp((st.start || 0) / DEG, -MAXA, MAXA), w = 0;
    let amp0 = th;                 // release angle (sign gives the side of A)
    let watchT = 0, running = false, n = 0, armed = false, target = 0, msg = null;
    let drag = null;
    const L = () => st.l / S;

    /* drag the ball in the swing plane (z = 0) */
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(V(0, 0, 1), 0), hp = V();
    const overBall = e => { ctx.raycast(e, ray); return ray.intersectObject(grab, false).length > 0; };
    const angAt = e => { ctx.raycast(e, ray); if (!ray.ray.intersectPlane(plane, hp)) return null; return clamp(Math.atan2(hp.x - PIV.x, PIV.y - hp.y), -MAXA, MAXA); };
    const down = e => {
      if (drag !== null || !overBall(e)) return;
      e.stopImmediatePropagation(); e.stopPropagation(); ctx.controls.enabled = false; ctx.consumeClick();
      try { ctx.canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      drag = e.pointerId; w = 0; ctx.canvas.style.cursor = 'grabbing';
    };
    const move = e => {
      if (drag === null) { if (!e.buttons) ctx.canvas.style.cursor = overBall(e) ? 'grab' : ''; return; }
      if (e.pointerId !== drag) return;
      const a = angAt(e); if (a !== null) { th = a; w = 0; }
    };
    const up = e => {
      if (drag === null || (e && e.pointerId !== drag)) return;
      drag = null; ctx.controls.enabled = true; ctx.canvas.style.cursor = '';
      w = 0; amp0 = Math.abs(th) > 1.5 / DEG ? th : 0; if (!amp0) th = 0;
      msg = null;
    };
    ctx.canvas.addEventListener('pointerdown', down, true);
    ctx.canvas.addEventListener('pointermove', move);
    ctx.canvas.addEventListener('pointerup', up);
    ctx.canvas.addEventListener('pointercancel', up);
    ctx.onDispose(() => {
      ctx.canvas.removeEventListener('pointerdown', down, true); ctx.canvas.removeEventListener('pointermove', move);
      ctx.canvas.removeEventListener('pointerup', up); ctx.canvas.removeEventListener('pointercancel', up);
      ctx.controls.enabled = true; ctx.canvas.style.cursor = '';
    });

    const swinging = () => Math.abs(amp0) > 0 && drag === null;
    /** turning point on the A side (the ball comes back to A moving the same way): one complete oscillation */
    const atA = (wPrev, wNow) => amp0 !== 0 && Math.sign(th) === Math.sign(amp0) && Math.abs(th) > Math.abs(amp0) * .3 && Math.sign(wPrev) === Math.sign(amp0) && Math.sign(wNow) !== Math.sign(amp0);

    const ballPos = V(), tmp = V(), probePos = V(), pA = V(), pB = V(), dir = V(), UPV = V(0, 1, 0);
    const sim = {
      floor: 0, cam: [1.2, 5.6, 15.5], target: [.6, 4.4, 0],
      onTap(hit) { let o = hit.object; while (o && o !== sw.group) o = o.parent; if (o === sw.group || hit.object === swStand) { sim.watch(); return true; } return false; },
      watch() { armed = false; if (running) running = false; else { running = true; } msg = null; ctx.repaint?.(); },
      zero() { running = false; armed = false; watchT = 0; n = 0; msg = null; },
      ten() {
        if (!swinging()) { msg = 'أزِح الكرة إلى الموضع A واتركها أولاً، ثم قِس زمن عشر هزّات.'; return; }
        running = false; watchT = 0; n = 0; armed = true; target = 10; msg = null;
      },
      release() { if (drag !== null) return; th = 15 / DEG; w = 0; amp0 = th; msg = null; },
      rest() { th = 0; w = 0; amp0 = 0; running = false; armed = false; msg = null; },
      readout() {
        const T = n > 0 ? watchT / n : 0;
        let note;
        if (msg) note = msg;
        else if (!swinging() && drag === null) note = 'الكرة ساكنة في موضع التوازن O. اسحبها عن موضع توازنها إلى الموضع A واتركها بدون سرعة ابتدائية.';
        else if (drag !== null) note = `أزيح الكرة بحيث يصنع الخيط زاوية ${LRI}${Math.round(Math.abs(th) * DEG)}°${PDI} مع الشاقول، ثم أتركها.`;
        else if (armed) note = 'ستعمل ساعة الإيقاف عند وصول الكرة إلى الموضع A، وتتوقّف بعد عشر هزّات كاملة.';
        else if (running) note = 'الهزّة الكاملة: عودة الكرة إلى نفس الموضع وبنفس الاتّجاه. تزداد سرعة الكرة كلّما اقتربت من موضع توازنها، وتنعدم عند الموضعين A وB.';
        else if (n > 0) note = `تواتر الاهتزاز: ${LRI}f = n / t = ${n} / ${watchT.toFixed(2)} = ${(n / watchT).toPrecision(3)} Hz${PDI}`;
        else note = 'أشغّل ساعة الإيقاف لحظة وصول الكرة إلى الموضع A، ثم أوقفها بعد عشر هزّات كاملة.';
        return { cap: 'دور الاهتزاز T', value: T, unit: 's', formula: n > 0 ? `T = t / n = ${watchT.toFixed(2)} / ${n}` : 'T = t / n', note };
      },
      probe: () => ({ pos: probePos, show: running || watchT > 0, text: `t = ${watchT.toFixed(2)} s   n = ${n}` }),
      update(dt) {
        const Lm = st.l;
        // physics with fixed sub-steps (semi-implicit Euler, h <= 2 ms)
        if (drag === null && amp0 !== 0) {
          let left = Math.min(dt, .05); const h = .002;
          while (left > 1e-6) {
            const s = Math.min(h, left); left -= s;
            const wPrev = w;
            w += (-(G / Lm) * Math.sin(th) - DAMP * w) * s;
            th += w * s;
            if (running) watchT += s;
            if (atA(wPrev, w)) {
              if (armed) { armed = false; running = true; watchT = 0; n = 0; }
              else if (running) { n++; if (target && n >= target) { running = false; target = 0; } }
            }
          }
        } else if (running) watchT += dt;

        const Lu = L();
        ballPos.set(PIV.x + Lu * Math.sin(th), PIV.y - Lu * Math.cos(th), 0);
        ball.position.copy(ballPos); grab.position.copy(ballPos);
        tmp.subVectors(ballPos, PIV); const tl = Math.max(.01, tmp.length() - RB); tmp.normalize();
        thread.scale.y = tl; thread.position.copy(PIV).addScaledVector(tmp, tl / 2);
        thread.quaternion.setFromUnitVectors(UPV, tmp);
        dash.scale.y = Lu + .7; dash.computeLineDistances();

        // markers at A, O, B for the release amplitude
        const a = amp0 || (drag !== null ? th : 0), show = Math.abs(a) > 1.5 / DEG;
        pA.set(PIV.x + Lu * Math.sin(a), PIV.y - Lu * Math.cos(a), 0); pB.set(PIV.x - Lu * Math.sin(a), PIV.y - Lu * Math.cos(a), 0);
        ghostA.position.copy(pA); ghostB.position.copy(pB); ghostA.visible = ghostB.visible = show && drag === null;
        bA.position.set(pA.x + Math.sign(a) * .55, pA.y + .1, 0); bB.position.set(pB.x - Math.sign(a) * .55, pB.y + .1, 0);
        bA.visible = bB.visible = show;
        bO.position.set(PIV.x + .5, PIV.y - Lu - .05, 0);
        for (let i = 0; i <= 40; i++) { const u = a * i / 40, r = Math.min(1.6, Lu * .45); arcPts[i * 3] = PIV.x + r * Math.sin(u); arcPts[i * 3 + 1] = PIV.y - r * Math.cos(u); arcPts[i * 3 + 2] = 0; }
        arcG.attributes.position.needsUpdate = true; arc.visible = show; arcG.computeBoundingSphere();
        ampLbl.visible = show; { const r = Math.min(1.6, Lu * .45) + .35; ampLbl.position.set(PIV.x + r * Math.sin(a / 2) + Math.sign(a) * 1.2, PIV.y - r * Math.cos(a / 2) - .1, 0); }

        // velocity arrow (tangent to the path, length grows with speed)
        const v = w * Lm, show2 = st.vel && drag === null && Math.abs(v) > .02;
        velArrow.visible = show2;
        if (show2) {
          velArrow.position.copy(ballPos);
          dir.set(Math.cos(th), Math.sin(th), 0).multiplyScalar(Math.sign(v));
          velArrow.quaternion.setFromUnitVectors(UPV, dir);
          velArrow.setLen(clamp(Math.abs(v) * 1.1, .05, 3));
        }

        sw.draw(watchT, n, running);
        sw.btn.position.y = 1.25 - (running ? .03 : 0);
        probePos.set(4.2, 2.6, 1.6);
      },
    };
    return sim;
  },
};
export default LAB;
