import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from '../server.mjs';

export const KEY = 'sk-ant-test-0123456789abcdef';
export const OPENAI = 'sk-openai-test-0123456789abcdef';
export const ME = { me: true, name: 'Maya', date: '1994-03-14', time: '06:40', place: { name: 'Lisbon, Portugal', lat: 38.72, lon: -9.14, tz: 'Europe/Lisbon' } };
export const SAM = { name: 'Sam', date: '1992-08-02', time: '', place: { name: 'London, England, United Kingdom', lat: 51.5085, lon: -0.1257, tz: 'Europe/London' }, consent: true };
const ANSWERS = {
  headline: { headline: 'A slow, steady kind of day', note: 'The Moon in Taurus may make comfort feel important. It could be a good day to notice what helps you feel settled.', prompt: 'What helped you feel settled today?' },
  sections: { summary: 'A thoughtful, imaginative chart.', sections: [{ title: 'How you think', text: 'You tend to think in your own way.' }, { title: 'What you need', text: 'Room to start fresh.' }] },
  easy: { summary: 'Two charts with plenty to talk about.', easy: ['Shared curiosity'], work: ['Different paces'] },
};

/** Pretend Claude, OpenAI and Open-Meteo services. */
export function fakeAi({ stop = 'end_turn' } = {}) {
  const calls = [];
  const fetch = async (url, opts = {}) => {
    const u = new URL(url);
    const reply = (st, b) => ({ ok: st < 400, status: st, json: async () => b });
    if (u.pathname === '/v1/search') {
      calls.push({ path: u.pathname, name: u.searchParams.get('name') });
      return reply(200, { results: [{ name: 'Lisbon', admin1: 'Lisbon', country: 'Portugal', latitude: 38.71667, longitude: -9.13333, timezone: 'Europe/Lisbon' }, { name: 'Nowhere', latitude: 1, longitude: 2 }] });
    }
    const body = JSON.parse(opts.body);
    const schema = u.pathname === '/v1/messages' ? body.output_config.format.schema : body.response_format.json_schema.schema;
    const answer = ANSWERS[Object.keys(ANSWERS).find((k) => schema.properties[k])];
    calls.push({ path: u.pathname, headers: opts.headers, body });
    if (u.pathname === '/v1/messages') {
      if (opts.headers['x-api-key'] !== KEY) return reply(401, { error: { message: 'invalid x-api-key' } });
      return reply(200, { stop_reason: stop, content: stop === 'refusal' ? [] : [{ type: 'text', text: JSON.stringify(answer) }] });
    }
    if (opts.headers.Authorization !== `Bearer ${OPENAI}`) return reply(401, { error: { message: 'Incorrect API key provided' } });
    return reply(200, { choices: [{ message: { content: JSON.stringify(answer) } }] });
  };
  return { fetch, calls };
}

export async function start({ env = {}, fetch, now, dataDir } = {}) {
  dataDir ??= fs.mkdtempSync(path.join(os.tmpdir(), 'starchart-'));
  const server = createServer({ env, dataDir, log: () => {}, fetch, now });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';
  async function api(method, url, body, headers = {}) {
    const res = await globalThis.fetch(base + url, {
      method, redirect: 'manual',
      headers: { 'X-Starchart': '1', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const type = res.headers.get('content-type') || '';
    const data = type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
    return { status: res.status, data, headers: res.headers };
  }
  const close = (keep) => new Promise((r) => { server.close(r); server.closeAllConnections(); if (!keep) fs.rmSync(dataDir, { recursive: true, force: true }); });
  return { server, base, api, dataDir, close };
}
