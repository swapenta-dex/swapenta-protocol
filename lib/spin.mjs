// How the home page's pentagon turns under a finger. Plain numbers, so it can be tested without a screen.
// A turn is a quaternion [x, y, z, w]. Screen distances have y downwards. A speed is a vector in radians a second.

export const multiply = ([a, b, c, d], [e, f, g, h]) => [d * e + a * h + b * g - c * f, d * f - a * g + b * h + c * e, d * g + a * f - b * e + c * h, d * h - a * e - b * f - c * g];
const unit = (q) => { const l = Math.hypot(...q); return q.map((v) => v / l); };
/** The turn made by a rotation vector: its direction is the axis and its length the angle. */
export function turnOf([x, y, z]) {
  const a = Math.hypot(x, y, z), k = a < 1e-9 ? 0.5 : Math.sin(a / 2) / a;
  return [x * k, y * k, z * k, Math.cos(a / 2)];
}
/** The shortest rotation vector from one turn to another. */
export function between(from, to) {
  let [x, y, z, w] = multiply(to, [-from[0], -from[1], -from[2], from[3]]);
  if (w < 0) [x, y, z, w] = [-x, -y, -z, -w];
  const s = Math.hypot(x, y, z), k = s < 1e-9 ? 2 : (2 * Math.atan2(s, w)) / s;
  return [x * k, y * k, z * k];
}

/** How it stands when nobody touches it: turned a little to one side. */
export const REST = turnOf([0, -0.2, 0]);

const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/**
 * A finger that moved by (dx, dy) at (x, y) from the middle, as a rotation vector. `reach` is half the pentagon's width.
 * Sideways turns it around, up and down tips it over, and a circle along its edge turns it like a wheel.
 */
export function grip(dx, dy, x, y, reach) {
  const r = Math.hypot(x, y) || 1, edge = smooth(0.5, 0.95, r / reach);
  const along = (x * dy - y * dx) / r; // the part of the movement that goes round the middle, clockwise
  const [tx, ty] = [(-y / r) * along * edge, (x / r) * along * edge];
  return [(dy - ty) / reach, (dx - tx) / reach, (-along * edge) / reach].map((v) => v * 1.15);
}

const PULL = 10, DRAG = 5.2, FASTEST = 16;
/**
 * One step after the finger has left. It keeps its speed, slows down and settles at `to`, by more than one full turn after a
 * strong flick. `still` is true once there is nothing left to draw.
 */
export function settle(s, to, seconds) {
  let left = Math.min(seconds, 0.1); // after a pause in the background, continue instead of jumping
  const fast = Math.hypot(...s.speed);
  if (fast > FASTEST) s.speed = s.speed.map((v) => (v * FASTEST) / fast);
  while (left > 0) {
    const dt = Math.min(left, 1 / 120), off = between(s.turn, to);
    // While it still spins fast the pull home is weak, so it can finish its turns.
    const pull = PULL * (1 - 0.85 * smooth(3, 7, Math.hypot(...s.speed))), drag = DRAG * (1 - 0.72 * smooth(3, 7, Math.hypot(...s.speed)));
    s.speed = s.speed.map((v, i) => v + (off[i] * pull - v * drag) * dt);
    s.turn = unit(multiply(turnOf(s.speed.map((v) => v * dt)), s.turn));
    left -= dt;
  }
  s.still = Math.hypot(...between(s.turn, to)) < 1e-3 && Math.hypot(...s.speed) < 4e-3;
  if (s.still) Object.assign(s, { turn: [...to], speed: [0, 0, 0] });
  return s;
}

/** Moves a turn by a rotation vector, seen from the screen. */
export const turned = (q, by) => unit(multiply(turnOf(by), q));

/** Where a mouse over the page makes it look: about 15 degrees at most. */
export function towards(dx, dy, reach) {
  const soft = (v) => Math.sin((Math.max(-1, Math.min(1, v)) * Math.PI) / 2);
  return [soft(dy / reach) * 0.16, soft(dx / reach) * 0.26, 0];
}

/** One full, slow turn when the page opens. `part` goes from 0 to 1. */
export const opening = (part) => turned(REST, [0, Math.PI * 2 * smooth(0, 1, part), 0]);
