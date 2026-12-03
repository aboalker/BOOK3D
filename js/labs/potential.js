import { THREE, RoundedBoxGeometry, V, UP, mat, named, shadows, clamp } from '../core.js';
import { makeEnergyBars, makeTag, camTween, dragOn, fmtN } from './energy.js';

/*
 * «الطاقة الكامنة الثقاليّة» and «الطاقة الكامنة المرونيّة» (book pp 67-71).
 * p68 «أجرّب وأستنتج»: «كرتان معدنيّتان صغيرتان مختلفتان بالكتلة (m₂ > m₁)، حاجز ورقيّ رقيق»; both fall from the same h:
 *   m₂ tears the paper barrier, m₁ does not (conclusion p69).
 * p69: one ball m₁ from h₁ and from h₂ > h₁: from h₂ it tears the paper (conclusion p69).
 * Law (p69): Eₚ = W.h = m.g.h; g = 10 m.s⁻² (p70).
 * p70-71: elastic potential energy, only qualitatively as the book does (bow and arrows «القوس والنشّاب», no formula).
 *
 * Assumed numbers (the book gives none): m₁ = 0.05 kg, m₂ = 0.2 kg; the paper barrier tears when the ball reaches it
 * with 0.6 J or more. With h = 0.5 m: m₁ 0.25 J (no tear), m₂ 1 J (tears); m₁ from 1.5 m: 0.75 J (tears).
 */
const M1 = .05, M2 = .2, TEAR = .6, g0 = 10;
const TY = 2.2;            // paper height (scene)
const HS = 1.5;            // scene units per metre of drop height
const PR = .55;            // radius of the part of the paper that tears
const R1 = .15, R2 = .22;  // ball radii (m₂ drawn larger, as in the figure)
const NP = 7;              // paper petals
const GX = 1.1, GY = 2.3;  // bow grip
const RB = 1.6, AB = 55 * Math.PI / 180;
const TIPX = RB * (1 - Math.cos(AB)), TIPY = RB * Math.sin(AB);
const DMAX = .9, CMU = .018;   // max draw (scene) and scene units per cm of draw

const CAM = { paper: { cam: [5.6, 5.4, 9.4], target: [-.2, 2.6, 0] }, bow: { cam: [2.6, 3.6, 10.5], target: [-1.2, 2.2, 0] } };
const variants = {
  m1: { state: { elastic: false, m2: false, h: .5 }, caption: 'الخطوة 1 (ص 68): أترك الكرة المعدنية m₁ تسقط على الحاجز الورقي. ماذا ألاحظ؟' },
  m2: { state: { elastic: false, m2: true, h: .5 }, caption: 'الخطوة 2 (ص 68): أترك الكرة المعدنية m₂ تسقط على الحاجز الورقي من الارتفاع السابق نفسه. ماذا ألاحظ؟' },
  h1: { state: { elastic: false, m2: false, h: .5 }, caption: 'الخطوة 1 (ص 69): أترك الكرة المعدنية تسقط على الحاجز الورقي من ارتفاع h₁. ماذا ألاحظ؟' },
  h2: { state: { elastic: false, m2: false, h: 1.5 }, caption: 'الخطوة 2 (ص 69): أعيد الخطوة السابقة وأجعل الكرة تسقط من ارتفاع h₂ > h₁. ماذا ألاحظ؟' },
  bow: { state: { elastic: true }, caption: 'الطاقة الكامنة المرونية (ص 70): اسحب وتر القوس إلى الخلف ثم أفلته، وراقب تحوّل الطاقة.' },
};

export default {
  id: 'potential', tab: 'الطاقة الكامنة',
  title: 'الطاقة الكامنة الثقاليّة والطاقة الكامنة المرونيّة',
  lead: 'الطاقة الكامنة الثقاليّة هي الطاقة التي يختزنها الجسم نتيجة العمل الذي بُذل عليه لرفعه إلى ارتفاع معيّن عن سطح الأرض، وتتوقّف على ثقل الجسم <i>W</i> وارتفاعه <i>h</i>: <span class="ltr">E<sub>P</sub> = W.h = m.g.h</span>.',
  caption: 'أترك الكرة المعدنية تسقط على الحاجز الورقي. غيّر الكرة أو ارتفاع السقوط h، أو انتقل إلى القوس لترى الطاقة الكامنة المرونية.',
  state: { elastic: false, m2: false, h: .5 },
  variants,
  ctl: [{ k: 'h', l: 'ارتفاع سقوط الكرة h', min: .2, max: 2, step: .1, u: 'm', show: st => !st.elastic }],
  sw: [
    { k: 'm2', on: 'الكرة المعدنية m₂', off: 'الكرة المعدنية m₁', flip: true, show: st => !st.elastic },
    { k: 'elastic', on: 'الطاقة الكامنة المرونية: القوس', off: 'الطاقة الكامنة الثقالية: الحاجز الورقي', flip: true },
  ],
  act: [{ l: 'أترك الكرة تسقط', fn: 'drop', show: st => !st.elastic }, { l: 'أشدّ الوتر ثم أفلته', fn: 'shoot', show: st => !!st.elastic }],

  build(g, st, ctx) {
    if (st.variant && variants[st.variant]) { Object.assign(st, structuredClone(variants[st.variant].state)); delete st.variant; }
    const cam = camTween(ctx);
    const steel = mat(0x9aa2a9, { metalness: .85, roughness: .28 });

    /* =================== paper barrier (pp 68-69) =================== */
    const P = new THREE.Group();
    const base = named(new THREE.Mesh(new RoundedBoxGeometry(5.2, .1, 3.6, 4, .04), mat(0x8a6446, { roughness: .8 })), 'سطح الطاولة'); base.position.set(-.4, .05, 0); P.add(base);
    const frame = named(new THREE.Group(), 'حامل الحاجز الورقي'); P.add(frame);
    {
      const fm = mat(0xf0eee8, { roughness: .5 }), lm = mat(0xa8afb5, { metalness: .8, roughness: .3 });
      [[0, 1.2], [0, -1.2], [1.2, 0], [-1.2, 0]].forEach(([x, z]) => { const b = new THREE.Mesh(new RoundedBoxGeometry(x ? .4 : 2.8, .1, z ? .4 : 2.8, 3, .03), fm); b.position.set(x, TY - .06, z); frame.add(b); });
      [[-1.25, -1.25], [1.25, -1.25], [-1.25, 1.25], [1.25, 1.25]].forEach(([x, z]) => { const l = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, TY - .1, 16), lm); l.position.set(x, .1 + (TY - .2) / 2, z); frame.add(l); });
    }
    const paperM = new THREE.MeshStandardMaterial({ color: 0xf8f6ef, roughness: .95, side: THREE.DoubleSide });
    const paper = named(new THREE.Group(), 'حاجز ورقيّ رقيق'); paper.position.y = TY; P.add(paper);
    {
      const sh = new THREE.Shape(); sh.moveTo(-1.02, -1.02); sh.lineTo(1.02, -1.02); sh.lineTo(1.02, 1.02); sh.lineTo(-1.02, 1.02); sh.closePath();
      const hole = new THREE.Path(); hole.absarc(0, 0, PR, 0, Math.PI * 2, true); sh.holes.push(hole);
      const og = new THREE.ShapeGeometry(sh, 24); og.rotateX(-Math.PI / 2);
      paper.add(new THREE.Mesh(og, paperM));
    }
    const petals = [];
    for (let i = 0; i < NP; i++) {
      const a0 = i * 2 * Math.PI / NP, a1 = (i + 1) * 2 * Math.PI / NP, am = (a0 + a1) / 2;
      const s = new THREE.Shape(); s.moveTo(0, 0);
      const n = 8; for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * k / n, r = PR * (k % 2 ? .97 : 1.0); s.lineTo(r * Math.cos(a), r * Math.sin(a)); }
      s.lineTo(0, 0);
      const geo = new THREE.ShapeGeometry(s); geo.rotateX(-Math.PI / 2);          // shape y -> world -z
      const piv = new THREE.Group(); const px = PR * Math.cos(am), pz = -PR * Math.sin(am);
      piv.position.set(px, 0, pz); paper.add(piv);
      const m = new THREE.Mesh(geo, paperM); m.position.set(-px, 0, -pz); piv.add(m);
      const axis = V(-pz, 0, px).normalize();     // tangent at the rim; a positive turn moves the centre downward
      const ax = V(px, 0, pz).normalize(), test = V().crossVectors(axis, ax.clone().negate());
      petals.push({ piv, axis, sign: test.y < 0 ? 1 : -1, phi: 0, j: .8 + .4 * ((i * 37) % 10) / 10 });
    }
    const balls = [M1, M2].map((m, i) => {
      const r = i ? R2 : R1;
      const b = named(new THREE.Group(), i ? 'الكرة المعدنية m₂' : 'الكرة المعدنية m₁');
      b.add(new THREE.Mesh(new THREE.SphereGeometry(r, 32, 24), steel));
      const hit = new THREE.Mesh(new THREE.SphereGeometry(r * 1.8, 12, 8), new THREE.MeshBasicMaterial({ visible: false })); b.add(hit);
      const t = makeTag({ w: 128, h: 96, height: .34, size: 58, color: '#14231E', bg: null }); t.set(i ? 'm_2' : 'm_1'); t.position.set(-r - .3, 0, 0); b.add(t);
      b.userData.r = r; P.add(b); return b;
    });
    const holder = named(new THREE.Group(), 'حامل'); P.add(holder);
    {
      const hb = new THREE.Mesh(new RoundedBoxGeometry(.8, .1, .8, 3, .04), mat(0x2f3438, { roughness: .5 })); hb.position.set(-2.3, .15, -.9); holder.add(hb);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, 6.0, 16), steel); rod.position.set(-2.3, 3.1, -.9); holder.add(rod);
    }
    const arm = new THREE.Group(); holder.add(arm);
    {
      const sl = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .2, 16), mat(0x2f3438, { roughness: .4 })); sl.position.set(-2.3, 0, -.9); arm.add(sl);
      const d = V(2.3, 0, .9), L = d.length();
      const a = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, L, 10), steel); a.position.set(-1.15, 0, -.45); a.quaternion.setFromUnitVectors(UP, d.normalize()); arm.add(a);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.18, .025, 8, 28), steel); ring.rotation.x = Math.PI / 2; arm.add(ring);
    // h: dashed line from the ball to the paper, and its label
    const dash = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 1, 0)]), new THREE.LineDashedMaterial({ color: 0x23282b, dashSize: .08, gapSize: .06 }));
    dash.position.set(.55, TY, 0); dash.computeLineDistances(); P.add(dash);
    const hTag = makeTag({ w: 260, h: 80, height: .32, size: 46 }); P.add(hTag);
    const pBars = makeEnergyBars([{ k: 'P', sym: 'E_P', name: 'الطاقة الكامنة الثقالية' }, { k: 'K', sym: 'E_K', name: 'الطاقة الحركية' }], { H: 2.6 });
    pBars.position.set(3.0, 0, -.6); P.add(pBars);

    /* =================== bow (pp 70-71) =================== */
    const B = new THREE.Group();
    const bBase = named(new THREE.Mesh(new RoundedBoxGeometry(10.5, .1, 3, 4, .04), mat(0x8a6446, { roughness: .8 })), 'سطح الطاولة'); bBase.position.set(-2.6, .05, 0); B.add(bBase);
    const bStand = named(new THREE.Group(), 'حامل القوس'); B.add(bStand);
    { const sb = new THREE.Mesh(new RoundedBoxGeometry(1, .1, 1, 3, .04), mat(0x2f3438, { roughness: .5 })); sb.position.set(GX - .3, .15, 0); bStand.add(sb);
      const sr = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, GY - .3, 16), steel); sr.position.set(GX - .3, .2 + (GY - .4) / 2, 0); bStand.add(sr);
      const sa = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .3, 12), steel); sa.rotation.z = Math.PI / 2; sa.position.set(GX - .15, GY - .2, 0); bStand.add(sa); }
    const bow = named(new THREE.Group(), 'القوس'); bow.position.set(GX, GY, 0); B.add(bow);
    const limbM = mat(0x7a4a2a, { roughness: .45 });
    const limbs = [1, -1].map(s => {
      const pts = []; for (let i = 0; i <= 20; i++) { const a = s * AB * i / 20; pts.push(V(RB * (1 - Math.cos(a)), RB * Math.sin(a), 0)); }
      const l = new THREE.Group(); l.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .055, 10, false), limbM));
      const tip = new THREE.Mesh(new THREE.SphereGeometry(.07, 12, 10), mat(0x3a2a1c)); tip.position.set(TIPX, s * TIPY, 0); l.add(tip);
      bow.add(l); return l;
    });
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .5, 16), mat(0x2b211b, { roughness: .8 })); bow.add(grip);
    const strM = mat(0xece6d6, { roughness: .6 });
    const strings = [0, 1].map(() => { const c = named(new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 1, 6), strM), 'الوتر'); B.add(c); return c; });
    const strHit = named(new THREE.Mesh(new THREE.BoxGeometry(.6, 2.9, .6), new THREE.MeshBasicMaterial({ visible: false })), 'الوتر'); B.add(strHit);
    const arrow = named(new THREE.Group(), 'النشّاب'); B.add(arrow);
    { const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, 2.3, 10), mat(0xc9a26a, { roughness: .6 })); shaft.rotation.z = Math.PI / 2; shaft.position.x = -1.15; arrow.add(shaft);
      const head = new THREE.Mesh(new THREE.ConeGeometry(.06, .22, 12), mat(0x6b7278, { metalness: .8, roughness: .3 })); head.rotation.z = Math.PI / 2; head.position.x = -2.38; arrow.add(head);
      const fm = new THREE.MeshStandardMaterial({ color: 0xc23b2b, roughness: .7, side: THREE.DoubleSide });
      [0, 2.09, 4.19].forEach(r => { const f = new THREE.Mesh(new THREE.PlaneGeometry(.3, .09), fm); f.position.set(-.22, 0, 0); const h = new THREE.Group(); h.rotation.x = r; f.position.y = .055; h.add(f); arrow.add(h); }); }
    const bBars = makeEnergyBars([{ k: 'P', sym: 'E_P', name: 'الطاقة الكامنة المرونية' }, { k: 'K', sym: 'E_K', name: 'الطاقة الحركية للنشّاب' }], { H: 2.4, numbers: false });
    bBars.position.set(3.5, 0, -.6); B.add(bBars);

    shadows(P); shadows(B);
    const scenes = { paper: P, bow: B };
    let cur = null;
    const show = (name, move) => { if (cur) g.remove(scenes[cur]); cur = name; g.add(scenes[name]); if (move) cam.go(CAM[name].cam, CAM[name].target); };
    show(st.elastic ? 'bow' : 'paper', false);

    /* =================== paper simulation =================== */
    let phase = 'ready', y = 0, vy = 0, fallen = 0, torn = false, dent = 0, dentV = 0, landed = false, E0 = 0, impactEk = 0;
    let shown = { m2: st.m2, h: st.h };
    const results = {};      // `${m2}|${h}` -> torn
    const ball = () => balls[st.m2 ? 1 : 0];
    const mass = () => st.m2 ? M2 : M1;
    const resetPaper = () => { phase = 'ready'; torn = false; dent = 0; dentV = 0; fallen = 0; vy = 0; landed = false; impactEk = 0; petals.forEach(p => p.phi = 0); };
    const dropNow = () => { if (phase === 'done') resetPaper(); if (phase !== 'ready') return; phase = 'fall'; vy = 0; fallen = 0; E0 = mass() * g0 * st.h; };

    /* =================== bow simulation =================== */
    let draw = 0, bPhase = 'rest', fly = 0, ax = 0, flyV = 0, auto = 0, wait = 0, drawn0 = 0, bMsg = 0;
    const nock = V(), tipU = V(), tipD = V(), tmp = V();
    const setString = (c, a, b) => { tmp.subVectors(b, a); c.scale.y = tmp.length(); c.position.addVectors(a, b).multiplyScalar(.5); c.quaternion.setFromUnitVectors(UP, tmp.normalize()); };
    const release = () => { if (draw > .05) { bPhase = 'fly'; drawn0 = draw; flyV = 15 * draw; ax = 0; } else draw = 0; };
    dragOn(ctx, () => cur === 'bow' && bPhase !== 'fly' ? [strHit, arrow] : [], new THREE.Plane(V(0, 0, 1), 0), {
      start() { bPhase = 'draw'; auto = 0; },
      move(p) { draw = clamp(p.x - (GX + TIPX), 0, DMAX); },
      end() { release(); },
    });

    const sim = {
      floor: 0, cam: CAM[cur].cam, target: CAM[cur].target,
      drop() { if (cur !== 'paper') { bMsg = 3; return; } dropNow(); },
      shoot() { if (cur !== 'bow') { bMsg = -3; return; } if (bPhase === 'rest') { bPhase = 'draw'; auto = 1; } },
      onTap(hit) {
        let o = hit.object; while (o && !balls.includes(o)) o = o.parent;
        if (o && o === ball() && cur === 'paper') { dropNow(); return true; }
        return false;
      },
      readout() {
        if (cur === 'bow') {
          let note;
          if (bMsg < 0) note = 'اختر «الطاقة الكامنة الثقالية: الحاجز الورقي» أولاً لتترك الكرة تسقط.';
          else if (bPhase === 'draw' && draw > .05) note = 'تختزن الأجسام طاقة كامنة مرونية ⁦Eₚ⁩ عند تأثّرها بقوّة خارجيّة تؤدّي إلى تغيّر شكلها.';
          else if (bPhase === 'fly' || wait > 0) note = 'تمتاز بعض المواد بخاصيّة المرونة بحيث يتغيّر شكلها إذا أثّرنا فيها بقوّة خارجيّة، ثمّ تعود إلى شكلها الأصليّ بعد زوال القوّة المؤثّرة.';
          else note = 'اسحب وتر القوس إلى الخلف ثم أفلته.';
          return { cap: 'مقدار شدّ الوتر (تغيّر شكل القوس)', value: draw / CMU, unit: 'cm', formula: '', note };
        }
        const m = mass(), Ep = m * g0 * st.h, mt = st.m2 ? 'm₂' : 'm₁';
        let note;
        if (bMsg > 0) note = 'اختر «الطاقة الكامنة المرونية: القوس» أولاً لتشدّ الوتر.';
        else if (phase === 'ready') note = `أترك الكرة المعدنية ⁦${mt}⁩ تسقط على الحاجز الورقي من ارتفاع ⁦h = ${fmtN(st.h)} m⁩. ماذا ألاحظ؟`;
        else if (phase === 'fall') note = 'تتحوّل الطاقة الكامنة الثقالية إلى طاقة حركية في أثناء سقوط الكرة.';
        else {
          note = torn ? `اخترقت الكرة المعدنية ⁦${mt}⁩ الحاجز الورقي.` : `لم تخترق الكرة المعدنية ⁦${mt}⁩ الحاجز الورقي.`;
          const sameH = results[`${!st.m2}|${st.h}`], other = results[`${st.m2}|${Object.keys(results).map(k => +k.split('|')[1]).find(h => h !== st.h && results[`${st.m2}|${h}`] !== undefined && results[`${st.m2}|${h}`] !== torn)}`];
          if (sameH !== undefined && sameH !== torn) note += ' أستنتج: تقوم الكرة المعدنية m₂ بعمل أكبر من الكرة المعدنية m₁ لأنّها استطاعت اختراق الحاجز الورقيّ، فهي بذلك تملك طاقة كامنة ثقاليّة أكبر.';
          else if (other !== undefined) note += ' أستنتج: تقوم الكرة المعدنية عندما تسقط من ارتفاع h₂ أعلى من h₁ بعمل أكبر، لأنّها استطاعت اختراق الحاجز الورقي، فهي بذلك تملك طاقة كامنة ثقاليّة أكبر.';
        }
        return { cap: 'الطاقة الكامنة الثقالية للكرة', value: Ep, unit: 'J', formula: `Eₚ = W.h = m.g.h = ${m} × 10 × ${fmtN(st.h)}`, note };
      },
      update(dt) {
        dt = Math.min(dt, .05);
        cam.update(dt);
        if (bMsg > 0) bMsg = Math.max(0, bMsg - dt); else if (bMsg < 0) bMsg = Math.min(0, bMsg + dt);
        const want = st.elastic ? 'bow' : 'paper';
        if (want !== cur) show(want, true);
        if (cur === 'paper') {
          if (shown.m2 !== st.m2 || shown.h !== st.h) { shown = { m2: st.m2, h: st.h }; if (phase !== 'fall') resetPaper(); }
          const b = ball(), r = b.userData.r, o = balls[st.m2 ? 0 : 1], m = mass();
          o.visible = false; b.visible = true;
          const yTop = TY + r + st.h * HS;
          arm.position.y = yTop + .02; ring.position.set(0, 0, 0);
          if (phase === 'ready') { y = yTop; }
          else if (phase === 'fall' || phase === 'through') {
            vy += g0 * dt; fallen += vy * dt; y = yTop - fallen * HS;
            if (phase === 'fall' && fallen >= st.h) {
              impactEk = m * g0 * st.h; torn = impactEk >= TEAR;
              results[`${st.m2}|${st.h}`] = torn;
              if (torn) { phase = 'through'; vy *= .75; }
              else { phase = 'done'; y = TY + r; dentV = -2.2 * Math.min(1, impactEk / TEAR); }
            }
            if (phase === 'through' && y <= .1 + r) { y = .1 + r; phase = 'done'; landed = true; }
          }
          // paper: torn petals swing open; otherwise a dent that springs back
          dentV += (-dent * 60 - dentV * 7) * dt; dent += dentV * dt;
          petals.forEach(p => {
            const target = torn ? 1.75 * p.j : 0;
            p.phi += torn ? (target - p.phi) * Math.min(1, dt * 9) : 0;
            const ang = torn ? p.phi : clamp(-dent, -.05, .6) * .5 * p.j;
            p.piv.quaternion.setFromAxisAngle(p.axis, p.sign * ang);
          });
          if (phase === 'done' && !torn) y = TY + r - Math.max(0, -dent) * PR * .45;
          b.position.set(0, y, 0);
          // h mark
          dash.visible = phase === 'ready'; dash.scale.y = st.h * HS + .001; dash.computeLineDistances();
          hTag.visible = phase === 'ready'; hTag.set(`h = ${fmtN(st.h)} m`); hTag.position.set(.95, TY + st.h * HS / 2, 0);
          // energy bars: Eₚ -> Eₖ during the fall, held at the moment the ball reaches the paper
          const hNow = phase === 'ready' ? st.h : Math.max(0, st.h - fallen);
          const ep = phase === 'done' || phase === 'through' ? 0 : m * g0 * hNow;
          const ek = phase === 'done' || phase === 'through' ? impactEk : m * g0 * st.h - ep;
          pBars.set({ P: ep, K: ek }, M2 * g0 * 2 * 1.05);
        } else {
          if (bPhase === 'draw' && auto) { auto += dt; draw = Math.min(.8, (auto - 1) * 1.1); if (auto > 2.2) { auto = 0; release(); } }
          if (bPhase === 'fly') {
            draw = Math.max(0, draw - dt * 9);
            ax -= flyV * dt;
            if (ax < -9) { bPhase = 'rest'; wait = 1; arrow.visible = false; }
          } else if (wait > 0) { wait -= dt; if (wait <= 0) { arrow.visible = true; ax = 0; } }
          const k = .28 * draw;
          limbs[0].rotation.z = -k; limbs[1].rotation.z = k;
          tipU.set(TIPX, TIPY, 0).applyAxisAngle(V(0, 0, 1), -k).add(bow.position);
          tipD.set(TIPX, -TIPY, 0).applyAxisAngle(V(0, 0, 1), k).add(bow.position);
          nock.set(GX + TIPX * (1 - .3 * k) + draw, GY, 0);
          setString(strings[0], tipU, nock); setString(strings[1], tipD, nock);
          strHit.position.set(nock.x, GY, 0);
          arrow.position.set(bPhase === 'fly' ? GX + TIPX + drawn0 + ax : nock.x, GY, 0);
          const Ep = draw * draw, Ek = bPhase === 'fly' ? Math.max(0, drawn0 * drawn0 - Ep) : 0;
          bBars.set({ P: Ep, K: Ek }, DMAX * DMAX * 1.05, false);
        }
      },
    };
    return sim;
  },
};
