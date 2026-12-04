#!/usr/bin/env node
// Serveur statique minimal, sans dépendance, pour web-app/.
// Usage : node tools/serve.mjs [--port 5173] [--host 127.0.0.1]
// Par défaut il n'écoute que sur 127.0.0.1 (localhost est un contexte sécurisé : la caméra y est autorisée).
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'web-app');
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
const PORT = Number(opt('port', process.env.PORT || 5173));
const HOST = opt('host', process.env.HOST || '127.0.0.1');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};
const HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
};

const server = http.createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { ...HEADERS, Allow: 'GET, HEAD' }); return res.end(); }
    let rel = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (rel.includes('\0')) { res.writeHead(400, HEADERS); return res.end('Bad request'); }
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.normalize(path.join(ROOT, rel));
    if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403, HEADERS); return res.end('Forbidden'); }
    const st = await stat(file).catch(() => null);
    if (!st || !st.isFile()) { res.writeHead(404, { ...HEADERS, 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Not found'); }
    const body = await readFile(file);
    res.writeHead(200, { ...HEADERS, 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(400, HEADERS);
    res.end('Bad request');
  }
});

server.listen(PORT, HOST, () => console.log(`SMART-HAND web-app : http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}/  (racine : ${ROOT})`));
