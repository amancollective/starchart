// Asks Claude or OpenAI, with your own key, for a daily note or a reading.
export class AiError extends Error {}

async function call(doFetch, url, opts, what) {
  let res;
  try { res = await doFetch(url, opts); } catch (e) { throw new AiError(`Starchart couldn't reach ${what}: ${e.message}`); }
  if (!res.ok) {
    let msg = '';
    try { const d = await res.json(); msg = d?.error?.message ?? ''; } catch { /* not JSON */ }
    throw new AiError(msg ? `${what}: ${msg}` : `${what} answered ${res.status}.`);
  }
  return res;
}

/** Sends one ask ({ system, text, schema }) and returns the AI's answer as an object. */
export async function ask({ provider, key, model, fetch: doFetch = fetch, apiBase }, { system, text, schema }) {
  if (!key) throw new AiError('Add an AI key in Settings for written readings. Starchart uses your own Claude or OpenAI key.');
  try {
    if (provider === 'openai') {
      const res = await call(doFetch, `${apiBase ?? 'https://api.openai.com'}/v1/chat/completions`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: model || 'gpt-4.1', messages: [{ role: 'system', content: system }, { role: 'user', content: text }], response_format: { type: 'json_schema', json_schema: { name: 'reading', strict: true, schema } } }) }, 'OpenAI');
      const d = await res.json();
      const msg = d.choices?.[0]?.message;
      if (msg?.refusal) throw new AiError('The AI couldn\'t write this one.');
      return JSON.parse(msg?.content ?? '{}');
    }
    const m = model || 'claude-opus-5-5';
    const body = { model: m, max_tokens: 8000, system, messages: [{ role: 'user', content: text }], output_config: { format: { type: 'json_schema', schema } } };
    const headers = { 'x-api-key': key, 'anthropic-version': '2026-10-21', 'content-type': 'application/json' };
    if (/^claude-(fable-5-[12]|opus-5-5|opus-5$|sonnet-5-5)/.test(m)) { body.fallbacks = 'default'; headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'; }
    if (/^claude-(opus-5-5|haiku-5-5)/.test(m)) body.output_config.effort = 'low';
    const res = await call(doFetch, `${apiBase ?? 'https://api.anthropic.com'}/v1/messages`, { method: 'POST', headers, body: JSON.stringify(body) }, 'Claude');
    const d = await res.json();
    if (d.stop_reason === 'refusal') throw new AiError('The AI couldn\'t write this one.');
    if (d.stop_reason === 'max_tokens') throw new AiError('The reading was cut short. Try again.');
    const block = (d.content ?? []).find((b) => b.type === 'text');
    if (!block) throw new AiError('The AI gave no reading. Try again.');
    return JSON.parse(block.text);
  } catch (e) {
    if (e instanceof AiError) throw e;
    if (e instanceof SyntaxError) throw new AiError('The reading couldn\'t be read. Try again.');
    throw e;
  }
}

/** Looks up places by name with Open-Meteo's free geocoding service (no key needed). */
export async function findPlaces(q, { fetch: doFetch = fetch, geoBase } = {}) {
  const name = String(q ?? '').trim().slice(0, 80);
  if (name.length < 2) return [];
  const url = `${geoBase ?? 'https://geocoding-api.open-meteo.com'}/v1/search?count=8&language=en&format=json&name=${encodeURIComponent(name)}`;
  let res;
  try { res = await doFetch(url, { headers: { Accept: 'application/json' } }); } catch (e) { throw new AiError(`Starchart couldn't look up places just now: ${e.message}. Enter the coordinates instead.`); }
  if (!res.ok) throw new AiError('The place lookup didn\'t work just now. Enter the coordinates instead.');
  const d = await res.json();
  return (Array.isArray(d.results) ? d.results : []).filter((r) => Number.isFinite(r.latitude) && Number.isFinite(r.longitude) && r.timezone).map((r) => ({
    name: [r.name, r.admin1, r.country].filter(Boolean).map((x) => String(x).slice(0, 60)).join(', '),
    lat: Math.round(r.latitude * 1e4) / 1e4, lon: Math.round(r.longitude * 1e4) / 1e4, tz: String(r.timezone).slice(0, 60),
  }));
}
