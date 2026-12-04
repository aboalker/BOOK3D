# Testing guide (for a human or an AI agent such as OpenCode)

Goal: find every bug and every place that differs from the textbook, and write one report. Do not fix things while
testing unless asked; report them with exact steps.

## 1. Automatic checks (no browser, ~1 minute)
```
npm run check
```
Builds every lab in every variant, drives every slider to its limits, presses every button, loads every pop-up and
hint file, and validates the content map (missing images, pages without a lesson, broken lab links). Must end with
`ALL CHECKS PASSED`. Any `FAIL` line goes in the report as-is.

## 2. Real browser run (Playwright, ~10 minutes)
```
npm install
npx playwright install chromium
npm run e2e
```
Runs `index.html?selftest=1` (every page, every hints drawer, every lab and variant, every action button) and opens
sample pages at laptop 1440x860, phone 375x812 and phone landscape 844x390. Output: PASS/FAIL list,
`test-results/report.json`, and screenshots `test-results/*.png` (look at them if you can view images; otherwise list
them for the human).
Without Playwright: start `npm run serve` and open `http://localhost:8137/index.html?selftest=1` in any browser.

## Tip: driving labs from a script
A hidden or background browser tab freezes `requestAnimationFrame`. Advance time yourself: `ZidniBook.book3d.step(seconds)` for the 3D book and `ZidniBook.labStep(seconds)` for an open lab (runs the lab at 30 frames per second). Press a lab button with `document.querySelector('#side button[data-a=<fn>]').click()`.

## 3. Content review against the book (the most valuable part)
The page images `pages-hd/pN.jpg` are the truth. If you cannot read images, review against the text you can read and
say so in the report. For each lesson in `docs/CATALOG.md`:
- **Hints** (`js/hints/*.js`): for every page, list each question of the printed page and confirm it exists; recompute
  every numeric answer `a` and every `ca` index; confirm no hint states the final number, the correct choice, or
  whether a statement is true/false; confirm the method matches the book's solved example; check the Arabic.
- **Labs** (`js/labs/*.js`): every visible string (title, lead, caption, labels, notes, readout formula, part names) uses
  the book's words, symbols and units; no formula beyond the grade; the readout formula substitutes the right numbers;
  the physics is right (directions, signs, conservation, units). Read `readout()` and `update()` code paths.
- **Content map** (`js/books/phys9.js`): lesson page ranges and TOC entries match the book's table of contents (p 3-4).

## 4. Manual interaction checklist (human, or an agent driving a browser)
For each lab (open from its page flag): every slider and typed value; every button; switching variants from the
page flags; tapping/dragging the 3D parts (door, magnet, plate holes, pendulum ball, coaster car, rope hand, bow);
hover/tap names; «فكّ القطع» / «أعد كما كانت» where present; back to the book returns to the same page.
Book: flip by buttons, keys and dragging; page jump with Arabic digits; index; plain mode; zoom-read and pan; pen
(laptop); 3D view on/off; pop-ups rise on their figures and open the right lab.
Phone portrait and landscape: one/two pages, flags readable, lab panel usable, nothing overlaps.

## Report template (write `test-results/REPORT.md`)
```
# Test report - <date> - <who/what model>
## Summary
- Automatic checks: PASS/FAIL (n)
- Browser self-test: PASS/FAIL (n)
- Content review: lessons reviewed, issues found (n)
## Bugs (most severe first)
| # | Where (file / page / lab:variant) | Steps to reproduce | Expected | Actual | Severity (blocker/major/minor) |
## Differences from the textbook
| # | Page | File + search string | Book says | Product says | Suggested fix |
## Arabic language issues
| # | File + search string | Current | Suggested |
## Hints that leak the answer or are wrong
| # | Page / question title | Problem | Suggested hint |
## Not tested and why
```
