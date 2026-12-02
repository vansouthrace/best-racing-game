// The screenshot scenes behind ?shot=start|race|corner|finish. Each one plays
// the real rules forward from a fresh race for a fixed number of steps, with
// the autopilot driving the player's car, so the frame is what a short game
// really looks like — and the same seed always gives the same frame.
//
// start:  the grid under the countdown lights.
// race:   mid-pack, lap 1, after 18 seconds of racing.
// corner: the player drifting through the hairpin, smoke and skid marks out.
// finish: the full 3 laps raced out, results table on screen.

import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING, startCountdown, stepRace } from './race.js';
import { driveAutopilot, driveHotLap } from './ai.js';
import { emitCarEffects, stepEffects } from './particles.js';
import { STEP } from './config.js';

const RACE_SECONDS = 18;
const FINISH_LIMIT_SECONDS = 600;

/** Advance `race` one step with the given driver for the player's car. */
function stepWithDriver(race, driver) {
  stepRace(race, driver(race.player, race.track));
}

/**
 * Set `race` to the named scene and return the screen to draw over it.
 * `effects` gets the skid marks and smoke the staged drive left behind.
 */
export function stageShot(name, race, effects) {
  if (name === 'race' || name === 'corner' || name === 'finish') {
    startCountdown(race);
    // Run the countdown out, then race with the autopilot at the wheel.
    while (race.phase === PHASE_COUNTDOWN) stepRace(race, { throttle: 0, brake: 0, steer: 0 });
    const driver = name === 'corner' ? driveHotLap : driveAutopilot;
    const limit = name === 'finish' ? FINISH_LIMIT_SECONDS : RACE_SECONDS;
    const steps = Math.round(limit / STEP);
    for (let i = 0; i < steps; i += 1) {
      if (race.phase === PHASE_FINISHED) break;
      stepWithDriver(race, driver);
      for (const car of race.cars) emitCarEffects(effects, car, STEP);
      stepEffects(effects, STEP);
    }
    if (name === 'corner') {
      // A few more hard-steer steps through the bend, so the smoke is thick.
      for (let i = 0; i < Math.round(1.2 / STEP); i += 1) {
        stepWithDriver(race, driveHotLap);
        for (const car of race.cars) emitCarEffects(effects, car, STEP);
        stepEffects(effects, STEP);
      }
    }
    return { screen: race.phase, best: 0 };
  }
  // start: the grid, lights on, nobody moving yet.
  startCountdown(race);
  return { screen: PHASE_COUNTDOWN, best: 0 };
}
