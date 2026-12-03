# Deploying for many users

## Short answer
The book is a **static site** (no server code, no database, no per-user state). Static files scale to thousands or
millions of users on any CDN at very low cost, so the architecture is ready. Before a public launch, do the
"must do" list below; none of it changes the app's code structure.

## Measured weight (2026-12-03)
| What | Size | When it loads |
|---|---|---|
| three.js | 1.3 MB (270 KB gzipped) | first visit, then cached |
| All JS (engine + labs + pop-ups + hints) | 1.1 MB (280 KB gzipped) | engine, hints and pop-ups at start; each lab on first open |
| One page image, normal / HD | ~140 KB / ~310 KB | only pages near the one being read; HD in 3D view and when zoomed |
| All page images | 15 MB + 32 MB | never all at once |
A first visit downloads roughly 1.5-2 MB; turning pages costs ~0.3-0.6 MB per spread.

## Where to host (pick one)
- **Cloudflare Pages** or **Netlify**: drag-and-drop or git-connected, free tier, global CDN, HTTPS, HTTP/2, compression.
- **S3 / R2 + CloudFront**, or any **nginx** server behind a CDN.
- Inside the Zidni phone app: load the hosted URL in the WebView (the bridge API is already there), or bundle the
  files into the app for offline use (larger app size).

## Must do before a public launch
1. **Rights**: the page images belong to the Syrian Ministry of Education. Get written permission or keep access
   behind the Zidni login. Keep the GitHub repo private.
2. **Caching headers** (no build step means file names do not change between releases):
   - `index.html`, `js/**`, `css/**`: `Cache-Control: no-cache` (browser revalidates with ETag, so updates arrive
     immediately and unchanged files cost a tiny 304).
   - `pages/**`, `pages-hd/**`, `vendor/**`: `Cache-Control: public, max-age=31536000, immutable`
     (if a page image is ever replaced, rename it or add `?v=2` where it is referenced).
   - Netlify/Cloudflare: put these rules in a `_headers` file at the site root.
3. **Compression**: enable gzip/brotli for `.js`, `.css`, `.html` (most CDNs do it by default).
4. **Fonts**: they load from Google Fonts. For users in regions where Google is slow or blocked, self-host
   IBM Plex Sans Arabic and Aref Ruqaa (woff2) in a `fonts/` folder and replace the `<link>` in `index.html`.
5. **Run the tests** (`docs/TESTING.md`) on the exact build you deploy, plus one pass on a real low-end Android phone
   (the 3D view and labs are the heaviest part; the plain mode «الوضع العادي» is the light fallback).

## Recommended soon
- Convert page images to WebP (about 30-40% smaller, same quality) and keep JPG as fallback.
- Error reporting (e.g. Sentry free tier, or a tiny endpoint) so crashes on students' phones are visible.
- Usage analytics through the existing bridge events (`page`, `lab`): which pages and labs students use.
- A service worker for offline reading of already-visited pages (useful with weak connections).

## Not needed
- No backend, database or login inside the book itself: identity and progress belong to the Zidni app around it.
- No build tool: the site runs as-is. (A bundler could cut the number of requests, but HTTP/2 makes that minor.)
