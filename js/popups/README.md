# Pop-up models (3D figures that rise out of the book page)

In the 3D book view, each page can carry pop-ups: small animated 3D models that stand on top of a printed figure,
like a pop-up book. The 2D figure stays printed underneath; the model must look like that figure (same parts, same colours
and arrangement as the book's drawing) but alive: moving current, rotating field arrows, a spinning wheel, a needle that swings.

A module exports a map page -> list of pop-ups:

```js
import { THREE, V, mat, copperMat, basic, COL, makeArrow, fieldLines, makeBarMagnet, makeHorseshoe, makeCompass, stepCompass, poleBadge, textSprite } from '../core.js';
export default {
  10: [{
    u: .27, v: .82,     // centre of the printed figure on the page image: u 0 = left edge .. 1 = right edge, v 0 = top .. 1 = bottom
    w: .34,             // width of the printed figure as a fraction of the page width
    lab: 'wire',        // optional: lab id opened when the student taps the model (wire, loop, sol, laplace, motor, barlow, induction, generator)
    label: 'حقل سلك مستقيم', // short Arabic name shown on hover/tap
    build(g, s) {       // g: empty group whose origin sits on the page surface at the figure centre. s: figure width in world units.
      // World axes at the page: +x = towards the page's right edge, -z = towards the page's top edge, +y = up out of the paper.
      // Fit the model inside a footprint of about s by s (x by z) and a height of about 0.4 s to 1.1 s.
      return { update(dt, t) {} };  // animate; reuse vectors, no per-frame allocation
    },
  }],
};
```

Page size in world units: width 3, height 4. Typical s is 0.6 to 1.5, so build at that scale (core helpers are sized for a 10-unit lab table:
scale their groups down, e.g. `obj.scale.setScalar(s / 3)`).

Rules: light enough for a phone (keep each pop-up under ~150 meshes, no InstancedMesh over 800, no shadows setup — the engine sets castShadow on meshes itself),
no glow/neon/emoji, rounded friendly geometry, colours taken from the book's drawing (the book uses red copper wires/arrows, blue field lines,
yellow/cream backgrounds, red N / blue S). Text only via textSprite/poleBadge and only when the book's figure has that label (N, S, I, B, F).
