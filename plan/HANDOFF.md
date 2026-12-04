# Handoff - state of the book (2026-12-04)

Repo: `C:\Users\dell\Desktop\BOOK3D`, branch `units-2-3` (nothing pushed). Start with `AGENTS.md`.
`npm run check` -> ALL CHECKS PASSED. Serve: `python -m http.server 8137` -> http://localhost:8137/index.html

## Done
- Whole book wired: pages 1-202, all 6 units, content map `js/books/phys9.js`, Zidni brand everywhere.
- Labs (28): unit 1 (8), unit 2 (7), unit 3 (3), unit 4 (5: solution, salts, acidbase, conductivity, reactions),
  unit 5 (2: molecules, refinery), unit 6 (1: radiation). Each page flag opens the matching book step (`variants`).
- Pop-ups: all units (`js/popups/*.js`). Hints: all units (`js/hints/*.js`, ~860 questions).
- Audits: curriculum audit of all labs done; pedagogy review done for units 2-3 and `js/hints/u4.js`.
- Tools/docs: `tools/check-all.mjs`, `tools/catalog.mjs`, `?selftest=1`, `npm run e2e`, `ZidniBook.labStep(s)`,
  docs in `docs/`.

## Left to do (in this order)
1. **Pedagogy review of `js/hints/u56.js`** (pages 162-199) - stopped by a usage limit. Same brief as the u4 review:
   recompute every `a`/`ca`, no hint leaks the answer, add lab variants to links (molecules: carbon/compare/alkanes/
   alkenes/alkynes, conductivity: organic, refinery: heat, radiation: nucleus/isotopes/field/shield), Arabic proof-read.
   Then `node tools/check.mjs hints js/hints/u56.js`.
2. **Visual pass of the chemistry labs and pop-ups in a real, visible browser** (1440x860, 375x812, 844x390):
   framing, label size, animations. Known: `reactions` scenes are a bit small; chemistry labs except `reactions` use a
   view offset `shift: .135` in `LABS` (phys9.js) because they were framed for a panel overlay - reframing them and
   removing `shift` is cleaner. Phone landscape: some lab cameras too close (pendulum).
3. `npm run catalog`, update `docs/CHANGE-GUIDE.md` if new kinds of change appeared, commit.
4. Owner decisions pending (see below), then merge/push only when the owner asks.

## Owner decisions pending
- Invented «جرّب بنفسك» practice exercises (new numbers) in hints: keep or remove.
- Molar volume 22.4 L and "air = 1/5 oxygen" are used in unit 5 hints but not stated in this book.
- p159 problem 2 prints Zn 6.5 (likely 65); hint treats it as a misprint.
- Pendulum lab has an exploration slider for thread length (book does not teach T vs l).
- Book typos list: in the reports summarised in `plan/decisions.md` and the session notes (p46, p95, p100, p103, p134,
  p135 figure electrode labels swapped, p188 figure title, p193 colour legend: neutron red / proton grey).
