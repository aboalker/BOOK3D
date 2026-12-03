// Node environment for loading the book's browser modules headlessly: resolves 'three' to the vendored copy
// and stubs the few DOM calls the modules make at import/build time. Import this first.
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

export const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const threeUrl = pathToFileURL(path.join(root, 'vendor/three.module.js')).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === 'three' ? { url: ${JSON.stringify(threeUrl)}, shortCircuit: true } : n(s, c); }`));
const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : any), apply: () => any });
const fakeEl = () => ({ style: {}, width: 0, height: 0, getContext: () => any, addEventListener() {}, removeEventListener() {} });
globalThis.document ??= { createElement: fakeEl, createElementNS: fakeEl };
globalThis.window ??= globalThis;
export const load = rel => import(pathToFileURL(path.join(root, rel)).href);
