// End-to-end test in a real headless browser (Chromium via Playwright).
// One-time setup:  npm install   then   npx playwright install chromium
// Run:             npm run e2e        (or: node tools/e2e.mjs)
// It serves the book, runs the in-page self-test (js/selftest.js: every page, hints drawer, every lab and variant,
// every action button) at laptop size, then opens sample pages at phone sizes and saves screenshots to test-results/.
// Exit code 0 = no errors. The report is printed and written to test-results/report.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { root } from './env.mjs';
import { serve } from './serve.mjs';

const PORT = 8199, base = `http://127.0.0.1:${PORT}/index.html`, outDir = path.join(root, 'test-results');
mkdirSync(outDir, { recursive: true });
const srv = await serve(PORT);
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const report = { selftest: null, sizes: [] };
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });
  page.on('pageerror', e => console.log('pageerror:', e.message));
  await page.goto(`${base}?selftest=1&view=flat`);
  await page.waitForFunction(() => window.__selftest, null, { timeout: 15 * 60e3, polling: 2000 });
  report.selftest = await page.evaluate(() => window.__selftest);
  for (const [name, w, h] of [['laptop', 1440, 860], ['phone-portrait', 375, 812], ['phone-landscape', 844, 390]]) {
    const p = await browser.newPage({ viewport: { width: w, height: h } });
    const errs = []; p.on('console', m => m.type() === 'error' && errs.push(m.text())); p.on('pageerror', e => errs.push(e.message));
    for (const pg of [9, 39, 53, 72, 89, 96]) {
      await p.goto(`${base}?page=${pg}`); await p.waitForTimeout(2500);
      await p.evaluate(() => window.ZidniBook?.book3d?.step?.(3));
      await p.screenshot({ path: path.join(outDir, `${name}-p${pg}.png`) });
    }
    report.sizes.push({ name, errors: errs.filter(e => !/404|favicon/.test(e)) }); await p.close();
  }
} finally { await browser.close(); srv.close(); }
writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
const errs = (report.selftest?.errors || []).concat(...report.sizes.map(s => s.errors.map(e => `[${s.name}] ${e}`)));
console.log(errs.length ? `FAIL (${errs.length}):\n- ${errs.join('\n- ')}` : `PASS: ${report.selftest.pages} pages, ${report.selftest.labs} labs, 3 screen sizes. Screenshots in test-results/`);
process.exitCode = errs.length ? 1 : 0;
