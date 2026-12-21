// People, daily notes, readings, the journal and settings, kept in the data folder: starchart.json
// for everything you write and config.json for settings and your key.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { chartFor, validZone } from './chart.js';
import { builtInNote, readDaily, readOverview, readMatch } from './reading.js';

export class InputError extends Error {}
const newId = () => crypto.randomBytes(6).toString('hex');
const line = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const para = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);

function writeJson(file, data, mode) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data), mode ? { mode } : undefined);
  fs.renameSync(tmp, file);
}
function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
}

export const DEFAULT_SETTINGS = { ai: { provider: 'anthropic', key: '', model: '' } };
export const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d)) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
const KEEP_NOTES = 120;

export class Store {
  constructor(dir, { now = () => Date.now() } = {}) {
    this.dir = dir;
    this.now = now;
    fs.mkdirSync(dir, { recursive: true });
    this.file = path.join(dir, 'starchart.json');
    this.configFile = path.join(dir, 'config.json');
    const d = readJson(this.file, {});
    this.people = d.people ?? [];
    this.notes = d.notes ?? [];
    this.readings = d.readings ?? [];
    this.journal = d.journal ?? [];
    const c = readJson(this.configFile, {});
    this.settings = { ...DEFAULT_SETTINGS, ...c, ai: { ...DEFAULT_SETTINGS.ai, ...c.ai } };
  }
  save() { writeJson(this.file, { people: this.people, notes: this.notes, readings: this.readings, journal: this.journal }); }
  saveConfig() { writeJson(this.configFile, this.settings, 0o600); }
  today() { return new Date(this.now()).toISOString().slice(0, 10); }

  /* ---------------------------------------------------------------- people */
  person(id) { const p = this.people.find((x) => x.id === id); if (!p) throw new InputError('That person isn\'t here any more.'); return p; }
  me() { return this.people.find((p) => p.me) ?? null; }
  /** Checks and tidies a person's birth details. */
  birth(b, old = {}) {
    const name = b.name !== undefined ? line(b.name, 60) : old.name;
    if (!name) throw new InputError('Add a name.');
    const date = b.date !== undefined ? String(b.date) : old.date;
    if (!isDate(date) || date < '1800-01-01' || date > '2100-12-31') throw new InputError('Choose a date of birth between 1800 and 2100.');
    if (date > this.today()) throw new InputError('That date of birth is in the future.');
    const time = b.time !== undefined ? String(b.time ?? '').trim() : old.time;
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new InputError('Use a time like 06:40, or leave the time empty if you don\'t know it.');
    const pl = b.place !== undefined ? b.place : old.place;
    const lat = Number(pl?.lat), lon = Number(pl?.lon), tz = line(pl?.tz, 60);
    if (!pl || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new InputError('Choose the place of birth.');
    if (!validZone(tz)) throw new InputError('Choose the time zone of the place of birth.');
    const place = { name: line(pl.name, 120) || `${lat.toFixed(2)}, ${lon.toFixed(2)}`, lat: Math.round(lat * 1e4) / 1e4, lon: Math.round(lon * 1e4) / 1e4, tz };
    return { name, date, time, place };
  }
  addPerson(b = {}) {
    const me = Boolean(b.me) && !this.me();
    if (!me && !this.me()) throw new InputError('Add your own details first.');
    if (!me && !b.consent) throw new InputError('Tick the box to say this person chose to share their birth details with you.');
    const p = { id: newId(), ...this.birth(b), me, consent: me ? true : Boolean(b.consent), createdAt: new Date(this.now()).toISOString() };
    p.chart = chartFor({ ...p, lat: p.place.lat, lon: p.place.lon, tz: p.place.tz });
    this.people.push(p);
    this.save();
    return p;
  }
  updatePerson(id, b = {}) {
    const p = this.person(id);
    const next = this.birth(b, p);
    const moved = next.date !== p.date || next.time !== p.time || next.place.lat !== p.place.lat || next.place.lon !== p.place.lon || next.place.tz !== p.place.tz;
    Object.assign(p, next);
    if (moved) {
      p.chart = chartFor({ ...p, lat: p.place.lat, lon: p.place.lon, tz: p.place.tz });
      // Readings and notes about the old chart no longer fit.
      this.notes = this.notes.filter((n) => n.personId !== id);
      this.readings = this.readings.filter((r) => !r.people.includes(id));
    }
    this.save();
    return p;
  }
  removePerson(id) {
    const p = this.person(id);
    if (p.me && this.people.length > 1) throw new InputError('Remove the other people first, or edit your own details instead.');
    this.people = this.people.filter((x) => x.id !== id);
    this.notes = this.notes.filter((n) => n.personId !== id);
    this.readings = this.readings.filter((r) => !r.people.includes(id));
    this.save();
  }

  /* ---------------------------------------------------------------- daily notes */
  /** The note for a day: the AI's if one was written, otherwise Starchart's own. */
  noteFor(date) {
    const p = this.me();
    if (!p) throw new InputError('Add your own details first.');
    if (!isDate(date)) throw new InputError('Choose a day.');
    const own = { ...builtInNote(p.chart, date), personId: p.id };
    const ai = this.notes.find((n) => n.personId === p.id && n.date === date);
    return ai ? { ...ai, moonSign: own.moonSign, touches: own.touches } : own;
  }
  saveNote(personId, date, raw) {
    let n;
    try { n = { ...readDaily(raw, date), personId }; } catch { throw new InputError('The AI\'s note couldn\'t be read. Try again.'); }
    this.notes = [n, ...this.notes.filter((x) => !(x.personId === personId && x.date === date))].slice(0, KEEP_NOTES);
    this.save();
    return n;
  }

  /* ---------------------------------------------------------------- readings */
  reading(kind, ids) { const key = [...ids].sort().join(':'); return this.readings.find((r) => r.kind === kind && r.key === key) ?? null; }
  saveReading(kind, ids, raw) {
    let body;
    try { body = kind === 'overview' ? readOverview(raw) : readMatch(raw); } catch { throw new InputError('The AI\'s reading couldn\'t be read. Try again.'); }
    const key = [...ids].sort().join(':');
    const r = { kind, key, people: [...ids], at: new Date(this.now()).toISOString(), ...body };
    this.readings = [r, ...this.readings.filter((x) => !(x.kind === kind && x.key === key))];
    this.save();
    return r;
  }

  /* ---------------------------------------------------------------- journal */
  entry(id) { const e = this.journal.find((x) => x.id === id); if (!e) throw new InputError('That entry isn\'t here any more.'); return e; }
  addEntry(b = {}) {
    const text = para(b.text, 20000);
    if (!text) throw new InputError('Write something first.');
    const date = isDate(b.date) ? b.date : this.today();
    const e = { id: newId(), date, prompt: line(b.prompt, 300), text, createdAt: new Date(this.now()).toISOString() };
    this.journal.unshift(e);
    this.journal.sort((a, c) => (a.date === c.date ? c.createdAt.localeCompare(a.createdAt) : c.date.localeCompare(a.date)));
    this.save();
    return e;
  }
  updateEntry(id, b = {}) {
    const e = this.entry(id);
    if (b.text !== undefined) { const t = para(b.text, 20000); if (!t) throw new InputError('An entry can\'t be empty. Delete it instead.'); e.text = t; }
    this.save();
    return e;
  }
  removeEntry(id) { this.entry(id); this.journal = this.journal.filter((x) => x.id !== id); this.save(); }

  /* ---------------------------------------------------------------- settings and backups */
  setSettings(b = {}) {
    const s = this.settings;
    const key = (k) => { const v = String(k).trim(); if (v && !/^[A-Za-z0-9_\-.]{20,300}$/.test(v)) throw new InputError('That doesn\'t look like an API key.'); return v; };
    if (b.ai) {
      if (b.ai.provider !== undefined) { if (!['anthropic', 'openai'].includes(b.ai.provider)) throw new InputError('Choose Claude or OpenAI.'); s.ai.provider = b.ai.provider; }
      if (b.ai.model !== undefined) s.ai.model = line(b.ai.model, 80);
      if (b.ai.key !== undefined) s.ai.key = key(b.ai.key);
    }
    this.saveConfig();
  }
  backup() { return { app: 'starchart', version: 1, exportedAt: new Date(this.now()).toISOString(), people: this.people.map(({ chart, ...p }) => p), journal: this.journal, notes: this.notes, readings: this.readings }; }
  /** Restores a backup, replacing what's here. Charts are worked out again from the birth details. */
  restore(d) {
    if (d?.app !== 'starchart' || !Array.isArray(d.people)) throw new InputError('That isn\'t a Starchart backup.');
    const people = [];
    for (const raw of d.people.slice(0, 500)) {
      const b = this.birth(raw);
      const p = { id: /^[a-f0-9]{12}$/.test(raw.id) ? raw.id : newId(), ...b, me: Boolean(raw.me) && !people.some((x) => x.me), consent: true, createdAt: line(raw.createdAt, 40) || new Date(this.now()).toISOString() };
      p.chart = chartFor({ ...p, lat: p.place.lat, lon: p.place.lon, tz: p.place.tz });
      people.push(p);
    }
    const ids = new Set(people.map((p) => p.id));
    const journal = (Array.isArray(d.journal) ? d.journal : []).slice(0, 20000).map((e) => ({ id: /^[a-f0-9]{12}$/.test(e?.id) ? e.id : newId(), date: isDate(e?.date) ? e.date : this.today(), prompt: line(e?.prompt, 300), text: para(e?.text, 20000), createdAt: line(e?.createdAt, 40) })).filter((e) => e.text);
    const notes = [];
    for (const n of Array.isArray(d.notes) ? d.notes.slice(0, KEEP_NOTES) : []) { if (ids.has(n?.personId) && isDate(n?.date)) { try { notes.push({ ...readDaily(n, n.date), personId: n.personId }); } catch { /* skip */ } } }
    const readings = [];
    for (const r of Array.isArray(d.readings) ? d.readings.slice(0, 500) : []) {
      if (!['overview', 'match'].includes(r?.kind) || !Array.isArray(r.people) || !r.people.every((i) => ids.has(i))) continue;
      try { readings.push({ kind: r.kind, key: [...r.people].sort().join(':'), people: r.people.slice(0, 2), at: line(r.at, 40), ...(r.kind === 'overview' ? readOverview(r) : readMatch(r)) }); } catch { /* skip */ }
    }
    Object.assign(this, { people, journal, notes, readings });
    this.save();
  }
}
