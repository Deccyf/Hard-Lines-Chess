// The traps that are played out, and the shuffle.
//
// WHETHER A TRAP IS ONE is Stockfish's to say, in tools/verify-traps.mjs. This
// holds the rest on every run: every move legal and written as it is, the
// side to move the one the opening is for, mate where mate is written, and
// what can be counted counted. And the shuffle: what it may ask, what it
// asks more of, and what an answer does to a card.
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const src = ['engine/bundle.js', 'notation.js', 'pgn.js', 'openings.js', 'store.js', 'daily.js', 'opening-traps.js', 'opening-plans.js', 'opening-deeper.js', 'model-games.js', 'opening-path.js', 'opening-more.js'].map(read).join('\n');
const S = new Function('window', 'localStorage', src + `; return { OPENINGS, OPENING_TRAPS, Board, WHITE, BLACK, SRS, toSan, moveFromUci, moveToUci, sanToMove, moveTo, moveFrom, nameToSquare, hasLegalReply,
  trapItems, trapQuestion, trapKey, pathNodes, pathRemember, pathDue, pathRun, pathMiss, pathNext, pathItem, openingPathData, shufflePool, shuffleNext, shuffleAnswer };`)({}, undefined);
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) pass++; else { fail++; console.log('  FAIL', name, extra); } };
const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const seeded = (seed) => () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

/** Play moves, holding each to being legal and written exactly so. */
const played = (name, moves) => {
  const b = new S.Board();
  for (const san of moves) {
    const m = S.sanToMove(b, san);
    if (!m) { ok(`${name}: ${san} is legal`, false); return b; }
    same(`${name}: ${san} is written so`, S.toSan(b, m), san);
    b.make(m);
  }
  return b;
};

const ids = new Set();
for (const t of S.OPENING_TRAPS) {
  ok(`${t.id} has its own id`, !ids.has(t.id)); ids.add(t.id);
  const opening = S.OPENINGS.find((o) => o.id === t.opening);
  ok(`${t.id} belongs to an opening`, Boolean(opening));
  const b = played(t.id, t.line);
  ok(`${t.id}: it is your move`, (b.turn === S.WHITE) === (opening.side === 'white'));
  for (const san of t.right ?? []) same(`${t.id}: ${san} is legal and written so`, S.toSan(b, S.sanToMove(b, san)), san);
  const full = [...t.line, ...(t.kind === 'avoid' ? [t.tempt] : []), ...t.win];
  const end = played(t.id, full);
  same(`${t.id}: mate is written where it is mate`, full.at(-1).endsWith('#'), end.inCheck() && !S.hasLegalReply(end));
  ok(`${t.id}: whoever punishes has the last word`, t.win.length % 2 === 1);
  if (t.kind === 'avoid') ok(`${t.id}: the mistake is not among the good moves`, t.right.length && !t.right.includes(t.tempt));
  ok(`${t.id}: the question does not name the answer`, !t.ask.includes(t.kind === 'avoid' ? `${t.tempt} ` : t.win[0].replace(/[+#]$/, '')), t.ask);

  for (const seed of [1, 5]) {
    const items = S.trapItems(t, seeded(seed));
    ok(`${t.id}: a few minutes at most`, items.length >= 1 && items.length <= 7);
    for (const i of items) {
      const at = new S.Board(i.node.fen);
      for (const uci of i.node.accept) ok(`${t.id}: what is accepted is legal`, Boolean(S.moveFromUci(at, uci)));
      const before = new S.Board(i.node.before); before.make(S.moveFromUci(before, i.node.theirUci));
      same(`${t.id}: the move before leads to it`, before.fen(), i.node.fen);
    }
    if (t.kind === 'avoid') {
      ok(`${t.id}: and the question does not say which`, !items[0].ask.includes(t.ask) && items[1].tempts === t.ask);
      same(`${t.id}: one losing move among the options`, items[0].options.filter((o) => o === t.tempt).length, 1);
      ok(`${t.id}: beside at least one good one`, items[0].options.length >= 2 && items[0].options.filter((o) => o !== t.tempt).every((o) => t.right.includes(o)));
      ok(`${t.id}: then you punish it from their side`, new S.Board(items[1].node.fen).turn !== b.turn);
      same(`${t.id}: and then come back to yours`, items.at(-1).node.fen, b.fen());
    }
  }
  const q = S.trapQuestion(t);
  ok(`${t.id}: as one question it gives nothing away`, !q.ask && !q.label);
}

// ── what the reasons count ─────────────────────────────────────────────────
const trap = (id) => S.OPENING_TRAPS.find((t) => t.id === id);
const after = (id, extra = []) => { const b = new S.Board(); for (const s of [...trap(id).line, ...extra]) b.make(S.sanToMove(b, s)); return b; };
const hits = (b, sq) => { const p = b.fen().split(' '); p[1] = p[1] === 'w' ? 'b' : 'w'; p[3] = '-'; return new S.Board(p.join(' ')).legalMoves().some((m) => S.moveTo(m) === S.nameToSquare(sq)); };
const held = (b, sq, by) => b.attacked(S.nameToSquare(sq), by);
for (const [id, squares] of [['colle-fork', ['d6', 'f6']], ['kia-fork', ['d6', 'f6']]]) { const b = after(id, ['e5']); for (const s of squares) ok(`${id}: the pawn hits ${s}`, hits(b, s)); }
{ const b = after('scandi-b5', ['b5']); for (const s of ['a4', 'c4']) ok(`scandi-b5: the pawn hits ${s}`, hits(b, s)); ok('scandi-b5: and a6 is behind it', held(b, 'b5', S.BLACK)); }
ok('alapin-c3: nothing defends the knight on d5', !held(after('alapin-c3'), 'd5', S.BLACK));
ok('caro-b7: nor b7, nor the knight on c6 once it is taken', !held(after('caro-b7'), 'b7', S.BLACK) && !held(after('caro-b7', ['Qxb7']), 'c6', S.BLACK));
ok('kid-e5: nor the knight on e5', !held(after('kid-e5'), 'e5', S.WHITE));
ok('kid-b2: nor c7, which the knight then hits', !held(after('kid-b2'), 'c7', S.BLACK) && hits(after('kid-b2', ['Nb5']), 'c7'));
{ const b = after('pirc-ng4', ['Ng5']); ok('pirc-ng4: f7 and g4 are both hit', hits(b, 'f7') && hits(b, 'g4')); }
ok('englund: c1 is guarded by the bishop on d2', held(after('englund'), 'c1', S.WHITE));
ok('petrov-copy: the knight on c6 hits their queen', S.sanToMove(after('petrov-copy', ['Nc6+', 'Be7']), 'Nxd8') !== null);

// ── the shuffle ────────────────────────────────────────────────────────────
{
  const data = S.openingPathData(null);
  same('with nothing learnt there is nothing to ask', [S.shufflePool(data, S.OPENINGS).length, S.shuffleNext(data, [], [])], [0, null]);
  const nodes = [...S.pathNodes(S.OPENINGS[0]).slice(0, 4), ...S.pathNodes(S.OPENINGS[7]).slice(0, 3)];
  for (const n of nodes) S.pathRemember(data, n.key, true, 1);
  S.pathRemember(data, S.trapKey(S.OPENING_TRAPS[0]), true, 1);
  const pool = S.shufflePool(data, S.OPENINGS);
  same('it asks what has been learnt, from every opening, and traps met', pool.map((n) => n.key).sort(), [...nodes.map((n) => n.key), S.trapKey(S.OPENING_TRAPS[0])].sort());
  const bad = nodes[2].key;
  data.moves[bad].lapses = 3; data.moves[bad].seen = 3;
  const rng = seeded(3), count = {};
  let recent = [];
  for (let i = 0; i < 3000; i++) {
    const n = S.shuffleNext(data, pool, recent, rng);
    if (recent.includes(n.key)) { ok('nothing asked again at once', false, n.key); break; }
    count[n.key] = (count[n.key] ?? 0) + 1;
    recent = [...recent, n.key].slice(-2);
  }
  same('everything comes up', Object.keys(count).length, pool.length);
  ok('and what goes wrong comes up most', Object.entries(count).every(([k, c]) => k === bad || c < count[bad] * 0.7), JSON.stringify(Object.values(count)));

  const key = nodes[0].key, due = data.moves[key].due;
  S.shuffleAnswer(data, key, true, 2);
  same('right before it is due leaves its card alone', data.moves[key].due, due);
  data.moves[key].due = 1; S.shuffleAnswer(data, key, true, 2);
  ok('right when it is due moves it on', data.moves[key].due > due);
  S.shuffleAnswer(data, key, false, 2);
  same('a miss always counts', [data.moves[key].interval, data.moves[key].lapses], [1, 1]);
  same('the run is counted, and the best kept', data.shuffle, { asked: 3, right: 2, streak: 0, best: 2 });
  const run = S.pathRun([{ type: 'play', node: nodes[0] }], { endless: true });
  S.pathMiss(run); S.pathNext(run);
  same('a miss in the shuffle does not queue itself', S.pathItem(run), null);
  data.moves[S.trapKey(S.OPENING_TRAPS[0])].due = 1;
  ok('a trap that is due is in practice', S.pathDue(data, S.OPENINGS).some((n) => n.trap === S.OPENING_TRAPS[0].id));
}
console.log(`${pass} checks, ${fail} failed — ${S.OPENING_TRAPS.length} traps in ${new Set(S.OPENING_TRAPS.map((t) => t.opening)).size} openings`);
if (fail) process.exit(1);
