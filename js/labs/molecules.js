import { THREE, RoundedBoxGeometry, V, mat, basic, named, ATOM, makeMolecule } from '../chem.js';
import { easeIO, shadows } from '../core.js';

/*
 * «ذرّة الكربون» and the hydrocarbons (book pp 164-166, 172-175, 178-181).
 * The book's activity «علبة النماذج الذرّيّة (علبة الكرات والأعواد)»: the student builds a molecule ball by ball.
 * A carbon ball has four surface electrons (p164, shown as blue dots on the ball) and therefore exactly four bonds;
 * a hydrogen ball has one. The carbons form a chain (at most three, as in every activity of the book) joined by a
 * single, double or triple shared bond. When every carbon has its four bonds the lab names the molecule and shows its
 * molecular, structural and semi-structural formulas exactly as the book prints them.
 * Variants follow the book's activities: carbon (p164), compare (p165-166), alkanes (p172-173), alkenes (p178-179),
 * alkynes (p180-181). Completed models of a sequence move to a shelf so they can be compared side by side.
 * Scene units: 1 = 10 cm. Atom sizes and colours come from ATOM in chem.js (the book's model kit colours).
 */

/* ---------------- the book's data ---------------- */
const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', n: 'ₙ', '+': '₊', '-': '₋' };
const uni = s => s.replace(/([A-Z])([0-9n+-]+)/g, (m, e, d) => e + [...d].map(c => SUB[c]).join(''));
const ltr = s => `⁦${uni(s)}⁩`;

const MOLS = {
  CH4: { name: 'الميتان', mf: 'CH4', semi: 'CH4', fam: 'alk', n: 1, b: [] },
  C2H6: { name: 'الإيتان', mf: 'C2H6', semi: 'CH3 − CH3', fam: 'alk', n: 2, b: [1] },
  C3H8: { name: 'البروبان', mf: 'C3H8', semi: 'CH3 − CH2 − CH3', fam: 'alk', n: 3, b: [1, 1] },
  C2H4: { name: 'الإيتن (الإيتلين)', mf: 'C2H4', semi: 'H2C = CH2', fam: 'ene', n: 2, b: [2] },
  C3H6: { name: 'البروبن (البروبلن)', mf: 'C3H6', semi: 'H3C − CH = CH2', fam: 'ene', n: 3, b: [1, 2] },
  C2H2: { name: 'الإيتين (الأستيلين)', mf: 'C2H2', semi: 'HC ≡ CH', fam: 'yne', n: 2, b: [3] },
  C3H4: { name: 'البروبين', mf: 'C3H4', semi: 'H3C − C ≡ CH', fam: 'yne', n: 3, b: [1, 3] },
};
const FAM = {
  alk: { name: 'الألكانات (البرافينات)', gen: 'CnH2n+2', ns: 'n = 1, 2, 3, .....',
    res: 'الألكانات: مركّبات هدروكربونيّة مشبعة جميع الرّوابط كربون − كربون مشتركة أحاديّة.',
    suf: 'تنتهي جميع أسماء مركّبات الألكانات باللّاحقة (آن).', keys: ['CH4', 'C2H6', 'C3H8'] },
  ene: { name: 'الألكنات (الأوليفينات)', gen: 'CnH2n', ns: 'n = 2, 3, 4, 5, ........',
    res: 'الألكنات: مركّبات هدروكربونيّة غير مشبعة تحوي رابطة واحدة مشتركة ثنائيّة على الأقلّ بين ذرّتين من ذرّات الكربون فيه.',
    suf: 'تستبدل باللّاحقة (آن) في أسماء الألكانات اللّاحقة (ـن) في أسماء الألكنات.', keys: ['C2H4', 'C3H6'] },
  yne: { name: 'الألكينات (الإستيلينات)', gen: 'CnH2n-2', ns: 'n = 2, 3, 4, 5, ......',
    res: 'الألكينات: مركّبات هدروكربونيّة غير مشبعة تحتوي على رابطة واحدة ثلاثيّة مشتركة على الأقلّ بين ذرّتين من ذرّات الكربون فيه.',
    suf: 'نستبدل باللّاحقة (آن) في أسماء الألكانات اللّاحقة (ين) في أسماء الألكينات.', keys: ['C2H2', 'C3H4'] },
};
const BOND = { 1: 'رابطة مشتركة أحاديّة', 2: 'رابطة مشتركة ثنائيّة', 3: 'رابطة مشتركة ثلاثيّة' };

/* structural formulas as the book draws them (grid units, y down); '' = a bond stub without an atom (p166) */
const STRUCT = {
  CH4: { a: [['C', 0, 0], ['H', -1, 0], ['H', 1, 0], ['H', 0, -1], ['H', 0, 1]], b: [[0, 1], [0, 2], [0, 3], [0, 4]] },
  C2H6: { a: [['C', 0, 0], ['C', 1, 0], ['H', -1, 0], ['H', 2, 0], ['H', 0, -1], ['H', 0, 1], ['H', 1, -1], ['H', 1, 1]], b: [[0, 1], [0, 2], [1, 3], [0, 4], [0, 5], [1, 6], [1, 7]] },
  C3H8: { a: [['C', 0, 0], ['C', 1, 0], ['C', 2, 0], ['H', -1, 0], ['H', 3, 0], ['H', 0, -1], ['H', 0, 1], ['H', 1, -1], ['H', 1, 1], ['H', 2, -1], ['H', 2, 1]], b: [[0, 1], [1, 2], [0, 3], [2, 4], [0, 5], [0, 6], [1, 7], [1, 8], [2, 9], [2, 10]] },
  C2H4: { a: [['C', 0, 0], ['C', 1, 0], ['H', -.6, -.8], ['H', -.6, .8], ['H', 1.6, -.8], ['H', 1.6, .8]], b: [[0, 1, 2], [0, 2], [0, 3], [1, 4], [1, 5]] },
  C3H6: { a: [['C', 0, 0], ['C', 1, 0], ['C', 2, 0], ['H', -1, 0], ['H', 0, -1], ['H', 0, 1], ['H', 1, 1], ['H', 2.6, -.8], ['H', 2.6, .8]], b: [[0, 1], [1, 2, 2], [0, 3], [0, 4], [0, 5], [1, 6], [2, 7], [2, 8]] },
  C2H2: { a: [['H', -1, 0], ['C', 0, 0], ['C', 1, 0], ['H', 2, 0]], b: [[0, 1], [1, 2, 3], [2, 3]] },
  C3H4: { a: [['C', 0, 0], ['C', 1, 0], ['C', 2, 0], ['H', -1, 0], ['H', 0, -1], ['H', 0, 1], ['H', 3, 0]], b: [[0, 1], [1, 2, 3], [0, 3], [0, 4], [0, 5], [2, 6]] },
  b1: { a: [['C', 0, 0], ['C', 1, 0], ['', -.8, 0], ['', 1.8, 0], ['', 0, -.7], ['', 0, .7], ['', 1, -.7], ['', 1, .7]], b: [[0, 1], [0, 2], [1, 3], [0, 4], [0, 5], [1, 6], [1, 7]] },
  b2: { a: [['C', 0, 0], ['C', 1, 0], ['', -.8, 0], ['', 1.8, 0], ['', 0, -.7], ['', 1, -.7]], b: [[0, 1, 2], [0, 2], [1, 3], [0, 4], [1, 5]] },
  b3: { a: [['C', 0, 0], ['C', 1, 0], ['', -.8, 0], ['', 1.8, 0]], b: [[0, 1, 3], [0, 2], [1, 3]] },
};

const KIT = 'أستعمل علبة النّماذج الذرّيّة (علبة الكرات والأعواد): الكرة السوداء تمثّل ذرّة الكربون، والكرة البيضاء تمثّل ذرّة الهيدروجين، والعود يمثّل رابطة مشتركة. أنقر على ذرّة كربون لأختارها، وعلى ذرّة هيدروجين لأعيدها إلى العلبة، وعلى الرابطة بين ذرّتي كربون لأغيّر نوعها.';
const SETS = {
  free: {
    title: 'علبة النماذج الذرّيّة', lead: KIT,
    caption: 'أبني جزيئاً: أضيف ذرّات الكربون والهيدروجين حتى ترتبط كلّ ذرّة كربون بأربع روابط، فيظهر اسم الجزيء وصيغه.',
    steps: null,
  },
  carbon: {
    title: 'ذرّة الكربون', lead: 'لذرّة الكربون أربع إلكترونات سطحيّة، تظهر على الكرة نقاطاً زرقاء. ' + KIT,
    caption: 'أضيف ذرّة كربون، وألاحظ عدد الإلكترونات السّطحيّة لذرّة الكربون، ثم أضيف ذرّات الهيدروجين.',
    steps: [{ t: 'أضيف ذرّة كربون، ثم ألاحظ عدد الإلكترونات السّطحيّة لذرّة الكربون، وأمثّل ذرّة الكربون حسب لويس.', want: 'C' }],
  },
  compare: {
    title: 'أنواع الرّوابط المشتركة بين ذرّات الكربون', lead: KIT,
    caption: 'أشكّل نماذج جزيئات الإيتان والإيتلين والأستيلين، ثم أقارن بينها من حيث عدد الرّوابط المشتركة بين ذرّتي الكربون.',
    steps: [
      { t: 'أشكّل نموذجاً لجزيء غاز الإيتان.', want: 'C2H6' },
      { t: 'أشكّل نموذجاً لجزيء غاز الإيتلين.', want: 'C2H4' },
      { t: 'أشكّل نموذجاً لجزيء غاز الأستيلين.', want: 'C2H2' },
      { t: 'أقارن بين النّماذج السّابقة من حيثُ عدد الرّوابط المشتركة بين ذرّتي الكربون، ثم أرسم الرّوابط المشتركة بين ذرّات الكربون الممثّلة للنّماذج السّابقة بخطوط صغيرة.', end: 'bonds' },
    ],
  },
  alkanes: {
    title: 'الألكانات (البرافينات)', lead: KIT,
    caption: 'أشكّل جزيئاً من ذرّة كربون واحدة، ثم من ذرّتين، ثم من ثلاث ذرّات، وأكتب الصّيغة المجملة والصّيغة المنشورة لكلّ منها.',
    steps: [
      { t: 'آخذ كرة تمثّل ذرّة كربون وأربع كرات تمثّل الهدروجين، وأشكّل منها جزيئاً، ثمّ أكتب الصّيغة المجملة لهذا الجزيء، ثمّ الصّيغة المنشورة له.', want: 'CH4' },
      { t: 'أكرّر الخطوات من أجل ذرّتي كربون وستّ ذرّات هدروجين.', want: 'C2H6' },
      { t: 'أكرّر الخطوات من أجل ثلاث ذرّات كربون وثماني ذرّات هدروجين.', want: 'C3H8' },
      { t: 'أستنتج', end: 'alk' },
    ],
  },
  alkenes: {
    title: 'الألكنات (الأوليفينات)', lead: KIT,
    caption: 'أشكّل جزيئاً يحوي رابطة مشتركة ثنائيّة: أضيف ذرّات الكربون، ثم أغيّر نوع الرابطة بينها، ثم أكمل بذرّات الهيدروجين.',
    steps: [
      { t: 'آخذ كرتين تمثّلان ذرّتي كربون وأربع كرات تمثّل الهيدروجين، وأشكّل منها جزيئاً يحوي رابطة مشتركة ثنائيّة، أكتب الصّيغة المنشورة لهذا الجزيء، ثمّ الصّيغة المجملة له.', want: 'C2H4' },
      { t: 'آخذ ثلاث كرات تمثّل ذرّات الكربون وستّ كرات تمثّل ذرّات الهدروجين وأشكّل منها جزيئاً يحوي رابطة مشتركة ثنائيّة، أكتب الصّيغة المنشورة لهذا الجزيء، ثمَّ الصّيغة المجملة له.', want: 'C3H6' },
      { t: 'أستنتج', end: 'ene' },
    ],
  },
  alkynes: {
    title: 'الألكينات (الإستيلينات)', lead: KIT,
    caption: 'أشكّل جزيئاً يحوي رابطة مشتركة ثلاثيّة: أضيف ذرّات الكربون، ثم أغيّر نوع الرابطة بينها، ثم أكمل بذرّات الهيدروجين.',
    steps: [
      { t: 'آخذ كرتين تمثّلان ذرّتي كربون وكرتين تمثّلان ذرّتي الهيدروجين، وأشكّل منها جزيئاً يحوي رابطة مشتركة ثلاثيّة، أكتب الصّيغة المنشورة لهذا الجزيء، ثمّ الصّيغة المجملة له.', want: 'C2H2' },
      { t: 'آخذ ثلاث كرات تمثّل ذرّات الكربون وأربع كرات تمثّل ذرّات الهدروجين وأشكّل منها جزيئاً يحوي رابطة مشتركة ثلاثيّة، أكتب الصّيغة المنشورة لهذا الجزيء، ثمَّ الصّيغة المجملة له.', want: 'C3H4' },
      { t: 'أستنتج', end: 'yne' },
    ],
  },
};
const VARIANTS = Object.fromEntries(['carbon', 'compare', 'alkanes', 'alkenes', 'alkynes'].map(k => [k, { state: { set: k, step: 0, shelf: [] }, caption: SETS[k].caption }]));
let S = null;
const cur = () => SETS[S?.set] || SETS.free;

/* ---------------- geometry of a carbon chain ---------------- */
const TET = Math.acos(-1 / 3), LCC = { 1: 1.0, 2: .9, 3: .84 }, LCH = .74, Z = V(0, 0, 1);
const cSum = (m, i) => (i > 0 ? m.b[i - 1] : 0) + (i < m.n - 1 ? m.b[i] : 0);
const nbN = (m, i) => (i > 0 ? 1 : 0) + (i < m.n - 1 ? 1 : 0);
const sigma = (m, i) => nbN(m, i) + 4 - cSum(m, i);   // number of bond directions: 4 tetrahedral, 3 planar, 2 linear
/** positions of the carbons (centred) and the free bond directions (sockets) of every carbon */
function layout(m) {
  const C = [], Sk = [];
  if (!m.n) return { C, S: Sk };
  const ang = i => ({ 2: Math.PI, 3: 2 * Math.PI / 3 })[sigma(m, i)] ?? TET;
  C.push(V());
  if (m.n >= 2) {
    const bend = m.n === 3 ? Math.PI - ang(1) : 0; let a = bend / 2;
    C.push(C[0].clone().add(V(Math.cos(a), Math.sin(a), 0).multiplyScalar(LCC[m.b[0]])));
    if (m.n === 3) { a -= bend; C.push(C[1].clone().add(V(Math.cos(a), Math.sin(a), 0).multiplyScalar(LCC[m.b[1]]))); }
  }
  const cen = C.reduce((s, p) => s.add(p), V()).multiplyScalar(1 / C.length); C.forEach(p => p.sub(cen));
  for (let i = 0; i < m.n; i++) {
    const nb = []; if (i > 0) nb.push(C[i - 1].clone().sub(C[i]).normalize()); if (i < m.n - 1) nb.push(C[i + 1].clone().sub(C[i]).normalize());
    const sg = sigma(m, i), free = 4 - cSum(m, i), d = [];
    if (free > 0) {
      if (!nb.length) {
        d.push(V(0, 1, 0));
        for (let k = 0; k < 3; k++) { const f = k * 2 * Math.PI / 3 + Math.PI / 6; d.push(V(Math.sin(TET) * Math.cos(f), Math.cos(TET), Math.sin(TET) * Math.sin(f))); }
      } else if (nb.length === 1) {
        const n1 = nb[0], e1 = V().crossVectors(Z, n1).normalize();
        const far = i === 0 ? C[2] : C[m.n - 3];   // the carbon two bonds away keeps the chain zig-zag (staggered)
        if (far && i !== 1 && V().crossVectors(n1, far.clone().sub(C[i])).z > 1e-6) e1.negate();
        const e2 = V().crossVectors(n1, e1).normalize();
        if (sg === 4) for (let k = 0; k < 3; k++) { const f = k * 2 * Math.PI / 3; d.push(n1.clone().multiplyScalar(Math.cos(TET)).addScaledVector(e1, Math.sin(TET) * Math.cos(f)).addScaledVector(e2, Math.sin(TET) * Math.sin(f))); }
        else if (sg === 3) [1, -1].forEach(s => d.push(n1.clone().multiplyScalar(-.5).addScaledVector(e1, s * Math.sin(Math.PI / 3))));
        else d.push(n1.clone().negate());
      } else {
        const b = nb[0].clone().add(nb[1]).negate().normalize(), p = V().crossVectors(nb[0], nb[1]).normalize();
        if (sg === 4) [1, -1].forEach(s => d.push(b.clone().multiplyScalar(Math.cos(TET / 2)).addScaledVector(p, s * Math.sin(TET / 2))));
        else d.push(b);
      }
    }
    Sk.push(d.slice(0, free).map(v => v.normalize()));
  }
  return { C, S: Sk };
}
function identify(m, hc) {
  if (!m.n) return null;
  for (let i = 0; i < m.n; i++) if (hc[i] < 4 - cSum(m, i)) return null;
  const b = m.b.join(',');
  const k = m.n === 1 ? 'CH4' : m.n === 2 ? ({ 1: 'C2H6', 2: 'C2H4', 3: 'C2H2' })[b]
    : ({ '1,1': 'C3H8', '1,2': 'C3H6', '2,1': 'C3H6', '1,3': 'C3H4', '3,1': 'C3H4' })[b];
  return k || 'other';
}

/* ---------------- canvas drawing (formula card, labels) ---------------- */
const AR = (px, w = 500) => `${w} ${px}px "IBM Plex Sans Arabic", sans-serif`;
const MF = px => `${px}px "Times New Roman", "Cambria Math", serif`;
const INK = '#14231E', GREEN = '#0F4A3C', MUTED = '#6E7A75', DOT = '#2a7bbf';
function arText(c, s, x, y, px, { col = INK, w = 500, align = 'right' } = {}) {
  c.font = AR(px, w); c.fillStyle = col; c.direction = 'rtl'; c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillText(s, x, y);
  return c.measureText(s).width;
}
function wrap(c, s, x, y, maxW, px, lh, o = {}) {
  c.font = AR(px, o.w || 500); let line = '';
  for (const word of s.split(' ')) {
    const t = line ? line + ' ' + word : word;
    if (line && c.measureText(t).width > maxW) { arText(c, line, x, y, px, o); y += lh; line = word; } else line = t;
  }
  if (line) { arText(c, line, x, y, px, o); y += lh; }
  return y;
}
/** chemical formula with subscripts (digits, n, + and - after an element letter), drawn left to right */
function chemTokens(s) { const out = []; s.replace(/([A-Z])([0-9n+-]*)|([^A-Z]+)/g, (m, e, d, o) => { if (e) { out.push([e, 0]); if (d) out.push([d.replace('-', '−'), 1]); } else out.push([o, 0]); return m; }); return out; }
function chemWidth(c, s, px) { return chemTokens(s).reduce((w, [t, sub]) => { c.font = MF(sub ? px * .64 : px); return w + c.measureText(t).width; }, 0); }
function chem(c, s, x, y, px, { col = INK, align = 'left' } = {}) {
  const w = chemWidth(c, s, px); let X = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
  c.direction = 'ltr'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = col;
  for (const [t, sub] of chemTokens(s)) { c.font = MF(sub ? px * .64 : px); c.fillText(t, X, y + (sub ? px * .24 : 0)); X += c.measureText(t).width; }
  return w;
}
function drawStruct(c, S_, cx, cy, u, px) {
  const xs = S_.a.map(a => a[1]), ys = S_.a.map(a => a[2]);
  const ox = cx - (Math.min(...xs) + Math.max(...xs)) / 2 * u, oy = cy - (Math.min(...ys) + Math.max(...ys)) / 2 * u;
  const P = S_.a.map(([e, x, y]) => ({ e, x: ox + x * u, y: oy + y * u }));
  c.strokeStyle = INK; c.lineWidth = Math.max(2, px * .06); c.lineCap = 'round';
  for (const [i, j, o = 1] of S_.b) {
    const A = P[i], B = P[j], dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
    const ra = A.e ? px * .42 : 0, rb = B.e ? px * .42 : 0;
    for (let k = 0; k < o; k++) {
      const off = (k - (o - 1) / 2) * px * .2;
      c.beginPath(); c.moveTo(A.x + ux * ra - uy * off, A.y + uy * ra + ux * off); c.lineTo(B.x - ux * rb - uy * off, B.y - uy * rb + ux * off); c.stroke();
    }
  }
  c.font = MF(px); c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'ltr';
  P.forEach(p => p.e && c.fillText(p.e, p.x, p.y + px * .04));
  c.textBaseline = 'alphabetic';
}
function labelSprite({ w = 640, h = 150, height = .24 } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(height * w / h, height, 1);
  s.set = (l1, l2) => {
    c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(245,246,244,.93)'; c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, 26); c.fill();
    c.font = AR(l2 ? 44 : 50, 700); c.fillStyle = GREEN; c.textAlign = 'center'; c.direction = 'rtl'; c.textBaseline = 'middle'; c.fillText(l1, w / 2, l2 ? h * .34 : h / 2);
    if (l2) { c.font = AR(36, 500); c.fillStyle = INK; c.fillText(l2, w / 2, h * .72); }
    tex.needsUpdate = true;
  };
  return s;
}

/* ---------------- the lab ---------------- */
function buildLab(g, st, ctx) {
  const set = cur();
  const steps = set.steps;
  const M = new THREE.Group(); M.position.set(0, 1.75, .25); g.add(M);
  const geo = { C: new THREE.SphereGeometry(ATOM.C.r, 32, 20), H: new THREE.SphereGeometry(ATOM.H.r, 28, 18), stick: new THREE.CylinderGeometry(.045, .045, 1, 12), dot: new THREE.SphereGeometry(.042, 12, 8) };
  const mats = { C: mat(ATOM.C.c, { roughness: .35 }), H: mat(ATOM.H.c, { roughness: .35 }), stick: mat(0xbfc4c7, { roughness: .4 }), dot: mat(0x2a7bbf, { roughness: .4 }) };

  /* ---- the kit «علبة النماذج الذرّيّة (علبة الكرات والأعواد)» ---- */
  const KITN = 'علبة النّماذج الذرّيّة (علبة الكرات والأعواد)';
  const tray = named(new THREE.Group(), KITN); tray.position.set(0, 0, 2.15); g.add(tray);
  const TW = 3.4, TD = 1.36;
  tray.add(named(new THREE.Mesh(new RoundedBoxGeometry(TW, .16, TD, 4, .05), mat(0xc4c9cc, { roughness: .55 })), KITN)).children[0].position.y = .08;
  const wallM = mat(0xd5d9db, { roughness: .5 });
  for (const x of [-TW / 2 + .03, -TW / 4, 0, TW / 4, TW / 2 - .03]) { const w = new THREE.Mesh(new THREE.BoxGeometry(.04, .14, TD - .04), wallM); w.position.set(x, .23, 0); tray.add(named(w, KITN)); }
  for (const z of [-TD / 2 + .03, 0, TD / 2 - .03]) { const w = new THREE.Mesh(new THREE.BoxGeometry(TW - .04, .14, .04), wallM); w.position.set(0, .23, z); tray.add(named(w, KITN)); }
  const COMP = [
    { k: 'C', col: ATOM.C.c, r: .12, name: 'كرات سوداء تمثّل ذرّات الكربون', x: -1.275, z: -.34 },
    { k: 'C', col: ATOM.C.c, r: .12, name: 'كرات سوداء تمثّل ذرّات الكربون', x: -.425, z: -.34 },
    { k: 'H', col: ATOM.H.c, r: .085, name: 'كرات بيضاء تمثّل ذرّات الهيدروجين', x: .425, z: -.34 },
    { k: 'H', col: ATOM.H.c, r: .085, name: 'كرات بيضاء تمثّل ذرّات الهيدروجين', x: 1.275, z: -.34 },
    { k: 'stick', col: 0xbfc4c7, name: 'الأعواد (تمثّل الروابط المشتركة)', x: -1.275, z: .34 },
    { k: 'o', col: ATOM.O.c, r: .1, name: 'كرات تمثّل ذرّات عناصر أخرى', x: -.425, z: .34 },
    { k: 'o', col: ATOM.N.c, r: .1, name: 'كرات تمثّل ذرّات عناصر أخرى', x: .425, z: .34 },
    { k: 'o', col: ATOM.S.c, r: .1, name: 'كرات تمثّل ذرّات عناصر أخرى', x: 1.275, z: .34 },
  ];
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion();
  COMP.forEach((cp, ci) => {
    const n = cp.k === 'stick' ? 14 : 10;
    const im = named(new THREE.InstancedMesh(cp.k === 'stick' ? new THREE.CylinderGeometry(.03, .03, .55, 8) : new THREE.SphereGeometry(cp.r, 16, 12), mat(cp.col, { roughness: .4 }), n), cp.name);
    for (let i = 0; i < n; i++) {
      const rx = ((i * 37 + ci * 11) % 97) / 97 - .5, rz = ((i * 53 + ci * 7) % 89) / 89 - .5;
      if (cp.k === 'stick') { q4.setFromAxisAngle(Z, Math.PI / 2).premultiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rx * .5)); m4.compose(V(cp.x + rx * .12, .2 + (i % 4) * .03, cp.z + rz * .5), q4, V(1, 1, 1)); }
      else { const layer = i < 6 ? 0 : 1; m4.makeTranslation(cp.x + rx * (.72 - 2 * cp.r), .16 + cp.r + layer * cp.r * 1.4, cp.z + rz * (.52 - 2 * cp.r)); }
      im.setMatrixAt(i, m4);
    }
    im.castShadow = true; tray.add(im);
    if (cp.k === 'C' || cp.k === 'H') {
      const hit = named(new THREE.Mesh(new THREE.BoxGeometry(.8, .45, .6), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })), cp.name);
      hit.position.set(cp.x, .3, cp.z); hit.userData.kind = 'tray' + cp.k; tray.add(hit);
    }
  });
  const trayPos = k => { const p = V(k === 'C' ? -.85 : .85, .55, 2.15 - .34); g.updateMatrixWorld(true); return M.worldToLocal(g.localToWorld(p)); };

  /* ---- the formula card ---- */
  const CW = 2.7, CH = 2.1;
  const card = named(new THREE.Group(), 'بطاقة الصيغ'); card.position.set(3.0, 1.95, -.45); card.rotation.y = -.38; g.add(card);
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = Math.round(1024 * CH / CW); const c2 = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const back = new THREE.Mesh(new RoundedBoxGeometry(CW + .14, CH + .14, .06, 3, .03), mat(0x5d6468, { roughness: .5, metalness: .3 })); card.add(back);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), new THREE.MeshBasicMaterial({ map: tex })); face.position.z = .032; card.add(face);
  const legM = mat(0x5d6468, { roughness: .5, metalness: .3 });
  [-1, 1].forEach(s => { const l = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 2.0 - CH / 2 + .2, 10), legM); l.position.set(s * CW * .4, -(2.0 - CH / 2 + .2) / 2 - CH / 2 + .1, -.02); card.add(l); });
  let cardSig = '';
  const W = cv.width, H = cv.height;
  const paint = (sig, fn) => { if (sig === cardSig) return; cardSig = sig; c2.setTransform(1, 0, 0, 1, 0, 0); c2.fillStyle = '#fbf6fa'; c2.fillRect(0, 0, W, H); c2.fillStyle = '#e8d9e6'; c2.fillRect(0, 0, W, 14); fn(c2); tex.needsUpdate = true; };
  const RX = W - 48;
  const cardMol = key => paint('mol' + key, c => {
    const m = MOLS[key];
    arText(c, m.name, RX, 92, 60, { col: GREEN, w: 700 });
    arText(c, FAM[m.fam].name, RX, 146, 34, { col: MUTED });
    let w = arText(c, 'الصّيغة المجملة:', RX, 222, 38, { w: 600 }); chem(c, m.mf, RX - w - 28, 224, 50, { align: 'right' });
    w = arText(c, 'الصّيغة نصف المنشورة:', RX, 296, 38, { w: 600 }); chem(c, m.semi, RX - w - 28, 298, 50, { align: 'right' });
    arText(c, 'الصّيغة المنشورة:', RX, 372, 38, { w: 600 });
    drawStruct(c, STRUCT[key], W / 2, 560, key.startsWith('C3') ? 118 : 128, 52);
  });
  const cardStep = (n, total, text, status) => paint(`step${n}|${text}|${status}`, c => {
    arText(c, n ? `خطوات التّجربة (${n} من ${total})` : 'أبني جزيئاً', RX, 86, 46, { col: GREEN, w: 700 });
    let y = wrap(c, text, RX, 168, W - 110, 40, 60);
    y = Math.max(y + 20, 420);
    arText(c, status, RX, y, 36, { col: INK, w: 600 });
    c.fillStyle = DOT; c.beginPath(); c.arc(RX - 12, y + 66, 12, 0, 7); c.fill();
    wrap(c, 'النقاط الزرقاء: إلكترونات سطحيّة لم تشارك بعد في رابطة.', RX - 40, y + 78, W - 140, 32, 46, { col: MUTED });
  });
  const cardCarbon = () => paint('carbon', c => {
    arText(c, 'أستنتج:', RX, 80, 46, { col: GREEN, w: 700 });
    arText(c, 'التوزّع الإلكتروني لذرّة الكربون', RX, 150, 36);
    const bx = 240, by = 250; c.strokeStyle = INK; c.lineWidth = 3;
    [52, 96].forEach(r => { c.beginPath(); c.arc(bx, by, r, 0, 7); c.stroke(); });
    c.fillStyle = '#7fb83a'; c.beginPath(); c.arc(bx, by, 22, 0, 7); c.fill();
    c.fillStyle = DOT; [[0, -52], [0, 52], [0, -96], [0, 96], [-96, 0], [96, 0]].forEach(([x, y]) => { c.beginPath(); c.arc(bx + x, by + y, 9, 0, 7); c.fill(); });
    chem(c, 'C', bx + 92, by + 128, 36);
    arText(c, 'عدد الإلكترونات السَّطحيّة لذرّة الكربون (4)', RX, 260, 36);
    arText(c, 'تمثيل رمز ذرّة الكربون حسب لويس', RX, 330, 36);
    const lx = 690, ly = 420; chem(c, 'C', lx, ly + 18, 64, { align: 'center' });
    c.fillStyle = INK; [[0, -58], [0, 44], [-52, -6], [52, -6]].forEach(([x, y]) => { c.beginPath(); c.arc(lx + x, ly + y, 7, 0, 7); c.fill(); });
    wrap(c, 'نموذج ذرّة الكربون المتميّز بأربع إلكترونات سطحيّة في السّويّة الرئيسيّة الثّانية، يجعلها تميل للتّشارك بسهولة، وذلك من أجل تحقيق قاعدة الثّمانيّة.', RX, 540, W - 100, 36, 54);
  });
  const cardBonds = () => paint('bonds', c => {
    arText(c, 'أستنتج:', RX, 80, 46, { col: GREEN, w: 700 });
    arText(c, 'أنواع الرّوابط المشتركة بين ذرّات الكربون:', RX, 150, 38, { w: 600 });
    [['b1', 1, 280], ['b2', 2, 470], ['b3', 3, 640]].forEach(([k, o, y]) => { arText(c, BOND[o], RX, y + 12, 40); drawStruct(c, STRUCT[k], 270, y, 110, 50); });
  });
  const cardFam = fk => paint('fam' + fk, c => {
    const f = FAM[fk];
    arText(c, 'نتيجة:', RX, 80, 46, { col: GREEN, w: 700 });
    let y = wrap(c, f.res, RX, 150, W - 100, 36, 54);
    const w = arText(c, 'الصّيغة العامّة لسلاسلها المفتوحة:', RX, y + 16, 36, { w: 600 }); chem(c, f.gen, RX - w - 24, y + 18, 46, { align: 'right' });
    chem(c, f.ns, RX - w - 24, y + 76, 34, { align: 'right', col: MUTED });
    y = wrap(c, f.suf, RX, y + 150, W - 100, 34, 50, { col: MUTED });
    f.keys.forEach((k, i) => { const yy = y + 40 + i * 66; arText(c, MOLS[k].name, RX, yy, 38, { w: 600 }); chem(c, MOLS[k].mf, 330, yy, 46, { align: 'right' }); chem(c, MOLS[k].semi, 360, yy, 40); });
  });
  const cardOther = () => paint('other', c => {
    arText(c, 'جزيء لم يرد في الكتاب', RX, 92, 52, { col: GREEN, w: 700 });
    wrap(c, 'في نماذج الكتاب تكون بين ذرّات الكربون رابطة مشتركة ثنائيّة واحدة أو ثلاثيّة واحدة على الأكثر. أنقر على إحدى الرابطتين بين ذرّات الكربون لأغيّر نوعها.', RX, 190, W - 100, 38, 58);
  });

  /* ---- shelf for the completed models of the sequence ---- */
  const SLOT = i => V(-1.75 + i * 1.75, 3.85, -1.45);
  const shelf = [];
  const shelfBoard = named(new THREE.Mesh(new RoundedBoxGeometry(5.4, .08, .8, 3, .03), mat(0xb08a5a, { roughness: .7 })), 'رفّ النماذج');
  shelfBoard.position.set(0, 3.38, -1.45); shelfBoard.visible = false; g.add(shelfBoard);
  function shelfModel(key, from) {
    const m = MOLS[key], L = layout({ n: m.n, b: m.b });
    const atoms = [], bonds = [];
    L.C.forEach(p => atoms.push({ el: 'C', p: [p.x, p.y, p.z] }));
    L.C.forEach((p, i) => L.S[i].forEach(d => { const q = p.clone().addScaledVector(d, LCH); bonds.push([i, atoms.length, 1]); atoms.push({ el: 'H', p: [q.x, q.y, q.z] }); }));
    m.b.forEach((o, i) => bonds.push([i, i + 1, o]));
    const grp = makeMolecule(atoms, bonds); named(grp, m.name);     const i = shelf.length, to = SLOT(i);
    const lab = labelSprite(); lab.set(m.name, st.set === 'compare' ? BOND[Math.max(1, ...m.b)] : uni(m.mf)); lab.position.copy(to).add(V(0, -.62, .5)); g.add(lab);
    grp.scale.setScalar(from ? .9 : .42); grp.position.copy(from || to); g.add(grp);
    shelf.push({ key, grp, lab, tw: from ? { from: from.clone(), k: 0 } : null, to });
    shelfBoard.visible = true;
  }
  (st.shelf || []).forEach(k => MOLS[k] && shelfModel(k));

  /* ---- the molecule being built ---- */
  const mol = { n: 0, b: [] }, hyd = [], carb = [], leaving = [];
  let lay = layout(mol), sel = -1, msg = null, carbonSeen = false, morph = st.space ? 1 : 0;
  const sticks = [], dots = [];
  const ring = named(new THREE.Mesh(new THREE.TorusGeometry(.36, .016, 8, 48), basic(0xd4b896, { opacity: .95 })), 'ذرّة الكربون المختارة'); ring.visible = false; M.add(ring);
  const say = t => { msg = { t, k: 4 }; };
  const newAtom = el => { const o = named(new THREE.Mesh(geo[el], mats[el]), ATOM[el].name); o.userData.kind = el; o.castShadow = true; M.add(o); return o; };
  const fly = (o, to, { arc = 0, dur = .45, pop = false, done = null } = {}) => { o.userData.tw = { from: o.position.clone(), to: to.clone(), k: 0, arc, dur, pop, done }; };
  const aim = (o, p) => { const w = o.userData.tw; if (w) { if (w.done) return; w.to.copy(p); } else if (o.position.distanceToSquared(p) > 1e-6) fly(o, p); };
  function relayout() {
    lay = layout(mol);
    carb.forEach((o, i) => aim(o, lay.C[i]));
    hyd.forEach((arr, i) => arr.forEach((o, j) => aim(o, lay.C[i].clone().addScaledVector(lay.S[i][j], LCH))));
    st.nC = mol.n; sync();
  }
  const freeOf = i => 4 - cSum(mol, i) - hyd[i].length;
  function dropH(i, j = hyd[i].length - 1) {
    const o = hyd[i].splice(j, 1)[0]; if (!o) return;
    o.userData.arrive = false; fly(o, trayPos('H'), { arc: .8, dur: .6, done: () => { M.remove(o); leaving.splice(leaving.indexOf(o), 1); } }); leaving.push(o);
  }
  function fitH(i) { let k = 0; while (hyd[i].length > 4 - cSum(mol, i)) { dropH(i); k++; } return k; }
  function addCarbon() {
    if (mol.n >= 3) return say('في تجارب الكتاب لا يزيد عدد ذرّات الكربون في الجزيء على ثلاث ذرّات.');
    let back = 0;
    if (mol.n) { const last = mol.n - 1; mol.b.push(1); mol.n++; back = fitH(last); } else mol.n = 1;
    hyd.push([]);
    const o = newAtom('C'); o.position.copy(trayPos('C')); o.userData.arrive = true; carb.push(o); sel = mol.n - 1;
    relayout(); const t = lay.C[mol.n - 1]; fly(o, t, { arc: 1.1, dur: .75, pop: true });
    if (back) say('لكلّ ذرّة كربون أربع روابط فقط، فعادت ذرّة هيدروجين إلى العلبة لترتبط ذرّة الكربون الجديدة مكانها.');
    if (mol.n === 1) carbonSeen = true;
  }
  function addHydrogen() {
    if (!mol.n) return say('أبدأ بذرّة كربون: آخذ كرة سوداء من العلبة.');
    let i = sel >= 0 && sel < mol.n && freeOf(sel) > 0 ? sel : -1;
    if (i < 0) for (let k = 0; k < mol.n; k++) if (freeOf(k) > 0) { i = k; break; }
    if (i < 0) return say('ارتبطت كلّ ذرّة كربون بأربع روابط، فلا مكان لذرّة هيدروجين أخرى.');
    const o = newAtom('H'); o.position.copy(trayPos('H')); o.userData.arrive = true; hyd[i].push(o);
    relayout(); fly(o, lay.C[i].clone().addScaledVector(lay.S[i][hyd[i].length - 1], LCH), { arc: 1.0, dur: .7, pop: true });
  }
  function setBond(j, wanted) {
    if (j < 0 || j >= mol.b.length) return false;
    const old = mol.b[j]; mol.b[j] = wanted;
    for (const i of [j, j + 1]) if (cSum(mol, i) > 4) { mol.b[j] = old; return false; }
    let back = 0; for (const i of [j, j + 1]) back += fitH(i);
    relayout();
    if (back) say(`أصبحت بين ذرّتي الكربون ${BOND[wanted]}، ولكلّ ذرّة كربون أربع روابط فقط، فعادت ذرّات الهيدروجين الزائدة إلى العلبة.`);
    else say(`أصبحت بين ذرّتي الكربون ${BOND[wanted]}.`);
    return true;
  }
  function cycleBond(j) {
    if (mol.n < 2) return say('أضيف ذرّة كربون ثانية أولاً، ثم أغيّر نوع الرابطة بين ذرّتي الكربون.');
    if (j === undefined) j = sel > 0 ? sel - 1 : 0;
    for (let s = 1; s <= 3; s++) { const o = (mol.b[j] + s - 1) % 3 + 1; if (o === mol.b[j]) break; if (setBond(j, o)) return; }
    say('لا تستطيع ذرّة الكربون أن تكوّن أكثر من أربع روابط.');
  }
  function clearAll(toTray = true) {
    carb.concat(...hyd).forEach(o => {
      if (!toTray) { M.remove(o); return; }
      o.userData.arrive = false; fly(o, trayPos(o.userData.kind), { arc: .8, dur: .6, done: () => { M.remove(o); leaving.splice(leaving.indexOf(o), 1); } }); leaving.push(o);
    });
    carb.length = 0; hyd.length = 0; mol.n = 0; mol.b = []; sel = -1; relayout();
  }

  /* ---- sticks and free-electron dots follow the atoms every frame ---- */
  const stick = i => { while (sticks.length <= i) { const s = named(new THREE.Mesh(geo.stick, mats.stick), 'عود (رابطة مشتركة)'); s.castShadow = true; M.add(s); sticks.push(s); } return sticks[i]; };
  const dot = i => { while (dots.length <= i) { const d = named(new THREE.Mesh(geo.dot, mats.dot), 'إلكترون سطحيّ لم يشارك بعد في رابطة'); M.add(d); dots.push(d); } return dots[i]; };
  const A = V(), B = V(), D = V(), side = V(), UPv = V(0, 1, 0);
  function placeSticks() {
    let n = 0; const sp = morph > .98, th = 1 - morph;
    const put = (a, b, o, kind, j) => {
      if (a.userData.arrive || b.userData.arrive) return;
      A.copy(a.position); B.copy(b.position); D.subVectors(B, A); const L = D.length(); if (L < 1e-4) return;
      const gr = easeIO(Math.min(a.userData.grow ?? 1, b.userData.grow ?? 1));   // a new bond grows out of the carbon
      side.crossVectors(D, Z); if (side.lengthSq() < 1e-6) side.set(0, 1, 0); side.normalize();
      for (let k = 0; k < o; k++) {
        const s = stick(n++); s.visible = !sp; s.userData.kind = kind; s.userData.j = j;
        s.position.copy(A).addScaledVector(D, gr / 2).addScaledVector(side, (k - (o - 1) / 2) * .1); s.scale.set(th, Math.max(.001, L * gr), th);
        s.quaternion.setFromUnitVectors(UPv, D.clone().normalize());
        s.userData.name = BOND[o];
      }
    };
    for (let j = 0; j < mol.n - 1; j++) put(carb[j], carb[j + 1], mol.b[j], 'bond', j);
    hyd.forEach((arr, i) => arr.forEach(h => put(carb[i], h, 1, 'bondH', i)));
    for (let k = n; k < sticks.length; k++) sticks[k].visible = false;
    let m = 0;
    for (let i = 0; i < mol.n; i++) {
      const o = carb[i]; if (o.userData.arrive) continue;
      const dirs = lay.S[i] || [];
      for (let k = hyd[i].length; k < dirs.length; k++) { const d = dot(m++); d.visible = !sp; d.scale.setScalar(th); d.position.copy(o.position).addScaledVector(dirs[k], ATOM.C.r * (1 + 1.1 * easeIO(morph)) + .03); }
    }
    for (let k = m; k < dots.length; k++) dots[k].visible = false;
  }

  /* ---- steps, card and readout ---- */
  const step = () => steps ? steps[Math.min(st.step || 0, steps.length - 1)] : null;
  const built = () => identify(mol, hyd.map(a => a.length));
  const satisfied = () => { const s = step(); if (!s || s.end) return false; if (s.want === 'C') return carbonSeen; return built() === s.want; };
  function sync() {
    const can = !!(steps && satisfied() && (st.step || 0) < steps.length - 1);
    if (can !== st.canNext || st.nC !== mol.n) { st.canNext = can; st.nC = mol.n; ctx.repaint?.(); }
  }
  const counts = () => `ذرّات الكربون: ${mol.n}      ذرّات الهيدروجين: ${hyd.reduce((s, a) => s + a.length, 0)}`;
  const freeTotal = () => { let k = 0; for (let i = 0; i < mol.n; i++) k += freeOf(i); return k; };
  function updateCard() {
    const s = step(), k = built();
    if (s?.end === 'bonds') return cardBonds();
    if (s?.end) return cardFam(s.end);
    if (k && k !== 'other') return cardMol(k);
    if (k === 'other') return cardOther();
    if (st.set === 'carbon' && carbonSeen) return cardCarbon();
    if (s) return cardStep((st.step || 0) + 1, steps.filter(x => !x.end).length, s.t, counts());
    cardStep(0, 0, 'أضيف ذرّات الكربون والهيدروجين، وأغيّر نوع الرابطة بين ذرّتي الكربون، حتى ترتبط كلّ ذرّة كربون بأربع روابط.', counts());
  }
  relayout();
  const t0 = { rot: 0 };

  return {
    floor: 0, cam: [-.2, 3.7, 10.2], target: [-.45, 1.95, 0],   // content centred in the right 73% of the canvas
    addC() { addCarbon(); },
    addH() { addHydrogen(); },
    bond() { cycleBond(); },
    reset() { clearAll(); },
    next() {
      if (!steps || !satisfied() || (st.step || 0) >= steps.length - 1) return;
      const k = built();
      if (k && MOLS[k] && st.set !== 'carbon') {
        M.updateMatrixWorld(true); const from = M.getWorldPosition(V());
        st.shelf = [...(st.shelf || []), k]; shelfModel(k, from); clearAll(false);
      }
      st.step = (st.step || 0) + 1; msg = null; sync();
    },
    onTap(hit) {
      let o = hit.object; while (o && o !== g && !o.userData.kind) o = o.parent;
      const kind = o?.userData.kind; if (!kind) return false;
      if (kind === 'trayC') { addCarbon(); return true; }
      if (kind === 'trayH') { addHydrogen(); return true; }
      if (kind === 'C') { const i = carb.indexOf(o); if (i >= 0) { sel = i; say(`اخترت ذرّة الكربون ${i + 1}: تُضاف إليها ذرّة الهيدروجين التالية.`); } return true; }
      if (kind === 'H') { for (let i = 0; i < hyd.length; i++) { const j = hyd[i].indexOf(o); if (j >= 0) { dropH(i, j); relayout(); say('أعدت ذرّة الهيدروجين إلى العلبة.'); return true; } } return true; }
      if (kind === 'bond') { cycleBond(o.userData.j); return true; }
      return false;
    },
    readout() {
      const s = step(), k = built();
      let note;
      if (msg) note = msg.t;
      else if (s?.end === 'bonds') note = 'في الإيتان رابطة مشتركة أحاديّة بين ذرّتي الكربون، وفي الإيتلين رابطة مشتركة ثنائيّة، وفي الأستيلين رابطة مشتركة ثلاثيّة.';
      else if (s?.end) note = `${FAM[s.end].res} الصّيغة العامّة لسلاسلها المفتوحة: ${ltr(FAM[s.end].gen)}`;
      else if (k && MOLS[k]) {
        const m = MOLS[k];
        note = `${m.name}: الصّيغة المجملة ${ltr(m.mf)}، والصّيغة نصف المنشورة ${ltr(m.semi)}.`;
        if (s && s.want !== 'C') note += s.want === k ? (st.canNext ? ' أحسنت، هذا هو الجزيء المطلوب. أنتقل إلى الخطوة التالية.' : ' أحسنت، هذا هو الجزيء المطلوب.') : ' ليس هذا الجزيء المطلوب في هذه الخطوة.';
      } else if (k === 'other') note = 'لم يرد هذا الجزيء في الكتاب: أغيّر نوع إحدى الرابطتين بين ذرّات الكربون.';
      else if (!mol.n) note = s ? s.t : 'أضغط «أضيف ذرّة كربون» أو أنقر على الكرات السوداء في العلبة.';
      else if (st.set === 'carbon' && mol.n === 1 && !hyd[0].length) note = 'عدد الإلكترونات السّطحيّة لذرّة الكربون (4): تميل ذرّة الكربون للتّشارك بها مع إلكترونات ذرّات أخرى.';
      else note = `النموذج غير مكتمل: عدد الإلكترونات السّطحيّة التي لم تشارك بعد في رابطة (النقاط الزرقاء) ${ltr(String(freeTotal()))}.`;
      return { cap: 'عدد ذرّات الكربون في الجزيء', value: mol.n, unit: '', formula: 'n', note, meter: mol.n / 3 };
    },
    update(dt) {
      dt = Math.min(dt, .05);
      if (msg && (msg.k -= dt) <= 0) msg = null;
      // smooth morph between ball-and-stick (mf = 0) and space-filling (mf = 1)
      morph += ((st.space ? 1 : 0) - morph) * Math.min(1, dt * 5); if (Math.abs(morph - (st.space ? 1 : 0)) < .002) morph = st.space ? 1 : 0;
      const all = carb.concat(...hyd, leaving), sp = 1 + 1.1 * easeIO(morph);
      for (const o of all) {
        const w = o.userData.tw;
        if (w) {
          w.k = Math.min(1, w.k + dt / w.dur); const e = easeIO(w.k);
          o.position.lerpVectors(w.from, w.to, e); o.position.y += Math.sin(Math.PI * e) * w.arc;
          if (w.k >= 1) { o.userData.tw = null; if (w.pop) { o.userData.pulse = 0; o.userData.grow = 0; } o.userData.arrive = false; w.done?.(); }
        }
        let s = sp;
        // the click: a soft damped bounce when the ball snaps onto its stick
        if (o.userData.pulse !== undefined && o.userData.pulse < .7) { const t = o.userData.pulse += dt; s *= 1 + .2 * Math.exp(-t * 7) * Math.sin(t * 26); }
        if (o.userData.grow !== undefined && o.userData.grow < 1) o.userData.grow = Math.min(1, o.userData.grow + dt / .22);
        o.scale.setScalar(s);
      }
      placeSticks();
      // the finished molecule turns slowly so it can be seen from every side; while building it faces the student
      const done = !!built();
      if (done) t0.rot += dt * .45; else t0.rot += (Math.round(t0.rot / (2 * Math.PI)) * 2 * Math.PI - t0.rot) * Math.min(1, dt * 3);
      M.rotation.y = t0.rot;
      if (sel >= 0 && sel < mol.n && mol.n > 1 && !carb[sel].userData.arrive) {
        ring.visible = morph < .5; ring.position.copy(carb[sel].position);
        ring.quaternion.copy(M.quaternion).invert().multiply(ctx.camera.quaternion);
      } else ring.visible = false;
      shelf.forEach(sh => {
        if (sh.tw) { sh.tw.k = Math.min(1, sh.tw.k + dt / .9); const e = easeIO(sh.tw.k); sh.grp.position.lerpVectors(sh.tw.from, sh.to, e); sh.grp.position.y += Math.sin(Math.PI * e) * .6; sh.grp.scale.setScalar(.9 + (.42 - .9) * e); if (sh.tw.k >= 1) sh.tw = null; }
        sh.grp.rotation.y += dt * .3;
        sh.grp.children.forEach(ch => { if (sh.grp.balls.includes(ch)) ch.scale.setScalar(sp); else { ch.scale.x = ch.scale.z = 1 - morph; ch.visible = morph < .98; } });
      });
      sync(); updateCard();
    },
  };
}

export default {
  id: 'molecules', tab: 'النماذج الذرّيّة',
  get title() { return cur().title; },
  get lead() { return cur().lead; },
  get caption() { return cur().caption; },
  state: { set: 'free', step: 0, shelf: [], space: false, nC: 0, canNext: false },
  variants: VARIANTS,
  ctl: [],
  sw: [{ k: 'space', l: 'نموذج ملء الفراغ' }],
  act: [
    { l: 'أضيف ذرّة كربون', fn: 'addC' },
    { l: 'أضيف ذرّة هيدروجين', fn: 'addH' },
    { l: 'أغيّر نوع الرابطة', fn: 'bond', show: st => st.nC >= 2 },
    { l: 'الخطوة التالية', fn: 'next', show: st => !!st.canNext },
    { l: 'أفكّ النموذج', fn: 'reset' },
  ],
  goal: null,
  build(g, st, ctx) {
    if (st.variant && VARIANTS[st.variant]) { Object.assign(st, structuredClone(VARIANTS[st.variant].state)); delete st.variant; }
    S = st; st.canNext = false; st.nC = 0;
    const sim = buildLab(g, st, ctx);
    shadows(g);
    return sim;
  },
};
