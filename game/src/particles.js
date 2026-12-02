// The marks a race leaves behind: skid lines that fade, puffs of tyre smoke
// when a car drifts, dust kicked up on the grass, sparks off the barrier.
// Particles are pooled once, so a long race never allocates mid-frame.

import { CAR_HALF_LENGTH, CAR_HALF_WIDTH } from './car.js';

const MAX_PARTICLES = 420;
const MAX_MARKS = 260;

/** Create the effect state for one race. */
export function createEffects() {
  return {
    particles: [],
    marks: [],
  };
}

/** A skid mark segment under one rear wheel, fading over seconds. */
function addMark(effects, x, y, angle) {
  effects.marks.push({ x, y, angle, life: 5 });
  if (effects.marks.length > MAX_MARKS) effects.marks.shift();
}

/** Spawn one particle, reusing the oldest slot when the pool is full. */
function spawn(effects, particle) {
  if (effects.particles.length >= MAX_PARTICLES) effects.particles.shift();
  effects.particles.push(particle);
}

/**
 * Read a car's state after its step and leave the matching marks behind it:
 * skid lines and smoke while drifting, dust on the grass, sparks on the wall.
 */
export function emitCarEffects(effects, car, dt) {
  const rearX = car.x - Math.cos(car.angle) * CAR_HALF_LENGTH * 0.8;
  const rearY = car.y - Math.sin(car.angle) * CAR_HALF_LENGTH * 0.8;
  const sideX = -Math.sin(car.angle);
  const sideY = Math.cos(car.angle);

  if (car.drifting && car.speed > 150) {
    for (const side of [-1, 1]) {
      addMark(effects, rearX + sideX * CAR_HALF_WIDTH * side, rearY + sideY * CAR_HALF_WIDTH * side, car.angle);
    }
    if (Math.random() < 0.7) {
      spawn(effects, {
        kind: 'smoke', x: rearX, y: rearY,
        vx: -car.vx * 0.08, vy: -car.vy * 0.08,
        size: 9 + Math.random() * 8, life: 0.9, maxLife: 0.9,
      });
    }
  }
  if (car.offRoad && car.speed > 120 && Math.random() < 0.5) {
    spawn(effects, {
      kind: 'dust', x: rearX, y: rearY,
      vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
      size: 7 + Math.random() * 7, life: 0.7, maxLife: 0.7,
    });
  }
  if (car.scraping && Math.random() < 0.8) {
    spawn(effects, {
      kind: 'spark',
      x: car.x + sideX * CAR_HALF_WIDTH * (Math.random() < 0.5 ? -1 : 1),
      y: car.y + sideY * CAR_HALF_WIDTH * (Math.random() < 0.5 ? -1 : 1),
      vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.5) * 260,
      size: 2 + Math.random() * 2, life: 0.35, maxLife: 0.35,
    });
  }
}

/** Age every particle and mark; dead ones drop out. */
export function stepEffects(effects, dt) {
  for (let i = effects.particles.length - 1; i >= 0; i -= 1) {
    const p = effects.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'smoke' || p.kind === 'dust') p.size += 26 * dt;
    if (p.life <= 0) effects.particles.splice(i, 1);
  }
  for (let i = effects.marks.length - 1; i >= 0; i -= 1) {
    effects.marks[i].life -= dt;
    if (effects.marks[i].life <= 0) effects.marks.splice(i, 1);
  }
}

/** Clear every mark and particle (a fresh race starts on a clean track). */
export function clearEffects(effects) {
  effects.particles.length = 0;
  effects.marks.length = 0;
}
