// Ember Circuit — every tuning number, car and track in one place.
// The world is a fixed 1280x720 logical view; the camera pans over a bigger
// track, so no rule below depends on the window size.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** A race is 3 laps, 4 cars on the grid. */
export const RACE_LAPS = 3;
export const FIELD_SIZE = 4;

/** Half the road width in world pixels; the barrier sits a little beyond it. */
export const ROAD_HALF = 56;
export const BARRIER_PAD = 30;

/** How far ahead of the car the camera looks, in world pixels. */
export const CAMERA_LOOKAHEAD = 120;

/** Speeds are world pixels per second; displayed km/h is speed * KMH_PER_PX. */
export const KMH_PER_PX = 0.45;

/** Checkpoints around a lap, as fractions of the centreline, that a lap must pass in order. */
export const GATES = [0.25, 0.5, 0.75];

/** The three cars the player can pick. Same field, different feel. */
export const CARS = [
  {
    id: 'comet',
    name: 'Comet GT',
    color: '#35c5ff',
    dark: '#0e6ea8',
    topSpeed: 565,
    accel: 330,
    brake: 620,
    grip: 3.4,
    drift: 0.55,
    blurb: 'Balanced all-rounder.',
  },
  {
    id: 'ember',
    name: 'Ember S',
    color: '#ff7a2f',
    dark: '#a83f08',
    topSpeed: 520,
    accel: 395,
    brake: 680,
    grip: 4.1,
    drift: 0.35,
    blurb: 'Grips hard. Fastest launch.',
  },
  {
    id: 'dune',
    name: 'Dune Runner',
    color: '#a8e10c',
    dark: '#5d8005',
    topSpeed: 600,
    accel: 275,
    brake: 560,
    grip: 2.7,
    drift: 0.85,
    blurb: 'Fastest straight. Slides.',
  },
];

/** Rival cars: same physics, different paint and a touch of personality. */
export const RIVALS = [
  { id: 'violet', name: 'Vex', color: '#b678ff', dark: '#6a34b8', skill: 0.97 },
  { id: 'rose', name: 'Roxy', color: '#ff5d8f', dark: '#a82a54', skill: 0.93 },
  { id: 'gold', name: 'Gus', color: '#ffd23f', dark: '#a87e08', skill: 0.9 },
];

/**
 * Two original tracks. Each is a closed loop of control points the centreline
 * spline runs through; the first point is the start/finish straight.
 */
export const TRACKS = [
  {
    id: 'ember-ring',
    name: 'Ember Ring',
    blurb: 'Fast sweepers, one hard hairpin. Brake early, fly out.',
    points: [
      [300, 820], [480, 430], [950, 300], [1450, 320], [1850, 430],
      [2060, 700], [2000, 1050], [1700, 1310], [1200, 1360], [700, 1310], [350, 1110],
    ],
  },
  {
    id: 'harbor-loop',
    name: 'Harbor Loop',
    blurb: 'Tight and twisty. Rewards the patient braker.',
    points: [
      [420, 900], [460, 500], [820, 350], [1230, 380], [1520, 560],
      [1760, 460], [2020, 660], [1960, 1010], [1610, 1160], [1410, 1360],
      [1000, 1260], [660, 1360], [390, 1160],
    ],
  },
];

export const PALETTE = {
  grass: '#2f6b33',
  grassDark: '#27592b',
  grassLight: '#3a7d3c',
  road: '#3c3f46',
  roadEdge: '#e8e8e8',
  curbA: '#d8443c',
  curbB: '#f2f2f2',
  centreDash: '#f5c542',
  runOff: '#7a5a34',
  startLine: '#f2f2f2',
  panel: 'rgba(12, 16, 24, 0.78)',
  panelEdge: 'rgba(255, 255, 255, 0.14)',
  text: '#f2f4f6',
  muted: '#9aa3ad',
  accent: '#ffb02e',
  sky: '#10141c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'ember-circuit.best-lap';
