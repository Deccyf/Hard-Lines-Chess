// ── a lesson read aloud ────────────────────────────────────────────────────
//
// The words of a lesson, said a sentence at a time, with the squares each one
// is about lit up on the board while it is said.
//
//   spokenChess   what is written into what is said: "4.Ng5" is "knight G5"
//   beatsOf       a text as sentences, each with its squares and its arrows
//   Recorded      the sentences that were recorded, and where each one is
//   Speech        says them
//
// THE VOICE IS A RECORDING (tools/record-voice.py), kept beside the page a file
// to an opening and fetched when a lesson from it is read. It is the same on
// every device, and it is there in the Android app, whose window has no voice
// of its own. A copy opened as a file has no recordings, and uses the voice
// the device has. NOTHING SAID LEAVES THE DEVICE either way.
//
// With no voice at all a lesson is one that is read. It is never waited for:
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
  return `${who}${piece && from ? ` from ${from.toUpperCase()}` : ''}${takes ? ' takes' : (piece && from ? ' to' : '')} ${to}${promoted ? `, and becomes a ${SPOKEN_PIECE[promoted]}` : ''}${end}`.trim();
}

const SAN_IN_TEXT = /(?:\d+\s*(?:\.{1,3}|…)\s*|\.\.\.|…)?(O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][18]=[QRBN]|(?<![A-Za-z0-9])[a-h][1-8])([+#]?)(?:[?!]{1,2}(?=[\s,.;:)]|$))?(?![a-z0-9])/g;

/** A sentence with notation in it, as it is said. */
function spokenChess(text) {
  return text
    .replace(/\b(play|played|plays) O-O-O(?![-+#])/g, 'castle queenside').replace(/\b(play|played|plays) O-O(?![-+#])/g, 'castle kingside')
    // A run of moves is said with a breath between them.
    .replace(SAN_IN_TEXT, (whole, san, check, at, all) => spokenMove(san + check) + (new RegExp(`^\\s+(?:${SAN_IN_TEXT.source})`).test(all.slice(at + whole.length)) ? ',' : ''))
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

/** A sentence's name among the recordings: 53 bits of it, in letters. */
function voiceKey(said) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < said.length; i++) { const c = said.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const SPEECH_RATE = { slow: 0.8, normal: 0.95, fast: 1.15 };
/** The recording is at the pace it was made for; faster and slower keep its pitch. */
const RECORDED_RATE = { slow: 0.85, normal: 1, fast: 1.2 };

/**
 * The recordings. `about` is voice.json: { files, lines }, each line by its
 * voiceKey as [which file, where in it, how long], and those three again for
 * each other file it is in.
 *
 * A SENTENCE THAT WAS NOT RECORDED IS LEFT UNSAID, not said in another voice:
 * mostly what is worked out about a mistake as it is made.
 */
const Recorded = {
  about: null,
  from: '',            // the opening being taught, whose file is the one to look in first
  files: new Map(),    // name -> its bytes, as a promise; the last few used

  async find() {
    if (typeof location === 'undefined' || location.protocol === 'file:') return;
    try {
      const response = await fetch(new URL('voice.json', location.href).href);
      const about = response.ok ? await response.json() : null;
      if (about?.format === 1 && about.files.length) this.about = about;
    } catch { /* the device's own voice, then */ }
  },

  has(said) { return Boolean(this.about?.lines[voiceKey(said)]); },

  file(name) {
    let bytes = this.files.get(name);
    if (!bytes) {
      bytes = fetch(new URL(name, location.href).href).then((r) => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); });
      // One that did not come is asked for again the next time.
      bytes.catch(() => { if (this.files.get(name) === bytes) this.files.delete(name); });
      if (this.files.size >= 4) this.files.delete(this.files.keys().next().value);
    } else this.files.delete(name);
    this.files.set(name, bytes);
    return bytes;
  },

  /** One sentence, as something an <audio> can play. */
  async sound(said) {
    const all = this.about.lines[voiceKey(said)], { files } = this.about;
    const places = Array.from({ length: all.length / 3 }, (_, i) => i * 3);
    const pick = places.find((i) => files[all[i]].startsWith(`voice-${this.from}-`)) ?? places.find((i) => this.files.has(files[all[i]])) ?? 0;
    const [file, at, length] = all.slice(pick, pick + 3);
    return new Blob([(await this.file(files[file])).slice(at, at + length)], { type: 'audio/mpeg' });
  },
};

const Speech = {
  on: false,
  pace: 'normal',
  run: 0,            // which reading a late answer belongs to
  waiting: null,     // { id, done } for the sentence being said
  id: 0,
  player: null,

  /** What there is to speak with, or null. */
  engine() {
    if (Recorded.about) return 'recorded';
    return typeof window !== 'undefined' && window.speechSynthesis && window.SpeechSynthesisUtterance ? 'device' : null;
  },

  /**
   * A phone lets a page make a sound only from a tap, and then only through
   * what was tapped into life: so there is one player for everything, and the
   * first tap plays nothing through it.
   */
  wake() {
    if (this.player || typeof Audio === 'undefined') return;
    this.player = new Audio();
    this.player.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
    this.player.play().catch(() => {});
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
        if (this.engine() === 'recorded') {
          this.wake();
          const { player } = this;
          Recorded.sound(said).then((blob) => {
            if (this.waiting?.id !== id) return;
            const url = URL.createObjectURL(blob);
            player.onended = player.onerror = () => { URL.revokeObjectURL(url); done(); };
            player.src = url;
            player.playbackRate = player.defaultPlaybackRate = RECORDED_RATE[this.pace];
            player.play().catch(done);
          }).catch(done);
          return;
        }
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
      if (this.engine() === 'recorded' && !Recorded.has(beat.said)) continue;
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
      try { if (this.engine() === 'recorded') this.player?.pause(); else window.speechSynthesis.cancel(); } catch { /* it was quiet */ }
      waiting.done();
    }
    onBeat?.(null);
  },
};
