import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { browserEngine } from '../scripts/build-engine.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

test('the browser copy of the code is up to date (run "npm run build" if this fails)', () => {
  assert.equal(fs.readFileSync(path.join(root, 'site/shared/engine.js'), 'utf8'), browserEngine());
});

test('the browser copy works out charts and keeps a journal like the server', () => {
  const window = {};
  new Function('window', 'crypto', 'btoa', fs.readFileSync(path.join(root, 'site/shared/engine.js'), 'utf8'))(window, globalThis.crypto, globalThis.btoa);
  const E = window.StarchartEngine;
  const store = new E.Store('demo');
  const me = store.addPerson({ me: true, name: 'Maya', date: '1994-03-14', time: '06:40', place: { name: 'Lisbon', lat: 38.72, lon: -9.14, tz: 'Europe/Lisbon' } });
  assert.equal(me.chart.asc.signName, 'Aquarius');
  assert.equal(E.handle(store, 'GET', '/api/today', {}, new URLSearchParams('date=2026-12-21')).data.note.by, 'starchart');
  assert.equal(E.handle(store, 'POST', '/api/journal', { text: 'Hello' }).status, 201);
  assert.equal(E.appState(store).journal.length, 1);
  assert.equal(E.handle(store, 'GET', '/api/nothing', {}), null);
});

test('the app builds its pages without inserting HTML from data', () => {
  assert.ok(!/innerHTML|insertAdjacentHTML|document\.write/.test(fs.readFileSync(path.join(root, 'site/app/app.js'), 'utf8')));
});
