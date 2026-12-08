// ── sounds ─────────────────────────────────────────────────────────────────
//
// A move you can hear is a move you notice: the opponent's reply lands while
// you are looking somewhere else, and a click says it happened. A capture
// knocks, a check is sharper, and a right or wrong answer has a note of its
// own, so a lesson can be followed without reading every sentence.
//
// MADE HERE, NOT FETCHED. Each sound is a few oscillators shaped by an
// envelope, so there are no files to ship, cache or fail to load — the APK has
// no network and the page works from a file. The browser's audio is started
// only on the first tap, which is the only time it is allowed to start, and
// every call is wrapped: a device without sound is a quiet app, not a broken
// one.

const Sound = {
  on: true,
  ctx: null,

  context() {
    if (!this.on) return null;
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return null;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    } catch {
      return null;
    }
  },

  /** One tone: frequency, length in seconds, wave, loudness, delay. */
  tone(freq, length, { type = 'sine', gain = 0.12, at = 0, slide = 0 } = {}) {
    const ctx = this.context();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + at;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), start + length);
      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.exponentialRampToValueAtTime(gain, start + 0.005);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
      osc.connect(amp).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + length + 0.02);
    } catch { /* a quiet app, not a broken one */ }
  },

  move() { this.tone(420, 0.06, { type: 'triangle', gain: 0.10, slide: -180 }); },
  capture() { this.tone(260, 0.09, { type: 'square', gain: 0.07, slide: -140 }); this.tone(140, 0.08, { type: 'sine', gain: 0.10, at: 0.01 }); },
  check() { this.tone(660, 0.08, { type: 'triangle', gain: 0.09 }); this.tone(880, 0.10, { type: 'triangle', gain: 0.07, at: 0.06 }); },
  good() { this.tone(523, 0.10, { gain: 0.10 }); this.tone(659, 0.10, { gain: 0.10, at: 0.08 }); this.tone(784, 0.16, { gain: 0.10, at: 0.16 }); },
  bad() { this.tone(300, 0.14, { type: 'triangle', gain: 0.09 }); this.tone(220, 0.20, { type: 'triangle', gain: 0.09, at: 0.12 }); },

  /** The sound for a move just made on a board. */
  played(capture, check) {
    if (check) this.check();
    else if (capture) this.capture();
    else this.move();
  },
};
