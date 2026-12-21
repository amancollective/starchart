// Runs Starchart.
//   /app/          the app: your chart, today's note, readings, other people's charts and your journal
// Settings:
//   PORT, HOST              where to listen (default 127.0.0.1:8080; set HOST=0.0.0.0 on a server)
//   STARCHART_PASSWORD      your password (needed when not on your own computer)
//   STARCHART_AI_KEY        your Claude or OpenAI API key for written readings (or enter it in Settings)
//   STARCHART_AI_PROVIDER   anthropic (default) or openai
//   STARCHART_AI_MODEL      a model name, if you want a different one from the default
//   STARCHART_PLACES        set to off to turn off the place lookup (you then enter coordinates)
//   STARCHART_DATA_DIR      where everything is kept (default ./data)
//   STARCHART_TRUST_PROXY   set to 1 behind a proxy such as Render's
//   STARCHART_SECRET        signs sign-in cookies (made and kept in the data folder if not set)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Store, InputError, isDate } from './src/store.js';
import { ask, findPlaces, AiError } from './src/ai.js';
import { dailyAsk, overviewAsk, matchAsk } from './src/reading.js';
import { appState, handle } from './src/api.js';
import { sameText, loadSecret, sessions, readCookie, sessionCookie, limiter, COOKIE } from './src/auth.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.join(here, 'site');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const LOOPBACK = (ip) => ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';

export function staticFile(urlPath) {
  let rel;
  try { rel = decodeURIComponent(urlPath); } catch { return null; }
  if (rel.endsWith('/')) rel += 'index.html';
  const parts = rel.split('/').filter(Boolean);
  if (!parts.length || !['app', 'shared', 'fonts', 'logo.svg', 'favicon.svg', 'index.html', 'docs.css', 'example.png'].includes(parts[0])) return null;
  if (parts.some((p) => p === '..' || p.startsWith('.'))) return null;
  const file = path.join(SITE, ...parts);
  return file.startsWith(SITE + path.sep) ? file : null;
}

export function createServer({ env = process.env, dataDir, log = console.log, now = () => Date.now(), fetch: doFetch = fetch } = {}) {
  const dir = dataDir ?? env.STARCHART_DATA_DIR ?? path.join(here, 'data');
  const store = new Store(dir, { now });
  const password = env.STARCHART_PASSWORD || '';
  const trustProxy = env.STARCHART_TRUST_PROXY === '1';
  const auth = sessions(loadSecret(env, dir), { now });
  const version = crypto.createHash('sha256').update(password).digest('hex').slice(0, 12);
  const loginLimit = limiter({ max: 10, windowMs: 15 * 60e3, now });
  const placeLimit = limiter({ max: 60, windowMs: 60 * 60e3, now });
  const placesOn = env.STARCHART_PLACES !== 'off';
  const ai = () => { const s = store.settings.ai; return { provider: env.STARCHART_AI_PROVIDER || s.provider, model: env.STARCHART_AI_MODEL || s.model, key: env.STARCHART_AI_KEY || s.key, fetch: doFetch, apiBase: env.STARCHART_AI_BASE || undefined }; };

  const send = (res, status, data, extra = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
    res.end(JSON.stringify(data));
  };
  const redirect = (res, to) => { res.writeHead(302, { Location: to, 'Cache-Control': 'no-store' }); res.end(); };
  const remoteOf = (req) => (trustProxy ? String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress : req.socket.remoteAddress);
  const signedIn = (req) => {
    const s = auth.read(readCookie(req.headers.cookie, COOKIE));
    if (s?.who === 'owner' && password && s.version === version) return true;
    return !password && LOOPBACK(remoteOf(req)) && !(req.headers['x-forwarded-for'] && !trustProxy);
  };
  async function readJson(req, max = 5e6) {
    const chunks = [];
    let total = 0;
    for await (const c of req) { total += c.length; if (total > max) throw new InputError('That\'s too big.'); chunks.push(c); }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { throw new InputError("The request isn't valid JSON."); }
  }
  const state = () => appState(store, { aiKey: env.STARCHART_AI_KEY || undefined, aiKeyFromServer: Boolean(env.STARCHART_AI_KEY), aiProvider: env.STARCHART_AI_PROVIDER || undefined, passwordSet: Boolean(password) });
  const guard = async (fn) => { try { return await fn(); } catch (e) { if (e instanceof AiError) throw new InputError(e.message); throw e; } };
  // One AI request at a time for each thing, so a double press doesn't pay twice.
  const running = new Map();
  const once = (key, fn) => { if (!running.has(key)) running.set(key, guard(fn).finally(() => running.delete(key))); return running.get(key); };

  async function routes(req, res, url) {
    const method = req.method;
    const route = url.pathname.replace(/\/+$/, '');
    let m;
    if (route === '/api/login' && method === 'POST') {
      if (req.headers['x-starchart'] !== '1') return send(res, 403, { error: 'Sign in from the app.' });
      if (!loginLimit.take(remoteOf(req))) return send(res, 429, { error: 'Too many tries. Wait 15 minutes and try again.' });
      const b = await readJson(req, 10000);
      if (!password || !sameText(String(b.password ?? ''), password)) return send(res, 401, { error: password ? 'That password isn\'t right.' : 'Set STARCHART_PASSWORD to sign in from another device.' });
      return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(auth.make('owner', version), { secure: trustProxy || req.socket.encrypted, days: 60 }) });
    }
    if (route === '/api/logout' && method === 'POST') return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', {}) });
    if (!signedIn(req)) return send(res, 401, { error: 'Please sign in.', passwordSet: Boolean(password) });
    if (method !== 'GET' && req.headers['x-starchart'] !== '1') return send(res, 403, { error: 'Changes must come from the app.' });

    if (route === '/api/state' && method === 'GET') return send(res, 200, { ...state(), placesOn });
    if (route === '/api/places' && method === 'GET') {
      if (!placesOn) return send(res, 200, { places: [], off: true });
      if (!placeLimit.take('places')) throw new InputError('That\'s a lot of place lookups. Wait a while, or enter the coordinates.');
      return send(res, 200, { places: await guard(() => findPlaces(url.searchParams.get('q'), { fetch: doFetch, geoBase: env.STARCHART_GEO_BASE || undefined })) });
    }
    if (route === '/api/today/write' && method === 'POST') {
      const b = await readJson(req, 10000);
      const p = store.me();
      if (!p) throw new InputError('Add your own details first.');
      if (!isDate(b.date)) throw new InputError('Choose a day.');
      const have = store.notes.find((n) => n.personId === p.id && n.date === b.date);
      if (!have || b.again) await once(`day:${p.id}:${b.date}`, async () => store.saveNote(p.id, b.date, await ask(ai(), dailyAsk(p, b.date))));
      return send(res, 200, { ...state(), note: store.noteFor(b.date) });
    }
    if ((m = route.match(/^\/api\/people\/([a-f0-9]{12})\/reading$/)) && method === 'POST') {
      const p = store.person(m[1]);
      await once(`overview:${p.id}`, async () => store.saveReading('overview', [p.id], await ask(ai(), overviewAsk(p))));
      return send(res, 200, state());
    }
    if ((m = route.match(/^\/api\/match\/([a-f0-9]{12})$/)) && method === 'POST') {
      const me = store.me(), them = store.person(m[1]);
      if (!me || me.id === them.id) throw new InputError('Choose someone other than you.');
      if (!them.consent) throw new InputError('Only for people who chose to share their birth details with you.');
      await once(`match:${them.id}`, async () => store.saveReading('match', [me.id, them.id], await ask(ai(), matchAsk(me, them))));
      return send(res, 200, state());
    }
    if (route === '/api/backup.json' && method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="starchart-${store.today()}.json"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      return res.end(JSON.stringify(store.backup(), null, 1));
    }
    const r = handle(store, method, route, method === 'GET' || method === 'DELETE' ? {} : await readJson(req), url.searchParams);
    if (r) return send(res, r.status, { ...state(), ...r.data });
    return send(res, 404, { error: 'Not found.' });
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname === '/health') return send(res, 200, { ok: true });
      if (url.pathname.startsWith('/api/')) return await routes(req, res, url);
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
      if (url.pathname === '/' || url.pathname === '/app') return redirect(res, '/app/');
      const file = staticFile(url.pathname);
      if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Not found.'); }
      const headers = { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()' };
      if (file.endsWith('.html')) headers['Content-Security-Policy'] = CSP;
      res.writeHead(200, headers);
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      const status = e instanceof InputError ? 400 : 500;
      if (status === 500) log(e);
      if (res.headersSent) return res.end();
      send(res, status, { error: status === 500 ? 'Something went wrong.' : e.message });
    }
  });
  Object.assign(server, { store, password });
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 8080;
  let server;
  try { server = createServer(); } catch (e) { console.error(e.message); process.exit(1); }
  server.listen(port, process.env.HOST || '127.0.0.1', () => {
    console.log(`Starchart is running at http://localhost:${port}/app/`);
    if (!server.password) console.log('  No STARCHART_PASSWORD set, so it only works from this computer.');
  });
  process.on('SIGTERM', () => process.exit(0));
  process.on('SIGINT', () => process.exit(0));
}
