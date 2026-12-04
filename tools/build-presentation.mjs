#!/usr/bin/env node
// Génère documentation/PRESENTATION.html (page autonome) : remplace {{img:nom}} par l'image en data URI.
// Usage : node tools/build-presentation.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const docs = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'documentation');
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const tpl = readFileSync(path.join(docs, 'presentation.template.html'), 'utf8');
const html = tpl.replace(/\{\{img:([\w.-]+)\}\}/g, (_, name) => {
  const file = path.join(docs, 'screenshots', name);
  return `data:${MIME[path.extname(name)]};base64,${readFileSync(file).toString('base64')}`;
});
const out = path.join(docs, 'PRESENTATION.html');
writeFileSync(out, html);
console.log(`écrit : ${out} (${Math.round(html.length / 1024)} Ko)`);
