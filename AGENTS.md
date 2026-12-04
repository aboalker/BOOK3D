# AGENTS.md - start here (any AI agent or developer)

Zidni interactive 3D textbook: Syrian grade 9 Physics & Chemistry, the whole book, Units 1-6 (pages 1-202).
Static site (HTML + ES modules + vendored three.js r170). **No build step.** Node is only used for checks.

## Read in this order (stop as soon as you know which file to open)
1. `docs/CHANGE-GUIDE.md` - "I want to change X" -> the one file and the search string to open. Most edits need nothing else.
2. `docs/CATALOG.md` - generated list of every lesson, lab (pages, variants, controls), pop-up and hint file.
3. `docs/ARCHITECTURE.md` - how the pieces fit, contracts, data flow, gotchas.
4. `docs/TESTING.md` - how to test everything and the report template.
5. `docs/DEPLOY.md` - putting it on a server for many users.
Contracts for the content modules: `js/labs/README.md`, `js/popups/README.md`, hints format in `docs/ARCHITECTURE.md`.

## Commands
```
npm run serve      # http://localhost:8137/index.html   (or: python -m http.server 8137)
npm run check      # every lab x variant, pop-up, hint file + content-map consistency (Node only, ~1 min)
npm run catalog    # regenerate docs/CATALOG.md after adding/changing content
npm run e2e        # real headless browser run (needs: npm install && npx playwright install chromium)
```
In a browser: `index.html?selftest=1` runs the same walk-through in the page and prints PASS/FAIL.

## Rules that must not be broken
- **The textbook is the source of truth.** Words, symbols, units and the order of experiment steps are copied from
  the page images in `pages-hd/pN.jpg` (N = printed page number). Never add formulas the grade does not teach.
- **Hints never give the answer** (no final number, no correct choice, no "true/false" verdict in a hint).
- All visible text is correct Modern Standard Arabic. Code, identifiers and comments are English.
- Science colours stay science colours (N red, S blue, field lines blue, forces orange). Brand colours (green/sand)
  are for UI chrome only: tokens in `css/book.css` `:root`.
- One file = one owner per change. Do not reformat files you are not changing. Run `npm run check` before you finish.
- Do not edit `vendor/` or the page images. Do not edit `docs/CATALOG.md` by hand.
