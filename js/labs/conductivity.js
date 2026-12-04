import { THREE, V, mat, named, cable, makeBeaker, makeConductivityRig, LIQ, textSprite, liquidMat } from '../chem.js';
import { shadows, easeIO } from '../core.js';
import { camTween } from './energy.js';

/*
 * Electrical conductivity of solutions (book pp 118, 126, 154, 166-167).
 * The book's circuit: «وعاء فولتا» (or «وعاء للتحليل الكهربائي» / «وعاء تحليل»), «أسلاك توصيل»، «قاطعة»،
 * «منبع للتيّار المتواصل» (p126 «منبع تيّار متواصل», p166 «مولّد تيّار متواصل»)، «مصباح», two electrodes marked − and +
 * as in the figures. Four experiments (st.set), switched in place:
 *   acid    p118 «قوّة الحمض»: one circuit, the student pours HCl, then CH₃COOH instead, and compares the lamp
 *   base    p126 «قوّة الأساس»: same with NaOH and NH₄OH
 *   salt    p154 «الناقليّة الكهربائيّة للأملاح»: two circuits, solid NaCl and its aqueous solution
 *   organic p166-167 «مقارنة بين المركّبات العضويّة واللّاعضويّة»: two circuits, CH₃COOH and NaCl
 * Ions are drawn like the book's figures (positive red with +, negative dark grey with −; Na⁺ red / Cl⁻ green on p154).
 * With the switch closed the positive ions run to the − electrode and the negative ions to the + electrode:
 * many for a strong electrolyte, few (and whole molecules) for a weak one, none in the solid (ions fixed in the lattice).
 * The «أستنتج» of the page is shown only after both solutions have been observed with the circuit closed.
 */
const LRI = '⁦', PDI = '⁩', eq = s => LRI + s + PDI;
const RED = 0xd8352a, GREY = 0x4a4f55, GREEN = 0x3fa34d;
const LEVEL = .62;               // beaker fill used in every experiment
const K = { strong: 1, weak: .2, solid: 0 };   // lamp brightness per kind
const DESC = { strong: 'يضيء المصباح بشدّة', weak: 'يضيء المصباح إضاءة خافتة', solid: 'لا يضيء المصباح' };

// solutions: tag uses makeCard's `_n` subscript syntax; hover names use Unicode
const SOL = {
  HCl: { tag: 'HCl', f: 'HCl', name: 'محلول حمض كلور الماء', kind: 'strong', pos: 'H⁺', neg: 'Cl⁻' },
  CH3: { tag: 'CH_3COOH', f: 'CH₃COOH', name: 'محلول حمض الخلّ', kind: 'weak', pos: 'H⁺', neg: 'CH₃COO⁻' },
  NaOH: { tag: 'NaOH', f: 'NaOH', name: 'محلول هدروكسيد الصّوديوم', kind: 'strong', pos: 'Na⁺', neg: 'OH⁻' },
  NH4: { tag: 'NH_4OH', f: 'NH₄OH', name: 'محلول هدروكسيد الأمونيوم', kind: 'weak', pos: 'NH₄⁺', neg: 'OH⁻' },
  NaClS: { tag: 'ملح كلوريد الصّوديوم الصّلب', f: 'NaCl', name: 'ملح كلوريد الصّوديوم الصّلب', kind: 'solid', pos: 'Na⁺', neg: 'Cl⁻', negCol: GREEN },
  NaClAq: { tag: 'محلول مائيّ لملح كلوريد الصّوديوم', f: 'NaCl', name: 'محلول مائيّ لملح كلوريد الصّوديوم', kind: 'strong', pos: 'Na⁺', neg: 'Cl⁻', negCol: GREEN },
  NaCl: { tag: 'NaCl', f: 'NaCl', name: 'محلول كلوريد الصّوديوم', kind: 'strong', pos: 'Na⁺', neg: 'Cl⁻' },
};

const SETS = {
  acid: {
    pair: false, first: 'HCl', second: 'CH3', vessel: 'وعاء فولتا', supply: 'منبع للتيّار المتواصل',
    steps: ['أضع في وعاء فولتا محلول حمض كلور الماء، وألاحظ شدّة إضاءة المصباح.', 'أضع محلول حمض الخلّ بدلاً من محلول حمض كلور الماء، وألاحظ شدّة إضاءة المصباح.'],
    concl: `أستنتج: تتأيّن جزيئات حمض كلور الماء تأيّناً كلّيّاً في الماء، ويُعبَّر عن ذلك وفق المعادلة: ${eq('HCl → H⁺ + Cl⁻')}. ويتأيّن حمض الخلّ تأيّناً جزئيّاً في الماء، ويُعبَّر عن ذلك وفق المعادلة: ${eq('CH₃COOH ⇌ CH₃COO⁻ + H⁺')}.`,
  },
  base: {
    pair: false, first: 'NaOH', second: 'NH4', vessel: 'وعاء فولتا', supply: 'منبع للتيّار المتواصل',
    steps: ['أضع في وعاء فولتا محلول هدروكسيد الصّوديوم، وألاحظ شدّة إضاءة المصباح.', 'أضع محلول هدروكسيد الأمونيوم بدلاً من محلول هدروكسيد الصّوديوم، وألاحظ شدّة إضاءة المصباح.'],
    concl: `أستنتج: يتأيّن هدروكسيد الصّوديوم تأيّناً كلّيّاً في الماء، ويُعبَّر عن ذلك وفق المعادلة: ${eq('NaOH → Na⁺ + OH⁻')}. ويتأيّن هدروكسيد الأمونيوم تأيّناً جزئيّاً في الماء، ويُعبَّر عن ذلك وفق المعادلة: ${eq('NH₄OH ⇌ NH₄⁺ + OH⁻')}.`,
  },
  salt: {
    pair: true, first: 'NaClS', second: 'NaClAq', vessel: 'وعاء للتحليل الكهربائي', supply: 'منبع للتيّار المتواصل',
    steps: ['أغلق كلّاً من الدّارتين، ماذا ألاحظ؟'],
    concl: 'أستنتج: المحلول المائيّ لملح كلوريد الصّوديوم ينقل التّيّار الكهربائيّ، بسبب الأيونات الحرّة الحركةِ لكلٍّ من أيونات الصّوديوم الموجبة وأيونات الكلور السّالبة. وملح كلوريد الصّوديوم الصّلب لا ينقل التّيّار الكهربائيّ، لأنّ أيوناته مقيّدةٌ في الشّبكة البلوريّة.',
  },
  organic: {
    pair: true, first: 'NaCl', second: 'CH3', vessel: 'وعاء للتحليل الكهربائي', supply: 'منبع للتيّار المتواصل',
    steps: ['أغلق الدّارتين الكهربائيّتين. ماذا ألاحظ؟ أفسّر ذلك.'],
    concl: 'أستنتج: محاليل المركّبات العضويّة رديئة التّوصيل للتّيّار الكهربائيّ لاحتوائها على عدد قليل من الأيونات حرّة الحركة. ومحاليل المركّبات اللّاعضويّة جيّدة التّوصيل للتّيّار الكهربائيّ لاحتوائها على عدد كبير من الأيونات حرّة الحركة.',
  },
};

const CAP = {
  acid: 'أصلُ الدّارة كما في الشّكل، ثمّ أضع في وعاء فولتا محلول حمض كلور الماء وأغلق القاطعة، وألاحظ شدّة إضاءة المصباح. ثمّ أضع محلول حمض الخلّ بدلاً منه، وأقارن.',
  base: 'أصلُ الدّارة كما في الشّكل، ثمّ أضع في وعاء فولتا محلول هدروكسيد الصّوديوم وأغلق القاطعة، وألاحظ شدّة إضاءة المصباح. ثمّ أضع محلول هدروكسيد الأمونيوم بدلاً منه، وأقارن.',
  salt: 'وعاءان للتّحليل الكهربائيّ: يحوي الأوّل ملح كلوريد الصّوديوم الصّلب، ويحوي الثّاني محلولاً مائيّاً لملح كلوريد الصّوديوم. أغلق كلّاً من الدّارتين، ماذا ألاحظ؟',
  organic: 'دارتان كهربائيّتان فيهما محلولان متساويان في الحجم والتّركيز لكلٍّ من كلوريد الصّوديوم وحمض الخلّ. أغلق الدّارتين الكهربائيّتين. ماذا ألاحظ؟ أفسّر ذلك.',
};

function applyVariant(L, st) { const v = st.variant && L.variants?.[st.variant]; if (v) Object.assign(st, structuredClone(v.state)); delete st.variant; }

/** Small folded paper card standing on the table (tent card). Each line is measured and its font shrunk to fit the
 *  card width with padding; `_n` makes n a lowered subscript (CH_3COOH). Drawn at 2x for crisp text. Depth-tested, so it
 *  never covers the glassware. card.set(lines) redraws. Origin at the table, centred. */
function makeCard(lines, { w = 320, h = 110, height = .1, size = 48 } = {}) {
  const R = 2, cv = document.createElement('canvas'); cv.width = w * R; cv.height = h * R; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const FONT = '"IBM Plex Sans Arabic", "Segoe UI", sans-serif';
  const rr = (x, y, ww, hh, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + ww, y, x + ww, y + hh, r); c.arcTo(x + ww, y + hh, x, y + hh, r); c.arcTo(x, y + hh, x, y, r); c.arcTo(x, y, x + ww, y, r); c.closePath(); };
  const segs = s => { const out = []; let buf = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '_' && i + 1 < s.length) { if (buf) out.push({ t: buf }); buf = ''; out.push({ t: s[++i], sub: true }); } else buf += s[i]; } if (buf) out.push({ t: buf }); return out; };
  const fitLine = (s, cx, cy, px, maxW, weight) => {
    c.fillStyle = '#14231E'; c.textBaseline = 'middle';
    if (/[؀-ۿ]/.test(s)) {
      c.font = `${weight} ${px}px ${FONT}`; const tw = c.measureText(s).width || 1;
      if (tw > maxW) { px = Math.floor(px * maxW / tw); c.font = `${weight} ${px}px ${FONT}`; }
      c.direction = 'rtl'; c.textAlign = 'center'; c.fillText(s, cx, cy); c.direction = 'ltr'; return;
    }
    const parts = segs(s), measure = p => { let W = 0; parts.forEach(q => { c.font = `${weight} ${q.sub ? Math.round(p * .66) : p}px ${FONT}`; q.w = c.measureText(q.t).width || 0; W += q.w; }); return W; };
    let W = measure(px); if (W > maxW) { px = Math.floor(px * maxW / W); W = measure(px); }
    let x = cx - W / 2; c.textAlign = 'left';
    parts.forEach(q => { c.font = `${weight} ${q.sub ? Math.round(px * .66) : px}px ${FONT}`; c.fillText(q.t, x, q.sub ? cy + px * .28 : cy); x += q.w; });
  };
  let last = null;
  const draw = ls => {
    ls = [].concat(ls).filter(x => x); const key = ls.join('|'); if (key === last) return; last = key;
    const W = cv.width, H = cv.height, pad = 18 * R, padY = 10 * R;
    c.clearRect(0, 0, W, H);
    rr(2 * R, 2 * R, W - 4 * R, H - 4 * R, 14 * R); c.fillStyle = '#faf9f4'; c.fill();
    c.strokeStyle = 'rgba(20,35,30,.22)'; c.lineWidth = 1.5 * R; c.stroke();
    const n = Math.max(1, ls.length), lh = (H - 2 * padY) / n;
    ls.forEach((s, i) => fitLine(s, W / 2, padY + lh * (i + .5) + R, Math.round(Math.min(size * R, lh * .72)), W - 2 * pad, n > 1 && i === 0 ? 600 : 500));
    tex.needsUpdate = true;
  };
  draw(lines);
  const H = height, Wd = height * w / h, a = .36, g = new THREE.Group();
  const front = new THREE.Mesh(new THREE.PlaneGeometry(Wd, H), new THREE.MeshStandardMaterial({ map: tex, roughness: .85, alphaTest: .4 }));
  front.rotation.x = -a; front.position.set(0, H * Math.cos(a) / 2 + .003, H * Math.sin(a) / 2);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(Wd * .94, H * .94), mat(0xe9e5da, { roughness: .9, side: THREE.DoubleSide }));
  back.rotation.x = a; back.position.set(0, H * Math.cos(a) / 2, -H * Math.sin(a) / 2);
  g.add(front, back); g.set = draw;
  return g;
}

/** White + or − glyph on a transparent sprite (drawn with rectangles, no font needed). */
function signMat(sign) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
  c.fillStyle = '#ffffff'; c.fillRect(14, 27, 36, 10); if (sign > 0) c.fillRect(27, 14, 10, 36);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false });
}

/* ---------------- one circuit with its particles ---------------- */
const MAXI = 12, NMOL = 8, LAT = [4, 5, 5], R_ION = .04;
const X0 = .115, Z0 = .22, Y0 = .07;
function makeCell(S, plusM, minusM) {
  const rig = makeConductivityRig();
  rig.traverse(o => {
    const n = o.userData?.name; if (!n) return;
    if (n === 'سلك توصيل') o.userData.name = 'أسلاك توصيل';
    else if (n === 'مولّد (بطارية)') o.userData.name = S.supply;
    else if (n === 'القاطعة') o.userData.name = 'القاطعة';
    else if (n === 'بيشر (كأس زجاجية)') o.userData.name = S.vessel;
  });
  const [eN, eP] = rig.electrodes; named(eN, 'مسرى سالب (−)'); named(eP, 'مسرى موجب (+)');
  // link the switch back to the free terminal of the supply (closes the loop drawn by the rig)
  named(cable(rig, [V(-1.46, .2, -.6), V(-1.62, .45, -.15), V(-1.465, .5, .3)], 0x1e1e1e, .025), 'أسلاك توصيل');
  // − and + marks on the electrode tops, as in the figures
  const bN = textSprite('−', { size: 90, bg: '#3a3f44' }); bN.scale.setScalar(.13); bN.position.set(eN.position.x, 1.36, 0); rig.add(bN);
  const bP = textSprite('+', { size: 90, bg: '#c8342b' }); bP.scale.setScalar(.13); bP.position.set(eP.position.x, 1.36, 0); rig.add(bP);
  // solid salt filling (p154)
  const solid = named(new THREE.Mesh(new THREE.CylinderGeometry(.385, .375, .54, 36), mat(0xf4f3ef, { roughness: .95, transparent: true, opacity: .62, depthWrite: false })), 'ملح كلوريد الصّوديوم الصّلب');
  solid.position.y = .28; solid.visible = false; rig.add(solid);
  // particles
  const sph = new THREE.SphereGeometry(R_ION, 14, 10);
  const posM = mat(RED, { roughness: .35 }), negM = mat(GREY, { roughness: .35 });
  const posI = new THREE.InstancedMesh(sph, posM, MAXI), negI = new THREE.InstancedMesh(sph, negM, MAXI);
  const molA = new THREE.InstancedMesh(sph, negM, NMOL), molB = new THREE.InstancedMesh(sph, posM, NMOL);
  const nLat = LAT[0] * LAT[1] * LAT[2];
  const latP = new THREE.InstancedMesh(new THREE.SphereGeometry(.03, 10, 8), mat(RED, { roughness: .4 }), Math.ceil(nLat / 2));
  const latN = new THREE.InstancedMesh(new THREE.SphereGeometry(.038, 10, 8), mat(GREEN, { roughness: .4 }), Math.ceil(nLat / 2));
  [posI, negI, molA, molB, latP, latN].forEach(m => { m.frustumCulled = false; m.count = 0; rig.add(m); });
  const signs = [];
  for (let i = 0; i < MAXI * 2; i++) { const s = new THREE.Sprite(i < MAXI ? plusM : minusM); s.scale.setScalar(R_ION * 1.25); s.visible = false; s.renderOrder = 3; rig.add(s); signs.push(s); }
  const rnd = (a, b) => a + Math.random() * (b - a);
  const mk = sign => ({ p: V(rnd(-X0, X0), rnd(Y0, .45), rnd(-Z0, Z0)), v: V(), s: 1, sign });
  const ions = [...Array.from({ length: MAXI }, () => mk(1)), ...Array.from({ length: MAXI }, () => mk(-1))];
  const mols = Array.from({ length: NMOL }, () => ({ p: V(rnd(-X0, X0), rnd(Y0, .45), rnd(-Z0, Z0)), v: V(), a: V().randomDirection(), w: V().randomDirection() }));
  const latBase = [];
  for (let i = 0; i < LAT[0]; i++) for (let j = 0; j < LAT[1]; j++) for (let k = 0; k < LAT[2]; k++) latBase.push({ p: V((i - (LAT[0] - 1) / 2) * .075, .09 + j * .085, (k - (LAT[2] - 1) / 2) * .085), plus: (i + j + k) % 2 === 0, ph: Math.random() * 6.3 });

  const cell = { g: rig, sol: null, level: 0, obs: 0, nIon: 0, nMol: 0 };
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), SC = V(), P = V(), camL = V(), D = V();
  cell.setSolution = key => {
    cell.sol = key; cell.obs = 0;
    const s = key && SOL[key];
    const kind = s?.kind;
    cell.nIon = kind === 'strong' ? MAXI : kind === 'weak' ? 2 : 0;
    cell.nMol = kind === 'weak' ? NMOL : 0;
    negM.color.set(s?.negCol ?? GREY);
    solid.visible = kind === 'solid';
    rig.beaker.liquid.material.color.set(LIQ.water);
    named(rig.beaker.liquid, s ? s.name : 'المحلول');
    named(posI, s ? `أيونات موجبة ${s.pos}` : 'أيونات موجبة'); named(negI, s ? `أيونات سالبة ${s.neg}` : 'أيونات سالبة');
    named(molA, kind === 'weak' ? `جزيئات غير متأيّنة ${s.f}` : 'جزيئات'); named(molB, molA.userData.name);
    named(latP, 'أيونات الصّوديوم الموجبة Na⁺ مقيّدة في الشّبكة البلوريّة'); named(latN, 'أيونات الكلور السّالبة Cl⁻ مقيّدة في الشّبكة البلوريّة');
    ions.forEach(o => { o.p.set(rnd(-X0, X0), rnd(Y0, .45), rnd(-Z0, Z0)); o.v.set(0, 0, 0); o.s = 1; });
  };
  cell.kind = () => (cell.sol ? SOL[cell.sol].kind : null);
  cell.full = () => !!cell.sol && cell.level >= LEVEL * .97;
  cell.k = () => (cell.sol ? K[SOL[cell.sol].kind] * Math.min(1, cell.level / LEVEL) : 0);
  cell.update = (dt, on, time, camera) => {
    const kind = cell.kind();
    const solidOn = kind === 'solid';
    rig.beaker.setLevel(solidOn ? 0 : cell.level);
    rig.setConduct(cell.k());
    rig.update(dt, on);
    const top = cell.level * .92 - .05, show = !solidOn && cell.level > .3;
    rig.updateMatrixWorld(); camL.copy(camera.position); rig.worldToLocal(camL);
    // free ions
    const n = show ? cell.nIon : 0;
    posI.count = negI.count = n;
    let si = 0;
    for (let h = 0; h < 2; h++) for (let i = 0; i < MAXI; i++) {
      const o = ions[h * MAXI + i], sp = signs[h * MAXI + i];
      if (i >= n) { sp.visible = false; continue; }
      const dir = -o.sign;           // + ions run to the − electrode (−x), − ions to the + electrode (+x)
      if (on) o.v.x += dir * 1.2 * dt;
      o.v.x += (Math.random() - .5) * dt * 1.2; o.v.y += (Math.random() - .5) * dt * 1.2; o.v.z += (Math.random() - .5) * dt * 1.2;
      o.v.multiplyScalar(Math.max(0, 1 - dt * 1.6)); if (o.v.length() > .38) o.v.setLength(.38);
      o.p.addScaledVector(o.v, dt);
      if (o.p.y < Y0) { o.p.y = Y0; o.v.y *= -1; } if (o.p.y > top) { o.p.y = top; o.v.y = -Math.abs(o.v.y); }
      if (Math.abs(o.p.z) > Z0) { o.p.z = Math.sign(o.p.z) * Z0; o.v.z *= -1; }
      if (dir * o.p.x > X0) {
        if (on) { o.p.set(-dir * rnd(0, X0), rnd(Y0, Math.max(Y0, top)), rnd(-Z0, Z0)); o.v.set(0, 0, 0); o.s = 0; }   // reached its electrode: a new one comes in
        else { o.p.x = dir * X0; o.v.x *= -1; }
      }
      if (-dir * o.p.x > X0) { o.p.x = -dir * X0; o.v.x = Math.abs(o.v.x) * dir; }
      o.s = Math.min(1, o.s + dt * 4);
      SC.setScalar(Math.max(.001, o.s)); M4.compose(o.p, Q, SC); (h ? negI : posI).setMatrixAt(i, M4);
      D.copy(camL).sub(o.p).normalize(); sp.position.copy(o.p).addScaledVector(D, R_ION * 1.02); sp.scale.setScalar(R_ION * 1.25 * o.s); sp.visible = true; si++;
    }
    posI.instanceMatrix.needsUpdate = negI.instanceMatrix.needsUpdate = true;
    // whole molecules (weak electrolytes): wander, no drift
    const nm = show ? cell.nMol : 0; molA.count = molB.count = nm;
    for (let i = 0; i < nm; i++) {
      const m = mols[i];
      m.v.x += (Math.random() - .5) * dt; m.v.y += (Math.random() - .5) * dt; m.v.z += (Math.random() - .5) * dt; m.v.multiplyScalar(Math.max(0, 1 - dt * 1.5));
      m.p.addScaledVector(m.v, dt);
      m.p.x = Math.max(-X0, Math.min(X0, m.p.x)); m.p.y = Math.max(Y0 + .03, Math.min(Math.max(Y0 + .03, top - .03), m.p.y)); m.p.z = Math.max(-Z0, Math.min(Z0, m.p.z));
      m.a.applyAxisAngle(m.w, dt * .8).normalize();
      SC.setScalar(1);
      P.copy(m.p).addScaledVector(m.a, R_ION * .95); M4.compose(P, Q, SC); molA.setMatrixAt(i, M4);
      P.copy(m.p).addScaledVector(m.a, -R_ION * .95); M4.compose(P, Q, SC); molB.setMatrixAt(i, M4);
    }
    molA.instanceMatrix.needsUpdate = molB.instanceMatrix.needsUpdate = true;
    // crystal lattice (solid): ions only vibrate in place
    let a = 0, b = 0;
    if (solidOn) latBase.forEach(L => {
      P.copy(L.p); P.x += Math.sin(time * 9 + L.ph) * .004; P.y += Math.sin(time * 11 + L.ph * 2) * .004;
      M4.makeTranslation(P.x, P.y, P.z); if (L.plus) latP.setMatrixAt(a++, M4); else latN.setMatrixAt(b++, M4);
    });
    latP.count = a; latN.count = b; latP.instanceMatrix.needsUpdate = latN.instanceMatrix.needsUpdate = true;
    if (on && cell.full()) cell.obs += dt; else if (!on) cell.obs = Math.min(cell.obs, 1.2);
    return si;
  };
  return cell;
}

/* ---------------- the lab ---------------- */
const LAB = {
  id: 'conductivity', tab: 'ناقليّة المحاليل',
  title: 'الناقليّة الكهربائيّة للمحاليل',
  lead: 'أُغلق الدّارة الكهربائيّة وألاحظ شدّة إضاءة المصباح عندما يحوي الوعاء محاليل مختلفة، ثمّ أقارن بين ناقليّتها. الكرات الملوّنة نموذج مكبَّر للأيونات في المحلول.',
  caption: CAP.acid,
  state: { on: false, set: 'acid', sol: null },
  ctl: [],
  sw: [],
  act: [
    { l: 'أضع محلول حمض كلور الماء في وعاء فولتا', fn: 'putHCl', show: st => st.set === 'acid' },
    { l: 'أضع محلول حمض الخلّ في وعاء فولتا', fn: 'putCH3', show: st => st.set === 'acid' },
    { l: 'أضع محلول هدروكسيد الصّوديوم في وعاء فولتا', fn: 'putNaOH', show: st => st.set === 'base' },
    { l: 'أضع محلول هدروكسيد الأمونيوم في وعاء فولتا', fn: 'putNH4', show: st => st.set === 'base' },
    { l: 'قوّة الحمض', fn: 'goAcid', show: st => st.set !== 'acid' },
    { l: 'قوّة الأساس', fn: 'goBase', show: st => st.set !== 'base' },
    { l: 'الناقليّة الكهربائيّة للأملاح', fn: 'goSalt', show: st => st.set !== 'salt' },
    { l: 'المركّبات العضويّة واللّاعضويّة', fn: 'goOrganic', show: st => st.set !== 'organic' },
  ],
  goal: null,
  variants: {
    acid: { state: { set: 'acid', on: false, sol: null }, caption: CAP.acid },
    base: { state: { set: 'base', on: false, sol: null }, caption: CAP.base },
    salt: { state: { set: 'salt', on: false }, caption: CAP.salt },
    organic: { state: { set: 'organic', on: false }, caption: CAP.organic },
  },

  build(g, st, ctx) {
    applyVariant(LAB, st);
    if (!SETS[st.set]) st.set = 'acid';
    const plusM = signMat(1), minusM = signMat(-1);
    const cam = camTween(ctx);
    let root = null, cells = [], reagents = [], sel = 0, pour = null, seen = new Set(), setKey = null, stream = null;

    const clear = () => {
      if (!root) return;
      g.remove(root);
      root.traverse(o => { if (o.isSprite && (o.material === plusM || o.material === minusM)) return; o.geometry?.dispose?.(); if (o.material) [].concat(o.material).forEach(m => { if (m === plusM || m === minusM) return; m.map?.dispose?.(); m.dispose(); }); });
    };
    const mount = (moveCam) => {
      clear();
      root = new THREE.Group(); g.add(root);
      const S = SETS[st.set]; setKey = st.set; cells = []; reagents = []; sel = 0; pour = null; seen = new Set(); stream = null;
      if (!S.pair) {
        const c = makeCell(S, plusM, minusM); root.add(c.g); cells.push(c);
        if (st.sol && (st.sol === S.first || st.sol === S.second)) { c.setSolution(st.sol); c.level = LEVEL; } else { st.sol = null; c.setSolution(null); }
        // the two solutions on the bench, first on the right as the book reads
        [S.first, S.second].forEach((key, i) => {
          const b = makeBeaker({ r: .2, h: .5 }); named(b, SOL[key].name); b.setLevel(.72); b.setColor(LIQ.water);
          const home = V(i === 0 ? .75 : -.75, 0, 1.55); b.position.copy(home); b.rotation.y = Math.PI / 2; root.add(b);   // spout toward the vessel
          b.traverse(o => { o.userData.pick = key; });
          const card = makeCard(SOL[key].tag, { height: .085 }); named(card, SOL[key].name); card.position.set(home.x, 0, home.z + .34); root.add(card);
          card.traverse(o => { o.userData.pick = key; });
          reagents.push({ key, b, home, side: i === 0 ? 1 : -1 });
        });
        const plate = makeCard('', { w: 400, h: 110, height: .085 }); plate.position.set(0, 0, .74); root.add(plate); c.plate = plate;
        // the stream of liquid while pouring
        stream = new THREE.Mesh(new THREE.CylinderGeometry(.012, .016, 1, 10), liquidMat(LIQ.water)); stream.visible = false; root.add(stream);
      } else {
        [S.first, S.second].forEach((key, i) => {
          const c = makeCell(S, plusM, minusM); c.g.position.x = i === 0 ? 1.7 : -1.7; root.add(c.g);
          c.setSolution(key); c.level = LEVEL;
          c.g.traverse(o => { if (!o.userData.toggle) o.userData.cellIx = i; });
          const plate = makeCard(SOL[key].tag, { w: SOL[key].tag.length > 12 ? 620 : 320, h: 110, height: .085, size: 44 }); named(plate, SOL[key].name); plate.position.set(0, 0, .74); c.g.add(plate); c.plate = plate;
          cells.push(c);
        });
      }
      shadows(root);
      root.traverse(o => { if (o.isInstancedMesh) { o.castShadow = false; o.receiveShadow = false; } });
      if (moveCam) { const v = view(); cam.go(v.cam, v.target); ctx.setCaption?.(CAP[st.set]); }
    };
    const view = () => (SETS[st.set].pair ? { cam: [-1.0, 4.2, 8.3], target: [-1.3, .35, .3] } : { cam: [-.5, 2.5, 4.95], target: [-.8, .3, .75] });

    const put = key => {
      if (SETS[st.set].pair || pour) return;
      const c = cells[0]; if (c.sol === key && c.level >= LEVEL) return;
      const r = reagents.find(x => x.key === key); if (!r) return;
      pour = { r, t: 0, swapped: false, from: c.level };
    };
    const go = key => { if (st.set === key) return; st.set = key; st.on = false; st.sol = null; mount(true); };

    mount(false);
    const v0 = view();

    return {
      floor: 0, cam: v0.cam, target: v0.target,
      putHCl() { put('HCl'); }, putCH3() { put('CH3'); }, putNaOH() { put('NaOH'); }, putNH4() { put('NH4'); },
      goAcid() { go('acid'); }, goBase() { go('base'); }, goSalt() { go('salt'); }, goOrganic() { go('organic'); },
      onTap(hit) {
        let o = hit.object;
        while (o && o.userData.pick === undefined && o.userData.cellIx === undefined) o = o.parent;
        if (!o) return false;
        if (o.userData.pick !== undefined) { put(o.userData.pick); return true; }
        sel = o.userData.cellIx; return true;
      },
      readout() {
        const S = SETS[st.set];
        if (!S.pair) {
          const c = cells[0], s = c.sol && SOL[c.sol];
          const val = st.on && c.full() ? Math.round(K[s.kind] * 100) : 0;
          let note;
          if (pour) note = 'أضع المحلول في الوعاء...';
          else if (!s) note = S.steps[0] + ' أضغط على الكأس أو على الزرّ.';
          else if (!st.on) note = 'أغلق الدّارة بالضغط على القاطعة، وألاحظ شدّة إضاءة المصباح.';
          else if (!seen.has(c.sol)) note = 'ألاحظ شدّة إضاءة المصباح...';
          else if (seen.has(S.first) && seen.has(S.second)) note = `${DESC[s.kind]}. ${S.concl}`;
          else note = `${DESC[s.kind]}. ${c.sol === S.first ? S.steps[1] : S.steps[0]}`;
          return { cap: s ? `شدّة إضاءة المصباح: ${s.name}` : 'شدّة إضاءة المصباح', value: val, unit: '%', formula: '', note, meter: val / 100 };
        }
        const c = cells[sel] || cells[0], s = SOL[c.sol];
        const val = st.on ? Math.round(K[s.kind] * 100) : 0;
        let note;
        if (!st.on) note = S.steps[0] + ' (تُغلَق القاطعتان معاً بالضغط على إحداهما.)';
        else if (!(seen.has(S.first) && seen.has(S.second))) note = 'ألاحظ شدّة إضاءة كلٍّ من المصباحين...';
        else note = cells.map(x => `${SOL[x.sol].f === 'NaCl' && st.set === 'salt' ? SOL[x.sol].name : eq(SOL[x.sol].f)}: ${DESC[SOL[x.sol].kind]}`).join('، ') + '. ' + S.concl;
        return { cap: `شدّة إضاءة مصباح دارة ${st.set === 'salt' ? s.name : s.f}`, value: val, unit: '%', formula: '', note, meter: val / 100 };
      },
      update(dt, time) {
        if (setKey !== st.set) mount(true);   // state changed from outside (variant reopened)
        cam.update(dt);
        // pouring: the bench beaker rises over the vessel and tilts; the old solution drains first
        if (pour) {
          const p = pour, c = cells[0]; p.t += dt;
          const T1 = .75, T2 = 1.85, T3 = 2.55, b = p.r.b;
          const lift = V(p.r.side * .1, 1.13, .84), TILT = -1.12;
          if (p.t < T1) { const e = easeIO(p.t / T1); b.position.lerpVectors(p.r.home, lift, e); b.position.y += Math.sin(e * Math.PI) * .15; b.rotation.x = TILT * Math.max(0, e - .4) / .6; c.level = p.from * (1 - e); }
          else if (p.t < T2) {
            if (!p.swapped) { p.swapped = true; c.setSolution(p.r.key); st.sol = p.r.key; }
            const e = (p.t - T1) / (T2 - T1); b.position.copy(lift); b.rotation.x = TILT - .22 * Math.sin(e * Math.PI); c.level = LEVEL * easeIO(e); b.setLevel(.72 - .3 * e);
          } else if (p.t < T3) { const e = easeIO((p.t - T2) / (T3 - T2)); b.position.lerpVectors(lift, p.r.home, e); b.position.y += Math.sin(e * Math.PI) * .15; b.rotation.x = TILT * (1 - e); c.level = LEVEL; b.setLevel(.42 + .3 * e); }
          if (p.t >= T3) { b.position.copy(p.r.home); b.rotation.x = 0; b.setLevel(.72); c.level = LEVEL; pour = null; }   // back on the table, refilled for the next time
          // liquid stream from the spout down to the vessel while pouring
          if (stream) {
            const on = pour && p.t > T1 + .05 && p.t < T2 - .05;
            stream.visible = !!on;
            if (on) { b.updateMatrixWorld(); const sp = b.localToWorld(V(b.radius + .02, b.height - .02, 0)); root.worldToLocal(sp); const y1 = .02 + c.level * .92; const L = Math.max(.01, sp.y - y1); stream.scale.y = L; stream.position.set(sp.x, y1 + L / 2, sp.z); }
          }
        }
        cells.forEach(c => { c.update(dt, !!st.on, time, ctx.camera); if (c.obs > 1.2 && c.sol) seen.add(c.sol); });
        if (cells[0]?.plate && !SETS[st.set].pair) cells[0].plate.set(cells[0].sol ? SOL[cells[0].sol].tag : '');
        cells[0] && cells[0].plate && (cells[0].plate.visible = !!cells[0].sol || SETS[st.set].pair);
      },
      dispose() { clear(); plusM.map?.dispose(); plusM.dispose(); minusM.map?.dispose(); minusM.dispose(); },
    };
  },
};

export default LAB;
