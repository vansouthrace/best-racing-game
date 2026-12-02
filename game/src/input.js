// Keyboard and mouse, read fresh every frame. The game never trusts a stale
// key: actions are taken once when pressed, directions are held while down.
//
// Keys: arrows or WASD to drive, Space/Enter to confirm, P or Esc to pause,
// M to mute, R to restart, 1-3 to pick a car on the title screen, T to
// switch track. The mouse clicks the title screen's cards and buttons.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;

/** Create the input state, bound to the canvas and the window. */
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    actions: 0,
    mouse: { x: 0, y: 0, clicked: false, down: false },
    carPick: -1,
    trackPick: false,
  };

  const GAME_KEYS = [
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ',
    'w', 'a', 's', 'd', 'W', 'A', 'S', 'D',
  ];

  function onKeyDown(event) {
    if (GAME_KEYS.includes(event.key)) event.preventDefault();
    if (event.repeat) return;
    input.keys.add(event.key);
    if (event.key === ' ' || event.key === 'Enter') input.actions |= ACTION_CONFIRM;
    if (event.key === 'p' || event.key === 'P' || event.key === 'Escape') input.actions |= ACTION_PAUSE;
    if (event.key === 'm' || event.key === 'M') input.actions |= ACTION_MUTE;
    if (event.key === 'r' || event.key === 'R') input.actions |= ACTION_RESTART;
    if (event.key === '1' || event.key === '2' || event.key === '3') input.carPick = Number(event.key) - 1;
    if (event.key === 't' || event.key === 'T') input.trackPick = true;
  }

  function onKeyUp(event) {
    input.keys.delete(event.key);
  }

  function onPointer(event) {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    input.mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  }

  function onPointerDown(event) {
    onPointer(event);
    input.mouse.down = true;
    input.mouse.clicked = true;
  }

  function onPointerUp() {
    input.mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointermove', onPointer);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);

  return input;
}

/** The steering and pedals right now, from the held keys. */
export function readDriving(input) {
  const keys = input.keys;
  const up = keys.has('ArrowUp') || keys.has('w') || keys.has('W');
  const down = keys.has('ArrowDown') || keys.has('s') || keys.has('S');
  const left = keys.has('ArrowLeft') || keys.has('a') || keys.has('A');
  const right = keys.has('ArrowRight') || keys.has('d') || keys.has('D');
  return {
    throttle: up ? 1 : 0,
    brake: down ? 1 : 0,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
  };
}

/** Take the one-shot actions pressed since the last frame (and clear them). */
export function takeActions(input) {
  const actions = input.actions;
  input.actions = 0;
  return actions;
}

/** Take a mouse click since the last frame (and clear it). Returns x/y or null. */
export function takeClick(input) {
  if (!input.mouse.clicked) return null;
  input.mouse.clicked = false;
  return { x: input.mouse.x, y: input.mouse.y };
}
