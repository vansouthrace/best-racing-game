// The track: a closed Catmull-Rom spline through the control points, sampled
// into a dense centreline. Everything else — road edges, lap progress, the
// racing line, the minimap — reads off these samples.

import { ROAD_HALF } from './config.js';

/** Samples per spline segment: enough that the road reads smooth at any zoom. */
const SAMPLES_PER_SEGMENT = 24;

/** One Catmull-Rom point between p1 and p2, eased by p0 and p3. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/**
 * Build a track from its definition. Returns the sampled centreline (each
 * sample: x, y, heading, cumulative distance), the total length, and helpers
 * to find where a car is along it.
 */
export function createTrack(def) {
  const pts = def.points;
  const count = pts.length;
  const samples = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = pts[(i - 1 + count) % count];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % count];
    const p3 = pts[(i + 2) % count];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT);
      samples.push({ x, y, angle: 0, dist: 0 });
    }
  }
  // Heading and cumulative distance along the loop.
  let length = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    a.dist = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  const total = length;

  /** The index of the sample nearest to (x, y), searching from `hint` first. */
  function nearestIndex(x, y, hint) {
    // A local search around the last known spot is fast and exact while the
    // car moves forward; fall back to a full scan if the hint is stale.
    const window = 40;
    let best = -1;
    let bestD = Infinity;
    const start = hint >= 0 ? hint : 0;
    const span = hint >= 0 ? window * 2 : samples.length;
    for (let k = 0; k < span; k += 1) {
      const i = hint >= 0 ? (start - window + k + samples.length) % samples.length : k;
      const s = samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (hint >= 0 && bestD > ROAD_HALF * ROAD_HALF * 9) {
      // The car is far from its hint (a reset, a teleport): rescan everything.
      bestD = Infinity;
      for (let i = 0; i < samples.length; i += 1) {
        const s = samples[i];
        const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    }
    return best;
  }

  /** Progress along the lap, 0..1, plus the sideways offset from the centreline. */
  function locate(x, y, hint) {
    const index = nearestIndex(x, y, hint);
    const s = samples[index];
    const dx = x - s.x;
    const dy = y - s.y;
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    return {
      index,
      progress: s.dist / total,
      lateral: dx * nx + dy * ny,
      distance: Math.sqrt(dx * dx + dy * dy),
      angle: s.angle,
    };
  }

  /** The centreline point `ahead` metres (world pixels) past sample `index`. */
  function pointAhead(index, ahead) {
    const step = Math.max(1, Math.round((ahead / total) * samples.length));
    return samples[(index + step) % samples.length];
  }

  /** How sharply the road bends `ahead` pixels past `index` (radians per sample). */
  function curvatureAhead(index, ahead) {
    const a = samples[index].angle;
    const b = pointAhead(index, ahead).angle;
    let diff = b - a;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff);
  }

  /** The start/finish sample: the first control point's nearest sample. */
  const startIndex = nearestIndex(def.points[0][0], def.points[0][1], -1);

  return {
    def,
    samples,
    total,
    startIndex,
    locate,
    pointAhead,
    curvatureAhead,
  };
}
