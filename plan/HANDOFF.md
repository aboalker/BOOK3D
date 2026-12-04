# Handoff - state of the book (2026-12-04, updated)

Repo: `C:\Users\dell\Desktop\BOOK3D`, branch `units-2-3` (nothing pushed). Start with `AGENTS.md`.
`npm run check` -> ALL CHECKS PASSED. Serve: `python -m http.server 8137` -> http://localhost:8137/index.html
The demo copy `mvp-chat/frontend/public/book` is still the old Unit-1-only version; BOOK3D is the working copy.

## Done
- Whole book wired: pages 1-202, all 6 units, content map `js/books/phys9.js`, Zidni brand everywhere.
- Labs (28): unit 1 (8), unit 2 (7), unit 3 (3), unit 4 (5: solution, salts, acidbase, conductivity, reactions),
  unit 5 (2: molecules, refinery), unit 6 (1: radiation). Each page flag opens the matching book step (`variants`).
- Pop-ups: all units (`js/popups/*.js`). Hints: all units (`js/hints/*.js`, ~860 questions).
- Audits: curriculum audit of all labs; pedagogy review of all hint files (units 2-3, u4, u56: 148 questions on
  pp 162-199, answers recomputed, leaks removed, lab variants, labs removed where the lab shows the answer).
- Visual pass: lab framing now adapts in `resizeLab()` (js/app.js): wider fov on narrow canvases (laptop beside the
  panel, phone portrait) and short ones (phone landscape). Fixes `reactions` cut at the sides and `pendulum` stand cut
  on phone landscape. `shift` kept (works; see docs/ARCHITECTURE.md gotchas).
- Tools/docs: `tools/check-all.mjs`, `tools/catalog.mjs`, `?selftest=1`, `npm run e2e`, `ZidniBook.labStep(s)`.

## Left to do
1. Owner decisions below, then merge/push only when the owner asks; copy to the demo's `public/book` if wanted.
2. Optional: on phone portrait some scenes are now small (whole apparatus visible); a per-lab `camPhone` could zoom in.

## Owner decisions pending
- Invented «جرّب بنفسك» practice exercises (new numbers) in hints: keep or remove.
- Molar volume 22.4 L (p177 Q6-3, p184 P1-1, P2-2, P2-4, p186 P1-3, p187 P2-3) and "air = 1/5 oxygen" (p184 P2-4)
  are used in hints but not stated in this book.
- p159 problem 2 prints Zn 6.5 (likely 65); hint treats it as a misprint.
- Pendulum lab has an exploration slider for thread length (book does not teach T vs l).
- Book typos/ambiguities: p46, p95, p100, p103, p134, p135 (electrode labels swapped), p170 (Q1-2 two inorganic
  options; table first row unclear), p184 (masses line numbered as item 6), p188 (figure titled «إزالة الكبريت» but
  shows fractional distillation; overlapping bands), p191 (unit-6 cover says «الوحدة الخامسة»), p193 («النّواة
  الثّالثة» ambiguous in RTL; colour legend), p198 Q2-1 (book says U-235 dates the Earth; usually U-238; kept),
  p199 («مستقرّة» never defined). Spelling of ethane/ethylene/acetylene varies across pages; prompts copy each page.
