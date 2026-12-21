import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chartFor, localToUtc, aspects, meaning, houseMeaning, transits, synastry, chartText, ordinal } from '../src/chart.js';
import { builtInNote, readDaily, readOverview, readMatch, dailyAsk, overviewAsk, matchAsk } from '../src/reading.js';

const MAYA = { date: '1994-03-14', time: '06:40', lat: 38.72, lon: -9.14, tz: 'Europe/Lisbon' };

test('local birth times become the right moment, summer time included', () => {
  assert.equal(localToUtc('2005-03-14', '06:40', 'Europe/Lisbon').toISOString(), '2005-03-14T06:40:00.000Z');
  // Portugal kept Central European Time from 1992 to 1996, and the time zone data knows it.
  assert.equal(localToUtc('1994-03-14', '06:40', 'Europe/Lisbon').toISOString(), '1994-03-14T05:40:00.000Z');
  assert.equal(localToUtc('1994-07-01', '12:00', 'America/New_York').toISOString(), '1994-07-01T16:00:00.000Z');
  assert.equal(localToUtc('2000-01-01', '09:00', 'Asia/Kolkata').toISOString(), '2000-01-01T03:30:00.000Z');
});

test('a chart has signs, whole-sign houses, a rising sign and aspects', () => {
  const c = chartFor(MAYA);
  const sun = c.placements.find((p) => p.key === 'sun');
  assert.equal(sun.signName, 'Pisces');
  assert.equal(c.asc.signName, 'Aquarius');
  assert.equal(sun.house, 2); // Aquarius rising, so Pisces is the second house
  assert.ok(c.aspects.some((a) => a.a === 'mars' && a.b === 'saturn' && a.type === 'conjunction'));
  assert.equal(Object.values(c.elements).reduce((a, b) => a + b), 7);
  assert.equal(meaning(sun), 'How you tend to see the world: through feeling and imagination.');
  assert.match(houseMeaning(2), /2nd house/);
  assert.deepEqual([1, 2, 3, 4, 11, 12, 21, 22].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '21st', '22nd']);
});

test('without a birth time there is no rising sign, and an uncertain Moon is flagged', () => {
  const c = chartFor({ ...MAYA, time: '' });
  assert.equal(c.timeKnown, false);
  assert.equal(c.asc, null);
  assert.ok(c.placements.every((p) => p.house === null));
  // The Moon moved from Scorpio into Sagittarius on 2 January 2000.
  assert.equal(chartFor({ date: '2000-01-03', time: '', lat: 0, lon: 0, tz: 'UTC' }).placements.find((p) => p.key === 'moon').uncertain, false);
  const d = chartFor({ date: '2000-01-02', time: '', lat: 0, lon: 0, tz: 'UTC' });
  assert.equal(d.placements.find((p) => p.key === 'moon').uncertain, true);
  assert.match(chartText(d), /birth time unknown/);
});

test('aspects use the orbs, and transits and synastry find the close ones', () => {
  assert.deepEqual(aspects({ a: 10, b: 128 }).map((x) => x.type), ['trine']);
  assert.deepEqual(aspects({ a: 10, b: 137 }), []);
  assert.deepEqual(aspects({ a: 355, b: 3 }).map((x) => x.type), ['conjunction']);
  const c = chartFor(MAYA);
  const t = transits(c, new Date('2026-12-21T12:00:00Z'));
  assert.ok(t.touches.length <= 5 && t.touches.every((x) => x.orb <= 2.5));
  const s = synastry(c, chartFor({ date: '1992-08-02', time: '', lat: 51.5, lon: -0.12, tz: 'Europe/London' }));
  assert.ok(s.length > 0 && s.every((x) => x.orb <= 5));
});

test('the built-in daily note works without an AI', () => {
  const n = builtInNote(chartFor(MAYA), '2026-12-21');
  assert.equal(n.by, 'starchart');
  assert.match(n.note, /^The Moon is in \w+ today/);
  assert.ok(n.prompt.endsWith('?'));
});

test('what the AI is asked keeps to reflection, and its answers are checked', () => {
  const p = { name: 'Maya', chart: chartFor(MAYA) };
  for (const a of [dailyAsk(p, '2026-12-21'), overviewAsk(p), matchAsk(p, { name: 'Sam', chart: chartFor({ ...MAYA, date: '1992-08-02' }) })]) {
    assert.match(a.system, /Never predict events/);
    assert.match(a.system, /Never tell the person what to decide/);
  }
  assert.match(overviewAsk({ name: 'X', chart: chartFor({ ...MAYA, time: '' }) }).system, /don't mention a rising sign/);
  assert.throws(() => readDaily({}, '2026-01-01'));
  assert.equal(readOverview({ summary: 'x', sections: [{ title: 'A', text: '' }, { title: 'B', text: 'b' }] }).sections.length, 1);
  assert.deepEqual(readMatch({ summary: 's', easy: ['a', '', 3], work: 'no' }), { summary: 's', easy: ['a', '3'], work: [] });
});
