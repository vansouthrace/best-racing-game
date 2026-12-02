// Sound, synthesized live with WebAudio — no audio files, no network.
// An engine hum that follows the player's speed, a skid hiss while drifting,
// and a beep for each countdown light. Everything is lazy: nothing is built
// until the player first presses a key or clicks, and M mutes it all.

/** Create the sound engine (no AudioContext yet — that waits for a gesture). */
export function createAudio() {
  return {
    ctx: null,
    engine: null,
    engineGain: null,
    skid: null,
    skidGain: null,
    muted: false,
    ready: false,
  };
}

/** Build the graph on the first user gesture; safe to call more than once. */
export function unlockAudio(audio) {
  if (audio.ready) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    audio.ctx = ctx;

    // Engine: a sawtooth through a low-pass filter, pitch follows speed.
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 55;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0.0;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    audio.engine = osc;
    audio.engineGain = gain;

    // Skid: looped white noise through a band-pass, silent until drifting.
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 950;
    band.Q.value = 0.8;
    const skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    noise.connect(band);
    band.connect(skidGain);
    skidGain.connect(ctx.destination);
    noise.start();
    audio.skid = noise;
    audio.skidGain = skidGain;

    audio.ready = true;
  } catch {
    // No audio on this machine: the game plays silent, nothing else changes.
    audio.ready = false;
  }
}

/** One beep: the countdown lights and the green light (higher, longer). */
export function beep(audio, high) {
  if (!audio.ready || audio.muted) return;
  try {
    const ctx = audio.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = high ? 880 : 440;
    const gain = ctx.createGain();
    gain.gain.value = 0.08;
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (high ? 0.5 : 0.18));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (high ? 0.5 : 0.18));
  } catch {
    // A beep that fails is not worth stopping the race over.
  }
}

/** Follow the player's car: engine pitch by speed, skid hiss while drifting. */
export function updateAudio(audio, speed, topSpeed, drifting) {
  if (!audio.ready || audio.muted) {
    if (audio.ready && audio.engineGain) audio.engineGain.gain.value = 0;
    if (audio.ready && audio.skidGain) audio.skidGain.gain.value = 0;
    return;
  }
  try {
    if (audio.ctx.state === 'suspended') void audio.ctx.resume();
    const ratio = Math.max(0, Math.min(1, speed / topSpeed));
    audio.engine.frequency.value = 52 + ratio * 165 + Math.sin(performance.now() / 90) * 3;
    audio.engineGain.gain.value = 0.045 + ratio * 0.05;
    audio.skidGain.gain.value = drifting ? 0.09 : 0;
  } catch {
    // Audio is decoration; a failure never touches the race.
  }
}

/** Toggle mute; returns the new muted state. */
export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.ready) {
    if (audio.engineGain) audio.engineGain.gain.value = 0;
    if (audio.skidGain) audio.skidGain.gain.value = 0;
  }
  return audio.muted;
}
