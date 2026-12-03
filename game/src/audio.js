// PRESSLOCK sound: procedural WebAudio letterpress noises, no audio files, no
// network. A clack for every slide, a tick when a pinned tile rattles, a
// chime when one rail turns valid, a double chime for the dual lock, and a low
// press thump when a plate stamps. Created lazily on the first gesture, so
// browsers never autoplay anything.
export function createAudio() {
  let ctx = null;
  let muted = false;
  try {
    muted = window.localStorage.getItem('presslock-muted') === '1';
  } catch {
    muted = false;
  }

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  // One short tone: a sine or triangle blip with a fast decay envelope.
  function tone(freq, dur, type, gain, when = 0) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + when;
    const osc = c.createOscillator();
    const amp = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    amp.gain.setValueAtTime(0, t0);
    amp.gain.linearRampToValueAtTime(gain, t0 + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  // Filtered noise burst: the wooden clack of a tile sliding home.
  function clack() {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const len = Math.floor(c.sampleRate * 0.05);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400;
    filter.Q.value = 1.2;
    const amp = c.createGain();
    amp.gain.value = 0.25;
    src.connect(filter).connect(amp).connect(c.destination);
    src.start();
  }

  return {
    get muted() {
      return muted;
    },
    unlock,
    slide() {
      clack();
    },
    pinTick() {
      tone(2200, 0.05, 'square', 0.06);
    },
    valid() {
      tone(660, 0.18, 'sine', 0.16);
      tone(990, 0.24, 'sine', 0.12, 0.07);
    },
    dualLock() {
      tone(523, 0.2, 'sine', 0.16);
      tone(659, 0.2, 'sine', 0.16, 0.08);
      tone(784, 0.3, 'sine', 0.18, 0.16);
    },
    press() {
      tone(140, 0.28, 'sine', 0.3);
      tone(70, 0.32, 'triangle', 0.22, 0.02);
    },
    denied() {
      tone(180, 0.14, 'sawtooth', 0.06);
      tone(140, 0.18, 'sawtooth', 0.05, 0.09);
    },
    toggleMute() {
      muted = !muted;
      try {
        window.localStorage.setItem('presslock-muted', muted ? '1' : '0');
      } catch {
        // Storage can be off: the mute then lasts this visit only.
      }
      return muted;
    },
  };
}
