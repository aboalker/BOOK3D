import { THREE, RoundedBoxGeometry, V, mat, copperMat, basic, clamp, named, shadows, cable, makeBattery, makeSwitch, stepSwitch, textSprite } from '../core.js';

/*
 * «الأمواج الميكانيكية والكهرطيسية» and the speed of sound (book pp 96-98).
 * Bell jar (p96-97): glass bell jar («ناقوس زجاجي») on a base carrying an electric bell and an electric lamp,
 * electric wires, and an air pump («مُخلّية هواء», labelled «مفرغة هواء» in the figure). Close the circuit:
 * the hammer strikes, the lamp lights. Pump the air out gradually: the sound reaching us fades to nothing
 * while the hammer keeps working and the lamp's light still reaches us.
 * Air molecules are drawn as dots (like the p97 figure): fewer as the air is pumped out; the dots outside
 * the jar vibrate less and less. Optional soft synthesized bell (WebAudio), muted by default.
 * Race (p98): a sound pulse sent at once through the six media of the book's table, with the book's speeds.
 */
const LRI = '⁦', PDI = '⁩';
const MEDIA = [   // book p98 table, same order
  { k: 'air', n: 'الهواء', v: 340, col: 0xdfeef2, kind: 'gas' },
  { k: 'he', n: 'الهيليوم', v: 960, col: 0xf2e6c8, kind: 'gas' },
  { k: 'water', n: 'الماء', v: 1480, col: 0x5aa6d6, kind: 'liquid' },
  { k: 'petrol', n: 'البنزين', v: 1290, col: 0xd9a441, kind: 'liquid' },
  { k: 'steel', n: 'الفولاذ', v: 5900, col: 0x9aa2a8, kind: 'solid' },
  { k: 'copper', n: 'النحاس', v: 3750, col: 0xc9783f, kind: 'solid' },
];
const DIST = 100;       // metres represented by a lane
const SLOW = 1 / 20;    // the race is shown 20 times slower than reality
const HAMMER_HZ = 12;

function pill(text, { w = 512, h = 112, size = 50, bg = 'rgba(10,53,43,.9)', color = '#F5F6F4', scale = 1 } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.renderOrder = 5; let cur = null;
  sp.setText = (t, b = bg, col = color) => {
    const key = t + b + col; if (key === cur) return; cur = key;
    c.clearRect(0, 0, w, h);
    c.font = `600 ${size}px "IBM Plex Sans Arabic", sans-serif`;
    const tw = Math.min(w - 8, (c.measureText(t).width || t.length * size * .5) + size * .9);
    if (b) { c.fillStyle = b; const x = (w - tw) / 2, r = h / 2 - 6; c.beginPath(); c.roundRect ? c.roundRect(x, 6, tw, h - 12, r) : c.rect(x, 6, tw, h - 12); c.fill(); }
    c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, w / 2, h / 2 + 3);
    tex.needsUpdate = true;
  };
  sp.setText(text); sp.scale.set(scale * w / h * .42, scale * .42, 1);
  return sp;
}
function applyVariant(L, st) { const v = st.variant && L.variants?.[st.variant]; if (v) Object.assign(st, structuredClone(v.state)); delete st.variant; }
function sideUI(fn) { try { if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') fn(s => document.querySelectorAll(s)); } catch (_) { /* no DOM */ } }

/** Round dial with a needle (gauge / sound meter). Face drawn once on a canvas. */
function makeDial(r, { ticks = 10, color = '#1b2a22', bg = '#f2efe6', red = false } = {}) {
  const g = new THREE.Group();
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const c = cv.getContext('2d');
  c.fillStyle = bg; c.beginPath(); c.arc(128, 128, 124, 0, 7); c.fill();
  c.strokeStyle = color; c.lineWidth = 6; c.lineCap = 'round';
  for (let i = 0; i <= ticks; i++) { const a = Math.PI * (1.25 - 1.5 * i / ticks); const r1 = i % 5 === 0 ? 74 : 88; c.beginPath(); c.moveTo(128 + r1 * Math.cos(a), 128 - r1 * Math.sin(a)); c.lineTo(128 + 104 * Math.cos(a), 128 - 104 * Math.sin(a)); c.stroke(); }
  if (red) { c.strokeStyle = '#b5452f'; c.lineWidth = 10; c.beginPath(); c.arc(128, 128, 104, -Math.PI * .25 - .45, -Math.PI * .25); c.stroke(); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshStandardMaterial({ map: tex, roughness: .4 })); g.add(face);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r, r * .08, 10, 40), mat(0x8a9096, { metalness: .9, roughness: .3 })); g.add(rim);
  const nd = new THREE.Group(); nd.position.z = .02; g.add(nd);
  const n = new THREE.Mesh(new THREE.BoxGeometry(r * .07, r * .8, .02), mat(0xb5452f, { roughness: .4 })); n.position.y = r * .38; nd.add(n);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * .1, r * .1, .04, 16), mat(0x2b2f33)); hub.rotation.x = Math.PI / 2; nd.add(hub);
  g.userData.set = k => { nd.rotation.z = Math.PI * .75 - 1.5 * Math.PI * clamp(k, 0, 1); };   // k = 0 left .. 1 right
  g.userData.set(0);
  return g;
}

/** Soft synthesized electric bell. Created only after the user switches the sound on. */
function makeAudio() {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return null;
  try {
    const ac = new AC();
    const master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
    const hit = ac.createGain(); hit.gain.value = 0; hit.connect(master);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200; lp.connect(hit);
    [[1180, .55], [2710, .28], [4130, .12], [5530, .05]].forEach(([f, a]) => { const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f; const gg = ac.createGain(); gg.gain.value = a; o.connect(gg); gg.connect(lp); o.start(); });
    return {
      ac,
      strike() { const t = ac.currentTime; hit.gain.cancelScheduledValues(t); hit.gain.setValueAtTime(1, t); hit.gain.setTargetAtTime(0, t + .003, .05); },
      level(v) { master.gain.setTargetAtTime(v, ac.currentTime, .06); },
      close() { try { ac.close(); } catch (_) { /* ignore */ } },
    };
  } catch (_) { return null; }
}

const LAB = {
  id: 'sound', tab: 'انتشار الصوت',
  title: 'الأمواج الميكانيكية والكهرطيسية',
  lead: 'تحتاج الأمواج الصوتية لوسط مادي تنتشر من خلاله، أمّا الأمواج الضوئية فلا تحتاج لوسط مادي تنتشر فيه. وتتوقّف سرعة انتشار الأمواج الصوتية على نوع الوسط المنتشرة فيه.',
  caption: 'أغلق الدارة الكهربائية بالضغط على القاطعة، ثم ابدأ بتفريغ الهواء من الناقوس تدريجيّاً. ماذا يحدث لكلٍّ من ضوء المصباح وصوت الجرس؟',
  state: { on: false, air: 100, snd: false, race: false, sel: 4 },
  rebuild: ['race'],
  ctl: [{ k: 'air', l: 'كمية الهواء المتبقّية في الناقوس', min: 0, max: 100, step: 1, u: '%', show: st => !st.race }],
  sw: [{ k: 'snd', l: 'صوت الجرس', show: st => !st.race }, { k: 'race', on: 'تجربة الناقوس الزجاجي', off: 'سرعة الصوت في الأوساط', flip: true }],
  act: [
    { l: 'أبدأ بتفريغ الهواء من الناقوس تدريجيّاً', fn: 'pump', show: st => !st.race },
    { l: 'أعيد إدخال الهواء إلى الناقوس', fn: 'refill', show: st => !st.race },
    { l: 'أطلق نبضة صوتية في الأوساط كلّها', fn: 'fire', show: st => !!st.race },
  ],
  goal: null,
  variants: {
    bell: { state: { race: false, on: false, air: 100 }, caption: 'أغلق الدارة الكهربائية بالضغط على القاطعة، ثم ابدأ بتفريغ الهواء من الناقوس تدريجيّاً. ماذا يحدث لكلٍّ من ضوء المصباح وصوت الجرس؟' },
    vacuum: { state: { race: false, on: true, air: 100 }, caption: 'الجرس يعمل والمصباح مضيء. ابدأ بتفريغ الهواء من الناقوس تدريجيّاً، وراقب مقياس شدّة الصوت.' },
    race: { state: { race: true }, caption: 'أطلق نبضة صوتية في الأوساط كلّها معاً، وراقب في أيّ وسط يصل الصوت أولاً. الحركة مبطّأة كثيراً لتتمكّن من رؤيتها. انقر على أيّ وسط لتقرأ سرعة الصوت فيه.' },
  },

  build(g, st, ctx) {
    applyVariant(LAB, st);
    return st.race ? buildRace(g, st, ctx) : buildJar(g, st, ctx);
  },
};

/* ======================= bell jar ======================= */
function buildJar(g, st, ctx) {
  const steel = mat(0x9aa2a8, { metalness: .85, roughness: .3 }), brass = mat(0xc9a14a, { metalness: 1, roughness: .3 });
  // base («القاعدة») on a small wooden platform
  const plat = named(new THREE.Mesh(new RoundedBoxGeometry(5.6, .3, 5, 4, .1), mat(0x6e4a30, { roughness: .75 })), 'القاعدة'); plat.position.y = .15; g.add(plat);
  const plate = named(new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.55, .22, 64), mat(0x50595f, { metalness: .6, roughness: .35 })), 'القاعدة'); plate.position.y = .41; g.add(plate);
  const seal = named(new THREE.Mesh(new THREE.TorusGeometry(2.2, .06, 10, 64), mat(0x222222, { roughness: .8 })), 'القاعدة'); seal.rotation.x = Math.PI / 2; seal.position.y = .53; g.add(seal);
  const Y = .52;
  // jar («ناقوس زجاجي»): lathe profile
  const prof = []; const RJ = 2.2, HJ = 2.7;
  prof.push(new THREE.Vector2(RJ + .04, 0)); prof.push(new THREE.Vector2(RJ, .08)); prof.push(new THREE.Vector2(RJ, HJ));
  for (let i = 1; i <= 14; i++) { const a = i / 14 * Math.PI / 2; prof.push(new THREE.Vector2(RJ * Math.cos(a), HJ + RJ * .55 * Math.sin(a))); }
  const jarM = new THREE.MeshPhysicalMaterial({ color: 0xe6f2f4, roughness: .04, metalness: 0, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1 });
  const jar = named(new THREE.Mesh(new THREE.LatheGeometry(prof, 64), jarM), 'ناقوس زجاجي'); jar.position.y = Y; g.add(jar);
  const knob = named(new THREE.Mesh(new THREE.SphereGeometry(.22, 20, 14), new THREE.MeshPhysicalMaterial({ color: 0xe6f2f4, roughness: .05, transparent: true, opacity: .45 })), 'ناقوس زجاجي'); knob.position.y = Y + HJ + RJ * .55 + .12; g.add(knob);

  // electric bell («جرس كهربائي»)
  const bell = named(new THREE.Group(), 'جرس كهربائي'); bell.position.set(-.85, Y, -.2); g.add(bell);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, 1.5, 16), steel); post.position.y = .75; bell.add(post);
  const box = new THREE.Mesh(new RoundedBoxGeometry(.7, .5, .45, 3, .08), mat(0x2b2f33, { roughness: .45 })); box.position.set(0, .45, .05); bell.add(box);
  const coil = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, .4, 20), copperMat()); coil.rotation.z = Math.PI / 2; coil.position.set(0, .82, .1); bell.add(coil);
  const gongG = new THREE.SphereGeometry(.55, 40, 20, 0, Math.PI * 2, 0, Math.PI * .42); gongG.rotateX(Math.PI / 2);
  const gong = new THREE.Mesh(gongG, mat(0xd2d6d9, { metalness: 1, roughness: .18, side: THREE.DoubleSide })); gong.position.set(0, 1.55, -.25); bell.add(gong);
  const gstem = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .2, 10), brass); gstem.rotation.x = Math.PI / 2; gstem.position.set(0, 1.55, -.32); bell.add(gstem);
  const hamPiv = named(new THREE.Group(), 'مطرقة الجرس'); hamPiv.position.set(0, .95, .3); bell.add(hamPiv);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .78, 8), steel); arm.position.y = .39; hamPiv.add(arm);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.09, 16, 12), steel); ball.position.y = .8; hamPiv.add(ball);

  // electric lamp («مصباح كهربائي»)
  const lamp = named(new THREE.Group(), 'مصباح كهربائي'); lamp.position.set(.95, Y, .15); g.add(lamp);
  const sock = new THREE.Mesh(new THREE.CylinderGeometry(.32, .38, .3, 24), mat(0x7b4f2e, { roughness: .6 })); sock.position.y = .15; lamp.add(sock);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, .25, 20), brass); cap.position.y = .42; lamp.add(cap);
  const glassM = new THREE.MeshPhysicalMaterial({ color: 0xfff6e0, roughness: .05, transparent: true, opacity: .5, emissive: 0xffd28a, emissiveIntensity: 0 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.38, 28, 20), glassM); bulb.position.y = .86; lamp.add(bulb);
  const filM = mat(0x553322, { emissive: 0xffb347, emissiveIntensity: 0 });
  const fil = new THREE.Mesh(new THREE.TorusGeometry(.09, .012, 6, 20, Math.PI), filM); fil.position.y = .86; lamp.add(fil);
  const light = new THREE.PointLight(0xffd59a, 0, 14, 1.6); light.position.set(.95, Y + .9, .15); g.add(light);

  // inner wires through the base
  const wm = 0xb8322a;
  cable(g, [V(-.75, Y + .2, .3), V(-.4, Y + .03, .5), V(.6, Y + .03, .6), V(.95, Y + .05, .4)], wm, .025);
  cable(g, [V(-.95, Y + .2, .3), V(-1.3, Y + .03, .9), V(-1.8, Y + .03, 1.2), V(-2.1, Y - .02, 1.3)], 0x1e1e1e, .025);
  cable(g, [V(.95, Y + .05, -.1), V(1.4, Y + .03, -.6), V(1.2, Y + .03, -1.3), V(-1.2, Y + .03, -1.1), V(-2.1, Y - .02, 1.35)], wm, .025);

  // power supply («مصدر الكهرباء») + switch («القاطعة»)
  const bat = makeBattery(); named(bat, 'مصدر الكهرباء'); bat.position.set(-5.6, 0, -.8); bat.rotation.y = .5; g.add(bat);
  const sw = makeSwitch(); sw.position.set(-4.7, 0, 2.6); sw.rotation.y = .35; g.add(sw);
  sw.traverse(o => { if (o.material && o.material.visible === false) named(o, 'القاطعة'); });
  g.updateMatrixWorld(true);
  const bp = bat.localToWorld(bat.userData.terminals.p.clone()), bn = bat.localToWorld(bat.userData.terminals.n.clone());
  const sa = sw.localToWorld(sw.userData.terminals.a.clone()), sb = sw.localToWorld(sw.userData.terminals.b.clone());
  const wn = 'أسلاك توصيل كهربائية';
  named(cable(g, [bp, V(bp.x + .4, bp.y + .5, bp.z + .3), V(-3.2, .45, .6), V(-2.6, .35, 1.1), V(-2.35, .38, 1.3)], wm), wn);
  named(cable(g, [bn, V(bn.x + .5, bn.y + .4, bn.z + .6), V(-5.4, .2, 1.9), V(sa.x - .3, sa.y + .3, sa.z - .3), sa]), wn);
  named(cable(g, [sb, V(sb.x + .4, sb.y + .3, sb.z), V(-3, .3, 1.9), V(-2.4, .38, 1.55)]), wn);
  g.traverse(o => { if (o.userData?.name === 'سلك توصيل') o.userData.name = wn; });

  // air pump («مُخلّية هواء») with gauge and hose
  const pump = named(new THREE.Group(), 'مُخلّية هواء (مفرغة هواء)'); pump.position.set(5.2, 0, -.4); g.add(pump);
  const pbody = new THREE.Mesh(new RoundedBoxGeometry(2.1, 1.6, 1.6, 4, .18), mat(0xb49a7e, { roughness: .55 })); pbody.position.y = .8; pump.add(pbody);
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, .9, 28), mat(0x3a4046, { metalness: .5, roughness: .4 })); motor.rotation.x = Math.PI / 2; motor.position.set(-.3, .7, .95); pump.add(motor);
  const fly = new THREE.Group(); fly.position.set(-.3, .7, 1.42); pump.add(fly);
  const flyD = new THREE.Mesh(new THREE.CylinderGeometry(.38, .38, .06, 28), steel); flyD.rotation.x = Math.PI / 2; fly.add(flyD);
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(.7, .08, .08), mat(0x2b2f33)); spoke.position.z = .05; fly.add(spoke);
  const gStem = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .3, 12), brass); gStem.position.set(.2, 1.75, 0); pump.add(gStem);
  const gauge = named(makeDial(.45, { red: false }), 'مقياس ضغط الهواء'); gauge.position.set(.2, 2.35, .06); pump.add(gauge);
  const gBack = new THREE.Mesh(new THREE.CylinderGeometry(.48, .48, .14, 32), mat(0x3a4046, { metalness: .5 })); gBack.rotation.x = Math.PI / 2; gBack.position.set(.2, 2.35, -.04); pump.add(gBack);
  const hose = named(cable(g, [V(2.45, .42, -.2), V(3.2, .3, -.3), V(3.7, .5, -.4), V(4.15, .8, -.4)], 0x2a2a2a, .11), 'أنبوب يصل المخلّية بالقاعدة');
  hose.castShadow = true;

  // sound level meter (not in the book; shows how much of the bell's sound reaches us)
  const meter = named(new THREE.Group(), 'مقياس شدّة الصوت'); meter.position.set(3.4, 0, 3.4); meter.rotation.y = -.5; g.add(meter);
  const mb = new THREE.Mesh(new RoundedBoxGeometry(1.4, 1.7, .6, 4, .14), mat(0x2f3a40, { roughness: .5 })); mb.position.y = .85; meter.add(mb);
  const md = makeDial(.5, { red: true, bg: '#f5f6f4' }); md.position.set(0, 1.0, .31); meter.add(md);
  const mic = new THREE.Mesh(new THREE.SphereGeometry(.16, 16, 12), mat(0x1b1b1b, { roughness: .8 })); mic.position.set(0, 1.85, 0); meter.add(mic);
  const micS = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .2, 10), steel); micS.position.set(0, 1.7, 0); meter.add(micS);

  // air molecules (dots), inside and outside the jar
  const NI = 520, NO = 520, BELL = V(-.85, Y + 1.55, -.45);
  const dotM = mat(0x56636c, { roughness: .6 });
  const inside = named(new THREE.InstancedMesh(new THREE.SphereGeometry(.035, 6, 4), dotM, NI), 'جزيئات الهواء'); g.add(inside);
  const outside = named(new THREE.InstancedMesh(new THREE.SphereGeometry(.035, 6, 4), dotM, NO), 'جزيئات الهواء'); g.add(outside);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pin = [], pout = [];
  for (let i = 0; i < NI; i++) { let p; do { p = V(rnd(-2, 2), rnd(Y + .15, Y + HJ + .9), rnd(-2, 2)); } while (Math.hypot(p.x, p.z) > 1.95 || (p.y > Y + HJ && Math.hypot(p.x, p.z) > 1.95 * Math.cos(Math.asin(clamp((p.y - Y - HJ) / (RJ * .55), 0, 1))))); pin.push({ p, ph: Math.random() * 6.3, r: p.distanceTo(BELL), d: p.clone().sub(BELL).normalize() }); }
  for (let i = 0; i < NO; i++) { const a = rnd(-1.3, .35), r = rnd(2.45, 4.2); const p = V(r * Math.sin(a + .9), rnd(.6, 3.6), r * Math.cos(a + .9)); pout.push({ p, ph: Math.random() * 6.3, r: p.distanceTo(BELL), d: p.clone().sub(BELL).normalize() }); }
  shadows(g);

  const M4 = new THREE.Matrix4(), P = V();
  let pumping = false, refill = false, repT = 0, hamPh = 0, lastSide = 0, glow = 0, level = 0, audio = null;
  ctx.onDispose(() => { audio?.close(); audio = null; });
  const air = () => clamp(st.air / 100, 0, 1);
  const paintUI = () => sideUI($$ => {
    $$('#side .sw button[data-a="fire"]').forEach(b => { b.style.display = 'none'; });
    $$('#side .sw button[data-a="pump"], #side .sw button[data-a="refill"]').forEach(b => { b.style.display = ''; });
    const r = $$('#r_air')[0]; if (r && r.closest) r.closest('.ctl').style.display = '';
    const pw = $$('#power')[0]; if (pw) pw.style.display = '';
  });
  let uiT = 0;
  return {
    floor: 0, cam: [1.6, 6.2, 13.8], target: [.2, 1.7, 0],
    pump() { pumping = true; refill = false; },
    refill() { refill = true; pumping = false; },
    fire() { /* race only */ },
    readout() {
      let note;
      if (!st.on) note = 'أغلق الدارة الكهربائية: اضغط على القاطعة.';
      else if (air() > .97) note = 'أرى ضوء المصباح وأسمع صوت الجرس. ابدأ بتفريغ الهواء من الناقوس تدريجيّاً.';
      else if (air() > .01) note = 'ينخفض صوت الجرس تدريجيّاً، ويستمرّ ضوء المصباح.';
      else note = 'لم أعُد قادراً على سماع صوت الجرس على الرغم من أنّ مطرقة الجرس تعمل، وما زال ضوء المصباح يصل إلينا. تحتاج الأمواج الصوتية لوسط مادي تنتشر من خلاله، أمّا الأمواج الضوئية فلا تحتاج لوسط مادي تنتشر فيه.';
      return { cap: 'شدّة صوت الجرس التي تصل إلينا', value: Math.round(level * 100), unit: '%', formula: '', note, meter: level };
    },
    probe: () => ({ pos: P.set(1, Y + 4.4, 0), show: pumping && st.air > 0, text: `${LRI}${Math.round(st.air)} %${PDI} هواء` }),
    update(dt, time) {
      uiT -= dt; if (uiT <= 0) { uiT = .6; paintUI(); }
      stepSwitch(sw, st.on, dt);
      // pump: the remaining air decreases exponentially; refill through the valve
      if (pumping) { st.air *= Math.exp(-dt / 3.2); if (st.air < .4) { st.air = 0; pumping = false; } }
      if (refill) { st.air = Math.min(100, st.air + dt * 45); if (st.air >= 100) refill = false; }
      if (pumping || refill) { repT -= dt; if (repT <= 0) { repT = .12; st.air = Math.round(st.air * 10) / 10; ctx.repaint?.(); } }
      fly.rotation.z -= (pumping ? 14 : 0) * dt;
      pbody.position.x = pumping ? Math.sin(time * 90) * .006 : 0;
      gauge.userData.set(air());

      // bell: hammer strikes at HAMMER_HZ while the circuit is closed (it keeps working in the vacuum)
      const on = !!st.on;
      if (on) hamPh += dt * HAMMER_HZ;
      const s = Math.sin(hamPh * Math.PI * 2);
      hamPiv.rotation.x = on ? -.16 - .16 * s : 0;
      const side = s > .9 ? 1 : 0;
      const struck = on && side === 1 && lastSide === 0; lastSide = side;
      // light
      glow += ((on ? 1 : 0) - glow) * Math.min(1, dt * 12);
      filM.emissiveIntensity = glow * 3; glassM.emissiveIntensity = glow * .35; light.intensity = glow * 7;
      // what reaches us: proportional to the air left in the jar
      const target = on ? air() : 0;
      level += (target - level) * Math.min(1, dt * 6);
      md.userData.set(level * (.85 + (on ? .05 * Math.abs(s) : 0)));
      // audio
      if (st.snd && !audio) { audio = makeAudio(); audio?.ac.resume?.(); }
      if (audio) { audio.level(st.snd ? .14 * level : 0); if (struck && st.snd && level > .005) audio.strike(); }

      // molecules: inside count follows the air left; radial vibration from the bell
      const ni = Math.round(NI * air()); inside.count = ni;
      const w = 2 * Math.PI * 2.2, k = 2 * Math.PI / 1.1, ai = on ? .07 : 0, ao = on ? .07 * level : 0;
      for (let i = 0; i < ni; i++) { const q = pin[i]; const d = ai * Math.sin(w * time - k * q.r); P.copy(q.p).addScaledVector(q.d, d); P.y += Math.sin(time * 1.3 + q.ph) * .02; M4.makeTranslation(P.x, P.y, P.z); inside.setMatrixAt(i, M4); }
      for (let i = 0; i < NO; i++) { const q = pout[i]; const d = ao * Math.sin(w * time - k * q.r); P.copy(q.p).addScaledVector(q.d, d); P.y += Math.sin(time * 1.3 + q.ph) * .02; M4.makeTranslation(P.x, P.y, P.z); outside.setMatrixAt(i, M4); }
      inside.instanceMatrix.needsUpdate = true; outside.instanceMatrix.needsUpdate = true;
    },
  };
}

/* ======================= speed of sound in media (p98) ======================= */
function buildRace(g, st, ctx) {
  const N = MEDIA.length, X0 = -5, X1 = 5, dz = 1.25, z0 = -(N - 1) * dz / 2, YL = .7;
  const lanes = [];
  const src = named(new THREE.Mesh(new RoundedBoxGeometry(.3, 1.2, N * dz + .4, 3, .08), mat(0x50595f, { metalness: .6, roughness: .35 })), 'منبع الصوت'); src.position.set(X0 - .3, YL, 0); g.add(src);
  const hamPiv = named(new THREE.Group(), 'منبع الصوت'); hamPiv.position.set(X0 - 1.6, YL - .55, 0); g.add(hamPiv);
  const hh = new THREE.Mesh(new RoundedBoxGeometry(.45, .45, N * dz * .6, 3, .1), mat(0x6e4a30, { roughness: .7 })); hh.position.set(0, 1.35, 0); hamPiv.add(hh);
  const ha = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 1.35, 12), mat(0x9aa2a8, { metalness: .8, roughness: .3 })); ha.position.y = .67; hamPiv.add(ha);
  const fin = named(new THREE.Mesh(new RoundedBoxGeometry(.12, 1.1, N * dz + .4, 3, .04), mat(0xD4B896, { roughness: .6 })), 'خط الوصول'); fin.position.set(X1 + .25, YL, 0); g.add(fin);
  const ring = new THREE.TorusGeometry(.3, .07, 10, 32);
  MEDIA.forEach((m, i) => {
    const z = z0 + i * dz, G = named(new THREE.Group(), m.n); G.position.z = z; g.add(G);
    let body;
    if (m.kind === 'solid') body = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, X1 - X0, 24), m.k === 'copper' ? copperMat() : mat(m.col, { metalness: .9, roughness: .28 }));
    else {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(.26, .26, X1 - X0, 28, 1, true), new THREE.MeshPhysicalMaterial({ color: 0xe6f2f4, roughness: .05, transparent: true, opacity: .22, depthWrite: false, side: THREE.DoubleSide }));
      tube.rotation.z = Math.PI / 2; tube.position.set(0, YL, 0); G.add(tube);
      body = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, X1 - X0, 24), m.kind === 'liquid' ? mat(m.col, { roughness: .15, transparent: true, opacity: .75 }) : basic(m.col, { opacity: m.k === 'he' ? .35 : .18 }));
    }
    body.rotation.z = Math.PI / 2; body.position.set(0, YL, 0); G.add(body);
    [X0, X1].forEach(x => { const c = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .08, 24), mat(0x3a4046, { metalness: .5 })); c.rotation.z = Math.PI / 2; c.position.set(x, YL, 0); G.add(c); });
    const legs = new THREE.Mesh(new RoundedBoxGeometry(X1 - X0 - .4, .1, .5, 2, .04), mat(0x8a6446, { roughness: .8 })); legs.position.set(0, .05, 0); G.add(legs);
    [-3.5, 0, 3.5].forEach(x => { const s = new THREE.Mesh(new THREE.BoxGeometry(.08, YL - .2, .08), mat(0x5a3d2a)); s.position.set(x, (YL - .2) / 2 + .1, 0); G.add(s); });
    const hit = new THREE.Mesh(new THREE.BoxGeometry(X1 - X0, .9, dz * .9), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(0, YL, 0); named(hit, m.n); G.add(hit);
    const pulse = named(new THREE.Mesh(ring, mat(0xB8976A, { roughness: .4, metalness: .3 })), 'نبضة صوتية'); pulse.rotation.y = Math.PI / 2; pulse.position.set(X0, YL, 0); pulse.visible = false; G.add(pulse);
    const lbl = pill(m.n, { w: 320, scale: .72 }); lbl.position.set(X0 - 2.9, YL + .05, 0); G.add(lbl);
    const vl = pill(`${m.v} m.s⁻¹`, { w: 384, size: 44, scale: .66, bg: 'rgba(245,246,244,.92)', color: '#14231E' }); vl.position.set(X0 - 2.9, YL - .42, 0); G.add(vl);
    const place = textSprite('', { size: 64, bg: '#0F4A3C' }); place.scale.setScalar(.5); place.position.set(X1 + .9, YL, 0); place.visible = false; G.add(place);
    lanes.push({ m, G, pulse, lbl, place, hit, t: 0, done: false });
  });
  shadows(g);
  let running = false, clock = 0, order = 0, finished = false, hamT = 0, uiT = 0;
  const paintSel = () => lanes.forEach((L, i) => L.lbl.setText(L.m.n, i === st.sel ? 'rgba(212,184,150,.97)' : 'rgba(10,53,43,.9)', i === st.sel ? '#0A352B' : '#F5F6F4'));
  paintSel();
  const placeTex = (L, n) => { const s = textSprite(String(n), { size: 64, bg: '#0F4A3C' }); L.place.material.map?.dispose(); L.place.material.dispose(); L.place.material = s.material; L.place.visible = true; };
  const paintUI = () => sideUI($$ => {
    $$('#side .sw button[data-a="fire"]').forEach(b => { b.style.display = ''; });
    $$('#side .sw button[data-a="pump"], #side .sw button[data-a="refill"]').forEach(b => { b.style.display = 'none'; });
    const r = $$('#r_air')[0]; if (r && r.closest) r.closest('.ctl').style.display = 'none';
    const pw = $$('#power')[0]; if (pw) pw.style.display = 'none';
  });
  return {
    floor: 0, cam: [-1.2, 8.4, 12.4], target: [-.8, .6, 0],
    pump() { /* bell jar only */ }, refill() { /* bell jar only */ },
    fire() {
      running = true; clock = 0; order = 0; finished = false; hamT = .35;
      lanes.forEach(L => { L.done = false; L.pulse.visible = true; L.pulse.position.x = X0; L.place.visible = false; });
    },
    onTap(hit) { let o = hit.object; while (o && !lanes.some(L => L.G === o)) o = o.parent; const i = lanes.findIndex(L => L.G === o); if (i < 0) return false; st.sel = i; paintSel(); return true; },
    readout() {
      const m = MEDIA[clamp(st.sel | 0, 0, N - 1)];
      let note;
      if (finished) note = 'تتوقّف سرعة انتشار الأمواج الصوتية على نوع الوسط المنتشرة فيه: سرعتها في الأوساط الصلبة أكبر منها في الأوساط السائلة، وفي الأوساط السائلة أكبر منها في الأوساط الغازية.';
      else if (running) note = 'الحركة مبطّأة كثيراً لتتمكّن من رؤيتها. راقب في أيّ وسط يصل الصوت أولاً.';
      else note = 'اضغط «أطلق نبضة صوتية في الأوساط كلّها» وراقب في أيّ وسط يصل الصوت أولاً. انقر على أيّ وسط لتقرأ سرعة انتشار الصوت فيه.';
      return { cap: `سرعة انتشار الصوت في ${m.n}`, value: m.v, unit: 'm.s⁻¹', formula: '', note, meter: m.v / 6000 };
    },
    update(dt) {
      uiT -= dt; if (uiT <= 0) { uiT = .6; paintUI(); }
      hamT = Math.max(0, hamT - dt); hamPiv.rotation.z = hamT > 0 ? -.5 * Math.sin(hamT / .35 * Math.PI) : 0;
      if (!running) return;
      clock += dt * SLOW;
      lanes.forEach(L => {
        if (L.done) return;
        const x = L.m.v * clock / DIST;
        if (x >= 1) { L.done = true; L.pulse.position.x = X1; L.pulse.visible = false; placeTex(L, ++order); }
        else L.pulse.position.x = X0 + (X1 - X0) * x;
      });
      if (lanes.every(L => L.done)) { running = false; finished = true; }
    },
  };
}

export default LAB;
