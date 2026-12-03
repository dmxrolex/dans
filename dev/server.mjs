// DEV ONLY: local stand-in for Telegram Serverless.
//   - serves web/ like the platform's static hosting
//   - runs tgcloud/endpoints/<name>.js for POST /api/<name>
// Outside Telegram there is no signed initData, so the dev client sends a fake
// user in the X-Dev-User header. This server listens on localhost only.
//
//   npm run dev            -> http://localhost:8787
//   PORT=9000 DEV_DB=dev/club.db npm run dev

import { register } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

register('./hooks.mjs', import.meta.url);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'web');
const PORT = Number(process.env.PORT || 8787);

const { initDb } = await import('./sdk/db.mjs');
const { EndpointError } = await import('./sdk/index.mjs');
const schema = await import(pathToFileURL(path.join(ROOT, 'tgcloud/schema.js')).href);
initDb(schema, process.env.DEV_DB || ':memory:');

const endpoints = new Map();
async function loadEndpoint(name) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) return null;
  if (endpoints.has(name)) return endpoints.get(name);
  const file = path.join(ROOT, 'tgcloud/endpoints', name + '.js');
  if (!fs.existsSync(file)) return null;
  const fn = (await import(pathToFileURL(file).href)).default;
  endpoints.set(name, fn);
  return fn;
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
  '.ico': 'image/x-icon', '.webp': 'image/webp',
};

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readBody(req, limit = 16 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function handleApi(req, res, name) {
  const fn = await loadEndpoint(name);
  if (!fn) return send(res, 404, { ok: false, error_type: 'NOT_FOUND', description: 'No such endpoint' });

  let user = null;
  // The dev client URI-encodes the header so non-Latin names survive HTTP.
  try { user = JSON.parse(decodeURIComponent(req.headers['x-dev-user'] || 'null')); } catch { /* ignore */ }
  if (!user || !Number.isInteger(user.id)) {
    return send(res, 401, { ok: false, error_type: 'UNAUTHORIZED', description: 'Missing init data' });
  }

  let input = {};
  try {
    const raw = await readBody(req);
    input = raw ? JSON.parse(raw) : {};
    if (!input || typeof input !== 'object' || Array.isArray(input)) input = {};
  } catch {
    return send(res, 400, { ok: false, error_type: 'BAD_REQUEST', description: 'Bad JSON' });
  }

  try {
    const ctx = { initData: { user, auth_date: Math.floor(Date.now() / 1000) } };
    const result = await fn(input, ctx);
    send(res, 200, { ok: true, result });
  } catch (e) {
    if (e instanceof EndpointError) {
      return send(res, 400, { ok: false, error_type: 'ENDPOINT_ERROR', description: e.description, parameters: e.parameters || {} });
    }
    console.error(`[endpoint ${name}]`, e);
    send(res, 500, { ok: false, error_type: 'INTERNAL', description: 'Internal error' });
  }
}

function handleStatic(req, res, urlPath) {
  let rel = decodeURIComponent(urlPath);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(WEB, rel));
  if (!file.startsWith(WEB + path.sep)) return send(res, 403, 'Forbidden', 'text/plain');
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, 'Not found', 'text/plain');
    send(res, 200, data, MIME[path.extname(file)] || 'application/octet-stream');
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/dev/gold' && req.method === 'POST') {
    // DEV ONLY: give the dev user gold to test the shop (payments need Telegram).
    let user = null;
    try { user = JSON.parse(decodeURIComponent(req.headers['x-dev-user'] || 'null')); } catch { /* ignore */ }
    if (!user || !Number.isInteger(user.id)) return send(res, 401, { ok: false });
    const { db, sql } = await import('./sdk/db.mjs');
    await db.run(sql`INSERT INTO balances (tg_id, gold, snow) VALUES (${user.id}, 1000, 37) ON CONFLICT(tg_id) DO UPDATE SET gold = gold + 1000`);
    return send(res, 200, { ok: true });
  }
    const m = url.pathname.match(/^\/api\/([^/]+)$/);
  if (m) {
    if (req.method !== 'POST') return send(res, 405, { ok: false, description: 'POST only' });
    return handleApi(req, res, m[1]);
  }
  handleStatic(req, res, url.pathname);
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Club Neon dev server: http://localhost:${PORT}`);
});
