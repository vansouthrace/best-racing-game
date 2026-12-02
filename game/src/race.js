// The race itself: the grid, the countdown lights, laps, gates, positions
// and the clock. It owns no drawing and no input — it just advances the cars
// and says what happened.
//
// A lap counts only after the car passes every gate in order, so cutting
// across the infield or reversing over the line cannot fake a lap.

import { FIELD_SIZE, GATES, RACE_LAPS, STEP } from './config.js';
import { createCar, placeOnGrid, stepCar } from './car.js';
import { driveAI } from './ai.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_PAUSED = 'paused';
export const PHASE_FINISHED = 'finished';

/** Countdown light timings, in seconds from the green light backwards. */
const LIGHTS = [3, 2, 1];

/** Build a fresh race on `track` with the player's car spec and rival specs. */
export function createRace(track, playerSpec, rivalSpecs) {
  const cars = [];
  const player = createCar(playerSpec, 0, 0, 0);
  cars.push(player);
  for (const spec of rivalSpecs) cars.push(createCar(spec, 0, 0, 0));
  const race = {
    track,
    cars,
    player,
    phase: PHASE_TITLE,
    countdown: 0,
    light: 0,
    time: 0,
    lapTimes: [],
    results: null,
    message: '',
  };
  resetGrid(race);
  return race;
}

/** Put every car back on the grid and clear the clocks. */
export function resetGrid(race) {
  for (let i = 0; i < race.cars.length; i += 1) {
    const car = race.cars[i];
    placeOnGrid(car, race.track, i);
    car.lap = 1;
    car.progress = 0;
    car.gate = 0;
    car.finished = false;
    car.finishTime = 0;
    car.lastLapTime = 0;
    car.lapStart = 0;
  }
  race.time = 0;
  race.lapTimes = [];
  race.results = null;
  race.message = '';
}

/** Start the countdown lights. */
export function startCountdown(race) {
  resetGrid(race);
  race.phase = PHASE_COUNTDOWN;
  race.countdown = LIGHTS[0];
  race.light = 3;
}

/** Advance the race one fixed step. `playerControl` drives the player's car. */
export function stepRace(race, playerControl, dt = STEP) {
  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown -= dt;
    race.light = Math.max(0, Math.ceil(race.countdown));
    if (race.countdown <= 0) {
      race.phase = PHASE_RACING;
      race.time = 0;
      for (const car of race.cars) car.lapStart = 0;
    }
    return;
  }
  if (race.phase !== PHASE_RACING) return;

  race.time += dt;
  const order = raceOrder(race);
  for (let i = 0; i < race.cars.length; i += 1) {
    const car = race.cars[i];
    if (car.finished) continue;
    const control = car === race.player ? playerControl : driveAI(car, race.track, order.indexOf(car) + 1, dt);
    const prevProgress = car.progress;
    stepCar(car, control, race.track, dt);
    checkGatesAndLap(race, car, prevProgress);
  }

  // Did everyone finish? Then the results are in.
  if (race.cars.every((car) => car.finished)) {
    race.phase = PHASE_FINISHED;
    race.results = raceOrder(race).map((car, i) => ({
      place: i + 1,
      name: car === race.player ? 'YOU' : car.spec.name,
      color: car.spec.color,
      time: car.finishTime,
      isPlayer: car === race.player,
    }));
  }
}

/** A car's race standing, best first: more laps, then more progress. */
export function raceOrder(race) {
  return [...race.cars].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.lap !== b.lap) return b.lap - a.lap;
    return b.progress - a.progress;
  });
}

/** The player's position right now, 1..FIELD_SIZE. */
export function playerPosition(race) {
  return raceOrder(race).indexOf(race.player) + 1;
}

/** Gates, then the line: a lap counts only when the gates were passed in order. */
function checkGatesAndLap(race, car, prevProgress) {
  // Gates are fractions of the lap; passing one arms the next.
  const nextGate = GATES[car.gate];
  if (nextGate !== undefined && prevProgress < nextGate && car.progress >= nextGate) {
    car.gate += 1;
  }
  // The line: progress wrapped from near 1 back to near 0.
  if (prevProgress > 0.85 && car.progress < 0.15 && car.gate >= GATES.length) {
    const lapTime = race.time - car.lapStart;
    car.lapStart = race.time;
    car.gate = 0;
    if (car.lap >= RACE_LAPS) {
      car.finished = true;
      car.finishTime = race.time;
    } else {
      car.lap += 1;
      if (car === race.player) {
        car.lastLapTime = lapTime;
        race.lapTimes.push(lapTime);
      }
    }
  }
  // Fell behind the line again (spun off backwards): un-arm the gates.
  if (prevProgress < 0.15 && car.progress > 0.85) car.gate = 0;
}

/** Format seconds as M:SS.mmm for the HUD and the results table. */
export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.---';
  const totalMs = Math.round(seconds * 1000);
  const m = Math.floor(totalMs / 60000);
  const s = (totalMs % 60000) / 1000;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}
