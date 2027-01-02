import assert from "node:assert/strict";
import { test } from "node:test";
import { REST, between, grip, multiply, opening, settle, towards, turned, turnOf } from "../lib/spin.mjs";

const near = (a, b, e = 1e-6) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < e, `${a} is not ${b}`));
const facing = (q) => { const [x, y, z] = multiply(multiply(q, [0, 0, 1, 0]), [-q[0], -q[1], -q[2], q[3]]); return [x, y, z]; };
const run = (s, to = REST) => { let seconds = 0; while (!settle(s, to, 1 / 60).still) { seconds += 1 / 60; assert.ok(seconds < 12, "never comes to rest"); } return seconds; };

test("its front follows the finger in all four directions", () => {
  const from = turnOf([0, 0, 0]);
  assert.ok(facing(turned(from, grip(20, 0, 0, 0, 100)))[0] > 0.1);
  assert.ok(facing(turned(from, grip(-20, 0, 0, 0, 100)))[0] < -0.1);
  assert.ok(facing(turned(from, grip(0, 20, 0, 0, 100)))[1] < -0.1);
  assert.ok(facing(turned(from, grip(0, -20, 0, 0, 100)))[1] > 0.1);
});

test("a circle along the edge turns it like a wheel, and across the middle it does not", () => {
  let q = turnOf([0, 0, 0]);
  for (let i = 0; i < 90; i++) { // a quarter circle, clockwise
    const a = (i / 180) * Math.PI, b = ((i + 1) / 180) * Math.PI;
    q = turned(q, grip(100 * (Math.cos(b) - Math.cos(a)), 100 * (Math.sin(b) - Math.sin(a)), 100 * Math.cos(a), 100 * Math.sin(a), 100));
  }
  const [x, y, z] = between(turnOf([0, 0, 0]), q);
  assert.ok(z < -1.5 && Math.abs(x) < 0.05 && Math.abs(y) < 0.05, `${[x, y, z]}`);
  assert.equal(Math.abs(grip(10, 0, 0, 5, 100)[2]), 0);
});

test("dragging far enough goes all the way round, sideways and over the top", () => {
  for (const [dx, dy] of [[5, 0], [0, 5]]) {
    let q = turnOf([0, 0, 0]), behind = false, steps = 0;
    while (steps++ < 200) { q = turned(q, grip(dx, dy, 0, 0, 100)); if (facing(q)[2] < -0.99) behind = true; if (behind && facing(q)[2] > 0.99) break; }
    assert.ok(behind && steps < 200);
  }
});

test("it always returns to its place and stops drawing, also from behind, upside down and after a flick", () => {
  for (const start of [turnOf([0, 1, 0]), turnOf([0, 3.1, 0]), turnOf([3, 0, 0]), turnOf([0, 0, 2.5]), turnOf([1, 2, -1])]) {
    for (const speed of [[0, 0, 0], [0, 14, 0], [-12, 3, 0], [0, 0, 60]]) {
      const s = { turn: start, speed };
      run(s);
      near(s.turn, REST);
      assert.deepEqual(s.speed, [0, 0, 0]);
    }
  }
});

test("a strong flick makes at least one full turn, and a gentle release none", () => {
  const travel = (v) => { const s = { turn: REST, speed: [0, v, 0] }; let sum = 0; while (!s.still) { settle(s, REST, 1 / 60); sum += s.speed[1] / 60; } return Math.abs(sum); };
  assert.ok(travel(15) > Math.PI * 2 - 0.3);
  assert.ok(travel(2) < 0.5);
});

test("a long pause does not throw it", () => {
  const s = settle({ turn: turnOf([0, 1, 0]), speed: [0, 0, 0] }, REST, 60);
  assert.ok(Math.hypot(...between(s.turn, REST)) <= 1.2);
});

test("a mouse only makes it lean, and the opening turn ends where it began", () => {
  for (const d of [100, 1e5]) assert.ok(Math.hypot(...towards(d, -d, 200)) < 0.31);
  near(opening(0), REST);
  assert.ok(Math.hypot(...between(opening(1), REST)) < 1e-6);
});
