/*
 * app.js - the book engine (flat book, zoom, pen, hints drawer, lab runtime, public API).
 * Content (pages, lessons, labs, hint files) is NOT here: it lives in js/books/phys9.js.
 *
 * Map of this file (search for the banner text to jump):
 *   CONTENT MAP            loads hint files into HINTS
 *   BOOK                   layout(), render(), setHalf() page flags, preload()
 *   --- 3D book            set3D(), state3d(), renderActs() (the flag pills above the 3D book)
 *   --- page curl          beginFlip/setProgress/finishFlip, flip(dir), goTo(n)
 *   --- zoom               applyZoom, zoomAround, resetZoom, toast()
 *   --- one pointer system stage gestures: drag-flip, pan, pinch, double-tap
 *   --- teacher pen        ink canvas
 *   --- bridge             notify() -> ZidniBridge / parent.postMessage; window.ZidniBook API
 *   HINTS                  parseNum(), openHints(page): cards, choices, numeric answer check (3% tolerance,
 *                          power-of-ten slip, reversed sign, zero answers)
 *   3D LAB RUNTIME         ensureLab() scene, setMode(id) builds a lab, buildSide() side panel from the lab's
 *                          ctl/sw/act, paintSide(), readout(), loop(), openLab(id, variant) applies `variants`
 *   START                  first render, URL params (?page ?plain ?view ?lab ?selftest)
 * Docs: docs/ARCHITECTURE.md, docs/CHANGE-GUIDE.md.
 */
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';
import { sci, easeIO, partName } from './core.js';
import { createBook3D } from './book3d.js';
import { MAXP, LESSONS, TOC, PAGE_LAB, LABS, HINT_FILES, POPUP_FILES, loadAll } from './books/phys9.js';

/* ======================= CONTENT MAP: js/books/phys9.js ======================= */
const HINTS = {};
loadAll(HINT_FILES).then(rs => {
  rs.forEach(r => { if (r.status === 'fulfilled') Object.assign(HINTS, r.value.default); else console.warn(r.reason); });
  render();
});

/* ======================= BOOK ======================= */
const $ = s => document.querySelector(s);
const R = $('#R'), L = $('#L'), curl = $('#curl'), book = $('#book'), stage = $('#stage'), zoomEl = $('#zoom');
const params = new URLSearchParams(location.search);
let page = Math.min(MAXP, Math.max(1, +params.get('page') || 8));
let single = false, hd = false, F = null;
const NS = 30;
const src = n => `./${hd ? 'pages-hd' : 'pages'}/p${n}.jpg`;
const warm = new Set(); // preload neighbours only (the book has 100+ pages)
function preload(p) { for (let i = p - 3; i <= p + 4; i++) if (i >= 1 && i <= MAXP && !warm.has(i)) { warm.add(i); const im = new Image(); im.src = `./pages/p${i}.jpg`; } }
$('#pgMax').textContent = MAXP;
const css = v => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(v));
const plain = () => document.body.classList.contains('plain');
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const toLatin = s => String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.');
const ease = { io: easeIO, out: t => 1 - Math.pow(1 - t, 3) };

// table of contents
$('#lesson').innerHTML = '<option value="" hidden>الفهرس</option>' + TOC.map(([g, items]) => `<optgroup label="${g}">${items.map(([p, t]) => `<option value="${p}">${t}</option>`).join('')}</optgroup>`).join('');

function layout() {
  const phone = innerWidth <= 760 || innerHeight <= 520;
  const wasSingle = single;
  single = innerWidth < innerHeight || innerWidth < 560;
  document.body.classList.toggle('single', single);
  const top = phone ? (innerHeight <= 520 ? 46 : 50) : 64, bar = phone ? (innerHeight <= 520 ? 68 : 78) : 96;
  const aw = innerWidth - (phone ? 28 : 150), ah = innerHeight - top - bar - (phone ? 46 : 70);
  let h = ah, w = h * .75; const n = single ? 1 : 2;
  if (n * w > aw) { w = aw / n; h = w / .75; }
  document.documentElement.style.setProperty('--pw', w + 'px');
  document.documentElement.style.setProperty('--ph', h + 'px');
  sizeInk(); resetZoom(false);
  if (wasSingle !== single && !F) render();
}
addEventListener('resize', () => { if (!F) layout(); });

function setImg(el, n) { const im = el.querySelector('img'); const ok = n >= 1 && n <= MAXP; im.style.visibility = ok ? 'visible' : 'hidden'; if (ok) im.src = src(n); im.dataset.n = n; }
function setHalf(el, n) {
  setImg(el, n);
  const tabs = el.querySelector('.tabs'); tabs.innerHTML = '';
  const lab = PAGE_LAB[n];
  if (lab) { const b = document.createElement('button'); b.className = 'tab lab'; b.textContent = lab[2] || 'المختبر'; b.onclick = () => openLab(lab[0], lab[1]); tabs.append(b); }
  if (HINTS[n]?.length) { const b = document.createElement('button'); b.className = 'tab hint'; b.textContent = 'تلميحات'; b.onclick = () => openHints(n); tabs.append(b); }
}
function render() {
  if (single) setHalf(R, page);
  else { const s = Math.floor(page / 2); setHalf(R, 2 * s); setHalf(L, 2 * s + 1); }
  $('#pgIn').value = page;
  const ls = LESSONS.find(l => page >= l.from && page <= l.to); $('#lessonName').textContent = ls ? ls.name : '';
  params.set('page', page); history.replaceState(null, '', '?' + params.toString());
  notify({ type: 'page', page });
  if (b3d?.on) b3d.show(state3d());
  renderActs(); preload(page);
}

/* --- 3D book with pop-ups --- */
let b3d = null;
const POPUPS = {};
function state3d(p = page) {
  const s = Math.floor(p / 2), R = 2 * s >= 1 ? 2 * s : null, L = 2 * s + 1 <= MAXP ? 2 * s + 1 : null;
  return { L, R, page: p, focus: single ? (p % 2 ? -1 : 1) : 0 };
}
function renderActs() {
  const box = $('#pageActs'); if (!box) return;
  const pgs = single ? [page] : (() => { const s = Math.floor(page / 2); return [2 * s, 2 * s + 1].filter(n => n >= 1 && n <= MAXP); })();
  box.innerHTML = '';
  pgs.forEach(n => {
    const lab = PAGE_LAB[n], has = HINTS[n]?.length; if (!lab && !has) return;
    const d = document.createElement('div'); d.className = 'pa'; d.textContent = `ص ${n}`;
    if (lab) { const b = document.createElement('button'); b.className = 'l'; b.textContent = lab[2] || 'المختبر'; b.onclick = () => openLab(lab[0], lab[1]); d.append(b); }
    if (has) { const b = document.createElement('button'); b.className = 'h'; b.textContent = 'تلميحات'; b.onclick = () => openHints(n); d.append(b); }
    box.append(d);
  });
}
function set3D(v) {
  if (v && !b3d) {
    try {
      b3d = createBook3D({ host: stage, src: n => `./pages-hd/p${n}.jpg`, maxPage: MAXP, onOpenLab: id => openLab(id) });
      b3d.setPopups(POPUPS); window.ZidniBook.book3d = b3d;
    } catch (err) { console.error(err); toast('جهازك لا يدعم العرض ثلاثي الأبعاد'); return; }
  }
  if (v) { resetZoom(false); document.body.classList.add('b3d'); b3d.enable(state3d()); }
  else { document.body.classList.remove('b3d'); b3d?.disable(); }
  $('#pop3d').classList.toggle('on', v);
  params.set('view', v ? '3d' : 'flat'); history.replaceState(null, '', '?' + params.toString());
}
loadAll(POPUP_FILES).then(rs => {
  rs.forEach(r => { if (r.status === 'fulfilled') Object.assign(POPUPS, r.value.default); else console.warn(r.reason); });
  if (b3d?.on) b3d.enable(state3d());
});

/* --- page curl: the turning leaf is cut into thin hinged strips so the paper bends --- */
function beginFlip(dir) {
  if (F) return false;
  const W = css('--pw'), H = css('--ph'), w = W / NS;
  let fN, bN = null, startP = 0, targetP = 1, next;
  if (single) {
    next = page + dir; if (next < 1 || next > MAXP) return false;
    if (dir > 0) { fN = page; setImg(R, next); } else { fN = next; startP = 1; targetP = 0; }
  } else {
    const s = Math.floor(page / 2), ns = s + dir;
    if (ns < 0 || 2 * ns > MAXP) return false;
    next = Math.max(1, 2 * ns);
    if (dir > 0) { fN = 2 * s + 1; bN = 2 * s + 2; setImg(L, 2 * s + 3); } else { fN = 2 * s; bN = 2 * s - 1; setImg(R, 2 * s - 2); }
  }
  clearInk(); closeHints();
  const geo = single ? 1 : dir;
  curl.innerHTML = ''; curl.style.display = 'block'; curl.style.opacity = 1;
  let parent = curl; const strips = [];
  const paper = 'linear-gradient(90deg,#ECEEEA,#F5F6F4)';   // Zidni paper (--z-paper) for a blank back
  for (let k = 0; k < NS; k++) {
    const s = document.createElement('div'); s.className = 'strip';
    s.style.width = (w + .9) + 'px';
    if (geo > 0) { s.style.left = (-w) + 'px'; s.style.transformOrigin = `${w}px 50%`; }
    else { s.style.left = (k ? w : 0) + 'px'; s.style.transformOrigin = '0 50%'; }
    const fx = geo > 0 ? -(W - (k + 1) * w) : -(k * w);
    const bx = geo > 0 ? -(k * w) : -(W - (k + 1) * w);
    const outer = k === NS - 1;
    const rad = geo > 0 ? (outer ? '9px 0 0 9px' : '0') : (outer ? '0 9px 9px 0' : '0');
    const radB = geo > 0 ? (outer ? '0 9px 9px 0' : '0') : (outer ? '9px 0 0 9px' : '0');
    const back = bN ? `background-image:url(${src(bN)});background-size:${W}px ${H}px;background-position:${bx}px 0` : `background:${paper}`;
    s.innerHTML = `<div class="sf" style="background-image:url(${src(fN)});background-size:${W}px ${H}px;background-position:${fx}px 0;border-radius:${rad}"><i class="sh"></i></div><div class="sb" style="${back};border-radius:${radB}"><i class="sh"></i></div>`;
    parent.appendChild(s); parent = s;
    const sh = s.querySelectorAll('.sh'); strips.push({ el: s, f: sh[0], b: sh[1] });
  }
  F = { dir, geo, next, strips, p: startP, startP, targetP, castTo: single ? null : (dir > 0 ? R : L), castFrom: single ? R : (dir > 0 ? L : R) };
  document.body.classList.add('flipping');
  setProgress(startP);
  return true;
}
function setProgress(p) {
  F.p = p;
  const A = 180 * p, c = 64 * Math.sin(Math.PI * p);
  let prev = 0;
  F.strips.forEach((s, k) => {
    const phi = Math.min(180, Math.max(0, A + c * Math.pow(k / (NS - 1), 1.65)));
    s.el.style.transform = `rotateY(${F.geo * (phi - prev)}deg)`; prev = phi;
    const cs = Math.cos(phi * Math.PI / 180);
    s.f.style.opacity = (.5 * (1 - Math.max(0, cs)) ** 1.2).toFixed(3);
    s.b.style.opacity = (.5 * (1 - Math.max(0, -cs)) ** 1.2).toFixed(3);
  });
  if (single) curl.style.opacity = Math.min(1, (1 - p) * 3.2).toFixed(3);
  if (F.castTo) F.castTo.querySelector('.cast').style.opacity = (Math.sin(Math.PI * p) * (p > .5 ? 1 : p * 2) * .85).toFixed(3);
  F.castFrom.querySelector('.cast').style.opacity = ((1 - p) * Math.min(1, p * 6) * .7).toFixed(3);
}
function finishFlip(success, kind = 'io') {
  const p0 = F.p, target = success ? F.targetP : F.startP;
  const dur = Math.max(180, (kind === 'io' ? 1150 : 650) * Math.abs(target - p0));
  const t0 = performance.now(); let done = false;
  const end = () => {
    if (done) return; done = true;
    if (success) page = F.next;
    curl.style.display = 'none'; curl.innerHTML = '';
    R.querySelector('.cast').style.opacity = 0; L.querySelector('.cast').style.opacity = 0;
    F = null; render(); document.body.classList.remove('flipping');
  };
  const tick = now => { if (done) return; const t = Math.min(1, (now - t0) / dur); setProgress(p0 + (target - p0) * ease[kind](t)); if (t < 1) requestAnimationFrame(tick); else end(); };
  requestAnimationFrame(tick); setTimeout(end, dur + 400);
}
let turning3d = false;
function flip(dir) {
  if (F || turning3d) return;
  if (b3d?.on) {
    const next = single ? page + dir : Math.max(1, 2 * (Math.floor(page / 2) + dir));
    if (next < 1 || next > MAXP) return;
    const a = state3d(page), b = state3d(next);
    if (a.L === b.L && a.R === b.R) { page = next; render(); return; }
    turning3d = true; closeHints();
    b3d.turn(dir, b).then(() => { turning3d = false; page = next; render(); });
    return;
  }
  if (zoom.s > 1.01) resetZoom(true);
  if (plain() || reduced()) {
    const next = single ? page + dir : Math.max(1, 2 * (Math.floor(page / 2) + dir));
    if (next >= 1 && next <= MAXP && (single || 2 * (Math.floor(page / 2) + dir) <= MAXP)) { page = next; clearInk(); render(); }
    return;
  }
  if (beginFlip(dir)) finishFlip(true, 'io');
}
function goTo(n) {
  n = Math.max(1, Math.min(MAXP, n | 0));
  const cur = single ? page : Math.floor(page / 2), tgt = single ? n : Math.floor(n / 2);
  if (tgt === cur || b3d?.on) { page = n; return render(); }
  if (Math.abs(tgt - cur) === 1 && !plain()) { if (beginFlip(tgt - cur)) { F.next = n; finishFlip(true, 'io'); } return; }
  clearInk(); page = n; render(); resetZoom(false);
  if (!plain()) book.animate([{ opacity: .35 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' });
}

/* --- zoom: double-tap/double-click a paragraph, pinch, wheel; drag to pan --- */
const zoom = { s: 1, x: 0, y: 0 };
function applyZoom(anim) {
  zoomEl.classList.toggle('anim', !!anim);
  zoomEl.style.transform = `translate(${zoom.x}px,${zoom.y}px) scale(${zoom.s})`;
  const z = zoom.s > 1.01; document.body.classList.toggle('zoomed', z);
  $('#zoomPlus').setAttribute('d', z ? 'M8 10.5h5' : 'M10.5 8v5M8 10.5h5');
  $('#zoomBtn').classList.toggle('on', z);
  const wantHd = zoom.s > 1.3;
  if (wantHd !== hd) { hd = wantHd; [R, L].forEach(el => { const n = +el.querySelector('img').dataset.n; if (n) setImg(el, n); }); }
}
function clampZoom() {
  const r = stage.getBoundingClientRect();
  zoom.x = Math.min(0, Math.max(r.width - r.width * zoom.s, zoom.x));
  zoom.y = Math.min(0, Math.max(r.height - r.height * zoom.s, zoom.y));
}
function zoomAround(cx, cy, s, anim, center) {
  const r = stage.getBoundingClientRect();
  const u = (cx - r.left - zoom.x) / zoom.s, v = (cy - r.top - zoom.y) / zoom.s;
  zoom.s = Math.min(4, Math.max(1, s));
  if (center) { zoom.x = r.width / 2 - u * zoom.s; zoom.y = r.height / 2 - v * zoom.s; }
  else { zoom.x = cx - r.left - u * zoom.s; zoom.y = cy - r.top - v * zoom.s; }
  if (zoom.s <= 1.01) { zoom.s = 1; zoom.x = 0; zoom.y = 0; }
  clampZoom(); applyZoom(anim);
}
function resetZoom(anim) { zoom.s = 1; zoom.x = 0; zoom.y = 0; applyZoom(anim); }
let zoomTool = false, hintTimer = 0;
function toast(t) { const el = $('#zoomHint'); el.textContent = t; el.classList.add('show'); clearTimeout(hintTimer); hintTimer = setTimeout(() => el.classList.remove('show'), 2600); }
function setZoomTool(v) { zoomTool = v; document.body.classList.toggle('zoomtool', v); if (v) toast('اضغط على الفقرة التي تريد تكبيرها'); }
$('#zoomBtn').onclick = () => {
  if (b3d?.on) { if (b3d.isZoomed()) b3d.resetView(); else { b3d.armZoom(); toast('اضغط على الفقرة التي تريد قراءتها'); } return; }
  if (zoom.s > 1.01) { resetZoom(true); setZoomTool(false); } else setZoomTool(!zoomTool);
};
$('#readBack').onclick = () => b3d?.resetView();

/* --- one pointer system for the stage: turn pages, pan, pinch, double-tap --- */
const ptrs = new Map(); let gesture = null, lastTap = null;
stage.addEventListener('pointerdown', e => {
  if (e.target.closest('.tab') || b3d?.on) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
  stage.setPointerCapture?.(e.pointerId);
  if (ptrs.size === 2) {
    if (gesture?.type === 'flip' && gesture.on) return;
    const [a, b] = [...ptrs.values()];
    gesture = { type: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), s0: zoom.s, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    return;
  }
  if (zoom.s > 1.01) gesture = { type: 'pan', x: e.clientX, y: e.clientY, moved: false };
  else if (!F && !plain()) {
    const r = book.getBoundingClientRect();
    gesture = { type: 'flip', x0: e.clientX, dir: single ? 0 : (e.clientX < r.left + r.width / 2 ? 1 : -1), on: false };
  } else gesture = { type: 'tap' };
});
stage.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  p.x = e.clientX; p.y = e.clientY;
  if (!gesture) return;
  if (gesture.type === 'pinch' && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    zoomAround(mx, my, gesture.s0 * d / gesture.d0, false, false);
    zoom.x += mx - gesture.mx; zoom.y += my - gesture.my; gesture.mx = mx; gesture.my = my; clampZoom(); applyZoom(false);
  } else if (gesture.type === 'pan') {
    zoom.x += e.clientX - gesture.x; zoom.y += e.clientY - gesture.y; gesture.x = e.clientX; gesture.y = e.clientY;
    if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > 6) gesture.moved = true;
    clampZoom(); applyZoom(false);
  } else if (gesture.type === 'flip') {
    const dx = e.clientX - gesture.x0;
    if (!gesture.on) {
      if (Math.abs(dx) < 10) return;
      const dir = single ? (dx > 0 ? 1 : -1) : gesture.dir;
      if (Math.sign(dx) !== dir || !beginFlip(dir)) { gesture = { type: 'tap', moved: true }; return; }
      gesture.on = true; gesture.dir = dir; gesture.W = css('--pw') * 1.7;
    }
    const q = Math.min(1, Math.max(0, Math.abs(dx) / gesture.W));
    setProgress(single && gesture.dir < 0 ? 1 - q : q);
  }
});
const endPtr = e => {
  const p = ptrs.get(e.pointerId); ptrs.delete(e.pointerId); if (!p) return;
  const moved = Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > 8;
  if (gesture?.type === 'pinch') { if (ptrs.size === 0) gesture = null; return; }
  if (gesture?.type === 'flip' && gesture.on && F) {
    const ok = single && gesture.dir < 0 ? F.p < .72 : F.p > .28;
    finishFlip(ok, 'out'); gesture = null; return;
  }
  gesture = null;
  if (moved || e.target.closest('.tab')) return;
  // taps
  if (zoomTool) { setZoomTool(false); zoomAround(e.clientX, e.clientY, 2.4, true, true); return; }
  const now = performance.now();
  if (lastTap && now - lastTap.t < 330 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40) {
    lastTap = null;
    if (zoom.s > 1.01) resetZoom(true); else zoomAround(e.clientX, e.clientY, 2.4, true, true);
  } else lastTap = { t: now, x: e.clientX, y: e.clientY };
};
stage.addEventListener('pointerup', endPtr);
stage.addEventListener('pointercancel', endPtr);
stage.addEventListener('wheel', e => {
  if (b3d?.on || (!e.ctrlKey && zoom.s <= 1.01)) return;
  e.preventDefault();
  if (e.ctrlKey || zoom.s > 1.01 && !e.shiftKey) zoomAround(e.clientX, e.clientY, zoom.s * Math.exp(-e.deltaY * .0022), false, false);
}, { passive: false });
let firstZoomTip = true;
stage.addEventListener('pointerdown', () => { if (firstZoomTip && innerWidth > 760) { firstZoomTip = false; } }, { once: true });

$('#next').onclick = () => flip(1);
$('#prev').onclick = () => flip(-1);
$('#pgIn').addEventListener('keydown', e => { if (e.key === 'Enter') { goTo(+toLatin(e.target.value)); e.target.blur(); } });
$('#pgIn').addEventListener('change', e => goTo(+toLatin(e.target.value)));
$('#lesson').onchange = e => { goTo(+e.target.value); e.target.value = ''; };
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || $('#lab').classList.contains('open')) return;
  if (e.key === 'ArrowLeft') flip(1);
  if (e.key === 'ArrowRight') flip(-1);
  if (b3d?.on && b3d.isZoomed() && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); b3d.scrollBy(0, e.key === 'ArrowDown' ? 160 : -160); }
  if (e.key === '+' || e.key === '=') zoomAround(innerWidth / 2, innerHeight / 2, zoom.s * 1.4, true, false);
  if (e.key === '-') zoomAround(innerWidth / 2, innerHeight / 2, zoom.s / 1.4, true, false);
  if (e.key === 'Escape') { setPen(false); closeHints(); resetZoom(true); setZoomTool(false); }
});
function setPlain(v) {
  document.body.classList.toggle('plain', v);
  $('#plain').classList.toggle('on', v); $('#plainLbl').textContent = v ? 'العودة إلى التفاعلي' : 'الوضع العادي';
  if (v && b3d?.on) { set3D(false); plain3d = true; } else if (!v && plain3d) { plain3d = false; set3D(true); }
  closeHints(); params.set('plain', v ? 1 : 0); history.replaceState(null, '', '?' + params.toString());
}
let plain3d = false;
$('#plain').onclick = () => setPlain(!plain());
$('#pop3d').onclick = () => { if (plain()) setPlain(false); set3D(!b3d?.on); };
if (document.fullscreenEnabled) $('#fs').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
else $('#fs').style.display = 'none';

/* --- teacher pen --- */
const ink = $('#ink'), ictx = ink.getContext('2d');
function sizeInk() { ink.width = innerWidth * devicePixelRatio; ink.height = innerHeight * devicePixelRatio; ictx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); }
function clearInk() { ictx.clearRect(0, 0, innerWidth, innerHeight); }
function setPen(v) { document.body.classList.toggle('pen', v); $('#pen').classList.toggle('on', v); }
$('#pen').onclick = () => setPen(!document.body.classList.contains('pen'));
$('#clear').onclick = clearInk;
let pts = null;
ink.addEventListener('pointerdown', e => { pts = [[e.clientX, e.clientY]]; ink.setPointerCapture(e.pointerId); });
ink.addEventListener('pointermove', e => {
  if (!pts) return; pts.push([e.clientX, e.clientY]); if (pts.length < 3) return;
  const [a, b, c] = pts.slice(-3);
  ictx.strokeStyle = '#e8402f'; ictx.lineWidth = 4.5; ictx.lineCap = ictx.lineJoin = 'round';
  ictx.beginPath(); ictx.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); ictx.quadraticCurveTo(b[0], b[1], (b[0] + c[0]) / 2, (b[1] + c[1]) / 2); ictx.stroke();
});
ink.addEventListener('pointerup', () => pts = null);

/* --- bridge for the phone app (Flutter WebView) --- */
function notify(msg) {
  try { window.ZidniBridge?.postMessage(JSON.stringify(msg)); } catch (_) {}
  try { if (window.parent !== window) window.parent.postMessage({ source: 'zidni-book', ...msg }, '*'); } catch (_) {}
}
window.ZidniBook = { goTo, openLab: (id, v) => openLab(id, v), setPlain, openHints, closeLab: () => closeLab(),
  _lab: () => X,   // tests only
  labStep: (sec = 1) => { if (!X?.sim) return; for (let i = 0; i < Math.round(sec * 30); i++) frame(1 / 30); } };

/* ======================= HINTS ======================= */
const ORD = ['الأول', 'الثاني', 'الثالث', 'الرابع'];
function parseNum(s) {
  s = toLatin(s).replace(/\s/g, '').replace(/−/g, '-').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]/g, c => ({ '⁰': 0, '¹': 1, '²': 2, '³': 3, '⁴': 4, '⁵': 5, '⁶': 6, '⁷': 7, '⁸': 8, '⁹': 9, '⁻': '-' })[c]);
  s = s.replace(/[×xX*]10\^?/, 'e').replace(/^10\^?(-?\d)/, '1e$1').replace(',', '.');
  const v = Number(s); return isFinite(v) ? v : NaN;
}
function openHints(pg) {
  const list = $('#hlist'); list.innerHTML = ''; list.scrollTop = 0;
  (HINTS[pg] || []).forEach(q => {
    const box = document.createElement('div'); box.className = 'q';
    box.innerHTML = `<h3><span>${q.t}</span><span class="dots">${q.h.map(() => '<i></i>').join('')}</span></h3><p>${q.p}</p><div class="hs"></div>`;
    const hs = box.querySelector('.hs'), dots = box.querySelectorAll('.dots i'); let n = 0;
    const more = document.createElement('button'); more.className = 'more'; more.textContent = 'أعطني تلميحاً';
    more.onclick = () => {
      const d = document.createElement('div'); d.className = 'hl'; d.innerHTML = `<b>التلميح ${ORD[n]}</b>${q.h[n]}`; hs.append(d);
      dots[n].classList.add('on'); n++;
      if (n >= q.h.length) more.remove(); else more.textContent = 'تلميح أعمق';
    };
    box.append(more);
    if (q.lab) { const b = document.createElement('button'); b.className = 'more labgo'; b.textContent = 'جرّبها في المختبر'; b.onclick = () => openLab(...q.lab); box.append(b); }
    if (q.c) {
      const c = document.createElement('div'); c.className = 'choices';
      const v = document.createElement('div'); v.className = 'verdict';
      q.c.forEach((txt, i) => {
        const b = document.createElement('button'); b.className = 'ch';
        b.innerHTML = q.c.length > 2 ? `<i>${'abcdefgh'[i]}</i>${txt}` : txt;
        b.onclick = () => {
          if (i === q.ca) {
            c.querySelectorAll('.ch').forEach(x => x.disabled = true); b.classList.add('ok');
            v.className = 'verdict ok'; v.textContent = q.fix && txt === 'خاطئة' ? 'صحيح، العبارة خاطئة. والآن صحّحها بنفسك.' : 'إجابتك صحيحة. أحسنت.';
          } else {
            b.classList.add('no'); b.disabled = true;
            b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 300 });
            v.className = 'verdict no'; v.textContent = 'ليست هذه. خذ تلميحاً وحاول مرة أخرى.';
          }
        };
        c.append(b);
      });
      c.append(v); box.append(c);
    }
    if (q.a != null) {
      const c = document.createElement('div'); c.className = 'check';
      c.innerHTML = `<input inputmode="decimal" placeholder="مثلاً 2e-5" aria-label="جوابي"><span class="u">${q.u || ''}</span><button>تحقّق من جوابي</button><div class="verdict"></div>`;
      const inp = c.querySelector('input'), v = c.querySelector('.verdict');
      const go = () => {
        const x = parseNum(inp.value);
        if (isNaN(x)) { v.className = 'verdict no'; v.textContent = 'اكتب رقماً، مثلاً 2e-5 أو 2×10^-5'; return; }
        if (q.a === 0) { const ok = Math.abs(x) < 1e-9; v.className = 'verdict ' + (ok ? 'ok' : 'no'); v.textContent = ok ? 'جوابك صحيح. أحسنت.' : 'ليس بعد. خذ تلميحاً وحاول مرة أخرى.'; return; }
        const r = x / q.a;
        if (Math.abs(r + 1) < .03 && (q.a < 0 || /إشارت/.test(q.p))) { v.className = 'verdict near'; v.textContent = 'المقدار صحيح، لكن الإشارة معكوسة. راجع الاصطلاح: هل يدور الجسم بعكس جهة دوران عقارب الساعة أم بجهتها؟'; }
        else if (Math.abs(r - 1) < .03) { v.className = 'verdict ok'; v.textContent = 'جوابك صحيح. أحسنت.'; }
        else if ([10, 100, 1000, .1, .01, .001].some(k => Math.abs(r / k - 1) < .03)) { v.className = 'verdict near'; v.textContent = 'الأرقام صحيحة والأس خاطئ. راجع تحويل الوحدات إلى الجملة الدولية.'; }
        else if (Math.abs(r - 1) < .15) { v.className = 'verdict near'; v.textContent = 'قريب جداً. راجع التقريب أو قيمة π.'; }
        else { v.className = 'verdict no'; v.textContent = 'ليس بعد. خذ تلميحاً وحاول مرة أخرى.'; }
      };
      c.querySelector('button').onclick = go; inp.addEventListener('keydown', e => e.key === 'Enter' && go());
      box.append(c);
    }
    list.append(box);
  });
  $('#hints').classList.add('open');
}
function closeHints() { $('#hints').classList.remove('open'); }
$('#hx').onclick = closeHints;

/* ======================= 3D LAB RUNTIME ======================= */
let X = null;
const mods = {}, STATE = {};
// lab bench top: calm matte green-grey (a muted relative of --z-green) that frames the apparatus without colouring it
function benchTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#4d5b55'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) {
    const r = 6 + Math.random() * 40;
    g.fillStyle = `rgba(${Math.random() < .5 ? '20,35,30' : '150,165,158'},${Math.random() * .035})`;
    g.beginPath(); g.arc(Math.random() * 512, Math.random() * 512, r, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 6000; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * .06})`; g.fillRect(Math.random() * 512, Math.random() * 512, 1.5, 1.5); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4); t.anisotropy = 8; return t;
}
function ensureLab() {
  if (X) return;
  const canvas = $('#labCanvas');
  const mobile = innerWidth <= 760 || matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.75 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .55;
  const camera = new THREE.PerspectiveCamera(36, 1, .1, 120);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: .07, minDistance: 3, maxDistance: 30, maxPolarAngle: Math.PI * .48, rotateSpeed: .7, zoomSpeed: .8 });
  scene.add(new THREE.HemisphereLight(0xe8efff, 0x2c3833, .7));
  const key = new THREE.DirectionalLight(0xfff0dc, 2.6); key.position.set(6, 11, 7); key.castShadow = true;
  key.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048); Object.assign(key.shadow.camera, { left: -11, bottom: -11, right: 11, top: 11 });
  key.shadow.bias = -.0004; key.shadow.normalBias = .02; scene.add(key);
  const rim = new THREE.DirectionalLight(0x9cc8ff, 1); rim.position.set(-7, 5, -6); scene.add(rim);
  const table = new THREE.Mesh(new THREE.CircleGeometry(15, 96), new THREE.MeshStandardMaterial({ map: benchTexture(), roughness: .82 }));
  table.rotation.x = -Math.PI / 2; table.receiveShadow = true; scene.add(table);
  const ray = new THREE.Raycaster(), m2 = new THREE.Vector2();
  X = { renderer, scene, camera, controls, table, group: null, sim: null, id: null, clock: new THREE.Clock(), raf: 0, tween: null, shownV: 0, disposers: [], consumed: false };
  X.ctx = {
    canvas, camera, controls, scene, renderer,
    raycast(e, r = ray) { const b = canvas.getBoundingClientRect(); m2.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1); r.setFromCamera(m2, camera); return r; },
    consumeClick() { X.consumed = true; },
    onDispose(fn) { X.disposers.push(fn); },
    repaint() { paintSide(); },
    setCaption(t) { const el = $('#capText'); if (el) el.textContent = t || ''; },   // labs that switch scenes in place
  };
  new ResizeObserver(resizeLab).observe($('#labView'));
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; X.consumed = false; }, true);
  canvas.addEventListener('pointerup', e => {
    if (!down || X.consumed || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    X.ctx.raycast(e, ray);
    const hits = ray.intersectObjects(X.group.children, true);
    for (const h of hits) { let o = h.object; while (o && !o.userData.toggle) o = o.parent; if (o) { STATE[X.id].on = !STATE[X.id].on; paintSide(); return; } }
    for (const h of hits) { if (X.sim.onTap?.(h)) return; }
    if (coarse) showLabTip(hits, e);
  });
  // part names on hover (mouse) or tap (touch), using the book's names
  const coarse = matchMedia('(pointer: coarse)').matches;
  const labTip = document.createElement('div'); labTip.id = 'labTip'; $('#labView').append(labTip);
  function showLabTip(hits, e) {
    const h = hits.find(x => x.object.visible !== false && !x.object.isSprite && !(x.object.material?.transparent && x.object.material.opacity < .12) && x.object.material?.visible !== false || (x.object.userData.name && x.object.material?.visible === false));
    const name = h ? partName(h.object, X.group) : null;
    if (!name) { labTip.classList.remove('show'); return; }
    const r = $('#labView').getBoundingClientRect();
    labTip.textContent = name; labTip.style.left = (e.clientX - r.left) + 'px'; labTip.style.top = (e.clientY - r.top) + 'px'; labTip.classList.add('show');
  }
  canvas.addEventListener('pointermove', e => {
    if (coarse || e.buttons) { if (e.buttons) labTip.classList.remove('show'); return; }
    X.ctx.raycast(e, ray); showLabTip(ray.intersectObjects(X.group.children, true), e);
  });
  canvas.addEventListener('pointerleave', () => labTip.classList.remove('show'));
}
// Labs are framed for a canvas at least LAB_ASPECT wide. On narrower canvases (laptop with the side panel, phone
// portrait) the vertical fov grows so the horizontal view never shrinks and the scene is not cut at the sides.
// On short canvases (phone landscape) the tab bar and caption cover a large share of the height: widen it too.
const LAB_FOV = 36, LAB_ASPECT = 1.45, LAB_MIN_H = 520;
function resizeLab() {
  const el = $('#labView'), w = el.clientWidth, h = el.clientHeight;
  X.renderer.setSize(w, h, false); X.camera.aspect = w / h;
  const t = Math.tan(LAB_FOV * Math.PI / 360) * Math.max(1, LAB_ASPECT / X.camera.aspect, LAB_MIN_H / h);
  X.camera.fov = 2 * Math.atan(t) * 180 / Math.PI;
  // labs registered with `shift` were framed as if the left part of the canvas were covered: re-centre their view
  const k = X.id && LABS[X.id]?.shift; if (k) X.camera.setViewOffset(w, h, w * k, 0, w, h); else X.camera.clearViewOffset();
  X.camera.updateProjectionMatrix();
}
function disposeGroup() {
  X.disposers.forEach(f => f()); X.disposers = []; X.sim?.dispose?.();
  if (!X.group) return;
  X.scene.remove(X.group);
  X.group.traverse(o => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach(m => { m.map?.dispose?.(); m.dispose(); }); });
}
async function loadLab(id) { if (!mods[id]) mods[id] = (await LABS[id].load()).default; if (!STATE[id]) STATE[id] = structuredClone(mods[id].state); return mods[id]; }

let goalDone = null;
async function setMode(id, keepCam) {
  ensureLab();
  let M;
  try { M = await loadLab(id); } catch (err) { console.error(err); toast('هذا المختبر قيد التجهيز'); return; }
  X.id = id;
  disposeGroup();
  X.group = new THREE.Group(); X.scene.add(X.group);
  X.sim = M.build(X.group, STATE[id], X.ctx);
  resizeLab();
  X.table.position.y = (X.sim.floor ?? 0) - .001;
  if (!keepCam) {
    const first = !X.camera.userData.placed;
    if (first) { X.camera.position.set(...X.sim.cam).multiplyScalar(1.25); X.controls.target.set(...X.sim.target); X.camera.userData.placed = true; }
    X.tween = { p0: X.camera.position.clone(), t0: X.controls.target.clone(), p1: new THREE.Vector3(...X.sim.cam), t1: new THREE.Vector3(...X.sim.target), k: 0, d: first ? 1.6 : 1.1 };
    buildModes(id); buildSide(M);
    $('#capText').textContent = X.caption || M.caption || '';
  }
  notify({ type: 'lab', lab: id });
}
function buildModes(id) {
  const box = $('#modes'); const grp = LABS[id].g;
  box.innerHTML = '<span class="ind"></span>' + Object.entries(LABS).filter(([, v]) => v.g === grp).map(([k]) => `<button data-m="${k}">${mods[k]?.tab || '...'}</button>`).join('');
  const btns = [...box.querySelectorAll('button')];
  btns.forEach(b => b.onclick = () => { if (X.id !== b.dataset.m) { X.caption = null; setMode(b.dataset.m); } });
  // fetch names of sibling labs lazily
  btns.forEach(b => { if (!mods[b.dataset.m]) loadLab(b.dataset.m).then(M => b.textContent = M.tab).catch(() => b.remove()).finally(placeInd); });
  btns.forEach(b => b.classList.toggle('on', b.dataset.m === id));
  requestAnimationFrame(placeInd);
}
function placeInd() { const on = $('#modes button.on'), ind = $('#modes .ind'); if (on && ind) { ind.style.left = on.offsetLeft + 'px'; ind.style.width = on.offsetWidth + 'px'; } }
const fmt = v => { if (!v) return '0'; const a = Math.abs(v); if (a >= 1e5 && a < 1e8 && Math.abs(v - Math.round(v)) < 1e-6) return String(Math.round(v)); return a >= .01 && a < 1e5 ? String(+v.toPrecision(3)) : sci(v); };
/*
 * Lab buttons are grouped by what they do, so the student sees at a glance what to press:
 *   nav    - choose the experiment / scene (chips, the current one filled)       act `kind: 'nav'`, or fn go* / next*
 *   steps  - the book's «خطوات العمل», one full-width row each, numbered          every other act, and flip toggles
 *   toggle - show/hide or on/off options, drawn as switches                       sw items without `flip`
 *   reset  - start again, a quiet text button under the steps                     act `kind: 'reset'`, or fn restart/reset/again...
 * A step label that starts with "3. " gets a number badge; `n: 3` does the same. The sim may return `next()` = the fn
 * (or sw key) of the step the student should do now: that button is filled. `on: st => bool` marks the current nav chip.
 */
const NAV_FN = /^(go[A-Z]|nextExp$|nextMetal$|nextSol$)/, RESET_FN = /^(restart|reset|again|resetRod|rest|clear|clearTable|empty)$/;
const actKind = a => a.kind || (NAV_FN.test(a.fn) ? 'nav' : RESET_FN.test(a.fn) ? 'reset' : 'step');
const ICON_RESET = '<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M4.6 7.2A6 6 0 1 1 4 11" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M3.6 3.4v4.2h4.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function controlGroups(M) {
  const acts = M.act || [], sws = M.sw || [];
  const nav = acts.filter(a => actKind(a) === 'nav'), reset = acts.filter(a => actKind(a) === 'reset');
  const steps = [...sws.filter(s => s.flip).map(s => ({ s })), ...acts.filter(a => actKind(a) === 'step').map(a => ({ a }))];
  const toggles = sws.filter(s => !s.flip);
  const stepBtn = ({ s, a }) => {
    const label = s ? (s.l || s.on) : a.l, m = /^(\d+)\.\s*/.exec(label), n = a?.n ?? (m ? +m[1] : null), text = m ? label.slice(m[0].length) : label;
    return `<button class="step${n ? ' num' : ''}" ${s ? `data-k="${s.k}"` : `data-a="${a.fn}"`}>${n ? `<i class="n">${n}</i>` : ''}<span class="t">${text}</span></button>`;
  };
  return (nav.length ? `<div class="grp"><div class="gh">التجارب</div><div class="sw nav">${nav.map(a => `<button class="chip" data-a="${a.fn}">${a.l}</button>`).join('')}</div></div>` : '')
    + (steps.length ? `<div class="grp">${nav.length || steps.length > 1 ? '<div class="gh">خطوات العمل</div>' : ''}<div class="sw steps">${steps.map(stepBtn).join('')}</div></div>` : '')
    + (toggles.length ? `<div class="sw toggles">${toggles.map(s => `<button class="tog" data-k="${s.k}" role="switch"><span class="t">${s.l || s.on}</span><span class="knob"></span></button>`).join('')}</div>` : '')
    + (reset.length ? `<div class="sw resets">${reset.map(a => `<button class="rst" data-a="${a.fn}">${ICON_RESET}<span>${a.l}</span></button>`).join('')}</div>` : '');
}
/** per frame: fill the step the sim suggests next, mark the current nav chip */
let nextShown, onShown;
function paintNext() {
  const M = mods[X.id], st = STATE[X.id], ons = (M?.act || []).filter(a => a.on);
  if (ons.length) {
    const key = ons.map(a => a.on(st) ? 1 : 0).join('');
    if (key !== onShown) { onShown = key; ons.forEach((a, i) => document.querySelector(`#side .sw button[data-a="${a.fn}"]`)?.classList.toggle('on', key[i] === '1')); }
  }
  const k = X.sim?.next?.() ?? null;
  if (k === nextShown) return; nextShown = k;
  document.querySelectorAll('#side .sw button.next').forEach(b => b.classList.remove('next'));
  if (k) document.querySelector(`#side .sw.steps button[data-a="${k}"], #side .sw.steps button[data-k="${k}"]`)?.classList.add('next');
}
function buildSide(M) {
  nextShown = onShown = undefined;
  const st = STATE[X.id], side = $('#side'); goalDone = null;
  side.innerHTML = `<h2>${M.title}</h2><p class="lead">${M.lead}</p>
    ${'on' in st ? '<button class="power" id="power"><span class="t"></span><span class="knob"></span></button>' : ''}
    ${(M.ctl || []).map(c => `<div class="ctl"><div class="lab"><label for="r_${c.k}">${c.l}</label><span class="num"><input id="n_${c.k}" inputmode="decimal" aria-label="${c.l}"><span>${c.u || ''}</span></span></div><input type="range" id="r_${c.k}" min="${c.min}" max="${c.max}" step="${c.step}" value="${st[c.k]}"></div>`).join('')}
    ${controlGroups(M)}
    ${X.sim.assembly ? '<div class="asm"><button data-asm="scatter">فكّ القطع</button><button data-asm="reset">أعد كما كانت</button></div>' : ''}
    <div class="readout"><div class="cap" id="cOut"></div><div class="big" id="bOut"></div><div class="f" id="fOut"></div>
      <div class="meter"><i id="mOut"></i>${M.goal ? '<b></b>' : ''}</div><div class="earth" id="eOut"></div><div class="note" id="nOut"></div></div>
    ${M.goal ? '<div class="goal" id="goal"></div>' : ''}
    <div class="hintline">اسحب لتدور حول التجربة، وقرّب بإصبعين أو بعجلة الفأرة.${'on' in st ? ' يمكنك فتح الدارة وإغلاقها بالضغط على القاطعة نفسها.' : ''}</div>`;
  (M.ctl || []).forEach(c => {
    const r = $('#r_' + c.k), n = $('#n_' + c.k);
    const show = () => { n.value = st[c.k]; r.value = st[c.k]; r.style.setProperty('--v', ((st[c.k] - c.min) / (c.max - c.min) * 100) + '%'); };
    const set = v => { st[c.k] = v; show(); if (M.rebuild?.includes(c.k)) queueRebuild(); };
    show();
    r.oninput = () => set(+r.value);
    const commit = () => { let v = parseNum(n.value); if (isNaN(v)) return show(); v = Math.min(c.max, Math.max(c.min, v)); set(+v.toFixed(4)); };
    n.addEventListener('change', commit); n.addEventListener('keydown', e => { if (e.key === 'Enter') { commit(); n.blur(); } });
  });
  side.querySelectorAll('.sw button[data-k]').forEach(b => {
    const s = M.sw.find(x => x.k === b.dataset.k);
    const paint = b._paint = () => { if (s.flip) (b.querySelector('.t') || b).textContent = st[s.k] ? s.on : s.off; else { b.classList.toggle('on', !!st[s.k]); b.setAttribute('aria-checked', !!st[s.k]); } };
    paint(); b.onclick = () => { st[s.k] = !st[s.k]; paint(); if (M.rebuild?.includes(s.k)) queueRebuild(); paintSide(); };
  });
  side.querySelectorAll('.sw button[data-a]').forEach(b => b.onclick = () => {
    X.sim[b.dataset.a]?.();
    // a nav chip without its own `on` rule stays marked after it is pressed
    if (b.classList.contains('chip') && !M.act.find(a => a.fn === b.dataset.a)?.on) side.querySelectorAll('.sw.nav .chip').forEach(c => c.classList.toggle('on', c === b));
    paintSide();
  });
  side.querySelectorAll('[data-asm]').forEach(b => b.onclick = () => X.sim.assembly[b.dataset.asm]());
  const pw = $('#power'); if (pw) pw.onclick = () => { st.on = !st.on; paintSide(); };
  paintSide();
}
function paintSide() {
  const st = STATE[X.id], pw = $('#power');
  if (pw) { pw.classList.toggle('on', st.on); pw.querySelector('.t').innerHTML = st.on ? 'الدارة مغلقة<small>يمر تيار في الدارة</small>' : 'الدارة مفتوحة<small>لا يمر تيار</small>'; }
  const M = mods[X.id];
  document.querySelectorAll('#side .sw button[data-k]').forEach(b => b._paint?.());
  // optional `show: st => bool` on ctl/sw/act items hides controls that do not belong to the current scene
  const vis = (el, it) => { if (el && it?.show) el.style.display = it.show(st) ? '' : 'none'; };
  (M.sw || []).forEach(it => vis(document.querySelector(`#side .sw button[data-k="${it.k}"]`), it));
  (M.act || []).forEach(it => {
    const el = document.querySelector(`#side .sw button[data-a="${it.fn}"]`); vis(el, it);
    if (el && it.on) el.classList.toggle('on', !!it.on(st));
  });
  // hide a group heading when every button under it is hidden
  document.querySelectorAll('#side .grp').forEach(gr => { gr.style.display = [...gr.querySelectorAll('button')].some(b => b.style.display !== 'none') ? '' : 'none'; });
  (M.ctl || []).forEach(it => vis(document.getElementById('r_' + it.k)?.closest('.ctl'), it));
  (M.ctl || []).forEach(c => { const n = $('#n_' + c.k), r = $('#r_' + c.k); if (n && document.activeElement !== n) { n.value = st[c.k]; r.value = st[c.k]; r.style.setProperty('--v', ((st[c.k] - c.min) / (c.max - c.min) * 100) + '%'); } });
}
let rebuildQ = false;
function queueRebuild() { if (rebuildQ) return; rebuildQ = true; requestAnimationFrame(() => { rebuildQ = false; setMode(X.id, true); }); }
function readout(dt) {
  paintNext();
  const r = X.sim.readout?.(); if (!r) return;
  const v = r.value || 0;
  X.shownV = v === 0 ? X.shownV * Math.max(0, 1 - dt * 10) : (X.shownV <= 0 || Math.sign(X.shownV) !== Math.sign(v) ? v : Math.exp(Math.log(Math.abs(X.shownV)) + (Math.log(Math.abs(v)) - Math.log(Math.abs(X.shownV))) * Math.min(1, dt * 10)) * Math.sign(v));
  if (Math.abs(X.shownV) < 1e-12) X.shownV = 0;
  const shown = Math.abs(X.shownV - v) / (Math.abs(v) || 1) < .002 ? v : X.shownV;
  $('#cOut').textContent = r.cap || '';
  $('#bOut').textContent = `${fmt(shown)} ${r.unit || ''}`;
  $('#fOut').textContent = r.formula ? `${r.formula} = ${fmt(v)} ${r.unit || ''}` : '';
  const M = mods[X.id];
  const meter = r.meter ?? (M.goal ? Math.min(1, Math.abs(v) / M.goal.v / 2) : Math.min(1, Math.max(0, (Math.log10(Math.abs(v) || 1e-9) + 7) / 5)));
  $('#mOut').style.width = (meter * 100) + '%';
  const ratio = Math.abs(v) / 5e-5;
  $('#eOut').textContent = !r.earth ? '' : v === 0 ? 'لا يمر تيار، فلا يوجد حقل حول الناقل.' : ratio >= 1 ? `أقوى من حقل الأرض بنحو ${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)} مرة` : `أضعف من حقل الأرض: ${Math.round(ratio * 100)}% منه`;
  $('#nOut').textContent = r.note || '';
  if (M.goal) {
    const ok = Math.abs(v / M.goal.v - 1) < (M.goal.tol ?? .03), el = $('#goal');
    if (ok !== goalDone) { goalDone = ok; el.classList.toggle('done', ok); el.innerHTML = ok ? '<span class="gt">وصلت</span>هذه هي القيمة المطلوبة. جرّب الوصول إليها بطريقة أخرى.' : `<span class="gt">تحدٍّ صغير</span>${M.goal.t}`; }
  }
  const pr = $('#probe'), P = X.sim.probe?.();
  if (P) {
    const p = P.pos.clone().project(X.camera), el = $('#labView');
    pr.style.opacity = P.show && p.z < 1 ? 1 : 0;
    pr.style.left = ((p.x + 1) / 2 * el.clientWidth) + 'px'; pr.style.top = ((1 - p.y) / 2 * el.clientHeight) + 'px';
    pr.textContent = P.text || `${fmt(shown)} ${r.unit || ''}`;
  } else pr.style.opacity = 0;
}
function loop() {
  X.raf = requestAnimationFrame(loop);
  frame(Math.min(.05, X.clock.getDelta()));
}
/** One lab frame. Also driven by ZidniBook.labStep(seconds) for tests (a hidden browser pane freezes rAF). */
function frame(dt) {
  X.simT = (X.simT || 0) + dt; const t = X.simT;
  if (X.tween) {
    const w = X.tween; w.k = Math.min(1, w.k + dt / w.d); const e = easeIO(w.k);
    X.camera.position.lerpVectors(w.p0, w.p1, e); X.controls.target.lerpVectors(w.t0, w.t1, e);
    if (w.k >= 1) X.tween = null;
  }
  if (X.sim) { X.sim.update(dt, t); readout(dt); }
  X.controls.update(); X.renderer.render(X.scene, X.camera);
}
async function openLab(id, variant) {
  if (!LABS[id]) return;
  setPen(false); closeHints(); ensureLab(); b3d?.pause(true);
  $('#lab').classList.add('open'); resizeLab();
  try { await loadLab(id); } catch (err) { console.error(err); $('#lab').classList.remove('open'); toast('هذا المختبر قيد التجهيز'); return; }
  const st = STATE[id];
  X.caption = null;
  if (id === 'wire' && variant === 'oersted') { st.on = false; st.filings = false; st.compass = true; X.caption = 'الدارة مفتوحة والبوصلات تشير إلى الشمال. اضغط على القاطعة وراقب الإبر.'; }
  if (id === 'wire' && variant === 'filings') { st.on = true; st.filings = true; X.caption = 'انقر على الورقة نفسها لترى برادة الحديد ترتّب نفسها دوائر متّحدة المركز.'; }
  // generic variants: lab module may declare variants: { name: { state: {...}, caption } }
  const V_ = variant && mods[id].variants?.[variant];
  if (V_) { Object.assign(st, structuredClone(V_.state || {})); X.caption = V_.caption || null; }  X.camera.userData.placed = false;
  cancelAnimationFrame(X.raf); X.clock.getDelta(); loop();
  await setMode(id);
}
function closeLab() { $('#lab').classList.remove('open'); b3d?.pause(false); setTimeout(() => X && cancelAnimationFrame(X.raf), 460); notify({ type: 'lab', lab: null }); }
$('#back').onclick = closeLab;
addEventListener('keydown', e => { if (e.key === 'Escape' && $('#lab').classList.contains('open')) closeLab(); });

/* ======================= START ======================= */
layout(); render();
if (params.get('plain') === '1') setPlain(true);
else if (params.get('view') !== 'flat') set3D(true);
if (params.get('lab') && LABS[params.get('lab')]) openLab(params.get('lab'));
// ?selftest=1 walks every page, hint drawer and lab variant and reports errors (js/selftest.js, tools/e2e.mjs)
if (params.get('selftest') === '1') import('./selftest.js').then(m => setTimeout(() => m.runSelfTest({ fast: params.get('fast') === '1' }), 1500));
