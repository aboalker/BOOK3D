import { THREE, RoundedBoxGeometry, COL, UP, V, mat, wrapPi, clamp, named, shadows, textSprite, makeArrow } from '../core.js';

/*
 * «شرطا توازن جسم صلب» (pp 55-57), «أنواع توازن الجسم الصلب» (p58) and the problems of «أختبر نفسي» (pp 60-61).
 * One scene per book figure, chosen by st.scene (set through the variants, so each page opens its own figure):
 *   book    p55 «نشاط»: a book on a table, R⃗ = W⃗ (translational equilibrium)
 *   disc    p55 «نشاط»: a disc on the axis Δ with F⃗1 (arm d1) and F⃗2 (arm d2) (rotational equilibrium)
 *   rope    p56 «تطبيق محلول»: tug of war, F = F′ + F″
 *   weights p57 «تطبيق محلول»: a homogeneous disc with three hanging weights at a, b, c; Γ = Γ1 + Γ2 + Γ3
 *   kinds   p58 «أجرّب وأستنتج»: the perforated ruler on a horizontal axis: stable / unstable / neutral, simulated torque of W⃗
 *   seesaw  p60 problem 1: «أرجوحة التوازن», g = 10 m.s⁻²
 *   bar     p61 problem 2: the bar AB (2 m) on Δ at its midpoint, F⃗1 at 30°, F⃗2 (reversible), F⃗3
 * Sign convention of the book (p57): a torque turning against the clock hands is positive. Torque unit as printed: m.N.
 */
const G = 10, DEG = 180 / Math.PI;
let S = null;

const VARIANTS = {
  book: { state: { scene: 'book', W: 1.5 }, caption: 'الكتاب ساكن على سطح الطاولة. غيّر شدّة ثقله، أو ارفعه ثم اتركه، وراقب القوّتين W⃗ و R⃗.' },
  disc: { state: { scene: 'disc', p1: 15, p2: 30, pd1: 20, pd2: 10 }, caption: 'قرص يمكنه أن يدور حول محور دوران (Δ) عمودي على مستويه ومارّ من مركزه. غيّر القوّتين أو ذراعيهما وراقب القرص.' },
  rope: { state: { scene: 'rope', r1: 130, r2: 160, r3: 155, r4: 135, r5: 160, r6: 150 }, caption: 'في لعبة شدّ الحبل يأخذ كلّ فريق بشدّ الحبل إلى جهته. غيّر شدّة قوّة أحد اللاعبين وراقب الحلقة.' },
  weights: { state: { scene: 'weights', w1: 45, w2: 50, w3: 100, wd1: 5, wd2: 2.5, wd3: 3.5 }, caption: 'قرص متجانس تؤثّر فيه ثلاث قوى في النقاط a وb وc. غيّر الأثقال أو أبعاد خيوطها عن المحور وراقب القرص.' },
  kinds: { state: { scene: 'kinds' }, caption: 'أعلّق المسطرة المثقّبة من أحد ثقوبها، ثم أزيحها قليلاً وأتركها. يمكنك سحب المسطرة بيدك.' },
  seesaw: { state: { scene: 'seesaw', m1: 20, s1: 1.5, m2: 15, s2: 2, m3: 30, s3: 1 }, caption: 'على أيّ بُعد يجب أن يجلس الطفل الثالث في الطرف الآخر من الأرجوحة بحيث يتحقّق التوازن؟' },
  bar: { state: { scene: 'bar', b1: 20, b2: 10, b3: 5, brev: false }, caption: 'ساق أفقيّة متجانسة AB قابلة للدوران حول محور Δ مارّ من منتصفها. اعكس جهة القوّة F⃗2 وراقب الساق.' },
};
const ORDER = ['book', 'disc', 'rope', 'weights', 'kinds', 'seesaw', 'bar'];
const NAMES = { book: 'الكتاب على الطاولة', disc: 'القرص والقوّتان', rope: 'لعبة شدّ الحبل', weights: 'القرص المتجانس والأثقال', kinds: 'أنواع التوازن', seesaw: 'أرجوحة التوازن', bar: 'الساق الأفقيّة AB' };
const nextOf = sc => ORDER[(ORDER.indexOf(sc) + 1) % ORDER.length];

const COND_LEAD = 'شرط التوازن الانسحابيّ: تنعدم محصّلة القوى الخارجيّة المؤثّرة فيه ΣF⃗ = 0⃗. شرط التوازن الدورانيّ: تنعدم محصّلة عزوم القوى الخارجيّة المؤثّرة فيه ΣΓ = 0.';
const TXT = {
  book: { title: 'شرط التوازن الانسحابيّ: الكتاب على الطاولة', lead: 'ما القوى التي يخضع لها الكتاب على سطح الطاولة؟ يبقى الكتاب متوازناً (ساكناً) لأنّ شدّة قوّة ردّ الفعل تساوي شدّة ثقل الكتاب.',
    ctl: [{ k: 'W', l: 'شدّة ثقل الكتاب W', min: .5, max: 5, step: .1, u: 'N' }], sw: [], act: [{ l: 'أرفع الكتاب ثم أتركه', fn: 'lift' }] },
  disc: { title: 'شرط التوازن الدورانيّ: القرص', lead: 'قرص يمكنه أن يدور حول محور دوران (Δ) ويخضع للقوّتين F⃗1 وF⃗2. يبقى القرص متوازناً عندما يساوي عزم القوّة F⃗1 عزم القوّة F⃗2، أي عندما تنعدم محصّلة عزوم القوى المؤثّرة فيه.',
    ctl: [{ k: 'p1', l: 'شدّة القوّة F1', min: 0, max: 40, step: 1, u: 'N' }, { k: 'pd1', l: 'ذراع القوّة d1', min: 4, max: 24, step: 1, u: 'cm' }, { k: 'p2', l: 'شدّة القوّة F2', min: 0, max: 60, step: 1, u: 'N' }, { k: 'pd2', l: 'ذراع القوّة d2', min: 4, max: 24, step: 1, u: 'cm' }],
    sw: [], act: [{ l: 'أعيد القرص إلى وضعه', fn: 'again' }] },
  rope: { title: 'تطبيق محلول: لعبة شدّ الحبل', lead: 'قوى الفريق الأول على حامل واحد وبجهة واحدة، وكذلك قوى الفريق الثاني. القوّتان F⃗′ وF⃗″ على حامل واحد وبجهتين متعاكستين، فتبقى الحلقة متوازنة إذا انعدمت محصّلة القوى الخارجيّة المؤثّرة فيها.',
    ctl: [['r1', 'زينة F1'], ['r2', 'صلاح F2'], ['r3', 'مازن F3'], ['r4', 'فيروز F4'], ['r5', 'سمير F5'], ['r6', 'مراد F6']].map(([k, l]) => ({ k, l, min: 0, max: 300, step: 5, u: 'N' })),
    sw: [], act: [{ l: 'أعيد الحلقة إلى المنتصف', fn: 'again' }] },
  weights: { title: 'تطبيق محلول: قرص متجانس وثلاث قوى', lead: 'قرص متجانس تؤثّر فيه ثلاث قوى F⃗1 وF⃗2 وF⃗3 في النقاط a وb وc. أحدّد طول ذراع كلّ قوّة، وأحسب عزمها، ثم أحسب العزم المحصّل للقوى المؤثّرة في القرص.',
    ctl: [{ k: 'w1', l: 'شدّة القوّة F1 في النقطة a', min: 0, max: 150, step: 5, u: 'N' }, { k: 'wd1', l: 'ذراع القوّة d1', min: 0, max: 5.5, step: .5, u: 'cm' },
      { k: 'w2', l: 'شدّة القوّة F2 في النقطة b', min: 0, max: 150, step: 5, u: 'N' }, { k: 'wd2', l: 'ذراع القوّة d2', min: 0, max: 5.5, step: .5, u: 'cm' },
      { k: 'w3', l: 'شدّة القوّة F3 في النقطة c', min: 0, max: 150, step: 5, u: 'N' }, { k: 'wd3', l: 'ذراع القوّة d3', min: 0, max: 5.5, step: .5, u: 'cm' }],
    sw: [], act: [{ l: 'أعيد القرص إلى وضعه', fn: 'again' }] },
  kinds: { title: 'أنواع توازن الجسم الصلب', lead: 'أعلّق المسطرة المثقّبة إلى محور دوران أفقيّ ثابت، وأحدّد موضع مركز الثقل C بالنسبة لنقطة التعليق O، ثم أزيحها قليلاً عن وضع توازنها وأتركها: التوازن المستقرّ، والتوازن القلق، والتوازن المطلق.',
    ctl: [], sw: [], act: [{ l: 'أعلّق المسطرة من طرفها العلويّ', fn: 'hangTop' }, { l: 'أدوّر المسطرة 180°', fn: 'turn180' }, { l: 'أعلّق المسطرة من مركز ثقلها', fn: 'hangC' }, { l: 'أزيح المسطرة قليلاً وأتركها', fn: 'nudge' }] },
  seesaw: { title: 'المسألة الأولى: أرجوحة التوازن', lead: 'يجلس طفلان في أحد طرفي أرجوحة التوازن، ويجلس طفل ثالث في الطرف الآخر. تتوازن الأرجوحة عندما تنعدم محصّلة عزوم القوى المؤثّرة فيها حول محور الدوران. تسارع الجاذبيّة الأرضيّة g = 10 m.s⁻².',
    ctl: [{ k: 'm1', l: 'كتلة الطفل الأول', min: 10, max: 50, step: 1, u: 'kg' }, { k: 's1', l: 'بُعده عن محور الدوران', min: .5, max: 2.4, step: .1, u: 'm' },
      { k: 'm2', l: 'كتلة الطفل الثاني', min: 10, max: 50, step: 1, u: 'kg' }, { k: 's2', l: 'بُعده عن محور الدوران', min: .5, max: 2.4, step: .1, u: 'm' },
      { k: 'm3', l: 'كتلة الطفل الثالث', min: 10, max: 50, step: 1, u: 'kg' }, { k: 's3', l: 'بُعده عن محور الدوران', min: .5, max: 2.4, step: .1, u: 'm' }],
    sw: [], act: [{ l: 'أعيد الأرجوحة أفقيّة ثم أتركها', fn: 'again' }] },
  bar: { title: 'المسألة الثانية: الساق الأفقيّة AB', lead: 'ساق أفقيّة متجانسة AB طولها 2 m قابلة للدوران حول محور Δ عموديّ على مستويها ومارّ من منتصفها، تخضع للقوى F⃗1 وF⃗2 وF⃗3. أحسب طول ذراع كلّ قوّة وعزمها ومحصّلة العزوم، ثم أعكس جهة القوّة F⃗2.',
    ctl: [{ k: 'b1', l: 'شدّة القوّة F1', min: 0, max: 40, step: 1, u: 'N' }, { k: 'b2', l: 'شدّة القوّة F2', min: 0, max: 40, step: 1, u: 'N' }, { k: 'b3', l: 'شدّة القوّة F3', min: 0, max: 20, step: 1, u: 'N' }],
    sw: [{ k: 'brev', on: 'أعيد جهة القوّة F⃗2', off: 'أعكس جهة القوّة F⃗2', flip: true }], act: [{ l: 'أعيد الساق إلى وضعها', fn: 'again' }] },
};
const cur = () => (S || { scene: 'kinds' }).scene;
const txt = () => TXT[cur()] || TXT.kinds;

/* ---------------- helpers ---------------- */
const num = (x, d = 3) => String(+(+x).toFixed(d));
const signed = (x, first) => { const v = num(Math.abs(x)); return x < 0 ? (first ? `−${v}` : ` − ${v}`) : (first ? v : ` + ${v}`); };
const sum = (arr) => arr.map((x, i) => signed(x, i === 0)).join('');
const tmpV = V();
/** vector symbol with an arrow over the letter, e.g. vlabel('F', '1'), vlabel('F', '′') */
function vlabel(L, sub = '', color = '#7a3a12') {
  const cv = document.createElement('canvas'); cv.width = 160; cv.height = 128; const c = cv.getContext('2d');
  c.fillStyle = 'rgba(255,250,240,.88)'; c.beginPath(); c.roundRect ? c.roundRect(14, 18, 132, 96, 26) : c.rect(14, 18, 132, 96); c.fill();
  c.fillStyle = color; c.strokeStyle = color; c.font = 'italic 700 64px "Times New Roman", serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const x = sub ? 66 : 80; c.fillText(L, x, 76);
  if (sub) { c.font = '700 36px "Times New Roman", serif'; c.fillText(sub, 108, 92); }
  c.lineWidth = 5; c.beginPath(); c.moveTo(x - 22, 34); c.lineTo(x + 22, 34); c.stroke();
  c.beginPath(); c.moveTo(x + 24, 34); c.lineTo(x + 12, 26); c.lineTo(x + 12, 42); c.closePath(); c.fill();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(.62, .5, 1); s.renderOrder = 5; return s;
}
const badge = (t, bg = '#2d2a6e', sc = .32) => { const s = textSprite(t, { size: 70, bg }); s.scale.setScalar(sc); return s; };
/** force arrow (COL.force) with its book label; set(origin, dx, dy, len) */
function force(g, name, L, sub, thick = 1) {
  const a = named(makeArrow(COL.force, thick), name); g.add(a);
  const lb = vlabel(L, sub); named(lb, name); g.add(lb);
  const d = V();
  return {
    a, lb,
    set(o, dx, dy, len, show = true) {
      a.visible = lb.visible = show && len > .02; if (!a.visible) return;
      d.set(dx, dy, 0).normalize(); a.position.copy(o); a.quaternion.setFromUnitVectors(UP, d); a.setLen(Math.max(.05, len - .28 * thick));
      lb.position.copy(o).addScaledVector(d, len + .32); lb.position.z += .2;
    },
  };
}
function dashed(g, name, color = 0xc0392b) {
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const l = named(new THREE.Line(geo, new THREE.LineDashedMaterial({ color, dashSize: .1, gapSize: .07 })), name); g.add(l);
  return { l, set(a, b, show = true) { l.visible = show; if (!show) return; const p = geo.attributes.position; p.setXYZ(0, a.x, a.y, a.z); p.setXYZ(1, b.x, b.y, b.z); p.needsUpdate = true; geo.computeBoundingSphere(); l.computeLineDistances(); } };
}
function dragger(ctx, { start, move, end }) {
  const ray = new THREE.Raycaster(); let on = false;
  const down = e => { ctx.raycast(e, ray); if (!start(ray, e)) return; on = true; e.stopPropagation(); ctx.controls.enabled = false; ctx.canvas.setPointerCapture?.(e.pointerId); ctx.consumeClick(); };
  const mv = e => { if (!on) return; ctx.raycast(e, ray); move(ray, e); };
  const up = () => { if (!on) return; on = false; ctx.controls.enabled = true; end(); };
  ctx.canvas.addEventListener('pointerdown', down, true); ctx.canvas.addEventListener('pointermove', mv); ctx.canvas.addEventListener('pointerup', up);
  ctx.onDispose(() => { ctx.canvas.removeEventListener('pointerdown', down, true); ctx.canvas.removeEventListener('pointermove', mv); ctx.canvas.removeEventListener('pointerup', up); });
  return { active: () => on };
}
/** a vertical stand with a horizontal pin along z at (x, y): «محور الدوران» */
function axisStand(g, x, y, name, pinName, zFront = .3) {
  const steel = mat(0x8d949b, { metalness: .75, roughness: .35 });
  const base = named(new THREE.Mesh(new RoundedBoxGeometry(2, .22, 1.3, 4, .08), mat(0x6c737a, { metalness: .5, roughness: .45 })), name); base.position.set(x, .11, -.6); g.add(base);
  const post = named(new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, y + .2, 18), steel), name); post.position.set(x, (y + .2) / 2 + .1, -.75); g.add(post);
  const arm = named(new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .5, 16), steel), name); arm.rotation.x = Math.PI / 2; arm.position.set(x, y, -.5); g.add(arm);
  const pin = named(new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, zFront + .25, 14), mat(0xc0c5ca, { metalness: .9, roughness: .25 })), pinName); pin.rotation.x = Math.PI / 2; pin.position.set(x, y, (zFront - .25) / 2); g.add(pin);
  const cap = named(new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .04, 18), pin.material), pinName); cap.rotation.x = Math.PI / 2; cap.position.set(x, y, zFront); g.add(cap);
}
/** simple rounded figure; pose 'stand' (leans back by lean) or 'sit' */
function person(color, h = 1.6, pose = 'stand') {
  const g = new THREE.Group(), skin = mat(0xe0b18e, { roughness: .6 }), cloth = mat(color, { roughness: .6 }), dark = mat(0x3a3f4a, { roughness: .7 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(h * .12, h * .26, 6, 14), cloth);
  const head = new THREE.Mesh(new THREE.SphereGeometry(h * .1, 18, 14), skin);
  if (pose === 'stand') {
    const legG = new THREE.CapsuleGeometry(h * .055, h * .38, 4, 10);
    [-1, 1].forEach(s => { const l = new THREE.Mesh(legG, dark); l.position.set(0, h * .25, s * h * .07); g.add(l); });
    torso.position.y = h * .63; head.position.y = h * .9;
    const upper = new THREE.Group(); upper.add(torso, head); g.add(upper);
    const armG = new THREE.CapsuleGeometry(h * .04, h * .3, 4, 10);
    [-1, 1].forEach(s => { const a = new THREE.Mesh(armG, cloth); a.rotation.z = Math.PI / 2; a.position.set(h * .18, h * .66, s * h * .12); g.add(a); });
    g.userData.hands = h * .36;
  } else {
    torso.position.y = h * .32; head.position.y = h * .6; g.add(torso, head);
    const legG = new THREE.CapsuleGeometry(h * .055, h * .26, 4, 10);
    [-1, 1].forEach(s => { const l = new THREE.Mesh(legG, dark); l.rotation.z = Math.PI / 2; l.position.set(h * .2, h * .1, s * h * .08); g.add(l); });
    const armG = new THREE.CapsuleGeometry(h * .035, h * .2, 4, 10);
    [-1, 1].forEach(s => { const a = new THREE.Mesh(armG, cloth); a.rotation.z = 1.1; a.position.set(h * .14, h * .34, s * h * .15); g.add(a); });
  }
  return g;
}
const rotDir = v => v > 0 ? 'بعكس جهة دوران عقارب الساعة' : 'بجهة دوران عقارب الساعة';

/* ======================= book on the table (p55) ======================= */
function sceneBook(g, st) {
  const wood = mat(0xc07a3e, { roughness: .7 }), woodD = mat(0x8e5427, { roughness: .75 });
  const TOP = 2.2;
  const top = named(new THREE.Mesh(new RoundedBoxGeometry(4.4, .18, 2.6, 4, .06), wood), 'الطاولة'); top.position.y = TOP - .09; g.add(top);
  const apron = named(new THREE.Mesh(new RoundedBoxGeometry(4, .3, 2.2, 3, .04), woodD), 'الطاولة'); apron.position.y = TOP - .32; g.add(apron);
  [[-1.9, -1.1], [1.9, -1.1], [-1.9, 1.1], [1.9, 1.1]].forEach(([x, z]) => { const l = named(new THREE.Mesh(new RoundedBoxGeometry(.2, TOP - .18, .2, 3, .04), woodD), 'الطاولة'); l.position.set(x, (TOP - .18) / 2, z); g.add(l); });
  const book = named(new THREE.Group(), 'الكتاب'); g.add(book);
  const cover = new THREE.Mesh(new RoundedBoxGeometry(1.2, .26, .85, 3, .03), mat(0x1f6fb5, { roughness: .45 })); cover.position.y = .13; book.add(cover);
  const pages = new THREE.Mesh(new THREE.BoxGeometry(1.12, .2, .8), mat(0xf3efe4, { roughness: .9 })); pages.position.set(.05, .13, 0); book.add(pages);
  const W = force(g, 'ثقل الكتاب W⃗', 'W'), R = force(g, 'قوّة ردّ فعل الطاولة R⃗', 'R');
  let h = 0, vy = 0;
  return {
    cam: [3.4, 4.6, 8.2], target: [0, 2.2, 0],
    lift() { h = 1.1; vy = 0; },
    update(dt) {
      if (h > 0 || vy !== 0) { vy -= 6 * dt; h += vy * dt; if (h <= 0) { h = 0; vy = Math.abs(vy) > .6 ? -vy * .25 : 0; } }
      book.position.set(0, TOP + h, 0);
      const len = .35 + .3 * st.W;
      R.set(V(0, TOP + h + .28, 0), 0, 1, len, h === 0);
      W.set(V(.0, TOP - .5, 0), 0, -1, len);
    },
    readout() {
      const R0 = h === 0 ? st.W : 0;
      return { cap: 'شدّة قوّة ردّ فعل الطاولة R', value: R0, unit: 'N', formula: h === 0 ? `R = W = ${num(st.W)}` : 'R',
        note: h === 0 ? 'يبقى الكتاب على سطح الطاولة متوازناً (ساكناً) لأنّ شدّة قوّة ردّ الفعل تساوي شدّة ثقل الكتاب، أي أنّ محصّلة القوى المؤثّرة في الكتاب معدومة: ΣF⃗ = R⃗ + W⃗ = 0⃗.'
          : 'لا تؤثّر الطاولة في الكتاب وهو في الهواء، فمحصّلة القوى المؤثّرة فيه تساوي W⃗ وليست معدومة: لا يتوازن الكتاب فيسقط.' };
    },
  };
}

/* ======================= bodies on the axis Δ with forces (p55 disc, p57 weights, p61 bar) ======================= */
/*
 * forces: [{ F() N, p: [x, y] body coords in m, dir(): [dx, dy] body (type 'body') | type 'weight' (always downwards) }]
 * The body turns about Δ: θ'' = ΣΓ / I − c θ'. Body-fixed forces turn with the body (their torque stays the same);
 * weights hang from their points (their arms change with θ). R⃗ of the axis is −ΣF⃗ so that ΣF⃗ = 0⃗.
 */
function rigid(g, st, cfg) {
  const { C, scale, forces, I, sig, damp = 2 } = cfg;
  let th = 0, w = 0;
  const R = force(g, 'قوّة ردّ فعل المحور R⃗', 'R');
  const toW = (x, y, out) => { const c = Math.cos(th), s = Math.sin(th); return out.set(C.x + (x * c - y * s) * scale, C.y + (x * s + y * c) * scale, C.z); };
  const fdir = (f, out) => { if (f.type === 'weight') return out.set(0, -1); const [dx, dy] = f.dir(); const c = Math.cos(th), s = Math.sin(th); return out.set(dx * c - dy * s, dx * s + dy * c); };
  const d2 = new THREE.Vector2();
  /** torque of one force in N·cm (cm keeps the book's numbers exact in floating point) */
  const gam = f => { const [x, y] = f.p(); const c = Math.cos(th), s = Math.sin(th); const rx = (x * c - y * s) * 100, ry = (x * s + y * c) * 100; fdir(f, d2); return (rx * d2.y - ry * d2.x) * f.F(); };
  const arm = f => { const [x, y] = f.p(); const c = Math.cos(th), s = Math.sin(th); fdir(f, d2); return Math.abs((x * c - y * s) * d2.y - (x * s + y * c) * d2.x); };
  let last = '';
  const api = {
    get th() { return th; },
    toW, fdir, gam, arm,
    total: () => forces.reduce((a, f) => a + gam(f), 0) / 100,
    reset() { th = 0; w = 0; },
    update(dt) {
      const k = sig(); if (k !== last) { last = k; th = 0; w = 0; }
      const tot = forces.reduce((a, f) => a + gam(f), 0) / 100;
      if (!(Math.abs(tot) < 5e-4 && w === 0)) {
        const n = 4, h = dt / n;
        for (let i = 0; i < n; i++) { const t = forces.reduce((a, f) => a + gam(f), 0) / 100; w += (t / I() - damp * w) * h; w = clamp(w, -7, 7); th += w * h; }
        if (Math.abs(w) < 2e-3 && Math.abs(forces.reduce((a, f) => a + gam(f), 0)) < .05) w = 0;
      }
      // R⃗ of the axis
      let sx = 0, sy = 0; forces.forEach(f => { fdir(f, d2); sx += d2.x * f.F(); sy += d2.y * f.F(); });
      const Rm = Math.hypot(sx, sy); R.set(tmpV.set(C.x, C.y, C.z + .35), -sx, -sy, cfg.flen(Rm), Rm > 1e-6);
    },
    R,
  };
  return api;
}
function rotNote(tot, body, th) {
  if (Math.abs(tot) < 5e-4) return `محصّلة عزوم القوى المؤثّرة في ${body} معدومة، فيبقى ساكناً (متوازناً): شرط التوازن الدورانيّ محقّق. ويؤثّر المحور Δ بقوّة R⃗ تنعدم معها محصّلة القوى الخارجيّة: شرط التوازن الانسحابيّ محقّق.`;
  return `محصّلة عزوم القوى غير معدومة، فيدور ${body} ${rotDir(tot)}: شرط التوازن الدورانيّ غير محقّق.`;
}

function sceneDisc(g, st, ctx) {
  const C = V(0, 3.3, .1), SC = 10;   // 1 scene unit = 10 cm
  axisStand(g, 0, C.y, 'حامل القرص', 'محور الدوران (Δ)', .45);
  const discG = named(new THREE.Group(), 'القرص'); discG.position.copy(C); g.add(discG);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, .12, 72), mat(0xf6bf1c, { roughness: .5 })); disc.rotation.x = Math.PI / 2; discG.add(disc);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.6, .03, 8, 96), mat(0xfff3cf)); discG.add(rim);
  const delta = badge('Δ', '#2d2a6e', .3); delta.position.set(-.3, .3, .5); named(delta, 'محور الدوران (Δ)'); discG.add(delta);
  const f1 = { F: () => st.p1, p: () => [st.pd1 / 100 * Math.SQRT1_2, st.pd1 / 100 * Math.SQRT1_2], dir: () => [Math.SQRT1_2, -Math.SQRT1_2] };
  const f2 = { F: () => st.p2, p: () => [-st.pd2 / 100, 0], dir: () => [0, -1] };
  const body = rigid(g, st, { C, scale: 1 / SC * 100, forces: [f1, f2], I: () => .6, sig: () => [st.p1, st.p2, st.pd1, st.pd2].join(), flen: F => .3 + F * .035, damp: 1.6 });
  const A1 = force(g, 'القوّة F⃗1', 'F', '1'), A2 = force(g, 'القوّة F⃗2', 'F', '2');
  const D1 = dashed(g, 'ذراع القوّة d1', 0x1d1d1f), D2 = dashed(g, 'ذراع القوّة d2', 0x1d1d1f);
  const l1 = badge('d1', '#3b3b3b', .3), l2 = badge('d2', '#3b3b3b', .3); g.add(l1, l2); named(l1, 'ذراع القوّة d1'); named(l2, 'ذراع القوّة d2');
  const p = V(), q = V(), dd = new THREE.Vector2(), O = V(C.x, C.y, C.z + .1);
  shadows(g);
  return {
    cam: [2.2, 4.4, 9.6], target: [0, 3, 0],
    again() { body.reset(); },
    update(dt) {
      body.update(dt); discG.rotation.z = body.th;
      [[f1, A1, D1, l1], [f2, A2, D2, l2]].forEach(([f, A, D, L]) => {
        const [x, y] = f.p(); body.toW(x, y, p); p.z = C.z + .12; body.fdir(f, dd);
        A.set(p, dd.x, dd.y, .3 + f.F() * .035, f.F() > 0);
        D.set(O, q.copy(p).setZ(O.z));
        L.position.copy(O).lerp(p, .5); L.position.z += .3; L.position.y += .2;
      });
    },
    readout() {
      const g1 = body.gam(f1) / 100, g2 = body.gam(f2) / 100, tot = Math.abs(g1 + g2) < 5e-4 ? 0 : g1 + g2;
      return { cap: 'محصّلة عزوم القوى حول محور الدوران (Δ)', value: tot, unit: 'm.N', formula: `Γ = Γ1 + Γ2 = ${sum([g1, g2])}`,
        note: tot === 0 ? 'يبقى القرص متوازناً لأنّ عزم القوّة F⃗1 يساوي عزم القوّة F⃗2 (بجهتين متعاكستين)، أي أنّ محصّلة عزوم القوى المؤثّرة في القرص معدومة.' : rotNote(tot, 'القرص', body.th) };
    },
  };
}

function sceneWeights(g, st) {
  const SC = 2, C = V(0, 5.4, .1), RD = 3;   // 1 scene unit = 2 cm, disc radius 6 cm
  axisStand(g, 0, C.y, 'حامل القرص', 'محور الدوران', .45);
  const discG = named(new THREE.Group(), 'قرص متجانس'); discG.position.copy(C); g.add(discG);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(RD, RD, .14, 72), mat(0x8fd16a, { roughness: .5 })); disc.rotation.x = Math.PI / 2; discG.add(disc);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(.07, 12, 10), mat(0x1d1d1f)); dot.position.z = .1; discG.add(dot);
  // graduated ruler below the disc (0-20 cm), as in the figure
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 96; const c = cv.getContext('2d');
  c.fillStyle = '#e8492f'; c.fillRect(0, 0, 1024, 96); c.fillStyle = '#fff5e8'; c.font = '700 22px sans-serif'; c.textAlign = 'center';
  for (let i = 0; i <= 200; i++) { const x = 12 + i * 1000 / 200; c.fillRect(x, 0, 2, i % 10 === 0 ? 30 : i % 5 === 0 ? 22 : 13); if (i % 10 === 0) c.fillText(String(i / 10), x, 54); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const rm = mat(0xe8492f, { roughness: .5 });
  const ruler = named(new THREE.Mesh(new THREE.BoxGeometry(10.24, .9, .06), [rm, rm, rm, rm, new THREE.MeshStandardMaterial({ map: tex, roughness: .5 }), rm]), 'مسطرة مدرّجة'); ruler.position.set(0, C.y - RD - .9, .5); g.add(ruler);
  const rs = named(new THREE.Mesh(new THREE.BoxGeometry(.12, C.y - RD - .9, .12), mat(0x8d949b, { metalness: .7, roughness: .35 })), 'مسطرة مدرّجة'); rs.position.set(5.3, (C.y - RD - .9) / 2, .5); g.add(rs);
  const H = { a: 1.3, b: 2.45, c: 2.2 };
  const ys = (d, h) => Math.min(h, Math.sqrt(Math.max(0, (RD - .25) ** 2 - (d / SC) ** 2)));
  const fs = [
    { k: 'a', F: () => st.w1, sx: 1, d: () => st.wd1, type: 'weight' },
    { k: 'b', F: () => st.w2, sx: 1, d: () => st.wd2, type: 'weight' },
    { k: 'c', F: () => st.w3, sx: -1, d: () => st.wd3, type: 'weight' },
  ];
  fs.forEach(f => { f.p = () => [f.sx * f.d() / 100, ys(f.d(), H[f.k]) * SC / 100]; });
  const body = rigid(g, st, { C, scale: 100 / SC, forces: fs, I: () => .002 + fs.reduce((a, f) => a + f.F() / G * .0036, 0), sig: () => [st.w1, st.w2, st.w3, st.wd1, st.wd2, st.wd3].join(), flen: F => .4 + F * .01, damp: 4 });
  const weightM = mat(0x8a9097, { metalness: .55, roughness: .35 }), threadM = mat(0x2a2a2a, { roughness: .8 });
  const tGeo = new THREE.CylinderGeometry(.015, .015, 1, 6);
  fs.forEach((f, i) => {
    f.thread = named(new THREE.Mesh(tGeo, threadM), 'خيط'); g.add(f.thread);
    f.wt = named(new THREE.Group(), `ثقل شدّته F${i + 1}`); g.add(f.wt);
    const body_ = new THREE.Mesh(new THREE.CapsuleGeometry(.36, .5, 6, 18), weightM); body_.scale.set(1, 1, .8); f.wt.add(body_);
    const hook = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, .22, 12), mat(0x2a2a2a)); hook.position.y = .52; f.wt.add(hook);
    f.tag = textSprite('', { size: 34, color: '#1d1d1f', w: 128, h: 64 }); f.tag.scale.set(.6, .3, 1); f.tag.position.set(0, 0, .4); f.wt.add(f.tag);
    f.shown = -1;
    f.arrow = force(g, `القوّة F⃗${i + 1}`, 'F', String(i + 1));
    f.lab = badge(f.k, '#3b3b3b', .26); named(f.lab, `النقطة ${f.k}`); g.add(f.lab);
  });
  const p = V(), WY = 1.15;
  const setTag = f => { const cv2 = document.createElement('canvas'); cv2.width = 128; cv2.height = 64; const x = cv2.getContext('2d'); x.fillStyle = '#1d1d1f'; x.font = '700 30px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(`${f.F()} N`, 64, 34); f.tag.material.map?.dispose?.(); const t = new THREE.CanvasTexture(cv2); t.colorSpace = THREE.SRGBColorSpace; f.tag.material.map = t; f.tag.material.needsUpdate = true; f.shown = f.F(); };
  const signTxt = v => v < 0 ? 'سالبة' : 'موجبة';
  shadows(g);
  return {
    cam: [3, 5, 12.5], target: [0, 3.6, 0],
    again() { body.reset(); },
    update(dt) {
      body.update(dt); discG.rotation.z = body.th;
      fs.forEach(f => {
        const [x, y] = f.p(); body.toW(x, y, p); p.z = C.z + .2;
        const on = f.F() > 0; f.thread.visible = f.wt.visible = on;
        const sz = .75 + f.F() / 220; f.wt.scale.setScalar(sz);
        const wy = WY + (1 - sz) * .3;
        f.wt.position.set(p.x, wy, .55);
        const top = wy + .62 * sz, L = p.y - top;
        f.thread.position.set(p.x, (p.y + top) / 2, .52); f.thread.scale.y = Math.max(.01, L);
        f.arrow.set(V(p.x, wy - .5 * sz - .1, .6), 0, -1, .35 + f.F() * .006, on);
        f.lab.position.set(p.x + .25, p.y + .28, C.z + .3);
        if (f.shown !== f.F()) setTag(f);
      });
    },
    readout() {
      const gs = fs.map(f => body.gam(f) / 100), t0 = gs.reduce((a, b) => a + b, 0), tot = Math.abs(t0) < 5e-4 ? 0 : t0;
      const parts = fs.map((f, i) => `d${i + 1} = ${num(body.arm(f) * 100, 2)} cm`).join('، ');
      return { cap: 'العزم المحصّل للقوى المؤثّرة في القرص', value: tot, unit: 'm.N', formula: `Γ = Γ1 + Γ2 + Γ3 = ${sum(gs)}`,
        note: `${parts}. ` + (tot === 0 ? 'يبقى القرص ساكناً (متوازناً) بسبب انعدام محصّلة عزوم القوى الخارجيّة المؤثّرة فيه (توازن دورانيّ).' : rotNote(tot, 'القرص', body.th))
          + ` قيمة عزم القوّة التي تدوّر القرص بجهة دوران عقارب الساعة ${signTxt(-1)}، وبعكسها ${signTxt(1)}.` };
    },
  };
}

function sceneBar(g, st) {
  const SC = .4, C = V(0, 3.2, .1), HL = 1 / SC;   // 1 scene unit = 0.4 m, AB = 2 m = 5 units
  axisStand(g, 0, C.y, 'حامل الساق', 'محور الدوران Δ', .4);
  const barG = named(new THREE.Group(), 'ساق أفقيّة متجانسة AB'); barG.position.copy(C); g.add(barG);
  barG.add(new THREE.Mesh(new RoundedBoxGeometry(2 * HL, .24, .3, 3, .06), mat(0x0b98d8, { roughness: .45 })));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.1, .03, 8, 20), mat(0xc0392b)); ring.position.z = .2; barG.add(ring);
  const la = badge('A', '#2d2a6e', .3); la.position.set(-HL - .35, 0, .2); barG.add(la); named(la, 'الطرف A');
  const lbb = badge('B', '#2d2a6e', .3); lbb.position.set(HL + .35, 0, .2); barG.add(lbb); named(lbb, 'الطرف B');
  const ld = badge('Δ', '#2d2a6e', .28); ld.position.set(-.35, -.4, .3); barG.add(ld); named(ld, 'محور الدوران Δ');
  const c30 = Math.cos(Math.PI / 6), s30 = Math.sin(Math.PI / 6);
  const f1 = { F: () => st.b1, p: () => [1, 0], dir: () => [-c30, s30] };
  const f2 = { F: () => st.b2, p: () => [-1, 0], dir: () => [0, st.brev ? -1 : 1] };
  const f3 = { F: () => st.b3, p: () => [0, 0], dir: () => [0, -1] };
  const fs = [f1, f2, f3];
  const body = rigid(g, st, { C, scale: 1 / SC, forces: fs, I: () => 4, sig: () => [st.b1, st.b2, st.b3, st.brev].join(), flen: F => .3 + F * .05, damp: 1.2 });
  const As = fs.map((f, i) => force(g, `القوّة F⃗${i + 1}`, 'F', String(i + 1)));
  const arm1 = dashed(g, 'ذراع القوّة F⃗1', 0xc0392b), line1 = dashed(g, 'حامل القوّة F⃗1', 0x6b6b6b);
  const ang = textSprite('30°', { size: 44, color: '#1d1d1f', w: 128, h: 64 }); ang.scale.set(.6, .3, 1); g.add(ang); named(ang, 'الزاوية بين حامل القوّة F⃗1 والساق');
  const p = V(), q = V(), dd = new THREE.Vector2(), O = V();
  shadows(g);
  return {
    cam: [1.2, 4.6, 10.5], target: [0, 3.2, 0],
    again() { body.reset(); },
    update(dt) {
      body.update(dt); barG.rotation.z = body.th;
      fs.forEach((f, i) => {
        const [x, y] = f.p(); body.toW(x, y, p); p.z = C.z + .2; body.fdir(f, dd);
        const len = .3 + f.F() * .05;
        if (i === 2) p.y -= .14;
        As[i].set(p, dd.x, dd.y, len, f.F() > 0);
      });
      // arm of F⃗1: perpendicular from Δ to its line of action
      const [x1, y1] = f1.p(); body.toW(x1, y1, p); p.z = C.z + .22; body.fdir(f1, dd);
      O.set(C.x, C.y, C.z + .22);
      const t = (O.x - p.x) * dd.x + (O.y - p.y) * dd.y; q.set(p.x + dd.x * t, p.y + dd.y * t, p.z);
      arm1.set(O, q, st.b1 > 0); line1.set(p, tmpV.set(p.x + dd.x * (t + 1.2), p.y + dd.y * (t + 1.2), p.z), st.b1 > 0);
      ang.position.set(p.x - 1.05 * Math.cos(body.th), p.y - 1.05 * Math.sin(body.th) + .3, p.z + .1);
    },
    readout() {
      const gs = fs.map(f => body.gam(f) / 100), t0 = gs.reduce((a, b) => a + b, 0), tot = Math.abs(t0) < 5e-4 ? 0 : t0;
      const parts = fs.map((f, i) => `d${i + 1} = ${num(body.arm(f), 2)} m`).join('، ');
      return { cap: 'محصّلة عزوم القوى المؤثّرة في الساق', value: tot, unit: 'm.N', formula: `Γ = Γ1 + Γ2 + Γ3 = ${sum(gs)}`,
        note: `${parts}. ` + (tot === 0 ? 'لا تدور الساق لأنّ محصّلة عزوم القوى المؤثّرة فيها معدومة.' : rotNote(tot, 'الساق', body.th).replace('فيدور الساق', 'فتدور الساق')) };
    },
  };
}

/* ======================= tug of war (p56) ======================= */
function sceneRope(g, st) {
  const ROPE_Y = .95;
  const ground = named(new THREE.Mesh(new THREE.BoxGeometry(.08, .01, 2.4), mat(0xffffff, { roughness: .9 })), 'خطّ المنتصف'); ground.position.set(0, .006, 0); g.add(ground);
  const team = named(new THREE.Group(), 'الحبل'); g.add(team);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 9.6, 10), mat(0xc9a66b, { roughness: .9 })); rope.rotation.z = Math.PI / 2; rope.position.y = ROPE_Y; team.add(rope);
  const ring = named(new THREE.Mesh(new THREE.TorusGeometry(.16, .045, 12, 32), mat(0xb3261e, { metalness: .3, roughness: .4 })), 'الحلقة'); ring.position.y = ROPE_Y; team.add(ring);
  const P = [['زينة', -1.5, 'r1'], ['صلاح', -2.6, 'r2'], ['مازن', -3.7, 'r3'], ['فيروز', 1.5, 'r4'], ['سمير', 2.6, 'r5'], ['مراد', 3.7, 'r6']];
  const people = P.map(([n, x, k], i) => {
    const left = x < 0, p = person(left ? 0x3a7bd5 : 0xd5603a, 1.55); named(p, `${n} (الفريق ${left ? 'الأول' : 'الثاني'})`);
    p.position.x = x; p.rotation.y = left ? 0 : Math.PI; team.add(p);
    const f = force(g, `قوّة ${n} F⃗${i + 1}`, 'F', String(i + 1), .7);
    return { p, x, k, left, f };
  });
  const Fp = force(g, 'محصّلة قوى الفريق الأول F⃗′', 'F', '′', 1.2), Fpp = force(g, 'محصّلة قوى الفريق الثاني F⃗″', 'F', '″', 1.2);
  let x = 0, v = 0;
  const sums = () => [st.r1 + st.r2 + st.r3, st.r4 + st.r5 + st.r6];
  shadows(g);
  return {
    cam: [0, 4.2, 10], target: [0, 1, 0],
    again() { x = 0; v = 0; },
    update(dt) {
      const [a, b] = sums(), F = b - a;
      v += (F / 400 - 1.5 * v) * dt; if (F === 0) v *= Math.max(0, 1 - 3 * dt);
      x += v * dt; if (Math.abs(x) > 1.4) { x = Math.sign(x) * 1.4; v = 0; }
      team.position.x = x;
      people.forEach(o => {
        const Fi = st[o.k]; o.p.rotation.z = (o.left ? 1 : 1) * (.05 + Fi / 300 * .35);
        o.f.set(V(o.x + x + (o.left ? -.1 : .1), 2.1, 0), o.left ? -1 : 1, 0, .2 + Fi * .0045, Fi > 0);
      });
      Fp.set(V(x - .1, ROPE_Y + .6, .3), -1, 0, .3 + a * .0028, a > 0);
      Fpp.set(V(x + .1, ROPE_Y + .6, .3), 1, 0, .3 + b * .0028, b > 0);
    },
    readout() {
      const [a, b] = sums(), F = a - b;
      const head = `F′ = F1 + F2 + F3 = ${a} N، F″ = F4 + F5 + F6 = ${b} N. `;
      return { cap: 'شدّة محصّلة القوى الكلّيّة F', value: Math.abs(F), unit: 'N', formula: `F = F′ + F″ = ${a} − ${b}`,
        note: head + (F === 0 ? 'تبقى الحلقة متوازنة (ساكنة) بسبب انعدام محصّلة القوى الخارجيّة المؤثّرة فيها (توازن انسحابيّ).'
          : `محصّلة القوى غير معدومة، فتتحرّك الحلقة نحو الفريق ${F > 0 ? 'الأول' : 'الثاني'}: شرط التوازن الانسحابيّ غير محقّق.`) };
    },
  };
}

/* ======================= kinds of equilibrium: the perforated ruler (p58) ======================= */
function sceneKinds(g, st, ctx) {
  const PV = V(0, 4.3, 0), HL = 1.8, HOLE = 1.6, M_PER_U = .3 / (2 * HL);   // 30 cm ruler
  axisStand(g, PV.x, PV.y, 'حامل', 'محور دوران أفقيّ ثابت', .3);
  const ruler = named(new THREE.Group(), 'المسطرة المثقّبة'); g.add(ruler);
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 512; const c = cv.getContext('2d');
  c.fillStyle = '#e8553a'; c.fillRect(0, 0, 64, 512); c.fillStyle = '#fff1e6';
  for (let i = 0; i <= 30; i++) { const y = 10 + i * 492 / 30; c.fillRect(0, y, i % 5 === 0 ? 22 : 12, 2); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const rm = mat(0xd9482f, { roughness: .5 });
  ruler.add(new THREE.Mesh(new THREE.BoxGeometry(.46, 2 * HL, .06), [rm, rm, rm, rm, new THREE.MeshStandardMaterial({ map: tex, roughness: .5 }), rm]));
  const holeM = mat(0x2a1a14, { roughness: .9 });
  [HOLE, 0, -HOLE].forEach(y => { const h = named(new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .065, 16), holeM), 'ثقب'); h.rotation.x = Math.PI / 2; h.position.y = y; ruler.add(h); });
  const cDot = named(new THREE.Mesh(new THREE.SphereGeometry(.075, 14, 10), mat(0x3aa35a, { roughness: .4 })), 'مركز الثقل C'); cDot.position.z = .07; ruler.add(cDot);
  const cl = badge('C', '#2d2a6e', .28); cl.position.set(.45, 0, .1); named(cl, 'مركز الثقل C'); ruler.add(cl);
  const ol = badge('O', '#2d2a6e', .28); ol.position.set(PV.x - .5, PV.y + .35, .3); named(ol, 'نقطة التعليق O'); g.add(ol);
  const W = force(g, 'الثقل W⃗', 'W'), R = force(g, 'قوّة ردّ فعل المحور R⃗', 'R');
  let hole = HOLE, th = 0, w = 0, perched = false, moved = false, mode = 'top', flipped = false, nudged = false;
  const k2 = (2 * HL * M_PER_U) ** 2 / 12;
  const plane = new THREE.Plane(V(0, 0, 1), 0), hp = V(); let grab = 0, lastTh = 0;
  const drag = dragger(ctx, {
    start(ray) { if (!ray.intersectObject(ruler, true).length || !ray.ray.intersectPlane(plane, hp)) return false; grab = Math.atan2(hp.y - PV.y, hp.x - PV.x) - th; perched = false; moved = true; return true; },
    move(ray) { if (!ray.ray.intersectPlane(plane, hp)) return; th += wrapPi(Math.atan2(hp.y - PV.y, hp.x - PV.x) - grab - th); },
    end() { w = clamp(w, -8, 8); },
  });
  const Cw = V();
  shadows(g);
  const sim = {
    cam: [2.6, 4.6, 9.4], target: [0, 3.6, 0],
    hangTop() { hole = HOLE; th = 0; w = 0; perched = false; moved = false; mode = 'top'; flipped = false; nudged = false; },
    turn180() { if (mode === 'center') { hole = HOLE; } th = Math.PI; w = 0; perched = true; moved = false; mode = 'top'; flipped = true; nudged = false; },
    hangC() { hole = 0; th = 0; w = 0; perched = false; moved = false; mode = 'center'; nudged = false; },
    nudge() { th += .3; w = 0; perched = false; moved = true; nudged = true; },
    update(dt) {
      dt = Math.min(dt, .05);
      if (drag.active()) { w = w * .6 + .4 * wrapPi(th - lastTh) / Math.max(dt, 1e-3); }
      else if (!perched) {
        const d = hole * M_PER_U, kk = G * d / (k2 + d * d), n = 4, h = dt / n;
        for (let i = 0; i < n; i++) { w += (-kk * Math.sin(th) - (d ? 1.1 : 2.5) * w) * h; th += w * h; }
        if (!d && Math.abs(w) < .01) w = 0;
      }
      lastTh = th;
      // ruler pose: hole O on the axis; the ruler's long axis turned by θ (θ = 0: C under O)
      const c = Math.cos(th), s = Math.sin(th);
      ruler.rotation.z = th; ruler.position.set(PV.x + hole * s, PV.y - hole * c, 0);
      Cw.copy(ruler.position);
      W.set(V(Cw.x, Cw.y, .25), 0, -1, 1.1);
      R.set(V(PV.x, PV.y, .4), 0, 1, 1.1);
    },
    readout() {
      const d = Math.abs(Math.sin(th)) * hole * M_PER_U * 100, deg = Math.abs(wrapPi(th)) * DEG, moving = Math.abs(w) > .03;
      let note;
      if (mode === 'center') note = moved ? 'التوازن المطلق: محور دوران المسطرة منطبق على مركز ثقلها، فإذا أزيحت عن وضع توازنها تبقى متوازنة في الوضع الجديد.' : 'علّقت المسطرة من محور دوران مارّ من مركز ثقلها. أزحها عن وضع توازنها واتركها.';
      else if (perched) note = 'محور الدوران تحت مركز الثقل وعلى شاقول واحد معه، فالمسطرة متوازنة. أزحها قليلاً عن وضع توازنها واتركها.';
      else if (flipped && moved) note = 'التوازن القلق: أزيحت المسطرة قليلاً عن وضع توازنها فدارت بحيث تعود إلى وضع التوازن المستقرّ.';
      else if (moving) note = 'أزيحت المسطرة قليلاً عن وضع توازنها، فيعيدها ثقلها نحو وضعها الأصليّ.';
      else note = (nudged || moved || flipped) ? 'التوازن المستقرّ: محور دوران المسطرة فوق مركز ثقلها وعلى شاقول واحد، وإذا أزيحت قليلاً عن وضع توازنها تعود إلى وضعها الأصليّ.'
        : 'علّقت المسطرة من نقطة في طرفها العلويّ: مركز الثقل C تحت نقطة التعليق O. أزحها قليلاً واتركها.';
      return { cap: 'طول ذراع الثقل W⃗ حول محور الدوران', value: d < .01 ? 0 : +d.toFixed(2), unit: 'cm', formula: '', note };
    },
  };
  return sim;
}

/* ======================= seesaw (p60) ======================= */
function sceneSeesaw(g, st) {
  const HY = .62, HALF = 2.5, TMAX = Math.asin((HY - .08) / HALF);
  const blue = mat(0x2f62c8, { metalness: .3, roughness: .4 });
  const frame = named(new THREE.Group(), 'حامل الأرجوحة'); g.add(frame);
  [-1, 1].forEach(sz => [-1, 1].forEach(sx => { const l = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .78, 12), blue); l.position.set(sx * .22, HY / 2, sz * .42); l.rotation.z = -sx * .33; frame.add(l); }));
  const axle = named(new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 1, 14), mat(0x8d949b, { metalness: .8, roughness: .3 })), 'محور الدوران'); axle.rotation.x = Math.PI / 2; axle.position.y = HY; g.add(axle);
  const plank = named(new THREE.Group(), 'أرجوحة التوازن'); plank.position.y = HY; g.add(plank);
  plank.add(new THREE.Mesh(new RoundedBoxGeometry(2 * HALF, .1, .5, 3, .04), mat(0xd8342c, { roughness: .45 })));
  [-1, 1].forEach(sx => {
    const seat = new THREE.Mesh(new RoundedBoxGeometry(.12, .5, .44, 3, .05), mat(0xf2a72c, { roughness: .5 })); seat.position.set(sx * (HALF - .06), .3, 0); plank.add(seat);
    const hd = new THREE.Mesh(new THREE.TorusGeometry(.18, .025, 8, 20, Math.PI), blue); hd.position.set(sx * (HALF - .55), .06, 0); hd.rotation.y = Math.PI / 2; plank.add(hd);
  });
  const kids = [['m1', 's1', -1, 0x3a7bd5, 'الطفل الأول'], ['m2', 's2', -1, 0x2fa36b, 'الطفل الثاني'], ['m3', 's3', 1, 0xd5603a, 'الطفل الثالث']].map(([mk, dk, side, col, name], i) => {
    const p = named(person(col, 1, 'sit'), name); plank.add(p); p.rotation.y = side < 0 ? 0 : Math.PI;
    const f = force(g, `ثقل ${name} W⃗${i + 1}`, 'W', String(i + 1), .8);
    return { mk, dk, side, p, f, name };
  });
  let th = 0, w = 0, last = '';
  const torques = () => kids.map(k => -k.side * st[k.mk] * G * st[k.dk]);   // left side (−x) turns against the clock hands: positive
  const p = V();
  shadows(g);
  return {
    cam: [0, 2.6, 7.6], target: [0, .9, 0],
    again() { th = 0; w = 0; },
    update(dt) {
      dt = Math.min(dt, .05);
      const sig = kids.map(k => st[k.mk] + ':' + st[k.dk]).join(); if (sig !== last) { last = sig; th = 0; w = 0; }
      const tot = torques().reduce((a, b) => a + b, 0) * Math.cos(th);
      const I = 104 + kids.reduce((a, k) => a + st[k.mk] * st[k.dk] ** 2, 0);
      if (Math.abs(tot) > 1e-6 || w) { w += (tot / I - .8 * w) * dt; th += w * dt; }
      if (th > TMAX) { th = TMAX; w = -w * .15; } else if (th < -TMAX) { th = -TMAX; w = -w * .15; }
      if (Math.abs(w) < 1e-3 && Math.abs(Math.abs(th) - TMAX) < 1e-6) w = 0;
      plank.rotation.z = th;
      const c = Math.cos(th), s = Math.sin(th);
      kids.forEach((k, i) => {
        const sc = Math.cbrt(st[k.mk] / 25), x = k.side * st[k.dk];
        k.p.scale.setScalar(sc); k.p.position.set(x + k.side * -.05, .05, 0);
        p.set(x * c, HY + x * s, .45);
        k.f.set(p, 0, -1, .3 + st[k.mk] * .016);
      });
    },
    readout() {
      const ts = torques(), tot = ts.reduce((a, b) => a + b, 0);
      const W = kids.map(k => st[k.mk] * G);
      const f = `Γ = W1 d1 + W2 d2 − W3 d3 = ${W[0]}×${num(st.s1, 2)} + ${W[1]}×${num(st.s2, 2)} − ${W[2]}×${num(st.s3, 2)}`;
      return { cap: 'محصّلة عزوم القوى حول محور الدوران', value: Math.abs(tot) < 1e-6 ? 0 : tot, unit: 'm.N', formula: f,
        note: Math.abs(tot) < 1e-6 ? 'تحقّق التوازن: محصّلة عزوم القوى المؤثّرة في الأرجوحة حول محور الدوران معدومة، فتبقى الأرجوحة ساكنة.'
          : `محصّلة العزوم غير معدومة، فتدور الأرجوحة ${rotDir(tot)} وينخفض طرف ${tot > 0 ? 'الطفلين' : 'الطفل الثالث'}. غيّر بُعد الطفل الثالث عن محور الدوران.` };
    },
  };
}

const BUILD = { book: sceneBook, disc: sceneDisc, rope: sceneRope, weights: sceneWeights, kinds: sceneKinds, seesaw: sceneSeesaw, bar: sceneBar };

export default {
  id: 'equilibrium', tab: 'توازن جسم صلب',
  get title() { return txt().title; },
  get lead() { return cur() === 'kinds' ? txt().lead : txt().lead + ' ' + COND_LEAD; },
  get caption() { return VARIANTS[cur()]?.caption || VARIANTS.kinds.caption; },
  get ctl() { return txt().ctl; },
  get sw() { return txt().sw; },
  get act() { return [...txt().act, { l: `التالي: ${NAMES[nextOf(cur())]}`, fn: 'nextScene' }]; },
  state: {
    scene: 'kinds', W: 1.5,
    p1: 15, p2: 30, pd1: 20, pd2: 10,
    r1: 130, r2: 160, r3: 155, r4: 135, r5: 160, r6: 150,
    w1: 45, w2: 50, w3: 100, wd1: 5, wd2: 2.5, wd3: 3.5,
    m1: 20, s1: 1.5, m2: 15, s2: 2, m3: 30, s3: 1,
    b1: 20, b2: 10, b3: 5, brev: false,
  },
  variants: VARIANTS,
  goal: null,
  build(g, st, ctx) {
    if (st.variant && VARIANTS[st.variant]) { Object.assign(st, structuredClone(VARIANTS[st.variant].state)); delete st.variant; }
    if (!BUILD[st.scene]) st.scene = 'kinds';
    S = st;
    const sim = BUILD[st.scene](g, st, ctx);
    const upd = sim.update;
    sim.update = (dt, t) => upd(Math.min(dt, .05), t);
    sim.floor = 0;
    sim.nextScene = () => {
      const v = nextOf(st.scene), Z = globalThis.ZidniBook;
      if (Z?.openLab) Z.openLab('equilibrium', v);   // rebuilds the scene and its side panel
    };
    return sim;
  },
};
