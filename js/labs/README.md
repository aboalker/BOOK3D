# Lab module contract

Each lab is an ES module in this folder with a default export. `wire.js` is the reference implementation: read it first.
Shared helpers live in `../core.js` (import from there, never from three.js examples directly; `THREE` is re-exported).
The page is served statically; `three` resolves through an import map to three.js r170.

```js
export default {
  id: 'laplace',               // unique, used in URLs and PAGE map
  tab: 'القوة الكهرطيسية',      // short label for the mode switcher
  title: '...', lead: '...',   // side panel heading + one or two sentences (Arabic, plain, no emoji)
  caption: '...',              // one line shown at the bottom of the 3D view
  state: { on: true, I: 5 },   // initial values; the runtime keeps one live copy per lab (st)
                               // if `on` exists the runtime shows the circuit power toggle
  rebuild: ['N'],              // state keys whose change needs build() again (geometry changes)
  ctl: [{ k, l, min, max, step, u }],               // sliders + typed numeric inputs
  sw:  [{ k, l }] | [{ k, on, off, flip: true }],   // boolean toggles
  act: [{ l, fn }],            // extra buttons -> calls sim[fn]()
  variants: { name: { state: {...}, caption } }, // book steps: a page flag opens [id, variant]
  // any ctl/sw/act item may carry show: st => bool  (hidden when false; use it for multi-scene labs)
  goal: { v, t, tol? } | null, // challenge: done when |readout().value / v - 1| < tol (default .03)
  build(g, st, ctx) { return sim; },
};
```

`build` adds everything to group `g` (sits at the world origin) and returns:

```js
{
  floor: -0.62,                // table height under the scene
  cam: [x, y, z], target: [x, y, z],
  update(dt, time) {},         // per frame; read st live
  readout() { return { cap, value, unit, formula, note?, earth? } },
       // value: number (used by goal + display, formatted with sci()); formula: LTR string with the numbers substituted
       // note: optional Arabic line shown under the readout (e.g. circuit incomplete); earth: true to compare with Earth's field
  probe?() { return { pos: Vector3, show: bool, text?: string } },   // floating label in the 3D view
  assembly?,                   // from createAssembly(): runtime adds «فكّ القطع» and «أعد كما كانت» buttons
  onTap?(hit) { return true if handled },   // click on the scene that is not a drag; hit = three.js intersection
  [fn]() {}                    // any act handlers
  dispose?() {}
}
```

`ctx`: `{ canvas, camera, controls, scene, renderer, raycast(event, raycaster), consumeClick(), onDispose(fn), repaint(), setCaption(text) }`.
Shared chemistry glassware, liquids, ions, molecules and the conductivity rig live in `../chem.js`.
Objects with `userData.toggle = true` (e.g. `makeSwitch()`) flip `st.on` when clicked; the runtime handles that.

Style rules: physical, tactile, believable lab hardware; rounded geometry (`RoundedBoxGeometry`), copper wires, soft shadows (`shadows(g)` at the end).
No glow, no neon, no emoji. Arabic text only in strings. Field lines use `COL.field`, forces `COL.force`, current dots `COL.current`.
Keep it light enough for a phone: avoid more than ~3k instances or heavy per-frame allocations (reuse vectors).
