# Architecture

## Layers (each layer only depends on the ones above it)
```
index.html + css/book.css      markup and all styles (brand tokens in :root; phone rules in two @media blocks)
js/books/phys9.js              CONTENT MAP of one book: MAXP, LESSONS, TOC, PAGE_LAB, LABS registry, HINT_FILES, POPUP_FILES
js/app.js                      ENGINE: flat book, page curl, zoom, pen, hints drawer, lab runtime, URL + bridge API
js/book3d.js                   the 3D book on a desk (default view), places pop-ups on pages
js/core.js                     shared 3D toolkit used by labs and pop-ups (materials, battery, switch, magnets, arrows,
                               field lines, text sprites, named()/partName(), createAssembly() for take-apart/rebuild)
js/labs/<id>.js                one lab = one module (contract: js/labs/README.md)
js/popups/<file>.js            pop-up models per page range (contract: js/popups/README.md)
js/hints/<file>.js             hints per page range (format below)
js/selftest.js                 in-page walk-through test (?selftest=1)
pages/pN.jpg, pages-hd/pN.jpg  page images, 130 dpi and 230 dpi (HD used when zoomed and in 3D)
vendor/                        three.js r170 + OrbitControls, RoomEnvironment, RoundedBoxGeometry (do not edit)
tools/                         Node-only dev tools: check.mjs, check-all.mjs, catalog.mjs, serve.mjs, e2e.mjs, env.mjs
plan/                          decisions log with the owner
```
Lazy loading: lab modules load on first open (`LABS[id].load()`); hint and pop-up files load after the first render;
page images are preloaded only around the current page.

## Data flow
1. `app.js` imports the content map, renders the current page(s), then loads `HINT_FILES` (-> `HINTS[page]`) and
   `POPUP_FILES` (-> `POPUPS[page]`, given to `book3d.js`).
2. Each rendered page gets flags: a lab flag if `PAGE_LAB[page]` exists, a hints flag if `HINTS[page]` is non-empty.
3. `openLab(id, variant)`: loads the module, applies `module.variants[variant].state` and caption to the lab's live
   state `STATE[id]`, calls `build(group, state, ctx)`, builds the side panel from `ctl/sw/act`, then every frame
   calls `sim.update(dt, t)` and shows `sim.readout()`.
4. Outgoing events for the Zidni phone app / future chat tutor: `{type:'page', page}` and `{type:'lab', lab}` via
   `window.ZidniBridge.postMessage(JSON)` and `parent.postMessage({source:'zidni-book', ...})`.

## Public API
- URL: `?page=19`, `?view=flat|3d`, `?plain=1`, `?lab=motor`, `?selftest=1[&fast=1]`.
- `window.ZidniBook`: `goTo(n)`, `openLab(id, variant)`, `closeLab()`, `setPlain(bool)`, `openHints(page)`, `book3d`
  (`step(seconds)`, `isZoomed()`, `resetView()`).

## Contracts
- **Lab**: `js/labs/README.md`. Key points: `state` (if it has `on`, a circuit toggle appears), `ctl` sliders with typed
  values, `sw` toggles, `act` buttons calling `sim[fn]()`, `variants: { name: { state, caption } }` for book steps,
  `readout()` -> `{ cap, value, unit, formula, note }`. Name every part with `named(obj, 'Arabic book name')`.
  Shared helpers between energy labs live in `js/labs/energy.js` (exports `makeEnergyBars`, `makeTag`, `camTween`,
  `dragOn`, `fmtN`); `js/labs/induction.js` exports `makeGalvanometer`.
- **Pop-up**: `js/popups/README.md`: `{ [page]: [{ u, v, w, lab, label, build(g, s) -> { update(dt, t) } }] }`,
  under 150 meshes each.
- **Hints**: `{ [page]: [question] }`, question =
  `{ t: title, p: prompt (HTML), h: [hint1, hint2, hint3], c?: [choices], ca?: correctIndex, fix?: true (true/false
  item: ask the student to correct a false statement), a?: number (numeric answer, SI unit as the book asks),
  u?: unit label, lab?: [labId, variant] }`. Wrap math in `S_('...')` (from `js/hints/l1.js`) for LTR.
  Answer check: within 3% = correct; x10/x100/x1000 off = "power of ten"; within 15% = "very close"; reversed sign
  (when `a < 0` or the prompt mentions «إشارته») = "sign reversed"; `a: 0` is checked exactly.

## Adding content
- **Next unit of this book**: render pages (`python <skill>/scripts/render_pages.py BOOK.pdf . --from A --to B`), raise
  `MAXP`, add `LESSONS`/`TOC`, new labs in `LABS` (new group number `g` per lesson), `PAGE_LAB`, new hint and pop-up
  files in `HINT_FILES`/`POPUP_FILES`. Then `npm run check` and `npm run catalog`.
- **Another book** (e.g. Arabic, English): add `js/books/<book-id>.js` with the same exports and its own page folders;
  the engine imports the map in one line at the top of `js/app.js` (make that import switchable by URL when the
  second book exists).

## Gotchas already paid for
- PDF Arabic text is garbled: read page images. Page file number = printed page number in this book.
- Hidden browser panes freeze `requestAnimationFrame`: all motion is time-based (`dt`), use `ZidniBook.book3d.step(s)`.
- Canvases need CSS width/height (pen offset at 125% Windows scaling).
- `OrbitControls` grabs pointerdown first: custom drags use `{capture:true}` and disable controls while dragging.
- Invisible hit targets must be `side: THREE.DoubleSide` (a flat hit disc facing down cannot be tapped).
- The UI font cannot render the combining arrow U+20D7 (F⃗): use it only inside canvas sprites, never in HTML text.
- Neutral tone mapping keeps page colours true in 3D.
- Lab cameras: frame a lab's `cam`/`target` for a wide canvas (aspect about 1.45 or wider, height 520 px or more).
  `resizeLab()` in `js/app.js` widens the fov on narrower or shorter canvases (laptop beside the panel, phone portrait
  and landscape), so do not pull a camera back just to fit a phone. `shift` in `LABS` re-centres labs framed for a
  panel overlay; it is harmless, keep it unless you reframe that lab.
- The dev server sends `no-cache`, but another server already on port 8137 may not: if an edit "does nothing",
  reload with a new query string (`&v=2`).
