// The book as a real 3D object on a desk: curved pages, page turning with a bending leaf,
// and pop-up models that rise out of the printed figures. The student can turn the book around and zoom in.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import { partName } from './core.js';

const W = 3, H = 4, NC = 36, BOOK_PAGES = 202;
const easeIO = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeBack = t => { const c = 1.6; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

export function createBook3D({ host, src, maxPage, onOpenLab, onTip }) {
  const canvas = document.createElement('canvas'); canvas.id = 'b3d'; host.appendChild(canvas);
  const tip = document.createElement('div'); tip.id = 'b3dTip'; host.appendChild(tip);
  const mobile = matchMedia('(pointer: coarse)').matches || innerWidth <= 760;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.75 : 2));
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = .95;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .25;
  const camera = new THREE.PerspectiveCamera(32, 1, .05, 100);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: .08, minDistance: 1.6, maxDistance: 22, maxPolarAngle: 1.3, minAzimuthAngle: -1.1, maxAzimuthAngle: 1.1, rotateSpeed: .6, zoomSpeed: .9, screenSpacePanning: true });
  scene.add(new THREE.HemisphereLight(0xfff6ea, 0x3a2a1c, .55));
  const key = new THREE.DirectionalLight(0xfff1dc, 1.85); key.position.set(4, 10, 5); key.castShadow = true;
  key.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048); Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 });
  key.shadow.bias = -.0003; key.shadow.normalBias = .015; scene.add(key);
  const fill = new THREE.DirectionalLight(0xbfd6ff, .5); fill.position.set(-6, 5, -3); scene.add(fill);

  /* ---------- desk + book body ---------- */
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: .72 }));
  desk.rotation.x = -Math.PI / 2; desk.position.y = -.09; desk.receiveShadow = true; scene.add(desk);
  // Zidni green leather (--z-green #0F4A3C); the grain texture also gives a faint bump so it reads as leather, not flat paint
  const grain = leatherTexture();
  const coverMat = new THREE.MeshStandardMaterial({ color: 0x0f4a3c, roughness: .68, map: grain, bumpMap: grain, bumpScale: 1.5 });
  const cover = new THREE.Mesh(new RoundedBoxGeometry(2 * W + .32, .07, H + .26, 4, .03), coverMat); cover.position.y = -.05; cover.receiveShadow = cover.castShadow = true; scene.add(cover);
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, H + .26, 24, 1, false, Math.PI / 2, Math.PI), coverMat); spine.rotation.x = Math.PI / 2; spine.position.y = -.07; scene.add(spine);
  // sand gilded page edges (--z-sand #D4B896): a little metal sheen, still matte enough to look like paper
  const paperEdge = new THREE.MeshStandardMaterial({ map: edgeTexture(), roughness: .55, metalness: .22 });
  // sand silk bookmark ribbon: one thin mesh coming out of the head of the spine and falling over onto the desk
  {
    const path = new THREE.CatmullRomCurve3([[0, .004, -H / 2 + .03], [.01, -.004, -H / 2 - .13], [.03, -.04, -H / 2 - .2], [.05, -.084, -H / 2 - .27], [.09, -.086, -H / 2 - .45], [.15, -.086, -H / 2 - .64]].map(p => new THREE.Vector3(...p)));
    const N = 40, hw = .036, notch = .055 / path.getLength(), pos = [], idx = [];
    for (let i = 0; i <= N; i++) {
      // the middle line runs a little shorter than the edges, so the tip is cut in a V like a real ribbon
      const s = i / N, p = path.getPointAt(s), m = path.getPointAt(s * (1 - notch));
      pos.push(p.x - hw, p.y, p.z, m.x, m.y, m.z, p.x + hw, p.y, p.z);
      if (i < N) { const a = i * 3; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const ribbon = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xd4b896, roughness: .42, side: THREE.DoubleSide }));
    ribbon.castShadow = ribbon.receiveShadow = true; scene.add(ribbon);
  }
  const blocks = { L: null, R: null };
  let hL = .1, hR = .3;
  const surf = (h, d) => h * Math.pow(Math.min(1, d / .5), .55);   // page surface rises from the gutter to the block height
  function buildBlocks(page) {
    const f = Math.min(1, (page + 6) / BOOK_PAGES);
    hL = .05 + .34 * f; hR = .05 + .34 * (1 - f);
    ['L', 'R'].forEach(sd => {
      if (blocks[sd]) { scene.remove(blocks[sd]); blocks[sd].geometry.dispose(); }
      const h = sd === 'L' ? hL : hR, sg = sd === 'L' ? -1 : 1;
      const sh = new THREE.Shape(); sh.moveTo(.02, 0);
      for (let i = 0; i <= 20; i++) { const d = .02 + (W - .03) * i / 20; sh.lineTo(d, Math.max(.002, surf(h, d) - .006)); }
      sh.lineTo(W - .01, 0); sh.lineTo(.02, 0);
      const g = new THREE.ExtrudeGeometry(sh, { depth: H - .05, bevelEnabled: false, curveSegments: 4 });
      g.translate(0, 0, -(H - .05) / 2); if (sg < 0) g.scale(-1, 1, 1);
      const m = new THREE.Mesh(g, paperEdge); m.castShadow = m.receiveShadow = true; scene.add(m); blocks[sd] = m;
    });
  }

  /* ---------- pages ---------- */
  const loader = new THREE.TextureLoader(), cache = new Map();
  const blank = new THREE.MeshStandardMaterial({ color: 0xf5f6f4, roughness: .92 });   // Zidni paper for pages outside the scanned range
  function tex(n) {
    if (cache.has(n)) return cache.get(n);
    const t = loader.load(src(n)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    cache.set(n, t);
    if (cache.size > 10) { const [k, v] = cache.entries().next().value; v.dispose(); cache.delete(k); }
    return t;
  }
  const mirrored = new Map();
  function texMirror(n) {
    if (mirrored.has(n)) return mirrored.get(n);
    const t = tex(n).clone(); t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; t.needsUpdate = true;
    mirrored.set(n, t); if (mirrored.size > 6) { const [k, v] = mirrored.entries().next().value; v.dispose(); mirrored.delete(k); }
    return t;
  }
  const pageMat = n => n >= 1 && n <= maxPage ? new THREE.MeshStandardMaterial({ map: tex(n), roughness: .88 }) : blank;
  // grid geometry along d (distance from the spine) x z
  function gridGeo(side) {
    const g = new THREE.BufferGeometry(), pos = new Float32Array((NC + 1) * 2 * 3), uv = new Float32Array((NC + 1) * 2 * 2), idx = [];
    for (let i = 0; i <= NC; i++) {
      const d = i / NC * W, u = side > 0 ? d / W : 1 - d / W;
      for (let j = 0; j < 2; j++) { const k = i * 2 + j; uv[k * 2] = u; uv[k * 2 + 1] = j ? 0 : 1; pos[k * 3 + 2] = j ? H / 2 : -H / 2; }
      if (i < NC) { const a = i * 2, b = a + 1, c = a + 2, e = a + 3; side > 0 ? idx.push(a, b, c, b, e, c) : idx.push(a, c, b, b, c, e); }
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    return g;
  }
  function shapeStatic(g, side, h) {
    const p = g.attributes.position.array;
    for (let i = 0; i <= NC; i++) { const d = i / NC * W; for (let j = 0; j < 2; j++) { const k = (i * 2 + j) * 3; p[k] = side * d; p[k + 1] = surf(h, d); } }
    g.attributes.position.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
  }
  const pages = { L: new THREE.Mesh(gridGeo(-1), blank), R: new THREE.Mesh(gridGeo(1), blank) };
  pages.L.receiveShadow = pages.R.receiveShadow = true; pages.L.userData.side = -1; pages.R.userData.side = 1;
  scene.add(pages.L, pages.R);
  let shown = { L: null, R: null };
  function setPage(sd, n) {
    const m = pages[sd]; if (m.material !== blank) m.material.dispose();
    m.material = pageMat(n); shown[sd] = n;
  }

  /* ---------- pop-ups ---------- */
  let POP = {};
  const live = [];   // { page, wrap, api, def, k, dir }
  function surfaceY(side, d) { return surf(side > 0 ? hR : hL, d); }
  function spawnPopups(n, side) {
    (POP[n] || []).forEach((def, i) => {
      const s = def.w * W, x = side > 0 ? def.u * W : -W + def.u * W, z = -H / 2 + def.v * H;
      const wrap = new THREE.Group(); wrap.position.set(x, surfaceY(side, Math.abs(x)) + .004, z);
      const inner = new THREE.Group(); wrap.add(inner);
      let api = {};
      try { api = def.build(inner, s) || {}; } catch (err) { console.error('pop-up', n, err); return; }
      inner.traverse(o => { if (o.isMesh && !o.material.transparent && !(o.material instanceof THREE.MeshBasicMaterial)) { o.castShadow = true; } o.userData.pop = rec; });
      wrap.scale.setScalar(.001); wrap.rotation.x = -Math.PI / 2;
      scene.add(wrap);
      var rec = { page: n, wrap, api, def, k: 0, dir: 1, delay: .15 + i * .18 };
      inner.traverse(o => o.userData.pop = rec);
      live.push(rec);
    });
  }
  function foldAll(fast) { live.forEach(r => { r.dir = -1; r.delay = 0; r.speed = fast ? 3.2 : 2; }); }
  function clearDead() {
    for (let i = live.length - 1; i >= 0; i--) {
      const r = live[i]; if (r.dir < 0 && r.k <= 0) {
        scene.remove(r.wrap); r.api.dispose?.();
        r.wrap.traverse(o => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach(m => { m.map?.dispose?.(); m.dispose(); }); });
        live.splice(i, 1);
      }
    }
  }
  function stepPopups(dt, t) {
    live.forEach(r => {
      if (r.delay > 0) { r.delay -= dt; return; }
      r.k = Math.min(1, Math.max(0, r.k + r.dir * dt * (r.speed || 1.4)));
      const e = r.dir > 0 ? easeBack(r.k) : easeIO(r.k);
      r.wrap.scale.setScalar(Math.max(.001, e)); r.wrap.rotation.x = -Math.PI / 2 * (1 - Math.min(1, e));
      if (r.k > .05) r.api.update?.(dt, t);
    });
    clearDead();
  }

  /* ---------- page turning ---------- */
  let leaf = null;
  function makeLeaf(dir, frontN, backN) {
    const side = dir > 0 ? -1 : 1; // forward turns the left page, backward the right page
    const g = gridGeo(side);
    const front = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: frontN >= 1 && frontN <= maxPage ? tex(frontN) : null, color: 0xffffff, roughness: .88, side: THREE.FrontSide }));
    const back = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: backN >= 1 && backN <= maxPage ? texMirror(backN) : null, color: 0xffffff, roughness: .88, side: THREE.BackSide }));
    front.castShadow = back.castShadow = true;
    scene.add(front, back);
    return { dir, side, g, front, back, hFrom: side > 0 ? hR : hL, hTo: side > 0 ? hL : hR };
  }
  function shapeLeaf(L, p) {
    const pos = L.g.attributes.position.array, A = Math.PI * p, c = 1.15 * Math.sin(Math.PI * p), ds = W / NC;
    let x = 0, y = 0;
    for (let i = 0; i <= NC; i++) {
      const d = i * ds;
      if (i > 0) {
        const phi = Math.min(Math.PI, Math.max(0, A + c * Math.pow((d - ds / 2) / W, 1.6)));
        x += ds * Math.cos(phi) * L.side; y += ds * Math.sin(phi);
      }
      const lift = (1 - p) * surf(L.hFrom, d) + p * surf(L.hTo, d);
      for (let j = 0; j < 2; j++) { const k = (i * 2 + j) * 3; pos[k] = x; pos[k + 1] = y + lift + .006; }
    }
    L.g.attributes.position.needsUpdate = true; L.g.computeVertexNormals(); L.g.computeBoundingSphere();
  }
  function dropLeaf() { if (!leaf) return; scene.remove(leaf.front, leaf.back); leaf.g.dispose(); leaf.front.material.dispose(); leaf.back.material.dispose(); leaf = null; }

  /* ---------- camera ---------- */
  let focus = 0; // -1 left page, 1 right page, 0 both
  const camTw = { k: 1 };
  function viewFor(f) {
    const aspect = camera.aspect, t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const w = f ? W + .5 : 2 * W + .7, h = H + .6;
    const dist = Math.max(h / 2 / t, w / 2 / (t * aspect)) * 1.04;
    const target = new THREE.Vector3(f * W / 2, 0, .12);
    const dir = new THREE.Vector3(0, .8, .6).normalize();
    return { target, pos: target.clone().addScaledVector(dir, dist) };
  }
  function goView(f, anim = true) {
    focus = f; const v = viewFor(f);
    if (!anim) { camera.position.copy(v.pos); controls.target.copy(v.target); controls.update(); camTw.k = 1; return; }
    Object.assign(camTw, { k: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: v.pos, t1: v.target, d: .9 });
  }
  // reading view: almost straight down over a paragraph, close enough to read
  const READ_DIR = new THREE.Vector3(0, .96, .28).normalize();
  function zoomTo(point, dist = mobile ? 2.1 : 2.5) {
    const t1 = point.clone(); t1.y = 0;
    Object.assign(camTw, { k: 0, p0: camera.position.clone(), t0: controls.target.clone(), t1, p1: t1.clone().addScaledVector(READ_DIR, dist), d: .7 });
  }
  const overviewDist = () => viewFor(focus).pos.distanceTo(viewFor(focus).target);
  const isZoomed = () => camera.position.distanceTo(controls.target) < overviewDist() * .62;
  // when zoomed in, a drag slides over the page (like reading on paper); when zoomed out it turns the book
  let modeZoomed = null;
  function applyMode() {
    const z = isZoomed(); if (z === modeZoomed) return; modeZoomed = z;
    controls.mouseButtons = z ? { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE } : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    controls.touches = z ? { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE } : { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    host.classList.toggle('reading', z);
    onTip?.(z);
  }
  controls.screenSpacePanning = false;   // pan along the book, not up into the air
  controls.enableZoom = false;           // the wheel is handled below
  const clampTarget = () => {
    const t = controls.target, ox = t.x, oz = t.z;
    t.x = Math.min(W + .1, Math.max(-W - .1, t.x)); t.z = Math.min(H / 2 + .2, Math.max(-H / 2 - .2, t.z)); t.y = 0;
    camera.position.x += t.x - ox; camera.position.z += t.z - oz;
  };
  const tmpV = new THREE.Vector3();
  function dolly(f, e) {
    const dist = camera.position.distanceTo(controls.target), nd = Math.min(controls.maxDistance, Math.max(controls.minDistance, dist * f));
    const h = e ? pick(e) : null;
    if (h && nd < dist) controls.target.lerp(tmpV.copy(h.point).setY(0), 1 - nd / dist);
    tmpV.copy(camera.position).sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(tmpV, nd);
    clampTarget(); camTw.k = 1;
  }
  function scrollBy(dx, dz) {
    const k = camera.position.distanceTo(controls.target) * .0011;
    controls.target.x += dx * k; controls.target.z += dz * k; camera.position.x += dx * k; camera.position.z += dz * k;
    clampTarget(); camTw.k = 1;
  }
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    if (e.ctrlKey || !isZoomed()) dolly(Math.exp(e.deltaY * (e.ctrlKey ? .012 : .0016)), e);
    else scrollBy(e.shiftKey ? e.deltaY : e.deltaX, e.shiftKey ? 0 : e.deltaY);
  }, { passive: false });

  /* ---------- interaction ---------- */
  const ray = new THREE.Raycaster(), m2 = new THREE.Vector2();
  let down = null, lastTap = 0, hoverKey = null, armed = false;
  const pick = e => {
    const r = canvas.getBoundingClientRect(); m2.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(m2, camera);
    const popHit = ray.intersectObjects(live.map(l => l.wrap), true).find(h => h.object.visible !== false && !h.object.isSprite && !(h.object.material?.transparent && h.object.material.opacity < .12));
    if (popHit) { const rec = popHit.object.userData.pop; return { pop: rec, part: partName(popHit.object, rec?.wrap), point: popHit.point }; }
    const pg = ray.intersectObjects([pages.L, pages.R], false)[0];
    return pg ? { page: pg.object, point: pg.point } : null;
  };
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointermove', e => {
    if (down || mobile) return;
    const h = pick(e), key = h?.pop ? h.pop.def.label + '|' + h.part : null;
    canvas.style.cursor = h?.pop ? 'pointer' : '';
    if (key !== hoverKey) { hoverKey = key; showTip(h, e); } else if (key) moveTip(e);
  });
  canvas.addEventListener('pointerup', e => {
    if (!down) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7; down = null; if (moved) return;
    const h = pick(e); const now = performance.now();
    if (armed && h) { armed = false; camTw.zoomed = true; zoomTo(h.point); return; }
    if (h?.pop) {
      // phone: first tap names the part, a tap on the button opens the lab; desktop: click opens the lab
      if (mobile) { showTip(h, e, true); return; }
      if (h.pop.def.lab) onOpenLab(h.pop.def.lab); return;
    }
    tip.classList.remove('show');
    if (now - lastTap < 330) { lastTap = 0; if (isZoomed()) { camTw.zoomed = false; goView(focus); } else if (h) { camTw.zoomed = true; zoomTo(h.point); } }
    else lastTap = now;
  });
  function showTip(h, e, tap) {
    if (!h?.pop) { tip.classList.remove('show'); return; }
    const d = h.pop.def, name = h.part || d.label || '';
    tip.innerHTML = `<b>${name}</b>${h.part && d.label && h.part !== d.label ? `<small class="g">${d.label}</small>` : ''}` +
      (d.lab ? (tap ? '<button>افتح المختبر</button>' : '<small>اضغط لفتح المختبر</small>') : '');
    tip.classList.toggle('tap', !!tap); tip.classList.add('show'); moveTip(e);
    const b = tip.querySelector('button'); if (b) b.onclick = () => { tip.classList.remove('show'); onOpenLab(d.lab); };
  }
  function moveTip(e) { const r = host.getBoundingClientRect(); tip.style.left = (e.clientX - r.left) + 'px'; tip.style.top = (e.clientY - r.top) + 'px'; }

  /* ---------- loop ---------- */
  let on = false, raf = 0, last = performance.now(), turning = null, current = { L: null, R: null };
  function resize() {
    const r = host.getBoundingClientRect(); if (!r.width) return;
    renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
  }
  new ResizeObserver(() => { resize(); if (on && camTw.k >= 1 && !camTw.zoomed) goView(focus, false); }).observe(host);
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now; const t = now / 1000;
    if (camTw.k < 1) {
      camTw.k = Math.min(1, camTw.k + dt / camTw.d); const e = easeIO(camTw.k);
      camera.position.lerpVectors(camTw.p0, camTw.p1, e); controls.target.lerpVectors(camTw.t0, camTw.t1, e);
    }
    if (turning) turning(dt);
    stepPopups(dt, t);
    controls.update(); if (camTw.k >= 1) clampTarget(); applyMode(); renderer.render(scene, camera);
  }

  function setSpread(L, R, page) {
    current = { L, R };
    buildBlocks(page);
    shapeStatic(pages.L.geometry, -1, hL); shapeStatic(pages.R.geometry, 1, hR);
    setPage('L', L); setPage('R', R);
    foldAll(true);
    [['L', L], ['R', R]].forEach(([sd, n]) => { if (n) spawnPopups(n, sd === 'L' ? -1 : 1); });
  }

  return {
    get on() { return on; },
    // advance the scene by hand (used for testing when the page is in the background and frames don't run)
    step(sec = 1, fps = 30) { for (let i = 0; i < sec * fps; i++) { last -= 1000 / fps; frame(performance.now()); cancelAnimationFrame(raf); } },
    debug: () => ({ live: live.map(r => ({ page: r.page, k: r.k, dir: r.dir, delay: r.delay })), pops: Object.keys(POP) }),
    setPopups(p) { POP = p; },
    isZoomed, scrollBy,
    resetView() { camTw.zoomed = false; goView(focus); },
    armZoom() { armed = true; },
    zoomIn(f = .7) { dolly(f); },
    enable(state) {
      on = true; canvas.style.display = 'block'; resize();
      setSpread(state.L, state.R, state.page); goView(state.focus || 0, false);
      last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
    },
    disable() { on = false; canvas.style.display = 'none'; tip.classList.remove('show'); cancelAnimationFrame(raf); foldAll(true); live.forEach(r => r.k = 0); clearDead(); dropLeaf(); turning = null; },
    pause(v) { if (!on) return; if (v) cancelAnimationFrame(raf); else { last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); } },
    show(state) {
      if (!on) return;
      if (state.L === current.L && state.R === current.R) { if ((state.focus || 0) !== focus) goView(state.focus || 0); return; }
      setSpread(state.L, state.R, state.page); goView(state.focus || 0);
    },
    // animate turning from the current spread to the next/previous one; resolves when done
    turn(dir, next) {
      return new Promise(resolve => {
        if (!on || turning) return resolve(false);
        const frontN = dir > 0 ? current.L : current.R, backN = dir > 0 ? next.R : next.L;
        // fold the pop-ups on the page that turns, then turn
        live.forEach(r => { if (r.page === frontN) { r.dir = -1; r.delay = 0; r.speed = 3.5; } });
        const t0 = performance.now(); let p = 0, tl = 0;
        if (camTw.zoomed) { camTw.zoomed = false; goView(next.focus || 0); }
        // timed on the wall clock so a slow device still finishes the turn on time
        turning = () => {
          const el = (performance.now() - t0) / 1000;
          if (el < .25) return;
          if (!leaf) {
            tl = performance.now();
            leaf = makeLeaf(dir, frontN, backN);
            if (dir > 0) setPage('L', next.L); else setPage('R', next.R);
            live.forEach(r => { if (r.page === (dir > 0 ? current.L : current.R)) { r.dir = -1; r.k = 0; } }); clearDead();
          }
          p = Math.min(1, (performance.now() - tl) / 1050); shapeLeaf(leaf, easeIO(p));
          if (p >= 1) {
            turning = null; dropLeaf();
            setSpread(next.L, next.R, next.page); goView(next.focus || 0);
            resolve(true);
          }
        };
      });
    },
  };
}

function woodTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
  g.fillStyle = '#4e3322'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 300; i++) {
    const y = Math.random() * 1024;
    g.strokeStyle = `rgba(${Math.random() < .5 ? '25,12,4' : '140,95,60'},${Math.random() * .09})`; g.lineWidth = 1 + Math.random() * 5;
    g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= 1024; x += 64) g.lineTo(x, y + Math.sin(x / 150 + i) * 8 + Math.random() * 2); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4); t.anisotropy = 8; return t;
}
function leatherTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * .08})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); return t;
}
function edgeTexture() {
  const c = document.createElement('canvas'); c.width = 8; c.height = 256; const g = c.getContext('2d');
  // gilt in Zidni sand (#D4B896 = 212,184,150) with fine leaf-by-leaf variation
  for (let y = 0; y < 256; y++) { const v = 204 + Math.floor(Math.random() * 18); g.fillStyle = `rgb(${v},${v - 28},${v - 62})`; g.fillRect(0, y, 8, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 1); return t;
}
