import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { registerServiceWorker } from '../web-app/js/pwa.js';

const root = new URL('../web-app/', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

test('manifeste : nom, start_url, icône existante, mode autonome', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.ok(m.name && m.short_name);
  assert.equal(m.display, 'standalone');
  assert.ok(existsSync(new URL(m.start_url, root)));
  assert.ok(m.icons.length >= 1);
  for (const i of m.icons) assert.ok(existsSync(new URL(i.src, root)), i.src);
  assert.match(read('index.html'), /rel="manifest"/);
  assert.match(read('rps.html'), /rel="manifest"/);
});

test('service worker : chaque fichier de la liste existe, tous les modules JS et CSS y sont, aucune origine externe', () => {
  const sw = read('sw.js');
  const files = [...sw.matchAll(/'(\.\/[^']*)'/g)].map((m) => m[1]);
  for (const f of files) assert.ok(existsSync(new URL(f, root)), 'absent : ' + f);
  const walk = (dir) => readdirSync(new URL(dir, root)).flatMap((n) => {
    const p = dir + n; return statSync(new URL(p, root)).isDirectory() ? walk(p + '/') : [p];
  });
  for (const f of [...walk('js/'), ...walk('css/')]) assert.ok(files.includes('./' + f), 'non mis en cache : ' + f);
  assert.doesNotMatch(sw, /https?:\/\//, 'aucune URL externe');
  assert.match(sw, /url\.origin !== self\.location\.origin\) return/, 'les autres origines ne sont jamais interceptées');
});

test('enregistrement : seulement en https ou sur localhost, erreurs absorbées', async () => {
  const calls = [];
  const nav = { serviceWorker: { register: (u) => { calls.push(u); return Promise.reject(new Error('refusé')); } } };
  assert.equal(registerServiceWorker(nav, { protocol: 'https:', hostname: 'x.example' }), true);
  assert.equal(registerServiceWorker(nav, { protocol: 'http:', hostname: 'localhost' }), true);
  assert.equal(registerServiceWorker(nav, { protocol: 'http:', hostname: 'x.example' }), false);
  assert.equal(registerServiceWorker({}, { protocol: 'https:', hostname: 'x' }), false);
  assert.deepEqual(calls, ['sw.js', 'sw.js']);
  await new Promise((r) => setTimeout(r, 0));
});
