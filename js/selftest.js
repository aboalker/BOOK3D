// In-browser self-test. Open index.html?selftest=1 (add &fast=1 to skip the act buttons).
// It walks every page, opens the hints of every page that has hints, opens every lab in every variant,
// presses every action button, and checks the readout for NaN/undefined. Any console error or uncaught
// exception is recorded. The result is shown in a panel and stored in window.__selftest
// (tools/e2e.mjs reads it with a headless browser; a human or an agent can also just open the URL).
import { MAXP, PAGE_LAB, LABS } from './books/phys9.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const $ = s => document.querySelector(s);

export async function runSelfTest({ fast = false } = {}) {
  const errors = [], warnings = [], log = [];
  let where = 'start';
  addEventListener('error', e => errors.push(`[${where}] ${e.message}`));
  addEventListener('unhandledrejection', e => errors.push(`[${where}] ${e.reason?.message || e.reason}`));
  const oe = console.error; console.error = (...a) => { errors.push(`[${where}] ${a.map(String).join(' ')}`); oe(...a); };
  const Z = window.ZidniBook;
  const panel = document.createElement('pre');
  panel.style.cssText = 'position:fixed;inset:auto 12px 12px 12px;max-height:45vh;overflow:auto;z-index:99;background:#0A352B;color:#F5F6F4;padding:12px 14px;border-radius:14px;font:12px/1.5 monospace;direction:ltr;text-align:left';
  document.body.append(panel);
  const say = s => { log.push(s); panel.textContent = log.slice(-40).join('\n'); };

  // 1. pages and hints (plain mode: no page-turn animation, so the DOM is final right after goTo)
  Z.setPlain(true);
  for (let p = 1; p <= MAXP; p++) {
    where = `page ${p}`; Z.goTo(p); await sleep(120);
    const half = [...document.querySelectorAll('#R, #L')].find(el => +el.querySelector('img')?.dataset.n === p);
    const flags = half ? half.querySelectorAll('.tabs .tab.hint').length : 0;
    if (flags) { Z.openHints(p); await sleep(60); if (!document.querySelectorAll('#hlist .q').length) errors.push(`[page ${p}] hints flag but the drawer is empty`); }
  }
  Z.setPlain(false);
  say(`pages 1..${MAXP} visited`);

  // 2. page flags point to existing labs and variants
  for (const [p, [id, v]] of Object.entries(PAGE_LAB)) {
    if (!LABS[id]) { errors.push(`[PAGE_LAB ${p}] unknown lab ${id}`); continue; }
    if (v) { const m = (await LABS[id].load()).default; if (!m.variants?.[v] && id !== 'wire') errors.push(`[PAGE_LAB ${p}] lab ${id} has no variant ${v}`); }
  }

  // 3. every lab x every variant
  for (const id of Object.keys(LABS)) {
    const m = (await LABS[id].load()).default;
    for (const v of [undefined, ...Object.keys(m.variants || {})]) {
      where = `lab ${id}${v ? ':' + v : ''}`;
      await Z.openLab(id, v); await sleep(700);
      const ro = () => ['#cOut', '#bOut', '#fOut'].map(s => $(s)?.textContent || '').join(' | ');
      if (/NaN|undefined|Infinity/.test(ro())) errors.push(`[${where}] readout: ${ro()}`);
      if (!fast) {
        const acts = [...document.querySelectorAll('#side .sw button[data-a]')].filter(b => b.offsetParent);
        for (const b of acts) { where = `lab ${id}${v ? ':' + v : ''} act «${b.textContent.trim()}»`; b.click(); await sleep(250); if (/NaN|undefined|Infinity/.test(ro())) errors.push(`[${where}] readout: ${ro()}`); }
      }
      say(`ok  ${id}${v ? ':' + v : ''}`);
    }
  }
  where = 'end'; Z.closeLab(); Z.goTo(8);
  const result = { ok: errors.length === 0, errors, warnings, labs: Object.keys(LABS).length, pages: MAXP };
  window.__selftest = result;
  say(result.ok ? `PASS: ${MAXP} pages, ${result.labs} labs, no errors` : `FAIL: ${errors.length} errors\n` + errors.join('\n'));
  console.error = oe;
  return result;
}
