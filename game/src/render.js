// Everything the player sees: the track, the cars, the smoke and skid marks,
// the HUD (lap, speed, position, minimap), the countdown lights, and the
// title and results screens. Drawing is the only job here — no rules, no input.
//
// The world is drawn through a camera that follows the player's car; the HUD
// and the screens are drawn in screen space on top of it.

import { CARS, FONT, KMH_PER_PX, PALETTE, RACE_LAPS, ROAD_HALF, TRACKS, VIEW } from './config.js';
import { CAR_HALF_LENGTH, CAR_HALF_WIDTH } from './car.js';
import { formatTime, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_PAUSED, PHASE_RACING, PHASE_TITLE, playerPosition } from './race.js';

/** The camera's zoom at standstill, and how much it pulls back at top speed. */
const ZOOM_BASE = 1.28;
const ZOOM_SPEED_PULL = 0.18;

/** Create a renderer for a canvas. Trees are scattered once, deterministically. */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const trees = [];
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (let i = 0; i < 160; i += 1) {
    trees.push({ x: rand() * 2400 - 100, y: rand() * 1700 - 100, r: 12 + rand() * 14 });
  }
  return { canvas, ctx, trees, titleLayout: null };
}

/** Fit the fixed logical view to the window, keeping the aspect ratio. */
export function resizeRenderer(renderer) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  renderer.canvas.width = VIEW.width * dpr;
  renderer.canvas.height = VIEW.height * dpr;
  renderer.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/** Draw one frame: the world, then the HUD, then the screen over it. */
export function drawFrame(renderer, race, effects, screen, bestLap, selection) {
  const { ctx } = renderer;
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  const player = race.player;
  const zoom = ZOOM_BASE - Math.min(ZOOM_SPEED_PULL, (player.speed / player.spec.topSpeed) * ZOOM_SPEED_PULL);
  const lookX = player.x + Math.cos(player.angle) * 90;
  const lookY = player.y + Math.sin(player.angle) * 90;
  const camX = lookX - VIEW.width / 2 / zoom;
  const camY = lookY - VIEW.height / 2 / zoom;

  ctx.save();
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);
  drawGround(renderer, camX, camY, VIEW.width / zoom, VIEW.height / zoom);
  drawTrack(renderer, race.track);
  drawMarks(renderer, effects);
  drawParticles(renderer, effects);
  for (const car of race.cars) drawCar(renderer, car);
  ctx.restore();

  drawHud(renderer, race, bestLap);
  if (screen === PHASE_TITLE) drawTitle(renderer, selection);
  else if (screen === PHASE_COUNTDOWN) drawCountdown(renderer, race);
  else if (screen === PHASE_PAUSED) drawPaused(renderer);
  else if (screen === PHASE_FINISHED) drawResults(renderer, race);
  else if (screen === PHASE_RACING) drawRaceBanner(renderer, race);
}

/** Grass, mown in a checker of big squares so the infield reads as a field. */
function drawGround(renderer, x, y, w, h) {
  const { ctx } = renderer;
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(x - 40, y - 40, w + 80, h + 80);
  const cell = 220;
  ctx.fillStyle = PALETTE.grassDark;
  const x0 = Math.floor((x - 40) / cell) * cell;
  const y0 = Math.floor((y - 40) / cell) * cell;
  for (let gx = x0; gx < x + w + 40; gx += cell) {
    for (let gy = y0; gy < y + h + 40; gy += cell) {
      if (((gx / cell) + (gy / cell)) % 2 === 0) ctx.fillRect(gx, gy, cell, cell);
    }
  }
  // Trees, only the ones near the camera.
  for (const tree of renderer.trees) {
    if (tree.x < x - 60 || tree.x > x + w + 60 || tree.y < y - 60 || tree.y > y + h + 60) continue;
    ctx.fillStyle = '#1d4d22';
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f7a35';
    ctx.beginPath();
    ctx.arc(tree.x - tree.r * 0.2, tree.y - tree.r * 0.2, tree.r * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The road: asphalt, white edges, a dashed centre line, red-white curbs on the bends. */
function drawTrack(renderer, track) {
  const { ctx } = renderer;
  const pts = track.samples;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  };
  // Curbs: a wider red-white dashed stroke underneath the asphalt.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = PALETTE.curbA;
  ctx.lineWidth = ROAD_HALF * 2 + 12;
  ctx.setLineDash([46, 46]);
  path();
  ctx.stroke();
  ctx.strokeStyle = PALETTE.curbB;
  ctx.setLineDash([46, 46]);
  ctx.lineDashOffset = 46;
  path();
  ctx.stroke();
  ctx.setLineDash([]);
  // Asphalt.
  ctx.strokeStyle = PALETTE.road;
  ctx.lineWidth = ROAD_HALF * 2;
  path();
  ctx.stroke();
  // White edges.
  ctx.strokeStyle = PALETTE.roadEdge;
  ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= pts.length; i += 1) {
      const s = pts[i % pts.length];
      const nx = -Math.sin(s.angle) * ROAD_HALF * side;
      const ny = Math.cos(s.angle) * ROAD_HALF * side;
      if (i === 0) ctx.moveTo(s.x + nx, s.y + ny);
      else ctx.lineTo(s.x + nx, s.y + ny);
    }
    ctx.closePath();
    ctx.stroke();
  }
  // Dashed centre line.
  ctx.strokeStyle = PALETTE.centreDash;
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 30]);
  path();
  ctx.stroke();
  ctx.setLineDash([]);
  drawStartLine(renderer, track);
}

/** The checkered start/finish line across the road at the first control point. */
function drawStartLine(renderer, track) {
  const { ctx } = renderer;
  const s = track.samples[track.startIndex];
  const cols = 8;
  const rows = 2;
  const cellW = (ROAD_HALF * 2) / cols;
  const cellH = 14;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle);
  for (let c = 0; c < cols; c += 1) {
    for (let r = 0; r < rows; r += 1) {
      ctx.fillStyle = (c + r) % 2 === 0 ? '#111111' : '#f2f2f2';
      ctx.fillRect(-ROAD_HALF + c * cellW, -cellH + r * cellH, cellW, cellH);
    }
  }
  ctx.restore();
}

/** Skid marks: short dark dashes under the rear wheels, fading with life. */
function drawMarks(renderer, effects) {
  const { ctx } = renderer;
  ctx.save();
  ctx.strokeStyle = '#141414';
  ctx.lineCap = 'round';
  for (const mark of effects.marks) {
    ctx.globalAlpha = Math.min(0.55, mark.life / 5) * 0.8;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(mark.x - Math.cos(mark.angle) * 9, mark.y - Math.sin(mark.angle) * 9);
    ctx.lineTo(mark.x + Math.cos(mark.angle) * 9, mark.y + Math.sin(mark.angle) * 9);
    ctx.stroke();
  }
  ctx.restore();
}

/** Smoke, dust and sparks, each fading with its remaining life. */
function drawParticles(renderer, effects) {
  const { ctx } = renderer;
  for (const p of effects.particles) {
    const ratio = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'smoke') {
      ctx.globalAlpha = ratio * 0.4;
      ctx.fillStyle = '#d8d8d8';
    } else if (p.kind === 'dust') {
      ctx.globalAlpha = ratio * 0.55;
      ctx.fillStyle = '#c9a86a';
    } else {
      ctx.globalAlpha = ratio;
      ctx.fillStyle = '#ffd23f';
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (p.kind === 'spark' ? ratio : 1), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** One car: shadow, body, nose, cockpit, wing and a stripe in its colours. */
function drawCar(renderer, car) {
  const { ctx } = renderer;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 4, CAR_HALF_LENGTH + 3, CAR_HALF_WIDTH + 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body.
  ctx.fillStyle = car.spec.color;
  roundRect(ctx, -CAR_HALF_LENGTH, -CAR_HALF_WIDTH, CAR_HALF_LENGTH * 2, CAR_HALF_WIDTH * 2, 6);
  ctx.fill();
  // Nose stripe and cockpit.
  ctx.fillStyle = car.spec.dark;
  ctx.fillRect(6, -CAR_HALF_WIDTH + 2, CAR_HALF_LENGTH - 8, 3);
  ctx.fillRect(6, CAR_HALF_WIDTH - 5, CAR_HALF_LENGTH - 8, 3);
  ctx.fillStyle = '#10151d';
  roundRect(ctx, -4, -6, 12, 12, 3);
  ctx.fill();
  // Rear wing.
  ctx.fillStyle = car.spec.dark;
  ctx.fillRect(-CAR_HALF_LENGTH - 2, -CAR_HALF_WIDTH - 2, 5, CAR_HALF_WIDTH * 2 + 4);
  // Headlights.
  ctx.fillStyle = '#fff8c9';
  ctx.fillRect(CAR_HALF_LENGTH - 2, -CAR_HALF_WIDTH + 2, 2, 3);
  ctx.fillRect(CAR_HALF_LENGTH - 2, CAR_HALF_WIDTH - 5, 2, 3);
  ctx.restore();
}

/** A rounded rectangle path, for car bodies and panels. */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A translucent panel behind HUD text, so it stays readable over the track. */
function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

/** The HUD: lap, position, speed, time, best lap and the minimap. */
function drawHud(renderer, race, bestLap) {
  const { ctx } = renderer;
  const player = race.player;
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap and position.
  panel(ctx, 16, 14, 250, 86);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 30px ${FONT}`;
  ctx.textAlign = 'left';
  const lapText = race.phase === PHASE_TITLE ? 'LAP -/3' : `LAP ${Math.min(player.lap, RACE_LAPS)}/${RACE_LAPS}`;
  ctx.fillText(lapText, 30, 50);
  const pos = playerPosition(race);
  ctx.fillStyle = pos === 1 ? PALETTE.accent : PALETTE.text;
  ctx.font = `700 22px ${FONT}`;
  ctx.fillText(`P${pos} / ${race.cars.length}`, 30, 82);
  // Top-right: race time and best lap.
  panel(ctx, VIEW.width - 266, 14, 250, 86);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 24px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(formatTime(race.time), VIEW.width - 30, 48);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `400 16px ${FONT}`;
  ctx.fillText(`BEST ${bestLap > 0 ? formatTime(bestLap) : '--:--.---'}`, VIEW.width - 30, 76);
  // Bottom-right: the speed readout, big enough to read at a glance.
  const kmh = Math.round(Math.abs(player.speed) * KMH_PER_PX);
  panel(ctx, VIEW.width - 226, VIEW.height - 96, 210, 80);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 44px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), VIEW.width - 66, VIEW.height - 38);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `700 16px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('km/h', VIEW.width - 58, VIEW.height - 38);
  // Speed bar under it.
  const ratio = Math.min(1, Math.abs(player.speed) / player.spec.topSpeed);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(VIEW.width - 210, VIEW.height - 26, 178, 6);
  ctx.fillStyle = ratio > 0.85 ? '#ff5d5d' : PALETTE.accent;
  ctx.fillRect(VIEW.width - 210, VIEW.height - 26, 178 * ratio, 6);
  // Drift / off-road feedback, right above the speed.
  if (player.drifting) {
    ctx.fillStyle = '#ffd23f';
    ctx.font = `700 18px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('DRIFT!', VIEW.width - 30, VIEW.height - 108);
  } else if (player.offRoad) {
    ctx.fillStyle = '#ff9d5d';
    ctx.font = `700 18px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('OFF TRACK', VIEW.width - 30, VIEW.height - 108);
  }
  drawMinimap(renderer, race);
  ctx.textAlign = 'left';
}

/** The minimap: the track outline with a dot per car, the player ringed. */
function drawMinimap(renderer, race) {
  const { ctx } = renderer;
  const size = 168;
  const x0 = 16;
  const y0 = VIEW.height - size - 16;
  panel(ctx, x0, y0, size, size);
  // Fit the whole track inside the box.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of race.track.samples) {
    minX = Math.min(minX, s.x);
    minY = Math.min(minY, s.y);
    maxX = Math.max(maxX, s.x);
    maxY = Math.max(maxY, s.y);
  }
  const scale = Math.min((size - 28) / (maxX - minX), (size - 28) / (maxY - minY));
  const ox = x0 + (size - (maxX - minX) * scale) / 2 - minX * scale;
  const oy = y0 + (size - (maxY - minY) * scale) / 2 - minY * scale;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  race.track.samples.forEach((s, i) => {
    const px = ox + s.x * scale;
    const py = oy + s.y * scale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of race.cars) {
    const px = ox + car.x * scale;
    const py = oy + car.y * scale;
    ctx.fillStyle = car.spec.color;
    ctx.beginPath();
    ctx.arc(px, py, car === race.player ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car === race.player) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 7.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

/** The countdown: three lights, then GO. */
function drawCountdown(renderer, race) {
  const { ctx } = renderer;
  const cx = VIEW.width / 2;
  const cy = 150;
  ctx.fillStyle = 'rgba(8,10,14,0.55)';
  ctx.fillRect(cx - 150, cy - 46, 300, 92);
  for (let i = 0; i < 3; i += 1) {
    const lit = race.light === 3 - i;
    ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.2)';
    ctx.beginPath();
    ctx.arc(cx - 90 + i * 90, cy, 30, 0, Math.PI * 2);
    ctx.fill();
  }
  if (race.light === 0) {
    ctx.fillStyle = '#7dff5d';
    ctx.font = `800 64px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('GO!', cx, cy + 130);
    ctx.textAlign = 'left';
  }
}

/** A mid-race banner: FINAL LAP, or the chequered flag when the player finishes. */
function drawRaceBanner(renderer, race) {
  const { ctx } = renderer;
  if (race.player.lap === RACE_LAPS && !race.player.finished && race.player.gate >= 1) {
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `800 30px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('FINAL LAP', VIEW.width / 2, 132);
    ctx.textAlign = 'left';
  }
}

/** The title screen: name, car cards, track cards, start button, controls. */
function drawTitle(renderer, selection) {
  const { ctx } = renderer;
  ctx.fillStyle = 'rgba(8, 11, 16, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `800 64px ${FONT}`;
  ctx.fillText('EMBER CIRCUIT', VIEW.width / 2, 108);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `400 22px ${FONT}`;
  ctx.fillText('A sunset grand prix. Three laps, four cars, one chequered flag.', VIEW.width / 2, 146);

  const layout = { carRects: [], trackRects: [], startRect: null };
  // Car cards.
  ctx.font = `700 18px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('PICK YOUR CAR  (keys 1-3)', VIEW.width / 2, 196);
  const cardW = 250;
  const cardH = 118;
  const gap = 24;
  const totalW = CARS.length * cardW + (CARS.length - 1) * gap;
  let x = (VIEW.width - totalW) / 2;
  const y = 214;
  CARS.forEach((car, i) => {
    const selected = selection.carIndex === i;
    ctx.fillStyle = selected ? 'rgba(255,176,46,0.22)' : 'rgba(255,255,255,0.07)';
    ctx.strokeStyle = selected ? PALETTE.accent : PALETTE.panelEdge;
    ctx.lineWidth = selected ? 3 : 1;
    roundRect(ctx, x, y, cardW, cardH, 12);
    ctx.fill();
    ctx.stroke();
    // A little top-down car, drawn in its colours.
    ctx.save();
    ctx.translate(x + cardW / 2, y + 34);
    ctx.fillStyle = car.color;
    roundRect(ctx, -34, -11, 68, 22, 7);
    ctx.fill();
    ctx.fillStyle = car.dark;
    ctx.fillRect(-30, -11, 8, 22);
    ctx.fillStyle = '#10151d';
    roundRect(ctx, -6, -7, 14, 14, 3);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText(car.name, x + cardW / 2, y + 72);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 14px ${FONT}`;
    ctx.fillText(car.blurb, x + cardW / 2, y + 96);
    layout.carRects.push({ x, y, w: cardW, h: cardH, index: i });
    x += cardW + gap;
  });
  // Track cards.
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `700 18px ${FONT}`;
  ctx.fillText('PICK YOUR TRACK  (key T)', VIEW.width / 2, 372);
  const trackW = 380;
  const trackH = 64;
  const trackTotal = TRACKS.length * trackW + (TRACKS.length - 1) * gap;
  let tx = (VIEW.width - trackTotal) / 2;
  const ty = 388;
  TRACKS.forEach((track, i) => {
    const selected = selection.trackIndex === i;
    ctx.fillStyle = selected ? 'rgba(255,176,46,0.22)' : 'rgba(255,255,255,0.07)';
    ctx.strokeStyle = selected ? PALETTE.accent : PALETTE.panelEdge;
    ctx.lineWidth = selected ? 3 : 1;
    roundRect(ctx, tx, ty, trackW, trackH, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText(track.name, tx + trackW / 2, ty + 28);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 14px ${FONT}`;
    ctx.fillText(track.blurb, tx + trackW / 2, ty + 50);
    layout.trackRects.push({ x: tx, y: ty, w: trackW, h: trackH, index: i });
    tx += trackW + gap;
  });
  // Start button.
  const bw = 260;
  const bh = 62;
  const bx = (VIEW.width - bw) / 2;
  const by = 486;
  ctx.fillStyle = PALETTE.accent;
  roundRect(ctx, bx, by, bw, bh, 12);
  ctx.fill();
  ctx.fillStyle = '#1a1206';
  ctx.font = `800 26px ${FONT}`;
  ctx.fillText('START RACE', VIEW.width / 2, by + 40);
  layout.startRect = { x: bx, y: by, w: bw, h: bh };
  // Controls.
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `400 16px ${FONT}`;
  ctx.fillText('Drive: arrows or WASD  ·  Brake / reverse: down  ·  Pause: P  ·  Restart: R  ·  Mute: M', VIEW.width / 2, 596);
  ctx.fillText('Brake early for the hairpin. The grass is slow — stay on the black stuff.', VIEW.width / 2, 624);
  ctx.textAlign = 'left';
  renderer.titleLayout = layout;
}

/** The pause overlay. */
function drawPaused(renderer) {
  const { ctx } = renderer;
  ctx.fillStyle = 'rgba(8, 11, 16, 0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 52px ${FONT}`;
  ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `400 20px ${FONT}`;
  ctx.fillText('P or click to keep racing  ·  R to restart', VIEW.width / 2, VIEW.height / 2 + 34);
  ctx.textAlign = 'left';
}

/** The results table after the last car crosses the line. */
function drawResults(renderer, race) {
  const { ctx } = renderer;
  ctx.fillStyle = 'rgba(8, 11, 16, 0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  const winner = race.results[0];
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `800 48px ${FONT}`;
  ctx.fillText(winner.isPlayer ? 'YOU WIN!' : `${winner.name} WINS`, VIEW.width / 2, 130);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `400 20px ${FONT}`;
  ctx.fillText(`${race.track.def.name}  ·  ${RACE_LAPS} laps`, VIEW.width / 2, 166);
  const rowH = 52;
  const tableW = 560;
  const tableX = (VIEW.width - tableW) / 2;
  let y = 210;
  ctx.font = `400 20px ${FONT}`;
  for (const row of race.results) {
    ctx.fillStyle = row.isPlayer ? 'rgba(255,176,46,0.18)' : 'rgba(255,255,255,0.05)';
    roundRect(ctx, tableX, y, tableW, rowH - 8, 8);
    ctx.fill();
    ctx.fillStyle = row.color;
    ctx.beginPath();
    ctx.arc(tableX + 30, y + 22, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'left';
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText(`${row.place}.  ${row.name}`, tableX + 52, y + 29);
    ctx.textAlign = 'right';
    ctx.font = `400 20px ${FONT}`;
    ctx.fillText(formatTime(row.time), tableX + tableW - 20, y + 29);
    y += rowH;
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `400 18px ${FONT}`;
  ctx.fillText('Press R or click to race again  ·  T for the other track', VIEW.width / 2, y + 30);
  ctx.textAlign = 'left';
}
