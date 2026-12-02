// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), effects
// age alongside it, and the renderer paints what is there.
//
// ?seed=N fixes the race. ?shot=start|race|corner|finish (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, CARS, RIVALS, STEP, TRACKS } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import { createRace, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_PAUSED, PHASE_RACING, PHASE_TITLE, startCountdown, stepRace } from './race.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput, readDriving, takeActions, takeClick } from './input.js';
import { createEffects, clearEffects, emitCarEffects, stepEffects } from './particles.js';
import { beep, createAudio, toggleMute, unlockAudio, updateAudio } from './audio.js';
import { createRenderer, drawFrame, resizeRenderer } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const random = createRandom(seed);

const canvas = document.getElementById('game');
const status = document.getElementById('status');

/** A rival's full spec: a base car's physics, its own paint and skill. */
function rivalSpec(rival, index) {
  const base = CARS[index % CARS.length];
  return { ...base, id: rival.id, name: rival.name, color: rival.color, dark: rival.dark, skill: rival.skill };
}

const selection = { carIndex: 0, trackIndex: 0 };
let track = createTrack(TRACKS[selection.trackIndex]);
let race = createRace(track, CARS[selection.carIndex], RIVALS.map(rivalSpec));
const effects = createEffects();
const renderer = createRenderer(canvas);
const audio = createAudio();
resizeRenderer(renderer);
window.addEventListener('resize', () => resizeRenderer(renderer));

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

let bestLap = readBest();

/** Rebuild the race after the player picks another car or track. */
function rebuildRace() {
  track = createTrack(TRACKS[selection.trackIndex]);
  race = createRace(track, CARS[selection.carIndex], RIVALS.map(rivalSpec));
  clearEffects(effects);
}

function runShot(name) {
  const staged = stageShot(name, race, effects);
  let painted = 0;
  function paint() {
    drawFrame(renderer, race, effects, staged.screen, bestLap, selection);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = PHASE_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let lastLight = -1;
  let announcedFinish = false;

  function announce(message) {
    status.textContent = message;
  }

  /** The title screen's clickable rects: car cards, track cards, start button. */
  function hitTitle(click) {
    const layout = renderer.titleLayout;
    if (!layout || !click) return false;
    for (const rect of layout.carRects) {
      if (click.x >= rect.x && click.x <= rect.x + rect.w && click.y >= rect.y && click.y <= rect.y + rect.h) {
        selection.carIndex = rect.index;
        return true;
      }
    }
    for (const rect of layout.trackRects) {
      if (click.x >= rect.x && click.x <= rect.x + rect.w && click.y >= rect.y && click.y <= rect.y + rect.h) {
        if (selection.trackIndex !== rect.index) {
          selection.trackIndex = rect.index;
          rebuildRace();
        }
        return true;
      }
    }
    const s = layout.startRect;
    if (click.x >= s.x && click.x <= s.x + s.w && click.y >= s.y && click.y <= s.y + s.h) {
      startCountdown(race);
      screen = PHASE_COUNTDOWN;
      lastLight = 3;
      announce('Lights out soon. Get ready.');
      return true;
    }
    return false;
  }

  function beginRace() {
    unlockAudio(audio);
    announcedFinish = false;
    startCountdown(race);
    screen = PHASE_COUNTDOWN;
    lastLight = 3;
  }

  function finishRace() {
    screen = PHASE_FINISHED;
    const playerLap = race.player.lastLapTime;
    if (playerLap > 0 && (bestLap === 0 || playerLap < bestLap)) {
      bestLap = playerLap;
      saveBest(bestLap);
    }
    announce(`Race over. You finished P${race.results.findIndex((r) => r.isPlayer) + 1}.`);
  }

  function handleTitle() {
    const click = takeClick(input);
    if (click) hitTitle(click);
    if (input.carPick >= 0) {
      selection.carIndex = input.carPick;
      input.carPick = -1;
    }
    if (input.trackPick) {
      selection.trackIndex = (selection.trackIndex + 1) % TRACKS.length;
      rebuildRace();
      input.trackPick = false;
    }
    const actions = takeActions(input);
    if (actions & ACTION_CONFIRM) beginRace();
    if (actions & ACTION_MUTE) toggleMute(audio);
  }

  function handleActions() {
    const actions = takeActions(input);
    if (actions & ACTION_MUTE) toggleMute(audio);
    if (screen === PHASE_RACING) {
      if (actions & ACTION_PAUSE) {
        screen = PHASE_PAUSED;
        announce('Paused.');
      }
    } else if (screen === PHASE_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = PHASE_RACING;
        announce('Racing.');
      }
    }
    if (actions & ACTION_RESTART && screen !== PHASE_TITLE) {
      rebuildRace();
      beginRace();
    }
    if (screen === PHASE_FINISHED && (actions & ACTION_CONFIRM)) {
      rebuildRace();
      screen = PHASE_TITLE;
    }
    if (screen === PHASE_PAUSED) {
      const click = takeClick(input);
      if (click) screen = PHASE_RACING;
    }
    if (screen === PHASE_FINISHED) {
      const click = takeClick(input);
      if (click) {
        rebuildRace();
        screen = PHASE_TITLE;
      }
    }
  }

  function step() {
    if (screen === PHASE_COUNTDOWN) {
      if (race.light !== lastLight) {
        beep(audio, race.light === 0);
        lastLight = race.light;
      }
      stepRace(race, { throttle: 0, brake: 0, steer: 0 });
      if (race.phase === PHASE_RACING) {
        screen = PHASE_RACING;
        announce('Go!');
      }
      return;
    }
    if (screen !== PHASE_RACING) return;
    const control = readDriving(input);
    stepRace(race, control);
    for (const car of race.cars) emitCarEffects(effects, car, STEP);
    stepEffects(effects, STEP);
    updateAudio(audio, race.player.speed, race.player.spec.topSpeed, race.player.drifting);
    if (race.phase === PHASE_FINISHED && !announcedFinish) {
      announcedFinish = true;
      finishRace();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (screen === PHASE_TITLE) handleTitle();
    else handleActions();
    while (accumulator >= STEP && (screen === PHASE_COUNTDOWN || screen === PHASE_RACING)) {
      step();
      accumulator -= STEP;
    }
    if (screen !== PHASE_COUNTDOWN && screen !== PHASE_RACING) accumulator = 0;
    drawFrame(renderer, race, effects, screen, bestLap, selection);
  }

  // Leaving the tab pauses a running race rather than letting rivals pull away unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === PHASE_RACING) {
      screen = PHASE_PAUSED;
      announce('Paused.');
    }
  });

  // First gesture unlocks sound; the title screen explains the rest.
  window.addEventListener('pointerdown', () => unlockAudio(audio), { once: true });
  window.addEventListener('keydown', () => unlockAudio(audio), { once: true });

  announce('Ember Circuit. Pick a car and a track, then start the race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
