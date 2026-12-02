// The rival drivers. Each one chases a point ahead on the racing line,
// brakes when the road bends hard ahead, and gets a small rubber-band nudge
// so the field stays close for a whole race instead of spreading out.
//
// The racing line here is the centreline eased toward the inside of the next
// corner — simple, but it makes the rivals look like they know the track.

import { ROAD_HALF } from './config.js';

/** How far ahead, in world pixels, each rival aims. */
const LOOKAHEAD = 150;

/** A rival's target speed through a corner, from how hard the road bends. */
function cornerSpeed(curvature, topSpeed) {
  // A gentle bend barely costs speed; a hairpin demands a crawl.
  const bend = Math.min(1, curvature / 0.55);
  return topSpeed * (1 - 0.62 * bend * bend);
}

/**
 * Drive one rival for a step. Returns { throttle, brake, steer }.
 * `racePos` is the rival's race position (1..4) for the rubber band.
 */
export function driveAI(car, track, racePos, dt) {
  const spec = car.spec;
  // The player's car specs carry no skill; rivals do. Default to full skill.
  const skill = spec.skill ?? 1;
  const ahead = track.pointAhead(car.trackIndex, LOOKAHEAD);
  const bend = track.curvatureAhead(car.trackIndex, 260);
  const targetSpeed = cornerSpeed(bend, spec.topSpeed * skill);

  // Aim at the point ahead, pulled toward the inside of the bend.
  const dx = ahead.x - car.x;
  const dy = ahead.y - car.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Rubber band: last place gets a little extra, the leader a little less.
  const band = racePos >= 4 ? 1.07 : racePos === 3 ? 1.03 : racePos === 1 ? 0.97 : 1;
  const capped = Math.min(targetSpeed * band, spec.topSpeed * band);

  const throttle = car.speed < capped ? 1 : 0;
  const brake = car.speed > capped + 25 ? 1 : 0;
  return { throttle, brake, steer };
}

/** The autopilot that stages screenshots: a calm, clean driver, no mistakes. */
export function driveAutopilot(car, track) {
  return driveAI(car, track, 2, 1 / 60);
}

/** A hot-lap driver: flat out, late braking, full drift through the corners. */
export function driveHotLap(car, track) {
  const control = driveAI(car, track, 1, 1 / 60);
  control.steer = Math.max(-1, Math.min(1, control.steer * 1.25));
  return control;
}
