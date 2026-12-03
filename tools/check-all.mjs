// Run every headless check in one go and validate the content map.
// Usage (from the BOOK3D folder): node tools/check-all.mjs
// Exit code 0 = all good. Needs only Node 20+ (no browser, no npm install).
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { root } from './env.mjs';

const fails = [];
const run = (kind, file, extra = []) => {
  try { const out = execFileSync(process.execPath, [path.join(root, 'tools/check.mjs'), kind, file, ...extra], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); if (/FAIL/.test(out)) fails.push(`${file}: ${out.split('\n').filter(l => /FAIL/.test(l)).join('; ')}`); }
  catch (e) { fails.push(`${file}: ${(e.stderr || e.message).split('\n').filter(Boolean).slice(0, 3).join(' / ')}`); }
};

// content map (imported with a stub for dynamic imports so labs are not loaded here)
const map = await import(pathToFileURL(path.join(root, 'js/books/phys9.js')).href);
const labIds = Object.keys(map.LABS);

// labs: every variant
for (const id of labIds) {
  const file = `js/labs/${id}.js`;
  if (!existsSync(path.join(root, file))) { fails.push(`missing lab file ${file}`); continue; }
  const src = (await import(pathToFileURL(path.join(root, file)).href).catch(() => null));
  const variants = Object.keys(src?.default?.variants || {});
  run('lab', file, variants);
  process.stdout.write(`lab ${id} (${variants.length} variants) checked\n`);
}
for (const f of readdirSync(path.join(root, 'js/popups')).filter(f => f.endsWith('.js'))) { run('popups', `js/popups/${f}`); console.log(`popups ${f} checked`); }
for (const f of readdirSync(path.join(root, 'js/hints')).filter(f => f.endsWith('.js'))) { run('hints', `js/hints/${f}`); console.log(`hints ${f} checked`); }

// content map consistency
for (let p = 1; p <= map.MAXP; p++) for (const d of ['pages', 'pages-hd']) if (!existsSync(path.join(root, d, `p${p}.jpg`))) fails.push(`missing image ${d}/p${p}.jpg`);
for (let p = 1; p <= map.MAXP; p++) if (!map.LESSONS.some(l => p >= l.from && p <= l.to)) fails.push(`page ${p} belongs to no lesson in LESSONS`);
for (const [, items] of map.TOC) for (const [p] of items) if (p < 1 || p > map.MAXP) fails.push(`TOC page ${p} out of range`);
for (const [p, [id]] of Object.entries(map.PAGE_LAB)) if (!map.LABS[id]) fails.push(`PAGE_LAB ${p}: unknown lab ${id}`);
for (const f of map.HINT_FILES.concat(map.POPUP_FILES)) if (!existsSync(path.join(root, 'js/books', f))) fails.push(`listed file missing: ${f}`);
// hint lab links -> existing lab + variant
for (const f of map.HINT_FILES) {
  const h = (await import(pathToFileURL(path.join(root, 'js/books', f)).href)).default;
  for (const [p, qs] of Object.entries(h)) for (const q of qs) if (q.lab) {
    const [id, v] = q.lab;
    if (!map.LABS[id]) { fails.push(`${f} p${p} «${q.t}»: unknown lab ${id}`); continue; }
    if (v && id !== 'wire') { const m = (await import(pathToFileURL(path.join(root, `js/labs/${id}.js`)).href)).default; if (!m.variants?.[v]) fails.push(`${f} p${p} «${q.t}»: lab ${id} has no variant ${v}`); }
  }
}

console.log(fails.length ? `\nFAIL (${fails.length}):\n- ` + fails.join('\n- ') : '\nALL CHECKS PASSED');
process.exitCode = fails.length ? 1 : 0;
