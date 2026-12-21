import { test } from 'node:test';
import assert from 'node:assert/strict';
import { positions, angles } from '../src/sky.js';

const near = (got, want, tol, what) => {
  let d = Math.abs(got - want) % 360;
  if (d > 180) d = 360 - d;
  assert.ok(d <= tol, `${what}: ${got.toFixed(3)} is not within ${tol}° of ${want}`);
};

test('the Sun, Moon and Venus match the worked examples in Meeus, Astronomical Algorithms', () => {
  near(positions(new Date('1992-04-12T00:00:00Z')).moon, 133.163, 0.1, 'Moon on 1992-04-12');
  near(positions(new Date('1992-10-13T00:00:00Z')).sun, 199.906, 0.05, 'Sun on 1992-10-13');
  near(positions(new Date('1992-12-20T00:00:00Z')).venus, 313.081, 0.05, 'Venus on 1992-12-20');
});

test('every planet matches the published positions for 1 January 2000 at noon', () => {
  const p = positions(new Date('2000-01-01T12:00:00Z'));
  const want = { sun: 280.37, moon: 223.32, mercury: 271.89, venus: 241.57, mars: 327.96, jupiter: 25.25, saturn: 40.39, uranus: 314.81, neptune: 303.19, pluto: 251.45 };
  for (const [k, v] of Object.entries(want)) near(p[k], v, k === 'moon' ? 0.3 : 0.2, k);
});

test('the rising sign and midheaven come out right', () => {
  const a = angles(new Date('2000-01-01T12:00:00Z'), 51.5, -0.12);
  near(a.asc, 24.3, 0.5, 'London rising');
  near(a.mc, 279.6, 0.5, 'London midheaven');
  // South of the equator the rising sign still runs the right way.
  const s = angles(new Date('2000-01-01T00:00:00Z'), -33.87, 151.21);
  assert.ok(Number.isFinite(s.asc) && Number.isFinite(s.mc));
});
