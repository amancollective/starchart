// Where the Sun, Moon and planets were, as seen from Earth, for any moment from about 1800 to 2100,
// and the Ascendant and Midheaven for a place. Positions are ecliptic longitudes in degrees,
// measured from the spring equinox of that date (the tropical zodiac astrologers use).
// The method is Paul Schlyter's "How to compute planetary positions": accurate to well under a
// degree for every body, which is far closer than the 30 degrees of a sign.

const RAD = Math.PI / 180;
const sin = (x) => Math.sin(x * RAD), cos = (x) => Math.cos(x * RAD);
const atan2 = (y, x) => Math.atan2(y, x) / RAD;
export const norm = (x) => ((x % 360) + 360) % 360;

/** The Julian day for a moment, given as a Date (in UTC). */
export const julianDay = (date) => date.getTime() / 864e5 + 2440587.5;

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
export function positions(date) {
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
export const obliquity = (date) => 23.4393 - 3.563e-7 * (julianDay(date) - 2451543.5);

/** Local sidereal time, in degrees, for a moment and an east longitude. */
export function siderealTime(date, lon) {
  const T = (julianDay(date) - 2451545) / 36525;
  return norm(280.46061837 + 360.98564736629 * (julianDay(date) - 2451545) + 0.000387933 * T * T + lon);
}

/** The Ascendant (rising degree) and Midheaven for a moment and place (north latitude, east longitude). */
export function angles(date, lat, lon) {
  const ramc = siderealTime(date, lon), eps = obliquity(date);
  const mc = norm(atan2(sin(ramc), cos(ramc) * cos(eps)));
  const asc = norm(atan2(cos(ramc), -(sin(ramc) * cos(eps) + Math.tan(lat * RAD) * sin(eps))));
  return { asc, mc };
}
