// A birth chart: signs, houses and aspects, worked out from src/sky.js, and what each part
// means in plain words. Houses are whole-sign houses: the rising sign is the first house, the
// next sign the second, and so on. They work at every latitude and are easy to read.
import { positions, angles, norm } from './sky.js';

export const SIGNS = [
  { key: 'aries', name: 'Aries', short: 'ARI', element: 'fire', way: 'directly and with a quick start', needs: 'room to act and a fresh start', manner: 'open, quick and ready to go' },
  { key: 'taurus', name: 'Taurus', short: 'TAU', element: 'earth', way: 'steadily, through the senses', needs: 'comfort, calm and things that last', manner: 'calm, warm and unhurried' },
  { key: 'gemini', name: 'Gemini', short: 'GEM', element: 'air', way: 'through curiosity and conversation', needs: 'variety and someone to talk to', manner: 'bright, chatty and curious' },
  { key: 'cancer', name: 'Cancer', short: 'CAN', element: 'water', way: 'through care and memory', needs: 'a safe place and people who are close', manner: 'gentle, careful and kind' },
  { key: 'leo', name: 'Leo', short: 'LEO', element: 'fire', way: 'with warmth and a generous heart', needs: 'to be seen and appreciated', manner: 'warm, bold and easy to notice' },
  { key: 'virgo', name: 'Virgo', short: 'VIR', element: 'earth', way: 'by noticing details and making things work', needs: 'order, usefulness and a plan', manner: 'thoughtful, modest and precise' },
  { key: 'libra', name: 'Libra', short: 'LIB', element: 'air', way: 'by weighing both sides and seeking balance', needs: 'harmony and fairness', manner: 'friendly, graceful and easy to talk to' },
  { key: 'scorpio', name: 'Scorpio', short: 'SCO', element: 'water', way: 'deeply, looking under the surface', needs: 'depth, trust and time', manner: 'quiet, intense and watchful' },
  { key: 'sagittarius', name: 'Sagittarius', short: 'SAG', element: 'fire', way: 'by exploring and looking for meaning', needs: 'freedom and something to look forward to', manner: 'cheerful, frank and adventurous' },
  { key: 'capricorn', name: 'Capricorn', short: 'CAP', element: 'earth', way: 'patiently, with an eye on the long run', needs: 'a goal and steady progress', manner: 'composed, capable and a little reserved' },
  { key: 'aquarius', name: 'Aquarius', short: 'AQU', element: 'air', way: 'independently, with fresh ideas', needs: 'space to be yourself', manner: 'calm, friendly and a little reserved' },
  { key: 'pisces', name: 'Pisces', short: 'PIS', element: 'water', way: 'through feeling and imagination', needs: 'quiet, kindness and time to dream', manner: 'soft, open and hard to pin down' },
];

export const BODIES = [
  { key: 'sun', name: 'Sun', about: 'How you tend to see the world', use: 'way' },
  { key: 'moon', name: 'Moon', about: 'What you need to feel safe', use: 'needs' },
  { key: 'mercury', name: 'Mercury', about: 'How you think and talk', use: 'way' },
  { key: 'venus', name: 'Venus', about: 'How you show care and what you enjoy', use: 'way' },
  { key: 'mars', name: 'Mars', about: 'How you go after what you want', use: 'way' },
  { key: 'jupiter', name: 'Jupiter', about: 'Where you tend to grow', use: 'way' },
  { key: 'saturn', name: 'Saturn', about: 'Where you take things seriously', use: 'way' },
  { key: 'uranus', name: 'Uranus', about: 'Where you want change', use: 'way', shared: true },
  { key: 'neptune', name: 'Neptune', about: 'Where you dream', use: 'way', shared: true },
  { key: 'pluto', name: 'Pluto', about: 'Where you go deep', use: 'way', shared: true },
];
export const RISING = { key: 'asc', name: 'Rising', about: 'How you come across at first', use: 'manner' };

export const HOUSES = ['you and how you meet the world', 'money, things and what you value', 'everyday talk, learning and neighbours', 'home and family', 'fun, creativity and romance', 'work routines and health habits', 'close partners', 'shared things and deep change', 'travel, study and big ideas', 'career and reputation', 'friends and groups', 'rest and the inner life'];

export const ASPECTS = [
  { key: 'conjunction', name: 'together with', angle: 0, orb: 8, tone: 'strong' },
  { key: 'sextile', name: 'helping', angle: 60, orb: 4, tone: 'easy' },
  { key: 'square', name: 'pushing against', angle: 90, orb: 6, tone: 'hard' },
  { key: 'trine', name: 'in harmony with', angle: 120, orb: 6, tone: 'easy' },
  { key: 'opposition', name: 'opposite', angle: 180, orb: 8, tone: 'hard' },
];

export const signOf = (lon) => SIGNS[Math.floor(norm(lon) / 30)];
/** "14° Pisces" for a longitude. */
export const where = (lon) => `${Math.floor(norm(lon) % 30)}° ${signOf(lon).name}`;

/* ------------------------------------------------------------------ time zones */

/** The UTC offset in minutes of a time zone at a moment, from the browser's or Node's own time zone data. */
export function zoneOffset(ms, tz) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]));
  return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000) / 60000;
}

/** A local date and time in a time zone, as a moment (Date). */
export function localToUtc(date, time, tz) {
  const [y, m, d] = date.split('-').map(Number), [hh, mm] = time.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  let utc = wall - zoneOffset(wall, tz) * 60000;
  utc = wall - zoneOffset(utc, tz) * 60000;
  return new Date(utc);
}

export function validZone(tz) { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; } }

/* ------------------------------------------------------------------ charts */

function aspectBetween(a, b) {
  let d = Math.abs(norm(a) - norm(b));
  if (d > 180) d = 360 - d;
  for (const x of ASPECTS) { const orb = Math.abs(d - x.angle); if (orb <= x.orb) return { type: x.key, orb: Math.round(orb * 10) / 10 }; }
  return null;
}

/** Aspects between two sets of points ({ key: longitude }). With one set, between its own points. */
export function aspects(a, b = null, { maxOrb = Infinity, skip = [] } = {}) {
  const out = [];
  const ka = Object.keys(a).filter((k) => !skip.includes(k));
  const kb = b ? Object.keys(b).filter((k) => !skip.includes(k)) : ka;
  for (let i = 0; i < ka.length; i++) {
    for (let j = b ? 0 : i + 1; j < kb.length; j++) {
      const x = aspectBetween(a[ka[i]], (b ?? a)[kb[j]]);
      if (x && x.orb <= maxOrb) out.push({ a: ka[i], b: kb[j], ...x });
    }
  }
  return out.sort((p, q) => p.orb - q.orb);
}

/**
 * A birth chart. birth: { date: 'YYYY-MM-DD', time: 'HH:MM' or '' if unknown, lat, lon, tz }.
 * Without a time, the chart is for noon and has no rising sign or houses, and the Moon's sign
 * is marked uncertain if the Moon changed sign that day.
 */
export function chartFor(birth) {
  const timeKnown = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(birth.time ?? ''));
  const at = localToUtc(birth.date, timeKnown ? birth.time : '12:00', birth.tz);
  const pos = positions(at);
  const points = { ...pos };
  let asc = null, mc = null;
  if (timeKnown) ({ asc, mc } = angles(at, birth.lat, birth.lon));
  if (asc !== null) points.asc = asc;
  let moonUncertain = false;
  if (!timeKnown) {
    const start = positions(localToUtc(birth.date, '00:00', birth.tz)).moon, end = positions(localToUtc(birth.date, '23:59', birth.tz)).moon;
    moonUncertain = signOf(start).key !== signOf(end).key;
  }
  const ascSign = asc === null ? null : Math.floor(asc / 30);
  const placements = BODIES.map((b) => {
    const lon = pos[b.key];
    const s = signOf(lon);
    return { key: b.key, name: b.name, lon: Math.round(lon * 100) / 100, sign: s.key, signName: s.name, degree: Math.floor(lon % 30), house: ascSign === null ? null : ((Math.floor(lon / 30) - ascSign + 12) % 12) + 1, uncertain: b.key === 'moon' && moonUncertain };
  });
  const elements = { fire: 0, earth: 0, air: 0, water: 0 };
  for (const p of placements.slice(0, 7)) elements[signOf(p.lon).element]++;
  return { at: at.toISOString(), timeKnown, placements, asc: asc === null ? null : { lon: Math.round(asc * 100) / 100, sign: signOf(asc).key, signName: signOf(asc).name, degree: Math.floor(asc % 30) }, mc: mc === null ? null : Math.round(mc * 100) / 100, aspects: aspects(points, null, { maxOrb: 6 }).slice(0, 14), elements };
}

/** What a placement means, in plain words: "How you tend to see the world: through feeling and imagination." */
export function meaning(p) {
  const b = BODIES.find((x) => x.key === p.key) ?? RISING;
  const s = SIGNS.find((x) => x.key === p.sign);
  return `${b.about}: ${s[b.use]}.`;
}
export function houseMeaning(n) { return n ? `In your ${ordinal(n)} house, the part of life about ${HOUSES[n - 1]}.` : ''; }
export const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

const NAMES = { ...Object.fromEntries(BODIES.map((b) => [b.key, b.name])), asc: 'Rising' };
export const pointName = (k) => NAMES[k] ?? k;
export const aspectName = (k) => ASPECTS.find((a) => a.key === k)?.name ?? k;

/** The sky on a day, and how it touches a chart: the tightest aspects from today's planets to the chart's. */
export function transits(chart, now = new Date()) {
  const sky = positions(now);
  const natal = Object.fromEntries(chart.placements.map((p) => [p.key, p.lon]));
  if (chart.asc) natal.asc = chart.asc.lon;
  // The slow outer planets move too little in a day to be news; the Moon moves too fast to keep for long.
  const moving = Object.fromEntries(Object.entries(sky).filter(([k]) => ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'].includes(k)));
  return { moonSign: signOf(sky.moon).name, sunSign: signOf(sky.sun).name, sky: Object.fromEntries(Object.entries(sky).map(([k, v]) => [k, Math.round(v * 100) / 100])), touches: aspects(moving, natal, { maxOrb: 2.5 }).slice(0, 5) };
}

/** Where two charts meet: aspects between one person's planets and the other's. */
export function synastry(a, b) {
  const pa = Object.fromEntries(a.placements.filter((p) => !['uranus', 'neptune', 'pluto'].includes(p.key)).map((p) => [p.key, p.lon]));
  const pb = Object.fromEntries(b.placements.filter((p) => !['uranus', 'neptune', 'pluto'].includes(p.key)).map((p) => [p.key, p.lon]));
  if (a.asc) pa.asc = a.asc.lon;
  if (b.asc) pb.asc = b.asc.lon;
  return aspects(pa, pb, { maxOrb: 5 }).slice(0, 12);
}

/** A chart as plain lines of text, for the AI. */
export function chartText(chart, name = 'This person') {
  const lines = [`${name}'s birth chart${chart.timeKnown ? '' : ' (birth time unknown, so no rising sign or houses)'}:`];
  for (const p of chart.placements) lines.push(`- ${p.name} in ${p.signName} ${p.degree}°${p.house ? `, house ${p.house}` : ''}${p.uncertain ? ' (sign uncertain: the Moon changed sign that day)' : ''}`);
  if (chart.asc) lines.push(`- Rising sign ${chart.asc.signName} ${chart.asc.degree}°`);
  if (chart.aspects.length) lines.push('Main aspects: ' + chart.aspects.slice(0, 8).map((x) => `${pointName(x.a)} ${aspectName(x.type)} ${pointName(x.b)}`).join('; '));
  return lines.join('\n');
}
