import { THREE, RoundedBoxGeometry, V, mat, named, shadows, clamp } from '../core.js';
import { makeEnergyBars, fmtN } from './energy.js';

/*
 * «العوامل التي تتوقّف عليها الطاقة الحركيّة» (book pp 64-67).
 * Tools (p64): «لوح أملس – كرتان معدنيّتان مختلفتان في الكتلة ولهما الحجم ذاته – صندوق كرتون صغير».
 * Steps: the box at the end of the inclined plane; the light ball released from the top from rest; measure the distance
 * the box travels; repeat; the same with the heavy ball (same speed); record in the table (p65). Activity (p65):
 * increase the angle of the smooth surface to increase the speed, record in the second table.
 * Law (p66): E_K = ½ m v². Solved application (p67): m = 0.4 kg, v = 5 m.s⁻¹ -> 5 J; doubled speed -> 20 J.
 *
 * Numbers chosen so that the heavy ball on the steep board is exactly the solved application:
 * board 2.5 m long, small angle sinθ = 0.2 (h = 0.5 m, v = 3.16 m.s⁻¹), large angle 30° (h = 1.25 m, v = 5 m.s⁻¹);
 * light ball 0.1 kg, heavy ball 0.4 kg. The box is stopped by friction: the distance it travels is proportional to the
 * work the ball does on it (10 N of friction -> 1 J = 10 cm).
 */
const LR = 2.5;                  // board length (m)
const LB = 6.2, SB = 5.6;        // board length / ball path length in scene units
const R = .26;                   // ball radius (scene)
const SIN = { small: .2, big: .5 };
const MASS = { light: .1, heavy: .4 };
const FRIC = 10;                 // N, friction on the box
const CM = .1;                   // scene units per centimetre on the ruler
const BOXW = .9, BX0 = -.3 - BOXW / 2;     // box initial centre (right face at x = -0.3)
const XRULER0 = BX0 - BOXW / 2;            // ruler zero under the box's left face
const STAND_X = 4.6;
const g0 = 10;

const variants = {
  light: { state: { heavy: false, steep: false }, caption: 'الخطوتان 1 و2 (ص 64): الصندوق عند نهاية المستوي المائل، والكرة الخفيفة في أعلاه. أضغط على الكرة أو على «أترك الكرة»، ثم أقيس المسافة التي يقطعها الصندوق.' },
  heavy: { state: { heavy: true, steep: false }, caption: 'الخطوة 5 (ص 64): أقوم بالخطوات السابقة نفسها من أجل الكرة الثقيلة، علماً أنّ سرعتها ستكون مساوية لسرعة الكرة الأولى.' },
  angle: { state: { heavy: false, steep: true }, caption: 'النشاط (ص 65): أزيد زاوية ميل السطح الأملس عن الأرض لزيادة سرعة الكرة، وأسجّل المسافة التي يقطعها الصندوق.' },
  solved: { state: { heavy: true, steep: true }, caption: 'تطبيق محلول (ص 67): كرة كتلتها 0.4 kg وسرعتها 5 m.s⁻¹: احسب طاقتها الحركيّة، ثم كم تصبح طاقتها الحركيّة إذا تضاعفت سرعتها؟' },
};

export default {
  id: 'kinetic', tab: 'الطاقة الحركية',
  title: 'العوامل التي تتوقّف عليها الطاقة الحركيّة',
  lead: 'الطاقة الحركيّة هي الطاقة الناتجة عن حركة الجسم، وتتعلّق بعاملين: كتلة الجسم <i>m</i> ووحدتها <span class="ltr">kg</span>، وسرعة الجسم <i>v</i> ووحدتها <span class="ltr">m.s<sup>−1</sup></span>: <span class="ltr">E<sub>K</sub> = ½ m v<sup>2</sup></span>.',
  caption: 'أترك الكرة تتحرّك من أعلى المستوي المائل دون سرعة ابتدائية، ثم أقيس بالمسطرة المسافة التي يقطعها صندوق الكرتون، وأسجّل النتائج في الجدول.',
  state: { heavy: false, steep: false },
  variants,
  sw: [
    { k: 'heavy', on: 'الكرة الثقيلة', off: 'الكرة الخفيفة', flip: true },
    { k: 'steep', on: 'زاوية الميل كبيرة', off: 'زاوية الميل صغيرة', flip: true },
  ],
  act: [
    { l: 'أترك الكرة', fn: 'release' },
    { l: 'أسجّل النتائج في الجدول', fn: 'record' },
    { l: 'أمسح الجدولين', fn: 'clear' },
  ],

  build(g, st, ctx) {
    if (st.variant && variants[st.variant]) { Object.assign(st, structuredClone(variants[st.variant].state)); delete st.variant; }
    const angle = steep => Math.asin(steep ? SIN.big : SIN.small);

    /* ---- the smooth board on its stand ---- */
    const ramp = new THREE.Group(); g.add(ramp);
    const board = named(new THREE.Group(), 'لوح أملس (المستوي المائل)'); ramp.add(board);
    { const b = new THREE.Mesh(new RoundedBoxGeometry(LB, .1, 1.1, 4, .04), mat(0xe7dcc8, { roughness: .35 })); b.position.set(LB / 2, -.05, 0); board.add(b);
      const lipM = mat(0xb07c4f, { roughness: .6 });
      [-.53, .53].forEach(z => { const l = new THREE.Mesh(new RoundedBoxGeometry(LB, .1, .06, 2, .025), lipM); l.position.set(LB / 2, .02, z); board.add(l); }); }
    const peg = named(new THREE.Mesh(new RoundedBoxGeometry(.1, .3, .7, 2, .04), mat(0x8a5a36, { roughness: .6 })), 'مصدّ يمسك الكرة'); ramp.add(peg);
    const stand = named(new THREE.Group(), 'حامل'); g.add(stand);
    const steel = mat(0x8d949b, { metalness: .8, roughness: .3 });
    { const base = new THREE.Mesh(new RoundedBoxGeometry(1.2, .1, 1.4, 3, .04), mat(0x2f3438, { roughness: .5 })); base.position.set(STAND_X, .05, 0); stand.add(base);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 3.3, 16), steel); rod.position.set(STAND_X, 1.7, -.6); stand.add(rod); }
    const clamp_ = new THREE.Group(); stand.add(clamp_);
    { const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .22, 16), mat(0x2f3438, { roughness: .4 })); sleeve.position.set(STAND_X, 0, -.6); clamp_.add(sleeve);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, 1.3, 12), steel); arm.rotation.x = Math.PI / 2; arm.position.set(STAND_X, 0, 0); clamp_.add(arm); }

    /* ---- the two balls (same size, different mass) ---- */
    const mkBall = (name, color, rough) => {
      const b = named(new THREE.Group(), name);
      b.add(new THREE.Mesh(new THREE.SphereGeometry(R, 32, 24), mat(color, { metalness: .85, roughness: rough })));
      const band = new THREE.Mesh(new THREE.TorusGeometry(R * 1.003, .012, 6, 40), mat(0x3a3f44, { metalness: .6, roughness: .4 })); b.add(band);
      g.add(b); return b;
    };
    const balls = { light: mkBall('الكرة الخفيفة', 0xd5d9dd, .38), heavy: mkBall('الكرة الثقيلة', 0x4f5862, .26) };
    const dish = named(new THREE.Mesh(new THREE.CylinderGeometry(.42, .34, .1, 32), mat(0x3b4744, { roughness: .6 })), 'مكان الكرة الأخرى'); dish.position.set(5.9, .05, 1.5); g.add(dish);

    /* ---- the carton box and the ruler ---- */
    const box = named(new THREE.Group(), 'صندوق كرتون صغير'); g.add(box);
    { const b = new THREE.Mesh(new RoundedBoxGeometry(BOXW, .7, .9, 3, .04), mat(0xb98b58, { roughness: .85 })); b.position.y = .35; box.add(b);
      const tape = new THREE.Mesh(new THREE.BoxGeometry(BOXW + .01, .02, .2), mat(0xd9bf91, { roughness: .5 })); tape.position.y = .705; box.add(tape);
      const flap = new THREE.Mesh(new THREE.BoxGeometry(.01, .5, .7), mat(0x9f7446, { roughness: .9 })); flap.position.set(-BOXW / 2 - .002, .35, 0); box.add(flap); }
    const ruler = named(new THREE.Group(), 'مسطرة لقياس المسافة التي يقطعها الصندوق'); g.add(ruler);
    {
      const len = 6.6, cv = document.createElement('canvas'); cv.width = 2048; cv.height = 160; const c = cv.getContext('2d');
      c.fillStyle = '#efe2b8'; c.fillRect(0, 0, 2048, 160);
      const pxcm = 2048 / 66; c.strokeStyle = '#2b2b2b'; c.fillStyle = '#2b2b2b'; c.textAlign = 'center'; c.font = '600 44px "IBM Plex Sans Arabic", sans-serif';
      for (let cm = 0; cm <= 64; cm++) {
        const x = 2048 - pxcm * (cm + 1); const L = cm % 10 === 0 ? 70 : cm % 5 === 0 ? 50 : 30;
        c.lineWidth = cm % 10 === 0 ? 4 : 2; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, L); c.stroke();
        if (cm % 10 === 0) c.fillText(String(cm), x, 120);
      }
      c.fillText('cm', 2048 - pxcm * .5 - 6, 120);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const top = new THREE.Mesh(new THREE.PlaneGeometry(len, .5), new THREE.MeshStandardMaterial({ map: tex, roughness: .7 })); top.rotation.x = -Math.PI / 2; top.position.y = .041; ruler.add(top);
      const body = new THREE.Mesh(new RoundedBoxGeometry(len, .08, .5, 2, .02), mat(0xd8c890, { roughness: .7 })); ruler.add(body);
      ruler.position.set(XRULER0 + CM - len / 2, 0, .82);     // the 0 cm mark sits under the box's left face
    }
    const marker = named(new THREE.Mesh(new THREE.ConeGeometry(.07, .18, 3), mat(0xc23b2b, { roughness: .5 })), 'المسافة المقطوعة'); marker.rotation.x = Math.PI; g.add(marker);

    /* ---- the book's table on a clipboard ---- */
    const sheet = named(new THREE.Group(), 'جدول النتائج'); g.add(sheet);
    const SW = 1024, SH = 700, scv = document.createElement('canvas'); scv.width = SW; scv.height = SH; const sc = scv.getContext('2d');
    const stex = new THREE.CanvasTexture(scv); stex.colorSpace = THREE.SRGBColorSpace;
    {
      const brd = new THREE.Mesh(new RoundedBoxGeometry(3.6, .06, 2.7, 3, .03), mat(0x8a6446, { roughness: .7 })); sheet.add(brd);
      const pap = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4 * SH / SW), new THREE.MeshStandardMaterial({ map: stex, roughness: .9 })); pap.rotation.x = -Math.PI / 2; pap.position.y = .032; sheet.add(pap);
      const clip = new THREE.Mesh(new RoundedBoxGeometry(.9, .08, .2, 2, .03), steel); clip.position.set(0, .06, -1.28); sheet.add(clip);
      sheet.position.set(2.2, .55, 3.0); sheet.rotation.x = .62;
    }
    const T1 = [[null, null], [null, null]], T2 = [[null, null], [null, null]];   // [row][col]
    let t2ball = null;
    function table(y0, head, sub, colsTxt, cells, hc) {
      const x0 = 40, W = SW - 80, wc = 250, wd = (W - wc) / 2, rh = 62;
      sc.font = '600 28px "IBM Plex Sans Arabic", sans-serif'; sc.direction = 'rtl'; sc.textAlign = 'right'; sc.fillStyle = '#0F4A3C';
      sc.fillText(sub, x0 + W, y0 - 14);
      sc.fillStyle = hc; sc.fillRect(x0, y0, W, rh * 2); sc.fillRect(x0 + W - wc, y0, wc, rh * 4);
      sc.strokeStyle = '#7d858a'; sc.lineWidth = 2;
      sc.strokeRect(x0, y0, W, rh * 4);
      [[x0, y0 + rh, x0 + W - wc, y0 + rh], [x0, y0 + 2 * rh, x0 + W, y0 + 2 * rh], [x0, y0 + 3 * rh, x0 + W, y0 + 3 * rh],
        [x0 + W - wc, y0, x0 + W - wc, y0 + 4 * rh], [x0 + wd, y0 + rh, x0 + wd, y0 + 4 * rh]].forEach(([a, b, c2, d]) => { sc.beginPath(); sc.moveTo(a, b); sc.lineTo(c2, d); sc.stroke(); });
      sc.fillStyle = '#14231E'; sc.textAlign = 'center'; sc.font = '600 30px "IBM Plex Sans Arabic", sans-serif';
      sc.fillText('رقم المحاولة', x0 + W - wc / 2, y0 + rh + 10);
      sc.fillText(head, x0 + (W - wc) / 2, y0 + rh / 2 + 10);
      sc.fillText(colsTxt[0], x0 + wd * 1.5, y0 + rh * 1.5 + 10);
      sc.fillText(colsTxt[1], x0 + wd * .5, y0 + rh * 1.5 + 10);
      sc.fillText('الأولى', x0 + W - wc / 2, y0 + rh * 2.5 + 10);
      sc.fillText('الثانية', x0 + W - wc / 2, y0 + rh * 3.5 + 10);
      sc.direction = 'ltr'; sc.font = '600 32px "IBM Plex Sans Arabic", sans-serif'; sc.fillStyle = '#2E6B5A';
      cells.forEach((row, r) => row.forEach((v, c2) => { if (v != null) sc.fillText(`${v.toFixed(1)} cm`, c2 === 0 ? x0 + wd * 1.5 : x0 + wd * .5, y0 + rh * (2.5 + r) + 11); }));
    }
    function drawSheet() {
      sc.fillStyle = '#fbfaf6'; sc.fillRect(0, 0, SW, SH);
      sc.direction = 'rtl'; sc.textAlign = 'center'; sc.fillStyle = '#0F4A3C'; sc.font = '700 36px "IBM Plex Sans Arabic", sans-serif';
      sc.fillText('أسجّل النتائج في الجدول', SW / 2, 48);
      table(120, 'المسافة المقطوعة', 'التجربة (ص 65): زاوية الميل صغيرة', ['الكرة الخفيفة', 'الكرة الثقيلة'], T1, '#e7dcef');
      table(436, 'المسافة المقطوعة', `النشاط (ص 65): ${t2ball == null ? 'إحدى الكرتين' : t2ball ? 'الكرة الثقيلة' : 'الكرة الخفيفة'}`, ['زاوية الميل صغيرة', 'زاوية الميل كبيرة'], T2, '#fde9a8');
      sc.direction = 'ltr'; stex.needsUpdate = true;
    }
    drawSheet();

    /* ---- E_K bar ---- */
    const bars = makeEnergyBars([{ k: 'K', sym: 'E_K', name: 'الطاقة الحركية للكرة' }], { H: 2.4 });
    bars.position.set(-4.2, 0, -1.6); g.add(bars);

    shadows(g);

    /* ---- simulation ---- */
    let th = angle(st.steep), phase = 'ready', t = 0, sR = 0, xFlat = 0, boxX = 0, boxD = 0, slideT = 0, slideK = 0;
    let shownHeavy = st.heavy, Ek = 0, vNow = 0, run = null, msg = null, msgT = 0;
    const tmp = V();
    const ballPathPos = (s, out) => out.set(s * Math.cos(th) - R * Math.sin(th), s * Math.sin(th) + R * Math.cos(th), 0);
    const active = () => balls[st.heavy ? 'heavy' : 'light'];
    const idle = () => balls[st.heavy ? 'light' : 'heavy'];
    const reset = () => { phase = 'ready'; t = 0; sR = 0; boxX = 0; boxD = 0; Ek = 0; vNow = 0; slideK = 0; };
    const say = s => { msg = s; msgT = 4; };

    const sim = {
      floor: 0, cam: [-.6, 6.2, 12.2], target: [-.6, 1.1, .6],
      release() {
        if (phase === 'roll' || phase === 'flat' || phase === 'slide') return;
        if (phase === 'done') reset();
        if (Math.abs(th - angle(st.steep)) > .002) { say('انتظر حتى يستقرّ اللوح الأملس.'); return; }
        phase = 'roll'; t = 0; run = null;
      },
      record() {
        if (!run || phase !== 'done') { say('أترك الكرة أولاً، وانتظر حتى يتوقّف الصندوق.'); return; }
        if (run.recorded) { say('سجّلت هذه المحاولة. أترك الكرة مرّة أخرى.'); return; }
        const parts = [];
        if (!run.steep) {
          const c = run.heavy ? 1 : 0, r = T1[0][c] == null ? 0 : T1[1][c] == null ? 1 : -1;
          if (r >= 0) { T1[r][c] = run.d; parts.push('الجدول الأول'); }
        }
        if (t2ball == null) t2ball = run.heavy;
        if (t2ball === run.heavy) {
          const c = run.steep ? 1 : 0, r = T2[0][c] == null ? 0 : T2[1][c] == null ? 1 : -1;
          if (r >= 0) { T2[r][c] = run.d; parts.push('جدول النشاط'); }
        }
        if (parts.length) { run.recorded = true; drawSheet(); say(`سجّلت المسافة ⁦${run.d.toFixed(1)} cm⁩ في ${parts.join(' وفي ')}.`); }
        else say(run.steep && t2ball !== run.heavy ? 'جدول النشاط لكرة واحدة فقط: استخدم الكرة نفسها، أو امسح الجدولين.' : 'الخانة ممتلئة: امسح الجدولين لتبدأ من جديد.');
      },
      clear() { T1.forEach(r => r.fill(null)); T2.forEach(r => r.fill(null)); t2ball = null; drawSheet(); if (run) run.recorded = false; },
      onTap(hit) {
        let o = hit.object; while (o && o !== balls.light && o !== balls.heavy) o = o.parent;
        if (o && o === active()) { sim.release(); return true; }
        return false;
      },
      readout() {
        const m = MASS[st.heavy ? 'heavy' : 'light'];
        let note = null;
        if (msg && msgT > 0) note = msg;
        else if (phase === 'ready') note = 'أضع الكرة عند أعلى المستوي المائل وأتركها تتحرّك من السكون دون سرعة ابتدائية.';
        else if (phase === 'done' && run) {
          note = `قطع الصندوق مسافة ⁦${run.d.toFixed(1)} cm⁩ عند اصطدام الكرة به. أسجّل النتائج في الجدول.`;
          const t1 = T1.some(r => r[0] != null) && T1.some(r => r[1] != null);
          const t2 = T2.some(r => r[0] != null) && T2.some(r => r[1] != null);
          if (run.recorded && t2) note = 'أستنتج: تحرّك الكرة ذات السرعة الأكبر الصندوق مسافة أطول فهي تقوم بعمل أكبر، وبالتالي تملك طاقة حركيّة أكبر من الكرة ذات السرعة الأقلّ.';
          else if (run.recorded && t1) note = 'أستنتج: تحرّك الكرة الثقيلة (ذات الكتلة الأكبر) الصندوق مسافة أطول فهي تقوم بعمل أكبر، وبالتالي تملك طاقة حركيّة أكبر من الطاقة الحركيّة التي تملكها الكرة الخفيفة (ذات الكتلة الأقلّ).';
          else if (run.heavy && run.steep) note = 'كما في التطبيق المحلول (ص 67): ⁦m = 0.4 kg⁩ و⁦v = 5 m.s⁻¹⁩، فإن ⁦Eₖ = ½ × 0.4 × (5)² = 5 J⁩. عند مضاعفة السرعة ⁦v = 10 m.s⁻¹⁩ تصبح ⁦Eₖ = ½ × 0.4 × (10)² = 20 J⁩، أي أربعة أضعاف ما كانت عليه، لأنّ الطاقة الحركيّة تتناسب طرداً مع مربّع السرعة.';
        }
        const vs = String(+vNow.toFixed(2));
        return { cap: 'الطاقة الحركية للكرة', value: Ek, unit: 'J', formula: `Eₖ = ½ m v² = ½ × ${m} × (${vs})²`, note };
      },
      update(dt) {
        dt = Math.min(dt, .05); msgT -= dt;
        const m = MASS[st.heavy ? 'heavy' : 'light'], sinT = st.steep ? SIN.big : SIN.small;
        // the board turns to the chosen angle; a change of ball or angle restarts the attempt
        if (shownHeavy !== st.heavy || (phase !== 'ready' && phase !== 'done' && Math.abs(th - angle(st.steep)) > .002)) { shownHeavy = st.heavy; reset(); }
        if ((phase === 'done') && (Math.abs(th - angle(st.steep)) > .002)) reset();
        const thT = angle(st.steep); th += clamp(thT - th, -dt * .5, dt * .5);
        ramp.rotation.z = th;
        clamp_.position.y = STAND_X * Math.tan(th) - .1 / Math.cos(th) - .05;
        peg.position.set(SB + R + .06, phase === 'ready' ? .15 : .55, 0); peg.visible = phase === 'ready';
        const b = active(), o = idle();
        o.position.set(dish.position.x, .1 + R, dish.position.z); o.rotation.set(0, 0, 0);
        const scale = SB / LR;
        if (phase === 'ready') { ballPathPos(SB, tmp); b.position.copy(tmp); }
        else if (phase === 'roll') {
          t += dt; const a = g0 * sinT; sR = Math.min(LR, .5 * a * t * t); vNow = a * t;
          if (sR >= LR) { vNow = Math.sqrt(2 * a * LR); phase = 'flat'; xFlat = -R * Math.sin(th); }
          ballPathPos(SB - sR * scale, tmp); const ds = tmp.distanceTo(b.position); b.position.copy(tmp); b.rotation.z += ds / R;
        } else if (phase === 'flat') {
          const xo = xFlat; xFlat = Math.max(-.3 + R, xFlat - vNow * scale * dt);
          b.position.set(xFlat, R, 0); b.rotation.z += (xo - xFlat) / R;
          if (xFlat <= -.3 + R) {
            phase = 'slide'; slideK = 0;
            const E = .5 * m * vNow * vNow, jitter = 1 + (Math.random() - .5) * .03;
            boxD = E / FRIC * 100 * jitter; slideT = .35 + .9 * Math.sqrt(boxD / 50);
            run = { heavy: st.heavy, steep: st.steep, d: boxD, E, recorded: false };
          }
        } else if (phase === 'slide') {
          slideK = Math.min(1, slideK + dt / slideT); const e = 1 - (1 - slideK) * (1 - slideK);
          boxX = -boxD * CM * e;
          if (slideK >= 1) phase = 'done';
        }
        Ek = .5 * m * vNow * vNow;
        box.position.set(BX0 + boxX, 0, 0);
        marker.position.set(XRULER0 + boxX, .25, .82);
        bars.set({ K: Ek }, 5.4);
      },
    };
    return sim;
  },
};
