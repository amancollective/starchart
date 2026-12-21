/* The app's JSON API, apart from sign-in, place lookups and the AI. The server uses it, and so does
   the demo on GitHub Pages, which runs this same code in the browser with a pretend disk. */
import { InputError, isDate } from './store.js';
import { transits } from './chart.js';
import { CARE } from './reading.js';

const R = (s) => new RegExp(`^${s.replace(/:id/g, '([a-f0-9]{12})')}$`);

export function appState(store, extra = {}) {
  const s = store.settings;
  const key = extra.aiKey ?? s.ai.key;
  return {
    people: store.people,
    readings: store.readings,
    journal: store.journal,
    settings: { ai: { provider: extra.aiProvider ?? s.ai.provider, model: s.ai.model, hasKey: Boolean(key), keyFromServer: Boolean(extra.aiKeyFromServer) } },
    setup: { passwordSet: Boolean(extra.passwordSet), demo: Boolean(extra.demo), care: CARE },
  };
}

/** Runs one API call. Returns { status, data }, or null if no route matches. */
export function handle(store, method, route, body, query) {
  let m;
  const is = (verb, pattern) => method === verb && (m = route.match(R(pattern)));
  const ok = (status = 200, data = {}) => ({ status, data });
  const b = body ?? {};
  if (is('PUT', '/api/settings')) { store.setSettings(b); return ok(); }
  if (is('POST', '/api/people')) return ok(201, { id: store.addPerson(b).id });
  if (is('PUT', '/api/people/:id')) { store.updatePerson(m[1], b); return ok(); }
  if (is('DELETE', '/api/people/:id')) { store.removePerson(m[1]); return ok(); }
  if (is('GET', '/api/today')) {
    const date = query?.get?.('date') ?? store.today();
    if (!isDate(date)) throw new InputError('Choose a day.');
    const note = store.noteFor(date);
    return ok(200, { note, sky: transits(store.me().chart, new Date(`${date}T12:00:00Z`)).sky });
  }
  if (is('POST', '/api/journal')) return ok(201, { id: store.addEntry(b).id });
  if (is('PUT', '/api/journal/:id')) { store.updateEntry(m[1], b); return ok(); }
  if (is('DELETE', '/api/journal/:id')) { store.removeEntry(m[1]); return ok(); }
  if (is('GET', '/api/backup')) return ok(200, { backup: store.backup() });
  if (is('POST', '/api/restore')) { store.restore(b); return ok(); }
  return null;
}

export { InputError };
