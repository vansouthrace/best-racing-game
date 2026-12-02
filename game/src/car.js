// One car: position, heading and a velocity vector. Steering turns the car;
// grip pulls the velocity back toward the heading, and what grip cannot pull
// back is drift — visible as smoke and skid marks, audible as a screech.
//
// Units: world pixels, seconds. Speeds are px/s; the HUD shows km/h.

import { BARRIER_PAD, ROAD_HALF, STEP } from './config.js';

/** Half the car's length and width, for drawing and for barrier contact. */
export const CAR_HALF_LENGTH = 19;
export const CAR_HALF_WIDTH = 10;

/** How far off the road a car may go before the barrier pushes it back. */
const OFF_ROAD_LIMIT = ROAD_HALF + BARRIER_PAD;

/** Grass drag: a car on the grass loses speed fast and tops out low. */
const GRASS_DRAG = 1.9;
const GRASS_TOP = 210;

/** Create a car at a grid slot. `spec` is one of CARS or RIVALS. */
export function createCar(spec, x, y, angle) {
  return {
    spec,
    x,
    y,
    angle,
    vx: 0,
    vy: 0,
    steer: 0,
    speed: 0,
    offRoad: false,
    drifting: false,
    scraping: false,
    lap: 0,
    progress: 0,
    gate: 0,
    trackIndex: 0,
    finished: false,
    finishTime: 0,
    lastLapTime: 0,
    lapStart: 0,
  };
}

/** Place a car on the grid behind the start line, staggered two by two. */
export function placeOnGrid(car, track, slot) {
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const back = 70 + row * 55;
  const side = col === 0 ? -26 : 26;
  const start = track.samples[track.startIndex];
  const perSample = track.total / track.samples.length;
  const backSamples = Math.round(back / perSample);
  const behind = track.samples[(track.startIndex - backSamples + track.samples.length * 2) % track.samples.length];
  const nx = -Math.sin(start.angle);
  const ny = Math.cos(start.angle);
  car.x = behind.x + nx * side;
  car.y = behind.y + ny * side;
  car.angle = start.angle;
  car.vx = 0;
  car.vy = 0;
  car.speed = 0;
  car.trackIndex = (track.startIndex - backSamples + track.samples.length * 2) % track.samples.length;
}

/**
 * Advance one car one fixed step.
 * `control` is { throttle 0..1, brake 0..1, steer -1..1 }.
 * Returns nothing; the car is mutated, and its drifting/scraping flags say
 * what the renderer and the sound should show for this step.
 */
export function stepCar(car, control, track, dt = STEP) {
  const spec = car.spec;
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const rightX = -forwardY;
  const rightY = forwardX;

  // Split the velocity into forward and sideways parts.
  let forwardSpeed = car.vx * forwardX + car.vy * forwardY;
  let lateralSpeed = car.vx * rightX + car.vy * rightY;

  // Engine and brakes work along the heading.
  if (control.throttle > 0) forwardSpeed += spec.accel * control.throttle * dt;
  if (control.brake > 0) {
    if (forwardSpeed > 5) forwardSpeed -= spec.brake * control.brake * dt;
    else forwardSpeed -= spec.accel * 0.55 * control.brake * dt; // reverse
  }
  // Rolling drag, and a hard cap at the car's top speed.
  forwardSpeed -= forwardSpeed * 0.28 * dt;
  if (forwardSpeed > spec.topSpeed) forwardSpeed = spec.topSpeed;
  if (forwardSpeed < -140) forwardSpeed = -140;

  // Steering: the car turns faster at speed, but never on the spot.
  const steerAuthority = Math.min(1, Math.abs(forwardSpeed) / 130);
  const turnRate = control.steer * spec.grip * 0.62 * steerAuthority * (forwardSpeed >= 0 ? 1 : -1);
  car.angle += turnRate * dt;

  // Grip eats the sideways velocity; a loose car keeps more of it: drift.
  const gripRate = 6.5 + spec.grip * 1.6;
  lateralSpeed *= Math.exp(-gripRate * dt);
  car.drifting = Math.abs(lateralSpeed) > 95 && Math.abs(forwardSpeed) > 180;

  // Rebuild the velocity from its two parts, after the heading changed.
  const newForwardX = Math.cos(car.angle);
  const newForwardY = Math.sin(car.angle);
  const newRightX = -newForwardY;
  const newRightY = newForwardX;
  car.vx = newForwardX * forwardSpeed + newRightX * lateralSpeed;
  car.vy = newForwardY * forwardSpeed + newRightY * lateralSpeed;

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Where is the car relative to the road?
  const loc = track.locate(car.x, car.y, car.trackIndex);
  car.trackIndex = loc.index;
  car.progress = loc.progress;
  car.offRoad = Math.abs(loc.lateral) > ROAD_HALF;
  if (car.offRoad) {
    // Grass: heavy drag and a low top speed, so cutting a corner never pays.
    const drag = Math.exp(-GRASS_DRAG * dt);
    car.vx *= drag;
    car.vy *= drag;
    const s = Math.hypot(car.vx, car.vy);
    if (s > GRASS_TOP) {
      car.vx *= GRASS_TOP / s;
      car.vy *= GRASS_TOP / s;
    }
  }
  // The barrier: push the car back inside, kill the outward speed, spark.
  if (Math.abs(loc.lateral) > OFF_ROAD_LIMIT) {
    const over = Math.abs(loc.lateral) - OFF_ROAD_LIMIT;
    const sign = loc.lateral > 0 ? 1 : -1;
    const nx = -Math.sin(loc.angle) * sign;
    const ny = Math.cos(loc.angle) * sign;
    car.x -= nx * over;
    car.y -= ny * over;
    const outward = car.vx * nx + car.vy * ny;
    if (outward > 0) {
      car.vx -= nx * outward * 1.4;
      car.vy -= ny * outward * 1.4;
    }
    car.scraping = true;
  } else {
    car.scraping = false;
  }

  car.speed = Math.hypot(car.vx, car.vy);
  car.steer = control.steer;
}
