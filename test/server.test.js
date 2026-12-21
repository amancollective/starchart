import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { start, fakeAi, KEY, OPENAI, ME, SAM } from './helpers.js';
import { staticFile } from '../server.mjs';

const NOW = () => Date.parse('2026-12-21T09:00:00Z');

test('add yourself, see today\'s note, and keep a journal, all without an AI key', async () => {
  const s = await start({ now: NOW });
  try {
    let r = await s.api('POST', '/api/people', SAM);
    assert.equal(r.status, 400);
    assert.match(r.data.error, /your own details first/);
    r = await s.api('POST', '/api/people', ME);
    assert.equal(r.status, 201);
    const me = r.data.people[0];
    assert.equal(me.chart.asc.signName, 'Aquarius');
    assert.equal(r.data.settings.ai.hasKey, false);
    r = await s.api('GET', '/api/today?date=2026-12-21');
    assert.equal(r.data.note.by, 'starchart');
    assert.ok(r.data.sky.moon >= 0);
    r = await s.api('POST', '/api/journal', { text: 'Felt settled today.', prompt: r.data.note.prompt, date: '2026-12-21' });
    assert.equal(r.status, 201);
    assert.equal(r.data.journal[0].text, 'Felt settled today.');
    const id = r.data.id;
    assert.equal((await s.api('PUT', `/api/journal/${id}`, { text: '' })).status, 400);
    assert.equal((await s.api('PUT', `/api/journal/${id}`, { text: 'Changed.' })).data.journal[0].text, 'Changed.');
    // Asking for a written note without a key says what to do.
    r = await s.api('POST', '/api/today/write', { date: '2026-12-21' });
    assert.equal(r.status, 400);
    assert.match(r.data.error, /Add an AI key/);
    // Birth details are checked.
    assert.match((await s.api('PUT', `/api/people/${me.id}`, { time: '25:00' })).data.error, /time like 06:40/);
    assert.match((await s.api('PUT', `/api/people/${me.id}`, { date: '2030-01-01' })).data.error, /future/);
    assert.match((await s.api('PUT', `/api/people/${me.id}`, { place: { lat: 1, lon: 2, tz: 'Mars/Olympus' } })).data.error, /time zone/);
  } finally { await s.close(); }
});

test('with a Claude key it writes the day\'s note, your reading and a match, once each', async () => {
  const ai = fakeAi();
  const s = await start({ now: NOW, fetch: ai.fetch, env: { STARCHART_AI_KEY: KEY, STARCHART_AI_BASE: 'http://ai.test' } });
  try {
    const me = (await s.api('POST', '/api/people', ME)).data.people[0];
    // Someone else's chart needs their say-so.
    assert.match((await s.api('POST', '/api/people', { ...SAM, consent: false })).data.error, /chose to share/);
    const sam = (await s.api('POST', '/api/people', SAM)).data.people[1];
    assert.equal(sam.chart.timeKnown, false);

    const [a, b] = await Promise.all([s.api('POST', '/api/today/write', { date: '2026-12-21' }), s.api('POST', '/api/today/write', { date: '2026-12-21' })]);
    assert.equal(a.data.note.by, 'ai');
    assert.equal(b.data.note.headline, 'A slow, steady kind of day');
    assert.equal(ai.calls.filter((c) => c.path === '/v1/messages').length, 1);
    const call = ai.calls[0];
    assert.equal(call.body.model, 'claude-opus-5-5');
    assert.equal(call.headers['anthropic-version'], '2026-10-21');
    assert.equal(call.body.fallbacks, 'default');
    assert.match(call.body.system, /Never predict events/);
    assert.match(call.body.messages[0].content, /Maya's birth chart/);
    assert.equal((await s.api('GET', '/api/today?date=2026-12-21')).data.note.by, 'ai');
    await s.api('POST', '/api/today/write', { date: '2026-12-21', again: true });
    assert.equal(ai.calls.length, 2);

    let r = await s.api('POST', `/api/people/${me.id}/reading`);
    assert.equal(r.data.readings.find((x) => x.kind === 'overview').sections.length, 2);
    r = await s.api('POST', `/api/match/${sam.id}`);
    const match = r.data.readings.find((x) => x.kind === 'match');
    assert.deepEqual(match.people, [me.id, sam.id]);
    assert.deepEqual(match.easy, ['Shared curiosity']);
    assert.match(ai.calls.at(-1).body.system, /Don't score or rate/);
    assert.equal((await s.api('POST', `/api/match/${me.id}`)).status, 400);

    // Changing a birth time clears what was written about the old chart.
    await s.api('PUT', `/api/people/${me.id}`, { time: '08:15' });
    r = await s.api('GET', '/api/state');
    assert.equal(r.data.readings.length, 0);
    assert.equal((await s.api('GET', '/api/today?date=2026-12-21')).data.note.by, 'starchart');
    // You can't remove yourself while other people are here.
    assert.equal((await s.api('DELETE', `/api/people/${me.id}`)).status, 400);
    assert.equal((await s.api('DELETE', `/api/people/${sam.id}`)).status, 200);
  } finally { await s.close(); }
});

test('OpenAI works too, and refusals and bad keys come back as plain messages', async () => {
  const ai = fakeAi();
  const s = await start({ now: NOW, fetch: ai.fetch, env: { STARCHART_AI_BASE: 'http://ai.test' } });
  try {
    await s.api('POST', '/api/people', ME);
    assert.match((await s.api('PUT', '/api/settings', { ai: { key: 'not a key' } })).data.error, /look like an API key/);
    await s.api('PUT', '/api/settings', { ai: { provider: 'openai', key: OPENAI } });
    let r = await s.api('POST', '/api/today/write', { date: '2026-12-21' });
    assert.equal(r.data.note.by, 'ai');
    assert.equal(ai.calls[0].body.model, 'gpt-4.1');
    assert.equal(ai.calls[0].body.response_format.type, 'json_schema');
    await s.api('PUT', '/api/settings', { ai: { provider: 'anthropic', key: 'sk-ant-wrong-0123456789abcdef' } });
    r = await s.api('POST', '/api/today/write', { date: '2026-12-22' });
    assert.equal(r.status, 400);
    assert.match(r.data.error, /invalid x-api-key/);
    // The key is kept in config.json, readable only by you.
    assert.equal(fs.statSync(path.join(s.dataDir, 'config.json')).mode & 0o777, 0o600);
    assert.ok(!fs.readFileSync(path.join(s.dataDir, 'starchart.json'), 'utf8').includes('sk-'));
  } finally { await s.close(); }
  const refusing = fakeAi({ stop: 'refusal' });
  const t = await start({ now: NOW, fetch: refusing.fetch, env: { STARCHART_AI_KEY: KEY, STARCHART_AI_BASE: 'http://ai.test' } });
  try {
    await t.api('POST', '/api/people', ME);
    assert.match((await t.api('POST', '/api/today/write', { date: '2026-12-21' })).data.error, /couldn't write this one/);
  } finally { await t.close(); }
});

test('place lookup returns places with a time zone, and can be turned off', async () => {
  const ai = fakeAi();
  const s = await start({ now: NOW, fetch: ai.fetch, env: { STARCHART_GEO_BASE: 'http://geo.test' } });
  try {
    const r = await s.api('GET', '/api/places?q=Lisbon');
    assert.deepEqual(r.data.places, [{ name: 'Lisbon, Lisbon, Portugal', lat: 38.7167, lon: -9.1333, tz: 'Europe/Lisbon' }]);
    assert.equal(ai.calls[0].name, 'Lisbon');
    assert.deepEqual((await s.api('GET', '/api/places?q=L')).data.places, []);
  } finally { await s.close(); }
  const off = await start({ now: NOW, fetch: ai.fetch, env: { STARCHART_PLACES: 'off' } });
  try {
    assert.equal((await off.api('GET', '/api/places?q=Lisbon')).data.off, true);
    assert.equal((await off.api('GET', '/api/state')).data.placesOn, false);
  } finally { await off.close(); }
});

test('backups download and restore, with charts worked out again', async () => {
  const s = await start({ now: NOW });
  try {
    await s.api('POST', '/api/people', ME);
    await s.api('POST', '/api/people', SAM);
    await s.api('POST', '/api/journal', { text: 'One' });
    const r = await s.api('GET', '/api/backup.json');
    assert.match(r.headers.get('content-disposition'), /starchart-2026-12-21\.json/);
    const backup = r.data;
    assert.equal(backup.people[0].chart, undefined);
    const t = await start({ now: NOW });
    try {
      assert.equal((await t.api('POST', '/api/restore', { app: 'other' })).status, 400);
      const st = (await t.api('POST', '/api/restore', backup)).data;
      assert.equal(st.people.length, 2);
      assert.equal(st.people[0].chart.asc.signName, 'Aquarius');
      assert.equal(st.journal[0].text, 'One');
    } finally { await t.close(); }
  } finally { await s.close(); }
});

test('sign-in: open on this computer only, password elsewhere', async () => {
  const s = await start({ now: NOW });
  try {
    assert.equal((await s.api('GET', '/api/state')).status, 200);
    assert.equal((await s.api('GET', '/api/state', undefined, { 'X-Forwarded-For': '203.0.113.5' })).status, 401);
    assert.equal((await s.api('POST', '/api/journal', { text: 'x' }, { 'X-Starchart': '' })).status, 403);
  } finally { await s.close(); }
  const p = await start({ now: NOW, env: { STARCHART_PASSWORD: 'correct horse' } });
  try {
    assert.equal((await p.api('GET', '/api/state')).status, 401);
    assert.equal((await p.api('POST', '/api/login', { password: 'nope' })).status, 401);
    assert.equal((await p.api('POST', '/api/login', { password: 'correct horse' })).status, 200);
    assert.equal((await p.api('GET', '/api/state')).status, 200);
  } finally { await p.close(); }
});

test('pages are served with a strict content policy, and nothing outside the site', async () => {
  const s = await start({ now: NOW });
  try {
    const r = await fetch(`${s.base}/app/`);
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-security-policy'), /script-src 'self'/);
    assert.equal((await fetch(`${s.base}/data/config.json`)).status, 404);
    assert.equal(staticFile('/app/../../server.mjs'), null);
    assert.equal(staticFile('/%2e%2e/server.mjs'), null);
  } finally { await s.close(); }
});
