// ── a lesson read aloud ────────────────────────────────────────────────────
//
// The words of a lesson, said a sentence at a time, with the squares each one
// is about lit up on the board while it is said. THE VOICE IS THE DEVICE'S OWN:
// nothing is fetched, nothing is recorded, and nothing said leaves the device.
//
//   spokenChess   what is written into what is said: "4.Ng5" is "knight G5"
//   beatsOf       a text as sentences, each with its squares and its arrows
//   Speech        says them, through the browser or — inside the Android app,
//                 whose window has no voice of its own — through the app
//
// A device with no voice is a lesson that is read. It is never waited for:
// everything can be played over the top of it, and playing on stops it.

const SPOKEN_PIECE = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' };

/** One move in notation, as a person would say it. */
function spokenMove(san) {
  const end = san.endsWith('#') ? ', checkmate' : (san.endsWith('+') ? ', check' : '');
  const bare = san.replace(/[+#]$/, '');
  if (bare === 'O-O') return `castles kingside${end}`;
  if (bare === 'O-O-O') return `castles queenside${end}`;
  const m = /^([KQRBN]?)([a-h]?[1-8]?)(x?)([a-h])([1-8])(?:=([QRBN]))?$/.exec(bare);
  if (!m) return san;
  const [, piece, from, takes, file, rank, promoted] = m;
  const to = file.toUpperCase() + rank;
  const who = piece ? SPOKEN_PIECE[piece] : (from ? from.toUpperCase() : '');
  return `${who}${piece && from ? ` from ${from.toUpperCase()}` : ''}${takes ? ' takes' : ''} ${to}${promoted ? `, and becomes a ${SPOKEN_PIECE[promoted]}` : ''}${end}`.trim();
}

const SAN_IN_TEXT = /(?:\d+\s*\.(?:\.\.|…)?\s*|\.\.\.|…)?(O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][18]=[QRBN]|(?<![A-Za-z0-9])[a-h][1-8])([+#]?)(?:[?!]{1,2}(?=[\s,.;:)]|$))?(?![a-z0-9])/g;

/** A sentence with notation in it, as it is said. */
function spokenChess(text) {
  return text
    .replace(/\b(play|played|plays) O-O-O(?![-+#])/g, 'castle queenside').replace(/\b(play|played|plays) O-O(?![-+#])/g, 'castle kingside')
    .replace(SAN_IN_TEXT, (_, san, check) => spokenMove(san + check))
    .replace(/\b([a-h])-(pawn|file)/g, (_, f, what) => `${f.toUpperCase()} ${what}`)
    .replace(/\s+[-–—]\s+/g, ', ')
    .replace(/[“”"]/g, '')
    .replace(/…/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Sentences, whole. A move number's full stop is not the end of one. */
const sentencesOf = (text) => text.split(/(?<=[.!?][”"’)]?)\s+(?=[A-Z0-9“"])/).map((s) => s.trim()).filter(Boolean);

/**
 * A text as what is said one after another: { text, said, squares, arrows }.
 *
 * SQUARES ARE THE ONES NAMED, and an arrow is drawn only for a move that can be
 * made in `fen`, or in `after` — the position once the lesson's move has been
 * played. A move further on than that is left as its square: an arrow from a
 * piece that is not there yet would be showing something that is not so.
 */
function beatsOf(text, { fen = null, after = null } = {}) {
  const boards = [fen, after].filter(Boolean).map((f) => new Board(f));
  return sentencesOf(text).map((sentence) => {
    const squares = [], arrows = [];
    for (const [, san] of sentence.matchAll(SAN_IN_TEXT)) {
      if (/^O-O/.test(san)) continue;
      const name = san.replace(/=[QRBN]$/, '').slice(-2);
      squares.push(nameToSquare(name));
      if (!/^[KQRBN]|x/.test(san)) continue;
      for (const board of boards) {
        const move = sanToMove(board, san);
        if (move) { arrows.push({ from: moveFrom(move), to: moveTo(move), kind: 'threat' }); break; }
      }
    }
    return { text: sentence, said: spokenChess(sentence), squares: [...new Set(squares)], arrows };
  });
}

const SPEECH_RATE = { slow: 0.8, normal: 0.95, fast: 1.15 };

const Speech = {
  on: false,
  pace: 'normal',
  run: 0,            // which reading a late answer belongs to
  waiting: null,     // { id, done } for the sentence being said
  id: 0,

  /** What there is to speak with, or null. */
  engine() {
    const app = typeof window !== 'undefined' ? window.HardLinesAndroid : null;
    if (app && typeof app.speak === 'function') return 'app';
    return typeof window !== 'undefined' && window.speechSynthesis && window.SpeechSynthesisUtterance ? 'page' : null;
  },

  /** An English voice, one that is on the device before one that is not. */
  voice() {
    const all = window.speechSynthesis.getVoices().filter((v) => /^en\b/i.test(v.lang));
    const mine = (navigator.language ?? 'en-GB').toLowerCase();
    const score = (v) => (v.localService ? 4 : 0) + (v.lang.toLowerCase().replace('_', '-') === mine ? 2 : 0) + (/natural|enhanced|premium|siri/i.test(v.name) ? 1 : 0);
    return all.sort((a, b) => score(b) - score(a))[0] ?? null;
  },

  /** One sentence. Settles when it is over, however it ended — and never waits for ever. */
  one(said) {
    return new Promise((settle) => {
      const id = ++this.id;
      const done = () => { if (this.waiting?.id !== id) return; clearTimeout(this.waiting.timer); this.waiting = null; settle(); };
      // A voice that never says it has finished: about twice as long as it could take.
      this.waiting = { id, done, timer: setTimeout(done, 4000 + said.split(' ').length * 800) };
      try {
        if (this.engine() === 'app') { window.HardLinesAndroid.speak(said, id, SPEECH_RATE[this.pace]); return; }
        const u = new window.SpeechSynthesisUtterance(said);
        const voice = this.voice();
        if (voice) u.voice = voice;
        u.lang = voice?.lang ?? 'en-GB';
        u.rate = SPEECH_RATE[this.pace];
        u.onend = u.onerror = done;
        this.kept = u;   // some browsers let go of one still being said
        window.speechSynthesis.speak(u);
      } catch { done(); }
    });
  },

  /** Say these one after another, telling `onBeat` which is being said and null at the end. */
  async say(beats, onBeat = () => {}) {
    this.stop();
    if (!this.on || !this.engine()) return;
    const run = ++this.run;
    this.onBeat = onBeat;
    for (const beat of beats) {
      onBeat(beat);
      await this.one(beat.said);
      if (this.run !== run) return;
    }
    this.onBeat = null;
    onBeat(null);
  },

  /** Quiet, now: and nothing left lit. */
  stop() {
    this.run++;
    const { onBeat, waiting } = this;
    this.onBeat = null;
    if (waiting) {
      try { if (this.engine() === 'app') window.HardLinesAndroid.stopSpeaking(); else window.speechSynthesis.cancel(); } catch { /* it was quiet */ }
      waiting.done();
    }
    onBeat?.(null);
  },
};

if (typeof window !== 'undefined') {
  /** The Android app has finished a sentence. */
  window.hardLinesSpoken = (id) => { if (Speech.waiting?.id === id) Speech.waiting.done(); };
}
