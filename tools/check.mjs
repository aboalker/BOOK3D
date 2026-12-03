// Headless check for labs, pop-ups and hints (no browser needed).
// Usage (from the BOOK3D folder):
//   node tools/check.mjs lab js/labs/torque.js
//   node tools/check.mjs popups js/popups/u2a.js
//   node tools/check.mjs hints js/hints/u2a.js
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const threeUrl = pathToFileURL(path.join(root, 'vendor/three.module.js')).href;
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if (spec === 'three') return { url: ${JSON.stringify(threeUrl)}, shortCircuit: true };
  return next(spec, ctx);
}`));

// minimal DOM stubs
// anything a canvas call returns (gradients, image data...) is a harmless chainable stub
const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : any), apply: () => any });
const noop = () => any;
const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
ctx2d.measureText = s => ({ width: String(s).length * 10 });
const fakeEl = () => ({ width: 0, height: 0, style: {}, getContext: () => ctx2d, addEventListener: noop, removeEventListener: noop, setPointerCapture: noop, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) });
globalThis.document = { createElement: fakeEl, createElementNS: fakeEl };
globalThis.window = globalThis; globalThis.self = globalThis;
globalThis.requestAnimationFrame = noop;

const [kind, file] = process.argv.slice(2);
const mod = (await import(pathToFileURL(path.resolve(root, file)).href)).default;
const THREE = await import(threeUrl);
const fail = m => { console.error('FAIL:', m); process.exitCode = 1; };
const ar = s => typeof s === 'string' && /[؀-ۿ]/.test(s);

function countMeshes(o) { let n = 0; o.traverse(c => { if (c.isMesh || c.isLine || c.isPoints || c.isSprite) n++; }); return n; }
function names(o) { const s = new Set(); o.traverse(c => { if (c.userData?.name) s.add(c.userData.name); }); return [...s]; }

if (kind === 'lab') {
  for (const k of ['id', 'tab', 'title', 'lead', 'caption', 'state']) if (mod[k] === undefined) fail('missing ' + k);
  const canvas = fakeEl();
  const camera = new THREE.PerspectiveCamera(40, 1.4, .1, 200);
  const scene = new THREE.Scene();
  const disp = [];
  const lctx = { canvas, camera, scene, renderer: null, controls: { enabled: true, target: new THREE.Vector3(), update: noop }, raycast: () => [], consumeClick: () => false, onDispose: f => disp.push(f), repaint: noop };
  const st = structuredClone(mod.state);
  const variants = process.argv.slice(4);
  for (const variant of [undefined, ...variants]) {
    const g = new THREE.Group(); scene.add(g);
    if (variant !== undefined) st.variant = variant;
    const sim = mod.build(g, st, lctx);
    if (!sim || typeof sim.update !== 'function' || typeof sim.readout !== 'function') fail('build() must return update + readout');
    for (let i = 0; i < 300; i++) sim.update(1 / 60, i / 60);
    // drive every control to its extremes
    for (const c of mod.ctl || []) for (const v of [c.min, c.max, (c.min + c.max) / 2]) { st[c.k] = v; for (let i = 0; i < 5; i++) sim.update(1 / 60, i / 60); const r = sim.readout(); if (r && typeof r.value === 'number' && !Number.isFinite(r.value)) fail(`readout NaN at ${c.k}=${v}`); }
    for (const a of mod.act || []) { if (typeof sim[a.fn] !== 'function') fail('act fn missing: ' + a.fn); else { sim[a.fn](); for (let i = 0; i < 120; i++) sim.update(1 / 60, i / 60); } }
    const r = sim.readout();
    console.log(`variant=${variant ?? '-'} meshes=${countMeshes(g)} readout=`, JSON.stringify(r));
    console.log('part names:', names(g).join(' | '));
    scene.remove(g);
  }
  [mod.title, mod.lead, mod.caption, mod.tab].forEach(s => ar(s) || fail('non-Arabic text: ' + s));
  console.log('ctl:', (mod.ctl || []).map(c => c.k + ':' + c.l).join(', '));
} else if (kind === 'popups') {
  for (const [pg, list] of Object.entries(mod)) for (const p of list) {
    if (!(p.u >= 0 && p.u <= 1 && p.v >= 0 && p.v <= 1 && p.w > 0 && p.w <= 1)) fail(`p${pg} bad u/v/w`);
    const g = new THREE.Group(); const s = p.w * 3;
    const a = p.build(g, s);
    for (let i = 0; i < 200; i++) a?.update?.(1 / 60, i / 60);
    const n = countMeshes(g); if (n > 150) fail(`p${pg} ${p.label}: ${n} meshes (>150)`);
    const box = new THREE.Box3().setFromObject(g); const sz = box.getSize(new THREE.Vector3());
    console.log(`p${pg} ${p.label} lab=${p.lab || '-'} meshes=${n} size=${sz.x.toFixed(2)}x${sz.y.toFixed(2)}x${sz.z.toFixed(2)} (s=${s.toFixed(2)}) names: ${names(g).join(' | ')}`);
  }
} else if (kind === 'hints') {
  let total = 0;
  for (const [pg, list] of Object.entries(mod)) for (const q of list) {
    total++;
    if (!q.t || !q.p) fail(`p${pg} missing t/p`);
    if (!Array.isArray(q.h) || q.h.length !== 3) fail(`p${pg} "${q.t}" needs exactly 3 hints`);
    if (q.c && (typeof q.ca !== 'number' || q.ca < 0 || q.ca >= q.c.length)) fail(`p${pg} "${q.t}" bad ca`);
    if (q.a !== undefined && typeof q.a !== 'number') fail(`p${pg} "${q.t}" a must be a number`);
    if (q.c && !['صحيحة','خاطئة'].includes(q.c[q.ca]) && q.h.some(h => q.c[q.ca] && q.c[q.ca].length > 3 && h.includes(q.c[q.ca]))) fail(`p${pg} "${q.t}" a hint quotes the correct choice`);
    if (q.a !== undefined && q.a !== 0 && q.h.some(h => new RegExp(`(^|[^\\d.])${String(q.a).replace('.', '\\.')}([^\\d.]|$)`).test(h.replace(/<[^>]+>/g, '')))) console.warn(`WARN p${pg} "${q.t}" a hint contains the answer number ${q.a}`);
  }
  console.log('pages:', Object.keys(mod).join(','), 'questions:', total);
}
