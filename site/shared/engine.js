// Made from src/ by scripts/build-engine.mjs. Don't edit this copy; run "npm run build".
(function () {
'use strict';
var disk = new Map();
var nodeFs = {
  mkdirSync: function () {},
  writeFileSync: function (f, data) { disk.set(f, data); },
  renameSync: function (a, b) { disk.set(b, disk.get(a)); disk.delete(a); },
  readFileSync: function (f) { if (!disk.has(f)) { var e = new Error('missing'); e.code = 'ENOENT'; throw e; } return disk.get(f); },
  rmSync: function (f) { disk.delete(f); },
};
var nodePath = {
  join: function () { return Array.prototype.slice.call(arguments).join('/'); },
  basename: function (p) { return String(p).split(/[\\/]/).pop(); },
  extname: function (p) { var b = nodePath.basename(p), i = b.lastIndexOf('.'); return i > 0 ? b.slice(i) : ''; },
};
var nodeCrypto = {
  randomBytes: function (n) {
    var a = crypto.getRandomValues(new Uint8Array(n));
    return { toString: function (enc) {
      if (enc === 'hex') return Array.from(a, function (x) { return x.toString(16).padStart(2, '0'); }).join('');
      return btoa(String.fromCharCode.apply(null, a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    } };
  },
};
var process = { pid: 1 };
var mods = {};
mods.sky = (function () {
// Where the Sun, Moon and planets were, as seen from Earth, for any moment from about 1800 to 2100,
// and the Ascendant and Midheaven for a place. Positions are ecliptic longitudes in degrees,
// measured from the spring equinox of that date (the tropical zodiac astrologers use).
// The method is Paul Schlyter's "How to compute planetary positions": accurate to well under a
// degree for every body, which is far closer than the 30 degrees of a sign.

const RAD = Math.PI / 180;
const sin = (x) => Math.sin(x * RAD), cos = (x) => Math.cos(x * RAD);
const atan2 = (y, x) => Math.atan2(y, x) / RAD;
const norm = (x) => ((x % 360) + 360) % 360;

/** The Julian day for a moment, given as a Date (in UTC). */
const julianDay = (date) => date.getTime() / 864e5 + 2440587.5;

const ELEMENTS = {
  mercury: (d) => [48.3313 + 3.24587e-5 * d, 7.0047 + 5.0e-8 * d, 29.1241 + 1.01444e-5 * d, 0.387098, 0.205635 + 5.59e-10 * d, 168.6562 + 4.0923344368 * d],
  venus: (d) => [76.6799 + 2.4659e-5 * d, 3.3946 + 2.75e-8 * d, 54.891 + 1.38374e-5 * d, 0.72333, 0.006773 - 1.302e-9 * d, 48.0052 + 1.6021302244 * d],
  mars: (d) => [49.5574 + 2.11081e-5 * d, 1.8497 - 1.78e-8 * d, 286.5016 + 2.92961e-5 * d, 1.523688, 0.093405 + 2.516e-9 * d, 18.6021 + 0.5240207766 * d],
  jupiter: (d) => [100.4542 + 2.76854e-5 * d, 1.303 - 1.557e-7 * d, 273.8777 + 1.64505e-5 * d, 5.20256, 0.048498 + 4.469e-9 * d, 19.895 + 0.0830853001 * d],
  saturn: (d) => [113.6634 + 2.3898e-5 * d, 2.4886 - 1.081e-7 * d, 339.3939 + 2.97661e-5 * d, 9.55475, 0.055546 - 9.499e-9 * d, 316.967 + 0.0334442282 * d],
  uranus: (d) => [74.0005 + 1.3978e-5 * d, 0.7733 + 1.9e-8 * d, 96.6612 + 3.0565e-5 * d, 19.18171 - 1.55e-8 * d, 0.047318 + 7.45e-9 * d, 142.5905 + 0.011725806 * d],
  neptune: (d) => [131.7806 + 3.0173e-5 * d, 1.77 - 2.55e-7 * d, 272.8461 - 6.027e-6 * d, 30.05826 + 3.313e-8 * d, 0.008606 + 2.15e-9 * d, 260.2471 + 0.005995147 * d],
};

function kepler(M, e) {
  let E = M + (180 / Math.PI) * e * sin(M) * (1 + e * cos(M));
  for (let i = 0; i < 30; i++) {
    const dE = (E - (180 / Math.PI) * e * sin(E) - M) / (1 - e * cos(E));
    E -= dE;
    if (Math.abs(dE) < 1e-7) break;
  }
  return E;
}

/** An orbit's position: [x, y, z] in the ecliptic, from its elements N, i, w, a, e, M. */
function orbit([N, i, w, a, e, M]) {
  const E = kepler(norm(M), e);
  const xv = a * (cos(E) - e), yv = a * Math.sqrt(1 - e * e) * sin(E);
  const v = atan2(yv, xv), r = Math.hypot(xv, yv);
  return [r * (cos(N) * cos(v + w) - sin(N) * sin(v + w) * cos(i)), r * (sin(N) * cos(v + w) + cos(N) * sin(v + w) * cos(i)), r * sin(v + w) * sin(i)];
}

/** Ecliptic longitudes of the Sun, Moon and planets at a moment (a Date). */
function positions(date) {
  const d = julianDay(date) - 2451543.5;
  // The Sun, seen from Earth.
  const ws = 282.9404 + 4.70935e-5 * d, es = 0.016709 - 1.151e-9 * d, Ms = norm(356.047 + 0.9856002585 * d);
  const Es = kepler(Ms, es);
  const xv = cos(Es) - es, yv = Math.sqrt(1 - es * es) * sin(Es);
  const sunLon = norm(atan2(yv, xv) + ws), rs = Math.hypot(xv, yv);
  const xs = rs * cos(sunLon), ys = rs * sin(sunLon);
  const out = { sun: sunLon };

  // The Moon, with its largest perturbations.
  const Nm = 125.1228 - 0.0529538083 * d, wm = 318.0634 + 0.1643573223 * d, Mm = norm(115.3654 + 13.0649929509 * d);
  const [xm, ym, zm] = orbit([Nm, 5.1454, wm, 60.2666, 0.0549, Mm]);
  let lonM = atan2(ym, xm);
  const Ls = Ms + ws, Lm = Mm + wm + Nm, D = Lm - Ls, F = Lm - Nm;
  lonM += -1.274 * sin(Mm - 2 * D) + 0.658 * sin(2 * D) - 0.186 * sin(Ms) - 0.059 * sin(2 * Mm - 2 * D) - 0.057 * sin(Mm - 2 * D + Ms)
    + 0.053 * sin(Mm + 2 * D) + 0.046 * sin(2 * D - Ms) + 0.041 * sin(Mm - Ms) - 0.035 * sin(D) - 0.031 * sin(Mm + Ms)
    - 0.015 * sin(2 * F - 2 * D) + 0.011 * sin(Mm - 4 * D);
  out.moon = norm(lonM);
  void zm;

  // The planets: around the Sun, then moved to Earth's point of view.
  const helio = {};
  for (const [name, el] of Object.entries(ELEMENTS)) helio[name] = orbit(el(d));
  const Mj = norm(19.895 + 0.0830853001 * d), Msat = norm(316.967 + 0.0334442282 * d), Mu = norm(142.5905 + 0.011725806 * d);
  const adjust = {
    jupiter: -0.332 * sin(2 * Mj - 5 * Msat - 67.6) - 0.056 * sin(2 * Mj - 2 * Msat + 21) + 0.042 * sin(3 * Mj - 5 * Msat + 21) - 0.036 * sin(Mj - 2 * Msat) + 0.022 * cos(Mj - Msat) + 0.023 * sin(2 * Mj - 3 * Msat + 52) - 0.016 * sin(Mj - 5 * Msat - 69),
    saturn: 0.812 * sin(2 * Mj - 5 * Msat - 67.6) - 0.229 * cos(2 * Mj - 4 * Msat - 2) + 0.119 * sin(Mj - 2 * Msat - 3) + 0.046 * sin(2 * Mj - 6 * Msat - 69) + 0.014 * sin(Mj - 3 * Msat + 32),
    uranus: 0.04 * sin(Msat - 2 * Mu + 6) + 0.035 * sin(Msat - 3 * Mu + 33) - 0.015 * sin(Mj - Mu + 20),
  };
  // Pluto from a fitted series (good from about 1800 to 2100), on the J2000 equinox, then moved to this date's equinox.
  const S = 50.03 + 0.033459652 * d, P = 238.95 + 0.003968789 * d;
  const pl = 238.9508 + 0.00400703 * d - 19.799 * sin(P) + 19.848 * cos(P) + 0.897 * sin(2 * P) - 4.956 * cos(2 * P) + 0.61 * sin(3 * P) + 1.211 * cos(3 * P)
    - 0.341 * sin(4 * P) - 0.19 * cos(4 * P) + 0.128 * sin(5 * P) - 0.034 * cos(5 * P) - 0.038 * sin(6 * P) + 0.031 * cos(6 * P) + 0.02 * sin(S - P) - 0.01 * cos(S - P);
  const pb = -3.9082 - 5.453 * sin(P) - 14.975 * cos(P) + 3.527 * sin(2 * P) + 1.673 * cos(2 * P) - 1.051 * sin(3 * P) + 0.328 * cos(3 * P)
    + 0.179 * sin(4 * P) - 0.292 * cos(4 * P) + 0.019 * sin(5 * P) + 0.1 * cos(5 * P) - 0.031 * sin(6 * P) - 0.026 * cos(6 * P) + 0.011 * cos(S - P);
  const pr = 40.72 + 6.68 * sin(P) + 6.9 * cos(P) - 1.18 * sin(2 * P) - 0.03 * cos(2 * P) + 0.15 * sin(3 * P) - 0.14 * cos(3 * P);
  const plDate = pl + 3.82394e-5 * (d - 1.5);
  helio.pluto = [pr * cos(pb) * cos(plDate), pr * cos(pb) * sin(plDate), pr * sin(pb)];
  for (const [name, [x, y, z]] of Object.entries(helio)) {
    let lon = atan2(y, x);
    if (adjust[name]) {
      const r = Math.hypot(x, y, z), lat = atan2(z, Math.hypot(x, y));
      lon += adjust[name];
      helio[name] = [r * cos(lon) * cos(lat), r * sin(lon) * cos(lat), z];
    }
    const [hx, hy] = helio[name];
    out[name] = norm(atan2(hy + ys, hx + xs));
  }
  return out;
}

/** The tilt of Earth's axis at a moment. */
const obliquity = (date) => 23.4393 - 3.563e-7 * (julianDay(date) - 2451543.5);

/** Local sidereal time, in degrees, for a moment and an east longitude. */
function siderealTime(date, lon) {
  const T = (julianDay(date) - 2451545) / 36525;
  return norm(280.46061837 + 360.98564736629 * (julianDay(date) - 2451545) + 0.000387933 * T * T + lon);
}

/** The Ascendant (rising degree) and Midheaven for a moment and place (north latitude, east longitude). */
function angles(date, lat, lon) {
  const ramc = siderealTime(date, lon), eps = obliquity(date);
  const mc = norm(atan2(sin(ramc), cos(ramc) * cos(eps)));
  const asc = norm(atan2(cos(ramc), -(sin(ramc) * cos(eps) + Math.tan(lat * RAD) * sin(eps))));
  return { asc, mc };
}

return { norm, julianDay, positions, obliquity, siderealTime, angles };
})();
mods.chart = (function () {
// A birth chart: signs, houses and aspects, worked out from src/sky.js, and what each part
// means in plain words. Houses are whole-sign houses: the rising sign is the first house, the
// next sign the second, and so on. They work at every latitude and are easy to read.
const { positions, angles, norm } = mods.sky;

const SIGNS = [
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

const BODIES = [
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
const RISING = { key: 'asc', name: 'Rising', about: 'How you come across at first', use: 'manner' };

const HOUSES = ['you and how you meet the world', 'money, things and what you value', 'everyday talk, learning and neighbours', 'home and family', 'fun, creativity and romance', 'work routines and health habits', 'close partners', 'shared things and deep change', 'travel, study and big ideas', 'career and reputation', 'friends and groups', 'rest and the inner life'];

const ASPECTS = [
  { key: 'conjunction', name: 'together with', angle: 0, orb: 8, tone: 'strong' },
  { key: 'sextile', name: 'helping', angle: 60, orb: 4, tone: 'easy' },
  { key: 'square', name: 'pushing against', angle: 90, orb: 6, tone: 'hard' },
  { key: 'trine', name: 'in harmony with', angle: 120, orb: 6, tone: 'easy' },
  { key: 'opposition', name: 'opposite', angle: 180, orb: 8, tone: 'hard' },
];

const signOf = (lon) => SIGNS[Math.floor(norm(lon) / 30)];
/** "14° Pisces" for a longitude. */
const where = (lon) => `${Math.floor(norm(lon) % 30)}° ${signOf(lon).name}`;

/* ------------------------------------------------------------------ time zones */

/** The UTC offset in minutes of a time zone at a moment, from the browser's or Node's own time zone data. */
function zoneOffset(ms, tz) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]));
  return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000) / 60000;
}

/** A local date and time in a time zone, as a moment (Date). */
function localToUtc(date, time, tz) {
  const [y, m, d] = date.split('-').map(Number), [hh, mm] = time.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  let utc = wall - zoneOffset(wall, tz) * 60000;
  utc = wall - zoneOffset(utc, tz) * 60000;
  return new Date(utc);
}

function validZone(tz) { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; } }

/* ------------------------------------------------------------------ charts */

function aspectBetween(a, b) {
  let d = Math.abs(norm(a) - norm(b));
  if (d > 180) d = 360 - d;
  for (const x of ASPECTS) { const orb = Math.abs(d - x.angle); if (orb <= x.orb) return { type: x.key, orb: Math.round(orb * 10) / 10 }; }
  return null;
}

/** Aspects between two sets of points ({ key: longitude }). With one set, between its own points. */
function aspects(a, b = null, { maxOrb = Infinity, skip = [] } = {}) {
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
function chartFor(birth) {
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
function meaning(p) {
  const b = BODIES.find((x) => x.key === p.key) ?? RISING;
  const s = SIGNS.find((x) => x.key === p.sign);
  return `${b.about}: ${s[b.use]}.`;
}
function houseMeaning(n) { return n ? `In your ${ordinal(n)} house, the part of life about ${HOUSES[n - 1]}.` : ''; }
const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

const NAMES = { ...Object.fromEntries(BODIES.map((b) => [b.key, b.name])), asc: 'Rising' };
const pointName = (k) => NAMES[k] ?? k;
const aspectName = (k) => ASPECTS.find((a) => a.key === k)?.name ?? k;

/** The sky on a day, and how it touches a chart: the tightest aspects from today's planets to the chart's. */
function transits(chart, now = new Date()) {
  const sky = positions(now);
  const natal = Object.fromEntries(chart.placements.map((p) => [p.key, p.lon]));
  if (chart.asc) natal.asc = chart.asc.lon;
  // The slow outer planets move too little in a day to be news; the Moon moves too fast to keep for long.
  const moving = Object.fromEntries(Object.entries(sky).filter(([k]) => ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'].includes(k)));
  return { moonSign: signOf(sky.moon).name, sunSign: signOf(sky.sun).name, sky: Object.fromEntries(Object.entries(sky).map(([k, v]) => [k, Math.round(v * 100) / 100])), touches: aspects(moving, natal, { maxOrb: 2.5 }).slice(0, 5) };
}

/** Where two charts meet: aspects between one person's planets and the other's. */
function synastry(a, b) {
  const pa = Object.fromEntries(a.placements.filter((p) => !['uranus', 'neptune', 'pluto'].includes(p.key)).map((p) => [p.key, p.lon]));
  const pb = Object.fromEntries(b.placements.filter((p) => !['uranus', 'neptune', 'pluto'].includes(p.key)).map((p) => [p.key, p.lon]));
  if (a.asc) pa.asc = a.asc.lon;
  if (b.asc) pb.asc = b.asc.lon;
  return aspects(pa, pb, { maxOrb: 5 }).slice(0, 12);
}

/** A chart as plain lines of text, for the AI. */
function chartText(chart, name = 'This person') {
  const lines = [`${name}'s birth chart${chart.timeKnown ? '' : ' (birth time unknown, so no rising sign or houses)'}:`];
  for (const p of chart.placements) lines.push(`- ${p.name} in ${p.signName} ${p.degree}°${p.house ? `, house ${p.house}` : ''}${p.uncertain ? ' (sign uncertain: the Moon changed sign that day)' : ''}`);
  if (chart.asc) lines.push(`- Rising sign ${chart.asc.signName} ${chart.asc.degree}°`);
  if (chart.aspects.length) lines.push('Main aspects: ' + chart.aspects.slice(0, 8).map((x) => `${pointName(x.a)} ${aspectName(x.type)} ${pointName(x.b)}`).join('; '));
  return lines.join('\n');
}

return { SIGNS, BODIES, RISING, HOUSES, ASPECTS, signOf, where, zoneOffset, localToUtc, validZone, aspects, chartFor, meaning, houseMeaning, ordinal, pointName, aspectName, transits, synastry, chartText };
})();
mods.reading = (function () {
// What Starchart says about a chart: the notes it writes itself, and what it asks the AI for when you
// add your own key. Readings are for entertainment and reflection. They talk about tendencies and
// themes, never about what will happen, and never about what to decide.
const { SIGNS, signOf, pointName, aspectName, chartText, transits, synastry } = mods.chart;

const CARE = 'Starchart is for entertainment and reflection. It doesn\'t predict events, and it isn\'t advice about health, money, work or relationships.';

const PROMPTS = {
  fire: ['What would you start today if it didn\'t have to be perfect?', 'Where did you feel most alive this week?', 'What are you looking forward to, and why?', 'What would you do today if you trusted yourself a little more?'],
  earth: ['What small, steady thing would make tomorrow easier?', 'What did your body ask for today?', 'What are you building slowly, and how is it going?', 'What would "enough" look like today?'],
  air: ['Which conversation has been on your mind, and what do you want to say?', 'What idea keeps coming back to you?', 'Who taught you something lately?', 'What would you ask a friend about your day?'],
  water: ['What feeling has been asking for your attention lately?', 'Who made you feel cared for recently?', 'What memory came back to you this week?', 'What do you need more of right now?'],
};
const TONE = { easy: 'a gentle day for', hard: 'a day that may ask for patience with', strong: 'a day that turns up the volume on' };
const AREA = { sun: 'how you see yourself', moon: 'your feelings', mercury: 'how you think and talk', venus: 'what you enjoy and who you care about', mars: 'your drive', jupiter: 'your hopes', saturn: 'your responsibilities', uranus: 'your wish for change', neptune: 'your imagination', pluto: 'what runs deep', asc: 'how you come across' };
const TONE_OF = { conjunction: 'strong', sextile: 'easy', trine: 'easy', square: 'hard', opposition: 'hard' };

const dayNumber = (date) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 864e5);

/** The note Starchart writes for a day by itself, without an AI key. */
function builtInNote(chart, date) {
  const t = transits(chart, new Date(`${date}T12:00:00Z`));
  const moon = SIGNS.find((s) => s.name === t.moonSign);
  const lines = [`The Moon is in ${moon.name} today, which tends to bring a wish for ${moon.needs}.`];
  const top = t.touches[0];
  if (top) lines.push(`Today's ${pointName(top.a)} is ${aspectName(top.type)} your ${pointName(top.b)}: ${TONE[TONE_OF[top.type]]} ${AREA[top.b]}.`);
  const list = PROMPTS[moon.element];
  return { date, headline: `A ${moon.name} Moon day`, note: lines.join(' '), prompt: list[dayNumber(date) % list.length], by: 'starchart', moonSign: moon.name, touches: t.touches.slice(0, 3) };
}

/* ------------------------------------------------------------------ for the AI */

const RULES = `You write short, warm astrology readings in Starchart, an app people use for entertainment and reflection.
Rules:
- Use only the chart details you are given. Don't invent placements.
- Write in plain, everyday words. If you use an astrology term, say what it means in a few words.
- Talk about tendencies, moods and themes to reflect on. Never predict events, luck, dates or outcomes.
- Never tell the person what to decide about health, money, work, legal matters or relationships, and never say a relationship is doomed, destined or "meant to be".
- No fear, no fatalism, no medical, financial or diagnostic claims. Don't say astrology is proven.
- Be kind and honest rather than flattering. Speak to the person as "you".`;

const DAILY_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['headline', 'note', 'prompt'],
  properties: {
    headline: { type: 'string', description: 'Four to eight words that sum up the day\'s theme.' },
    note: { type: 'string', description: 'Two or three sentences about the day\'s mood and what it might be worth noticing.' },
    prompt: { type: 'string', description: 'One open journal question for the day.' },
  },
};
const OVERVIEW_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['summary', 'sections'],
  properties: {
    summary: { type: 'string', description: 'Two or three sentences that sum up the chart.' },
    sections: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['title', 'text'], properties: { title: { type: 'string' }, text: { type: 'string' } } } },
  },
};
const MATCH_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['summary', 'easy', 'work'],
  properties: {
    summary: { type: 'string', description: 'Two or three sentences on how these two charts meet.' },
    easy: { type: 'array', items: { type: 'string' }, description: 'Two to four things that may come easily between them.' },
    work: { type: 'array', items: { type: 'string' }, description: 'Two to four things they may need to talk about or be patient with.' },
  },
};

function dailyAsk(person, date) {
  const t = transits(person.chart, new Date(`${date}T12:00:00Z`));
  const touches = t.touches.map((x) => `today's ${pointName(x.a)} ${aspectName(x.type)} natal ${pointName(x.b)} (orb ${x.orb}°)`).join('; ');
  return {
    system: `${RULES}\nWrite a note for one day: the mood of the day for this person, and one journal question.`,
    text: `${chartText(person.chart, person.name)}\n\nThe sky on ${date}: the Sun is in ${t.sunSign} and the Moon is in ${t.moonSign}.${touches ? ` How it touches this chart: ${touches}.` : ''}`,
    schema: DAILY_SCHEMA,
  };
}
function overviewAsk(person) {
  return {
    system: `${RULES}\nWrite a reading of the whole birth chart: a short summary, then four to six sections with short titles (for example "How you think", "What you need to feel at home"), each two to four sentences.${person.chart.timeKnown ? '' : ' The birth time is unknown, so don\'t mention a rising sign or houses.'}`,
    text: chartText(person.chart, person.name),
    schema: OVERVIEW_SCHEMA,
  };
}
function matchAsk(a, b) {
  const links = synastry(a.chart, b.chart).map((x) => `${a.name}'s ${pointName(x.a)} ${aspectName(x.type)} ${b.name}'s ${pointName(x.b)}`).join('; ');
  return {
    system: `${RULES}\nWrite about how two birth charts meet, for two people who both chose to share their details. Talk about how they might get along and what they might talk about. Don't score or rate the relationship.`,
    text: `${chartText(a.chart, a.name)}\n\n${chartText(b.chart, b.name)}\n\nWhere the charts meet: ${links || 'no close links'}.`,
    schema: MATCH_SCHEMA,
  };
}

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, max);
const list = (v, n, max) => (Array.isArray(v) ? v : []).map((x) => clean(x, max)).filter(Boolean).slice(0, n);

function readDaily(raw, date) {
  const r = { date, headline: clean(raw?.headline, 80), note: clean(raw?.note, 900), prompt: clean(raw?.prompt, 300), by: 'ai' };
  if (!r.note) throw new Error('empty');
  return r;
}
function readOverview(raw) {
  const r = { summary: clean(raw?.summary, 900), sections: (Array.isArray(raw?.sections) ? raw.sections : []).map((s) => ({ title: clean(s?.title, 80), text: clean(s?.text, 1500) })).filter((s) => s.title && s.text).slice(0, 8) };
  if (!r.summary && !r.sections.length) throw new Error('empty');
  return r;
}
function readMatch(raw) {
  const r = { summary: clean(raw?.summary, 900), easy: list(raw?.easy, 5, 400), work: list(raw?.work, 5, 400) };
  if (!r.summary) throw new Error('empty');
  return r;
}



return { CARE, builtInNote, DAILY_SCHEMA, OVERVIEW_SCHEMA, MATCH_SCHEMA, dailyAsk, overviewAsk, matchAsk, readDaily, readOverview, readMatch };
})();
mods.store = (function () {
// People, daily notes, readings, the journal and settings, kept in the data folder: starchart.json
// for everything you write and config.json for settings and your key.
const fs = nodeFs;
const path = nodePath;
const crypto = nodeCrypto;
const { chartFor, validZone } = mods.chart;
const { builtInNote, readDaily, readOverview, readMatch } = mods.reading;

class InputError extends Error {}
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

const DEFAULT_SETTINGS = { ai: { provider: 'anthropic', key: '', model: '' } };
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d)) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
const KEEP_NOTES = 120;

class Store {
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

return { InputError, DEFAULT_SETTINGS, isDate, Store };
})();
mods.api = (function () {
/* The app's JSON API, apart from sign-in, place lookups and the AI. The server uses it, and so does
   the demo on GitHub Pages, which runs this same code in the browser with a pretend disk. */
const { InputError, isDate } = mods.store;
const { transits } = mods.chart;
const { CARE } = mods.reading;

const R = (s) => new RegExp(`^${s.replace(/:id/g, '([a-f0-9]{12})')}$`);

function appState(store, extra = {}) {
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
function handle(store, method, route, body, query) {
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



return { appState, handle };
})();
window.StarchartEngine = { Store: mods.store.Store, InputError: mods.store.InputError, handle: mods.api.handle, appState: mods.api.appState, chart: mods.chart, reading: mods.reading, sky: mods.sky, disk: disk };
})();
