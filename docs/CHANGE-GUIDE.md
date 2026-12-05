# Change guide: what to open for each kind of change

Each row names the only file you need and what to search for in it. Find ids and page numbers in `docs/CATALOG.md`.
After any change: `npm run check` (and `npm run catalog` if you added/renamed content).

## Content (most requests)
| I want to... | Open | Search for / do |
|---|---|---|
| Fix a hint's wording, answer or choices on page N | the hint file covering N (see CATALOG "Hints") | the key `N: [` then the question's `t:` title |
| Add a question to page N | same hint file | add an object `{ t, p, h:[3 hints], c?/ca?, a?/u?, lab? }` to the `N: [` array |
| Change which lab a page's flag opens, or the flag label | `js/books/phys9.js` | `PAGE_LAB` -> `N: [labId, variant, 'label']` |
| Rename a lesson / fix lesson page ranges | `js/books/phys9.js` | `LESSONS` |
| Change the index (الفهرس) entries | `js/books/phys9.js` | `TOC` |
| Change a lab's text (title, lead, caption, button, slider label) | `js/labs/<id>.js` | `title:` `lead:` `caption:` `ctl:` `sw:` `act:` near the top |
| Change what a page's lab step shows when opened | `js/labs/<id>.js` | `variants:` -> the variant name used in `PAGE_LAB` |
| Rename a part shown on hover | `js/labs/<id>.js` or `js/popups/<file>.js` | `named(` + the old Arabic name |
| Change the formula / note under a lab's readout | `js/labs/<id>.js` | `readout()` |
| Fix physics/animation of a lab | `js/labs/<id>.js` | `update(dt` (time-based; never assume 60 fps) |
| Move/resize a 3D pop-up on its printed figure | the pop-up file (CATALOG "Pop-ups") | the `N: [` entry: `u, v` = figure centre (0..1 from left/top), `w` = width fraction |
| Change what a pop-up looks like or which lab it opens | same | its `build(g, s)` / `lab:` / `label:` |
| Add a new lab | new `js/labs/<id>.js` (copy the contract from `js/labs/README.md`), register in `LABS` in `js/books/phys9.js`, link pages in `PAGE_LAB` | |
| Add a new pop-up file or hint file | create it, list it in `POPUP_FILES` / `HINT_FILES` in `js/books/phys9.js` | |
| Add the next unit / another book | see "Adding content" in `docs/ARCHITECTURE.md` | |

## Look and feel
| I want to... | Open | Search for |
|---|---|---|
| Change a brand colour everywhere | `css/book.css` | `:root` tokens `--z-green`, `--z-sand`, `--z-paper`... |
| Toolbar, index, page number box | `css/book.css` + `index.html` | `#bar` |
| Hints drawer look, feedback colours | `css/book.css` | `#hints`, `.verdict` |
| Lab side panel, sliders, buttons | `css/book.css` | `#side`, `.ctl`, `.sw`, `.power`, `.sw.steps`, `.sw.nav`, `.sw.toggles`, `.sw.resets` |
| How lab buttons are grouped (experiments / steps / switches / reset), the filled "next step" | `js/app.js` | `controlGroups`, `paintNext`; per lab: `kind`, `on`, `next()` (contract in `js/labs/README.md`) |
| Flags above/on the pages | `css/book.css` | `.tab.lab`, `.tab.hint`, `#pageActs` |
| Phone layout | `css/book.css` | `@media (max-width:760px), (max-height:520px)` |
| 3D book cover, page edges, ribbon, desk, lights | `js/book3d.js` | `cover`, `edge`, `ribbon`, `desk` |
| Lab room background / bench | `js/app.js` | `benchTexture`, `ensureLab` |
| Shared 3D parts (battery, switch, magnets, arrows, labels) | `js/core.js` | the `export function` name |

## Behaviour of the engine
| I want to... | Open | Search for |
|---|---|---|
| Numeric answer checking (tolerance, messages) | `js/app.js` | `تحقّق من جوابي` (inside `openHints`) |
| Page turning, drag-to-flip | `js/app.js` | `page curl`, `flip(` |
| Zoom/reading mode | `js/app.js` (flat) / `js/book3d.js` (3D) | `zoom` / `armZoom` |
| Messages to the phone app / URL params | `js/app.js` | `notify(`, `window.ZidniBook`, `START` |
| Lab runtime (side panel built from ctl/sw/act, variants) | `js/app.js` | `3D LAB RUNTIME`, `buildSide`, `openLab` |
