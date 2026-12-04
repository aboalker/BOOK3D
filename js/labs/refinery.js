import { THREE, RoundedBoxGeometry, V, mat, basic, named, cable, glassMat, makeBeaker } from '../chem.js';
import { easeIO, shadows } from '../core.js';

/*
 * «مشروع الكيمياء: تكرير النّفط» (book pp 188-189), the figure on p188: crude oil («زيت خام») from the tanker
 * («ناقلة بترول») is heated in the furnace («فرن التدفئة»); its vapour («بخار الزيت») enters the tower and rises. Each part
 * condenses on the tray whose temperature suits it and is collected with the temperatures, product names and uses printed
 * in the figure; asphalt stays at the bottom. The student sets the furnace temperature (or lets it rise step by step) and
 * watches the tower fill tray by tray, or taps a tray / vessel / label to read what is collected there.
 * The temperatures keep the book's printed unit «C°». Inside the simulation each part starts to rise once the oil is
 * hotter than its lower limit (gas 25, gasoline 35, kerosene 170, diesel 240, fuel oil 330: the book prints no
 * temperature for fuel oil, so its value is not shown). Scene units: 1 = 10 cm (the tower is a model, not to scale).
 */
const DEG = 'C°';
const FR = [
  { k: 'gas', name: 'غاز', t: `36 ${DEG}`, use: 'وقود غاز', y: 5.55, boil: 25, gain: .55, col: 0xdfe6ea },
  { k: 'gasoline', name: 'غازولين', t: `35~180 ${DEG}`, use: 'وقود سيارة', y: 4.65, boil: 35, gain: .9, col: 0xf1e2a0 },
  { k: 'kerosene', name: 'كيروسين', t: `170~250 ${DEG}`, use: 'وقود الطائرات', y: 3.75, boil: 170, gain: .85, col: 0xe9c95e },
  { k: 'diesel', name: 'ديزل', t: `240~360 ${DEG}`, use: 'ديزل الشاحنات', y: 2.85, boil: 240, gain: .85, col: 0xd9a63a },
  { k: 'fuel', name: 'زيت الوقود', t: '', use: 'وقود السفن', y: 1.95, boil: 330, gain: .8, col: 0xa8661c },
  { k: 'asphalt', name: 'إسفلت', t: `360 ${DEG} أعلى`, use: 'الطرقات', y: .5, boil: Infinity, gain: .35, col: 0x2b2520 },
];
const ASPH = 5, INLET = 1.25, R = .62, TOP = 6.0, NP = 260;
const AR = (px, w = 500) => `${w} ${px}px "IBM Plex Sans Arabic", sans-serif`;
const ltr = s => `⁦${s}⁩`;

/** small two-line label: product name and temperature, then its use; .set(selected) redraws */
function fracLabel(f) {
  const w = 600, h = 170, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  const H = .3; s.scale.set(H * w / h, H, 1);
  s.set = on => {
    c.clearRect(0, 0, w, h); c.fillStyle = on ? 'rgba(239,227,209,.96)' : 'rgba(245,246,244,.9)'; c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, 28); c.fill();
    if (on) { c.strokeStyle = '#B8976A'; c.lineWidth = 5; c.stroke(); }
    c.direction = 'rtl'; c.textAlign = 'right'; c.textBaseline = 'middle';
    c.font = AR(54, 700); c.fillStyle = '#0F4A3C'; c.fillText(f.name, w - 30, 58);
    if (f.t) { c.direction = 'ltr'; c.textAlign = 'left'; c.font = AR(44, 600); c.fillStyle = '#B5452F'; c.fillText(f.t.replace(' أعلى', ''), 30, 58);
      if (f.t.includes('أعلى')) { c.direction = 'rtl'; c.textAlign = 'left'; c.font = AR(40, 600); c.fillText('أعلى', 30 + c.measureText(f.t.replace(' أعلى', '')).width + 50, 60); } }
    c.direction = 'rtl'; c.textAlign = 'right'; c.font = AR(42, 500); c.fillStyle = '#14231E'; c.fillText(f.use, w - 30, 126);
    tex.needsUpdate = true;
  };
  s.set(false); return s;
}
function gradTex() {
  const cv = document.createElement('canvas'); cv.width = 8; cv.height = 256; const c = cv.getContext('2d');
  const gr = c.createLinearGradient(0, 0, 0, 256);
  [[0, '#fbf5d2'], [.3, '#f8e594'], [.6, '#f4cb57'], [1, '#efa526']].forEach(([k, col]) => gr.addColorStop(k, col));
  c.fillStyle = gr; c.fillRect(0, 0, 8, 256);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export default {
  id: 'refinery', tab: 'تكرير النفط',
  title: 'مشروع الكيمياء: تكرير النّفط',
  lead: 'مصفاة النّفط: هي منشأة صناعيّة تتمّ فيها عمليّات تكرير النّفط والحصول على المشتقّات النّفطيّة المختلفة. يُسخَّن النّفط الخام في فرن التدفئة فيصعد بخاره في البرج، ويُجمع كلّ مكوّن عند درجة الحرارة التي تناسبه. أنقر على طبقة أو وعاء لأعرف ما يُجمع فيه واستخدامه.',
  caption: 'أشغّل فرن التدفئة وأرفع درجة حرارته، وألاحظ الطبقات التي يُجمع فيها كلّ من منتجات التكرير.',
  state: { T: 20, fire: false },
  variants: {
    tower: { state: { T: 20, fire: false }, caption: 'أشغّل فرن التدفئة وأرفع درجة حرارته، وألاحظ الطبقات التي يُجمع فيها كلّ من منتجات التكرير.' },
    heat: { state: { T: 20, fire: true, ramp: true }, caption: 'ترتفع درجة حرارة فرن التدفئة تدريجيّاً: ألاحظ البرج يمتلئ طبقة بعد طبقة، وأنقر على أيّ طبقة لأعرف ما يُجمع فيها.' },
  },
  ctl: [{ k: 'T', l: 'درجة حرارة فرن التدفئة', min: 20, max: 400, step: 5, u: DEG }],
  sw: [{ k: 'fire', l: 'أشغّل فرن التدفئة' }],
  act: [
    { l: 'أرفع درجة الحرارة تدريجيّاً', fn: 'rampUp' },
    { l: 'أفرغ أوعية الجمع', fn: 'empty' },
  ],
  goal: null,

  build(g, st, ctx) {
    if (st.variant && this.variants[st.variant]) { Object.assign(st, structuredClone(this.variants[st.variant].state)); delete st.variant; }
    let ramping = !!st.ramp; delete st.ramp;
    const steel = mat(0x9aa2a8, { metalness: .75, roughness: .32 }), dark = mat(0x5b6268, { metalness: .6, roughness: .4 });
    const tag = (o, i) => { o.traverse(c => { c.userData.frac = i; }); return o; };

    /* ---- ground slab ---- */
    const slab = named(new THREE.Mesh(new RoundedBoxGeometry(8.6, .12, 4.0, 4, .05), mat(0xb9b6ad, { roughness: .9 })), 'مصفاة النفط'); slab.position.set(-.5, .06, .2); g.add(slab);

    /* ---- the tower: steel back half, glass front so the trays can be seen ---- */
    const TOWER = 'برج التقطير';
    const tower = named(new THREE.Group(), TOWER); g.add(tower);
    const H0 = .3, HT = TOP - H0;
    const back = new THREE.Mesh(new THREE.CylinderGeometry(R, R, HT, 48, 1, true, Math.PI / 2, Math.PI), mat(0xa9b0b5, { metalness: .7, roughness: .35, side: THREE.DoubleSide })); back.position.y = H0 + HT / 2; tower.add(back);
    const linerM = new THREE.MeshStandardMaterial({ map: gradTex(), roughness: .8, color: 0x8d9296, side: THREE.BackSide });
    const liner = new THREE.Mesh(new THREE.CylinderGeometry(R - .02, R - .02, HT, 48, 1, true, Math.PI / 2, Math.PI), linerM); liner.position.y = back.position.y; tower.add(liner);
    const front = new THREE.Mesh(new THREE.CylinderGeometry(R, R, HT, 48, 1, true, -Math.PI / 2, Math.PI), glassMat()); front.position.y = back.position.y; tower.add(front);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xa9b0b5, { metalness: .7, roughness: .35 })); dome.position.y = TOP; tower.add(dome);
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(R + .06, R + .14, H0, 40), dark); skirt.position.y = .12 + H0 / 2 - .06; tower.add(skirt);
    const floorD = new THREE.Mesh(new THREE.CylinderGeometry(R - .01, R - .01, .04, 40), dark); floorD.position.y = H0; tower.add(floorD);
    for (const y of [H0 + .02, TOP - .02]) { const r = new THREE.Mesh(new THREE.TorusGeometry(R + .01, .025, 8, 48), steel); r.rotation.x = Math.PI / 2; r.position.y = y; tower.add(r); }
    // trays with bubble caps; the liquid collected on each tray grows with the amount
    const caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(.06, .07, .07, 12), steel, 5 * 5); let ci = 0; const m4 = new THREE.Matrix4();
    const trayLiq = [];
    FR.forEach((f, i) => {
      if (i === ASPH) return;
      const tr = named(new THREE.Group(), `طبقة جمع: ${f.name}`); tower.add(tr);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(R - .03, R - .03, .035, 40), steel); disc.position.y = f.y - .05; tr.add(disc);
      for (let k = 0; k < 5; k++) { const a = k * 1.256 + i; m4.makeTranslation(Math.cos(a) * .34, f.y - .005, Math.sin(a) * .34); caps.setMatrixAt(ci++, m4); }
      const liq = new THREE.Mesh(new THREE.CylinderGeometry(R - .05, R - .05, 1, 40), new THREE.MeshStandardMaterial({ color: f.col, roughness: .2, transparent: true, opacity: .88 }));
      liq.position.y = f.y - .03; liq.scale.y = .001; liq.visible = false; tr.add(liq); trayLiq[i] = liq;
      tag(tr, i);
    });
    tower.add(caps);
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(R - .03, R - .03, 1, 40), new THREE.MeshStandardMaterial({ color: FR[ASPH].col, roughness: .25 }));
    pool.position.y = H0 + .02; pool.scale.y = .001; pool.visible = false; named(pool, 'إسفلت'); tag(pool, ASPH); tower.add(pool); trayLiq[ASPH] = pool;

    /* ---- the furnace «فرن التدفئة» with the crude-oil coil «زيت خام» and the flames «تدفئة» ---- */
    const FX = -2.35;
    const furnace = named(new THREE.Group(), 'فرن التدفئة'); furnace.position.set(FX, .12, 0); g.add(furnace);
    const brick = mat(0xc96f5a, { roughness: .85 });
    const body = new THREE.Mesh(new RoundedBoxGeometry(1.3, 1.6, 1.1, 4, .08), brick); body.position.y = .8; furnace.add(body);
    const hood = new THREE.Mesh(new RoundedBoxGeometry(1.1, .22, .9, 3, .06), mat(0x8e9499, { metalness: .5, roughness: .4 })); hood.position.y = 1.7; furnace.add(hood);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(.92, 1.12), mat(0x2a1a16, { roughness: 1 })); win.position.set(0, .8, .552); furnace.add(win);
    const pts = []; for (let k = 0; k <= 120; k++) { const t = k / 120; pts.push(V(Math.sin(t * Math.PI * 9) * .3, .35 + t * .85, .63 + Math.cos(t * Math.PI * 9) * .04)); }
    const coilM = new THREE.MeshStandardMaterial({ color: 0x4a4f55, metalness: .6, roughness: .35, emissive: 0xff5a1e, emissiveIntensity: 0 });
    const coil = named(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 220, .035, 8, false), coilM), 'زيت خام'); furnace.add(coil);
    const flames = named(new THREE.Group(), 'تدفئة'); flames.position.set(0, .2, .62); furnace.add(flames);
    const fl = [-.3, -.1, .1, .3].map(x => {
      const o = new THREE.Mesh(new THREE.ConeGeometry(.07, .26, 16, 1, true), basic(0x5f9bff, { opacity: .6 })); o.position.set(x, .13, 0);
      const inn = new THREE.Mesh(new THREE.ConeGeometry(.035, .14, 12, 1, true), basic(0xffc46b, { opacity: .8 })); inn.position.set(x, .08, .01);
      flames.add(o, inn); return [o, inn];
    });
    const burner = new THREE.Mesh(new RoundedBoxGeometry(.9, .06, .12, 2, .02), dark); burner.position.set(0, 0, 0); flames.add(burner);
    // vapour line from the coil to the tower inlet
    const vapM = mat(0x5d646a, { metalness: .6, roughness: .4 });
    const vline = cable(g, [V(FX + .3, 1.35, .63), V(FX + .55, 1.85, .4), V(FX + .9, 1.85, 0), V(-1.0, INLET, 0), V(-R + .02, INLET, 0)], 0x5d646a, .055); vline.material = vapM; named(vline, 'بخار الزيت');
    // crude oil supply from the tanker (yellow line, as in the figure)
    const ship = named(new THREE.Group(), 'ناقلة بترول'); ship.position.set(-3.35, .12, 1.55); ship.rotation.y = .35; ship.scale.setScalar(.8); g.add(ship);
    { const hull = new THREE.Mesh(new RoundedBoxGeometry(1.5, .26, .46, 3, .08), mat(0x2f3a48, { roughness: .6 })); hull.position.y = .13; ship.add(hull);
      const red = new THREE.Mesh(new RoundedBoxGeometry(1.52, .07, .48, 2, .03), mat(0xb8402e, { roughness: .6 })); red.position.y = .03; ship.add(red);
      const deck = new THREE.Mesh(new RoundedBoxGeometry(1.3, .05, .38, 2, .02), mat(0xc8b48a, { roughness: .7 })); deck.position.y = .28; ship.add(deck);
      const bridge = new THREE.Mesh(new RoundedBoxGeometry(.26, .22, .32, 2, .03), mat(0xf1efe9, { roughness: .6 })); bridge.position.set(-.5, .41, 0); ship.add(bridge);
      for (let k = 0; k < 3; k++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .05, 16), mat(0xd9d4c7)); t.position.set(-.1 + k * .28, .32, 0); ship.add(t); } }
    const feed = cable(g, [V(-3.0, .3, 1.45), V(-2.9, .35, .9), V(FX - .2, .35, .7), V(FX - .1, .35, .56)], 0xe6c229, .03); named(feed, 'زيت خام');

    /* ---- collecting vessels on a rack, pipes with the figure's red arrows, labels ---- */
    const RX = 1.62, rack = named(new THREE.Group(), 'رفّ أوعية الجمع'); g.add(rack);
    [[-.32, -.3], [.32, -.3], [-.32, .3], [.32, .3]].forEach(([dx, dz]) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 5.55, 8), dark); p.position.set(RX + dx, .12 + 2.775, dz); rack.add(p); });
    const vessels = [], arrows = [], labels = [];
    FR.forEach((f, i) => {
      const sy = i === ASPH ? .12 : f.y - .5;
      if (i !== ASPH) { const sh = new THREE.Mesh(new RoundedBoxGeometry(.76, .04, .72, 2, .015), steel); sh.position.set(RX, sy, 0); rack.add(sh); }
      let v;
      if (i === 0) {   // gas goes to gas cylinders («وقود غاز» in the figure): a gauge shows the amount
        v = named(new THREE.Group(), 'أسطوانة غاز'); v.position.set(RX, sy + .02, 0);
        [-.12, .12].forEach(x => { const b = new THREE.Mesh(new THREE.CapsuleGeometry(.1, .2, 6, 16), mat(0xc5ccd1, { metalness: .5, roughness: .35 })); b.position.set(x, .2, 0); v.add(b);
          const vl = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .06, 10), dark); vl.position.set(x, .39, 0); v.add(vl); });
        const gauge = new THREE.Mesh(new THREE.BoxGeometry(.05, .001, .01), basic(0x2e8a5e, { opacity: 1, depthWrite: true })); gauge.position.set(-.12, .09, .1); v.add(gauge);
        v.setLevel = k => { gauge.scale.y = Math.max(.001, k * 220); gauge.position.y = .09 + k * .11; };
        v.setLevel(0);
      } else { v = makeBeaker({ r: .19, h: .4 }); named(v, `وعاء جمع: ${f.name}`); v.position.set(RX, sy + .02, 0); v.setColor(f.col); v.setLevel(0); named(v.liquid, f.name); }
      tag(v, i); g.add(v); vessels.push(v);
      const py = i === ASPH ? .55 : f.y + .14, x0 = i === ASPH ? R : Math.sqrt(R * R - .01);
      const pipe = named(new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, RX - x0, 12), steel), `أنبوب جمع: ${f.name}`);
      pipe.rotation.z = Math.PI / 2; pipe.position.set((x0 + RX) / 2, py, 0); tag(pipe, i); g.add(pipe);
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, i === 0 ? .14 : .2, 10), steel); spout.position.set(RX, py - (i === 0 ? .07 : .1), 0); g.add(spout);
      const ar = new THREE.Mesh(new THREE.ConeGeometry(.07, .18, 16), mat(0xd8352a, { roughness: .45 })); ar.rotation.z = -Math.PI / 2; ar.position.set(x0 + .25, py + .11, 0); named(ar, `أنبوب جمع: ${f.name}`); tag(ar, i); g.add(ar); arrows.push(ar);
      const lab = fracLabel(f); lab.position.set(RX + .45 + .53, i === ASPH ? .45 : f.y - .08, 0); tag(lab, i); g.add(lab); labels.push(lab);
    });
    // where the vapour enters
    const inlet = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, .12, 16), dark); inlet.rotation.z = Math.PI / 2; inlet.position.set(-R - .03, INLET, 0); named(inlet, 'بخار الزيت'); g.add(inlet);

    /* ---- vapour particles ---- */
    const pm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .3, transparent: true, opacity: .8, depthWrite: false });
    const parts = new THREE.InstancedMesh(new THREE.SphereGeometry(.045, 10, 8), pm, NP); named(parts, 'بخار الزيت'); parts.frustumCulled = false; g.add(parts);
    const P = Array.from({ length: NP }, () => ({ on: false }));
    const cA = new THREE.Color(), cB = new THREE.Color(0xffffff), Mx = new THREE.Matrix4(), Q = new THREE.Quaternion(), Sc = V(), Pv = V();
    for (let k = 0; k < NP; k++) { parts.setMatrixAt(k, Mx.makeScale(0, 0, 0)); parts.setColorAt(k, cB); }
    const spawn = i => {
      const p = P.find(x => !x.on); if (!p) return;
      const a = Math.random() * Math.PI * 2, r = Math.random() * .42;
      Object.assign(p, { on: true, i, x: -R + .1, z: 0, tx: Math.cos(a) * r, tz: Math.sin(a) * r, y: INLET + (Math.random() - .5) * .06, ph: 'rise', t: 0, w: Math.random() * 6, v: .9 + Math.random() * .5 });
    };

    /* ---- simulation ---- */
    const q = FR.map(() => 0), acc = FR.map(() => 0);
    let Toil = st.fire ? Math.min(st.T, 20) : 20, sel = -1, clock = 0, lastPaint = 0, rampT = st.T;
    shadows(g);
    const rising = i => st.fire && Toil >= FR[i].boil, active = i => rising(i) && q[i] < 1;
    const flowing = i => i === ASPH ? st.fire && Toil >= 35 && q[i] < 1 : active(i);

    return {
      floor: 0, cam: [-1.45, 4.1, 11.6], target: [-1.7, 3.05, 0],   // content centred in the right 73% of the canvas
      rampUp() { st.fire = true; if (st.T >= 400) st.T = 20; ramping = true; rampT = st.T; ctx.repaint?.(); },
      empty() { q.fill(0); P.forEach(p => { p.on = false; }); },
      onTap(hit) {
        let o = hit.object; while (o && o !== g && o.userData.frac === undefined) o = o.parent;
        const i = o?.userData.frac; if (i === undefined) return false;
        sel = sel === i ? -1 : i; labels.forEach((l, k) => l.set(k === sel)); return true;
      },
      readout() {
        let note;
        if (sel >= 0) {
          const f = FR[sel], pc = Math.round(q[sel] * 100);
          const tt = f.t ? ` (${ltr(f.t.replace(' أعلى', ''))}${f.t.includes('أعلى') ? ' أعلى' : ''})` : '';
          note = `${f.name}${tt} — الاستخدام في حياتنا اليوميّة: ${f.use}. ${pc ? `امتلأ وعاء الجمع بنسبة ${ltr(pc + '%')}.` : 'لم يُجمع منه شيء بعد.'}`;
          if (sel === ASPH) note += ' يبقى الإسفلت في أسفل البرج.';
          if (sel === 4) note += ' يُجمع زيت الوقود تحت طبقة الديزل.';
        } else if (!st.fire) note = 'فرن التدفئة متوقّف: أشغّله، ثم أرفع درجة حرارته.';
        else if (Toil < 25) note = 'يُسخَّن النّفط الخام في فرن التدفئة: أرفع درجة الحرارة حتى يتحوّل جزء منه إلى بخار.';
        else {
          const now = FR.map((f, i) => (i !== ASPH && rising(i) ? f.name : null)).filter(Boolean);
          note = `يصعد بخار الزيت في البرج، ويُجمع كلّ مكوّن عند الطبقة التي تناسب درجة حرارته. يُجمع الآن: ${now.join('، ') || '—'}${flowing(ASPH) ? '، ويتجمّع الإسفلت في أسفل البرج' : ''}.`;
          if (q.slice(0, ASPH).every((v, i) => v >= 1 || !active(i)) && Toil >= 395) note += ' أنقر على أيّ طبقة لأعرف ما يُجمع فيها.';
        }
        return { cap: 'درجة حرارة النّفط الخام في فرن التدفئة', value: +Toil.toFixed(0), unit: DEG, formula: '', note, meter: (Toil - 20) / 380 };
      },
      update(dt) {
        dt = Math.min(dt, .05); clock += dt;
        if (ramping) {
          if (Math.abs(st.T - rampT) > 1e-6 || !st.fire) ramping = false;   // the student moved the slider or stopped the furnace
          else { st.T = rampT = Math.min(400, Math.round((rampT + 26 * dt) * 100) / 100); if (st.T >= 400) ramping = false; }
          if (clock - lastPaint > .15) { lastPaint = clock; st.T = rampT = Math.round(rampT); ctx.repaint?.(); }
        }
        const goal = st.fire ? st.T : 20;
        Toil += (goal - Toil) * Math.min(1, dt * (goal > Toil ? 1.1 : .6));
        const heat = Math.max(0, Math.min(1, (Toil - 20) / 380));
        // furnace glow and flames
        coilM.emissiveIntensity = heat * .9;
        fl.forEach(([o, inn], k) => { const on = st.fire; o.visible = inn.visible = on; if (on) { const s = .7 + .3 * (st.T - 20) / 380 + .08 * Math.sin(clock * 21 + k * 2); o.scale.set(1, s, 1); inn.scale.set(1, s * .9, 1); } });
        linerM.color.setRGB(.55 + .45 * heat, .57 + .43 * heat, .59 + .41 * heat);
        // vapour leaves the furnace for each part that is hot enough; asphalt runs down to the bottom
        FR.forEach((f, i) => {
          if (!flowing(i)) return;
          acc[i] += dt * (i === ASPH ? 3 : 7 * Math.min(1, (Toil - f.boil) / 40 + .4));
          while (acc[i] >= 1) { acc[i] -= 1; spawn(i); }
        });
        let k = 0;
        for (const p of P) {
          if (p.on) {
            const f = FR[p.i]; p.t += dt;
            if (p.ph === 'rise') {
              p.x += (p.tx - p.x) * Math.min(1, dt * 3); p.z += (p.tz - p.z) * Math.min(1, dt * 3);
              if (p.i === ASPH) { p.y -= dt * .5; if (p.y <= H0 + .05 + pool.scale.y) { p.ph = 'cond'; p.t = 0; } }
              else { p.y += dt * p.v * (.6 + .4 * Math.sin(p.t * 3 + p.w)); if (p.y >= f.y + .04) { p.y = f.y + .04; p.ph = 'cond'; p.t = 0; } }
              cA.set(f.col).lerp(cB, p.i === ASPH ? .1 : .65); Sc.setScalar(p.i === ASPH ? .8 : 1);
            } else {   // condensing: the vapour drop turns to liquid and joins the tray
              const e = Math.min(1, p.t / .35); cA.set(f.col).lerp(cB, (1 - e) * .65); Sc.setScalar((1 - e) * .9 + .1);
              p.y -= dt * .1;
              if (e >= 1) { p.on = false; q[p.i] = Math.min(1, q[p.i] + .011 * f.gain); }
            }
            Pv.set(p.x, p.y, p.z); Mx.compose(Pv, Q, Sc);
          } else Mx.makeScale(0, 0, 0);
          parts.setMatrixAt(k, Mx); if (p.on) parts.setColorAt(k, cA); k++;
        }
        parts.instanceMatrix.needsUpdate = true; if (parts.instanceColor) parts.instanceColor.needsUpdate = true;
        // trays, vessels and arrows
        FR.forEach((f, i) => {
          const L = trayLiq[i], v = q[i];
          if (i === ASPH) { L.visible = v > .002; L.scale.y = Math.max(.001, v * .32); L.position.y = H0 + .02 + L.scale.y / 2; }
          else { L.visible = v > .002; L.scale.y = Math.max(.001, .012 + Math.min(1, v * 4) * .05); L.position.y = f.y - .03 + L.scale.y / 2; }
          vessels[i].setLevel(Math.min(1, v * 1.05));
          const go = flowing(i) && v > .01, ar = arrows[i];
          ar.material.emissive?.setHex(go ? 0x5a0d06 : 0x000000);
          ar.position.x = (i === ASPH ? R : R) + .25 + (go ? ((clock * .5 + i * .2) % 1) * (RX - R - .5) : 0);
        });
      },
    };
  },
};
