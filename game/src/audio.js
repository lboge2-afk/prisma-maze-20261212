// audio.js — procedural glass chimes. Every sound is a struck-glass tone:
// a sine partial stack with a fast attack and a long shimmering decay, pitched
// on a pentatonic scale so steps and pickups ring like a glockenspiel.

let ctx = null;
let muted = false;

function ensureContext() {
  if (ctx) return ctx;
  try {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch { return null; }
  return ctx;
}

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function chime(freq, { gain = 0.16, decay = 0.9, type = 'sine' } = {}) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  const now = ac.currentTime;
  const master = ac.createGain();
  master.gain.setValueAtTime(gain, now);
  master.gain.exponentialRampToValueAtTime(0.0001, now + decay);
  master.connect(ac.destination);
  // Struck glass: fundamental plus two inharmonic partials.
  for (const [mult, level] of [[1, 1], [2.76, 0.42], [5.4, 0.16]]) {
    const osc = ac.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq * mult, now);
    const g = ac.createGain();
    g.gain.setValueAtTime(level, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + decay * (mult === 1 ? 1 : 0.55));
    osc.connect(g).connect(master);
    osc.start(now);
    osc.stop(now + decay + 0.05);
  }
}

function noiseBurst({ gain = 0.10, decay = 0.25, freq = 1800 } = {}) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  const now = ac.currentTime;
  const length = Math.floor(ac.sampleRate * decay);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(freq, now);
  filter.Q.setValueAtTime(0.9, now);
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + decay);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(now);
}

const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.7, 1318.5];
let stepNote = 0;

/** Play the sound for a game event name emitted by game.js. */
export function playEvent(name) {
  switch (name) {
    case 'step':
      chime(SCALE[stepNote % SCALE.length] / 2, { gain: 0.045, decay: 0.35 });
      stepNote++;
      break;
    case 'bump':
      chime(196, { gain: 0.10, decay: 0.22, type: 'triangle' });
      noiseBurst({ gain: 0.05, decay: 0.12, freq: 700 });
      break;
    case 'jewel':
      chime(1318.5, { gain: 0.16, decay: 1.1 });
      setTimeout(() => chime(1760, { gain: 0.12, decay: 1.2 }), 70);
      break;
    case 'prism':
      [1046.5, 1318.5, 1568, 2093].forEach((f, i) =>
        setTimeout(() => chime(f, { gain: 0.12, decay: 1.3 }), i * 65));
      break;
    case 'melt':
      noiseBurst({ gain: 0.14, decay: 0.5, freq: 2600 });
      chime(392, { gain: 0.10, decay: 0.7, type: 'triangle' });
      break;
    case 'crumble':
      noiseBurst({ gain: 0.16, decay: 0.45, freq: 1100 });
      chime(261.6, { gain: 0.08, decay: 0.5, type: 'triangle' });
      break;
    case 'stream':
      chime(880, { gain: 0.09, decay: 0.6 });
      setTimeout(() => chime(1174.7, { gain: 0.08, decay: 0.7 }), 60);
      break;
    case 'sting':
      chime(220, { gain: 0.18, decay: 0.5, type: 'sawtooth' });
      noiseBurst({ gain: 0.10, decay: 0.3, freq: 900 });
      break;
    case 'finish':
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach((f, i) =>
        setTimeout(() => chime(f, { gain: 0.16, decay: 1.8 }), i * 110));
      break;
    default:
      break;
  }
}
